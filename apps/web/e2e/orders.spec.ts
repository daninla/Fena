import { expect, test } from '@playwright/test';
import { addToCart, pay, placeOrder, reviewOrder, stockOf, total } from './shop';
import { PAYMENT_WINDOW_SECONDS } from './stack';

test('ORD-01, PAY-01, PAY-02: buys with a coupon after a failed payment', async ({ page }) => {
  await page.goto('/');
  await addToCart(page, 'Office Chair');
  await addToCart(page, 'Office Chair');
  await reviewOrder(page, 'alice@example.com', 'WELCOME10');
  await expect(total(page)).toHaveText('£280.78');
  await placeOrder(page);

  await page.getByRole('button', { name: 'Simulate failed payment' }).click();
  await expect(page.getByRole('alert')).toContainText('payment failed');
  await pay(page);
  await expect(page.getByText('Payment: paid')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Payment: paid')).toBeVisible();

  await page.getByRole('link', { name: 'My orders' }).click();
  await page.getByLabel('Email').fill('alice@example.com');
  await page.getByRole('button', { name: 'Find orders' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '£280.78' })).toContainText(
    'Payment: paid',
  );
});

test('RFD-01, RFD-03: refunds a paid order and returns the stock', async ({ page }) => {
  const before = await stockOf(page, 'Oak Desk');
  await addToCart(page, 'Oak Desk');
  await reviewOrder(page, 'declan@example.com');
  await placeOrder(page);
  await pay(page);

  await page.getByRole('button', { name: 'Request refund' }).click();

  await expect(page.getByText('Payment: refunded')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Request refund' })).toBeHidden();
  expect(await stockOf(page, 'Oak Desk')).toBe(before);
});

test('PAY-03: an unpaid order expires while the customer only watches', async ({ page }) => {
  test.setTimeout((PAYMENT_WINDOW_SECONDS + 60) * 1000);
  const before = await stockOf(page, '27" Monitor');
  await addToCart(page, '27" Monitor');
  await reviewOrder(page, 'chloe@example.com', 'WELCOME10');
  await placeOrder(page);
  await expect(page.getByText(/left to pay/)).toBeVisible();

  // No clicks and no reload from here on.
  await expect(page.getByText('Payment: expired')).toBeVisible({
    timeout: (PAYMENT_WINDOW_SECONDS + 20) * 1000,
  });
  await expect(page.getByRole('button', { name: /payment/ })).toHaveCount(0);

  expect(await stockOf(page, '27" Monitor')).toBe(before);
  // CPN-04: the coupon is free again.
  await addToCart(page, '27" Monitor');
  await reviewOrder(page, 'chloe@example.com', 'WELCOME10');
  await expect(total(page)).toBeVisible();
});

test('ORD-02, ORD-03: explains why an order cannot be made', async ({ page }) => {
  await page.goto('/');
  await addToCart(page, 'Kettle');
  await addToCart(page, 'Office Chair');

  await reviewOrder(page, 'nobody@example.com');
  await expect(page.getByRole('alert')).toContainText('No customer with this email');

  await reviewOrder(page, 'alice@example.com');
  await expect(page.getByRole('alert')).toContainText('Kettle is not sold in GBP');
  await page.getByRole('button', { name: 'Remove Kettle' }).click();
  await page.getByRole('button', { name: 'Review order' }).click();
  await expect(total(page)).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true });

  test('UI-01: buys without horizontal scrolling', async ({ page }) => {
    const fits = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

    await page.goto('/');
    await addToCart(page, 'Office Chair');
    await fits();
    await reviewOrder(page, 'brian@example.com');
    await expect(total(page)).toBeVisible();
    await fits();
    await placeOrder(page);
    await pay(page);
    await expect(page.getByText('Payment: paid')).toBeVisible();
    await fits();
  });
});
