import type { OrderCustomer } from '../../domain/order.js';

export interface CustomerRepository {
  findByEmail(email: string): Promise<OrderCustomer | null>;
}
