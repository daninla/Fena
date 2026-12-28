# Fena: Orders module

Orders for an existing e-commerce project: create an order, simulate payment, expire unpaid orders after 10 minutes, send a confirmation email, refund, list and view orders.

React and TypeScript on the front, NestJS, PostgreSQL and RabbitMQ behind it.

## Run it

Only Docker is needed. Ports 8080, 3000, 5432, 5672 and 15672 must be free (a local PostgreSQL usually holds 5432). Each can be moved with `WEB_PORT`, `API_PORT`, `POSTGRES_PORT`, `RABBITMQ_PORT` or `RABBITMQ_UI_PORT`, for example `POSTGRES_PORT=5433 docker compose up`.

```bash
docker compose up --build
```

| What | Address |
|---|---|
| Shop | http://localhost:8080 |
| API | http://localhost:3000/api/products |
| RabbitMQ management (`fena` / `fena`) | http://localhost:15672 |

Migrations and the initial data are applied on start. `docker compose down -v` removes all data.

### Test customers

Use these emails at checkout and on **My orders**. There are no passwords: authentication is out of scope.

| Email | Delivery country | Currency | Coupons |
|---|---|---|---|
| `alice@example.com` | GB | GBP | `WELCOME10` (10%), `SOFA20` (20%, furniture), `OLD50` (expired) |
| `brian@example.com` | IE | EUR | `TECH15` (15%, electronics), `THANKYOU5` (5%) |
| `chloe@example.com` | GB | EUR | `WELCOME10` (10%) |
| `declan@example.com` | IE | GBP | `HOME25` (25%, furniture) |

A coupon works once. The brief gives only the data structures, so customers and [products](apps/api/prisma/seed-data.ts) are generated to cover the edge cases: every product priced in both currencies, out of stock with and without backorder, expired and category coupons.

### Demonstrating the background work

```bash
# Unpaid orders expire after one minute instead of ten
PAYMENT_WINDOW_SECONDS=60 docker compose up -d

# Every email fails: three retries, then the dead-letter queue orders.email.dlq
FAKE_MAIL_FAILURE_RATE=1 EMAIL_RETRY_DELAYS_SECONDS=2,3,4 docker compose up -d

# Several workers share the work; an order still expires only once
docker compose up -d --scale worker=3

# Sent emails and failed attempts
docker compose logs -f worker

# Back to the defaults
docker compose up -d
```

`docker compose stop rabbitmq` shows that ordering and payment keep working without the broker; expiry and email catch up after `docker compose start rabbitmq`.

## Architecture

### Proposed production architecture

```mermaid
flowchart LR
  user([Customer]) -->|HTTPS| cdn[CDN: React app]
  user -->|HTTPS| lb[Load balancer, TLS, rate limits]
  lb -->|HTTP| api[API instances]
  auth[Authentication service] -.->|identity| api
  api -->|orders, stock, outbox| db[(PostgreSQL primary and standby)]
  worker[Worker instances] -->|outbox, expiry, email status| db
  worker <-->|AMQP messages| mq[[RabbitMQ cluster, quorum queues]]
  worker -->|confirmation email| mail[Email provider]
  api -.->|telemetry| obs[Logs, metrics, alerts]
  worker -.->|telemetry| obs
```

| Component | Responsibility |
|---|---|
| React app | Catalogue, cart, checkout, orders. Calculates no money |
| API | Validates requests, applies the business rules, writes to PostgreSQL only |
| Worker | Publishes the outbox, expires orders, sends emails |
| PostgreSQL | Source of truth: orders, stock, coupons, outbox. Its transactions and row locks keep concurrent requests correct |
| RabbitMQ | Delays expiry messages, retries emails, keeps failed ones |

| Status | Components |
|---|---|
| Implemented | React app, API, worker, PostgreSQL, RabbitMQ, transactional outbox, retry and dead-letter queues |
| Simulated | Payment (the customer chooses the outcome), refund, email provider (writes to the log, can be told to fail) |
| Needed for production | Authentication, load balancer and TLS, broker and database replicas, secrets management, monitoring and alerts, CI/CD |

