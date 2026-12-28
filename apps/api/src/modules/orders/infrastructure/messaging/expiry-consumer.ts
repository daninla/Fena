import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { ExpireOrder, type ExpiryOutcome } from '../../application/expire-order.js';

const payloadSchema = z.object({ orderId: z.uuid() });

@Injectable()
export class ExpiryConsumer {
  private readonly logger = new Logger(ExpiryConsumer.name);

  constructor(private readonly expireOrder: ExpireOrder) {}

  /** Returns `retry` when the message has to come back later. */
  async handle(payload: unknown): Promise<'done' | 'retry'> {
    const message = payloadSchema.safeParse(payload);
    if (!message.success) {
      this.logger.error(`Ignoring a malformed message: ${JSON.stringify(payload)}`);
      return 'done';
    }

    let outcome: ExpiryOutcome;
    try {
      outcome = await this.expireOrder.execute(message.data.orderId);
    } catch (error) {
      // For example the database is down: wait instead of redelivering at once.
      this.logger.error(error);
      return 'retry';
    }
    return outcome === 'not-due' ? 'retry' : 'done';
  }
}
