import type { CouponRepository } from '../../application/ports/coupon-repository.js';
import type { LockOption } from '../../application/ports/lock-option.js';
import type { DatabaseClient } from './database-client.js';

export class PrismaCouponRepository implements CouponRepository {
  constructor(private readonly db: DatabaseClient) {}

  async find(customerId: string, code: string, { lock }: LockOption) {
    if (lock) {
      await this.db.$queryRaw`
        SELECT id FROM discount_coupons
        WHERE customer_id = ${customerId} AND code = ${code}
        FOR UPDATE`;
    }
    return this.db.discountCoupon.findUnique({
      where: { customerId_code: { customerId, code } },
    });
  }

  async isInUse(couponId: string) {
    const orders = await this.db.order.count({
      where: { couponId, paymentStatus: { not: 'expired' } },
    });
    return orders > 0;
  }
}
