import { describe, expect, it } from 'vitest';
import { CARD_LIBRARY, EXPANSIONS, GAME_CATALOG, type LDCard, type LDKind } from '@pixel/shared';
import { LD_DECK, LD_PACKS, ldScore, luckyDig as m, type LDState } from '../src/games/lucky-dig/engine';
import { P, act, fireTimer, reason, seededRng, simulate } from './helpers';

let n = 900;
const c = (kind: LDKind, value = 3): LDCard => ({ id: `t${n++}`, kind, value });
const ALL = { expDeep: true, expCharms: true, expRivals: true };

/** a 2-player game where p1 is to move and the deck is exactly `deck` (top first) */
function setup(deck: LDCard[], settings: Record<string, boolean> = {}) {
  const s = m.initialize(P(2), { turnSeconds: 30, ...settings }, seededRng(3));
  s.current = 0;
  s.deck = deck;
  return s;
}

const total = (s: LDState) => s.deck.length + s.discard.length + s.cart.length + Object.values(s.vaults).reduce((k, v) => k + v.length, 0);
const size = (packs: string[] = []) =>
  [LD_DECK, ...packs.map((p) => LD_PACKS[p])].reduce((k, d) => k + Object.values(d).reduce((a, v) => a + v!.length, 0), 0);
const filler = (k = 3) => Array.from({ length: k }, () => c('gold', 4));

