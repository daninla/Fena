import { DomainError } from './domain-error.js';
import { Money } from './money.js';
import type { RequestedLine } from './order-lines.js';
import { assertCouponUsable, type Coupon } from './pricing/coupon.js';
import { discountStrategyFor } from './pricing/discount.js';
import { priceOrder } from './pricing/price-order.js';
import { vatStrategyFor } from './pricing/vat.js';
import type { Category, Country, Currency } from './types.js';

export type OrderStatus = 'awaiting_payment' | 'confirmed' | 'cancelled' | 'refunded';
export type PaymentStatus = 'pending' | 'paid' | 'expired' | 'refunded';
export type OrderAction = 'pay' | 'refund';

export interface OrderLine {
  productId: string;
  productName: string;
  unitPriceMinor: number;
  quantity: number;
  /** Taken from stock; less than the quantity for a backorder. */
  reservedQuantity: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
}

export interface OrderState {
  id: string;
  customerId: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  currency: Currency;
  deliveryCountry: Country;
  couponId: string | null;
  couponCode: string | null;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  lines: OrderLine[];
  createdAt: Date;
  expiresAt: Date;
}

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

/**
 * The order aggregate: its lines, amounts and lifecycle. Persistence repeats the
 * status conditions when saving, so concurrent callers cannot both change it.
 */
export class Order {
  private constructor(readonly state: Readonly<OrderState>) {}

  static restore(state: OrderState): Order {
    return new Order(state);
  }

  /**
   * Applies every rule of order creation. The quote and the real order both go
   * through here, so they cannot disagree. The caller checks what needs stored
   * data: that an entered code exists, and that the coupon is not used yet.
   */
  static place(input: PlaceOrderInput): Order {
    const { customer, coupon, now, paymentWindowSeconds } = input;
    const currency = customer.orderCurrency;
    const products = new Map(input.products.map((product) => [product.id, product]));

    const selected = input.lines.map(({ productId, quantity }) => {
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

    return new Order({
      id: crypto.randomUUID(),
      customerId: customer.id,
      orderStatus: 'awaiting_payment',
      paymentStatus: 'pending',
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
    });
  }
  pay(now: Date): Order {
    this.assertPayable(now);
    return this.moveTo('confirmed', 'paid');
  }

  /** A declined payment changes nothing: the customer may retry until the deadline. */
  failPayment(now: Date): Order {
    this.assertPayable(now);
    return this;
  }

  expire(now: Date): Order {
    if (this.state.paymentStatus !== 'pending' || !this.isOverdue(now)) {
      throw new DomainError('ORDER_NOT_EXPIRABLE', 'Only an overdue unpaid order can expire');
    }
    return this.moveTo('cancelled', 'expired');
  }

  refund(): Order {
    if (this.state.paymentStatus !== 'paid') {
      throw new DomainError('ORDER_NOT_REFUNDABLE', 'Only a paid order can be refunded');
    }
    return this.moveTo('refunded', 'refunded');
  }

  availableActions(now: Date): OrderAction[] {
    if (this.state.paymentStatus === 'paid') return ['refund'];
    if (this.state.paymentStatus === 'pending' && !this.isOverdue(now)) return ['pay'];
    return [];
  }

  private assertPayable(now: Date): void {
    if (this.state.paymentStatus !== 'pending') {
      throw new DomainError('ORDER_NOT_PAYABLE', 'This order cannot be paid');
    }
    if (this.isOverdue(now)) {
      throw new DomainError('PAYMENT_DEADLINE_PASSED', 'The payment deadline has passed');
    }
  }

  private isOverdue(now: Date): boolean {
    return now.getTime() >= this.state.expiresAt.getTime();
  }

  private moveTo(orderStatus: OrderStatus, paymentStatus: PaymentStatus): Order {
    return new Order({ ...this.state, orderStatus, paymentStatus });
  }
}

function quantityToReserve(product: OrderProduct, requested: number): number {
  if (requested <= product.inStock) return requested;
  // A backorder takes what is there; only that amount is returned later.
  if (product.allowSellingWhenOutOfStock) return product.inStock;
  throw new DomainError('INSUFFICIENT_STOCK', `Not enough stock of ${product.name}`);
}
