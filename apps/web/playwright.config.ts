import { defineConfig } from '@playwright/test';
import { WEB_URL } from './e2e/stack';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/stack.ts',
  // The tests share one database: stock and single-use coupons must not be raced.
  workers: 1,
  // A second attempt would find its coupon already used.
  retries: 0,
  use: { baseURL: WEB_URL, trace: 'retain-on-failure' },
});
