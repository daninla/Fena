import type { Order } from '../domain/order.js';
import type { Email } from './ports/mailer.js';

export function confirmationEmail(
  { state: order }: Order,
  customer: { name: string; email: string },
): Email {
  // Integer arithmetic only, like everywhere money is handled.
  const money = (minor: number) =>
    `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')} ${order.currency}`;

  const lines = [
    `Hello ${customer.name},`,
    '',
    'We have received your payment. Your order:',
    ...order.lines.map(
      (line) => `- ${line.quantity} x ${line.productName} at ${money(line.unitPriceMinor)}`,
    ),
    '',
    `Subtotal: ${money(order.subtotalMinor)}`,
    ...(order.discountMinor > 0
      ? [`Discount (${order.couponCode}): -${money(order.discountMinor)}`]
      : []),
    `VAT ${order.vatRateBps / 100}%: ${money(order.vatMinor)}`,
    `Total: ${money(order.totalMinor)}`,
  ];

  return {
    to: customer.email,
    subject: `Order confirmation ${order.id}`,
    text: lines.join('\n'),
  };
}
