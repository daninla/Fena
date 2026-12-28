import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/infrastructure/config/env.js';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import { Broker } from './broker.js';
import { EmailConsumer } from './email-consumer.js';
import { emailQueues } from './email-queues.js';
import { ExpiryConsumer } from './expiry-consumer.js';
import { expiryQueues } from './expiry-queues.js';
import { expiryRoute } from './expiry-route.js';
import { OutboxRelay, type Destination, type OutboxMessage } from './outbox-relay.js';

/** Starts and stops the background work of the orders module. */
@Injectable()
export class OrdersWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private broker: Broker | undefined;
  private relay: OutboxRelay | undefined;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly expiry: ExpiryConsumer,
    private readonly email: EmailConsumer,
  ) {}

  onApplicationBootstrap(): void {
    const windowSeconds = this.config.get('PAYMENT_WINDOW_SECONDS', { infer: true });
    const expiry = expiryQueues(windowSeconds);
    const email = emailQueues(this.config.get('EMAIL_RETRY_DELAYS_SECONDS', { infer: true }));
    const broker = new Broker(this.config.get('RABBITMQ_URL', { infer: true }), [
      ...Object.values(expiry),
      email.process,
      ...email.retry,
      email.dead,
    ]);

    // In both consumers: if a publish fails, the original is not acknowledged and returns.
    broker.consume(expiry.process.name, async (payload) => {
      if ((await this.expiry.handle(payload)) === 'retry') {
        await broker.publish(expiry.recheck.name, payload as object);
      }
    });

    broker.consume(email.process.name, async (payload) => {
      const result = await this.email.handle(payload, email.retry.length);
      if (result.outcome === 'done') return;

      const { orderId, attempt } = result.message;
      if (result.outcome === 'retry') {
        const queue = email.retry[attempt - 1]!;
        await broker.publish(queue.name, { orderId, attempt: attempt + 1 });
      } else {
        await broker.publish(email.dead.name, result.message);
        await this.email.giveUp(orderId);
      }
    });

    const windowMs = windowSeconds * 1000;
    const destination = ({ type, payload, now }: OutboxMessage): Destination => {
      const { orderId, expiresAt } = payload;
      if (type === 'order.confirmation') {
        return { queue: email.process.name, payload: { orderId, attempt: 1 } };
      }
      const remainingMs = Date.parse(expiresAt!) - now.getTime();
      return { queue: expiry[expiryRoute(remainingMs, windowMs)].name, payload: { orderId } };
    };

    this.broker = broker;
    this.relay = new OutboxRelay(this.prisma, broker, destination);
    this.relay.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.relay?.stop();
    await this.broker?.close();
  }
}
