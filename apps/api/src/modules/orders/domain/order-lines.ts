import { DomainError } from './domain-error.js';

export interface RequestedLine {
  productId: string;
  quantity: number;
}

/** Stops absurd orders; at this catalogue's prices amounts stay far below the 32-bit columns. */
export const MAX_QUANTITY_PER_PRODUCT = 1_000;

/**
 * Merges repeated products and sorts by product ID, which is also the order
 * in which stock has to be reserved to avoid deadlocks.
 */
export function normaliseLines(lines: RequestedLine[]): RequestedLine[] {
  if (lines.length === 0) {
    throw new DomainError('EMPTY_ORDER', 'An order needs at least one product');
  }

  const quantities = new Map<string, number>();
  for (const { productId, quantity } of lines) {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new DomainError('INVALID_QUANTITY', `Quantity must be a positive integer: ${quantity}`);
    }
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }

  return [...quantities]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([productId, quantity]) => {
      if (quantity > MAX_QUANTITY_PER_PRODUCT) {
        throw new DomainError(
          'QUANTITY_TOO_LARGE',
          `At most ${MAX_QUANTITY_PER_PRODUCT} units of one product per order`,
        );
      }
      return { productId, quantity };
    });
}
