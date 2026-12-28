import type { Money } from '../money.js';
import type { Country } from '../types.js';

/** How VAT is charged in a delivery country. */
export interface VatStrategy {
  /** Stored with the order, so later rate changes do not rewrite history. */
  readonly rateBps: number;
  vatFor(net: Money): Money;
}

class StandardRateVat implements VatStrategy {
  constructor(readonly rateBps: number) {}

  vatFor(net: Money): Money {
    return net.percentage(this.rateBps);
  }
}

// Sources and check date: docs/SPEC.md, PRC-02.
const strategies: Record<Country, VatStrategy> = {
  GB: new StandardRateVat(2000),
  IE: new StandardRateVat(2300),
};

export function vatStrategyFor(country: Country): VatStrategy {
  return strategies[country];
}
