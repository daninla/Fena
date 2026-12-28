import type { Prisma } from '../../../../shared/infrastructure/prisma/generated/client.js';
import type { EmailNotificationRepository } from '../../application/ports/email-notification-repository.js';

const type = 'order_confirmation';

export class PrismaEmailNotificationRepository implements EmailNotificationRepository {
  constructor(private readonly db: Prisma.TransactionClient) {}

  async isSent(orderId: string) {
    const row = await this.db.emailNotification.findUnique({
      where: { orderId_type: { orderId, type } },
    });
    return row?.status === 'sent';
  }

  async recordAttempt(orderId: string, result: 'sent' | 'failed') {
    await this.db.emailNotification.upsert({
      where: { orderId_type: { orderId, type } },
      // A failed attempt stays `pending`: a retry may still deliver it.
      create: { orderId, type, status: result === 'sent' ? 'sent' : 'pending', attempts: 1 },
      // A failure never overwrites `sent`, or a duplicate would be sent once more.
      update: {
        attempts: { increment: 1 },
        ...(result === 'sent' && { status: 'sent' }),
      },
    });
  }

  async markFailed(orderId: string) {
    await this.db.emailNotification.updateMany({
      where: { orderId, type, status: 'pending' },
      data: { status: 'failed' },
    });
  }
}
