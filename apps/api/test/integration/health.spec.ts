import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startDatabase } from '../support/database.js';

let db: Awaited<ReturnType<typeof startDatabase>>;
let app: INestApplication;
let healthUrl: string;

beforeAll(async () => {
  db = await startDatabase();
  process.env.DATABASE_URL = db.url;
  // Nothing listens here: the API has to work without the broker.
  process.env.RABBITMQ_URL = 'amqp://localhost:1';

  // Imported late because the configuration is read when the module is loaded.
  const { AppModule } = await import('../../src/app.module.js');
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api');
  await app.listen(0);
  healthUrl = `${await app.getUrl()}/api/health`;
});

afterAll(async () => {
  await app?.close();
  await db?.stop();
});

describe('GET /api/health', () => {
  it('reports ok when the database is reachable', async () => {
    const response = await fetch(healthUrl);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('reports 503 when the database is gone', async () => {
    await db.stop();

    const response = await fetch(healthUrl);

    expect(response.status).toBe(503);
  });
});
