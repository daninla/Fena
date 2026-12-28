import { Module } from '@nestjs/common';
import { InfrastructureModule } from './shared/infrastructure/infrastructure.module.js';

/** Background process: the outbox relay and queue consumers are added in stage 5. */
@Module({
  imports: [InfrastructureModule],
})
export class WorkerModule {}
