import { expect, test } from '@playwright/test';
import { register } from './helpers';

test('public pages: landing, collection, details and tutorial', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'PIXEL PARTY' })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Games' }).click();
  await expect(page.getByRole('heading', { name: 'Game Collection' })).toBeVisible();
  for (const name of ['Color Clash', 'Fuse Frenzy', 'Mask & Bluff', 'Lucky Dig', 'Night Thief']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await page.getByRole('heading', { name: 'Color Clash' }).click();
  await expect(page.getByText('How to play')).toBeVisible();
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await expect(page.getByText('Tutorial 1/4')).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Tutorial 2/4')).toBeVisible();
  await page.goto('/nope');
  await expect(page.getByText('This card is not in the deck.')).toBeVisible();
});

test('protected pages redirect to login and back', async ({ page }) => {
  await page.goto('/friends');
  await expect(page).toHaveURL(/\/login\?next=%2Ffriends/);
  await page.fill('#login-username', 'nobody_here');
  await page.fill('#login-password', 'wrongpass');
  await page.getByRole('button', { name: 'Let me in' }).click();
  await expect(page.getByRole('alert')).toContainText(/wrong username or password/i);
});

test('authenticated navigation shows every platform screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await register(page);
  const nav = page.getByRole('navigation');
  await expect(page.getByRole('heading', { name: /^Hi, / })).toBeVisible();
  await nav.getByRole('link', { name: 'Friends' }).click();
  await expect(page.getByText("It's quiet here")).toBeVisible();
  await nav.getByRole('link', { name: 'History' }).click();
  await expect(page.getByText('No matches yet')).toBeVisible();
  await nav.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByText('Game statistics')).toBeVisible();
  await nav.getByRole('link', { name: 'Settings' }).click();
  await page.fill('#set-name', 'Pixel Pal');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile updated')).toBeVisible();
  await expect(page.locator('.topbar')).toContainText('Pixel Pal');
  await page.goto('/results');
  await expect(page.getByText('No results to show')).toBeVisible();
  await page.goto('/join');
  await page.fill('#join-code', 'ZZZZZ');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(/not found/i);
  expect(errors).toEqual([]);
});

test('responsive: mobile menu toggles the navigation', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(nav).toBeVisible();
  await expect(page.getByRole('heading', { name: 'PIXEL PARTY' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await ctx.close();
});

test('card library: every game has its cards, hovering a card shows what it does', async ({ page }) => {
  await page.goto('/library');
  await expect(page).toHaveURL(/\/library\/color-clash$/);
  await expect(page.getByRole('heading', { name: 'Card library' })).toBeVisible();
  await expect(page.getByText('Expansion: Storm Pack', { exact: true })).toBeVisible();
  const echo = page.getByRole('button', { name: /^Echo/ });
  await expect(echo).toHaveAccessibleDescription(/Take another turn/);
  await echo.hover();
  await expect(page.locator('.card-tip')).toBeVisible();
  await expect(page.locator('.card-tip')).toContainText('Take another turn');
  await expect(page.locator('.card-tip')).toContainText('Expansion: Storm Pack');
  for (const [game, card] of [
    ['Fuse Frenzy', 'Scanner'],
    ['Mask & Bluff', 'Veil'],
    ['Lucky Dig', 'Totem'],
    ['Night Thief', 'Watchman'],
  ]) {
    await page.getByRole('link', { name: game, exact: true }).click();
    await expect(page.locator('.lib-card', { hasText: card })).toBeVisible();
  }
});
