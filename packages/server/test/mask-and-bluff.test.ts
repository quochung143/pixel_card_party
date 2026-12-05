import { describe, expect, it } from 'vitest';
import type { MBCard, MBMask } from '@pixel/shared';
import { MB_DECK, isTruthful, maskAndBluff as m, type MBState } from '../src/games/mask-and-bluff/engine';
import { P, act, fireTimer, reason, seededRng, simulate } from './helpers';

let n = 500;
const c = (mask: MBMask): MBCard => ({ id: `k${n++}`, mask });

function setup(players = 3) {
  const s = m.initialize(P(players), { maxCracks: 3, turnSeconds: 40 }, seededRng(6));
  s.current = 0;
  s.leaderId = 'p1';
  return s;
}

const total = (s: MBState) => s.stage.length + s.setAside.length + Object.values(s.hands).reduce((k, h) => k + h.length, 0);
const deckSize = Object.values(MB_DECK).reduce((a, b) => a + b, 0);

describe('Mask & Bluff', () => {
  it('deals all 40 cards evenly with leftovers set aside', () => {
    const s = m.initialize(P(6), {}, seededRng(1));
    for (const id of s.order) expect(s.hands[id]).toHaveLength(6);
    expect(s.setAside).toHaveLength(4);
    expect(total(s)).toBe(deckSize);
  });

  it('truthfulness counts jesters as any mask', () => {
    expect(isTruthful([c('fox'), c('jester')], 'fox')).toBe(true);
    expect(isTruthful([c('fox'), c('owl')], 'fox')).toBe(false);
  });

  it('the leader must choose a theme and cannot pass', () => {
    const s = setup();
    const id = s.hands.p1[0].id;
    expect(reason(m, s, 'p1', { type: 'pass' })).toMatch(/lead/);
    expect(reason(m, s, 'p1', { type: 'play', cardIds: [id] })).toMatch(/theme/);
    expect(reason(m, s, 'p1', { type: 'challenge' })).toMatch(/no claim/);
    expect(reason(m, s, 'p1', { type: 'play', cardIds: [] })).toMatch(/1 to 3/);
    expect(reason(m, s, 'p2', { type: 'play', cardIds: [id], theme: 'fox' })).toMatch(/turn/);
  });

  it('catching a bluff makes the bluffer take the pile; challenger leads', () => {
    let s = setup();
    s.hands.p1 = [c('owl'), c('bear'), c('fox')];
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id], theme: 'fox' });
    expect(m.getPublicState(s).openClaim).toMatchObject({ playerId: 'p1', count: 1, theme: 'fox' });
    s = act(m, s, 'p2', { type: 'challenge' });
    expect(s.lastReveal!.truthful).toBe(false);
    expect(s.hands.p1).toHaveLength(3);
    expect(s.cracks.p2).toBe(0);
    expect(s.order[s.current]).toBe('p2');
    expect(s.theme).toBeNull();
  });

  it('a wrong challenge cracks the challenger who takes the pile', () => {
    let s = setup();
    s.hands.p1 = [c('fox'), c('jester'), c('owl')];
    const before = s.hands.p2.length;
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id, s.hands.p1[1].id], theme: 'fox' });
    s = act(m, s, 'p2', { type: 'challenge' });
    expect(s.lastReveal!.truthful).toBe(true);
    expect(s.hands.p2).toHaveLength(before + 2);
    expect(s.cracks.p2).toBe(1);
    expect(s.order[s.current]).toBe('p1');
  });

  it('only the next player may challenge, and only before accepting', () => {
    let s = setup();
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id], theme: 'owl' });
    expect(reason(m, s, 'p3', { type: 'challenge' })).toMatch(/turn/);
    s = act(m, s, 'p2', { type: 'pass' });
    expect(reason(m, s, 'p3', { type: 'challenge' })).toMatch(/no claim/);
  });

  it('when everyone passes the stage is cleared and the last player leads', () => {
    let s = setup();
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id], theme: 'owl' });
    s = act(m, s, 'p2', { type: 'pass' });
    s = act(m, s, 'p3', { type: 'pass' });
    expect(s.theme).toBeNull();
    expect(s.stage).toHaveLength(0);
    expect(s.order[s.current]).toBe('p1');
  });

  it('emptying your hand wins once the claim is accepted', () => {
    let s = setup();
    s.hands.p1 = [c('bear')];
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id], theme: 'fox' });
    expect(m.checkGameOver(s)).toBe(false);
    s = act(m, s, 'p2', { type: 'pass' });
    expect(m.checkGameOver(s)).toBe(true);
    expect(s.winnerId).toBe('p1');
    expect(m.calculateResults(s).placements[0].playerId).toBe('p1');
  });

  it('too many cracks eliminates a player; last one standing wins', () => {
    let s = setup(3);
    s.cracks.p2 = 2;
    s.hands.p1 = [c('fox'), c('fox')];
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id], theme: 'fox' });
    s = act(m, s, 'p2', { type: 'challenge' });
    expect(s.eliminated.p2).toBe(true);
    expect(s.hands.p2).toHaveLength(0);
    expect(m.getPublicState(s).players.find((p) => p.id === 'p2')!.eliminated).toBe(true);
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id], theme: 'fox' });
    expect(s.order[s.current]).toBe('p3'); // eliminated players are skipped
  });

  it('hides other players’ cards and the stage contents', () => {
    let s = setup();
    s = act(m, s, 'p1', { type: 'play', cardIds: [s.hands.p1[0].id], theme: 'owl' });
    const pub = JSON.stringify(m.getPublicState(s));
    for (const card of [...s.stage, ...s.hands.p2, ...s.hands.p3]) expect(pub).not.toContain(`"${card.id}"`);
    expect(JSON.stringify(m.getPlayerPrivateState(s, 'p2'))).not.toContain(`"${s.hands.p3[0].id}"`);
  });

  it('timeout: leader plays a random card, responder passes', () => {
    let s = setup();
    const before = s.hands.p1.length;
    s = fireTimer(m, s);
    expect(s.hands.p1.length).toBe(before - 1);
    s = fireTimer(m, s);
    expect(s.passesInRow).toBe(1);
  });
});

describe('Mask & Bluff randomized games', () => {
  for (const players of [3, 4, 6]) {
    for (const seed of [41, 42, 43, 44]) {
      it(`${players} players seed ${seed}`, () => {
        const { results } = simulate<MBState>(
          m,
          'mask-and-bluff',
          players,
          seed,
          (s, pid, rng) => {
            const hand = s.hands[pid];
            const k = 1 + rng.int(Math.min(3, hand.length));
            const ids = hand.slice(0, k).map((x) => x.id);
            const r = rng.int(4);
            const out: unknown[] = [];
            if (r === 0) out.push({ type: 'challenge' });
            if (r === 1) out.push({ type: 'pass' });
            out.push({ type: 'play', cardIds: ids, theme: s.theme ?? 'fox' });
            out.push({ type: 'pass' });
            return out;
          },
          (s) => expect(total(s)).toBe(deckSize),
        );
        expect(results.placements).toHaveLength(players);
        expect(new Set(results.placements.map((p) => p.playerId)).size).toBe(players);
      });
    }
  }
});
