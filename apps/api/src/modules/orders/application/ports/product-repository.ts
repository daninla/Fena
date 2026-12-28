import type { NewOrderLine, OrderProduct } from '../../domain/place-order.js';
import type { LockOption } from './lock-option.js';

export interface ProductRepository {
  /** Locks are taken in ascending ID order. */
  findByIds(ids: string[], options: LockOption): Promise<OrderProduct[]>;
  takeFromStock(lines: Pick<NewOrderLine, 'productId' | 'reservedQuantity'>[]): Promise<void>;
}
