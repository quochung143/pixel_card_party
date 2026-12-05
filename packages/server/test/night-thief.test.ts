import { describe, expect, it } from 'vitest';
import { CARD_LIBRARY, EXPANSIONS, GAME_CATALOG, NT_THIEVES, ntAttr } from '@pixel/shared';
import { NT_ROUNDS, nightThief as m, type NTState } from '../src/games/night-thief/engine';
import { P, act, fireTimer, reason, seededRng, simulate } from './helpers';

function setup(players = 5, settings: Record<string, unknown> = {}) {
  const s = m.initialize(P(players), { nightSeconds: 45, voteSeconds: 90, ...settings } as never, seededRng(9));
  return s;
}
const thief = (s: NTState) => s.leadThief;
const villagers = (s: NTState) => s.order.filter((id) => !NT_THIEVES.includes(s.roles[id]));

/** the thief picks their first item, then clue / investigations / votes as given */
function toInvestigate(s: NTState) {
  s = act(m, s, thief(s), { type: 'choose', itemId: s.items[thief(s)][0].id });
  if (s.phase === 'clue') s = act(m, s, thief(s), { type: 'clue', attr: s.clueOptions[0] });
  return s;
}
function everyone(s: NTState, action: (id: string) => unknown) {
  for (const id of s.order.filter((x) => !s.arrested[x] && !s.left[x])) s = act(m, s, id, action(id));
  return s;
}
const someoneElse = (s: NTState, id: string) => s.order.find((x) => x !== id && !s.arrested[x])!;

