import { describe, expect, it } from 'vitest';
import { Money } from '../money.js';
import { vatStrategyFor } from './vat.js';

describe('VAT by delivery country', () => {
  it.each([
    ['GB' as const, 2000, 2000],
    ['IE' as const, 2300, 2300],
  ])('PRC-02: %s applies %i basis points', (country, rateBps, vatOn10000) => {
    const vat = vatStrategyFor(country);

    expect(vat.rateBps).toBe(rateBps);
    expect(vat.vatFor(Money.of(10_000, 'EUR')).amountMinor).toBe(vatOn10000);
  });
});
