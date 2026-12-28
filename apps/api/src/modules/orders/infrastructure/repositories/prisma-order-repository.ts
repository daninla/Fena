import type { OrderRepository, StoredOrder } from '../../application/ports/order-repository.js';
import type { NewOrder } from '../../domain/place-order.js';
import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';
import type { DatabaseClient } from './database-client.js';

const withItems = { items: true } satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof withItems }>;

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly db: DatabaseClient) {}

  async lockIdempotencyKey(key: string) {
    await this.db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }

  async findByIdempotencyKey(idempotencyKey: string) {
    const row = await this.db.order.findUnique({
      where: { idempotencyKey },
      include: withItems,
    });
    return row && toStoredOrder(row);
  }

  async create({ lines, ...order }: NewOrder, idempotencyKey: string) {
    const row = await this.db.order.create({
      data: { ...order, idempotencyKey, items: { create: lines } },
      include: withItems,
    });
    return toStoredOrder(row);
  }
}

function toStoredOrder({ items, idempotencyKey: _key, ...order }: OrderRow): StoredOrder {
  return {
    ...order,
    lines: items
      .map(({ id: _id, orderId: _orderId, ...line }) => line)
      .sort((a, b) => (a.productId < b.productId ? -1 : 1)),
  };
}
