import type { OrderDto, QuoteDto } from '@fena/contracts';
import type { Order } from '../domain/order.js';

// Fields are listed one by one, so internal data never leaks into responses.
export function toQuoteDto({ state: order }: Order): QuoteDto {
  return {
    currency: order.currency,
    deliveryCountry: order.deliveryCountry,
    couponCode: order.couponCode,
    vatRateBps: order.vatRateBps,
    subtotalMinor: order.subtotalMinor,
    discountMinor: order.discountMinor,
    vatMinor: order.vatMinor,
    totalMinor: order.totalMinor,
    items: order.lines.map(({ reservedQuantity: _reserved, ...line }) => line),
  };
}

export function toOrderDto(order: Order, now: Date): OrderDto {
  const { id, orderStatus, paymentStatus, createdAt, expiresAt } = order.state;
  return {
    ...toQuoteDto(order),
    id,
    orderStatus,
    paymentStatus,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    availableActions: order.availableActions(now),
  };
}
