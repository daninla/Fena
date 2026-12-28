import type { OrderCustomer } from '../../domain/place-order.js';

export interface CustomerRepository {
  findByEmail(email: string): Promise<OrderCustomer | null>;
}
