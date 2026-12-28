import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.url(),
  RABBITMQ_URL: z.url(),
  // How long an order can be paid for; also the delay of the expiry message.
  PAYMENT_WINDOW_SECONDS: z.coerce.number().int().positive().default(600),
  // Delay before each retry of a failed email; after the last one it is dead-lettered.
  EMAIL_RETRY_DELAYS_SECONDS: z
    .string()
    .default('5,30,120')
    .transform((value) => value.split(',').map(Number))
    .pipe(z.array(z.number().int().positive()).min(1)),
  // 0 to 1: how often the fake mail server refuses an email.
  FAKE_MAIL_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  PORT: z.coerce.number().int().positive().default(3000),
});

export type Env = z.infer<typeof envSchema>;

/** Fails fast on start-up when the configuration is incomplete. */
export function validateEnv(raw: Record<string, unknown>): Env {
  return envSchema.parse(raw);
}
