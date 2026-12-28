import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';
import type { CustomerRepository } from '../../application/ports/customer-repository.js';

export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly db: Prisma.TransactionClient) {}

  findByEmail(email: string) {
    return this.db.customer.findUnique({ where: { email } });
  }
}
