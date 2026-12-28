import { Logger } from '@nestjs/common';
import amqp, { type AmqpConnectionManager, type ChannelWrapper } from 'amqp-connection-manager';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import type { QueueDefinition } from './expiry-queues.js';

const PUBLISH_TIMEOUT_MS = 5_000;

/** Our only contact with the RabbitMQ client. Reconnects by itself. */
export class Broker {
  private readonly logger = new Logger(Broker.name);
  private readonly connection: AmqpConnectionManager;
  private readonly channel: ChannelWrapper;
  private readonly inFlight = new Set<Promise<void>>();
  /** Grows with every lost connection; delivery tags are only valid within one. */
  private generation = 0;

  constructor(url: string, queues: QueueDefinition[]) {
    this.connection = amqp.connect([url], {
      heartbeatIntervalInSeconds: 5,
      reconnectTimeInSeconds: 2,
    });
    this.connection.on('connectFailed', ({ err }) => this.logger.warn(`No broker: ${err.message}`));
    this.connection.on('disconnect', ({ err }) => {
      this.generation += 1;
      this.logger.warn(`Broker lost: ${err?.message}`);
    });

    // Queues are declared before anything is published: the broker would
    // silently drop a message for a queue that does not exist.
    this.channel = this.connection.createChannel({
      setup: async (channel: ConfirmChannel) => {
        for (const { name, options } of queues) await channel.assertQueue(name, options);
      },
    });
    this.channel.on('error', (error) => this.logger.error(error));
  }

  isConnected(): boolean {
    return this.connection.isConnected();
  }

  /** Resolves when the broker has confirmed the message. */
  async publish(queue: string, payload: object): Promise<void> {
    await this.channel.sendToQueue(queue, Buffer.from(JSON.stringify(payload)), {
      persistent: true,
      timeout: PUBLISH_TIMEOUT_MS,
    });
  }

  /**
   * A message is acknowledged when the handler succeeds, and redelivered when it
   * throws. One that is not JSON can never succeed, so it is dropped.
   */
  consume(queue: string, handle: (payload: unknown) => Promise<void>): void {
    // Not awaited: the worker must start even while the broker is down.
    void this.channel.waitForConnect().then(() =>
      this.channel.consume(
        queue,
        (message) => {
          const work: Promise<void> = this.process(message, handle).finally(() =>
            this.inFlight.delete(work),
          );
          this.inFlight.add(work);
        },
        { prefetch: 10 },
      ),
    );
  }

  private async process(
    message: ConsumeMessage,
    handle: (payload: unknown) => Promise<void>,
  ): Promise<void> {
    const generation = this.generation;
    let succeeded = true;
    let payload: unknown;
    try {
      payload = JSON.parse(message.content.toString());
    } catch {
      this.logger.error(`Dropping a message that is not JSON from ${message.fields.routingKey}`);
      this.channel.ack(message);
      return;
    }
    try {
      await handle(payload);
    } catch (error) {
      this.logger.error(error);
      succeeded = false;
    }
    // After a reconnect the broker delivers the message again by itself.
    if (generation !== this.generation) return;
    if (succeeded) this.channel.ack(message);
    else this.channel.nack(message, false, true);
  }

  async close(): Promise<void> {
    await this.channel.cancelAll();
    await Promise.all(this.inFlight);
    await this.channel.close();
    await this.connection.close();
  }
}
