import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, order, renderApp } from '../../test/app';

const route = 'GET /orders?email=alice%40example.com';

async function search(user: ReturnType<typeof renderApp>['user']) {
  await user.type(screen.getByLabelText('Email'), 'alice@example.com');
  await user.click(screen.getByRole('button', { name: 'Find orders' }));
}

describe('order list', () => {
  it('MNG-01: is reached from the header', async () => {
    fakeApi({ 'GET /products': () => [200, []] });
    const { user } = renderApp();

    await user.click(screen.getByRole('link', { name: 'My orders' }));

    expect(screen.getByRole('heading', { name: 'My orders' })).toBeInTheDocument();
  });

  it('MNG-01: lists the orders of an email as links to their details', async () => {
    fakeApi({
      [route]: () => [
        200,
        [order, { ...order, id: 'order-0', orderStatus: 'refunded', paymentStatus: 'refunded' }],
      ],
    });
    const { user } = renderApp('/orders');

    await search(user);

    const [first, second] = await screen.findAllByRole('listitem');
    expect(within(first!).getByRole('link')).toHaveAttribute('href', '/orders/order-1');
    expect(first).toHaveTextContent('£280.78');
    expect(first).toHaveTextContent('awaiting payment');
    expect(second).toHaveTextContent('refunded');
  });

  it('MNG-01: keeps the search when the customer comes back to it', async () => {
    fakeApi({ [route]: () => [200, [order]] });

    renderApp('/orders?email=alice%40example.com');

    expect(await screen.findByRole('listitem')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('alice@example.com');
  });

  it('MNG-01: says when there are no orders, or why the search failed', async () => {
    fakeApi({
      [route]: () => [200, []],
      'GET /orders?email=nobody%40example.com': () => [
        404,
        { code: 'CUSTOMER_NOT_FOUND', message: 'No customer with this email' },
      ],
    });
    const { user } = renderApp('/orders');

    await search(user);
    expect(await screen.findByText(/no orders yet/i)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'nobody@example.com');
    await user.click(screen.getByRole('button', { name: 'Find orders' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No customer with this email');
  });

  it('MNG-01: after going back, the field shows the email of the list', async () => {
    fakeApi({
      [route]: () => [200, [order]],
      'GET /orders?email=brian%40example.com': () => [200, []],
    });
    const { user } = renderApp('/orders');
    await search(user);
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'brian@example.com');
    await user.click(screen.getByRole('button', { name: 'Find orders' }));
    await screen.findByText(/no orders yet/i);

    await user.click(screen.getByRole('button', { name: 'browser back' }));

    expect(await screen.findByRole('listitem')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('alice@example.com');
  });
});
