import { Injectable } from '@nestjs/common';
import { saveStatus } from './load-order.js';
import { UnitOfWork } from './ports/unit-of-work.js';

/** `not-due`: try again later. `ignored`: there is nothing left to do. */
export type ExpiryOutcome = 'expired' | 'not-due' | 'ignored';

@Injectable()
export class ExpireOrder {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  execute(orderId: string): Promise<ExpiryOutcome> {
    return this.unitOfWork.run(async (repositories) => {
      const order = await repositories.orders.findById(orderId, { lock: true });
      // Messages may be duplicated or arrive after the order was paid.
      if (order?.state.paymentStatus !== 'pending') return 'ignored';

      // The same clock as payment, read after the lock: exactly one of them is allowed.
      const now = await repositories.now();
      if (!order.isOverdue(now)) return 'not-due';

      const expired = order.expire(now);
      await saveStatus(repositories, expired, 'pending');
      await repositories.products.returnToStock(expired.state.lines);
      await repositories.customers.countAbandonedOrder(expired.state.customerId);
      // The coupon needs no step: an expired order no longer counts as using it.
      return 'expired';
    });
  }
}
