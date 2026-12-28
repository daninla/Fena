import { describe, expect, it } from 'vitest';
import { errorCode } from './error-code.fixture.js';
import { Order, type OrderState } from './order.js';

const deadline = new Date('2026-01-01T12:10:00.000Z');
const before = new Date(deadline.getTime() - 1);
const after = new Date(deadline.getTime() + 1);

const states = {
  pending: { orderStatus: 'awaiting_payment', paymentStatus: 'pending' },
  paid: { orderStatus: 'confirmed', paymentStatus: 'paid' },
  expired: { orderStatus: 'cancelled', paymentStatus: 'expired' },
  refunded: { orderStatus: 'refunded', paymentStatus: 'refunded' },
} as const;

const data: Omit<OrderState, 'orderStatus' | 'paymentStatus'> = {
  id: 'o1',
  customerId: 'c1',
  currency: 'GBP',
  deliveryCountry: 'GB',
  couponId: null,
  couponCode: null,
  vatRateBps: 2000,
  subtotalMinor: 100,
  discountMinor: 0,
  vatMinor: 20,
  totalMinor: 120,
  lines: [],
  createdAt: new Date(deadline.getTime() - 600_000),
  expiresAt: deadline,
};

const order = (name: keyof typeof states) => Order.restore({ ...data, ...states[name] });

const statuses = ({ orderStatus, paymentStatus }: OrderState) => ({ orderStatus, paymentStatus });

describe('order lifecycle', () => {
  describe('allowed transitions', () => {
    it('PAY-01: a payment before the deadline confirms the order', () => {
      expect(statuses(order('pending').pay(before).state)).toEqual(states.paid);
    });

    it('PAY-02: a failed attempt leaves the order pending', () => {
      expect(statuses(order('pending').failPayment(before).state)).toEqual(states.pending);
    });

    it('PAY-03: an unpaid order expires at the deadline', () => {
      expect(statuses(order('pending').expire(deadline).state)).toEqual(states.expired);
    });

    it('RFD-01: a paid order can be refunded, also after the deadline', () => {
      expect(statuses(order('paid').refund().state)).toEqual(states.refunded);
    });
  });

  describe('deadline', () => {
    it.each([
      ['exactly at', deadline],
      ['after', after],
    ])('PAY-04: rejects payment %s the deadline', (_label, now) => {
      expect(errorCode(() => order('pending').pay(now))).toBe('PAYMENT_DEADLINE_PASSED');
      expect(errorCode(() => order('pending').failPayment(now))).toBe('PAYMENT_DEADLINE_PASSED');
    });

    it('PAY-03: cannot expire before the deadline', () => {
      expect(errorCode(() => order('pending').expire(before))).toBe('ORDER_NOT_EXPIRABLE');
    });
  });

  describe('forbidden transitions', () => {
    it.each(['paid', 'expired', 'refunded'] as const)(
      'PAY-05: a %s order cannot be paid or expired',
      (name) => {
        expect(errorCode(() => order(name).pay(before))).toBe('ORDER_NOT_PAYABLE');
        expect(errorCode(() => order(name).failPayment(before))).toBe('ORDER_NOT_PAYABLE');
        expect(errorCode(() => order(name).expire(after))).toBe('ORDER_NOT_EXPIRABLE');
      },
    );

    it.each(['pending', 'expired', 'refunded'] as const)(
      'RFD-02: a %s order cannot be refunded',
      (name) => {
        expect(errorCode(() => order(name).refund())).toBe('ORDER_NOT_REFUNDABLE');
      },
    );
  });

  it.each([
    ['pending', before, ['pay']],
    ['pending', deadline, []],
    ['paid', after, ['refund']],
    ['expired', after, []],
    ['refunded', after, []],
  ] as const)('MNG-03: actions of a %s order', (name, now, actions) => {
    expect(order(name).availableActions(now)).toEqual(actions);
  });
});
