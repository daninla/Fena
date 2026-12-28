import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { seedDatabase } from '../../prisma/seed-database.js';
import { startDatabase } from './database.js';

/** Starts the HTTP application against a throwaway database. */
export async function startApp(env: Record<string, string> = {}) {
  const db = await startDatabase();
  process.env.DATABASE_URL = db.url;
  // Nothing listens here: the API has to work without the broker.
  process.env.RABBITMQ_URL = 'amqp://localhost:1';
  Object.assign(process.env, env);

  // Imported late because the configuration is read when the module is loaded.
  const { AppModule } = await import('../../src/app.module.js');
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  await app.listen(0);
  const baseUrl = `${await app.getUrl()}/api`;

  async function request(method: string, path: string, body?: unknown, headers = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  return {
    app,
    db,
    request,
    /** Empties the database and inserts the seed data again. */
    async reset() {
      await db.prisma.$executeRawUnsafe(
        'TRUNCATE customers, products, orders, discount_coupons, outbox_messages CASCADE',
      );
      await seedDatabase(db.prisma);
    },
    async stop() {
      await app.close();
      await db.stop();
    },
  };
}
