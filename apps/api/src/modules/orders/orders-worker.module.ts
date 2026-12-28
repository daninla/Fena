import { Module } from '@nestjs/common';
import { ExpiryConsumer } from './infrastructure/messaging/expiry-consumer.js';
import { OrdersWorker } from './infrastructure/messaging/orders-worker.js';
import { OrdersCoreModule } from './orders-core.module.js';

/** The background side of the orders module. */
@Module({
  imports: [OrdersCoreModule],
  providers: [ExpiryConsumer, OrdersWorker],
})
export class OrdersWorkerModule {}
