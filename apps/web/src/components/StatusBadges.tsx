import type { OrderDto } from '@fena/contracts';
import { statusLabel } from '@/lib/status';

const colours: Record<OrderDto['paymentStatus'], string> = {
  pending: 'bg-amber-100 text-amber-800',
  paid: 'bg-green-100 text-green-800',
  expired: 'bg-slate-200 text-slate-700',
  refunded: 'bg-sky-100 text-sky-800',
};

/** Both statuses, coloured by what happened to the money. */
export function StatusBadges({ order }: { order: OrderDto }) {
  const colour = `badge ${colours[order.paymentStatus]}`;
  return (
    <p className="my-2 flex flex-wrap gap-2">
      <span className={colour}>Order: {statusLabel(order.orderStatus)}</span>
      <span className={colour}>Payment: {order.paymentStatus}</span>
    </p>
  );
}
