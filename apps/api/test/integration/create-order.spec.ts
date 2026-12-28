import { randomUUID } from 'node:crypto';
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

const item = (productId: string, quantity = 1) => ({ productId, quantity });
const alice = 'alice@example.com';

const create = (body: object, key: string = randomUUID()) =>
  app.request('POST', '/orders', body, { 'idempotency-key': key });
const quote = (body: object) => app.request('POST', '/orders/quote', body);

const stockOf = async (id: string) =>
  (await app.db.prisma.product.findUniqueOrThrow({ where: { id } })).inStock;
const setStock = (id: string, inStock: number) =>
  app.db.prisma.product.update({ where: { id }, data: { inStock } });
const orderCount = () => app.db.prisma.order.count();

describe('GET /api/products', () => {
  it('ORD-01, PRC-01: lists products with their prices', async () => {
    const response = await app.request('GET', '/products');

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(8);
    expect(response.body).toContainEqual({
      id: 'prd-lamp',
      name: 'Desk Lamp',
      shortDescription: 'Dimmable LED lamp',
      category: null,
      inStock: 25,
      allowSellingWhenOutOfStock: false,
      priceGbpMinor: 2999,
      priceEurMinor: 3499,
    });
  });
});

describe('POST /api/orders', () => {
  it('ORD-01, ORD-07, ORD-09: creates an order with merged lines and totals', async () => {
    const response = await create({
      email: '  Alice@Example.com ',
      items: [item('prd-chair'), item('prd-lamp'), item('prd-chair')],
      couponCode: 'SOFA20',
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      orderStatus: 'awaiting_payment',
      paymentStatus: 'pending',
      currency: 'GBP',
      deliveryCountry: 'GB',
      couponCode: 'SOFA20',
      subtotalMinor: 28997,
      discountMinor: 5200,
      vatMinor: 4760,
      totalMinor: 28557,
      availableActions: ['pay'],
    });
    expect(response.body.items).toMatchObject([
      { productId: 'prd-chair', quantity: 2, totalMinor: 24958 },
      { productId: 'prd-lamp', quantity: 1, totalMinor: 3599 },
    ]);
  });

  it('ORD-05, PAY-03: reserves stock and queues the expiry in the same transaction', async () => {
    const response = await create({ email: alice, items: [item('prd-chair', 3)] });

    expect(response.status).toBe(201);
    expect(await stockOf('prd-chair')).toBe(27);
    const { createdAt, expiresAt, id } = response.body;
    expect(Date.parse(expiresAt) - Date.parse(createdAt)).toBe(600_000);
    const outbox = await app.db.prisma.outboxMessage.findMany();
    expect(outbox).toMatchObject([
      { type: 'order.expire', payload: { orderId: id, expiresAt }, publishedAt: null },
    ]);
  });

  it('ORD-02: rejects an unknown email', async () => {
    const response = await create({ email: 'nobody@example.com', items: [item('prd-chair')] });

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('CUSTOMER_NOT_FOUND');
    expect(await orderCount()).toBe(0);
  });

  it('ORD-01: rejects an unknown product', async () => {
    const response = await create({ email: alice, items: [item('ghost')] });

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('PRODUCT_NOT_FOUND');
  });

  it('ORD-03, ORD-04: a GB customer paying in EUR gets EUR prices and GB VAT', async () => {
    const response = await create({ email: 'chloe@example.com', items: [item('prd-chair')] });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ currency: 'EUR', vatRateBps: 2000, totalMinor: 17999 });
  });

  it('ORD-03: rejects a product without a price in the customer currency', async () => {
    // The price list is optional in the existing data, although the seed fills both.
    await app.db.prisma.product.update({
      where: { id: 'prd-lamp' },
      data: { priceEurMinor: null },
    });

    const response = await create({ email: 'brian@example.com', items: [item('prd-lamp')] });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('PRODUCT_NOT_AVAILABLE_IN_CURRENCY');
  });

  it('ORD-05: rejects more than the stock and changes nothing', async () => {
    const response = await create({
      email: alice,
      items: [item('prd-chair'), item('prd-monitor', 9)],
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('INSUFFICIENT_STOCK');
    expect(await stockOf('prd-chair')).toBe(30);
    expect(await orderCount()).toBe(0);
  });

  it('ORD-06: a backorder reserves only what is in stock', async () => {
    const response = await create({ email: alice, items: [item('prd-cable', 5)] });

    expect(response.status).toBe(201);
    expect(response.body.items).toMatchObject([{ quantity: 5 }]);
    expect(await stockOf('prd-cable')).toBe(0);
    const line = await app.db.prisma.orderItem.findFirst();
    expect(line?.reservedQuantity).toBe(2);
  });

  it('ORD-06: parallel backorders never reserve the same units twice', async () => {
    const body = { email: alice, items: [item('prd-cable', 2)] };

    const responses = await Promise.all([create(body), create(body)]);

    expect(responses.map((r) => r.status)).toEqual([201, 201]);
    const lines = await app.db.prisma.orderItem.findMany();
    expect(lines.reduce((sum, line) => sum + line.reservedQuantity, 0)).toBe(2);
    expect(await stockOf('prd-cable')).toBe(0);
  });

  it('ORD-05: only one of two parallel orders gets the last item', async () => {
    await setStock('prd-monitor', 1);
    const body = { email: alice, items: [item('prd-monitor')] };

    const responses = await Promise.all([create(body), create(body)]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockOf('prd-monitor')).toBe(0);
  });

  it('ORD-05: parallel orders listing products in opposite order do not deadlock', async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, index) => {
        const items = [item('prd-chair'), item('prd-desk')];
        return create({ email: alice, items: index % 2 ? items.reverse() : items });
      }),
    );

    expect(responses.map((r) => r.status)).toEqual(Array(10).fill(201));
    expect(await stockOf('prd-chair')).toBe(20);
    expect(await stockOf('prd-desk')).toBe(2);
  });

  it('ORD-09: a later price change does not alter the saved order', async () => {
    const response = await create({ email: alice, items: [item('prd-chair')] });
    await app.db.prisma.product.update({ where: { id: 'prd-chair' }, data: { priceGbpMinor: 1 } });

    expect(response.status).toBe(201);
    const line = await app.db.prisma.orderItem.findFirst();
    expect(line?.unitPriceMinor).toBe(12999);
  });

  it.each([
    ['no items', { email: alice, items: [] }],
    ['a zero quantity', { email: alice, items: [item('prd-chair', 0)] }],
    ['a malformed email', { email: 'alice', items: [item('prd-chair')] }],
  ])('rejects a request with %s', async (_label, body) => {
    const response = await create(body);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it('ORD-10: rejects more than 1000 units of one product', async () => {
    const response = await create({ email: alice, items: [item('prd-sofa', 1001)] });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('QUANTITY_TOO_LARGE');
  });
});

