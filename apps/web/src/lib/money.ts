import type { Currency } from '@fena/contracts';

/** For display only: all calculations happen on the server, in minor units. */
export const formatMoney = (minor: number, currency: Currency) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(minor / 100);
