import { expect, type Page } from '@playwright/test';

/** What a customer does, in the words of the interface. */
export async function addToCart(page: Page, product: string) {
  await page.getByRole('button', { name: `Add ${product} to cart` }).click();
}

export async function reviewOrder(page: Page, email: string, coupon = '') {
  await page.getByRole('link', { name: /^Cart/ }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(/Coupon/).fill(coupon);
  await page.getByRole('button', { name: 'Review order' }).click();
}

export async function placeOrder(page: Page) {
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('heading', { name: /^Order / })).toBeVisible();
}

export const pay = (page: Page) =>
  page.getByRole('button', { name: 'Simulate successful payment' }).click();

export const total = (page: Page) => page.locator('dt:text-is("Total") + dd');

export async function stockOf(page: Page, product: string): Promise<number> {
  await page.goto('/');
  const card = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: product }),
  });
  const text = await card.getByText(/In stock: \d+/).innerText();
  return Number(/In stock: (\d+)/.exec(text)![1]);
}
