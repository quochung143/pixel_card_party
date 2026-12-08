import { expect, test, type Page } from '@playwright/test';
import { newPlayer, pressHidden, startMatch } from './helpers';

const status = async (p: Page) => (await p.getByTestId('turn-status').textContent()) ?? '';
const gameOver = (p: Page) => p.getByRole('dialog').filter({ hasText: /Victory|Game over/ });

/** waits until one of the pages reports a status matching `re`, returns that page */
async function whoseTurn(pages: Page[], re: RegExp, timeout = 10_000): Promise<Page> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const p of pages) if (re.test(await status(p))) return p;
    await pages[0].waitForTimeout(100);
  }
  throw new Error(`no page reached ${re}`);
}

async function click(p: Page, name: string | RegExp) {
  const before = await p.getByTestId('game-log').textContent();
  await p.getByRole('button', { name }).first().click();
  await expect(p.getByTestId('game-log')).not.toHaveText(before!, { timeout: 5000 });
}

test('Fuse Frenzy: two players draw until someone blows up', async ({ browser }) => {
  const a = await newPlayer(browser);
  const b = await newPlayer(browser);
  const pages = [a.page, b.page];
  await startMatch('fuse-frenzy', a.page, [b.page]);
  await expect((await whoseTurn(pages, /Your turn/)).getByRole('button', { name: 'Draw & end turn' })).toBeVisible();

  let guard = 0;
  while (guard++ < 200) {
    if (
      await gameOver(a.page)
        .isVisible()
        .catch(() => false)
    )
      break;
    const p = await whoseTurn(pages, /Your turn|Hide the bomb|Game over/, 15_000).catch(() => null);
    if (!p || /Game over/.test(await status(p))) continue;
    const hide = p.getByRole('button', { name: 'Hide it' });
    if (await hide.isVisible().catch(() => false)) await click(p, 'Hide it');
    else if (
      await p
        .getByRole('button', { name: 'Draw & end turn' })
        .isVisible()
        .catch(() => false)
    )
      await click(p, 'Draw & end turn');
    else await p.waitForTimeout(100);
  }
  for (const p of pages) await expect(gameOver(p)).toBeVisible({ timeout: 15_000 });
  await expect(a.page.getByTestId('game-log')).toContainText(/BOOM|last one standing/);
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test('Mask & Bluff: an honest claim is challenged, the challenger takes the pile and cracks', async ({ browser }) => {
  const players = [await newPlayer(browser), await newPlayer(browser), await newPlayer(browser)];
  const pages = players.map((p) => p.page);
  await startMatch('mask-and-bluff', pages[0], pages.slice(1));

  // the leader plays one card honestly: the theme picked is the mask on that card
  const leader = await whoseTurn(pages, /You lead/);
  const first = leader.getByRole('button', { name: /^Select / }).first();
  const mask = (await first.textContent())!.replace('Select ', '').trim();
  await first.dispatchEvent('click');
  if (mask !== 'Jester') await leader.getByRole('radio', { name: mask }).click();
  await expect(leader.getByRole('button', { name: /^Play 1 as / })).toBeEnabled();
  await click(leader, /^Play 1 as /);

  const next = await whoseTurn(pages, /Your turn/);
  expect(next).not.toBe(leader);
  await expect(next.getByRole('button', { name: /^Challenge / })).toBeVisible();
  await click(next, /^Challenge /);
  await expect(next.getByTestId('game-log')).toContainText('the claim was TRUE!');
  await expect(next.getByTestId('game-log')).toContainText('mask cracks (1/');
  for (const p of pages) await expect(p.getByText(/Last challenge: .* the claim was honest/)).toBeVisible();
  expect(players.flatMap((p) => p.errors)).toEqual([]);
});

test('Lucky Dig: two players dig and bank until the mine is empty', async ({ browser }) => {
  const a = await newPlayer(browser);
  const b = await newPlayer(browser);
  const pages = [a.page, b.page];
  await startMatch('lucky-dig', a.page, [b.page]);
  const first = await whoseTurn(pages, /Your turn/);
  await expect(first.getByRole('button', { name: /^Bank \d+ points$/ })).toBeDisabled();
  await click(first, /^Dig$/);
  await expect(first.getByTestId('game-log')).toContainText(/digs /);

  let guard = 0;
  while (guard++ < 300) {
    if (
      await gameOver(a.page)
        .isVisible()
        .catch(() => false)
    )
      break;
    const p = await whoseTurn(pages, /Your turn|Game over/, 15_000).catch(() => null);
    if (!p || /Game over/.test(await status(p))) continue;
    const bank = p.getByRole('button', { name: /^Bank \d+ points$/ });
    const dig = p.getByRole('button', { name: 'Dig', exact: true });
    if (!(await dig.isVisible().catch(() => false))) {
      await p.waitForTimeout(100);
      continue;
    }
    if ((await bank.isEnabled().catch(() => false)) && guard % 3 === 0) await click(p, /^Bank \d+ points$/);
    else await click(p, /^Dig$/);
  }
  for (const p of pages) await expect(gameOver(p)).toBeVisible({ timeout: 15_000 });
  await expect(a.page.getByTestId('game-log')).toContainText('The mine is empty');
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test('Night Thief: a night of clues, investigations and a vote, with one player on a phone held sideways', async ({ browser }) => {
  const players = [
    await newPlayer(browser),
    await newPlayer(browser),
    await newPlayer(browser),
    await newPlayer(browser, { width: 844, height: 390 }, { isMobile: true, hasTouch: true }),
  ];
  const pages = players.map((p) => p.page);
  const phone = pages[3];
  await startMatch('night-thief', pages[0], pages.slice(1));

  // phone held sideways: no top bar, the table fills the screen, the side panel is tabbed
  await expect(phone.locator('.topbar')).toBeHidden();
  await expect(phone.getByRole('tab', { name: 'Chat' })).toBeVisible();
  const stage = await phone.locator('.game-stage').boundingBox();
  expect(stage!.height).toBeGreaterThan(200);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await phone.getByRole('tab', { name: 'Game log' }).click();
  await expect(phone.getByTestId('game-log')).toBeVisible();

  const thief = await whoseTurn(pages, /Choose the stolen item!/);
  await click(thief, /^Steal with the /);
  await expect((await whoseTurn(pages, /Pick a clue!/)) === thief).toBe(true);
  await click(thief, /^Reveal its /);
  await expect(pages[0].getByTestId('game-log')).toContainText('Clue: the stolen item is');

  for (const p of pages) {
    await expect(p.getByRole('button', { name: /^Investigate / }).first()).toBeVisible();
    await p
      .getByRole('button', { name: /^Investigate / })
      .first()
      .click();
  }
  for (const p of pages) await expect(p.getByText(/Your findings: .*(is clean|nothing new)/)).toBeVisible();
  await expect(pages[0].getByTestId('game-log')).toContainText('Time to vote');
  for (const p of pages) await p.getByRole('button', { name: 'Nobody', exact: true }).click();
  await expect(pages[0].getByTestId('game-log')).toContainText('nobody is arrested');
  await expect(pages[0].getByTestId('game-log')).toContainText('Night 2 falls');
  expect(players.flatMap((p) => p.errors)).toEqual([]);
});

test('Punchline: everyone answers, votes anonymously (never for themselves) and the next round starts', async ({ browser }) => {
  const players = [await newPlayer(browser), await newPlayer(browser), await newPlayer(browser)];
  const pages = players.map((p) => p.page);
  await startMatch('punchline', pages[0], pages.slice(1));

  for (const p of pages) {
    const submit = p.getByRole('button', { name: /^Submit \(/ });
    await expect(submit).toBeVisible();
    const need = Number(/\/(\d)\)/.exec((await submit.textContent()) ?? '')![1]);
    for (let i = 0; i < need; i++)
      await p
        .getByRole('button', { name: /^Select / })
        .nth(i)
        .dispatchEvent('click');
    await expect(submit).toBeEnabled();
    await submit.click();
    // the last answer opens the vote right away
    await expect(p.getByText('Answer sent. Waiting for the others...').or(p.getByText(/^Click the funniest answer/))).toBeVisible({
      timeout: 5000,
    });
  }
  await expect(pages[0].getByTestId('game-log')).toContainText('Everyone has answered!');

  for (const p of pages) {
    // two answers to pick from: my own is not offered
    await expect(p.getByRole('button', { name: /^Vote for: / })).toHaveCount(2);
    await pressHidden(p, /^Vote for: /);
    await expect(p.getByText('Vote cast. Waiting for the others...').or(p.getByText(/^Best answer/))).toBeVisible({ timeout: 5000 });
  }
  await expect(pages[0].getByTestId('game-log')).toContainText(/takes the round|tie with/);
  await expect(pages[0].getByText(/^Scores: /)).toContainText(/\d/);
  for (const p of pages) await p.getByRole('button', { name: 'Next round' }).click();
  await expect(pages[0].getByTestId('game-log')).toContainText('Round 2/8');
  expect(players.flatMap((p) => p.errors)).toEqual([]);
});

test("Hell's Drink: roles are picked, the other player passes the brewing and the active player drinks", async ({ browser }) => {
  const a = await newPlayer(browser);
  const b = await newPlayer(browser);
  const pages = [a.page, b.page];
  await startMatch('hells-drink', a.page, [b.page]);
  for (const p of pages) {
    await p.getByRole('button', { name: 'Gambler', exact: true }).click();
    await p.getByRole('button', { name: 'Play as Gambler' }).click();
  }
  await expect(a.page.getByTestId('game-log')).toContainText('The match begins!');
  await expect(a.page.getByTestId('game-log')).toContainText(/Turn of .+: [3-6] glasses are poured/);

  const other = await whoseTurn(pages, /Make your move!/);
  await click(other, /^Pass$/);
  const active = await whoseTurn(pages, /Your turn: drink!/);
  await expect(active.getByRole('button', { name: 'Click a glass to drink' })).toBeDisabled();
  await pressHidden(active, /^Glass #1/);
  await active.getByRole('button', { name: 'Drink glass #1' }).click();
  await expect(active.getByTestId('game-log')).toContainText(/drinks glass 1: intensity (1|5|9|10), \d+ damage/);
  // after the reveal the turn passes: the drinker now brews for the other player
  await whoseTurn([active], /Make your move!/, 15_000);
  expect([...a.errors, ...b.errors]).toEqual([]);
});
