import { describe, expect, it } from 'vitest';
import { errorCode } from './error-code.fixture.js';
import { MAX_QUANTITY_PER_PRODUCT, normaliseLines } from './order-lines.js';

const line = (productId: string, quantity: number) => ({ productId, quantity });

describe('order lines', () => {
  it('ORD-07: merges repeated lines of one product', () => {
    expect(normaliseLines([line('b', 1), line('a', 2), line('b', 3)])).toEqual([
      line('a', 2),
      line('b', 4),
    ]);
  });

  it('ORD-01: needs at least one line', () => {
    expect(errorCode(() => normaliseLines([]))).toBe('EMPTY_ORDER');
  });

  it.each([0, -1, 1.5])('ORD-07: rejects quantity %s', (quantity) => {
    expect(errorCode(() => normaliseLines([line('a', quantity)]))).toBe('INVALID_QUANTITY');
  });

  it('ORD-10: limits the merged quantity of a product', () => {
    const atLimit = [line('a', MAX_QUANTITY_PER_PRODUCT)];

    expect(errorCode(() => normaliseLines(atLimit))).toBeUndefined();
    expect(errorCode(() => normaliseLines([...atLimit, line('a', 1)]))).toBe('QUANTITY_TOO_LARGE');
  });
});
