import { setTimeout as sleep } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import { RabbitMQContainer, type StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Broker } from '../../src/modules/orders/infrastructure/messaging/broker.js';

let rabbit: StartedRabbitMQContainer;
let broker: Broker;

beforeAll(async () => {
  rabbit = await new RabbitMQContainer('rabbitmq:4-management-alpine').start();
  broker = new Broker(rabbit.getAmqpUrl(), [{ name: 'test', options: { durable: true } }]);
});
afterAll(async () => {
  await broker?.close();
  await rabbit?.stop();
});

describe('broker', () => {
  it('keeps consuming when the connection drops while a message is being handled', async () => {
    const handled: number[] = [];
    const warnings = vi.spyOn(Logger.prototype, 'warn');
    broker.consume('test', async (payload) => {
      const { n } = payload as { n: number };
      // Long enough to still be running after the broker has been reconnected.
      if (n === 1) await sleep(6_000);
      handled.push(n);
    });
    await broker.publish('test', { n: 1 });
    await sleep(500);

    const { exitCode } = await rabbit.exec(['rabbitmqctl', 'close_all_connections', 'test']);
    expect(exitCode).toBe(0);
    await sleep(12_000);
    await broker.publish('test', { n: 2 });

    await vi.waitFor(() => expect(handled).toContain(2), { timeout: 5_000, interval: 200 });
    // Acknowledging on the new channel what the old one delivered would break it again.
    expect(warnings.mock.calls.flat().join()).not.toContain('PRECONDITION_FAILED');
  });
});
