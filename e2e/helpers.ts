import { expect, type Browser, type Page } from '@playwright/test';

let n = 0;
export function uniqueName(prefix: string) {
  return `${prefix}_${Date.now().toString(36).slice(-4)}${n++}`;
}

export async function register(page: Page, name = uniqueName('p')) {
  await page.goto('/register');
  await page.fill('#reg-username', name);
  await page.fill('#reg-password', 'secret123');
  await page.fill('#reg-confirm', 'secret123');
  await page.getByRole('button', { name: 'Join the party' }).click();
  await page.waitForURL('**/lobby');
  return name;
}

export async function newPlayer(
  browser: Browser,
  viewport = { width: 1360, height: 860 },
  opts: { isMobile?: boolean; hasTouch?: boolean } = {},
) {
  const ctx = await browser.newContext({ viewport, ...opts });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const name = await register(page);
  return { page, name, errors, ctx };
}

/** host creates a room for gameId, guests join by code, everyone readies and the host starts */
export async function startMatch(gameId: string, host: Page, guests: Page[]) {
  await host.goto(`/create?game=${gameId}`);
  await host.getByRole('button', { name: 'Create room' }).last().click();
  await host.waitForURL('**/room/*');
  const code = (await host.getByTestId('room-code').textContent())!.trim();
  for (const g of guests) {
    await g.goto('/join');
    await g.fill('#join-code', code);
    await g.getByRole('button', { name: 'Join', exact: true }).click();
    await g.waitForURL(`**/room/${code}`);
  }
  for (const p of [host, ...guests]) await p.getByTestId('ready-btn').click();
  await expect(host.getByTestId('start-btn')).toBeEnabled();
  await host.getByTestId('start-btn').click();
  for (const p of [host, ...guests]) await p.locator('[data-testid=game-canvas] canvas').waitFor({ timeout: 15_000 });
  return code;
}

/** clicks a visually-hidden (but focusable) accessible control */
export async function pressHidden(page: Page, name: RegExp | string) {
  const btn = page.getByRole('button', { name }).first();
  await btn.dispatchEvent('click');
}
