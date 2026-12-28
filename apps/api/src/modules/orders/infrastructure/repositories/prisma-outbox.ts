import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';
import type { Outbox } from '../../application/ports/outbox.js';

export class PrismaOutbox implements Outbox {
  constructor(private readonly db: Prisma.TransactionClient) {}

  async add(type: string, payload: Record<string, string>) {
    await this.db.outboxMessage.create({ data: { type, payload } });
  }
}
