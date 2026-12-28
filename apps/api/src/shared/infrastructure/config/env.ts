import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.url(),
  RABBITMQ_URL: z.url(),
  // How long an order can be paid for; also the delay of the expiry message.
  PAYMENT_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
  PORT: z.coerce.number().int().positive().default(3000),
});

export type Env = z.infer<typeof envSchema>;

/** Fails fast on start-up when the configuration is incomplete. */
export function validateEnv(raw: Record<string, unknown>): Env {
  return envSchema.parse(raw);
}
