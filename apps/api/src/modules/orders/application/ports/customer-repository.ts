import type { OrderCustomer } from '../../domain/order.js';

export interface CustomerRepository {
  findByEmail(email: string): Promise<OrderCustomer | null>;
  findContact(id: string): Promise<{ name: string; email: string } | null>;
  changeCompletedOrders(customerId: string, delta: 1 | -1): Promise<void>;
  countAbandonedOrder(customerId: string): Promise<void>;
}