describe('Night Thief', () => {
  it('deals 3 unique items each and the right roles', () => {
    for (const n of [4, 6, 7, 8]) {
      const s = setup(n, { expWatch: true });
      const ids = Object.values(s.items)
        .flat()
        .map((i) => `${i.kind}-${i.color}`);
      expect(new Set(ids).size).toBe(n * 3);
      const roles = Object.values(s.roles);
      expect(roles.filter((r) => r === 'thief')).toHaveLength(1);
      expect(roles.filter((r) => r === 'accomplice')).toHaveLength(n >= 7 ? 1 : 0);
      expect(roles.filter((r) => r === 'watchman')).toHaveLength(1);
    }
  });

  it('catalog, packs and library line up', () => {
    expect(GAME_CATALOG['night-thief'].settings.map((x) => x.key)).toEqual(
      expect.arrayContaining(EXPANSIONS['night-thief'].map((p) => p.settingKey)),
    );
    expect(CARD_LIBRARY['night-thief'].map((c) => c.pack)).toEqual(expect.arrayContaining(['base', 'watch', 'tricks']));
  });

  it('hides roles, the stolen item and findings from other players', () => {
    let s = toInvestigate(setup());
    const v = villagers(s)[0];
    const pub = JSON.stringify(m.getPublicState(s));
    expect(pub).not.toContain('"thief"');
    expect(m.getPublicState(s).evidenceId).toBeNull();
    expect(m.getPlayerPrivateState(s, v).evidenceId).toBeNull();
    expect(m.getPlayerPrivateState(s, thief(s)).evidenceId).toBe(s.evidenceId);
    s = act(m, s, v, { type: 'investigate', targetId: someoneElse(s, v) });
    expect(m.getPlayerPrivateState(s, v).findings).toHaveLength(1);
    expect(m.getPlayerPrivateState(s, thief(s)).findings).toHaveLength(0);
  });

  it('only the thief chooses; clues are true facts about the stolen item', () => {
    let s = setup();
    const v = villagers(s)[0];
    expect(reason(m, s, v, { type: 'choose', itemId: s.items[v][0].id })).toMatch(/Only the thief/);
    expect(reason(m, s, thief(s), { type: 'choose', itemId: s.items[v][0].id })).toMatch(/not one of your/);
    s = act(m, s, thief(s), { type: 'choose', itemId: s.items[thief(s)][1].id });
    expect(s.phase).toBe('clue');
    expect(s.clueOptions).toHaveLength(2);
    s = act(m, s, thief(s), { type: 'clue', attr: s.clueOptions[1] });
    const item = s.items[thief(s)][1];
    expect(s.clues[0].value).toBe(ntAttr(item, s.clues[0].attr));
  });

  it('an investigation never reports the stolen item as clean', () => {
    for (let k = 0; k < 20; k++) {
      let s = toInvestigate(setup());
      const v = villagers(s)[0];
      s = act(m, s, v, { type: 'investigate', targetId: thief(s) }, seededRng(k));
      const f = s.findings[v][0];
      expect(f.itemId).not.toBe(s.evidenceId);
      expect(s.items[thief(s)].some((i) => i.id === f.itemId)).toBe(true);
    }
  });

  it('a majority arrests; arresting the thief wins for the village', () => {
    let s = toInvestigate(setup());
    s = everyone(s, (id) => ({ type: 'investigate', targetId: someoneElse(s, id) }));
    expect(s.phase).toBe('vote');
    const t = thief(s);
    s = everyone(s, (id) => ({ type: 'vote', targetId: id === t ? someoneElse(s, t) : t }));
    expect(s.arrested[t]).toBe(true);
    expect(s.winner).toBe('village');
    const r = m.calculateResults(s);
    expect(r.placements.find((p) => p.playerId === t)!.place).toBe(2);
    expect(m.getPublicState(s).evidenceId).toBe(s.evidenceId);
  });

  it('no majority means no arrest; the thief wins after night 3', () => {
    let s = toInvestigate(setup());
    for (let night = 1; night <= NT_ROUNDS; night++) {
      if (s.phase === 'clue') s = act(m, s, thief(s), { type: 'clue', attr: s.clueOptions[0] });
      s = everyone(s, (id) => ({ type: 'investigate', targetId: someoneElse(s, id) }));
      s = everyone(s, () => ({ type: 'vote', targetId: null }));
    }
    expect(s.clues).toHaveLength(2);
    expect(s.winner).toBe('thieves');
  });

  it('arresting villagers until the thieves are even ends the game', () => {
    let s = toInvestigate(setup(4));
    const [a, b] = villagers(s);
    s = everyone(s, (id) => ({ type: 'investigate', targetId: someoneElse(s, id) }));
    s = everyone(s, (id) => ({ type: 'vote', targetId: id === a ? b : a }));
    expect(s.arrested[a]).toBe(true);
    expect(s.phase).toBe('clue');
    s = act(m, s, thief(s), { type: 'clue', attr: s.clueOptions[0] });
    s = everyone(s, (id) => ({ type: 'investigate', targetId: someoneElse(s, id) }));
    s = everyone(s, (id) => ({ type: 'vote', targetId: id === b ? thief(s) : b }));
    expect(s.winner).toBe('thieves');
  });

  it('timeouts: random stolen item and clue, missing votes count as nobody', () => {
    let s = setup();
    s = fireTimer(m, s);
    expect(s.evidenceId).not.toBeNull();
    s = fireTimer(m, s);
    expect(s.clues).toHaveLength(1);
    s = fireTimer(m, s);
    expect(s.phase).toBe('vote');
    s = fireTimer(m, s);
    expect(s.lastVote?.arrestedId).toBeNull();
    expect(s.round).toBe(2);
  });

  it('simultaneous phases share one timer key', () => {
    let s = toInvestigate(setup());
    const key = m.getTimer(s)!.key;
    const v = villagers(s)[0];
    s = act(m, s, v, { type: 'investigate', targetId: someoneElse(s, v) });
    expect(m.getTimer(s)!.key).toBe(key);
    expect(m.getActivePlayers(s)).not.toContain(v);
  });

  it('Watchman learns the truth once', () => {
    let s = toInvestigate(setup(5, { expWatch: true }));
    const w = s.order.find((id) => s.roles[id] === 'watchman')!;
    expect(
      reason(
        m,
        s,
        villagers(s).find((x) => x !== w)!,
        { type: 'watch', targetId: w },
      ),
    ).toMatch(/Watchman/);
    s = act(m, s, w, { type: 'watch', targetId: thief(s) });
    expect(m.getPlayerPrivateState(s, w).watchResult).toEqual({ targetId: thief(s), thief: true });
    expect(reason(m, s, w, { type: 'watch', targetId: thief(s) })).toMatch(/once/);
  });

  it('Dirty Tricks: Smoke Bomb skips the clue; Disguise needs a matching item', () => {
    let s = setup(5, { expTricks: true });
    s = act(m, s, thief(s), { type: 'choose', itemId: s.items[thief(s)][0].id });
    s = act(m, s, thief(s), { type: 'smoke' });
    expect(s.clues).toHaveLength(0);
    expect(s.phase).toBe('investigate');
    expect(reason(m, s, thief(s), { type: 'smoke' })).toMatch(/No Smoke/);
    const other = s.items[thief(s)][1];
    expect(reason(m, s, villagers(s)[0], { type: 'disguise', itemId: other.id })).toMatch(/Only the thief/);
    s = act(m, s, thief(s), { type: 'disguise', itemId: other.id });
    expect(s.evidenceId).toBe(other.id);
    // with a clue out, the new item must match it
    s = setup(5, { expTricks: true });
    s = toInvestigate(s);
    const bad = s.items[thief(s)].find((i) => i.id !== s.evidenceId && ntAttr(i, s.clues[0].attr) !== s.clues[0].value);
    if (bad) expect(reason(m, s, thief(s), { type: 'disguise', itemId: bad.id })).toMatch(/match/);
  });

  it('a leaving thief ends the game for the village', () => {
    const s = toInvestigate(setup());
    const r = m.removePlayer(structuredClone(s), thief(s), seededRng(1)).state;
    expect(r.winner).toBe('village');
  });
});

describe('Night Thief randomized games', () => {
  for (const players of [4, 6, 8]) {
    for (const [seed, settings] of [
      [71, {}],
      [72, { expWatch: true, expTricks: true }],
    ] as const) {
      it(`${players} players seed ${seed}`, () => {
        const { results } = simulate<NTState>(
          m,
          'night-thief',
          players,
          seed,
          (s, pid, rng) => {
            const others = s.order.filter((id) => id !== pid && !s.arrested[id] && !s.left[id]);
            const target = others[rng.int(others.length)];
            const mine = s.items[pid];
            return [
              { type: 'choose', itemId: mine[rng.int(3)].id },
              { type: rng.int(3) === 0 ? 'smoke' : 'clue', attr: s.clueOptions[rng.int(2)] },
              { type: 'clue', attr: s.clueOptions[0] },
              { type: 'disguise', itemId: mine[rng.int(3)].id },
              { type: rng.int(4) === 0 ? 'watch' : 'investigate', targetId: target },
              { type: 'investigate', targetId: target },
              { type: 'vote', targetId: rng.int(3) === 0 ? null : target },
            ];
          },
          (s) => {
            if (s.evidenceId) expect(s.items[s.leadThief].some((i) => i.id === s.evidenceId)).toBe(true);
          },
          settings,
        );
        expect(results.placements).toHaveLength(players);
        expect(results.placements.some((p) => p.place === 1)).toBe(true);
      });
    }
  }
});
