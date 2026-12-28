import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { PrismaClient } from '../../src/shared/infrastructure/prisma/generated/client.js';

const apiRoot = fileURLToPath(new URL('../..', import.meta.url));

/** Starts a throwaway PostgreSQL with all migrations applied. */
export async function startDatabase() {
  const container = await new PostgreSqlContainer('postgres:17-alpine').start();
  const url = container.getConnectionUri();
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

  let stopped = false;

  return {
    prisma,
    url,
    async stop() {
      if (stopped) return;
      stopped = true;
      await prisma.$disconnect();
      await container.stop();
    },
  };
}
