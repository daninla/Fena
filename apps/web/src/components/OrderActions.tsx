import type { OrderDto } from '@fena/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, payOrder, refundOrder } from '@/api/client';
import { Button, ErrorMessage } from '@/components/ui';

type Action = 'succeeded' | 'failed' | 'refund';

/** Offers only what the server lists in `availableActions`. */
export function OrderActions({ order }: { order: OrderDto }) {
  const queryClient = useQueryClient();
  const orderKey = ['order', order.id];

  const acting = useMutation({
    mutationFn: (action: Action) =>
      action === 'refund' ? refundOrder(order.id) : payOrder(order.id, action),
    onSuccess: async (updated) => {
      // An answer to an older poll must not overwrite this newer one.
      await queryClient.cancelQueries({ queryKey: orderKey });
      queryClient.setQueryData(orderKey, updated);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    // Refused: what is on screen is out of date.
    onError: () => queryClient.invalidateQueries({ queryKey: orderKey }),
  });

  const can = (action: OrderDto['availableActions'][number]) =>
    order.availableActions.includes(action);
  const declined =
    acting.isSuccess && acting.variables === 'failed' && order.paymentStatus === 'pending';

  // Without a clear answer the action may still have happened. If the reloaded
  // order shows that it did, an error message would only mislead.
  const unclear =
    acting.error instanceof ApiError && (acting.error.status === 0 || acting.error.status >= 500);
  const statusBefore = acting.variables === 'refund' ? 'paid' : 'pending';
  const doneAnyway = unclear && order.paymentStatus !== statusBefore;

  return (
    <>
      {acting.isError && !doneAnyway && <ErrorMessage error={acting.error} />}
      {declined && <ErrorMessage error={new Error('The payment failed. You can try again.')} />}
      <div className="flex flex-wrap gap-3">
        {can('pay') && (
          <>
            <Button disabled={acting.isPending} onClick={() => acting.mutate('succeeded')}>
              Simulate successful payment
            </Button>
            <Button
              variant="secondary"
              disabled={acting.isPending}
              onClick={() => acting.mutate('failed')}
            >
              Simulate failed payment
            </Button>
          </>
        )}
        {can('refund') && (
          <Button
            variant="secondary"
            disabled={acting.isPending}
            onClick={() => acting.mutate('refund')}
          >
            Request refund
          </Button>
        )}
      </div>
    </>
  );
}
