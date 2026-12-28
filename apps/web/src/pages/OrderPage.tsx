import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { getOrder } from '@/api/client';
import { Amounts } from '@/components/Amounts';
import { OrderActions } from '@/components/OrderActions';
import { OrderLines } from '@/components/OrderLines';
import { PaymentDeadline } from '@/components/PaymentDeadline';
import { ErrorMessage } from '@/components/ui';
import { statusLabel } from '@/lib/status';

const POLL_MS = 3_000;

export function OrderPage() {
  const { id = '' } = useParams();
  const order = useQuery({
    queryKey: ['order', id],
    queryFn: () => getOrder(id),
    // Only an unpaid order changes by itself: the worker expires it.
    refetchInterval: (query) =>
      query.state.data?.paymentStatus === 'pending' ? POLL_MS : false,
  });

  if (order.isPending) return <p>Loading order…</p>;
  // A failed refresh keeps showing the last known order.
  if (!order.data) {
    return <ErrorMessage error={order.error} onRetry={() => void order.refetch()} />;
  }

  const { orderStatus, paymentStatus, expiresAt } = order.data;
  return (
    <>
      <h1 className="text-2xl font-semibold break-all">Order {order.data.id}</h1>
      <p>
        Order: {statusLabel(orderStatus)} · Payment: {paymentStatus}
      </p>
      {paymentStatus === 'pending' && <PaymentDeadline expiresAt={expiresAt} />}
      <OrderLines order={order.data} />
      <Amounts amounts={order.data} />
      <OrderActions order={order.data} />
    </>
  );
}
