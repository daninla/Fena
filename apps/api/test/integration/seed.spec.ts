import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedDatabase } from '../../prisma/seed-database.js';
import { startDatabase } from '../support/database.js';

let db: Awaited<ReturnType<typeof startDatabase>>;

beforeAll(async () => {
  db = await startDatabase();
  await seedDatabase(db.prisma);
});

afterAll(async () => {
  await db?.stop();
});

describe('seed data', () => {
  it('covers a GB customer paying in EUR', async () => {
    const found = await db.prisma.customer.count({
      where: { deliveryCountry: 'GB', orderCurrency: 'EUR' },
    });

    expect(found).toBeGreaterThan(0);
  });

  it('covers products without a price in one of the currencies', async () => {
    expect(await db.prisma.product.count({ where: { priceGbpMinor: null } })).toBeGreaterThan(0);
    expect(await db.prisma.product.count({ where: { priceEurMinor: null } })).toBeGreaterThan(0);
  });

  it('covers out of stock products with and without backorder', async () => {
    for (const allowSellingWhenOutOfStock of [true, false]) {
      const found = await db.prisma.product.count({
        where: { inStock: 0, allowSellingWhenOutOfStock },
      });

      expect(found).toBeGreaterThan(0);
    }
  });

  it('covers expired, general and category coupons', async () => {
    const count = (where: object) => db.prisma.discountCoupon.count({ where });

    expect(await count({ expired: true })).toBeGreaterThan(0);
    expect(await count({ expired: false, category: null })).toBeGreaterThan(0);
    expect(await count({ expired: false, category: 'furniture' })).toBeGreaterThan(0);
    expect(await count({ expired: false, category: 'electronics' })).toBeGreaterThan(0);
  });

  it('can run again without resetting stock or adding rows', async () => {
    const before = await db.prisma.product.findFirst({ where: { inStock: { gt: 1 } } });
    expect(before).not.toBeNull();
    if (!before) return;
    await db.prisma.product.update({ where: { id: before.id }, data: { inStock: 1 } });
    const couponsBefore = await db.prisma.discountCoupon.count();

    await seedDatabase(db.prisma);

    const after = await db.prisma.product.findUniqueOrThrow({ where: { id: before.id } });
    expect(after.inStock).toBe(1);
    expect(await db.prisma.discountCoupon.count()).toBe(couponsBefore);
  });
});
