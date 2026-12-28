import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import { connect } from 'amqplib';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { startApp } from '../support/app.js';

let rabbit: StartedRabbitMQContainer;
let app: Awaited<ReturnType<typeof startApp>>;
let worker: INestApplicationContext;

beforeAll(async () => {
  rabbit = await new RabbitMQContainer('rabbitmq:4-management-alpine').start();
  app = await startApp({
    RABBITMQ_URL: rabbit.getAmqpUrl(),
    PAYMENT_WINDOW_SECONDS: '3',
  });
  const { WorkerModule } = await import('../../src/worker.module.js');
  worker = await NestFactory.createApplicationContext(WorkerModule, { logger: false });
});
beforeEach(async () => {
  await app.reset();
});
afterAll(async () => {
  await worker?.close();
  await app?.stop();
  await rabbit?.stop();
});

async function placeOrder() {
  const response = await app.request(
    'POST',
    '/orders',
    { email: 'alice@example.com', items: [{ productId: 'prd-chair', quantity: 2 }] },
    { 'idempotency-key': randomUUID() },
  );
  expect(response.status).toBe(201);
  return response.body.id as string;
}

const statusOf = async (id: string) =>
  (await app.db.prisma.order.findUniqueOrThrow({ where: { id } })).paymentStatus;
const becomesExpired = (id: string, timeout: number) =>
  vi.waitFor(async () => expect(await statusOf(id)).toBe('expired'), { timeout, interval: 200 });

async function broker(command: 'stop_app' | 'start_app') {
  const { exitCode, output } = await rabbit.exec(['rabbitmqctl', command]);
  expect(exitCode, output).toBe(0);
}

describe('worker: expiry', () => {
  it('PAY-03: an unpaid order expires without any customer activity', async () => {
    const id = await placeOrder();

    await sleep(1_000);
    expect(await statusOf(id)).toBe('pending');
    await becomesExpired(id, 10_000);
  });

  it('PAY-03: a paid order stays paid after the window', async () => {
    const id = await placeOrder();
    await app.request('POST', `/orders/${id}/payments`, { outcome: 'succeeded' });

    await sleep(5_000);

    expect(await statusOf(id)).toBe('paid');
  });

  it('PAY-03: a message that arrives early is checked again later', async () => {
    const id = await placeOrder();
    // The queued message still carries the old deadline, so it comes back too soon.
    await app.db.prisma
      .$executeRaw`UPDATE orders SET expires_at = expires_at + interval '3 seconds' WHERE id = ${id}::uuid`;

    await becomesExpired(id, 15_000);
  });

  it('drops a message that is not JSON instead of redelivering it for ever', async () => {
    const connection = await connect(rabbit.getAmqpUrl());
    const channel = await connection.createConfirmChannel();
    channel.sendToQueue('orders.expiry', Buffer.from('not json'));
    await channel.waitForConfirms();
    await connection.close();

    await sleep(2_000);

    const { output } = await rabbit.exec([
      'rabbitmqctl',
      '-q',
      'list_queues',
      'name',
      'messages',
    ]);
    expect(output).toMatch(/^orders\.expiry\s+0$/m);
  });

  it('PAY-03: catches up after a broker outage, while orders keep working', async () => {
    await broker('stop_app');
    let unpaid: string;
    let paid: string;
    try {
      unpaid = await placeOrder();
      paid = await placeOrder();
      const payment = await app.request('POST', `/orders/${paid}/payments`, {
        outcome: 'succeeded',
      });
      expect(payment.status).toBe(200);

      await sleep(4_000);
      expect(await statusOf(unpaid)).toBe('pending');
    } finally {
      await broker('start_app');
    }

    await becomesExpired(unpaid, 20_000);
    // EML-02: the payment did not wait for the broker; the email follows once it is back.
    await vi.waitFor(
      async () =>
        expect(
          await app.db.prisma.emailNotification.findFirst({ where: { orderId: paid } }),
        ).toMatchObject({ status: 'sent' }),
      { timeout: 10_000, interval: 200 },
    );
  });
});
