import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import type { Env } from '../../shared/infrastructure/config/env.js';
import { CreateOrder } from './application/create-order.js';
import { UnitOfWork } from './application/ports/unit-of-work.js';
import { QuoteOrder } from './application/quote-order.js';
import { PrismaUnitOfWork } from './infrastructure/prisma-unit-of-work.js';
import { DomainErrorFilter } from './presentation/domain-error.filter.js';
import { OrdersController } from './presentation/orders.controller.js';

/** Use cases know nothing about NestJS, so they are wired here. */
const useCase = <T>(type: new (unitOfWork: UnitOfWork, window: number) => T) => ({
  provide: type,
  inject: [UnitOfWork, ConfigService],
  useFactory: (unitOfWork: UnitOfWork, config: ConfigService<Env, true>) =>
    new type(unitOfWork, config.get('PAYMENT_WINDOW_SECONDS', { infer: true })),
});

@Module({
  controllers: [OrdersController],
  providers: [
    { provide: UnitOfWork, useClass: PrismaUnitOfWork },
    useCase(CreateOrder),
    useCase(QuoteOrder),
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
})
export class OrdersModule {}
