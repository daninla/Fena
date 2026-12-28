import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';

/** The client of the current transaction. */
export type DatabaseClient = Prisma.TransactionClient;
