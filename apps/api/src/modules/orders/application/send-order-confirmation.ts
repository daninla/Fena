import { Injectable } from '@nestjs/common';
import { confirmationEmail } from './confirmation-email.js';
import { Mailer } from './ports/mailer.js';
import { UnitOfWork } from './ports/unit-of-work.js';

/** `skipped`: already sent, or there is no paid order to confirm. */
export type ConfirmationOutcome = 'sent' | 'skipped';

@Injectable()
export class SendOrderConfirmation {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly mailer: Mailer,
  ) {}

  async execute(orderId: string): Promise<ConfirmationOutcome> {
    const email = await this.unitOfWork.run(async (repositories) => {
      const order = await repositories.orders.findById(orderId, { lock: false });
      // A refunded order was paid too, so it is still confirmed.
      const paid = order && ['paid', 'refunded'].includes(order.state.paymentStatus);
      if (!paid || (await repositories.notifications.isSent(orderId))) return null;

      const customer = await repositories.customers.findContact(order.state.customerId);
      return customer && confirmationEmail(order, customer);
    });
    if (!email) return 'skipped';

    // Outside a transaction: a slow mail server must not hold database locks.
    try {
      await this.mailer.send(email);
    } catch (error) {
      await this.record(orderId, 'failed');
      throw error;
    }
    await this.record(orderId, 'sent');
    return 'sent';
  }

  /** Called when no retries are left. */
  async giveUp(orderId: string): Promise<void> {
    await this.unitOfWork.run((repositories) => repositories.notifications.markFailed(orderId));
  }

  private record(orderId: string, result: 'sent' | 'failed'): Promise<void> {
    return this.unitOfWork.run((repositories) =>
      repositories.notifications.recordAttempt(orderId, result),
    );
  }
}
