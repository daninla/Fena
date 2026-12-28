import { DomainError } from './domain-error.js';
import { Money } from './money.js';
import type { RequestedLine } from './order-lines.js';
import { assertCouponUsable, type Coupon } from './pricing/coupon.js';
import { discountStrategyFor } from './pricing/discount.js';
import { priceOrder } from './pricing/price-order.js';
import { vatStrategyFor } from './pricing/vat.js';
import { quantityToReserve } from './stock.js';
import type { Category, Country, Currency } from './types.js';

export interface OrderCustomer {
  id: string;
  deliveryCountry: Country;
  orderCurrency: Currency;
}

export interface OrderProduct {
  id: string;
  name: string;
  category: Category | null;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  priceGbpMinor: number | null;
  priceEurMinor: number | null;
}

export type OrderCoupon = Coupon & { id: string; code: string };

export interface PlaceOrderInput {
  customer: OrderCustomer;
  /** Already merged, see normaliseLines. */
  lines: RequestedLine[];
  products: OrderProduct[];
  coupon: OrderCoupon | null;
  now: Date;
  paymentWindowSeconds: number;
}

export interface NewOrderLine {
  productId: string;
  productName: string;
  unitPriceMinor: number;
  quantity: number;
  reservedQuantity: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
}

export interface NewOrder {
  customerId: string;
  currency: Currency;
  deliveryCountry: Country;
  couponId: string | null;
  couponCode: string | null;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  lines: NewOrderLine[];
  createdAt: Date;
  expiresAt: Date;
}

/**
 * Applies every rule of order creation. The quote and the real order both go
 * through here, so they cannot disagree. The caller checks what needs stored
 * data: that an entered code exists, and that the coupon is not used yet.
 */
export function placeOrder(input: PlaceOrderInput): NewOrder {
  const { customer, lines, coupon, now, paymentWindowSeconds } = input;
  const currency = customer.orderCurrency;
  const products = new Map(input.products.map((product) => [product.id, product]));

  const selected = lines.map(({ productId, quantity }) => {
    const product = products.get(productId);
    if (!product) {
      throw new DomainError('PRODUCT_NOT_FOUND', `Unknown product: ${productId}`);
    }
    const price = currency === 'GBP' ? product.priceGbpMinor : product.priceEurMinor;
    if (price === null) {
      throw new DomainError(
        'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
        `${product.name} is not sold in ${currency}`,
      );
    }
    return {
      product,
      quantity,
      unitPrice: Money.of(price, currency),
      reservedQuantity: quantityToReserve(product, quantity),
    };
  });

  if (coupon) {
    assertCouponUsable(
      coupon,
      customer.id,
      selected.map(({ product }) => product.category),
    );
  }

  const priced = priceOrder({
    currency,
    lines: selected.map(({ product, quantity, unitPrice }) => ({
      productId: product.id,
      category: product.category,
      unitPrice,
      quantity,
    })),
    discount: discountStrategyFor(coupon),
    vat: vatStrategyFor(customer.deliveryCountry),
  });

  return {
    customerId: customer.id,
    currency,
    deliveryCountry: customer.deliveryCountry,
    couponId: coupon?.id ?? null,
    couponCode: coupon?.code ?? null,
    vatRateBps: priced.vatRateBps,
    subtotalMinor: priced.subtotal.amountMinor,
    discountMinor: priced.discount.amountMinor,
    vatMinor: priced.vat.amountMinor,
    totalMinor: priced.total.amountMinor,
    lines: selected.map(({ product, quantity, reservedQuantity, unitPrice }, index) => ({
      productId: product.id,
      productName: product.name,
      unitPriceMinor: unitPrice.amountMinor,
      quantity,
      reservedQuantity,
      discountMinor: priced.lines[index]!.discount.amountMinor,
      vatMinor: priced.lines[index]!.vat.amountMinor,
      totalMinor: priced.lines[index]!.total.amountMinor,
    })),
    createdAt: now,
    expiresAt: new Date(now.getTime() + paymentWindowSeconds * 1000),
  };
}
