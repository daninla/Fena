import type { OrderDto } from '@fena/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getOrders } from '@/api/client';
import { StatusBadges } from '@/components/StatusBadges';
import { Button, ErrorMessage } from '@/components/ui';
import { formatMoney } from '@/lib/money';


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
    <div className="mx-auto max-w-2xl">
      <h1 className="title">My orders</h1>
      {/* The key refills the field when the address changes, for example on "back". */}
      <SearchForm key={searched} initialEmail={searched} onSearch={search} />
      {orders.isFetching && <p>Loading orders…</p>}
      {orders.isError && <ErrorMessage error={orders.error} />}
      {orders.data?.length === 0 && <p>No orders yet.</p>}
      <ul className="flex flex-col gap-3">
        {orders.data?.map((order) => (
          <OrderRow key={order.id} order={order} />
        ))}
      </ul>
    </div>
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
    <form onSubmit={submit} className="card my-4 flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="field flex-1">
        Email
        <input
          type="email"
          required
          className="input"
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
    <li className="card">
      <div className="flex items-baseline justify-between gap-3">
        <Link to={`/orders/${order.id}`} className="font-semibold text-indigo-600 hover:underline">
          Order {order.id.slice(0, 8)}
        </Link>
        <span className="font-bold tabular-nums">
          {formatMoney(order.totalMinor, order.currency)}
        </span>
      </div>
      <p className="text-sm text-slate-500">
        {new Date(order.createdAt).toLocaleString('en-GB')}
      </p>
      <StatusBadges order={order} />
    </li>
  );
}
