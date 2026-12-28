import { describe, expect, it } from 'vitest';
import { errorCode } from './error-code.fixture.js';
import { Order, type PlaceOrderInput } from './order.js';

const product = {
  id: 'chair',
  name: 'Chair',
  category: 'furniture' as const,
  inStock: 2,
  allowSellingWhenOutOfStock: false,
  priceGbpMinor: 1_000,
  priceEurMinor: 1_200,
};

const input = (overrides: Partial<PlaceOrderInput> = {}): PlaceOrderInput => ({
  customer: { id: 'c1', deliveryCountry: 'GB', orderCurrency: 'EUR' },
  lines: [{ productId: 'chair', quantity: 2 }],
  products: [product],
  coupon: null,
  now: new Date('2026-01-01T12:00:00.000Z'),
  paymentWindowSeconds: 600,
  ...overrides,
});

const backorder = { ...product, allowSellingWhenOutOfStock: true };

const placeOrder = (value: PlaceOrderInput) => Order.place(value).state;

describe('Order.place', () => {
  it('ORD-03, ORD-04: takes the currency from the customer and VAT from the country', () => {
    const order = placeOrder(input());

    expect(order).toMatchObject({
      orderStatus: 'awaiting_payment',
      paymentStatus: 'pending',
      currency: 'EUR',
      deliveryCountry: 'GB',
      vatRateBps: 2000,
      subtotalMinor: 2_400,
      vatMinor: 480,
      totalMinor: 2_880,
    });
  });

  it('ORD-09: keeps a snapshot of names, prices and discount', () => {
    const coupon = {
      id: 'k1',
      code: 'SAVE10',
      customerId: 'c1',
      expired: false,
      discountPercentage: 10,
      category: null,
    };

    const order = placeOrder(input({ coupon }));

    expect(order).toMatchObject({ couponId: 'k1', couponCode: 'SAVE10', discountMinor: 240 });
    expect(order.lines).toEqual([
      {
        productId: 'chair',
        productName: 'Chair',
        unitPriceMinor: 1_200,
        quantity: 2,
        reservedQuantity: 2,
        discountMinor: 240,
        vatMinor: 432,
        totalMinor: 2_592,
      },
    ]);
  });

  it('PAY-03: the deadline is the payment window after creation', () => {
    const order = placeOrder(input());

    expect(order.expiresAt?.toISOString()).toBe('2026-01-01T12:10:00.000Z');
  });

  it('ORD-05: rejects more than the stock without backorder', () => {
    const lines = [{ productId: 'chair', quantity: 3 }];

    expect(errorCode(() => placeOrder(input({ lines })))).toBe('INSUFFICIENT_STOCK');
  });

  it.each([
    [5, 2],
    [1, 1],
  ])('ORD-06: with backorder, quantity %i reserves %i', (quantity, reserved) => {
    const lines = [{ productId: 'chair', quantity }];

    const order = placeOrder(input({ lines, products: [backorder] }));

    expect(order.lines[0]?.reservedQuantity).toBe(reserved);
  });

  it('ORD-01: rejects an unknown product', () => {
    const lines = [{ productId: 'ghost', quantity: 1 }];

    expect(errorCode(() => placeOrder(input({ lines })))).toBe('PRODUCT_NOT_FOUND');
  });

  it('ORD-03: rejects a product without a price in the customer currency', () => {
    const products = [{ ...product, priceEurMinor: null }];

    expect(errorCode(() => placeOrder(input({ products })))).toBe(
      'PRODUCT_NOT_AVAILABLE_IN_CURRENCY',
    );
  });
});
