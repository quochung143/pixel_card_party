import { describe, expect, it } from 'vitest';
import type { CCCard, CCPublicState, CCPrivateState } from '@pixel/shared';
import { colorClash as m, type CCState } from '../src/games/color-clash/engine';
import { buildDeck, isPlayable } from '../src/games/color-clash/cards';
import { P, SYSTEM, act, fireTimer, reason, seededRng, simulate } from './helpers';

const settings = { handSize: 7, turnSeconds: 30 };

function setup(n = 3, seed = 1) {
  const s = m.initialize(P(n), settings, seededRng(seed));
  s.current = 0;
  s.direction = 1;
  return s;
}

/** forces a known top card and hand */
function rig(s: CCState, pid: string, hand: CCCard[], top: CCCard) {
  s.hands[pid] = hand;
  s.discard = [top];
  s.activeColor = top.color ?? 'ember';
}

const card = (id: string, color: CCCard['color'], kind: CCCard['kind'], value?: number): CCCard => ({ id, color, kind, value });

describe('Color Clash deck', () => {
  it('has 108 unique cards with the right composition', () => {
    const d = buildDeck();
    expect(d).toHaveLength(108);
    expect(new Set(d.map((c) => c.id)).size).toBe(108);
    expect(d.filter((c) => c.kind === 'wild')).toHaveLength(4);
    expect(d.filter((c) => c.kind === 'wild4')).toHaveLength(4);
    expect(d.filter((c) => c.kind === 'number' && c.value === 0)).toHaveLength(4);
    expect(d.filter((c) => c.kind === 'skip')).toHaveLength(8);
  });

  it('matches by color, number or symbol; prism always matches', () => {
    const top = card('t', 'ember', 'number', 5);
    expect(isPlayable(card('a', 'ember', 'number', 2), top, 'ember')).toBe(true);
    expect(isPlayable(card('b', 'tide', 'number', 5), top, 'ember')).toBe(true);
    expect(isPlayable(card('c', 'tide', 'number', 4), top, 'ember')).toBe(false);
    expect(isPlayable(card('d', null, 'wild'), top, 'ember')).toBe(true);
    expect(isPlayable(card('e', 'moss', 'skip'), card('t2', 'sun', 'skip'), 'sun')).toBe(true);
  });
});

