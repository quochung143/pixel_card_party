import { describe, expect, it } from 'vitest';
import type { FFCard, FFKind } from '@pixel/shared';
import {
  FF_POOL,
  EXTRA_EXTINGUISHERS,
  HOT_AT,
  METER_MAX,
  fuseFrenzy as m,
  meterLevel,
  type FFState,
} from '../src/games/fuse-frenzy/engine';
import { P, act, fireTimer, reason, seededRng, simulate } from './helpers';

let n = 1000;
const c = (kind: FFKind): FFCard => ({ id: `t${n++}`, kind });

function setup(players = 3, seed = 1) {
  const s = m.initialize(P(players), { handSize: 7, turnSeconds: 40 }, seededRng(seed));
  s.current = 0;
  return s;
}

const poolSize = Object.values(FF_POOL).reduce((a, b) => a + b!, 0);
const totalCards = (s: FFState) =>
  s.deck.length + s.discard.length + Object.values(s.hands).reduce((k, h) => k + h.length, 0) + (s.pendingBomb ? 1 : 0);

describe('Fuse Frenzy setup', () => {
  it('gives each player an extinguisher and puts players-1 bombs in the deck', () => {
    const s = m.initialize(P(4), { handSize: 7 }, seededRng(3));
    for (const id of s.order) {
      expect(s.hands[id]).toHaveLength(8);
      expect(s.hands[id].some((x) => x.kind === 'extinguisher')).toBe(true);
    }
    expect(s.deck.filter((x) => x.kind === 'bomb')).toHaveLength(3);
    expect(totalCards(s)).toBe(poolSize + 4 + EXTRA_EXTINGUISHERS + 3);
  });
});

describe('Fuse Frenzy rules', () => {
  it('drawing ends the turn and raises the fuse meter', () => {
    let s = setup();
    s.deck.push(c('gear'));
    const meter = s.meter;
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.order[s.current]).toBe('p2');
    expect(s.meter).toBe(meter + 1);
    expect(s.lastDrawn.p1?.kind).toBe('gear');
  });

  it('a bomb without an extinguisher eliminates the player', () => {
    let s = setup();
    s.hands.p1 = [c('gear')];
    s.deck.push(c('bomb'));
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.alive.p1).toBe(false);
    expect(s.order[s.current]).toBe('p2');
  });

  it('a bomb with an extinguisher must be hidden back; HOT limits the position', () => {
    let s = setup();
    s.hands.p1 = [c('extinguisher')];
    s.deck.push(c('bomb'));
    s.meter = HOT_AT - 1; // the draw makes it HOT
    s = act(m, s, 'p1', { type: 'draw' });
    expect(s.phase).toBe('defusing');
    expect(reason(m, s, 'p1', { type: 'draw' })).toMatch(/hide/i);
    const max = Math.floor(s.deck.length / 2);
    expect(m.getPlayerPrivateState(s, 'p1').defuse).toEqual({ minPosition: 0, maxPosition: max });
    expect(reason(m, s, 'p1', { type: 'defuse', position: max + 1 })).toMatch(/cannot hide/);
    s = act(m, s, 'p1', { type: 'defuse', position: 0 });
    expect(s.deck[s.deck.length - 1].kind).toBe('bomb');
    expect(s.order[s.current]).toBe('p2');
    expect(s.alive.p1).toBe(true);
  });

  it('hot potato passes 2 turns (stacking) and heats the fuse by 2', () => {
    let s = setup();
    s.hands.p1.push(c('hotpotato'));
    const hp = s.hands.p1[s.hands.p1.length - 1].id;
    const meter = s.meter;
    s = act(m, s, 'p1', { type: 'play', cardId: hp });
    expect(s.order[s.current]).toBe('p2');
    expect(s.turnsRemaining).toBe(2);
    expect(s.meter).toBe(meter + 2);
    s.hands.p2.push(c('hotpotato'));
    s = act(m, s, 'p2', { type: 'play', cardId: s.hands.p2[s.hands.p2.length - 1].id });
    expect(s.order[s.current]).toBe('p3');
    expect(s.turnsRemaining).toBe(3);
  });

  it('dodge ends one turn without drawing', () => {
    let s = setup();
    s.hands.p1.push(c('dodge'));
    const deck = s.deck.length;
    s = act(m, s, 'p1', { type: 'play', cardId: s.hands.p1[s.hands.p1.length - 1].id });
    expect(s.deck.length).toBe(deck);
    expect(s.order[s.current]).toBe('p2');
  });

  it('peek reveals the top 3 cards only to the player', () => {
    let s = setup();
    s.hands.p1.push(c('peek'));
    s = act(m, s, 'p1', { type: 'play', cardId: s.hands.p1[s.hands.p1.length - 1].id });
    const top3 = s.deck
      .slice(-3)
      .reverse()
      .map((x) => x.id);
    expect(m.getPlayerPrivateState(s, 'p1').peek!.map((x) => x.id)).toEqual(top3);
    expect(m.getPlayerPrivateState(s, 'p2').peek).toBeNull();
    expect(JSON.stringify(m.getPublicState(s))).not.toContain(top3[0]);
  });

  it('coolant lowers the meter; reaching max triggers a flare that moves bombs to the top half', () => {
    let s = setup();
    s.hands.p1.push(c('coolant'));
    s.meter = 5;
    s = act(m, s, 'p1', { type: 'play', cardId: s.hands.p1[s.hands.p1.length - 1].id });
    expect(s.meter).toBe(2);

    let t = setup(3, 7);
    t.meter = METER_MAX - 1;
    t.deck.unshift(c('bomb'), c('bomb')); // bombs at the bottom
    t.deck.push(c('gear'));
    t = act(m, t, 'p1', { type: 'draw' });
    expect(t.meter).toBe(4);
    const half = Math.floor(t.deck.length / 2);
    t.deck.forEach((card, i) => {
      if (card.kind === 'bomb') expect(t.deck.length - 1 - i).toBeLessThanOrEqual(half);
    });
  });

  it('pair combo steals a random card; triple combo takes a named card', () => {
    let s = setup();
    s.hands.p1 = [c('gear'), c('gear'), c('wire'), c('wire'), c('wire')];
    s.hands.p2 = [c('coolant')];
    const [g1, g2, w1, w2, w3] = s.hands.p1.map((x) => x.id);
    expect(reason(m, s, 'p1', { type: 'combo', cardIds: [g1, w1], targetId: 'p2' })).toMatch(/match/);
    expect(reason(m, s, 'p1', { type: 'combo', cardIds: [g1, g2], targetId: 'p1' })).toMatch(/another/);
    s = act(m, s, 'p1', { type: 'combo', cardIds: [g1, g2], targetId: 'p2' });
    expect(s.hands.p2).toHaveLength(0);
    expect(s.hands.p1.some((x) => x.kind === 'coolant')).toBe(true);
    s.hands.p3 = [c('dodge'), c('peek')];
    expect(reason(m, s, 'p1', { type: 'combo', cardIds: [w1, w2, w3], targetId: 'p3' })).toMatch(/Name/);
    s = act(m, s, 'p1', { type: 'combo', cardIds: [w1, w2, w3], targetId: 'p3', namedKind: 'peek' });
    expect(s.hands.p3.map((x) => x.kind)).toEqual(['dodge']);
  });

  it('cannot play scrap, bombs or extinguishers alone', () => {
    const s = setup();
    s.hands.p1 = [c('gear'), c('extinguisher')];
    expect(reason(m, s, 'p1', { type: 'play', cardId: s.hands.p1[0].id })).toMatch(/cannot be played/);
    expect(reason(m, s, 'p1', { type: 'play', cardId: s.hands.p1[1].id })).toMatch(/cannot be played/);
  });

  it('timeout forces a draw; last player standing wins', () => {
    let s = setup(2);
    s.hands.p1 = [];
    s.deck.push(c('bomb'));
    s = fireTimer(m, s);
    expect(m.checkGameOver(s)).toBe(true);
    expect(s.winnerId).toBe('p2');
    expect(m.calculateResults(s).placements.map((p) => p.playerId)).toEqual(['p2', 'p1']);
  });

  it('meter levels', () => {
    expect(meterLevel(0)).toBe('calm');
    expect(meterLevel(5)).toBe('warm');
    expect(meterLevel(8)).toBe('hot');
    expect(meterLevel(10)).toBe('critical');
  });
});

