import type { OrderDto } from '@fena/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getOrders } from '@/api/client';
import { Button, ErrorMessage } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { statusLabel } from '@/lib/status';

export function OrdersPage() {
  // The searched email lives in the address, so "back" returns to the list.
  const [params, setParams] = useSearchParams();
  const searched = params.get('email') ?? '';
  const orders = useQuery({
    queryKey: ['orders', searched],
    queryFn: () => getOrders(searched),
    enabled: searched !== '',
  });

  function search(email: string) {
    if (email === searched) void orders.refetch();
    else setParams({ email });
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">My orders</h1>
      {/* The key refills the field when the address changes, for example on "back". */}
      <SearchForm key={searched} initialEmail={searched} onSearch={search} />
      {orders.isFetching && <p>Loading orders…</p>}
      {orders.isError && <ErrorMessage error={orders.error} />}
      {orders.data?.length === 0 && <p>No orders yet.</p>}
      <ul>
        {orders.data?.map((order) => (
          <OrderRow key={order.id} order={order} />
        ))}
      </ul>
    </>
  );
}

function SearchForm({
  initialEmail,
  onSearch,
}: {
  initialEmail: string;
  onSearch: (email: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSearch(email.trim());
  }

  return (
    <form onSubmit={submit} className="my-3 flex flex-col gap-3">
      <label className="flex flex-col">
        Email
        <input
          type="email"
          required
          className="rounded border p-2"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <Button type="submit">Find orders</Button>
    </form>
  );
}

function OrderRow({ order }: { order: OrderDto }) {
  return (
    <li className="border-b py-2">
      <Link to={`/orders/${order.id}`} className="underline">
        Order {order.id.slice(0, 8)}
      </Link>
      <p className="flex justify-between">
        <span>{new Date(order.createdAt).toLocaleString('en-GB')}</span>
        <span>{formatMoney(order.totalMinor, order.currency)}</span>
      </p>
      <p className="text-sm">
        {statusLabel(order.orderStatus)} · {order.paymentStatus}
      </p>
    </li>
  );
}
