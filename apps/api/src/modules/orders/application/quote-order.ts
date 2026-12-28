import { normaliseLines } from '../domain/order-lines.js';
import type { NewOrder } from '../domain/place-order.js';
import type { OrderRequest } from './order-request.js';
import type { UnitOfWork } from './ports/unit-of-work.js';
import { findCustomer, priceRequest } from './price-request.js';

export class QuoteOrder {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly paymentWindowSeconds: number,
  ) {}

  execute({ email, items, couponCode }: OrderRequest): Promise<NewOrder> {
    const lines = normaliseLines(items);

    return this.unitOfWork.run(async (repositories) => {
      const customer = await findCustomer(repositories, email);
      return priceRequest(
        repositories,
        { customer, lines, couponCode },
        this.paymentWindowSeconds,
        { lock: false },
      );
    });
  }
}
