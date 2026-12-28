import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import type { Env } from '../../shared/infrastructure/config/env.js';
import { CreateOrder } from './application/create-order.js';
import { OrderingSettings } from './application/ordering-settings.js';
import { UnitOfWork } from './application/ports/unit-of-work.js';
import { QuoteOrder } from './application/quote-order.js';
import { PrismaUnitOfWork } from './infrastructure/prisma-unit-of-work.js';
import { DomainErrorFilter } from './presentation/domain-error.filter.js';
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
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
})
export class OrdersModule {}
