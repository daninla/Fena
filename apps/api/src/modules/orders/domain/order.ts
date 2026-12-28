import { DomainError } from './domain-error.js';

export type OrderStatus = 'awaiting_payment' | 'confirmed' | 'cancelled' | 'refunded';
export type PaymentStatus = 'pending' | 'paid' | 'expired' | 'refunded';
export type OrderAction = 'pay' | 'refund';

export interface OrderState {
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  expiresAt: Date;
}

/**
 * Lifecycle rules of an order. Persistence repeats the same condition in the
 * UPDATE statement, so that concurrent callers cannot both change the state.
 */
export class Order {
  private constructor(readonly state: Readonly<OrderState>) {}

  static restore(state: OrderState): Order {
    return new Order(state);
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
