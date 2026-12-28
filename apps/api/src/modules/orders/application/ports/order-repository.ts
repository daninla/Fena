import type { OrderStatus, PaymentStatus } from '../../domain/order.js';
import type { NewOrder } from '../../domain/place-order.js';

export interface StoredOrder extends NewOrder {
  id: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
}

export interface OrderRepository {
  /** Makes concurrent requests with the same key wait for each other. */
  lockIdempotencyKey(key: string): Promise<void>;
  findByIdempotencyKey(key: string): Promise<StoredOrder | null>;
  create(order: NewOrder, idempotencyKey: string): Promise<StoredOrder>;
}
