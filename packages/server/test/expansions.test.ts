import { describe, expect, it } from 'vitest';
import {
  CARD_LIBRARY,
  EXPANSIONS,
  GAME_CATALOG,
  GAME_IDS,
  type CCCard,
  type FFCard,
  type FFKind,
  type MBCard,
  type MBMask,
} from '@pixel/shared';
import { colorClash as cc, ROULETTE_MAX, type CCState } from '../src/games/color-clash/engine';
import { buildDeck } from '../src/games/color-clash/cards';
import { fuseFrenzy as ff, FF_PACKS, FF_POOL, FLOODLIGHT_DEPTH, SCAN_DEPTH, type FFState } from '../src/games/fuse-frenzy/engine';
import { maskAndBluff as mb, MB_DECK, MB_PACKS, type MBState } from '../src/games/mask-and-bluff/engine';
import { P, act, fireTimer, reason, seededRng, simulate } from './helpers';

let n = 9000;

describe('expansion catalog', () => {
  it('every pack has a boolean room setting and at least one library card', () => {
    for (const g of GAME_IDS) {
      for (const pack of EXPANSIONS[g]) {
        const def = GAME_CATALOG[g].settings.find((s) => s.key === pack.settingKey);
        expect(def?.type).toBe('boolean');
        expect(def?.default).toBe(false);
        expect(CARD_LIBRARY[g].some((c) => c.pack === pack.id)).toBe(true);
      }
      for (const c of CARD_LIBRARY[g]) expect(c.pack === 'base' || EXPANSIONS[g].some((p) => p.id === c.pack)).toBe(true);
    }
  });
});

/* ------------------------------------------------------------ Color Clash */
const ccCard = (color: CCCard['color'], kind: CCCard['kind'], value?: number): CCCard => ({ id: `x${n++}`, color, kind, value });

function ccSetup(players = 3, packs: Record<string, boolean> = {}) {
  const s = cc.initialize(P(players), { handSize: 7, turnSeconds: 30, ...packs }, seededRng(4));
  s.current = 0;
  s.direction = 1;
  s.discard = [ccCard('ember', 'number', 5)];
  s.activeColor = 'ember';
  return s;
}

