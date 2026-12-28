import type { Prisma } from '../src/shared/infrastructure/prisma/generated/client.js';

/** Generated data: the brief defines only the structures. Emails are lower case. */
export const customers: Prisma.CustomerCreateManyInput[] = [
  customer('cus-alice', 'Alice Turner', 'alice@example.com', 'GB', 'GBP', 3, 0),
  customer('cus-brian', 'Brian Walsh', 'brian@example.com', 'IE', 'EUR', 1, 2),
  // Delivery country and currency are independent of each other.
  customer('cus-chloe', 'Chloe Martin', 'chloe@example.com', 'GB', 'EUR', 0, 0),
  customer('cus-declan', 'Declan Byrne', 'declan@example.com', 'IE', 'GBP', 5, 1),
];

export const coupons: Prisma.DiscountCouponCreateManyInput[] = [
  coupon('cus-alice', 'WELCOME10', 10, null),
  coupon('cus-alice', 'SOFA20', 20, 'furniture'),
  coupon('cus-alice', 'OLD50', 50, null, true),
  coupon('cus-brian', 'TECH15', 15, 'electronics'),
  coupon('cus-brian', 'THANKYOU5', 5, null),
  coupon('cus-chloe', 'WELCOME10', 10, null),
  coupon('cus-declan', 'HOME25', 25, 'furniture'),
];

export const products: Prisma.ProductCreateManyInput[] = [
  product('prd-desk', 'Oak Desk', 'Solid oak writing desk', 'furniture', 12, false, 24900, 28900),
  product('prd-chair', 'Office Chair', 'Ergonomic mesh chair', 'furniture', 30, false, 12999, 14999),
  product('prd-sofa', 'Two-Seat Sofa', 'Made to order when sold out', 'furniture', 0, true, 59900, 69900),
  product('prd-monitor', '27" Monitor', 'QHD IPS display', 'electronics', 8, false, 21999, 25499),
  product('prd-headset', 'Wireless Headset', 'Noise cancelling', 'electronics', 0, false, 8999, 10499),
  product('prd-lamp', 'Desk Lamp', 'LED lamp, sold in the UK only', null, 25, false, 2999, null),
  product('prd-kettle', 'Kettle', 'Steel kettle, sold in euro only', null, 15, false, null, 3999),
  product('prd-cable', 'USB-C Cable', 'Braided, 2 m', 'electronics', 2, true, 999, 1199),
];

function customer(
  id: string,
  name: string,
  email: string,
  deliveryCountry: 'GB' | 'IE',
  orderCurrency: 'GBP' | 'EUR',
  completedOrdersCount: number,
  abandonedOrdersCount: number,
) {
  return {
    id,
    name,
    email,
    deliveryCountry,
    orderCurrency,
    completedOrdersCount,
    abandonedOrdersCount,
  };
}

function coupon(
  customerId: string,
  code: string,
  discountPercentage: number,
  category: 'furniture' | 'electronics' | null,
  expired = false,
) {
  return { customerId, code, discountPercentage, category, expired };
}

function product(
  id: string,
  name: string,
  shortDescription: string,
  category: 'furniture' | 'electronics' | null,
  inStock: number,
  allowSellingWhenOutOfStock: boolean,
  priceGbpMinor: number | null,
  priceEurMinor: number | null,
) {
  return {
    id,
    name,
    shortDescription,
    category,
    inStock,
    allowSellingWhenOutOfStock,
    priceGbpMinor,
    priceEurMinor,
  };
}
