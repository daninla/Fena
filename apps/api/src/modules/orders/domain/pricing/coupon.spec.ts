import { describe, expect, it } from 'vitest';
import { errorCode } from '../error-code.fixture.js';
import { assertCouponUsable, type Coupon } from './coupon.js';

const coupon: Coupon = {
  customerId: 'alice',
  expired: false,
  discountPercentage: 20,
  category: 'furniture',
};

const check = (candidate: Coupon | null, categories = ['furniture' as const]) =>
  errorCode(() => assertCouponUsable(candidate, 'alice', categories));

describe('coupon rules', () => {
  it('CPN-01: accepts the customer own valid coupon', () => {
    expect(check(coupon)).toBeUndefined();
  });

  it('CPN-01: answers the same for an unknown code and another customer code', () => {
    expect(check(null)).toBe('COUPON_NOT_FOUND');
    expect(check({ ...coupon, customerId: 'brian' })).toBe('COUPON_NOT_FOUND');
  });

  it('CPN-01: rejects an expired coupon', () => {
    expect(check({ ...coupon, expired: true })).toBe('COUPON_EXPIRED');
  });

  it('CPN-03: accepts a coupon without category for any products', () => {
    const general = { ...coupon, category: null };

    expect(errorCode(() => assertCouponUsable(general, 'alice', ['electronics', null]))).toBeUndefined();
  });

  it('CPN-03: rejects a category coupon when no line matches', () => {
    expect(errorCode(() => assertCouponUsable(coupon, 'alice', ['electronics', null]))).toBe(
      'COUPON_NOT_APPLICABLE',
    );
  });

  it('CPN-03: accepts a category coupon when one line matches', () => {
    expect(errorCode(() => assertCouponUsable(coupon, 'alice', [null, 'furniture']))).toBeUndefined();
  });
});
