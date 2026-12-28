import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { SendOrderConfirmation } from '../../application/send-order-confirmation.js';

const payloadSchema = z.object({ orderId: z.uuid(), attempt: z.number().int().positive() });
type EmailMessage = z.infer<typeof payloadSchema>;

export type EmailResult =
  | { outcome: 'done' }
  | { outcome: 'retry' | 'dead'; message: EmailMessage };

@Injectable()
export class EmailConsumer {
  private readonly logger = new Logger(EmailConsumer.name);

  constructor(private readonly confirmation: SendOrderConfirmation) {}

  async handle(payload: unknown, retries: number): Promise<EmailResult> {
    const parsed = payloadSchema.safeParse(payload);
    if (!parsed.success) {
      this.logger.error(`Ignoring a malformed message: ${JSON.stringify(payload)}`);
      return { outcome: 'done' };
    }
    const message = parsed.data;

    try {
      await this.confirmation.execute(message.orderId);
      return { outcome: 'done' };
    } catch (error) {
      this.logger.warn(`Attempt ${message.attempt} for ${message.orderId}: ${String(error)}`);
      return { outcome: message.attempt <= retries ? 'retry' : 'dead', message };
    }
  }

  async giveUp(orderId: string): Promise<void> {
    this.logger.error(`No retries left for the confirmation of ${orderId}`);
    try {
      await this.confirmation.giveUp(orderId);
    } catch (error) {
      // The message is already safe in the dead-letter queue.
      this.logger.error(error);
    }
  }
}
