import type { LockOption } from '../../application/ports/lock-option.js';
import type { ProductRepository } from '../../application/ports/product-repository.js';
import { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';
import type { DatabaseClient } from './database-client.js';

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findByIds(ids: string[], { lock }: LockOption) {
    if (lock) {
      // One statement, ascending IDs: concurrent orders cannot deadlock.
      await this.db.$queryRaw`
        SELECT id FROM products
        WHERE id IN (${Prisma.join(ids)})
        ORDER BY id COLLATE "C"
        FOR UPDATE`;
    }
    return this.db.product.findMany({ where: { id: { in: ids } } });
  }

  async takeFromStock(lines: { productId: string; reservedQuantity: number }[]) {
    for (const { productId, reservedQuantity } of lines) {
      await this.db.product.update({
        where: { id: productId },
        data: { inStock: { decrement: reservedQuantity } },
      });
    }
  }
}
