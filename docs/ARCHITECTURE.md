# Architecture

## Stack

| Area | Choice | Reason |
|---|---|---|
| Repository | pnpm monorepo | One clone, one start command, shared API contracts |
| Backend | NestJS, TypeScript | Dependency injection and modules fit layered design |
| Database | PostgreSQL, Prisma | Transactions and row locks for stock and payments; typed migrations |
| Messaging | RabbitMQ | Retries, dead-lettering and delayed expiry |
| Frontend | React, Vite, React Router, TanStack Query, Zustand, React Hook Form, Zod, Tailwind | Server state and cart state kept apart |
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
          infrastructure/    repositories/ (Prisma, outbox), RabbitMQ, fake mailer
          presentation/      HTTP controllers, queue consumers
        catalog/             read only
    test/                    integration, e2e
  web/
    src/
      app/                   providers, router, styles
      pages/                 catalog, checkout, orders, order-details
      widgets/               header, cart-summary, order-list, order-summary
      features/              add-to-cart, apply-coupon, create-order,
                             simulate-payment, request-refund, find-orders
      entities/              product, cart, order
      shared/                api, ui, lib, config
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
1. Order creation writes an `ExpireOrder` message.
2. The relay puts it in a delay queue with a fixed TTL; if the order is already overdue, straight into the processing queue.
3. When the TTL ends, the message is dead-lettered to the processing queue.
4. The consumer locks the order row, reads `clock_timestamp()` and runs a conditional update: `pending` and `expires_at` not later than that time. Stock, coupon and counter change in the same transaction.
5. A message that arrives early goes to a short recheck queue.

The TTL is fixed per queue because RabbitMQ dead-letters only from the head of a queue.

**Email.** Payment writes a message to the outbox. The consumer sends through a fake mailer with configurable failures. A failure moves the message through delayed retry queues and finally to a dead-letter queue.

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
- **Strategy pattern** for discounts (none, whole order, category) and VAT by country, inside the domain.
- **Conditional updates** for pay, expire and refund: concurrent callers cannot both win.
- **Unit of work port**, so use cases get atomic changes without depending on Prisma.
- **Stock reservation** in product ID order, to avoid deadlocks.
