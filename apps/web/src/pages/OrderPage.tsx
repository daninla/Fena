import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { getOrder } from '@/api/client';
import { Amounts } from '@/components/Amounts';
import { ErrorMessage } from '@/components/ui';

/** Confirms what was ordered. Payment, refund and the countdown follow in 6b. */
export function OrderPage() {
  const { id = '' } = useParams();
  const order = useQuery({ queryKey: ['orders', id], queryFn: () => getOrder(id) });

  if (order.isPending) return <p>Loading order…</p>;
  if (order.isError) {
    return <ErrorMessage error={order.error} onRetry={() => void order.refetch()} />;
  }

  const { orderStatus, paymentStatus, expiresAt } = order.data;
  return (
    <>
      <h1 className="text-2xl font-semibold break-all">Order {order.data.id}</h1>
      <p>
        Order: {orderStatus.replace('_', ' ')} · Payment: {paymentStatus}
      </p>
      {paymentStatus === 'pending' && (
        <p>Please pay before {new Date(expiresAt).toLocaleTimeString()}.</p>
      )}
      <Amounts amounts={order.data} />
    </>
  );
}
