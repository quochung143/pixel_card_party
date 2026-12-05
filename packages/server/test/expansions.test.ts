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
import { P, act, reason, seededRng, simulate } from './helpers';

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
  const s = ff.initialize(P(players), { handSize: 7, expKeg: true, expToolbox: true, expCircuit: true }, seededRng(5));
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
    const pool = Object.values(FF_POOL).reduce((a, b) => a + b!, 0) + 21;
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
          const others = s.order.filter((x) => x !== pid && s.alive[x]);
          const out: unknown[] = priv.hand.filter(() => rng.int(3) === 0).map((c) => ({ type: 'play', cardId: c.id, targetId: others[0] }));
          return [...out, { type: 'draw' }];
        },
        () => {},
        { expKeg: true, expToolbox: true, expCircuit: true },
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
