import type { CustomerRepository } from '../../application/ports/customer-repository.js';
import type { DatabaseClient } from './database-client.js';

export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly db: DatabaseClient) {}

  findByEmail(email: string) {
    return this.db.customer.findUnique({ where: { email } });
  }
}
