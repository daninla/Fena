import { Module } from '@nestjs/common';
import { HealthController } from './shared/infrastructure/health/health.controller.js';
import { InfrastructureModule } from './shared/infrastructure/infrastructure.module.js';

/** HTTP process. It must not depend on RabbitMQ. */
@Module({
  imports: [InfrastructureModule],
  controllers: [HealthController],
})
export class AppModule {}
