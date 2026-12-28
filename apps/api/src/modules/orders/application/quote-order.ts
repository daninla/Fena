import { Injectable } from '@nestjs/common';
import { normaliseLines } from '../domain/order-lines.js';
import type { Order } from '../domain/order.js';
import { OrderingSettings } from './ordering-settings.js';
import { UnitOfWork } from './ports/unit-of-work.js';
import { findCustomer, priceRequest, type OrderRequest } from './price-request.js';

@Injectable()
export class QuoteOrder {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly settings: OrderingSettings,
  ) {}

  execute({ email, items, couponCode }: OrderRequest): Promise<Order> {
    const lines = normaliseLines(items);

    return this.unitOfWork.run(async (repositories) => {
      const customer = await findCustomer(repositories, email);
      return priceRequest(
        repositories,
        { customer, lines, couponCode },
        this.settings.paymentWindowSeconds,
        { lock: false },
      );
    });
  }
}