describe('Lucky Dig', () => {
  it('builds 42 cards, plus 10 to 15 per expansion pack', () => {
    expect(m.initialize(P(2), {}, seededRng(1)).deck).toHaveLength(42);
    expect(m.initialize(P(2), { expDeep: true }, seededRng(1)).deck).toHaveLength(52);
    const s = m.initialize(P(2), ALL, seededRng(1));
    expect(s.deck).toHaveLength(77);
    expect(s.kinds).toHaveLength(14);
  });

  it('every catalog / library entry matches the engine', () => {
    expect(GAME_CATALOG['lucky-dig'].settings.map((x) => x.key)).toEqual(
      expect.arrayContaining(EXPANSIONS['lucky-dig'].map((p) => p.settingKey)),
    );
    const kinds = new Set([...Object.keys(LD_DECK), ...Object.values(LD_PACKS).flatMap((p) => Object.keys(p))]);
    expect(new Set(CARD_LIBRARY['lucky-dig'].map((x) => x.id))).toEqual(kinds);
  });

  it('digging moves cards into the cart; banking scores them (Crystals double)', () => {
    let s = setup([c('gold', 5), c('crystal', 4), ...filler()]);
    expect(reason(m, s, 'p1', { type: 'bank' })).toMatch(/empty/);
    expect(reason(m, s, 'p2', { type: 'draw' })).toMatch(/turn/);
    s = act(m, s, 'p1', { type: 'draw' });
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.cart.map((x) => x.kind)).toEqual(['gold', 'crystal']);
    s = act(m, s, 'p1', { type: 'bank' });
    expect(ldScore(s, 'p1')).toBe(13);
    expect(s.cart).toEqual([]);
    expect(s.order[s.current]).toBe('p2');
  });

  it('a duplicate kind caves in the cart', () => {
    let s = setup([c('gold', 5), c('crystal', 2), c('gold', 8), ...filler()]);
    for (let i = 0; i < 3; i++) s = act(m, s, 'p1', { type: 'draw' });
    expect(s.discard).toHaveLength(3);
    expect(s.lastBust?.playerId).toBe('p1');
    expect(ldScore(s, 'p1')).toBe(0);
    expect(s.order[s.current]).toBe('p2');
  });

  it('a Rope stops one cave-in', () => {
    let s = setup([c('rope'), c('gold', 5), c('gold', 6), c('gold', 7), ...filler()]);
    for (let i = 0; i < 3; i++) s = act(m, s, 'p1', { type: 'draw' });
    expect(s.cart.map((x) => x.kind)).toEqual(['rope', 'gold']);
    expect(s.discard.map((x) => x.value)).toEqual([6]);
    expect(s.ropes).toBe(0);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.lastBust?.cards).toHaveLength(3);
  });

  it('a Bat forces another dig', () => {
    let s = setup([c('bat'), c('gold', 5), ...filler()]);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.cart.map((x) => x.kind)).toEqual(['bat', 'gold']);
  });

  it('a Lantern shows only its owner the next card, until the deck changes', () => {
    const next = c('crystal', 6);
    let s = setup([c('lantern'), next, ...filler()]);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(m.getPlayerPrivateState(s, 'p1').peek).toEqual(next);
    expect(m.getPlayerPrivateState(s, 'p2').peek).toBeNull();
    expect(JSON.stringify(m.getPublicState(s))).not.toContain(next.id);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(m.getPlayerPrivateState(s, 'p1').peek).toBeNull();
  });

  it('a Pickaxe discards the top card; a Magnet pulls from the discard pile', () => {
    let s = setup([c('pickaxe'), c('gold', 8), c('magnet'), ...filler()]);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.discard.map((x) => x.value)).toEqual([8]);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.cart.map((x) => x.kind)).toEqual(['pickaxe', 'magnet', 'gold']);
    expect(s.discard).toEqual([]);
  });

  it('a Magnet can pull a duplicate and cave you in', () => {
    let s = setup([c('gold', 4), c('magnet'), ...filler()]);
    s.discard = [c('gold', 7)];
    s = act(m, s, 'p1', { type: 'draw' });
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.lastBust?.cards).toHaveLength(3);
  });

  it('expansions: Quake, Mirror, Clover and Totem', () => {
    // Quake takes the most valuable card (Crystal 5 = 10 points) from each rival
    let s = setup([c('quake'), ...filler()], ALL);
    s.vaults.p2 = [c('gold', 8), c('crystal', 5)];
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.vaults.p2.map((x) => x.kind)).toEqual(['gold']);
    // Mirror copies the Rope before it
    s = setup([c('rope'), c('mirror'), c('gold', 5), c('gold', 6), c('gold', 7), ...filler()], ALL);
    for (let i = 0; i < 5; i++) s = act(m, s, 'p1', { type: 'draw' });
    expect(s.lastBust).toBeNull();
    expect(s.cart).toHaveLength(3);
    // Mirror with nothing to copy does nothing
    s = setup([c('mirror'), ...filler()], ALL);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.cart.map((x) => x.kind)).toEqual(['mirror']);
    // Clover: +1 bonus per card banked; Totem skips the cart
    s = setup([c('clover', 1), c('totem', 2), c('gold', 3), ...filler()], ALL);
    for (let i = 0; i < 3; i++) s = act(m, s, 'p1', { type: 'draw' });
    expect(s.vaults.p1.map((x) => x.kind)).toEqual(['totem']);
    s = act(m, s, 'p1', { type: 'bank' });
    expect(s.bonus.p1).toBe(2);
    expect(ldScore(s, 'p1')).toBe(1 + 2 + 3 + 2);
  });

  it('Rival Claims: Grapple raids the leader, Chest + Key loot the discard pile', () => {
    // Grapple takes the leader's most valuable card into the cart
    let s = m.initialize(P(3), { turnSeconds: 30, ...ALL }, seededRng(3));
    s.current = 0;
    s.deck = [c('grapple'), ...filler()];
    s.vaults.p2 = [c('gold', 4)];
    s.vaults.p3 = [c('gold', 3), c('crystal', 4), c('bat', 1)];
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.cart.map((x) => `${x.kind}${x.value}`)).toEqual(['grapple3', 'crystal4']);
    expect(s.vaults.p3.map((x) => x.kind)).toEqual(['gold', 'bat']);
    expect(s.vaults.p2).toHaveLength(1);
    // a grabbed duplicate caves in the cart
    s = setup([c('gold', 5), c('grapple'), ...filler()], ALL);
    s.vaults.p2 = [c('gold', 8)];
    s = act(m, s, 'p1', { type: 'draw' });
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.lastBust?.playerId).toBe('p1');
    expect(s.vaults.p2).toHaveLength(0);
    // no rival with treasure: nothing happens
    s = setup([c('grapple'), ...filler()], ALL);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.cart).toHaveLength(1);
    // Chest + Key: one extra discarded card per card in the cart
    s = setup([c('chest', 1), c('key', 2), c('gold', 3), ...filler()], ALL);
    s.discard = [c('crystal', 2), c('bat', 1), c('rope', 2), c('lantern', 4)];
    for (let i = 0; i < 3; i++) s = act(m, s, 'p1', { type: 'draw' });
    s = act(m, s, 'p1', { type: 'bank' });
    expect(s.vaults.p1).toHaveLength(6);
    expect(s.discard).toHaveLength(1);
    // a Chest alone gives nothing extra
    s = setup([c('chest', 1), c('gold', 3), ...filler()], ALL);
    s.discard = [c('crystal', 2)];
    for (let i = 0; i < 2; i++) s = act(m, s, 'p1', { type: 'draw' });
    s = act(m, s, 'p1', { type: 'bank' });
    expect(s.vaults.p1).toHaveLength(2);
  });

  it('the game ends when the deck runs out; the turn in progress is banked', () => {
    let s = setup([c('gold', 6), c('crystal', 2)]);
    s.vaults.p2 = [c('gold', 8)];
    s = act(m, s, 'p1', { type: 'draw' });
    s = act(m, s, 'p1', { type: 'draw' });
    expect(m.checkGameOver(s)).toBe(true);
    expect(ldScore(s, 'p1')).toBe(10);
    expect(s.winnerIds).toEqual(['p1']);
    const r = m.calculateResults(s);
    expect(r.placements.map((p) => [p.playerId, p.place])).toEqual([
      ['p1', 1],
      ['p2', 2],
    ]);
  });

  it('ties share a place', () => {
    let s = setup([c('gold', 8)]);
    s.vaults.p2 = [c('gold', 8)];
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.winnerIds).toEqual(['p1', 'p2']);
    expect(m.calculateResults(s).placements.map((p) => p.place)).toEqual([1, 1]);
  });

  it('timeout digs on an empty cart, banks otherwise', () => {
    let s = setup([c('gold', 5), ...filler()]);
    s = fireTimer(m, s);
    expect(s.cart).toHaveLength(1);
    s = fireTimer(m, s);
    expect(ldScore(s, 'p1')).toBe(5);
  });

  it('a leaving player ranks last; the last one in wins', () => {
    let s = setup(filler(5));
    s = m.removePlayer(structuredClone(s), 'p1', seededRng(1)).state;
    expect(m.checkGameOver(s)).toBe(true);
    expect(s.winnerIds).toEqual(['p2']);
    expect(m.calculateResults(s).placements.map((p) => p.playerId)).toEqual(['p2', 'p1']);
  });
});

describe('Lucky Dig randomized games', () => {
  for (const players of [2, 3, 5]) {
    for (const [seed, settings] of [
      [61, {}],
      [62, ALL],
      [63, { expDeep: true }],
    ] as const) {
      it(`${players} players seed ${seed}`, () => {
        const packs = Object.entries({ deep: 'expDeep', charms: 'expCharms', rivals: 'expRivals' })
          .filter(([, k]) => (settings as Record<string, boolean>)[k])
          .map(([p]) => p);
        const { results } = simulate<LDState>(
          m,
          'lucky-dig',
          players,
          seed,
          (s, _pid, rng) => (s.cart.length >= 1 + rng.int(4) ? [{ type: 'bank' }] : [{ type: 'draw' }]),
          (s) => expect(total(s)).toBe(size(packs)),
          settings,
        );
        expect(results.placements).toHaveLength(players);
        expect(results.placements[0].place).toBe(1);
      });
    }
  }
});
