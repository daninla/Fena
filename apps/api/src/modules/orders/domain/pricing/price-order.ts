import { Money } from '../money.js';
import type { Category, Currency } from '../types.js';
import type { DiscountStrategy } from './discount.js';
import type { VatStrategy } from './vat.js';

export interface PriceableLine {
  productId: string;
  category: Category | null;
  unitPrice: Money;
  quantity: number;
}

export interface Amounts {
  subtotal: Money;
  discount: Money;
  vat: Money;
  total: Money;
}

export interface PricedOrder extends Amounts {
  vatRateBps: number;
  lines: (PriceableLine & Amounts)[];
}

interface PriceOrderInput {
  currency: Currency;
  lines: PriceableLine[];
  discount: DiscountStrategy;
  vat: VatStrategy;
}

/** The only place where money is calculated: used for both the quote and the order. */
export function priceOrder({ currency, lines, discount, vat }: PriceOrderInput): PricedOrder {
  const priced = lines.map((line) => {
    const subtotal = line.unitPrice.multiply(line.quantity);
    const lineDiscount = discount.discountFor({ category: line.category, amount: subtotal });
    const net = subtotal.subtract(lineDiscount);
    const lineVat = vat.vatFor(net);
    return { ...line, subtotal, discount: lineDiscount, vat: lineVat, total: net.add(lineVat) };
  });

  const sum = (pick: (line: Amounts) => Money) =>
    priced.reduce((total, line) => total.add(pick(line)), Money.zero(currency));

  return {
    lines: priced,
    vatRateBps: vat.rateBps,
    subtotal: sum((line) => line.subtotal),
    discount: sum((line) => line.discount),
    vat: sum((line) => line.vat),
    total: sum((line) => line.total),
  };
}
