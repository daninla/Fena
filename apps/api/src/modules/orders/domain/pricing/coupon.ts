import { DomainError } from '../domain-error.js';
import type { Category } from '../types.js';

export interface Coupon {
  customerId: string;
  expired: boolean;
  discountPercentage: number;
  category: Category | null;
}

/** Single use (CPN-04) needs stored orders and is checked in the use case. */
export function assertCouponUsable(
  coupon: Coupon | null,
  customerId: string,
  lineCategories: (Category | null)[],
): asserts coupon is Coupon {
  // The same answer for both cases does not reveal that a code exists.
  if (!coupon || coupon.customerId !== customerId) {
    throw new DomainError('COUPON_NOT_FOUND', 'Coupon not found');
  }
  if (coupon.expired) {
    throw new DomainError('COUPON_EXPIRED', 'Coupon has expired');
  }
  if (coupon.category && !lineCategories.includes(coupon.category)) {
    throw new DomainError(
      'COUPON_NOT_APPLICABLE',
      `Coupon applies only to ${coupon.category} products`,
    );
  }
}
