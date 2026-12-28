import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';
import type { Repositories } from '../../application/ports/unit-of-work.js';
import { PrismaCouponRepository } from './prisma-coupon-repository.js';
import { PrismaCustomerRepository } from './prisma-customer-repository.js';
import { PrismaEmailNotificationRepository } from './prisma-email-notification-repository.js';
import { PrismaOrderRepository } from './prisma-order-repository.js';
import { PrismaOutbox } from './prisma-outbox.js';
import { PrismaProductRepository } from './prisma-product-repository.js';

export function createRepositories(db: Prisma.TransactionClient): Repositories {
  return {
    async now() {
      // clock_timestamp(): a deadline may pass while the transaction waits for a lock.
      const [row] = await db.$queryRaw<[{ now: Date }]>`SELECT clock_timestamp() AS now`;
      return row.now;
    },
    customers: new PrismaCustomerRepository(db),
    coupons: new PrismaCouponRepository(db),
    products: new PrismaProductRepository(db),
    orders: new PrismaOrderRepository(db),
    outbox: new PrismaOutbox(db),
    notifications: new PrismaEmailNotificationRepository(db),
  };
}
