import { describe, expect, it } from 'vitest';
import { expiryRoute } from './expiry-route.js';

const window = 600_000;

describe('where the relay sends an expiry message', () => {
  it('PAY-03: waits in the delay queue when published right away', () => {
    expect(expiryRoute(599_000, window)).toBe('delay');
  });

  it('PAY-03: skips the delay when published late, so the order does not live longer', () => {
    // Five minutes late: another full window would expire the order at minute 15.
    expect(expiryRoute(300_000, window)).toBe('process');
  });

  it('PAY-03: skips the delay when the order is already overdue', () => {
    expect(expiryRoute(-1, window)).toBe('process');
    expect(expiryRoute(0, 2_000)).toBe('process');
  });
});
