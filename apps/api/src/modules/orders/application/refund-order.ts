import { Injectable } from '@nestjs/common';
import type { Order } from '../domain/order.js';
import { loadOrder, saveStatus } from './load-order.js';
import { UnitOfWork } from './ports/unit-of-work.js';

/** Full refund, completed immediately: there is no payment provider. */
@Injectable()
export class RefundOrder {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  execute(orderId: string): Promise<Order> {
    return this.unitOfWork.run(async (repositories) => {
      const order = await loadOrder(repositories, orderId, { lock: true });
      const refunded = order.refund();
      const { customerId, totalMinor, lines } = refunded.state;

      await saveStatus(repositories, refunded, 'paid');
      await repositories.orders.addRefund(orderId, totalMinor);
      await repositories.products.returnToStock(lines);
      await repositories.customers.changeCompletedOrders(customerId, -1);
      return refunded;
    });
  }
}
