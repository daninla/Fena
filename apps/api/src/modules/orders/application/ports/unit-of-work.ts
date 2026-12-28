import type { CouponRepository } from './coupon-repository.js';
import type { CustomerRepository } from './customer-repository.js';
import type { EmailNotificationRepository } from './email-notification-repository.js';
import type { OrderRepository } from './order-repository.js';
import type { Outbox } from './outbox.js';
import type { ProductRepository } from './product-repository.js';

/** Repositories bound to one transaction. */
export interface Repositories {
  /** The current database time, not the start of the transaction. */
  now(): Promise<Date>;
  customers: CustomerRepository;
  coupons: CouponRepository;
  products: ProductRepository;
  orders: OrderRepository;
  outbox: Outbox;
  notifications: EmailNotificationRepository;
}

/** Everything done by `work` is committed together or not at all. */
export abstract class UnitOfWork {
  abstract run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;
}
