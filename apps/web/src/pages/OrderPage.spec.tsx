import type { OrderDto } from '@fena/contracts';
import { act, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakeApi, order, renderApp } from '../../test/app';

const paid: OrderDto = {
  ...order,
  orderStatus: 'confirmed',
  paymentStatus: 'paid',
  availableActions: ['refund'],
};
const refunded: OrderDto = {
  ...order,
  orderStatus: 'refunded',
  paymentStatus: 'refunded',
  availableActions: [],
};
const expired: OrderDto = {
  ...order,
  orderStatus: 'cancelled',
  paymentStatus: 'expired',
  availableActions: [],
};

const show = () => renderApp('/orders/order-1');
const button = (name: string) => screen.queryByRole('button', { name });
const pay = 'Simulate successful payment';
const fail = 'Simulate failed payment';
const loaded = () => screen.findByRole('heading', { name: 'Order order-1' });

/** The server is the only source of the order; each call returns the latest one. */
function server(initial: OrderDto, routes: Parameters<typeof fakeApi>[0] = {}) {
  let current = initial;
  const api = fakeApi({ 'GET /orders/order-1': () => [200, current], ...routes });
  return { api, change: (next: OrderDto) => (current = next) };
}

describe('order details', () => {
  it('MNG-02: shows products, quantities, discount, VAT, total and both statuses', async () => {
    server(order);

    show();
    await loaded();

    const line = screen.getByRole('row', { name: /Office Chair/ });
    expect(line).toHaveTextContent('2');
    expect(line).toHaveTextContent('£129.99');
    expect(line).toHaveTextContent('£26.00');
    expect(line).toHaveTextContent('£46.80');
    expect(line).toHaveTextContent('£280.78');
    expect(screen.getByText(/Order: awaiting payment/)).toBeInTheDocument();
    expect(screen.getByText(/Payment: pending/)).toBeInTheDocument();
  });

  it.each([
    ['unpaid', order, [pay, fail]],
    ['paid', paid, ['Request refund']],
    ['refunded', refunded, []],
    ['expired', expired, []],
  ])('MNG-03: an %s order offers only what is allowed', async (_name, state, offered) => {
    server(state);

    show();
    await loaded();

    for (const name of [pay, fail, 'Request refund']) {
      expect(button(name) !== null).toBe(offered.includes(name));
    }
  });
});

describe('payment and refund', () => {
  it('PAY-01: a successful payment confirms the order', async () => {
    const { api } = server(order, { 'POST /orders/order-1/payments': () => [200, paid] });
    const { user } = show();
    await loaded();

    await user.click(screen.getByRole('button', { name: pay }));

    expect(await screen.findByText(/Payment: paid/)).toBeInTheDocument();
    expect(api.of('POST /orders/order-1/payments')[0]!.body).toEqual({ outcome: 'succeeded' });
    expect(button(pay)).not.toBeInTheDocument();
  });

  it('PAY-02: after a failed payment the customer can try again', async () => {
    const { api } = server(order, { 'POST /orders/order-1/payments': () => [200, order] });
    const { user } = show();
    await loaded();

    await user.click(screen.getByRole('button', { name: fail }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/payment failed.*try again/i);
    expect(api.of('POST /orders/order-1/payments')[0]!.body).toEqual({ outcome: 'failed' });
    expect(screen.getByRole('button', { name: pay })).toBeEnabled();
  });

  it('PAY-04: shows a refused payment and reloads the order', async () => {
    const orders = server(order, {
      'POST /orders/order-1/payments': () => {
        orders.change(expired);
        return [409, { code: 'ORDER_NOT_PAYABLE', message: 'This order cannot be paid' }];
      },
    });
    const { user } = show();
    await loaded();

    await user.click(screen.getByRole('button', { name: pay }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This order cannot be paid');
    expect(await screen.findByText(/Payment: expired/)).toBeInTheDocument();
  });

  it.each([
    ['no answer', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a gateway error', () => [504, '<html>Timeout</html>'] as [number, string]],
  ])('PAY-01: does not report a failure after %s if the payment went through', async (_n, lost) => {
    const orders = server(order, {
      'POST /orders/order-1/payments': () => {
        orders.change(paid);
        return lost();
      },
    });
    const { user } = show();
    await loaded();

    await user.click(screen.getByRole('button', { name: pay }));

    expect(await screen.findByText(/Payment: paid/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('PAY-01: reports a lost answer when nothing changed', async () => {
    server(order, {
      'POST /orders/order-1/payments': () => Promise.reject(new TypeError('Failed to fetch')),
    });
    const { user } = show();
    await loaded();

    await user.click(screen.getByRole('button', { name: pay }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach the server/i);
  });

  it('PAY-05, RFD-02: actions are locked while one is in progress', async () => {
    server(order, { 'POST /orders/order-1/payments': () => new Promise<never>(() => {}) });
    const { user } = show();
    await loaded();

    await user.click(screen.getByRole('button', { name: pay }));

    expect(screen.getByRole('button', { name: pay })).toBeDisabled();
    expect(screen.getByRole('button', { name: fail })).toBeDisabled();
  });

  it('RFD-01: refunds a paid order', async () => {
    server(paid, { 'POST /orders/order-1/refund': () => [200, refunded] });
    const { user } = show();
    await loaded();

    await user.click(screen.getByRole('button', { name: 'Request refund' }));

    expect(await screen.findByText(/Payment: refunded/)).toBeInTheDocument();
    expect(button('Request refund')).not.toBeInTheDocument();
  });
});

describe('payment deadline', () => {
  const at = (time: string) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(time));
  };
  const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  it('PAY-03: counts down to the deadline', async () => {
    at('2026-12-28T12:08:30.000Z');
    server(order);
    show();
    await loaded();

    expect(screen.getByText(/1:30 left to pay/)).toBeInTheDocument();
    await advance(5_000);
    expect(screen.getByText(/1:2[45] left to pay/)).toBeInTheDocument();
  });

  it('PAY-03: shows the expiry without the customer doing anything', async () => {
    at('2026-12-28T12:09:58.000Z');
    const orders = server(order);
    show();
    await loaded();

    await advance(3_000);
    expect(screen.getByText(/time to pay is over/i)).toBeInTheDocument();
    orders.change(expired);
    await advance(4_000);

    expect(screen.getByText(/Payment: expired/)).toBeInTheDocument();
    expect(button(pay)).not.toBeInTheDocument();
    const requests = orders.api.calls.length;
    await advance(10_000);
    expect(orders.api.calls).toHaveLength(requests);
  });
});
