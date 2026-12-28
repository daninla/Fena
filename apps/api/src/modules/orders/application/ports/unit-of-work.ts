import type { CouponRepository } from './coupon-repository.js';
import type { CustomerRepository } from './customer-repository.js';
import type { OrderRepository } from './order-repository.js';
import type { Outbox } from './outbox.js';
import type { ProductRepository } from './product-repository.js';

/** Repositories bound to one transaction. */
export interface Repositories {
  /** The database clock: the single source of time for deadlines. */
  now(): Promise<Date>;
  customers: CustomerRepository;
  coupons: CouponRepository;
  products: ProductRepository;
  orders: OrderRepository;
  outbox: Outbox;
}

/** Everything done by `work` is committed together or not at all. */
export abstract class UnitOfWork {
  abstract run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;
}
