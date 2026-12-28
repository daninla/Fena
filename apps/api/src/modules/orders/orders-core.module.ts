import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../shared/infrastructure/config/env.js';
import { CreateOrder } from './application/create-order.js';
import { ExpireOrder } from './application/expire-order.js';
import { OrderQueries } from './application/order-queries.js';
import { OrderingSettings } from './application/ordering-settings.js';
import { PayOrder } from './application/pay-order.js';
import { UnitOfWork } from './application/ports/unit-of-work.js';
import { QuoteOrder } from './application/quote-order.js';
import { RefundOrder } from './application/refund-order.js';
import { PrismaUnitOfWork } from './infrastructure/prisma-unit-of-work.js';

const useCases = [CreateOrder, QuoteOrder, PayOrder, RefundOrder, ExpireOrder, OrderQueries];

/** Use cases without an entry point, shared by the API and the worker. */
@Module({
  providers: [
    { provide: UnitOfWork, useClass: PrismaUnitOfWork },
    {
      provide: OrderingSettings,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): OrderingSettings => ({
        paymentWindowSeconds: config.get('PAYMENT_WINDOW_SECONDS', { infer: true }),
      }),
    },
    ...useCases,
  ],
  exports: [UnitOfWork, ...useCases],
})
export class OrdersCoreModule {}
