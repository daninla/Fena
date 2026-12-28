import type { PrismaClient } from '../src/shared/infrastructure/prisma/generated/client.js';
import { coupons, customers, products } from './seed-data.js';

/** Inserts missing rows only, so a restart never resets stock or counters. */
export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.customer.createMany({ data: customers, skipDuplicates: true }),
    prisma.discountCoupon.createMany({ data: coupons, skipDuplicates: true }),
    prisma.product.createMany({ data: products, skipDuplicates: true }),
  ]);
}
