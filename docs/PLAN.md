# Plan

Every stage ends with a review against this file and [SPEC.md](SPEC.md), then approval. Behaviour is built test-first (see [CLAUDE.md](../CLAUDE.md)).

| # | Stage | Scope | Requirements | Done when |
|---|---|---|---|---|
| 1 | Bootstrap | Repository, folders, documentation | none | Init commit |
| 2 | Scaffold | pnpm workspace, NestJS and Vite apps, Docker Compose, Prisma schema and migrations, seed, Vitest, Testcontainers, lint with import boundaries | none | `docker compose up` starts everything; the first test suites pass |
| 3 | Domain and pricing | Money, pricing strategies, coupon rules, order state transitions | PRC-01..04, CPN-01..03, ORD-07, ORD-10; domain rules only for PAY-01..05, RFD-01, 02, MNG-03 | Unit tests green; VAT rates verified |
| 4 | API | Use cases, repositories, unit of work, endpoints: catalogue, quote, create, list, details, pay, refund | ORD-01..10, CPN-04, PRC-05, PAY-01, 02, 04, 05, RFD-01..03, MNG-01..03 | Unit and integration tests green |
| 5 | Worker | Outbox relay, expiry, email with retries and DLQ | PAY-03, EML-01..06 | Integration tests green |
| 6 | Web | Catalogue, cart, checkout, orders, order details | ORD-01, PRC-06, MNG-01..03, UI-01 | Component tests green; checked on phone and desktop widths |
| 7 | End-to-end | Playwright: create, pay, refund, expiry | main flows | E2E green |
| 8 | Delivery | README: setup, architecture diagram, implemented / simulated / production-only, decisions, assumptions, limitations, tests, production readiness, AI usage | all | Clean clone runs by the README |

## Scenarios that must be tested
- Payment and expiry racing on one order.
- Two orders for the last item in stock.
- Duplicated expiry and email messages.
- Broker unavailable: orders and payments still work, processing catches up.
- Expiry message published late (after an outage) is processed at once.
- Email sender failing temporarily and permanently.

## Seed data
Generated, since the brief gives only the structures. It covers: a GB customer paying in EUR, a product without a price in one currency, out of stock with and without backorder, expired and category coupons. Running the seed again does not reset stock.

## Technical notes
- Stage 4, idempotency (ORD-08): a key reused by another customer must not return their order; the same key with different content is rejected.
- Stage 4, stock: compute and reserve `min(quantity, stock)` atomically; return stock in the same order it was reserved (sorted in code, not by database collation).
- Stages 4 and 5, time: payment needs `expires_at > now`, expiry `expires_at <= now`, both from the database clock. Payment and expiry must use `clock_timestamp()` read after locking the order row: `now()` is the start of the transaction and may be before the deadline although the lock was granted after it.
- RabbitMQ client for stage 5: `amqplib` with `amqp-connection-manager` behind our own adapter, for direct control of dead-letter arguments, publisher confirms and manual acknowledgement.
- The relay needs a publish timeout, so a disconnected broker cannot hold a database transaction open.
- The queue TTL and the order deadline come from one setting (10 minutes; seconds in tests). A queue's TTL cannot be changed on redeclare, so the TTL is part of the queue name.
