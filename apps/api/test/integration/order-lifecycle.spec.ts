import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startApp } from '../support/app.js';

let app: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  app = await startApp();
});
beforeEach(async () => {
  await app.reset();
});
afterAll(async () => {
  await app?.stop();
});

const alice = 'alice@example.com';

async function placeOrder(
  items = [{ productId: 'prd-chair', quantity: 2 }],
  extra: { email?: string; couponCode?: string } = {},
) {
  const response = await app.request(
    'POST',
    '/orders',
    { email: alice, items, ...extra },
    { 'idempotency-key': randomUUID() },
  );
  expect(response.status).toBe(201);
  return response.body.id as string;
}

const details = (id: string) => app.request('GET', `/orders/${id}`);
const pay = (id: string, outcome = 'succeeded') =>
  app.request('POST', `/orders/${id}/payments`, { outcome });
const refund = (id: string) => app.request('POST', `/orders/${id}/refund`);

const customer = () => app.db.prisma.customer.findUniqueOrThrow({ where: { email: alice } });
const stockOf = async (id: string) =>
  (await app.db.prisma.product.findUniqueOrThrow({ where: { id } })).inStock;
const confirmations = () =>
  app.db.prisma.outboxMessage.findMany({ where: { type: 'order.confirmation' } });
const expireNow = (id: string) =>
  app.db.prisma.$executeRaw`UPDATE orders SET expires_at = clock_timestamp() WHERE id = ${id}::uuid`;

describe('order list and details', () => {
  it('MNG-01: lists the orders of one email, newest first', async () => {
    const first = await placeOrder();
    const second = await placeOrder([{ productId: 'prd-desk', quantity: 1 }]);
    await placeOrder(undefined, { email: 'brian@example.com' });

    const response = await app.request('GET', '/orders?email=%20Alice@Example.com');

    expect(response.status).toBe(200);
    expect(response.body.map((order: { id: string }) => order.id)).toEqual([second, first]);
  });

  it('MNG-01: rejects an unknown or missing email', async () => {
    const unknown = await app.request('GET', '/orders?email=nobody@example.com');
    const missing = await app.request('GET', '/orders');

    expect([unknown.status, unknown.body.code]).toEqual([404, 'CUSTOMER_NOT_FOUND']);
    expect([missing.status, missing.body.code]).toEqual([400, 'INVALID_REQUEST']);
  });

  it('MNG-02, MNG-03: shows lines, amounts, statuses and actions', async () => {
    const id = await placeOrder();

    const response = await details(id);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id,
      orderStatus: 'awaiting_payment',
      paymentStatus: 'pending',
      totalMinor: 31198,
      items: [{ productName: 'Office Chair', quantity: 2, unitPriceMinor: 12999 }],
      availableActions: ['pay'],
    });
  });

  it.each([randomUUID(), 'not-a-uuid'])('MNG-02: answers 404 for order %s', async (id) => {
    const response = await details(id);

    expect([response.status, response.body.code]).toEqual([404, 'ORDER_NOT_FOUND']);
  });
});

describe('payments', () => {
  it('PAY-01, EML-01: a successful payment confirms the order and queues the email', async () => {
    const id = await placeOrder();

    const response = await pay(id);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      orderStatus: 'confirmed',
      paymentStatus: 'paid',
      availableActions: ['refund'],
    });
    expect((await customer()).completedOrdersCount).toBe(4);
    expect(await confirmations()).toMatchObject([{ payload: { orderId: id } }]);
    expect(await app.db.prisma.paymentAttempt.findMany()).toMatchObject([
      { orderId: id, outcome: 'succeeded' },
    ]);
  });

  it('PAY-02: a failed attempt is stored and payment can be retried', async () => {
    const id = await placeOrder();

    const failed = await pay(id, 'failed');

    expect(failed.status).toBe(200);
    expect(failed.body).toMatchObject({ paymentStatus: 'pending', availableActions: ['pay'] });
    expect((await customer()).completedOrdersCount).toBe(3);
    expect(await confirmations()).toHaveLength(0);
    expect((await pay(id)).body.paymentStatus).toBe('paid');
    expect(await app.db.prisma.paymentAttempt.count()).toBe(2);
  });

  it('PAY-01: rejects an unknown outcome', async () => {
    const response = await pay(await placeOrder(), 'maybe');

    expect([response.status, response.body.code]).toEqual([400, 'INVALID_REQUEST']);
  });

  it('PAY-04: rejects payment after the deadline, before expiry ran', async () => {
    const id = await placeOrder();
    await expireNow(id);

    const response = await pay(id);

    expect([response.status, response.body.code]).toEqual([409, 'PAYMENT_DEADLINE_PASSED']);
    expect((await details(id)).body).toMatchObject({
      paymentStatus: 'pending',
      availableActions: [],
    });
    expect(await app.db.prisma.paymentAttempt.count()).toBe(0);
  });

  it('PAY-04: rejects a payment whose deadline passed while it waited for the order', async () => {
    const id = await placeOrder();
    await app.db.prisma
      .$executeRaw`UPDATE orders SET expires_at = clock_timestamp() + interval '1 second' WHERE id = ${id}::uuid`;

    let pending: ReturnType<typeof pay> | undefined;
    await app.db.prisma.$transaction(async (other) => {
      await other.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
      pending = pay(id);
      await sleep(1_500);
    });
    const response = await pending!;

    expect([response.status, response.body.code]).toEqual([409, 'PAYMENT_DEADLINE_PASSED']);
  });

  it('PAY-05: many parallel payments succeed only once', async () => {
    const id = await placeOrder();

    const responses = await Promise.all(Array.from({ length: 8 }, () => pay(id)));

    expect(responses.map((r) => r.status).sort()).toEqual([200, ...Array(7).fill(409)]);
    expect((await customer()).completedOrdersCount).toBe(4);
    expect(await confirmations()).toHaveLength(1);
  });
});