describe('Fuse Frenzy randomized games', () => {
  for (const players of [2, 3, 5]) {
    for (const seed of [11, 12, 13, 14]) {
      it(`${players} players seed ${seed}`, () => {
        let expected = -1;
        const { results } = simulate<FFState>(
          m,
          'fuse-frenzy',
          players,
          seed,
          (s, pid, rng) => {
            const priv = m.getPlayerPrivateState(s, pid);
            if (priv.defuse) return [{ type: 'defuse', position: rng.int(priv.defuse.maxPosition + 1) }];
            const out: unknown[] = [];
            const others = s.order.filter((x) => x !== pid && s.alive[x]);
            for (const card of priv.hand) {
              if (rng.int(3) === 0) out.push({ type: 'play', cardId: card.id });
              const same = priv.hand.filter((x) => x.kind === card.kind);
              if (same.length >= 2 && rng.int(2) === 0)
                out.push({ type: 'combo', cardIds: same.slice(0, 2).map((x) => x.id), targetId: others[0] });
            }
            out.push({ type: 'draw' });
            return out;
          },
          (s) => {
            if (expected < 0) expected = totalCards(s);
            expect(totalCards(s)).toBe(expected);
            expect(s.meter).toBeGreaterThanOrEqual(0);
            expect(s.meter).toBeLessThanOrEqual(METER_MAX);
            if (s.phase !== 'finished') {
              expect(s.deck.filter((x) => x.kind === 'bomb').length + (s.pendingBomb ? 1 : 0)).toBe(
                s.order.filter((x) => s.alive[x]).length - 1,
              );
            }
          },
        );
        expect(results.placements).toHaveLength(players);
      });
    }
  }
});
