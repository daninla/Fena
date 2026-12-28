# CLAUDE.md

Orders module for an existing e-commerce project. Start at [docs/README.md](docs/README.md).

## Read before working
- [docs/SPEC.md](docs/SPEC.md): requirements with IDs. The source of truth for behaviour.
- [docs/PLAN.md](docs/PLAN.md): stages and their scope.
- [docs/PROGRESS.md](docs/PROGRESS.md): where we are now.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): structure, database, async flows.

## Working agreement
- Chat with the developer in Ukrainian. Code, comments, commit messages and docs are in English.
- Ask before acting. Stop after every stage and wait for approval.
- Commit only after explicit approval. Use Conventional Commits.
- If a requirement is unclear, ask. Record the decision and the reason in SPEC.md.

## TDD (mandatory)
For each behaviour:
1. Write the test.
2. Run it and show it failing **on the assertion**, not on an import or compile error.
3. Write the minimum code.
4. Run it and show it passing.
5. Only then move on.

Scaffolding and configuration are exempt. Put requirement IDs in test names, e.g. `PAY-03: rejects payment after the deadline`.

## Reviews
At the end of every stage, and whenever a large change lands:
- remind the developer to review it against PLAN.md and SPEC.md;
- list the requirement IDs covered and any deviations;
- update PROGRESS.md.

## Code rules
- Backend: Clean Architecture + DDD. Dependencies point inwards: `presentation`/`infrastructure` → `application` → `domain`. `domain` imports no NestJS, Prisma or `packages/contracts`.
- Frontend: plain folders (`pages`, `components`, `api`, `lib`), no architectural framework. A folder is created when it gets its first file.
- Money is an integer number of minor units. Never use floats for money.
- State changes of an order are conditional updates, with side effects in the same transaction.
- Prefer a simple, justified solution over a clever one.

## Commands
- `docker compose up --build`: the whole application (web on :8080, API on :3000).
- `pnpm test`: all tests. Docker must be running.
- `pnpm test:e2e`: browser tests on a separate, throwaway stack.
- `pnpm lint`, `pnpm typecheck`, `pnpm build`.
- `pnpm --filter @fena/api exec prisma migrate dev`: new migration. CHECK constraints and partial indexes are written as SQL.