describe('Color Clash expansions', () => {
  it('Storm Pack adds 12 cards and Swap Party 4', () => {
    expect(buildDeck({ storm: true })).toHaveLength(120);
    expect(buildDeck({ swap: true })).toHaveLength(112);
    const d = buildDeck({ storm: true, swap: true });
    expect(new Set(d.map((c) => c.id)).size).toBe(124);
    expect(d.filter((c) => c.kind === 'echo')).toHaveLength(8);
    expect(d.filter((c) => c.kind === 'burst')).toHaveLength(4);
    expect(d.filter((c) => c.kind === 'swap')).toHaveLength(2);
    expect(d.filter((c) => c.kind === 'spin')).toHaveLength(2);
  });

  it('only switches packs on when the setting is on', () => {
    const total = (s: CCState) => s.drawPile.length + s.discard.length + Object.values(s.hands).reduce((k, h) => k + h.length, 0);
    expect(total(cc.initialize(P(2), {}, seededRng(1)))).toBe(108);
    expect(total(cc.initialize(P(2), { expStorm: true, expSwap: true }, seededRng(1)))).toBe(124);
  });

  it('Echo lets the same player go again', () => {
    const s = ccSetup();
    const echo = ccCard('ember', 'echo');
    s.hands.p1 = [echo, ccCard('moss', 'number', 1), ccCard('tide', 'number', 2)];
    const t = act(cc, s, 'p1', { type: 'play', cardId: echo.id });
    expect(t.order[t.current]).toBe('p1');
    expect(t.hasDrawn).toBe(false);
  });

  it('Burst makes every other player draw one', () => {
    const s = ccSetup(3);
    const burst = ccCard('ember', 'burst');
    s.hands.p1 = [burst, ccCard('moss', 'number', 1)];
    const before = { p2: s.hands.p2.length, p3: s.hands.p3.length };
    const t = act(cc, s, 'p1', { type: 'play', cardId: burst.id });
    expect(t.hands.p2).toHaveLength(before.p2 + 1);
    expect(t.hands.p3).toHaveLength(before.p3 + 1);
    expect(t.hands.p1).toHaveLength(1);
    expect(t.order[t.current]).toBe('p2');
  });

  it('Prism Swap needs a color and a target, then swaps hands', () => {
    const s = ccSetup(3);
    const swap = ccCard(null, 'swap');
    const mine = [swap, ccCard('moss', 'number', 1), ccCard('tide', 'number', 2)];
    s.hands.p1 = mine;
    s.hands.p3 = [ccCard('sun', 'number', 9)];
    s.calledLast.p3 = false;
    expect(reason(cc, s, 'p1', { type: 'play', cardId: swap.id, targetId: 'p3' })).toMatch(/color/i);
    expect(reason(cc, s, 'p1', { type: 'play', cardId: swap.id, color: 'tide' })).toMatch(/player/i);
    expect(reason(cc, s, 'p1', { type: 'play', cardId: swap.id, color: 'tide', targetId: 'p1' })).toMatch(/player/i);
    const t = act(cc, s, 'p1', { type: 'play', cardId: swap.id, color: 'tide', targetId: 'p3' });
    expect(t.hands.p1.map((c) => c.value)).toEqual([9]);
    expect(t.hands.p3).toHaveLength(2);
    expect(t.activeColor).toBe('tide');
    // the swapped-in single card is safe from a catch
    expect(t.calledLast.p1).toBe(true);
    expect(reason(cc, t, 'p2', { type: 'catch', targetId: 'p1' })).toMatch(/safe/);
  });

  it('Prism Swap as the last card wins without a target', () => {
    const s = ccSetup(3);
    const swap = ccCard(null, 'swap');
    s.hands.p1 = [swap];
    const t = act(cc, s, 'p1', { type: 'play', cardId: swap.id, color: 'moss' });
    expect(t.phase).toBe('finished');
    expect(t.winnerId).toBe('p1');
  });

  it('Prism Spin moves every hand one seat along the turn order', () => {
    const s = ccSetup(3);
    const spin = ccCard(null, 'spin');
    s.hands.p1 = [spin, ccCard('moss', 'number', 1)];
    s.hands.p2 = [ccCard('tide', 'number', 2), ccCard('tide', 'number', 3)];
    s.hands.p3 = [ccCard('sun', 'number', 4), ccCard('sun', 'number', 5), ccCard('sun', 'number', 6)];
    const t = act(cc, s, 'p1', { type: 'play', cardId: spin.id, color: 'sun' });
    expect(t.hands.p2.map((c) => c.value)).toEqual([1]);
    expect(t.hands.p3.map((c) => c.value)).toEqual([2, 3]);
    expect(t.hands.p1.map((c) => c.value)).toEqual([4, 5, 6]);
    s.direction = -1;
    const u = act(cc, s, 'p1', { type: 'play', cardId: spin.id, color: 'sun' });
    expect(u.hands.p3.map((c) => c.value)).toEqual([1]);
    expect(u.hands.p1.map((c) => c.value)).toEqual([2, 3]);
  });

  it('Chaos Pack adds 8 cards', () => {
    const d = buildDeck({ chaos: true });
    expect(d).toHaveLength(116);
    expect(d.filter((c) => c.kind === 'flush')).toHaveLength(4);
    expect(d.filter((c) => c.kind === 'wild2' || c.kind === 'roulette')).toHaveLength(4);
  });

  it('Flush throws away every other card of its color', () => {
    const s = ccSetup();
    const flush = ccCard('ember', 'flush');
    s.hands.p1 = [flush, ccCard('ember', 'number', 1), ccCard('ember', 'skip'), ccCard('moss', 'number', 2), ccCard('tide', 'number', 3)];
    const discard = s.discard.length;
    const t = act(cc, s, 'p1', { type: 'play', cardId: flush.id });
    expect(t.hands.p1.map((c) => c.color)).toEqual(['moss', 'tide']);
    expect(t.discard).toHaveLength(discard + 3);
    expect(t.discard[t.discard.length - 1].kind).toBe('flush');
    expect(t.order[t.current]).toBe('p2');
    // it can win the game, and leaving one card counts as having called it
    s.hands.p1 = [flush, ccCard('ember', 'number', 1), ccCard('moss', 'number', 2)];
    const u = act(cc, s, 'p1', { type: 'play', cardId: flush.id });
    expect(u.calledLast.p1).toBe(true);
    s.hands.p1 = [flush, ccCard('ember', 'number', 1)];
    expect(act(cc, s, 'p1', { type: 'play', cardId: flush.id }).winnerId).toBe('p1');
  });

  it('Prism +2 makes the next player draw 2 and skips them', () => {
    const s = ccSetup();
    const card = ccCard(null, 'wild2');
    s.hands.p1 = [card, ccCard('moss', 'number', 1)];
    const before = s.hands.p2.length;
    expect(reason(cc, s, 'p1', { type: 'play', cardId: card.id })).toMatch(/color/);
    const t = act(cc, s, 'p1', { type: 'play', cardId: card.id, color: 'tide' });
    expect(t.hands.p2).toHaveLength(before + 2);
    expect(t.activeColor).toBe('tide');
    expect(t.order[t.current]).toBe('p3');
  });

  it('Prism Roulette: the next player draws until the chosen color, then is skipped', () => {
    const s = ccSetup();
    const card = ccCard(null, 'roulette');
    s.hands.p1 = [card, ccCard('moss', 'number', 1)];
    const before = s.hands.p2.length;
    // top of the pile is the last element
    s.drawPile = [ccCard('tide', 'number', 9), ccCard('sun', 'number', 1), ccCard(null, 'wild'), ccCard('moss', 'number', 4)];
    const t = act(cc, s, 'p1', { type: 'play', cardId: card.id, color: 'sun' });
    expect(t.hands.p2).toHaveLength(before + 3);
    expect(t.hands.p2[t.hands.p2.length - 1].color).toBe('sun');
    expect(t.order[t.current]).toBe('p3');
    // never more than the cap
    s.drawPile = Array.from({ length: 30 }, () => ccCard('moss', 'number', 2));
    const u = act(cc, s, 'p1', { type: 'play', cardId: card.id, color: 'sun' });
    expect(u.hands.p2).toHaveLength(before + ROULETTE_MAX);
  });

  for (const seed of [1, 2, 3, 4]) {
    it(`randomized game with every pack, seed ${seed}`, () => {
      const total = (s: CCState) => s.drawPile.length + s.discard.length + Object.values(s.hands).reduce((k, h) => k + h.length, 0);
      const { results } = simulate<CCState>(
        cc,
        'color-clash',
        4,
        seed,
        (s, pid) => {
          const priv = cc.getPlayerPrivateState(s, pid);
          const target = s.order.find((x) => x !== pid);
          return [
            ...priv.playableIds.map((id) => ({
              type: 'play',
              cardId: id,
              color: 'sun',
              targetId: target,
              callLast: s.hands[pid].length === 2,
            })),
            { type: 'draw' },
            { type: 'pass' },
          ];
        },
        (s) => expect(total(s)).toBe(132),
        { expStorm: true, expSwap: true, expChaos: true },
      );
      expect(results.placements).toHaveLength(4);
    });
  }
});

