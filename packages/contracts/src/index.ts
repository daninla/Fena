import { z } from 'zod';

export const currencySchema = z.enum(['GBP', 'EUR']);
export type Currency = z.infer<typeof currencySchema>;

export const countrySchema = z.enum(['GB', 'IE']);
export type Country = z.infer<typeof countrySchema>;

export const categorySchema = z.enum(['furniture', 'electronics']);

export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  shortDescription: z.string(),
  category: categorySchema.nullable(),
  inStock: z.number().int(),
  allowSellingWhenOutOfStock: z.boolean(),
  priceGbpMinor: z.number().int().nullable(),
  priceEurMinor: z.number().int().nullable(),
});
export type ProductDto = z.infer<typeof productSchema>;

// Requests. Business limits live in the domain; these only reject malformed input.
export const orderRequestSchema = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(100),
        quantity: z.number().int().positive().max(1_000_000),
      }),
    )
    .min(1)
    .max(100),
  couponCode: z.string().trim().min(1).max(64).optional(),
});
export type OrderRequestDto = z.infer<typeof orderRequestSchema>;

export const idempotencyKeySchema = z.string().min(8).max(100);

export const ordersQuerySchema = z.object({ email: orderRequestSchema.shape.email });

/** The payment is simulated, so the caller says how it ends. */
export const paymentRequestSchema = z.object({ outcome: z.enum(['succeeded', 'failed']) });
export type PaymentRequestDto = z.infer<typeof paymentRequestSchema>;

const amounts = {
  subtotalMinor: z.number().int(),
  discountMinor: z.number().int(),
  vatMinor: z.number().int(),
  totalMinor: z.number().int(),
};

export const orderItemSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  unitPriceMinor: z.number().int(),
  quantity: z.number().int(),
  discountMinor: z.number().int(),
  vatMinor: z.number().int(),
  totalMinor: z.number().int(),
});
export type OrderItemDto = z.infer<typeof orderItemSchema>;

export const quoteSchema = z.object({
  currency: currencySchema,
  deliveryCountry: countrySchema,
  couponCode: z.string().nullable(),
  vatRateBps: z.number().int(),
  ...amounts,
  items: z.array(orderItemSchema),
});
export type QuoteDto = z.infer<typeof quoteSchema>;

export const orderSchema = quoteSchema.extend({
  id: z.string(),
  orderStatus: z.enum(['awaiting_payment', 'confirmed', 'cancelled', 'refunded']),
  paymentStatus: z.enum(['pending', 'paid', 'expired', 'refunded']),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  availableActions: z.array(z.enum(['pay', 'refund'])),
});
export type OrderDto = z.infer<typeof orderSchema>;

export const errorSchema = z.object({ code: z.string(), message: z.string() });
export type ErrorDto = z.infer<typeof errorSchema>;
