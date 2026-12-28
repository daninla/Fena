import { Injectable } from '@nestjs/common';
import type { Order } from '../domain/order.js';
import { loadOrder, saveStatus } from './load-order.js';
import { UnitOfWork } from './ports/unit-of-work.js';

/** Simulated payment: the caller chooses the outcome. */
@Injectable()
export class PayOrder {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  execute(orderId: string, outcome: 'succeeded' | 'failed'): Promise<Order> {
    return this.unitOfWork.run(async (repositories) => {
      const order = await loadOrder(repositories, orderId, { lock: true });
      // Read the time only after the lock: waiting for it may pass the deadline.
      const now = await repositories.now();

      if (outcome === 'failed') {
        const unchanged = order.failPayment(now);
        await repositories.orders.addPaymentAttempt(orderId, outcome);
        return unchanged;
      }

      const paid = order.pay(now);
      await saveStatus(repositories, paid, 'pending');
      await repositories.orders.addPaymentAttempt(orderId, outcome);
      await repositories.customers.changeCompletedOrders(paid.state.customerId, 1);
      // The email is sent later by the worker, so it cannot delay or fail the payment.
      await repositories.outbox.add('order.confirmation', { orderId });
      return paid;
    });
  }
}
