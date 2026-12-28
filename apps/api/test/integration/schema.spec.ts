import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startDatabase } from '../support/database.js';

let db: Awaited<ReturnType<typeof startDatabase>>;
let couponId: string;

beforeAll(async () => {
  db = await startDatabase();
  await db.prisma.customer.create({
    data: {
      id: 'c1',
      name: 'Ann',
      email: 'ann@example.com',
      deliveryCountry: 'GB',
      orderCurrency: 'GBP',
    },
  });
  const coupon = await db.prisma.discountCoupon.create({
    data: { customerId: 'c1', code: 'SAVE10', discountPercentage: 10 },
  });
  couponId = coupon.id;
});

afterAll(async () => {
  await db?.stop();
});

const product = (id: string, inStock: number) => ({
  id,
  name: 'Desk',
  shortDescription: 'A desk',
  inStock,
  allowSellingWhenOutOfStock: false,
});

const order = (paymentStatus: 'pending' | 'expired') => ({
  customerId: 'c1',
  couponId,
  paymentStatus,
  currency: 'GBP' as const,
  deliveryCountry: 'GB' as const,
  vatRateBps: 2000,
  subtotalMinor: 1000,
  discountMinor: 100,
  vatMinor: 180,
  totalMinor: 1080,
  idempotencyKey: randomUUID(),
  expiresAt: new Date(Date.now() + 600_000),
});

describe('database invariants', () => {
  it('ORD-05: rejects negative stock', async () => {
    await expect(db.prisma.product.create({ data: product('p-negative', -1) })).rejects.toThrow(
      /products_in_stock_check/,
    );
  });

  it('ORD-07: rejects a zero quantity', async () => {
    await db.prisma.product.create({ data: product('p1', 5) });

    const insert = db.prisma.order.create({
      data: {
        ...order('expired'),
        items: {
          create: {
            productId: 'p1',
            productName: 'Desk',
            unitPriceMinor: 1000,
            quantity: 0,
            reservedQuantity: 0,
            discountMinor: 0,
            vatMinor: 0,
            totalMinor: 0,
          },
        },
      },
    });

    await expect(insert).rejects.toThrow(/order_items_quantity_check/);
  });

  it('ORD-02: rejects an email that is not lower case', async () => {
    const insert = db.prisma.customer.create({
      data: {
        id: 'c2',
        name: 'Bob',
        email: 'Bob@Example.com',
        deliveryCountry: 'IE',
        orderCurrency: 'EUR',
      },
    });

    await expect(insert).rejects.toThrow(/customers_email_check/);
  });

  it('CPN-04: a coupon is released by expiry but cannot be used by two live orders', async () => {
    await db.prisma.order.create({ data: order('expired') });
    await db.prisma.order.create({ data: order('pending') });

    await expect(db.prisma.order.create({ data: order('pending') })).rejects.toThrow(
      /Unique constraint/,
    );
  });
});
