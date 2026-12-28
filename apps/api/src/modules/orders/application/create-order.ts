import { DomainError } from '../domain/domain-error.js';
import { normaliseLines, type RequestedLine } from '../domain/order-lines.js';
import type { OrderRequest } from './order-request.js';
import type { StoredOrder } from './ports/order-repository.js';
import type { Repositories, UnitOfWork } from './ports/unit-of-work.js';
import { findCustomer, priceRequest } from './price-request.js';

export type CreateOrderCommand = OrderRequest & { idempotencyKey: string };

export class CreateOrder {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly paymentWindowSeconds: number,
  ) {}

  execute(command: CreateOrderCommand): Promise<StoredOrder> {
    const { email, couponCode, idempotencyKey } = command;
    const lines = normaliseLines(command.items);

    return this.unitOfWork.run(async (repositories) => {
      await repositories.orders.lockIdempotencyKey(idempotencyKey);

      const existing = await repositories.orders.findByIdempotencyKey(idempotencyKey);
      if (existing) {
        await this.assertSameRequest(repositories, existing, { email, lines, couponCode });
        return existing;
      }

      const customer = await findCustomer(repositories, email);
      const order = await priceRequest(
        repositories,
        { customer, lines, couponCode },
        this.paymentWindowSeconds,
        { lock: true },
      );

      await repositories.products.takeFromStock(order.lines);
      const stored = await repositories.orders.create(order, idempotencyKey);
      await repositories.outbox.add('order.expire', {
        orderId: stored.id,
        expiresAt: stored.expiresAt.toISOString(),
      });
      return stored;
    });
  }

  private async assertSameRequest(
    repositories: Repositories,
    existing: StoredOrder,
    request: { email: string; lines: RequestedLine[]; couponCode?: string },
  ): Promise<void> {
    const customer = await repositories.customers.findByEmail(request.email.trim().toLowerCase());
    const contents = (lines: RequestedLine[]) =>
      JSON.stringify(lines.map(({ productId, quantity }) => [productId, quantity]));

    const same =
      customer?.id === existing.customerId &&
      (request.couponCode ?? null) === existing.couponCode &&
      contents(request.lines) === contents(normaliseLines(existing.lines));

    if (!same) {
      throw new DomainError(
        'IDEMPOTENCY_KEY_REUSED',
        'This idempotency key was used for a different request',
      );
    }
  }
}
