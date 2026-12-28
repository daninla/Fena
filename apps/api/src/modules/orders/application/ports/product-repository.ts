import type { OrderLine, OrderProduct } from '../../domain/order.js';

export interface ProductRepository {
  /** `lock` holds the rows, in ascending ID order, until the unit of work ends. */
  findByIds(ids: string[], options: { lock: boolean }): Promise<OrderProduct[]>;
  takeFromStock(lines: Pick<OrderLine, 'productId' | 'reservedQuantity'>[]): Promise<void>;
  /** Lines must be sorted by product ID, like the ones taken. */
  returnToStock(lines: Pick<OrderLine, 'productId' | 'reservedQuantity'>[]): Promise<void>;
}
