import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/infrastructure/config/env.js';
import { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import { Broker } from './broker.js';
import { ExpiryConsumer } from './expiry-consumer.js';
import { expiryQueues } from './expiry-queues.js';
import { OutboxRelay } from './outbox-relay.js';

/** Starts and stops the background work of the orders module. */
@Injectable()
export class OrdersWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private broker: Broker | undefined;
  private relay: OutboxRelay | undefined;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
    private readonly expiry: ExpiryConsumer,
  ) {}

  onApplicationBootstrap(): void {
    const windowSeconds = this.config.get('PAYMENT_WINDOW_SECONDS', { infer: true });
    const queues = expiryQueues(windowSeconds);
    const broker = new Broker(
      this.config.get('RABBITMQ_URL', { infer: true }),
      Object.values(queues),
    );

    broker.consume(queues.process.name, async (payload) => {
      if ((await this.expiry.handle(payload)) === 'retry') {
        // If this publish fails, the original is not acknowledged and returns.
        await broker.publish(queues.recheck.name, payload as object);
      }
    });

    this.broker = broker;
    this.relay = new OutboxRelay(this.prisma, broker, queues, windowSeconds * 1000);
    this.relay.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.relay?.stop();
    await this.broker?.close();
  }
}
