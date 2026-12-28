import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from '../support/app.js';

let app: Awaited<ReturnType<typeof startApp>>;

beforeAll(async () => {
  app = await startApp();
});

afterAll(async () => {
  await app?.stop();
});

describe('GET /api/health', () => {
  it('reports ok when the database is reachable', async () => {
    const response = await app.request('GET', '/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('reports 503 when the database is gone', async () => {
    await app.db.stop();

    const response = await app.request('GET', '/health');

    expect(response.status).toBe(503);
  });
});
