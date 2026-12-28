import { z } from 'zod';

export const currencySchema = z.enum(['GBP', 'EUR']);
export type Currency = z.infer<typeof currencySchema>;

export const countrySchema = z.enum(['GB', 'IE']);
export type Country = z.infer<typeof countrySchema>;