/* ------------------------------------------------------------ Fuse Frenzy */
const ffCard = (kind: FFKind): FFCard => ({ id: `f${n++}`, kind });

function ffSetup(players = 3) {
  const s = ff.initialize(
    P(players),
    { handSize: 7, expKeg: true, expToolbox: true, expCircuit: true, expSabotage: true, expYard: true, expTimer: true, expDaredevil: true },
    seededRng(5),
  );
  s.current = 0;
  s.turnsRemaining = 1;
  return s;
}

describe('Fuse Frenzy expansions', () => {
  it('each pack adds its cards to the pool', () => {
    const count = (s: FFState, k: FFKind) => [...s.deck, ...Object.values(s.hands).flat()].filter((c) => c.kind === k).length;
    const base = ff.initialize(P(3), {}, seededRng(1));
    expect(count(base, 'aimedpotato') + count(base, 'scanner')).toBe(0);
    const s = ffSetup();
    for (const pack of Object.values(FF_PACKS)) for (const [k, v] of Object.entries(pack)) expect(count(s, k as FFKind)).toBe(v);
    const pool = Object.values(FF_POOL).reduce((a, b) => a + b!, 0) + 21 + 10 + 13 + 10 + 8;
    expect(s.deck.length + Object.values(s.hands).flat().length).toBe(pool + 3 + 2 + 2);
  });

  it('Aimed Potato needs a living target and gives them 2 turns', () => {
    const s = ffSetup();
    const card = ffCard('aimedpotato');
    s.hands.p1.push(card);
    const meter = s.meter;
    expect(reason(ff, s, 'p1', { type: 'play', cardId: card.id })).toMatch(/player/);
    expect(reason(ff, s, 'p1', { type: 'play', cardId: card.id, targetId: 'p1' })).toMatch(/player/);
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id, targetId: 'p3' });
    expect(t.order[t.current]).toBe('p3');
    expect(t.turnsRemaining).toBe(2);
    expect(t.meter).toBe(meter + 2 >= 10 ? 4 : meter + 2); // a full meter flares back to 4
  });

  it('Swap Ends swaps the top and bottom card and keeps the turn', () => {
    const s = ffSetup();
    const card = ffCard('swapends');
    s.hands.p1.push(card);
    const top = s.deck[s.deck.length - 1].id;
    const bottom = s.deck[0].id;
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    expect(t.deck[0].id).toBe(top);
    expect(t.deck[t.deck.length - 1].id).toBe(bottom);
    expect(t.order[t.current]).toBe('p1');
  });

  it('Pickpocket steals one random card from the target', () => {
    const s = ffSetup();
    const card = ffCard('pickpocket');
    s.hands.p1.push(card);
    const mine = s.hands.p1.length;
    const theirs = s.hands.p2.length;
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id, targetId: 'p2' });
    expect(t.hands.p1).toHaveLength(mine);
    expect(t.hands.p2).toHaveLength(theirs - 1);
    s.hands.p2 = [];
    expect(reason(ff, s, 'p1', { type: 'play', cardId: card.id, targetId: 'p2' })).toMatch(/no cards/);
  });

  it('Scanner privately counts bombs in the top 5 cards', () => {
    const s = ffSetup();
    const card = ffCard('scanner');
    s.hands.p1.push(card);
    s.deck.push(ffCard('bomb'), ffCard('bomb'), ffCard('dodge'));
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    const expected = t.deck.slice(-SCAN_DEPTH).filter((c) => c.kind === 'bomb').length;
    expect(ff.getPlayerPrivateState(t, 'p1').scan).toEqual({ depth: SCAN_DEPTH, bombs: expected });
    expect(ff.getPlayerPrivateState(t, 'p2').scan).toBeNull();
    // drawing ends the turn and forgets the scan
    const u = act(ff, t, 'p1', { type: 'draw' });
    expect(ff.getPlayerPrivateState(u, 'p1').scan).toBeNull();
  });

  it('Full Stop ends the turn and every extra turn owed', () => {
    const s = ffSetup();
    const card = ffCard('fullstop');
    s.hands.p1.push(card);
    s.turnsRemaining = 4;
    const deck = s.deck.length;
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    expect(t.order[t.current]).toBe('p2');
    expect(t.turnsRemaining).toBe(1);
    expect(t.deck).toHaveLength(deck);
  });

  it('Turnaround reverses the turn order and ends the turn', () => {
    const s = ffSetup(4);
    const card = ffCard('turnaround');
    s.hands.p1.push(card);
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    expect(t.order[t.current]).toBe('p4');
    expect(ff.getPublicState(t).direction).toBe(-1);
    // Hot Potatoes follow the new direction too
    const potato = ffCard('hotpotato');
    t.hands.p4.push(potato);
    const u = act(ff, t, 'p4', { type: 'play', cardId: potato.id });
    expect(u.order[u.current]).toBe('p3');
  });

  it('Floodlight shows everyone the top cards until the deck changes', () => {
    const s = ffSetup();
    const card = ffCard('floodlight');
    s.hands.p1.push(card);
    s.deck.push(ffCard('dodge'), ffCard('bomb'), ffCard('peek'));
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    const shown = ff.getPublicState(t).revealed;
    expect(shown?.map((c) => c.kind)).toEqual(['peek', 'bomb', 'dodge']);
    expect(shown).toHaveLength(FLOODLIGHT_DEPTH);
    expect(t.order[t.current]).toBe('p1');
    // still shown on the next turn when nothing changed
    const dodge = ffCard('dodge');
    t.hands.p1.push(dodge);
    const u = act(ff, t, 'p1', { type: 'play', cardId: dodge.id });
    expect(ff.getPublicState(u).revealed).toHaveLength(3);
    // a draw changes the top of the deck
    const v = act(ff, u, 'p2', { type: 'draw' });
    expect(ff.getPublicState(v).revealed).toBeNull();
  });

  it('Blackout stops the target from playing cards on their next turn only', () => {
    const s = ffSetup();
    const card = ffCard('blackout');
    s.hands.p1.push(card);
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id, targetId: 'p2' });
    expect(ff.getPublicState(t).players.find((p) => p.id === 'p2')?.blackedOut).toBe(true);
    const u = act(ff, t, 'p1', { type: 'draw' });
    expect(u.order[u.current]).toBe('p2');
    const dodge = ffCard('dodge');
    u.hands.p2.push(dodge);
    expect(reason(ff, u, 'p2', { type: 'play', cardId: dodge.id })).toMatch(/blacked out/);
    u.deck.push(ffCard('peek'));
    const v = act(ff, u, 'p2', { type: 'draw' });
    expect(v.blackedOut.p2).toBe(false);
  });

  it('Scatter discards 2 random cards of the target, Spotlight shows one to everyone', () => {
    const s = ffSetup();
    const scatter = ffCard('scatter');
    const spot = ffCard('spotlight');
    s.hands.p1.push(scatter, spot);
    const before = s.hands.p2.length;
    const t = act(ff, s, 'p1', { type: 'play', cardId: scatter.id, targetId: 'p2' });
    expect(t.hands.p2).toHaveLength(before - 2);
    expect(t.discard[t.discard.length - 1].kind).toBe('scatter');
    t.hands.p3 = [ffCard('dodge'), ffCard('peek')];
    const u = act(ff, t, 'p1', { type: 'play', cardId: spot.id, targetId: 'p3' });
    const marked = ff.getPublicState(u).players.find((p) => p.id === 'p3')!.marked;
    expect(marked).toHaveLength(1);
    // once every card is shown there is nothing left to spotlight
    u.marked.p3 = u.hands.p3.map((c) => c.id);
    u.hands.p1.push(spot);
    expect(reason(ff, u, 'p1', { type: 'play', cardId: spot.id, targetId: 'p3' })).toMatch(/spotlight/);
  });

  it('Roundup puts every bomb on top and ends the turn', () => {
    const s = ffSetup();
    const card = ffCard('roundup');
    s.hands.p1.push(card);
    const bombs = s.deck.filter((c) => c.kind === 'bomb').length;
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    expect(t.deck.slice(-bombs).every((c) => c.kind === 'bomb')).toBe(true);
    expect(t.order[t.current]).toBe('p2');
  });

  it('Rewire lets you reorder the top 3 cards', () => {
    const s = ffSetup();
    const card = ffCard('rewire');
    s.hands.p1.push(card);
    const [a, b, c] = [ffCard('dodge'), ffCard('bomb'), ffCard('peek')];
    s.deck.push(a, b, c); // c is on top
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    expect(t.phase).toBe('choosing');
    expect(ff.getPlayerPrivateState(t, 'p1').choice?.cards.map((x) => x.id)).toEqual([c.id, b.id, a.id]);
    expect(ff.getPlayerPrivateState(t, 'p2').choice).toBeNull();
    expect(reason(ff, t, 'p1', { type: 'draw' })).toMatch(/order/);
    expect(reason(ff, t, 'p1', { type: 'arrange', cardIds: [a.id, a.id, c.id] })).toMatch(/once/);
    const u = act(ff, t, 'p1', { type: 'arrange', cardIds: [b.id, a.id, c.id] });
    expect(u.deck.slice(-3).map((x) => x.id)).toEqual([c.id, a.id, b.id]);
    expect(u.phase).toBe('playing');
    expect(u.order[u.current]).toBe('p1');
  });

  it('Salvage takes a non-bomb card from the top 5, then shuffles', () => {
    const s = ffSetup();
    const card = ffCard('salvage');
    s.hands.p1.push(card);
    const bomb = ffCard('bomb');
    const want = ffCard('extinguisher');
    s.deck.push(want, bomb);
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    expect(reason(ff, t, 'p1', { type: 'pick', cardId: bomb.id })).toMatch(/bomb/);
    const hand = t.hands.p1.length;
    const u = act(ff, t, 'p1', { type: 'pick', cardId: want.id });
    expect(u.hands.p1).toHaveLength(hand + 1);
    expect(u.deck.some((x) => x.id === want.id)).toBe(false);
    // the timer picks for you
    const v = fireTimer(ff, t);
    expect(v.phase).toBe('playing');
    expect(v.hands.p1).toHaveLength(hand + 1);
  });

  it('Recycle sends one card from every hand back into the deck', () => {
    const s = ffSetup();
    const card = ffCard('recycle');
    s.hands.p1.push(card);
    const deck = s.deck.length;
    const t = act(ff, s, 'p1', { type: 'play', cardId: card.id });
    expect(t.deck).toHaveLength(deck + 3);
  });

  it('Junk is a wild Scrap but needs a real one', () => {
    const s = ffSetup();
    const [j1, j2, gear] = [ffCard('junk'), ffCard('junk'), ffCard('gear')];
    s.hands.p1.push(j1, j2, gear);
    expect(reason(ff, s, 'p1', { type: 'combo', cardIds: [j1.id, j2.id], targetId: 'p2' })).toMatch(/real Scrap/);
    const theirs = s.hands.p2.length;
    const t = act(ff, s, 'p1', { type: 'combo', cardIds: [j1.id, gear.id], targetId: 'p2' });
    expect(t.hands.p2).toHaveLength(theirs - 1);
  });

  it('Unstable Core: face down it goes back face up, face up it knocks you out', () => {
    const s = ffSetup();
    const core = ffCard('core');
    s.hands.p1 = s.hands.p1.filter((c) => c.kind !== 'extinguisher');
    s.deck = s.deck.filter((c) => c.kind !== 'core');
    for (const id of s.order) s.hands[id] = s.hands[id].filter((c) => c.kind !== 'core');
    s.deck.push(core);
    const t = act(ff, s, 'p1', { type: 'draw' });
    expect(t.phase).toBe('defusing');
    expect(ff.getPlayerPrivateState(t, 'p1').defuse?.maxPosition).toBe(t.deck.length);
    const u = act(ff, t, 'p1', { type: 'defuse', position: 0 });
    expect(ff.getPublicState(u).coreFromTop).toBe(0);
    expect(u.order[u.current]).toBe('p2');
    // an Extinguisher does not help against a face-up core
    expect(u.hands.p2.some((c) => c.kind === 'extinguisher')).toBe(true);
    const v = act(ff, u, 'p2', { type: 'draw' });
    expect(v.alive.p2).toBe(false);
    expect(ff.getPublicState(v).coreFromTop).toBeNull();
  });

  it('Time Bomb ticks after each draw and goes off unless you hold a Wire Cutter', () => {
    const s = ffSetup();
    s.deck = s.deck.filter((c) => !['bomb', 'core', 'timebomb', 'cutter'].includes(c.kind));
    for (const id of s.order) s.hands[id] = s.hands[id].filter((c) => c.kind !== 'cutter');
    const tb = ffCard('timebomb');
    s.deck.push(tb);
    let t = act(ff, s, 'p1', { type: 'draw' });
    expect(ff.getPublicState(t).players[0].timebombs).toEqual([3]);
    expect(t.order[t.current]).toBe('p2');
    // an Extinguisher cannot stop it: p1 still holds one
    expect(t.hands.p1.some((c) => c.kind === 'extinguisher')).toBe(true);
    for (let i = 0; i < 2; i++) {
      t.current = 0;
      t.turnsRemaining = 1;
      t = act(ff, t, 'p1', { type: 'draw' });
    }
    expect(ff.getPublicState(t).players[0].timebombs).toEqual([1]);
    t.current = 0;
    t.turnsRemaining = 1;
    t = act(ff, t, 'p1', { type: 'draw' });
    expect(t.alive.p1).toBe(false);
  });

  it('Wire Cutter disarms a Time Bomb (a Pixel Bomb replaces it) and works as an Extinguisher', () => {
    const s = ffSetup();
    const tb = ffCard('timebomb');
    s.timebombs.p1.push({ card: tb, ticks: 2 });
    const [c1, c2] = [ffCard('cutter'), ffCard('cutter')];
    s.hands.p1 = [c1, c2];
    expect(reason(ff, s, 'p2', { type: 'play', cardId: c1.id })).toMatch(/turn/);
    const bombs = s.deck.filter((c) => c.kind === 'bomb').length;
    const t = act(ff, s, 'p1', { type: 'play', cardId: c1.id });
    expect(t.timebombs.p1).toHaveLength(0);
    expect(t.deck.filter((c) => c.kind === 'bomb')).toHaveLength(bombs + 1);
    expect(reason(ff, t, 'p1', { type: 'play', cardId: c2.id })).toMatch(/Time Bomb/);
    t.deck.push(ffCard('bomb'));
    const u = act(ff, t, 'p1', { type: 'draw' });
    expect(u.phase).toBe('defusing');
    expect(u.hands.p1).toHaveLength(0);
  });

  it('a Time Bomb that hits zero uses a Wire Cutter from the hand by itself', () => {
    const s = ffSetup();
    s.timebombs.p1.push({ card: ffCard('timebomb'), ticks: 1 });
    s.hands.p1.push(ffCard('cutter'));
    s.deck.push(ffCard('dodge'));
    const t = act(ff, s, 'p1', { type: 'draw' });
    expect(t.alive.p1).toBe(true);
    expect(t.timebombs.p1).toHaveLength(0);
    expect(t.hands.p1.some((c) => c.kind === 'cutter')).toBe(false);
  });

  it('Mimic copies the last action card played', () => {
    const s = ffSetup();
    const echo = ffCard('echo');
    s.hands.p1.push(echo);
    s.lastAction = null;
    expect(reason(ff, s, 'p1', { type: 'play', cardId: echo.id })).toMatch(/mimic/);
    s.lastAction = 'aimedpotato';
    expect(reason(ff, s, 'p1', { type: 'play', cardId: echo.id })).toMatch(/player/);
    const t = act(ff, s, 'p1', { type: 'play', cardId: echo.id, targetId: 'p3' });
    expect(t.order[t.current]).toBe('p3');
    expect(t.turnsRemaining).toBe(2);
    expect(ff.getPublicState(t).lastAction).toBe('aimedpotato');
  });

  it("Jam blocks one card until the end of the jammed player's next turn", () => {
    const s = ffSetup();
    const jam = ffCard('jam');
    s.hands.p1.push(jam);
    const dodge = ffCard('dodge');
    s.hands.p2 = [dodge];
    const t = act(ff, s, 'p1', { type: 'play', cardId: jam.id, targetId: 'p2' });
    expect(t.jammed.p2).toBe(dodge.id);
    expect(ff.getPlayerPrivateState(t, 'p2').jammedId).toBe(dodge.id);
    expect(ff.getPublicState(t).players[1].jammed).toBe(true);
    t.deck.push(ffCard('dodge'));
    const u = act(ff, t, 'p1', { type: 'draw' });
    expect(reason(ff, u, 'p2', { type: 'play', cardId: dodge.id })).toMatch(/jammed/);
    // a jammed Extinguisher does not save you
    const ext = ffCard('extinguisher');
    u.hands.p2.push(ext);
    u.jammed.p2 = ext.id;
    u.deck.push(ffCard('bomb'));
    const v = act(ff, u, 'p2', { type: 'draw' });
    expect(v.alive.p2).toBe(false);
  });

  it("the Jam wears off when the jammed player's turn ends", () => {
    const s = ffSetup();
    s.jammed.p2 = s.hands.p2[0].id;
    s.deck.push(ffCard('dodge'), ffCard('dodge'));
    const t = act(ff, act(ff, s, 'p1', { type: 'draw' }), 'p2', { type: 'draw' });
    expect(t.jammed.p2).toBeNull();
  });

  it('Blast Vest keeps a drawn bomb; losing the vest sets it off', () => {
    const s = ffSetup();
    const vest = ffCard('vest');
    s.hands.p1 = [vest];
    s.deck.push(ffCard('bomb'));
    const t = act(ff, s, 'p1', { type: 'draw' });
    expect(t.alive.p1).toBe(true);
    expect(ff.getPublicState(t).players[0].heldBombs).toBe(1);
    expect(t.order[t.current]).toBe('p2');
    const pick = ffCard('pickpocket');
    t.hands.p2.push(pick);
    const u = act(ff, t, 'p2', { type: 'play', cardId: pick.id, targetId: 'p1' });
    expect(u.hands.p2.some((c) => c.id === vest.id)).toBe(true);
    expect(u.alive.p1).toBe(false);
    expect(u.order[u.current]).toBe('p2'); // still p2's turn
  });

  it('losing the Blast Vest with an Extinguisher in hand hides the bomb again', () => {
    const s = ffSetup();
    // the vest is gone (stolen) while a bomb is still kept: the next hand change sets it off
    s.hands.p2 = [ffCard('extinguisher'), ffCard('extinguisher')];
    s.held.p2 = [ffCard('bomb')];
    const pick = ffCard('pickpocket');
    s.hands.p1.push(pick);
    const deck = s.deck.length;
    const t = act(ff, s, 'p1', { type: 'play', cardId: pick.id, targetId: 'p2' });
    expect(t.alive.p2).toBe(true);
    expect(t.held.p2).toHaveLength(0);
    expect(t.hands.p2).toHaveLength(0);
    expect(t.deck).toHaveLength(deck + 1);
  });

  it('Blindfold hides the hand until a safe draw; blind plays pick a random card', () => {
    const s = ffSetup();
    const bf = ffCard('blindfold');
    s.hands.p1.push(bf);
    const t = act(ff, s, 'p1', { type: 'play', cardId: bf.id, targetId: 'p2' });
    expect(t.blind.p2).toBe(true);
    expect(reason(ff, t, 'p1', { type: 'blindplay' })).toMatch(/not blindfolded/);
    t.deck.push(ffCard('dodge'));
    const u = act(ff, t, 'p1', { type: 'draw' });
    expect(ff.getPlayerPrivateState(u, 'p2').hand).toEqual([]);
    expect(ff.getPlayerPrivateState(u, 'p2').blind).toBe(true);
    const own = u.hands.p2[0];
    expect(reason(ff, u, 'p2', { type: 'play', cardId: own.id })).toMatch(/blindfolded/);
    const count = u.hands.p2.length;
    const v = act(ff, u, 'p2', { type: 'blindplay' });
    expect(v.hands.p2.length).toBeLessThan(count + 1);
    const w = structuredClone(u);
    w.hands.p2 = [ffCard('gear')];
    w.deck.push(ffCard('dodge'));
    const x = act(ff, act(ff, w, 'p2', { type: 'blindplay' }), 'p2', { type: 'draw' });
    expect(x.hands.p2).toHaveLength(1);
    expect(x.blind.p2).toBe(false);
  });

  it('Pile-Up hands the next player 3 more turns; Overtime adds 2 to yours', () => {
    const s = ffSetup();
    const [pile, over] = [ffCard('pileup'), ffCard('overtime')];
    s.hands.p1.push(pile, over);
    s.meter = 5;
    const t = act(ff, s, 'p1', { type: 'play', cardId: over.id });
    expect(t.turnsRemaining).toBe(3);
    expect(t.meter).toBe(3);
    const u = act(ff, t, 'p1', { type: 'play', cardId: pile.id });
    expect(u.order[u.current]).toBe('p2');
    expect(u.turnsRemaining).toBe(5);
    expect(u.meter).toBe(6);
  });

  it('Time Bombs and the Unstable Core never start in a hand', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = ff.initialize(P(5), { handSize: 8, expYard: true, expTimer: true }, seededRng(seed));
      expect(
        Object.values(s.hands)
          .flat()
          .some((c) => c.kind === 'core' || c.kind === 'timebomb'),
      ).toBe(false);
    }
  });

  for (const seed of [21, 22, 23]) {
    it(`randomized game with every pack, seed ${seed}`, () => {
      const { results } = simulate<FFState>(
        ff,
        'fuse-frenzy',
        4,
        seed,
        (s, pid, rng) => {
          const priv = ff.getPlayerPrivateState(s, pid);
          if (priv.defuse) return [{ type: 'defuse', position: rng.int(priv.defuse.maxPosition + 1) }];
          if (priv.choice?.kind === 'rewire') return [{ type: 'arrange', cardIds: priv.choice.cards.map((c) => c.id).reverse() }];
          if (priv.choice) return priv.choice.cards.map((c) => ({ type: 'pick', cardId: c.id }));
          if (priv.blind) return [{ type: 'blindplay' }, { type: 'draw' }];
          const junk = priv.hand.filter((c) => c.kind === 'junk' || c.kind === 'gear').map((c) => c.id);
          const others = s.order.filter((x) => x !== pid && s.alive[x]);
          const out: unknown[] = priv.hand.filter(() => rng.int(3) === 0).map((c) => ({ type: 'play', cardId: c.id, targetId: others[0] }));
          const combo = junk.length >= 2 ? [{ type: 'combo', cardIds: junk.slice(0, 2), targetId: others[0] }] : [];
          return [...combo, ...out, { type: 'draw' }];
        },
        () => {},
        { expKeg: true, expToolbox: true, expCircuit: true, expSabotage: true, expYard: true, expTimer: true, expDaredevil: true },
      );
      expect(results.placements).toHaveLength(4);
    });
  }
});

