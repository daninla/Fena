-- Invariants that the Prisma schema cannot express.

ALTER TABLE "customers"
  ADD CONSTRAINT "customers_email_check" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "customers_counts_check" CHECK ("completed_orders_count" >= 0 AND "abandoned_orders_count" >= 0);

ALTER TABLE "discount_coupons"
  ADD CONSTRAINT "discount_coupons_percentage_check" CHECK ("discount_percentage" BETWEEN 1 AND 100);

ALTER TABLE "products"
  ADD CONSTRAINT "products_in_stock_check" CHECK ("in_stock" >= 0),
  ADD CONSTRAINT "products_price_check" CHECK ("price_gbp_minor" >= 0 AND "price_eur_minor" >= 0);

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_amounts_check" CHECK ("subtotal_minor" >= 0 AND "discount_minor" >= 0 AND "vat_minor" >= 0 AND "total_minor" >= 0);

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_quantity_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "order_items_reserved_check" CHECK ("reserved_quantity" BETWEEN 0 AND "quantity");

-- A coupon is single-use. An expired order releases it.
CREATE UNIQUE INDEX "orders_coupon_in_use_key" ON "orders" ("coupon_id") WHERE "payment_status" <> 'expired';
