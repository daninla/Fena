import type { OrderRepository } from '../../application/ports/order-repository.js';
import { Order, type PaymentStatus } from '../../domain/order.js';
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

  async findById(id: string, { lock }: { lock: boolean }) {
    if (lock) {
      await this.db.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const row = await this.db.order.findUnique({ where: { id }, include: withItems });
    return row && toOrder(row);
  }

  async findByCustomer(customerId: string) {
    const rows = await this.db.order.findMany({
      where: { customerId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: withItems,
    });
    return rows.map(toOrder);
  }

  async updateStatus({ state }: Order, expected: PaymentStatus) {
    const { count } = await this.db.order.updateMany({
      where: { id: state.id, paymentStatus: expected },
      data: { orderStatus: state.orderStatus, paymentStatus: state.paymentStatus },
    });
    return count === 1;
  }

  async addPaymentAttempt(orderId: string, outcome: 'succeeded' | 'failed') {
    await this.db.paymentAttempt.create({ data: { orderId, outcome } });
  }

  async addRefund(orderId: string, amountMinor: number) {
    await this.db.refund.create({ data: { orderId, amountMinor } });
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
