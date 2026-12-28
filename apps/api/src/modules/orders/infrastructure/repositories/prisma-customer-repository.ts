import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';
import type { CustomerRepository } from '../../application/ports/customer-repository.js';

export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly db: Prisma.TransactionClient) {}

  findByEmail(email: string) {
    return this.db.customer.findUnique({ where: { email } });
  }

  findContact(id: string) {
    return this.db.customer.findUnique({ where: { id }, select: { name: true, email: true } });
  }

  async countAbandonedOrder(customerId: string) {
    await this.db.customer.update({
      where: { id: customerId },
      data: { abandonedOrdersCount: { increment: 1 } },
    });
  }

  async changeCompletedOrders(customerId: string, delta: 1 | -1) {
    await this.db.customer.update({
      where: { id: customerId },
      data: { completedOrdersCount: { increment: delta } },
    });
  }
}
