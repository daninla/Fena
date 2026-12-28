import { DomainError } from '../domain/domain-error.js';
import type { Order, PaymentStatus } from '../domain/order.js';
import type { Repositories } from './ports/unit-of-work.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadOrder(
  repositories: Repositories,
  id: string,
  options: { lock: boolean },
): Promise<Order> {
  // Anything else cannot be an order, and the database would reject it as a UUID.
  const order = uuid.test(id) ? await repositories.orders.findById(id, options) : null;
  if (!order) {
    throw new DomainError('ORDER_NOT_FOUND', 'Order not found');
  }
  return order;
}

/** The row is already locked; the condition is a second line of defence. */
export async function saveStatus(
  repositories: Repositories,
  order: Order,
  expected: PaymentStatus,
): Promise<void> {
  if (!(await repositories.orders.updateStatus(order, expected))) {
    throw new DomainError('ORDER_STATE_CHANGED', 'The order was changed by another request');
  }
}
