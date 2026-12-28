import type { OrderDto, QuoteDto } from '@fena/contracts';
import type { StoredOrder } from '../application/ports/order-repository.js';
import { Order } from '../domain/order.js';
import type { NewOrder } from '../domain/place-order.js';

// Fields are listed one by one, so internal data never leaks into responses.
export function toQuoteDto(order: NewOrder): QuoteDto {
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

export function toOrderDto(order: StoredOrder, now: Date): OrderDto {
  return {
    ...toQuoteDto(order),
    id: order.id,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt.toISOString(),
    availableActions: Order.restore(order).availableActions(now),
  };
}
