import { expect, test, type Page } from '@playwright/test';
import { newPlayer, pressHidden, startMatch } from './helpers';

async function isMyTurn(p: Page) {
  return ((await p.getByTestId('turn-status').textContent()) ?? '').includes('Your turn');
}

/** takes one sensible action through the UI, returns false when nothing was possible */
async function takeTurn(p: Page): Promise<boolean> {
  const playBtn = p.getByRole('button', { name: /^Play / });
  if ((await playBtn.count()) > 0) {
    await playBtn.first().dispatchEvent('click');
    const modal = p.getByRole('dialog', { name: 'Pick a color' });
    if (await modal.isVisible().catch(() => false)) await modal.getByRole('button', { name: 'Tide' }).click();
    return true;
  }
  const keep = p.getByRole('button', { name: 'Keep & pass' });
  if (await keep.isVisible().catch(() => false)) {
    await keep.click();
    return true;
  }
  const draw = p.getByRole('button', { name: 'Draw', exact: true });
  if (await draw.isVisible().catch(() => false)) {
    await draw.click();
    return true;
  }
  return false;
}

test('two browsers play a full online Color Clash match', async ({ browser }) => {
  const a = await newPlayer(browser);
  const b = await newPlayer(browser);
  await startMatch('color-clash', a.page, [b.page]);

  // the canvas renders and each player sees whose turn it is
  await expect(a.page.getByTestId('turn-status')).toHaveText(/turn/);
  await expect(b.page.getByTestId('turn-status')).toHaveText(/turn/);

  // card interaction on the Phaser canvas: click the draw pile when it is our turn
  const first = (await isMyTurn(a.page)) ? a.page : b.page;
  const box = (await first.locator('[data-testid=game-canvas] canvas').boundingBox())!;
  const logBefore = await first.getByTestId('game-log').textContent();
  await first.mouse.click(box.x + box.width / 2 - 80 * 0.85, box.y + box.height * 0.44);
  await expect(first.getByTestId('game-log')).not.toHaveText(logBefore!);
  await expect(first.getByTestId('game-log')).toContainText('drew a card');

  let guard = 0;
  while (guard++ < 400) {
    if (
      await a.page
        .getByText('Show results')
        .isVisible()
        .catch(() => false)
    )
      break;
    if (
      await a.page
        .getByRole('dialog')
        .filter({ hasText: /Victory|Game over/ })
        .isVisible()
        .catch(() => false)
    )
      break;
    const p = (await isMyTurn(a.page)) ? a.page : (await isMyTurn(b.page)) ? b.page : null;
    if (!p) {
      await a.page.waitForTimeout(100);
      continue;
    }
    // shout "Last card!" if needed
    const shout = p.getByRole('button', { name: 'Last Card!' });
    if (await shout.isVisible().catch(() => false)) await shout.click();
    const before = await p.getByTestId('game-log').textContent();
    if (!(await takeTurn(p))) {
      await p.waitForTimeout(100);
      continue;
    }
    await expect(p.getByTestId('game-log'))
      .not.toHaveText(before!, { timeout: 5000 })
      .catch(() => {});
  }

  for (const p of [a.page, b.page]) {
    await expect(p.getByRole('dialog').filter({ hasText: /Victory|Game over/ })).toBeVisible({ timeout: 15_000 });
    await expect(p.getByText('1st')).toBeVisible();
  }

  // host sets up a rematch: everyone goes back to the waiting room
  await a.page.getByTestId('rematch-btn').click();
  await expect(a.page.getByTestId('ready-btn')).toBeVisible();
  await expect(b.page.getByTestId('ready-btn')).toBeVisible();

  // the finished match shows up in history
  await a.page.goto('/history');
  await expect(a.page.getByRole('cell', { name: 'Color Clash' })).toBeVisible();
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test('a player can reload mid-match and get their hand back', async ({ browser }) => {
  const a = await newPlayer(browser);
  const b = await newPlayer(browser);
  const code = await startMatch('color-clash', a.page, [b.page]);
  await b.page.reload();
  await b.page.locator('[data-testid=game-canvas] canvas').waitFor({ timeout: 15_000 });
  await expect(b.page).toHaveURL(new RegExp(`/room/${code}`));
  await expect(b.page.getByTestId('turn-status')).toHaveText(/turn/);
  await expect(a.page.getByText('Away')).toHaveCount(0, { timeout: 10_000 });
});

void pressHidden;
