import { DomainError } from './domain-error.js';

/** How many units to take from stock for an order line. */
export function quantityToReserve(
  product: { name: string; inStock: number; allowSellingWhenOutOfStock: boolean },
  requested: number,
): number {
  if (requested <= product.inStock) return requested;
  // A backorder takes what is there; only that amount is returned later.
  if (product.allowSellingWhenOutOfStock) return product.inStock;
  throw new DomainError('INSUFFICIENT_STOCK', `Not enough stock of ${product.name}`);
}
