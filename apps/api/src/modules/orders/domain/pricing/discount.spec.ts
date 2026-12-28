import { describe, expect, it } from 'vitest';
import { Money } from '../money.js';
import type { Category } from '../types.js';
import { discountStrategyFor } from './discount.js';

const amount = Money.of(10_000, 'GBP');
const discountOn = (
  coupon: Parameters<typeof discountStrategyFor>[0],
  category: Category | null,
) => discountStrategyFor(coupon).discountFor({ category, amount }).amountMinor;

describe('discount strategies', () => {
  it('gives no discount without a coupon', () => {
    expect(discountOn(null, 'furniture')).toBe(0);
  });

  it('CPN-03: a coupon without category discounts every line', () => {
    const coupon = { discountPercentage: 10, category: null };

    expect(discountOn(coupon, 'furniture')).toBe(1_000);
    expect(discountOn(coupon, null)).toBe(1_000);
  });

  it('CPN-03: a category coupon discounts only its category', () => {
    const coupon = { discountPercentage: 20, category: 'furniture' as const };

    expect(discountOn(coupon, 'furniture')).toBe(2_000);
    expect(discountOn(coupon, 'electronics')).toBe(0);
    expect(discountOn(coupon, null)).toBe(0);
  });
});
