import { describe, expect, it } from 'vitest';
import { Money } from '../money.js';
import type { Category } from '../types.js';
import { discountStrategyFor } from './discount.js';
import { priceOrder } from './price-order.js';
import { vatStrategyFor } from './vat.js';

const line = (
  productId: string,
  category: Category | null,
  unitMinor: number,
  quantity: number,
) => ({ productId, category, unitPrice: Money.of(unitMinor, 'GBP'), quantity });

const amounts = (value: {
  subtotal: Money;
  discount: Money;
  vat: Money;
  total: Money;
}) => [
  value.subtotal.amountMinor,
  value.discount.amountMinor,
  value.vat.amountMinor,
  value.total.amountMinor,
];

describe('priceOrder', () => {
  it('PRC-03: discounts before VAT, only the matching lines', () => {
    const priced = priceOrder({
      currency: 'GBP',
      lines: [line('chair', 'furniture', 12_999, 2), line('lamp', null, 2_999, 1)],
      discount: discountStrategyFor({ discountPercentage: 20, category: 'furniture' }),
      vat: vatStrategyFor('GB'),
    });

    expect(priced.lines.map(amounts)).toEqual([
      [25_998, 5_200, 4_160, 24_958],
      [2_999, 0, 600, 3_599],
    ]);
    expect(amounts(priced)).toEqual([28_997, 5_200, 4_760, 28_557]);
    expect(priced.vatRateBps).toBe(2000);
  });

  it('PRC-04: rounds VAT per line and sums the lines', () => {
    const priced = priceOrder({
      currency: 'GBP',
      lines: [line('a', null, 50, 1), line('b', null, 50, 1)],
      discount: discountStrategyFor(null),
      vat: vatStrategyFor('IE'),
    });

    // Each line: 11.5 -> 12. Rounding the order total would give 23.
    expect(priced.vat.amountMinor).toBe(24);
    expect(priced.total.amountMinor).toBe(124);
  });

  it('PRC-03: a 100% coupon leaves nothing to pay', () => {
    const priced = priceOrder({
      currency: 'GBP',
      lines: [line('a', null, 999, 3)],
      discount: discountStrategyFor({ discountPercentage: 100, category: null }),
      vat: vatStrategyFor('GB'),
    });

    expect(amounts(priced)).toEqual([2_997, 2_997, 0, 0]);
  });
});
