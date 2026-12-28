import { Money } from '../money.js';
import type { Category } from '../types.js';

export interface DiscountableLine {
  category: Category | null;
  amount: Money;
}

export interface DiscountStrategy {
  discountFor(line: DiscountableLine): Money;
}

class NoDiscount implements DiscountStrategy {
  discountFor({ amount }: DiscountableLine): Money {
    return Money.zero(amount.currency);
  }
}

class WholeOrderDiscount implements DiscountStrategy {
  constructor(private readonly percentage: number) {}

  discountFor({ amount }: DiscountableLine): Money {
    return amount.percentage(this.percentage * 100);
  }
}

class CategoryDiscount implements DiscountStrategy {
  private readonly discount: WholeOrderDiscount;

  constructor(
    percentage: number,
    private readonly category: Category,
  ) {
    this.discount = new WholeOrderDiscount(percentage);
  }

  discountFor(line: DiscountableLine): Money {
    return line.category === this.category
      ? this.discount.discountFor(line)
      : Money.zero(line.amount.currency);
  }
}

export function discountStrategyFor(
  coupon: { discountPercentage: number; category: Category | null } | null,
): DiscountStrategy {
  if (!coupon) return new NoDiscount();
  return coupon.category
    ? new CategoryDiscount(coupon.discountPercentage, coupon.category)
    : new WholeOrderDiscount(coupon.discountPercentage);
}
