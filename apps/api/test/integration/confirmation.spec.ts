import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mailer, type Email } from '../../src/modules/orders/application/ports/mailer.js';
import { UnitOfWork } from '../../src/modules/orders/application/ports/unit-of-work.js';
import { SendOrderConfirmation } from '../../src/modules/orders/application/send-order-confirmation.js';
import { startApp } from '../support/app.js';

class TestMailer extends Mailer {
  sent: Email[] = [];
  failing = false;

  async send(email: Email) {
    if (this.failing) throw new Error('mail server unavailable');
    this.sent.push(email);
  }
}

let app: Awaited<ReturnType<typeof startApp>>;
let mailer: TestMailer;
let confirmation: SendOrderConfirmation;

beforeAll(async () => {
  app = await startApp();
});
beforeEach(async () => {
  await app.reset();
  mailer = new TestMailer();
  confirmation = new SendOrderConfirmation(app.app.get(UnitOfWork, { strict: false }), mailer);
});
afterAll(async () => {
  await app?.stop();
});

async function placeOrder() {
  const response = await app.request(
    'POST',
    '/orders',
    {
      email: 'alice@example.com',
      items: [{ productId: 'prd-chair', quantity: 2 }],
      couponCode: 'WELCOME10',
    },
    { 'idempotency-key': randomUUID() },
  );
  expect(response.status).toBe(201);
  return response.body.id as string;
}

async function paidOrder() {
  const id = await placeOrder();
  await app.request('POST', `/orders/${id}/payments`, { outcome: 'succeeded' });
  return id;
}

const notifications = () => app.db.prisma.emailNotification.findMany();

describe('order confirmation email', () => {
  it('EML-01: sends the order details to the customer and records it', async () => {
    const id = await paidOrder();

    expect(await confirmation.execute(id)).toBe('sent');

    expect(mailer.sent).toHaveLength(1);
    const [email] = mailer.sent;
    expect(email).toMatchObject({
      to: 'alice@example.com',
      subject: `Order confirmation ${id}`,
    });
    expect(email!.text).toContain('2 x Office Chair');
    expect(email!.text).toContain('Discount (WELCOME10): -26.00 GBP');
    expect(email!.text).toContain('VAT 20%: 46.80 GBP');
    expect(email!.text).toContain('Total: 280.78 GBP');
    expect(await notifications()).toMatchObject([{ orderId: id, status: 'sent', attempts: 1 }]);
  });

  it('EML-05: does not send it again', async () => {
    const id = await paidOrder();
    await confirmation.execute(id);

    expect(await confirmation.execute(id)).toBe('skipped');

    expect(mailer.sent).toHaveLength(1);
  });

  it('EML-05: a duplicate that fails later does not undo the record of the sent email', async () => {
    const id = await paidOrder();
    // Two copies of one message are both inside `send` at the same moment.
    const gates: { resolve: () => void; reject: (error: Error) => void }[] = [];
    mailer.send = () =>
      new Promise<void>((resolve, reject) => {
        gates.push({ resolve, reject });
      });
    // Either call may reach the mail server first.
    const runs = [1, 2].map(() => confirmation.execute(id).catch(() => 'failed'));
    await vi.waitFor(() => expect(gates).toHaveLength(2));

    gates[0]!.resolve();
    await Promise.race(runs);
    gates[1]!.reject(new Error('mail server unavailable'));
    await Promise.all(runs);

    expect(await notifications()).toMatchObject([{ status: 'sent', attempts: 2 }]);
    expect(await confirmation.execute(id)).toBe('skipped');
  });

  it('EML-03, EML-04: a failure is counted and reported, the order stays paid', async () => {
    const id = await paidOrder();
    mailer.failing = true;

    await expect(confirmation.execute(id)).rejects.toThrow('mail server unavailable');
    expect(await notifications()).toMatchObject([{ status: 'pending', attempts: 1 }]);

    mailer.failing = false;
    expect(await confirmation.execute(id)).toBe('sent');
    expect(await notifications()).toMatchObject([{ status: 'sent', attempts: 2 }]);
    const order = await app.db.prisma.order.findUniqueOrThrow({ where: { id } });
    expect(order.paymentStatus).toBe('paid');
  });

  it('EML-04: marks it as failed when the retries are used up', async () => {
    const id = await paidOrder();
    mailer.failing = true;
    await confirmation.execute(id).catch(() => {});

    await confirmation.giveUp(id);

    expect(await notifications()).toMatchObject([{ status: 'failed', attempts: 1 }]);
  });

  it('EML-06: still confirms an order that was refunded in the meantime', async () => {
    const id = await paidOrder();
    await app.request('POST', `/orders/${id}/refund`);

    expect(await confirmation.execute(id)).toBe('sent');
  });

  it('EML-01: sends nothing for an unpaid or unknown order', async () => {
    expect(await confirmation.execute(await placeOrder())).toBe('skipped');
    expect(await confirmation.execute(randomUUID())).toBe('skipped');
    expect(mailer.sent).toHaveLength(0);
  });
});
