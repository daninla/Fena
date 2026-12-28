import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ApiErrorFilter } from './api-error.filter.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { HealthController } from './shared/infrastructure/health/health.controller.js';
import { InfrastructureModule } from './shared/infrastructure/infrastructure.module.js';

/** HTTP process. It must not depend on RabbitMQ. */
@Module({
  imports: [InfrastructureModule, CatalogModule, OrdersModule],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: ApiErrorFilter }],
})
export class AppModule {}
