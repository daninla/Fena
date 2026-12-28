import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/infrastructure/prisma/prisma.service.js';
import { UnitOfWork, type Repositories } from '../application/ports/unit-of-work.js';
import { createRepositories } from './repositories/create-repositories.js';

@Injectable()
export class PrismaUnitOfWork extends UnitOfWork {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((transaction) => work(createRepositories(transaction)), {
      // Parallel orders queue behind row locks, so allow for some waiting.
      maxWait: 10_000,
      timeout: 10_000,
    });
  }
}
