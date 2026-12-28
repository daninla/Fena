import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    // Containers need time to start on the first run.
    testTimeout: 30_000,
    hookTimeout: 180_000,
  },
});
