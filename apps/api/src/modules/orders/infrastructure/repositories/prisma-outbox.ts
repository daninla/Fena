import type { Outbox } from '../../application/ports/outbox.js';
import type { DatabaseClient } from './database-client.js';

export class PrismaOutbox implements Outbox {
  constructor(private readonly db: DatabaseClient) {}

  async add(type: string, payload: Record<string, string>) {
    await this.db.outboxMessage.create({ data: { type, payload } });
  }
}
