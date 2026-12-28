# Progress

| # | Stage | Status |
|---|---|---|
| 1 | Bootstrap | Done |
| 2 | Scaffold | Done |
| 3 | Domain and pricing | Done |
| 4 | API | Done |
| 5 | Worker | Done |
| 6 | Web | Done |
| 7 | End-to-end | Done |
| 8 | Delivery | Done, apart from publishing the repository |

## Log
- 2026-12-28: repository, folder structure and documentation created. No application code yet.
- 2026-12-28: scaffold: workspace, API and worker, web app, database schema with invariants, seed, tests, lint boundaries, Docker Compose. API tests moved from Jest to Vitest. No order logic yet.
- 2026-12-28: domain layer: Money, order lines, VAT and discount strategies, coupon rules, price calculation, order lifecycle. VAT rates verified. No persistence yet.
- 2026-12-28: 4a: catalogue, quote and order creation with stock reservation, single-use coupon and idempotency; expiry message written to the outbox. Fixed: the web proxy lost the API after its container was recreated.
- 2026-12-28: repositories split into one interface and one Prisma class each; the empty `customers` module removed (customer data shares the order transaction).
- 2026-12-28: simplification: one `Order` aggregate (creation, amounts, lifecycle) instead of several order types; small files merged.
- 2026-12-28: 4b: order list and details, simulated payment, full refund, one error format. The confirmation message is written to the outbox; sending and expiry come with the worker.
- 2026-12-28: 5a: outbox relay and order expiry through RabbitMQ delay queues. Changed from the plan: a message published late skips the delay queue, which would otherwise have added a whole payment window. Confirmation messages stay in the outbox until 5b.
- 2026-12-28: 5b: confirmation email with retry queues, a dead-letter queue, protection against sending twice and a fake mail server with configurable failures.
- 2026-12-28: 6a: catalogue with prices in both currencies, cart, checkout with coupon and server quote, a first order page. Checked in Chrome at phone and desktop widths.
- 2026-12-28: 6b: order list by email, order details, simulated payment, refund, countdown and polling while unpaid. Full flow checked in Chrome at phone and desktop widths.
- 2026-12-28: project README written ahead of stage 7.
- 2026-12-28: end-to-end browser tests: buy, refund, expiry, refused orders, phone screen. Published ports became configurable so the tests run beside a local stack.
- 2026-12-28: final check against the brief: clean clone, restarts of the database, broker and whole stack, three workers. Patched two vulnerable transitive dependencies of the Prisma CLI.
