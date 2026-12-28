import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type { Broker } from './broker.js';

const POLL_MS = 1_000;

export interface OutboxMessage {
  type: 'order.expire' | 'order.confirmation';
  payload: { orderId: string; expiresAt?: string };
  /** Database time of this relay run. */
  now: Date;
}

export interface Destination {
  queue: string;
  payload: object;
}

/** Publishes what the use cases wrote to the outbox. Delivery is at least once. */
export class OutboxRelay {
  private readonly logger = new Logger(OutboxRelay.name);
  private timer: NodeJS.Timeout | undefined;
  private current: Promise<void> = Promise.resolve();
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly broker: Broker,
    private readonly destination: (message: OutboxMessage) => Destination,
  ) {}

  start(): void {
    this.current = this.relay()
      .catch((error) => this.logger.error(error))
      .finally(() => {
        if (!this.stopped) this.timer = setTimeout(() => this.start(), POLL_MS);
      });
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.current;
  }

  private async relay(): Promise<void> {
    if (!this.broker.isConnected()) return;

    await this.prisma.$transaction(
      async (transaction) => {
        // SKIP LOCKED: several workers never publish the same row at once.
        const messages = await transaction.$queryRaw<(OutboxMessage & { id: string })[]>`
          SELECT id, type, payload, clock_timestamp() AS now FROM outbox_messages
          WHERE published_at IS NULL AND type IN ('order.expire', 'order.confirmation')
          ORDER BY created_at
          LIMIT 50
          FOR UPDATE SKIP LOCKED`;

        for (const message of messages) {
          const { queue, payload } = this.destination(message);
          try {
            await this.broker.publish(queue, payload);
          } catch (error) {
            // Stop here but keep what is already marked; the rest is retried.
            this.logger.warn(`Publish failed: ${String(error)}`);
            break;
          }
          await transaction.outboxMessage.update({
            where: { id: message.id },
            data: { publishedAt: message.now },
          });
        }
      },
      { timeout: 20_000 },
    );
  }
}