### Two asynchronous flows

A change and the message about it are written in one database transaction (**transactional outbox**), so neither can be lost on its own. The worker publishes the messages afterwards.

```mermaid
flowchart LR
  outbox[(outbox)] --> delay[[delay queue: 10 min]]
  delay --> expiry[[orders.expiry]]
  expiry --> expire[ExpireOrder]
  outbox --> email[[orders.email]]
  email --> send[Send confirmation]
  send -->|failed| retry[[retry: 5s, 30s, 120s]]
  retry --> email
  send -->|no retries left| dlq[[dead-letter queue]]
```

More detail, including the database diagram: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technical decisions

| Decision | Reason |
|---|---|
| Separate API and worker processes from one codebase | They scale and fail independently, and share the business rules |
| Clean Architecture with a small domain model on the backend | Order rules are plain TypeScript, tested without a database or framework |
| Strategy pattern for discounts and VAT | A new discount type or country is a new strategy, not another condition |
| PostgreSQL with Prisma | Money and stock need transactions and row locks |
| Row lock **and** conditional update for pay, expire and refund | Two concurrent requests cannot both succeed |
| Time taken from the database, after the lock | Instances may have different clocks, and a deadline can pass while waiting for a lock |
| RabbitMQ delay queue with dead-lettering for expiry | No polling of the orders table; the worker checks the database again before cancelling |
| Money as integers in minor units | No floating-point errors; rounding happens only where the rules say so (per line, half-up) |
| Plain folders on the frontend, no state or form library | Four pages: more structure would be more code to explain than it saves |
| Shared Zod schemas in `packages/contracts` | Front and back agree on the API by type |

## Business assumptions

The brief leaves these open. Full list with requirement IDs: [docs/SPEC.md](docs/SPEC.md).

| Question | Decision | Why |
|---|---|---|
| When is stock taken? | When the order is created, returned on expiry or refund | A customer never pays for goods that are gone; ten minutes limits how long stock is blocked |
| What does backorder reserve? | What is in stock, `min(quantity, stock)`; exactly that is returned | Stock never goes negative and returns are exact |
| Is a coupon reusable? | No. One per order; released if the order expires, not returned after a refund | A personal discount is normally used once |
| How does a category coupon apply? | Only to lines of that category; rejected if none match | Silently discounting nothing would surprise the customer |
| Discount before or after VAT? | Before, per line, rounded half-up | VAT is charged on the price actually paid |
| Which currency and VAT rate? | Currency from the customer, VAT from the delivery country (GB 20%, IE 23%) | They are separate fields in the customer data |
| Product without a price in the currency? | Cannot be ordered. The seeded products all have both prices, but the price list is optional | Converting currencies would invent a price |
| What happens after a failed payment? | The attempt is stored, the status stays `pending`, retry until the deadline | A declined card should not force a new order |
| Paying an order that is already paid? | Refused with a conflict | An order is paid once |
| What are catalogue prices before the email is known? | Both currencies, without VAT | Currency and VAT depend on the customer |
| What does an order remember? | Product names, prices, VAT rate and the discount as an amount | Later changes to products or coupons cannot alter it |
| How is the email matched? | Ignoring case and surrounding spaces | A capital letter should not reject a real customer |
| Payment at the deadline, before expiry ran? | Rejected | The 10 minutes are a rule, not a side effect of the worker |
| Order status after expiry? | `cancelled`, payment status `expired` | The brief names only the payment status |
| Is a refund immediate? Time limit? | Immediate, no time limit | There is no provider to wait for and no return policy in the brief |
| Customer counters? | Completed +1 on payment and −1 on refund, abandoned +1 on expiry | A refunded order is not a completed purchase |
| Email for an order refunded before it was sent? | Still sent | The payment happened and should be on record |
| Which orders can a customer list? | Those of the entered email | The brief excludes authentication |
| Double click or retry on order creation? | An idempotency key returns the same order | One intention must create one order |
| Quantity limit? | 1,000 per product | Stops absurd orders and keeps amounts within the column type |

