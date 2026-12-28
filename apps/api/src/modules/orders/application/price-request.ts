import { DomainError } from '../domain/domain-error.js';
import type { RequestedLine } from '../domain/order-lines.js';
import { Order, type OrderCustomer } from '../domain/order.js';
import type { Repositories } from './ports/unit-of-work.js';

export interface OrderRequest {
  email: string;
  items: RequestedLine[];
  couponCode?: string;
}

export async function findCustomer(
  repositories: Repositories,
  email: string,
): Promise<OrderCustomer> {
  const customer = await repositories.customers.findByEmail(email.trim().toLowerCase());
  if (!customer) {
    throw new DomainError('CUSTOMER_NOT_FOUND', 'No customer with this email');
  }
  return customer;
}

/** Loads what the order needs and applies the rules. Shared by quote and create. */
export async function priceRequest(
  repositories: Repositories,
  request: { customer: OrderCustomer; lines: RequestedLine[]; couponCode?: string },
  paymentWindowSeconds: number,
  { lock }: { lock: boolean },
): Promise<Order> {
  const { customer, lines, couponCode } = request;

  // Lock order is the same everywhere: coupon, then products by ID.
  let coupon = null;
  if (couponCode) {
    coupon = await repositories.coupons.find(customer.id, couponCode, { lock });
    if (!coupon) {
      throw new DomainError('COUPON_NOT_FOUND', 'Coupon not found');
    }
    if (await repositories.coupons.isInUse(coupon.id)) {
      throw new DomainError('COUPON_ALREADY_USED', 'Coupon has already been used');
    }
  }

  const products = await repositories.products.findByIds(
    lines.map((line) => line.productId),
    { lock },
  );

  return Order.place({
    customer,
    lines,
    products,
    coupon,
    now: await repositories.now(),
    paymentWindowSeconds,
  });
}
