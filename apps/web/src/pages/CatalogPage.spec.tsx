import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fakeApi, products, renderApp } from '../../test/app';

const card = async (name: string) =>
  within((await screen.findByRole('heading', { name })).closest('li')!);
const withProducts = () => fakeApi({ 'GET /products': () => [200, products] });

describe('catalogue', () => {
  it('ORD-01, PRC-06: lists products with both prices, excluding VAT', async () => {
    withProducts();

    renderApp();

    const chair = await card('Office Chair');
    expect(chair.getByText(/£129\.99/)).toBeInTheDocument();
    expect(chair.getByText(/€149\.99/)).toBeInTheDocument();
    expect(screen.getByText(/prices exclude VAT/i)).toBeInTheDocument();
  });

  it('ORD-03: says when a product is not sold in a currency', async () => {
    withProducts();

    renderApp();

    expect((await card('Lamp')).getByText(/not sold in EUR/i)).toBeInTheDocument();
  });

  it('ORD-05, ORD-06: disables a sold out product unless it can be backordered', async () => {
    withProducts();

    renderApp();

    expect((await card('Headset')).getByRole('button', { name: /add/i })).toBeDisabled();
    const sofa = await card('Sofa');
    expect(sofa.getByRole('button', { name: /add/i })).toBeEnabled();
    expect(sofa.getByText(/backorder/i)).toBeInTheDocument();
  });

  it('ORD-01: adds to the cart and shows the count in the header', async () => {
    withProducts();
    const { user } = renderApp();
    const chair = await card('Office Chair');

    await user.click(chair.getByRole('button', { name: /add/i }));
    await user.click(chair.getByRole('button', { name: /add/i }));

    expect(screen.getByRole('link', { name: 'Cart (2)' })).toBeInTheDocument();
  });

  it('shows loading, then an error that can be retried', async () => {
    let failing = true;
    fakeApi({
      'GET /products': () =>
        failing ? [502, '<html>Bad gateway</html>'] : [200, products],
    });
    const { user } = renderApp();
    expect(screen.getByText(/loading/i)).toBeInTheDocument();

    expect(await screen.findByRole('alert')).toHaveTextContent(/server/i);
    failing = false;
    await user.click(screen.getByRole('button', { name: /try again/i }));

    expect(await screen.findByRole('heading', { name: 'Office Chair' })).toBeInTheDocument();
  });
});
