import type { OrderCoupon } from '../../domain/order.js';

export interface CouponRepository {
  /** `lock` holds the row until the unit of work ends. */
  find(customerId: string, code: string, options: { lock: boolean }): Promise<OrderCoupon | null>;
  /** True while an order that has not expired holds the coupon. */
  isInUse(couponId: string): Promise<boolean>;
}
