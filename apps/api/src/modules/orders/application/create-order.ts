import { Injectable } from '@nestjs/common';
import { DomainError } from '../domain/domain-error.js';
import { normaliseLines, type RequestedLine } from '../domain/order-lines.js';
import type { Order } from '../domain/order.js';
import { OrderingSettings } from './ordering-settings.js';
import { UnitOfWork, type Repositories } from './ports/unit-of-work.js';
import { findCustomer, priceRequest, type OrderRequest } from './price-request.js';

export type CreateOrderCommand = OrderRequest & { idempotencyKey: string };

@Injectable()
export class CreateOrder {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly settings: OrderingSettings,
  ) {}

  execute(command: CreateOrderCommand): Promise<Order> {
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
        this.settings.paymentWindowSeconds,
        { lock: true },
      );

      await repositories.products.takeFromStock(order.state.lines);
      const stored = await repositories.orders.create(order, idempotencyKey);
      await repositories.outbox.add('order.expire', {
        orderId: stored.state.id,
        expiresAt: stored.state.expiresAt.toISOString(),
      });
      return stored;
    });
  }

  private async assertSameRequest(
    repositories: Repositories,
    { state: existing }: Order,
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
