import type { OrderDto, ProductDto, QuoteDto } from '@fena/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router';
import { vi } from 'vitest';
import { AppRoutes } from '@/App';

/** Stands in for the browser's back button, which a memory router does not have. */
function BrowserBack() {
  const navigate = useNavigate();
  return <button onClick={() => void navigate(-1)}>browser back</button>;
}

export function renderApp(path = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    user: userEvent.setup(),
    ...render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
          <BrowserBack />
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

export interface Call {
  body: unknown;
  headers: Record<string, string>;
}
type Handler = (call: Call) => [status: number, body: unknown] | Promise<never>;

/** Replaces `fetch`. Keys look like `POST /orders`; every request is recorded. */
export function fakeApi(routes: Record<string, Handler>) {
  const calls: (Call & { route: string })[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const route = `${init.method ?? 'GET'} ${url.replace('/api', '')}`;
    const call = {
      body: init.body ? JSON.parse(init.body as string) : undefined,
      headers: (init.headers ?? {}) as Record<string, string>,
    };
    calls.push({ route, ...call });
    const handler = routes[route];
    if (!handler) throw new Error(`Unexpected request: ${route}`);
    const [status, body] = await handler(call);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  });
  return { calls, of: (route: string) => calls.filter((call) => call.route === route) };
}

const product = (
  id: string,
  name: string,
  inStock: number,
  backorder: boolean,
  gbp: number | null,
  eur: number | null,
): ProductDto => ({
  id,
  name,
  shortDescription: `${name} description`,
  category: null,
  inStock,
  allowSellingWhenOutOfStock: backorder,
  priceGbpMinor: gbp,
  priceEurMinor: eur,
});

export const products = [
  product('chair', 'Office Chair', 30, false, 12999, 14999),
  product('sofa', 'Sofa', 0, true, 59900, 69900),
  product('headset', 'Headset', 0, false, 8999, 10499),
  product('lamp', 'Lamp', 5, false, 2999, null),
];

export const quote: QuoteDto = {
  currency: 'GBP',
  deliveryCountry: 'GB',
  couponCode: 'WELCOME10',
  vatRateBps: 2000,
  subtotalMinor: 25998,
  discountMinor: 2600,
  vatMinor: 4680,
  totalMinor: 28078,
  items: [
    {
      productId: 'chair',
      productName: 'Office Chair',
      unitPriceMinor: 12999,
      quantity: 2,
      discountMinor: 2600,
      vatMinor: 4680,
      totalMinor: 28078,
    },
  ],
};

export const order: OrderDto = {
  ...quote,
  id: 'order-1',
  orderStatus: 'awaiting_payment',
  paymentStatus: 'pending',
  createdAt: '2026-12-28T12:00:00.000Z',
  expiresAt: '2026-12-28T12:10:00.000Z',
  availableActions: ['pay'],
};