describe('Color Clash rules', () => {
  it('deals hands and starts with a number card', () => {
    const s = m.initialize(P(4), settings, seededRng(9));
    for (const id of s.order) expect(s.hands[id]).toHaveLength(7);
    expect(s.discard[0].kind).toBe('number');
    expect(s.drawPile.length + s.discard.length + 28).toBe(108);
  });

  it('rejects out-of-turn plays and cards not in hand', () => {
    const s = setup();
    rig(s, 'p1', [card('x1', 'ember', 'number', 3), card('x9', 'moss', 'number', 9)], card('t', 'ember', 'number', 5));
    expect(reason(m, s, 'p2', { type: 'play', cardId: 'x1' })).toMatch(/turn/i);
    expect(reason(m, s, 'p1', { type: 'play', cardId: 'nope' })).toMatch(/do not have/);
    expect(reason(m, s, 'p1', { type: 'play', cardId: 'x9' })).toMatch(/match/);
    expect(reason(m, s, 'p1', { type: 'pass' })).toMatch(/draw/i);
    expect(reason(m, s, 'p1', { type: 'bogus' })).toBe('malformed');
  });

  it('skip skips the next player', () => {
    let s = setup();
    rig(s, 'p1', [card('s1', 'ember', 'skip'), card('k', 'moss', 'number', 1)], card('t', 'ember', 'number', 5));
    s = act(m, s, 'p1', { type: 'play', cardId: 's1' });
    expect(s.order[s.current]).toBe('p3');
  });

  it('reverse flips direction (acts as skip with two players)', () => {
    let s = setup(3);
    rig(s, 'p1', [card('r1', 'ember', 'reverse'), card('k', 'moss', 'number', 1)], card('t', 'ember', 'number', 5));
    s = act(m, s, 'p1', { type: 'play', cardId: 'r1' });
    expect(s.direction).toBe(-1);
    expect(s.order[s.current]).toBe('p3');

    let two = setup(2);
    rig(two, 'p1', [card('r1', 'ember', 'reverse'), card('k', 'moss', 'number', 1)], card('t', 'ember', 'number', 5));
    two = act(m, two, 'p1', { type: 'play', cardId: 'r1' });
    expect(two.order[two.current]).toBe('p1');
  });

  it('+2 makes the next player draw two and lose their turn', () => {
    let s = setup();
    const before = s.hands.p2.length;
    rig(s, 'p1', [card('d2', 'ember', 'draw2'), card('k', 'moss', 'number', 1)], card('t', 'ember', 'number', 5));
    s = act(m, s, 'p1', { type: 'play', cardId: 'd2' });
    expect(s.hands.p2.length).toBe(before + 2);
    expect(s.order[s.current]).toBe('p3');
  });

  it('prism requires a color and sets it; +4 gives four cards', () => {
    let s = setup();
    rig(s, 'p1', [card('w4', null, 'wild4'), card('k', 'moss', 'number', 1)], card('t', 'ember', 'number', 5));
    expect(reason(m, s, 'p1', { type: 'play', cardId: 'w4' })).toMatch(/color/i);
    const before = s.hands.p2.length;
    s = act(m, s, 'p1', { type: 'play', cardId: 'w4', color: 'tide' });
    expect(s.activeColor).toBe('tide');
    expect(s.hands.p2.length).toBe(before + 4);
    expect(s.order[s.current]).toBe('p3');
  });

  it('drawing a playable card lets you play only that card or pass', () => {
    let s = setup();
    rig(s, 'p1', [card('k', 'moss', 'number', 1)], card('t', 'ember', 'number', 5));
    s.drawPile.push(card('dr', 'ember', 'number', 8));
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.hasDrawn).toBe(true);
    expect(reason(m, s, 'p1', { type: 'draw' })).toMatch(/already/);
    expect(reason(m, s, 'p1', { type: 'play', cardId: 'k' })).toMatch(/drawn card/);
    s = act(m, s, 'p1', { type: 'pass' });
    expect(s.order[s.current]).toBe('p2');
  });

  it('drawing an unplayable card ends the turn', () => {
    let s = setup();
    rig(s, 'p1', [card('k', 'moss', 'number', 1)], card('t', 'ember', 'number', 5));
    s.drawPile.push(card('dr', 'tide', 'number', 8));
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.order[s.current]).toBe('p2');
  });

  it('last-card: calling protects you, forgetting lets others catch you', () => {
    let s = setup();
    rig(s, 'p1', [card('a', 'ember', 'number', 1), card('b', 'moss', 'number', 2)], card('t', 'ember', 'number', 5));
    s = act(m, s, 'p1', { type: 'play', cardId: 'a' });
    expect(m.getPublicState(s).catchable).toEqual(['p1']);
    expect(reason(m, s, 'p1', { type: 'catch', targetId: 'p1' })).toMatch(/yourself/);
    s = act(m, s, 'p3', { type: 'catch', targetId: 'p1' });
    expect(s.hands.p1).toHaveLength(3);

    let t = setup();
    rig(t, 'p1', [card('a', 'ember', 'number', 1), card('b', 'moss', 'number', 2)], card('t', 'ember', 'number', 5));
    t = act(m, t, 'p1', { type: 'play', cardId: 'a', callLast: true });
    expect(m.getPublicState(t).catchable).toEqual([]);
    expect(reason(m, t, 'p2', { type: 'catch', targetId: 'p1' })).toMatch(/safe/);
  });

  it('emptying your hand wins and results rank by cards left', () => {
    let s = setup();
    rig(s, 'p1', [card('a', 'ember', 'number', 1)], card('t', 'ember', 'number', 5));
    s.hands.p2 = s.hands.p2.slice(0, 2);
    s.hands.p3 = s.hands.p3.slice(0, 4);
    s = act(m, s, 'p1', { type: 'play', cardId: 'a' });
    expect(m.checkGameOver(s)).toBe(true);
    const r = m.calculateResults(s);
    expect(r.placements.map((p) => p.playerId)).toEqual(['p1', 'p2', 'p3']);
    expect(r.placements[0].score).toBeGreaterThan(0);
  });

  it('turn timeout draws a card and passes', () => {
    let s = setup();
    const before = s.hands.p1.length;
    expect(m.getTimer(s)?.actor).toBe(SYSTEM);
    s = fireTimer(m, s);
    expect(s.hands.p1.length).toBe(before + 1);
    expect(s.order[s.current]).toBe('p2');
    expect(reason(m, s, 'p2', { type: 'timeout', playerId: 'p2' })).toBe('malformed');
  });

  it('reshuffles the discard pile when the draw pile is empty', () => {
    let s = setup();
    s.discard = [...s.drawPile.splice(0), s.discard[0]];
    expect(s.drawPile).toHaveLength(0);
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.drawPile.length).toBeGreaterThan(0);
  });

  it('a leaving player forfeits; last remaining player wins', () => {
    let s = setup(2);
    s = m.removePlayer(structuredClone(s), 'p1', seededRng(1)).state;
    expect(m.checkGameOver(s)).toBe(true);
    expect(s.winnerId).toBe('p2');
    expect(m.calculateResults(s).placements.map((p) => p.playerId)).toEqual(['p2', 'p1']);
  });
});

describe('Color Clash hidden information', () => {
  it('public state never contains hand cards and private state only your own', () => {
    const s = setup(4);
    const pub = JSON.stringify(m.getPublicState(s) as CCPublicState);
    for (const id of s.order) for (const c of s.hands[id]) expect(pub).not.toContain(`"${c.id}"`);
    for (const c of s.drawPile) expect(pub).not.toContain(`"${c.id}"`);
    const priv = m.getPlayerPrivateState(s, 'p1') as CCPrivateState;
    const others = s.order.filter((x) => x !== 'p1').flatMap((x) => s.hands[x].map((c) => c.id));
    for (const id of others) expect(JSON.stringify(priv)).not.toContain(`"${id}"`);
  });
});

describe('Color Clash randomized games', () => {
  const total = (s: CCState) => s.drawPile.length + s.discard.length + Object.values(s.hands).reduce((n, h) => n + h.length, 0);
  for (const players of [2, 3, 6]) {
    for (const seed of [1, 2, 3, 4, 5]) {
      it(`${players} players, seed ${seed}: finishes and conserves cards`, () => {
        const { results } = simulate<CCState>(
          m,
          'color-clash',
          players,
          seed * 31 + players,
          (s, pid) => {
            const priv = m.getPlayerPrivateState(s, pid);
            const cands: unknown[] = [];
            for (const c of priv.playableIds) {
              cands.push({ type: 'play', cardId: c, color: 'moss', callLast: s.hands[pid].length === 2 });
            }
            cands.push({ type: 'draw' }, { type: 'pass' });
            return cands;
          },
          (s) => {
            expect(total(s)).toBe(108);
            const ids = new Set([...s.drawPile, ...s.discard, ...Object.values(s.hands).flat()].map((c) => c.id));
            expect(ids.size).toBe(108);
          },
        );
        expect(results.placements).toHaveLength(players);
        expect(results.placements[0].place).toBe(1);
      });
    }
  }
});
