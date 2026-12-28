# Architecture

## Stack

| Area | Choice | Reason |
|---|---|---|
| Repository | pnpm monorepo | One clone, one start command, shared API contracts |
| Backend | NestJS, TypeScript | Dependency injection and modules fit layered design |
| Database | PostgreSQL, Prisma | Transactions and row locks for stock and payments; typed migrations |
| Messaging | RabbitMQ | Retries, dead-lettering and delayed expiry |
| Frontend | React, Vite, React Router, TanStack Query, Tailwind | Server state in TanStack Query, the cart in a React context. Two short forms need no form or state library |
| Tests | Vitest (API and web), Testing Library, Testcontainers, Playwright | One runner; NestJS 12 is ESM and uses Vitest itself. Real database and broker where concurrency matters |
| Versions | Node 24, NestJS 12, Prisma 7, TypeScript 6 | TypeScript 7 is not supported by typescript-eslint (`<6.1.0`). The Prisma CLI is at 8 while `@prisma/client` and the pg adapter are still at 7, so all three are pinned to one version |
| Local run | Docker Compose | One command for the reviewer |

## Folder structure

```
apps/
  api/
    prisma/                  schema, migrations, seed
    src/
      main.ts                HTTP entry point
      worker.ts              outbox relay and consumers
      shared/infrastructure/ Prisma client, config, logger (used by all modules)
      modules/
        orders/
          domain/            Order aggregate, Money, pricing strategies
          application/       use cases, ports/ (unit of work, repository and outbox interfaces, mailer)
          infrastructure/    repositories/ (Prisma, outbox), messaging/ (broker, relay, consumers), fake mailer
          presentation/      HTTP controllers
          orders-core.module.ts    use cases, shared by both processes
          orders.module.ts         HTTP side (api process)
          orders-worker.module.ts  background side (worker process)
        catalog/             read only
    test/                    integration, e2e
  web/
    src/
      main.tsx, App.tsx      entry point, providers and routes
      pages/                 catalog, checkout, orders, order details
      components/            UI parts that the pages are built from
      api/                   HTTP calls, typed by the shared contracts
      lib/                   cart state, products query, idempotency key, money and status formatting
    e2e/                     Playwright
packages/contracts/          API DTOs and Zod schemas
```

Code moves to `shared/` only when a second module needs it.

`api` and `worker` are two processes built from one codebase, so they scale separately.

## Components

```mermaid
flowchart LR
  web[React SPA] -->|HTTP| api[API]
  api --> db[(PostgreSQL)]
  worker[Worker] --> db
  worker <--> mq[[RabbitMQ]]
  worker --> mail[Fake mailer]
```

The API only writes to the database. Orders and payments keep working when the broker is down.

## Database

```mermaid
erDiagram
  customers ||--o{ discount_coupons : owns
  customers ||--o{ orders : places
  discount_coupons |o--o{ orders : applied_to
  orders ||--|{ order_items : contains
  products ||--o{ order_items : referenced_by
  orders ||--o{ payment_attempts : has
  orders ||--o| refunds : has
  orders ||--o{ email_notifications : triggers

  customers {
    string id PK
    string name
    string email UK
    string delivery_country
    string order_currency
    int completed_orders_count
    int abandoned_orders_count
  }
  discount_coupons {
    uuid id PK
    string customer_id FK
    string code
    boolean expired
    int discount_percentage
    string category
  }
  products {
    string id PK
    string name
    string short_description
    int in_stock
    boolean allow_selling_when_out_of_stock
    string category
    int price_gbp_minor
    int price_eur_minor
  }
  orders {
    uuid id PK
    string customer_id FK
    uuid coupon_id FK
    string order_status
    string payment_status
    string currency
    string delivery_country
    int vat_rate_bps
    int subtotal_minor
    int discount_minor
    int vat_minor
    int total_minor
    string coupon_code
    string idempotency_key UK
    timestamp created_at
    timestamp expires_at
  }
  order_items {
    uuid id PK
    uuid order_id FK
    string product_id FK
    string product_name
    int unit_price_minor
    int quantity
    int reserved_quantity
    int discount_minor
    int vat_minor
    int total_minor
  }
  payment_attempts {
    uuid id PK
    uuid order_id FK
    string outcome
    timestamp created_at
  }
  refunds {
    uuid id PK
    uuid order_id FK
    int amount_minor
    timestamp created_at
  }
  email_notifications {
    uuid id PK
    uuid order_id FK
    string type
    string status
    int attempts
  }
  outbox_messages {
    uuid id PK
    string type
    json payload
    timestamp created_at
    timestamp published_at
  }
```