describe('refunds', () => {
  it('RFD-01, RFD-02, RFD-03: refunds in full and returns the stock', async () => {
    const id = await placeOrder();
    await pay(id);

    const response = await refund(id);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      orderStatus: 'refunded',
      paymentStatus: 'refunded',
      availableActions: [],
    });
    expect(await stockOf('prd-chair')).toBe(30);
    expect((await customer()).completedOrdersCount).toBe(3);
    expect(await app.db.prisma.refund.findMany()).toMatchObject([
      { orderId: id, amountMinor: 31198 },
    ]);
  });

  it('ORD-06: returns only what a backorder had reserved', async () => {
    const id = await placeOrder([{ productId: 'prd-cable', quantity: 5 }]);
    await pay(id);

    await refund(id);

    expect(await stockOf('prd-cable')).toBe(2);
  });

  it('CPN-04: the coupon is not returned', async () => {
    const id = await placeOrder(undefined, { couponCode: 'WELCOME10' });
    await pay(id);
    expect((await refund(id)).status).toBe(200);

    const response = await app.request('POST', '/orders/quote', {
      email: alice,
      items: [{ productId: 'prd-chair', quantity: 1 }],
      couponCode: 'WELCOME10',
    });

    expect(response.body.code).toBe('COUPON_ALREADY_USED');
  });

  it('RFD-02: two parallel refunds succeed only once', async () => {
    const id = await placeOrder();
    await pay(id);

    const responses = await Promise.all([refund(id), refund(id)]);

    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await stockOf('prd-chair')).toBe(30);
    expect(await app.db.prisma.refund.count()).toBe(1);
  });

  it('RFD-01: an unpaid order cannot be refunded', async () => {
    const response = await refund(await placeOrder());

    expect([response.status, response.body.code]).toEqual([409, 'ORDER_NOT_REFUNDABLE']);
    expect(await stockOf('prd-chair')).toBe(28);
  });
});

describe('error responses', () => {
  it('uses the same shape for malformed JSON', async () => {
    const response = await fetch(`${await app.app.getUrl()}/api/orders/quote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"email":',
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: 'INVALID_REQUEST', message: expect.any(String) });
  });

  it('uses the same shape for a body that is too large', async () => {
    const response = await app.request('POST', '/orders/quote', { email: 'a'.repeat(200_000) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({ code: 'PAYLOAD_TOO_LARGE', message: expect.any(String) });
  });

  it('uses the same shape for an unknown route', async () => {
    const response = await app.request('GET', '/nothing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ code: 'NOT_FOUND', message: expect.any(String) });
  });

  it('hides the details of an unexpected failure', async () => {
    await app.db.prisma.$executeRawUnsafe('ALTER TABLE products RENAME TO products_hidden');
    try {
      const response = await app.request('GET', '/products');

      expect(response.status).toBe(500);
      expect(response.body).toEqual({ code: 'INTERNAL_ERROR', message: 'Something went wrong' });
    } finally {
      await app.db.prisma.$executeRawUnsafe('ALTER TABLE products_hidden RENAME TO products');
    }
  });
});