## Tests

Requires Node 24 and a running Docker (tests start their own PostgreSQL and RabbitMQ).

```bash
corepack enable
pnpm install
pnpm test        # also: pnpm lint, pnpm typecheck
```

The choice of scenarios follows the risks:

| Risk | Covered by |
|---|---|
| Wrong money | Unit tests of VAT, discounts, coupons and rounding |
| Selling the same stock twice, paying twice | Parallel requests against a real database |
| Payment racing with expiry | Tests that hold a row lock across the deadline |
| Lost or duplicated messages | Real RabbitMQ: broker outage, duplicates, retries, dead-lettering |
| Misleading interface | Component tests: allowed actions, lost responses, invalid input |

### End-to-end

Real browser, real API, database, broker and worker. The run starts its own copy of the application on separate ports and removes it afterwards, so a running shop keeps its data. It takes one to a few minutes.

```bash
pnpm --filter @fena/web exec playwright install chromium   # once
pnpm test:e2e
```

[Scenarios](apps/web/e2e/orders.spec.ts): buying with a coupon after a failed payment, refund with stock returned, expiry on an open page (30-second window), refused orders, and a purchase on a phone-sized screen.

## Production readiness

- **Access:** authentication, ownership checks on every order, rate limiting.
- **Payments:** a real provider with signed webhooks, idempotency keys and reconciliation; refunds become asynchronous.
- **Email:** a provider with idempotency keys; an alert and a replay tool for the dead-letter queue.
- **Reliability:** quorum queues, a database standby and tested backups, a periodic sweep for orders whose expiry message was lost.
- **Operations:** structured logs, metrics (queue depth, outbox age, failed emails), tracing, health checks for the worker, CI/CD, secrets outside the compose file.
- **Data:** pagination, cleanup of published outbox rows, `BIGINT` amounts if prices grow.
- **Scale:** more API and worker instances (the outbox is read with `SKIP LOCKED`), a connection pooler, read replicas for lists, caching of the catalogue.

## Known limitations

- No authentication: knowing an email or an order ID gives access to the order.
- A second confirmation email is possible if the worker or database fails between sending and recording it.
- If the broker loses an expiry message the order stays `pending`; payment is still refused.
- The order list is not paginated.
- A database outage longer than the email retries (about 2.5 minutes) sends the message to the dead-letter queue, to be replayed by hand.

The complete list is in [docs/SPEC.md](docs/SPEC.md#known-limitations).

## AI-assisted development

I used Claude Code for planning, implementation and review. I set the architectural direction, answered its questions about open business rules, and approved every stage and commit.

- **Process:** the requirements were written down with IDs first, then built test-first in stages, each reviewed before the next. A second AI session reviewed the stages independently.
- **Research:** VAT rates were checked on the official pages linked in [docs/SPEC.md](docs/SPEC.md).

Representative interactions (translated from Ukrainian and shortened):

| Prompt or finding | Result |
|---|---|
| "Before writing the plan, interview me about the decisions." | Stock reservation, coupon use, retries and refund behaviour were decided before any code |
| My design: an outbox message, a 10-minute delay, a worker that checks again and updates atomically | Became the expiry flow. While building it, a gap showed up: a message published late would have waited a full extra window |
| "Write the tests first, see them fail, then write the code." Concurrency tests were then checked by removing the safeguards | One test still passed without them, so it was strengthened |
| Review finding: a failing duplicate could overwrite `sent` and email the customer twice | Reproduced in a test, then fixed |
| "The app is small, this structure is not justified." | Feature-Sliced Design was replaced with plain folders |

Working notes for the assistant are in [CLAUDE.md](CLAUDE.md), planning documents in [docs/](docs/README.md).
