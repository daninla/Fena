import type { OrderRepository } from '../../application/ports/order-repository.js';
import { Order } from '../../domain/order.js';
import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';

const withItems = { items: true } satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof withItems }>;

export class PrismaOrderRepository implements OrderRepository {
  constructor(private readonly db: Prisma.TransactionClient) {}

  async lockIdempotencyKey(key: string) {
    await this.db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
  }

  async findByIdempotencyKey(idempotencyKey: string) {
    const row = await this.db.order.findUnique({
      where: { idempotencyKey },
      include: withItems,
    });
    return row && toOrder(row);
  }

  async create(order: Order, idempotencyKey: string) {
    const { lines, ...data } = order.state;
    const row = await this.db.order.create({
      data: { ...data, idempotencyKey, items: { create: lines } },
      include: withItems,
    });
    return toOrder(row);
  }
}

function toOrder({ items, idempotencyKey: _key, ...order }: OrderRow): Order {
  return Order.restore({
    ...order,
    lines: items
      .map(({ id: _id, orderId: _orderId, ...line }) => line)
      .sort((a, b) => (a.productId < b.productId ? -1 : 1)),
  });
}
