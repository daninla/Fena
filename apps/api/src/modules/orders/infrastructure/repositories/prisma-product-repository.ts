import type { ProductRepository } from '../../application/ports/product-repository.js';
import { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly db: Prisma.TransactionClient) {}

  async findByIds(ids: string[], { lock }: { lock: boolean }) {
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

  async returnToStock(lines: { productId: string; reservedQuantity: number }[]) {
    for (const { productId, reservedQuantity } of lines) {
      await this.db.product.update({
        where: { id: productId },
        data: { inStock: { increment: reservedQuantity } },
      });
    }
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
