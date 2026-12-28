import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../shared/infrastructure/config/env.js';
import { CreateOrder } from './application/create-order.js';
import { OrderQueries } from './application/order-queries.js';
import { PayOrder } from './application/pay-order.js';
import { OrderingSettings } from './application/ordering-settings.js';
import { UnitOfWork } from './application/ports/unit-of-work.js';
import { QuoteOrder } from './application/quote-order.js';
import { RefundOrder } from './application/refund-order.js';
import { PrismaUnitOfWork } from './infrastructure/prisma-unit-of-work.js';
import { OrdersController } from './presentation/orders.controller.js';

@Module({
  controllers: [OrdersController],
  providers: [
    { provide: UnitOfWork, useClass: PrismaUnitOfWork },
    {
      provide: OrderingSettings,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): OrderingSettings => ({
        paymentWindowSeconds: config.get('PAYMENT_WINDOW_SECONDS', { infer: true }),
      }),
    },
    CreateOrder,
    QuoteOrder,
    PayOrder,
    RefundOrder,
    OrderQueries,
  ],
})
export class OrdersModule {}
