import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type { Broker } from './broker.js';
import type { expiryQueues } from './expiry-queues.js';
import { expiryRoute } from './expiry-route.js';

const POLL_MS = 1_000;

interface PendingMessage {
  id: string;
  payload: { orderId: string; expiresAt: string };
  now: Date;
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
    private readonly queues: ReturnType<typeof expiryQueues>,
    private readonly paymentWindowMs: number,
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
        const messages = await transaction.$queryRaw<PendingMessage[]>`
          SELECT id, payload, clock_timestamp() AS now FROM outbox_messages
          WHERE published_at IS NULL AND type = 'order.expire'
          ORDER BY created_at
          LIMIT 50
          FOR UPDATE SKIP LOCKED`;

        for (const { id, payload, now } of messages) {
          const remainingMs = Date.parse(payload.expiresAt) - now.getTime();
          const queue = this.queues[expiryRoute(remainingMs, this.paymentWindowMs)];
          try {
            await this.broker.publish(queue.name, { orderId: payload.orderId });
          } catch (error) {
            // Stop here but keep what is already marked; the rest is retried.
            this.logger.warn(`Publish failed: ${String(error)}`);
            break;
          }
          await transaction.outboxMessage.update({
            where: { id },
            data: { publishedAt: now },
          });
        }
      },
      { timeout: 20_000 },
    );
  }
}
