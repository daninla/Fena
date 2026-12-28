import { Module } from '@nestjs/common';
import { OrdersCoreModule } from './orders-core.module.js';
import { OrdersController } from './presentation/orders.controller.js';

/** The HTTP side of the orders module. */
@Module({
  imports: [OrdersCoreModule],
  controllers: [OrdersController],
})
export class OrdersModule {}
