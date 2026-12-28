export type ExpiryRoute = 'delay' | 'process';

/** A message published later than this would noticeably outlive the order in the delay queue. */
const MAX_LAG_MS = 5_000;

/**
 * The delay queue always waits a full payment window, so only a fresh message
 * belongs there. A late one (broker or worker outage) is processed at once, and
 * checked again shortly if its order is not due yet.
 */
export function expiryRoute(remainingMs: number, windowMs: number): ExpiryRoute {
  const lagMs = windowMs - remainingMs;
  return remainingMs > 0 && lagMs <= MAX_LAG_MS ? 'delay' : 'process';
}
