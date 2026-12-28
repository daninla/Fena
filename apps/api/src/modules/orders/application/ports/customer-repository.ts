import type { OrderCustomer } from '../../domain/order.js';

export interface CustomerRepository {
  findByEmail(email: string): Promise<OrderCustomer | null>;
  changeCompletedOrders(customerId: string, delta: 1 | -1): Promise<void>;
  countAbandonedOrder(customerId: string): Promise<void>;
}
