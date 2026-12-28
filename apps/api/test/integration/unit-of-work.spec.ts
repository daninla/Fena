import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDatabase } from '../../prisma/seed-database.js';
import { PrismaUnitOfWork } from '../../src/modules/orders/infrastructure/prisma-unit-of-work.js';
import type { PrismaService } from '../../src/shared/infrastructure/prisma/prisma.service.js';
import { startDatabase } from '../support/database.js';

let db: Awaited<ReturnType<typeof startDatabase>>;

beforeAll(async () => {
  db = await startDatabase();
  await seedDatabase(db.prisma);
});

afterAll(async () => {
  await db?.stop();
});

describe('unit of work', () => {
  it('ORD-05: a failure after the stock update rolls everything back', async () => {
    const unitOfWork = new PrismaUnitOfWork(db.prisma as PrismaService);

    const work = unitOfWork.run(async (repositories) => {
      await repositories.products.takeFromStock([{ productId: 'prd-chair', reservedQuantity: 3 }]);
      await repositories.outbox.add('order.expire', { orderId: 'x' });
      throw new Error('boom');
    });

    await expect(work).rejects.toThrow('boom');
    const chair = await db.prisma.product.findUniqueOrThrow({ where: { id: 'prd-chair' } });
    expect(chair.inStock).toBe(30);
    expect(await db.prisma.outboxMessage.count()).toBe(0);
  });
});
