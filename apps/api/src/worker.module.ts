import { Module } from '@nestjs/common';
import { OrdersWorkerModule } from './modules/orders/orders-worker.module.js';
import { InfrastructureModule } from './shared/infrastructure/infrastructure.module.js';

/** Background process: outbox relay and queue consumers. */
@Module({
  imports: [InfrastructureModule, OrdersWorkerModule],
})
export class WorkerModule {}