Constraints: unique `(customer_id, code)`, unique `refunds.order_id`, unique `(order_id, type)` for emails, `in_stock >= 0`, `quantity > 0`. Single-use coupons: partial unique index on `orders(coupon_id)` where `payment_status <> 'expired'`.

## Asynchronous flows

**Transactional outbox.** A state change and its message are written in one transaction. The worker reads unpublished rows with `FOR UPDATE SKIP LOCKED`, publishes with publisher confirms, then marks them published. Delivery is at least once, so consumers are idempotent. Queues are durable and acknowledged manually.

**Expiry.**

```mermaid
flowchart LR
  outbox[(outbox)] -->|relay: fresh| delay[[delay queue]]
  outbox -->|relay: late or overdue| process[[orders.expiry]]
  delay -->|TTL passes| process
  process --> consumer[ExpireOrder]
  consumer -->|not due yet| recheck[[recheck queue]]
  recheck -->|short TTL| process
```

1. Order creation writes an `order.expire` message to the outbox.
2. The relay puts a fresh message into a delay queue whose TTL is the payment window. One published more than 5 seconds late would outlive its order there, so it goes straight to processing.
3. When the TTL ends, RabbitMQ dead-letters the message to `orders.expiry`.
4. `ExpireOrder` locks the order row, reads `clock_timestamp()` and, if the order is still unpaid and overdue, cancels it: status, stock and counter in one transaction. The coupon is free again because expired orders do not count.
5. A message that is early, or that failed (database down), waits in the recheck queue (at most 5 seconds) and returns.

The TTL is fixed per queue because RabbitMQ dead-letters only from the head of a queue.

**Email.**

```mermaid
flowchart LR
  outbox[(outbox)] -->|relay| process[[orders.email]]
  process --> consumer[SendOrderConfirmation]
  consumer -->|failed| retry[[retry queue per delay]]
  retry -->|delay passes| process
  consumer -->|no retries left| dlq[[orders.email.dlq]]
```

1. A successful payment writes an `order.confirmation` message to the outbox; the payment response never waits for email.
2. `SendOrderConfirmation` skips an email already recorded as sent, sends outside any database transaction and records the attempt.
3. A failure goes to a retry queue (by default 5, 30 and 120 seconds, `EMAIL_RETRY_DELAYS_SECONDS`). After the last one the message is kept in `orders.email.dlq` and the notification is marked `failed`.
4. The mail server is simulated: it logs the email, and `FAKE_MAIL_FAILURE_RATE` (0 to 1) makes it fail.

A message is acknowledged only after its retry or dead-letter copy is confirmed by the broker.

## Creating an order

One transaction, in this order, so that concurrent requests cannot break a rule:
1. Advisory lock on the idempotency key, then look the key up.
2. Find the customer; lock the coupon row and check it is unused.
3. Lock the products in ID order, apply the domain rules, take stock.
4. Read the time from the database, save the order and the expiry message in the outbox.

## Paying and refunding

One transaction: lock the order row, read the database time, apply the rule of the `Order` aggregate, then save the status (only if it is still the expected one) together with the attempt or refund, stock, customer counter and outbox message.

Every failed request is answered with `{ code, message }`; unexpected errors reveal no details.

## Key decisions
- **Plain frontend folders** instead of Feature-Sliced Design: with four pages, layers and public indexes would add more structure than code.
- **Strategy pattern** for discounts (none, whole order, category) and VAT by country, inside the domain.
- **Conditional updates** for pay, expire and refund: concurrent callers cannot both win.
- **Unit of work port**, so use cases get atomic changes without depending on Prisma.
- **Stock reservation** in product ID order, to avoid deadlocks.
