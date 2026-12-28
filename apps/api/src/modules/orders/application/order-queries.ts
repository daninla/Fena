import { Injectable } from '@nestjs/common';
import type { Order } from '../domain/order.js';
import { loadOrder } from './load-order.js';
import { UnitOfWork } from './ports/unit-of-work.js';
import { findCustomer } from './price-request.js';

@Injectable()
export class OrderQueries {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  byId(orderId: string): Promise<Order> {
    return this.unitOfWork.run((repositories) =>
      loadOrder(repositories, orderId, { lock: false }),
    );
  }

  byEmail(email: string): Promise<Order[]> {
    return this.unitOfWork.run(async (repositories) => {
      const customer = await findCustomer(repositories, email);
      return repositories.orders.findByCustomer(customer.id);
    });
  }
}
