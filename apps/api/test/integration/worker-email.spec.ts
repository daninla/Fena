import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import { connect } from 'amqplib';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mailer, type Email } from '../../src/modules/orders/application/ports/mailer.js';
import { startApp } from '../support/app.js';

/** Fails the next `failures` sends, then delivers. */
class TestMailer extends Mailer {
  sent: Email[] = [];
  attempts: number[] = [];
  failures = 0;

  async send(email: Email) {
    this.attempts.push(Date.now());
    if (this.failures > 0) {
      this.failures -= 1;
      throw new Error('mail server unavailable');
    }
    this.sent.push(email);
  }
}

const mailer = new TestMailer();
let rabbit: StartedRabbitMQContainer;
let app: Awaited<ReturnType<typeof startApp>>;
let worker: INestApplicationContext;

beforeAll(async () => {
  rabbit = await new RabbitMQContainer('rabbitmq:4-management-alpine').start();
  app = await startApp({
    RABBITMQ_URL: rabbit.getAmqpUrl(),
    EMAIL_RETRY_DELAYS_SECONDS: '1,2',
  });
  const { WorkerModule } = await import('../../src/worker.module.js');
  const module = await Test.createTestingModule({ imports: [WorkerModule] })
    .overrideProvider(Mailer)
    .useValue(mailer)
    .compile();
  module.useLogger(false);
  worker = await module.init();
});
beforeEach(async () => {
  await app.reset();
  Object.assign(mailer, { sent: [], attempts: [], failures: 0 });
});
afterAll(async () => {
  await worker?.close();
  await app?.stop();
  await rabbit?.stop();
});

async function paidOrder() {
  const created = await app.request(
    'POST',
    '/orders',
    { email: 'alice@example.com', items: [{ productId: 'prd-chair', quantity: 1 }] },
    { 'idempotency-key': randomUUID() },
  );
  const id = created.body.id as string;
  const paid = await app.request('POST', `/orders/${id}/payments`, { outcome: 'succeeded' });
  expect(paid.status).toBe(200);
  return id;
}

const notification = () => app.db.prisma.emailNotification.findFirst();
const eventually = (check: () => unknown) =>
  vi.waitFor(check, { timeout: 15_000, interval: 200 });

async function deadLetters() {
  const { output } = await rabbit.exec(['rabbitmqctl', '-q', 'list_queues', 'name', 'messages']);
  return Number(/^orders\.email\.dlq\s+(\d+)$/m.exec(output)?.[1]);
}

describe('worker: confirmation email', () => {
  it('EML-01: a paid order is confirmed by email', async () => {
    const id = await paidOrder();

    await eventually(() => expect(mailer.sent).toHaveLength(1));
    expect(mailer.sent[0]!.subject).toBe(`Order confirmation ${id}`);
  });

  it('EML-04: retries a temporary failure with growing delays', async () => {
    mailer.failures = 2;
    await paidOrder();

    await eventually(() => expect(mailer.sent).toHaveLength(1));

    const [first, second, third] = mailer.attempts;
    expect(second! - first!).toBeGreaterThanOrEqual(900);
    expect(third! - second!).toBeGreaterThanOrEqual(1_900);
    await eventually(async () =>
      expect(await notification()).toMatchObject({ status: 'sent', attempts: 3 }),
    );
  });

  it('EML-03, EML-04: dead-letters a permanent failure and leaves the payment alone', async () => {
    mailer.failures = Infinity;
    const id = await paidOrder();

    await eventually(async () => expect(await deadLetters()).toBe(1));

    expect(mailer.attempts).toHaveLength(3);
    await eventually(async () =>
      expect(await notification()).toMatchObject({ status: 'failed', attempts: 3 }),
    );
    const order = await app.db.prisma.order.findUniqueOrThrow({ where: { id } });
    expect(order).toMatchObject({ orderStatus: 'confirmed', paymentStatus: 'paid' });
  });

  it('EML-05: a duplicated message does not send a second email', async () => {
    const id = await paidOrder();
    await eventually(async () => expect(await notification()).toMatchObject({ status: 'sent' }));

    const connection = await connect(rabbit.getAmqpUrl());
    const channel = await connection.createConfirmChannel();
    channel.sendToQueue('orders.email', Buffer.from(JSON.stringify({ orderId: id, attempt: 1 })));
    await channel.waitForConfirms();
    await connection.close();
    await sleep(2_000);

    expect(mailer.sent).toHaveLength(1);
  });
});
