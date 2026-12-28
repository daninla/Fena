import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeApi, order, products, quote, renderApp } from '../../test/app';

const fillCart = (items: { productId: string; quantity: number }[]) =>
  localStorage.setItem('cart', JSON.stringify(items));

const routes = (overrides: Parameters<typeof fakeApi>[0] = {}) =>
  fakeApi({
    'GET /products': () => [200, products],
    'POST /orders/quote': () => [200, quote],
    'POST /orders': () => [201, order],
    'GET /orders/order-1': () => [200, order],
    ...overrides,
  });

async function review(user: ReturnType<typeof renderApp>['user'], coupon = '') {
  await user.type(await screen.findByLabelText('Email'), 'alice@example.com');
  if (coupon) await user.type(screen.getByLabelText(/coupon/i), coupon);
  await user.click(screen.getByRole('button', { name: 'Review order' }));
}

const placeButton = () => screen.queryByRole('button', { name: 'Place order' });
const quantity = () => screen.findByLabelText('Quantity of Office Chair');

beforeEach(() => fillCart([{ productId: 'chair', quantity: 2 }]));

describe('cart', () => {
  it('ORD-01: says when it is empty', async () => {
    fillCart([]);
    routes();

    renderApp('/checkout');

    expect(await screen.findByText(/cart is empty/i)).toBeInTheDocument();
  });

  it('survives damaged saved data', async () => {
    localStorage.setItem('cart', '{not json');
    routes();

    renderApp('/checkout');

    expect(await screen.findByText(/cart is empty/i)).toBeInTheDocument();
  });

  it('ORD-07: changes and removes lines', async () => {
    const api = routes();
    const { user } = renderApp('/checkout');

    await user.clear(await quantity());
    await user.type(await quantity(), '3');
    await review(user);

    expect(api.of('POST /orders/quote')[0]!.body).toMatchObject({
      items: [{ productId: 'chair', quantity: 3 }],
    });
    await user.click(screen.getByRole('button', { name: 'Remove Office Chair' }));
    expect(screen.getByText(/cart is empty/i)).toBeInTheDocument();
  });

  it.each(['', '0', '1.5', '5000'])(
    'ORD-07, ORD-10: explains a quantity "%s" instead of ordering something else',
    async (text) => {
      const api = routes();
      const { user } = renderApp('/checkout');
      await review(user);
      expect(await screen.findByText('£280.78')).toBeInTheDocument();

      await user.clear(await quantity());
      if (text) await user.type(await quantity(), text);
      await user.tab();

      expect(await quantity()).toHaveValue(text);
      expect(screen.getByText(/whole number from 1 to 1,000/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Review order' })).toBeDisabled();
      expect(placeButton()).not.toBeInTheDocument();
      // Nothing typed on the way (such as 500 out of 5000) stays in the cart.
      expect(screen.getByRole('link', { name: 'Cart (2)' })).toBeInTheDocument();
      expect(api.of('POST /orders/quote')).toHaveLength(1);

      await user.clear(await quantity());
      await user.type(await quantity(), '3');

      expect(screen.getByRole('button', { name: 'Review order' })).toBeEnabled();
    },
  );
});

describe('checkout', () => {
  it('PRC-05: shows the amounts calculated by the server', async () => {
    const api = routes();
    const { user } = renderApp('/checkout');

    await review(user, 'WELCOME10');

    expect(await screen.findByText('£280.78')).toBeInTheDocument();
    expect(screen.getByText('£259.98')).toBeInTheDocument();
    expect(screen.getByText('-£26.00')).toBeInTheDocument();
    expect(screen.getByText('VAT 20%')).toBeInTheDocument();
    expect(screen.getByText('£46.80')).toBeInTheDocument();
    expect(api.of('POST /orders/quote')[0]!.body).toMatchObject({ couponCode: 'WELCOME10' });
  });

  it('CPN-02: leaves out a blank coupon', async () => {
    const api = routes();
    const { user } = renderApp('/checkout');

    await review(user);

    expect(api.of('POST /orders/quote')[0]!.body).not.toHaveProperty('couponCode');
  });

  it('CPN-01: shows why the server refused', async () => {
    routes({
      'POST /orders/quote': () => [422, { code: 'COUPON_EXPIRED', message: 'Coupon has expired' }],
    });
    const { user } = renderApp('/checkout');

    await review(user, 'OLD50');

    expect(await screen.findByRole('alert')).toHaveTextContent('Coupon has expired');
    expect(placeButton()).not.toBeInTheDocument();
  });

  it('PRC-05: hides the amounts as soon as the order changes', async () => {
    routes();
    const { user } = renderApp('/checkout');
    await review(user);
    expect(await screen.findByText('£280.78')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/coupon/i), 'X');

    expect(screen.queryByText('£280.78')).not.toBeInTheDocument();
    expect(placeButton()).not.toBeInTheDocument();
  });

  it('ORD-08: a retry sends the same key, a changed order a new one', async () => {
    let attempts = 0;
    const api = routes({
      'POST /orders': () =>
        ++attempts < 3 ? Promise.reject(new TypeError('Failed to fetch')) : [201, order],
    });
    const { user } = renderApp('/checkout');
    await review(user);

    await user.click(await screen.findByRole('button', { name: 'Place order' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/server/i);
    await user.click(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(api.of('POST /orders')).toHaveLength(2));
    await user.type(await quantity(), '0');
    await user.click(screen.getByRole('button', { name: 'Review order' }));
    await user.click(await screen.findByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(api.of('POST /orders')).toHaveLength(3));

    const [first, second, third] = api.of('POST /orders').map((c) => c.headers['idempotency-key']);
    expect(first).toMatch(/.{8,}/);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it('ORD-08: keeps the key when the page is reloaded after a lost answer', async () => {
    const api = routes({ 'POST /orders': () => Promise.reject(new TypeError('Failed to fetch')) });
    const first = renderApp('/checkout');
    await review(first.user);
    await first.user.click(await screen.findByRole('button', { name: 'Place order' }));
    await screen.findByRole('alert');
    first.unmount();

    const second = renderApp('/checkout');
    await review(second.user);
    await second.user.click(await screen.findByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(api.of('POST /orders')).toHaveLength(2));

    const [before, after] = api.of('POST /orders').map((c) => c.headers['idempotency-key']);
    expect(after).toBe(before);
  });

  it('ORD-08: cannot be submitted twice while waiting', async () => {
    routes({ 'POST /orders': () => new Promise<never>(() => {}) });
    const { user } = renderApp('/checkout');
    await review(user);

    await user.click(await screen.findByRole('button', { name: 'Place order' }));

    expect(screen.getByRole('button', { name: /placing/i })).toBeDisabled();
  });

  it('ORD-01: placing the order empties the cart and opens it', async () => {
    routes();
    const { user } = renderApp('/checkout');
    await review(user);

    await user.click(await screen.findByRole('button', { name: 'Place order' }));

    expect(await screen.findByRole('heading', { name: 'Order order-1' })).toBeInTheDocument();
    expect(screen.getByText('Total', { selector: 'dt' }).nextSibling).toHaveTextContent('£280.78');
    expect(screen.getByRole('link', { name: 'Cart (0)' })).toBeInTheDocument();
  });
});
