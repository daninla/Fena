import type { QueueDefinition } from './expiry-queues.js';

/**
 * process ──(failed)──> retry ──(delay passes)──> process
 *         └─(no retries left)──> dead letters, kept for a person to look at
 */
export function emailQueues(retryDelaysSeconds: number[]) {
  const process: QueueDefinition = { name: 'orders.email', options: { durable: true } };

  return {
    process,
    // One queue per delay: RabbitMQ only expires messages at the head of a queue.
    retry: retryDelaysSeconds.map(
      (seconds): QueueDefinition => ({
        name: `orders.email.retry.${seconds}s`,
        options: {
          durable: true,
          messageTtl: seconds * 1000,
          deadLetterExchange: '',
          deadLetterRoutingKey: process.name,
        },
      }),
    ),
    dead: { name: 'orders.email.dlq', options: { durable: true } } as QueueDefinition,
  };
}
