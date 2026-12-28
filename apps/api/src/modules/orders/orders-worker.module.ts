import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../shared/infrastructure/config/env.js';
import { Mailer } from './application/ports/mailer.js';
import { SendOrderConfirmation } from './application/send-order-confirmation.js';
import { FakeMailer } from './infrastructure/fake-mailer.js';
import { EmailConsumer } from './infrastructure/messaging/email-consumer.js';
import { ExpiryConsumer } from './infrastructure/messaging/expiry-consumer.js';
import { OrdersWorker } from './infrastructure/messaging/orders-worker.js';
import { OrdersCoreModule } from './orders-core.module.js';

/** The background side of the orders module. */
@Module({
  imports: [OrdersCoreModule],
  providers: [
    {
      provide: Mailer,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new FakeMailer(config.get('FAKE_MAIL_FAILURE_RATE', { infer: true })),
    },
    SendOrderConfirmation,
    ExpiryConsumer,
    EmailConsumer,
    OrdersWorker,
  ],
})
export class OrdersWorkerModule {}
