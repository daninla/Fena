import type { Order } from '../../domain/order.js';

export interface OrderRepository {
  /** Makes concurrent requests with the same key wait for each other. */
  lockIdempotencyKey(key: string): Promise<void>;
  findByIdempotencyKey(key: string): Promise<Order | null>;
  create(order: Order, idempotencyKey: string): Promise<Order>;
}
