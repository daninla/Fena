import type { Order, PaymentStatus } from '../../domain/order.js';

export interface OrderRepository {
  /** Makes concurrent requests with the same key wait for each other. */
  lockIdempotencyKey(key: string): Promise<void>;
  findByIdempotencyKey(key: string): Promise<Order | null>;
  create(order: Order, idempotencyKey: string): Promise<Order>;
  /** `lock` makes concurrent changes of one order wait for each other. */
  findById(id: string, options: { lock: boolean }): Promise<Order | null>;
  /** Newest first. */
  findByCustomer(customerId: string): Promise<Order[]>;
  /** Saves the statuses only if the payment status is still the expected one. */
  updateStatus(order: Order, expected: PaymentStatus): Promise<boolean>;
  addPaymentAttempt(orderId: string, outcome: 'succeeded' | 'failed'): Promise<void>;
  addRefund(orderId: string, amountMinor: number): Promise<void>;
}
