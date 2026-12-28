import type { Options } from 'amqplib';

export interface QueueDefinition {
  name: string;
  options: Options.AssertQueue;
}

/**
 * delay ──(payment window passes)──> process <──(short wait)── recheck
 *
 * The TTL is part of the name: RabbitMQ does not allow changing it on a queue
 * that already exists.
 */
export function expiryQueues(paymentWindowSeconds: number) {
  const windowMs = paymentWindowSeconds * 1000;
  const recheckMs = Math.min(5_000, windowMs / 4);

  const waiting = (name: string, ttlMs: number): QueueDefinition => ({
    name,
    options: {
      durable: true,
      messageTtl: ttlMs,
      // The default exchange routes by queue name.
      deadLetterExchange: '',
      deadLetterRoutingKey: 'orders.expiry',
    },
  });

  return {
    process: { name: 'orders.expiry', options: { durable: true } } as QueueDefinition,
    delay: waiting(`orders.expiry.delay.${paymentWindowSeconds}s`, windowMs),
    recheck: waiting(`orders.expiry.recheck.${recheckMs}ms`, recheckMs),
  };
}