describe('idempotency', () => {
  const body = { email: alice, items: [item('prd-monitor')], couponCode: 'WELCOME10' };

  it('ORD-08: requires a key', async () => {
    const response = await app.request('POST', '/orders', body);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it('ORD-08: rejects a key that is too short', async () => {
    const response = await create(body, 'abc');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it('ORD-08: a repeated request returns the same order once', async () => {
    const key = randomUUID();
    const first = await create(body, key);

    const second = await create(body, key);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.id).toBe(first.body.id);
    expect(await orderCount()).toBe(1);
    expect(await stockOf('prd-monitor')).toBe(7);
  });

  it('ORD-08: parallel repeats work even for the last item and a single-use coupon', async () => {
    await setStock('prd-monitor', 1);
    const key = randomUUID();

    const responses = await Promise.all([create(body, key), create(body, key)]);

    expect(responses.map((r) => r.status)).toEqual([201, 201]);
    expect(responses[0]!.body.id).toBe(responses[1]!.body.id);
    expect(await orderCount()).toBe(1);
  });

  it.each([
    ['another cart', { ...body, items: [item('prd-monitor', 2)] }],
    ['another coupon', { ...body, couponCode: undefined }],
    ['another customer', { ...body, email: 'chloe@example.com' }],
  ])('ORD-08: rejects the same key with %s', async (_label, changed) => {
    const key = randomUUID();
    await create(body, key);

    const response = await create(changed, key);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      code: 'IDEMPOTENCY_KEY_REUSED',
      message: expect.any(String),
    });
  });
});

describe('coupons', () => {
  const order = (couponCode: string) => ({
    email: alice,
    items: [item('prd-chair')],
    couponCode,
  });

  it.each([
    ['NOPE', 422, 'COUPON_NOT_FOUND'],
    ['TECH15', 422, 'COUPON_NOT_FOUND'],
    ['OLD50', 422, 'COUPON_EXPIRED'],
  ])('CPN-01: rejects %s', async (code, status, error) => {
    const response = await create(order(code));

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(error);
  });

  it('CPN-02: accepts only one coupon per order', async () => {
    const response = await create({ ...order('SOFA20'), couponCode: ['SOFA20', 'WELCOME10'] });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it('CPN-04: cannot be used by a second order', async () => {
    await create(order('WELCOME10'));

    const response = await create(order('WELCOME10'));

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('COUPON_ALREADY_USED');
    expect(await stockOf('prd-chair')).toBe(29);
  });

  it('CPN-04: only one of two parallel orders gets the coupon', async () => {
    const other = { ...order('WELCOME10'), items: [item('prd-desk')] };

    const responses = await Promise.all([create(order('WELCOME10')), create(other)]);

    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await orderCount()).toBe(1);
  });

  it('CPN-04: is free again after the order expired', async () => {
    const first = await create(order('WELCOME10'));
    expect(first.status).toBe(201);
    await app.db.prisma.order.update({
      where: { id: first.body.id },
      data: { orderStatus: 'cancelled', paymentStatus: 'expired' },
    });

    expect((await create(order('WELCOME10'))).status).toBe(201);
  });
});

describe('POST /api/orders/quote', () => {
  const body = {
    email: alice,
    items: [item('prd-chair', 2), item('prd-lamp')],
    couponCode: 'SOFA20',
  };

  it('PRC-05: returns the amounts of the future order and saves nothing', async () => {
    const quoted = await quote(body);
    expect(quoted.status).toBe(200);
    expect(await orderCount()).toBe(0);
    expect(await stockOf('prd-chair')).toBe(30);

    const created = await create(body);

    const amounts = ['subtotalMinor', 'discountMinor', 'vatMinor', 'totalMinor'] as const;
    for (const amount of amounts) expect(quoted.body[amount]).toBe(created.body[amount]);
  });

  it('PRC-05, CPN-04: reports a used coupon before ordering', async () => {
    await create(body);

    const response = await quote(body);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('COUPON_ALREADY_USED');
  });
});
