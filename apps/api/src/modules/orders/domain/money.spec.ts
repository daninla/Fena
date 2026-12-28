import { describe, expect, it } from 'vitest';
import { errorCode } from './error-code.fixture.js';
import { Money } from './money.js';

const gbp = (minor: number) => Money.of(minor, 'GBP');

describe('Money', () => {
  it('PRC-01: rejects fractions of a minor unit and negative amounts', () => {
    expect(errorCode(() => gbp(10.5))).toBe('INVALID_AMOUNT');
    expect(errorCode(() => gbp(-1))).toBe('INVALID_AMOUNT');
  });

  it('PRC-01: adds, subtracts and multiplies in minor units', () => {
    expect(gbp(100).add(gbp(50)).amountMinor).toBe(150);
    expect(gbp(100).subtract(gbp(40)).amountMinor).toBe(60);
    expect(gbp(12999).multiply(2).amountMinor).toBe(25998);
  });

  it('PRC-01: does not mix currencies', () => {
    expect(errorCode(() => gbp(100).add(Money.of(100, 'EUR')))).toBe('CURRENCY_MISMATCH');
  });

  it.each([
    [25, 1000, 3], // 2.5
    [50, 2300, 12], // 11.5
    [24, 1000, 2], // 2.4
    [12999, 2000, 2600], // 2599.8
    [0, 2000, 0],
  ])('PRC-04: rounds half up: %i at %i bps is %i', (amount, bps, expected) => {
    expect(gbp(amount).percentage(bps).amountMinor).toBe(expected);
  });
});
