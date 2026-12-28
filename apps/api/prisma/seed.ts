import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/shared/infrastructure/prisma/generated/client.js';
import { seedDatabase } from './seed-database.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

try {
  await seedDatabase(prisma);
  console.log('Seed completed');
} finally {
  await prisma.$disconnect();
}
