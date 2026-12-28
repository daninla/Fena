import { DomainError } from './domain-error.js';
import type { Currency } from './types.js';

/** A non-negative amount in minor units. Only integer arithmetic is used. */
export class Money {
  private constructor(
    readonly amountMinor: number,
    readonly currency: Currency,
  ) {}

  static of(amountMinor: number, currency: Currency): Money {
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) {
      throw new DomainError('INVALID_AMOUNT', `Invalid amount: ${amountMinor}`);
    }
    return new Money(amountMinor, currency);
  }

  static zero(currency: Currency): Money {
    return new Money(0, currency);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.amountMinor + other.amountMinor, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.amountMinor - other.amountMinor, this.currency);
  }

  multiply(quantity: number): Money {
    return Money.of(this.amountMinor * quantity, this.currency);
  }

  /** Share of the amount given in basis points (2000 = 20%), rounded half up. */
  percentage(basisPoints: number): Money {
    return Money.of(Math.floor((this.amountMinor * basisPoints + 5_000) / 10_000), this.currency);
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) {
      throw new DomainError('CURRENCY_MISMATCH', `Cannot mix ${this.currency} and ${other.currency}`);
    }
  }
}
