import type { RequestedLine } from '../domain/order-lines.js';

export interface OrderRequest {
  email: string;
  items: RequestedLine[];
  couponCode?: string;
}
