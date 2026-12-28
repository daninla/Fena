import { Logger } from '@nestjs/common';
import { Mailer, type Email } from '../application/ports/mailer.js';

/** Stands in for a mail provider: writes to the log, and fails when told to. */
export class FakeMailer extends Mailer {
  private readonly logger = new Logger(FakeMailer.name);

  constructor(
    private readonly failureRate: number,
    private readonly random: () => number = Math.random,
  ) {
    super();
  }

  async send({ to, subject, text }: Email): Promise<void> {
    if (this.random() < this.failureRate) {
      throw new Error('Simulated mail failure');
    }
    this.logger.log(`Email to ${to}: ${subject}\n${text}`);
  }
}