/* ----------------------------------------------------------- Mask & Bluff */
const mbCard = (mask: MBMask): MBCard => ({ id: `m${n++}`, mask });

function mbSetup(packs: Record<string, boolean> = { expMasquerade: true, expShop: true }) {
  const s = mb.initialize(P(3), { maxCracks: 3, ...packs }, seededRng(6));
  s.current = 0;
  s.leaderId = 'p1';
  return s;
}

/** p1 leads `theme` with `cards`, p2 challenges */
function claimAndChallenge(s: MBState, cards: MBCard[], theme: MBState['themes'][number] = 'fox') {
  s.hands.p1 = [...cards, mbCard('owl')];
  const t = act(mb, s, 'p1', { type: 'play', cardIds: cards.map((c) => c.id), theme });
  return act(mb, t, 'p2', { type: 'challenge' });
}

describe('Mask & Bluff expansions', () => {
  it('Masquerade adds the Cat theme; without it Cat cannot be called', () => {
    const base = mbSetup({});
    expect(base.themes).toEqual(['fox', 'owl', 'bear', 'frog']);
    expect(reason(mb, base, 'p1', { type: 'play', cardIds: [base.hands.p1[0].id], theme: 'cat' })).toMatch(/not in play/);
    const s = mbSetup();
    expect(s.themes).toContain('cat');
    expect(mb.getPublicState(s).themes).toContain('cat');
    const total = Object.values(s.hands).flat().length + s.setAside.length;
    const expected = [MB_DECK, ...Object.values(MB_PACKS)].reduce((k, d) => k + Object.values(d).reduce((a, b) => a + b!, 0), 0);
    expect(total).toBe(expected);
  });

  it('Mime counts as any theme and heals its owner when revealed', () => {
    const s = mbSetup();
    s.cracks.p1 = 2;
    const t = claimAndChallenge(s, [mbCard('fox'), mbCard('mime')]);
    expect(t.lastReveal?.truthful).toBe(true);
    expect(t.cracks.p1).toBe(1);
    expect(t.cracks.p2).toBe(1);
  });

  it('Crown makes a failed challenge cost 2 Cracks', () => {
    const s = mbSetup();
    const t = claimAndChallenge(s, [mbCard('crown')]);
    expect(t.lastReveal?.truthful).toBe(true);
    expect(t.cracks.p2).toBe(2);
  });

  it('Veil is always a bluff, but cracks the challenger too', () => {
    const s = mbSetup();
    const t = claimAndChallenge(s, [mbCard('fox'), mbCard('veil')]);
    expect(t.lastReveal?.truthful).toBe(false);
    expect(t.hands.p1.length).toBeGreaterThan(1); // the bluffer took the pile
    expect(t.cracks.p2).toBe(1);
    expect(t.leaderId).toBe('p2');
  });

  it('a Veil that shatters the challenger hands the lead to the next player', () => {
    const s = mbSetup();
    s.cracks.p2 = 2;
    const t = claimAndChallenge(s, [mbCard('veil')]);
    expect(t.eliminated.p2).toBe(true);
    expect(t.phase).toBe('playing');
    expect(t.leaderId).toBe('p3');
  });

  for (const seed of [51, 52, 53]) {
    it(`randomized game with every pack, seed ${seed}`, () => {
      const { results } = simulate<MBState>(
        mb,
        'mask-and-bluff',
        4,
        seed,
        (s, pid, rng) => {
          const hand = s.hands[pid];
          const ids = hand.slice(0, 1 + rng.int(Math.min(3, hand.length))).map((x) => x.id);
          const r = rng.int(3);
          return [
            ...(r === 0 ? [{ type: 'challenge' }] : []),
            { type: 'play', cardIds: ids, theme: s.theme ?? s.themes[rng.int(s.themes.length)] },
            { type: 'pass' },
          ];
        },
        () => {},
        { expMasquerade: true, expShop: true },
      );
      expect(results.placements).toHaveLength(4);
    });
  }
});
