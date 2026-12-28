import type { OrderCoupon } from '../../domain/place-order.js';
import type { LockOption } from './lock-option.js';

export interface CouponRepository {
  find(customerId: string, code: string, options: LockOption): Promise<OrderCoupon | null>;
  /** True while an order that has not expired holds the coupon. */
  isInUse(couponId: string): Promise<boolean>;
}
