import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ExpireOrder } from '../../src/modules/orders/application/expire-order.js';
import { startApp } from '../support/app.js';

let app: Awaited<ReturnType<typeof startApp>>;
let expireOrder: ExpireOrder;

beforeAll(async () => {
  app = await startApp();
  expireOrder = app.app.get(ExpireOrder, { strict: false });
});
beforeEach(async () => {
  await app.reset();
});
afterAll(async () => {
  await app?.stop();
});

const alice = 'alice@example.com';

async function placeOrder(extra: { couponCode?: string } = {}) {
  const response = await app.request(
    'POST',
    '/orders',
    { email: alice, items: [{ productId: 'prd-chair', quantity: 2 }], ...extra },
    { 'idempotency-key': randomUUID() },
  );
  expect(response.status).toBe(201);
  return response.body.id as string;
}

const pay = (id: string) =>
  app.request('POST', `/orders/${id}/payments`, { outcome: 'succeeded' });
const order = (id: string) => app.db.prisma.order.findUniqueOrThrow({ where: { id } });
const customer = () => app.db.prisma.customer.findUniqueOrThrow({ where: { email: alice } });
const chairs = async () =>
  (await app.db.prisma.product.findUniqueOrThrow({ where: { id: 'prd-chair' } })).inStock;
const passDeadline = (id: string) =>
  app.db.prisma.$executeRaw`UPDATE orders SET expires_at = clock_timestamp() WHERE id = ${id}::uuid`;

describe('expiring an unpaid order', () => {
  it('PAY-03: cancels it, returns the stock and counts it as abandoned', async () => {
    const id = await placeOrder();
    await passDeadline(id);
    const before = (await customer()).abandonedOrdersCount;

    expect(await expireOrder.execute(id)).toBe('expired');

    expect(await order(id)).toMatchObject({ orderStatus: 'cancelled', paymentStatus: 'expired' });
    expect(await chairs()).toBe(30);
    expect((await customer()).abandonedOrdersCount).toBe(before + 1);
  });

  it('PAY-03: leaves an order whose deadline has not passed', async () => {
    const id = await placeOrder();

    expect(await expireOrder.execute(id)).toBe('not-due');

    expect((await order(id)).paymentStatus).toBe('pending');
    expect(await chairs()).toBe(28);
  });

  it('PAY-03: ignores a paid order, even after the deadline', async () => {
    const id = await placeOrder();
    await pay(id);
    await passDeadline(id);

    expect(await expireOrder.execute(id)).toBe('ignored');

    expect((await order(id)).paymentStatus).toBe('paid');
    expect(await chairs()).toBe(28);
  });

  it('PAY-03: ignores an order that does not exist', async () => {
    expect(await expireOrder.execute(randomUUID())).toBe('ignored');
  });

  it('PAY-03: duplicated messages expire the order once', async () => {
    const id = await placeOrder();
    await passDeadline(id);
    const before = (await customer()).abandonedOrdersCount;

    const outcomes = await Promise.all(Array.from({ length: 6 }, () => expireOrder.execute(id)));

    expect(outcomes.filter((outcome) => outcome === 'expired')).toHaveLength(1);
    expect(await chairs()).toBe(30);
    expect((await customer()).abandonedOrdersCount).toBe(before + 1);
  });

  it('CPN-04: releases the coupon', async () => {
    const id = await placeOrder({ couponCode: 'WELCOME10' });
    await passDeadline(id);

    await expireOrder.execute(id);

    await placeOrder({ couponCode: 'WELCOME10' });
  });

  it('PAY-03, PAY-05: expiry cannot overtake a payment accepted just before the deadline', async () => {
    const id = await placeOrder();
    await app.db.prisma
      .$executeRaw`UPDATE orders SET expires_at = clock_timestamp() + interval '1 second' WHERE id = ${id}::uuid`;
    const before = (await customer()).abandonedOrdersCount;

    let racing: Promise<[Awaited<ReturnType<typeof pay>>, string]> | undefined;
    await app.db.prisma.$transaction(async (other) => {
      // Holds the payment after its deadline check, before it can commit.
      await other.$queryRaw`SELECT id FROM customers WHERE email = ${alice} FOR UPDATE`;
      const payment = pay(id);
      await sleep(1_500);
      racing = Promise.all([payment, expireOrder.execute(id)]);
      await sleep(200);
    });
    const [payment, outcome] = await racing!;

    expect(payment.status).toBe(200);
    expect(outcome).toBe('ignored');
    expect((await order(id)).paymentStatus).toBe('paid');
    expect(await chairs()).toBe(28);
    expect((await customer()).abandonedOrdersCount).toBe(before);
  });

  it('PAY-03, PAY-04: payment and expiry that both wait for the order end as expired', async () => {
    const id = await placeOrder();
    await app.db.prisma
      .$executeRaw`UPDATE orders SET expires_at = clock_timestamp() + interval '1 second' WHERE id = ${id}::uuid`;

    let waiting: Promise<[Awaited<ReturnType<typeof pay>>, string]> | undefined;
    await app.db.prisma.$transaction(async (other) => {
      await other.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
      const payment = pay(id);
      await sleep(1_500);
      waiting = Promise.all([payment, expireOrder.execute(id)]);
      await sleep(200);
    });
    const [payment, outcome] = await waiting!;

    expect(payment.status).toBe(409);
    expect(outcome).toBe('expired');
    expect((await order(id)).paymentStatus).toBe('expired');
    expect(await chairs()).toBe(30);
  });
});
