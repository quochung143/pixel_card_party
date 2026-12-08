import { describe, expect, it } from 'vitest';
import { CARD_LIBRARY, GAME_CATALOG, PL_CATEGORIES, PL_HAND_SIZE, plFill, type PLPrompt } from '@pixel/shared';
import { PL_ANSWERS, PL_PROMPTS, parsePunchlineCards } from '@pixel/shared/punchline-cards';
import { punchline as m, type PLState } from '../src/games/punchline/engine';
import { P, act, fireTimer, reason, seededRng, simulate } from './helpers';

function setup(players = 4, settings: Record<string, unknown> = {}) {
  return m.initialize(P(players), { rounds: 3, submitSeconds: 60, voteSeconds: 40, topic: 'all', ...settings } as never, seededRng(7));
}
/** a one-blank prompt, so every test answers with a single card */
function single(s: PLState) {
  s.prompt = PL_PROMPTS.find((p) => p.blanks === 1)!;
  return s;
}
const answer = (s: PLState, pid: string) => ({ type: 'submit', cardIds: [s.hands[pid][0].id] });
function allAnswer(s: PLState, ids = s.order.filter((id) => !s.left[id])) {
  for (const id of ids) s = act(m, s, id, answer(s, id));
  return s;
}
const subOf = (s: PLState, pid: string) => s.submissions.find((x) => x.ownerId === pid)!;

describe('Punchline content pack', () => {
  it('loads 200 prompts in 20 topics and 1049 answers with unique ids', () => {
    expect(PL_PROMPTS).toHaveLength(200);
    expect(PL_ANSWERS).toHaveLength(1049);
    expect(new Set([...PL_PROMPTS, ...PL_ANSWERS].map((c) => c.id)).size).toBe(1249);
    for (const c of PL_CATEGORIES) expect(PL_PROMPTS.filter((p) => p.category === c.id)).toHaveLength(10);
    expect(PL_PROMPTS.every((p) => p.blanks === p.text.split('____').length - 1)).toBe(true);
  });

  it('rejects a broken pack', () => {
    const topics = { cards: [{ id: 'T1', category: 'Kinh dị hài', text: 'No blank here', blank_count: 1 }] };
    const answers = { cards: [{ id: 'T1', text: 'dup id' }] };
    expect(() => parsePunchlineCards(topics, answers)).toThrow(/blank_count[\s\S]*duplicate id/);
    expect(() => parsePunchlineCards({}, answers)).toThrow(/cards/);
  });

  it('fills the blanks in order', () => {
    expect(plFill('Ném ____ vào ____.', ['A', 'B'])).toBe('Ném A vào B.');
    expect(plFill('Ném ____ vào ____.', ['A'])).toBe('Ném A vào ____.');
  });

  it('is in the catalog and the library', () => {
    expect(GAME_CATALOG.punchline.minPlayers).toBe(3);
    expect(GAME_CATALOG.punchline.maxPlayers).toBe(10);
    expect(CARD_LIBRARY.punchline.map((c) => c.id)).toEqual(['prompt', 'answer']);
  });
});

describe('Punchline', () => {
  it('deals 7 answer cards each and opens round 1 with a prompt', () => {
    const s = setup(5);
    expect(s.round).toBe(1);
    expect(s.phase).toBe('submit');
    for (const id of s.order) expect(s.hands[id]).toHaveLength(PL_HAND_SIZE);
    expect(
      new Set(
        Object.values(s.hands)
          .flat()
          .map((c) => c.id),
      ).size,
    ).toBe(35);
    expect(m.getPublicState(s).submissions).toEqual([]);
  });

  it('only one answer per round, with exactly as many cards as blanks', () => {
    const s = single(setup());
    expect(reason(m, s, 'p1', { type: 'submit', cardIds: [s.hands.p1[0].id, s.hands.p1[1].id] })).toMatch(/exactly 1/);
    expect(reason(m, s, 'p1', { type: 'submit', cardIds: [s.hands.p2[0].id] })).toMatch(/do not have/);
    const t = act(m, s, 'p1', answer(s, 'p1'));
    expect(t.hands.p1).toHaveLength(PL_HAND_SIZE - 1);
    expect(reason(m, t, 'p1', answer(t, 'p1'))).toMatch(/already answered/);
    // a double prompt takes two different cards
    const d = setup();
    d.prompt = PL_PROMPTS.find((p) => p.blanks === 2)!;
    expect(reason(m, d, 'p1', { type: 'submit', cardIds: [d.hands.p1[0].id, d.hands.p1[0].id] })).toMatch(/different/);
    const e = act(m, d, 'p1', { type: 'submit', cardIds: [d.hands.p1[0].id, d.hands.p1[1].id] });
    expect(subOf(e, 'p1').answers).toHaveLength(2);
  });

  it('opens an anonymous, shuffled vote once everyone has answered', () => {
    const s = allAnswer(single(setup()));
    expect(s.phase).toBe('vote');
    const pub = m.getPublicState(s);
    expect(pub.submissions).toHaveLength(4);
    expect(pub.submissions.every((x) => x.ownerId === null && x.votes === null)).toBe(true);
    // the ids do not give the author away
    expect(pub.submissions.every((x) => /^r1-\d$/.test(x.id))).toBe(true);
    expect(JSON.stringify(pub)).not.toMatch(/"ownerId":"p/);
    expect(m.getPlayerPrivateState(s, 'p2').submissionId).toBe(subOf(s, 'p2').id);
  });

  it('server-side vote checks: not your own, one per round, only this round', () => {
    const s = allAnswer(single(setup()));
    expect(reason(m, s, 'p1', { type: 'vote', submissionId: subOf(s, 'p1').id })).toMatch(/own answer/);
    expect(reason(m, s, 'p1', { type: 'vote', submissionId: 'r9-1' })).toMatch(/not in this round/);
    const t = act(m, s, 'p1', { type: 'vote', submissionId: subOf(s, 'p2').id });
    expect(reason(m, t, 'p1', { type: 'vote', submissionId: subOf(s, 'p3').id })).toMatch(/already voted/);
    expect(reason(m, s, 'p1', { type: 'submit', cardIds: [s.hands.p1[0].id] })).toMatch(/not time/);
    expect(reason(m, s, 'stranger', { type: 'vote', submissionId: subOf(s, 'p2').id })).toMatch(/not in the game/);
  });

  it('every vote is a point for the author; ties keep their votes', () => {
    let s = allAnswer(single(setup()));
    const vote = (voter: string, owner: string) => (s = act(m, s, voter, { type: 'vote', submissionId: subOf(s, owner).id }));
    vote('p1', 'p2');
    vote('p2', 'p1');
    vote('p3', 'p2');
    vote('p4', 'p1');
    expect(s.phase).toBe('results');
    expect(s.scores).toEqual({ p1: 2, p2: 2, p3: 0, p4: 0 });
    const pub = m.getPublicState(s);
    expect(pub.submissions.find((x) => x.ownerId === 'p1')?.votes).toBe(2);
    expect(pub.history[0].winnerIds.sort()).toEqual(['p1', 'p2']);
  });

  it('the timer locks the answers that are in, and a round with fewer than two is cancelled', () => {
    let s = single(setup());
    s = act(m, s, 'p1', answer(s, 'p1'));
    s = act(m, s, 'p2', answer(s, 'p2'));
    s = fireTimer(m, s);
    expect(s.phase).toBe('vote');
    expect(s.submissions).toHaveLength(2);
    // p3 and p4 did not answer but still vote; p1 and p2 can only pick each other
    expect(m.getActivePlayers(s).sort()).toEqual(['p1', 'p2', 'p3', 'p4']);
    s = fireTimer(m, s); // nobody voted
    expect(s.phase).toBe('results');
    expect(Object.values(s.scores).every((n) => n === 0)).toBe(true);

    let c = single(setup());
    c = act(m, c, 'p1', answer(c, 'p1'));
    c = fireTimer(m, c);
    expect(c.phase).toBe('results');
    expect(c.cancelled).toBe(true);
    expect(c.hands.p1).toHaveLength(PL_HAND_SIZE); // the card came back
    expect(c.history[0].cancelled).toBe(true);
  });

  it('after the results everyone draws back up and the next round starts (Next or timer)', () => {
    let s = allAnswer(single(setup()));
    for (const id of s.order) s = act(m, s, id, { type: 'vote', submissionId: s.submissions.find((x) => x.ownerId !== id)!.id });
    expect(s.phase).toBe('results');
    for (const id of ['p1', 'p2', 'p3']) s = act(m, s, id, { type: 'next' });
    expect(s.phase).toBe('results');
    s = act(m, s, 'p4', { type: 'next' });
    expect(s.round).toBe(2);
    expect(s.phase).toBe('submit');
    for (const id of s.order) expect(s.hands[id]).toHaveLength(PL_HAND_SIZE);
  });

  it('ends after the last round; equal scores share the place', () => {
    let s = setup(3, { rounds: 3 });
    for (let r = 0; r < 3; r++) {
      single(s);
      s = allAnswer(s);
      s = fireTimer(m, s); // no votes
      s = fireTimer(m, s);
    }
    expect(s.phase).toBe('finished');
    expect(m.checkGameOver(s)).toBe(true);
    const res = m.calculateResults(s);
    expect(res.placements.map((p) => p.place)).toEqual([1, 1, 1]);
  });

  it('a player who leaves keeps their answer in the vote; under 3 players the game ends', () => {
    let s = single(setup(4));
    s = act(m, s, 'p1', answer(s, 'p1'));
    s = m.removePlayer(structuredClone(s), 'p1', seededRng(3)).state;
    expect(s.phase).toBe('submit');
    s = allAnswer(s);
    expect(s.phase).toBe('vote');
    expect(s.submissions.some((x) => x.ownerId === 'p1')).toBe(true);
    s = act(m, s, 'p2', { type: 'vote', submissionId: subOf(s, 'p1').id });
    expect(reason(m, s, 'p1', { type: 'vote', submissionId: subOf(s, 'p2').id })).toMatch(/not in the game/);
    s = m.removePlayer(structuredClone(s), 'p2', seededRng(3)).state;
    expect(s.phase).toBe('finished');
    const res = m.calculateResults(s);
    expect(res.placements.slice(-2).every((p) => p.detail.includes('left'))).toBe(true);
  });

  it('the topic setting keeps prompts to one category', () => {
    let s = setup(3, { topic: 'horror', rounds: 12 });
    const seen: PLPrompt[] = [];
    while (s.phase !== 'finished') {
      if (s.phase === 'submit') seen.push(s.prompt!);
      s = fireTimer(m, s);
    }
    expect(seen).toHaveLength(12); // 10 horror prompts, then they come around again
    expect(seen.every((p) => p.category === 'horror')).toBe(true);
  });

  for (const seed of [31, 32, 33]) {
    it(`randomized game, seed ${seed}`, () => {
      const { results, state } = simulate<PLState>(
        m,
        'punchline',
        3 + (seed % 5),
        seed,
        (s, pid) => {
          const hand = s.hands[pid];
          return [
            { type: 'submit', cardIds: hand.slice(0, s.prompt?.blanks ?? 1).map((c) => c.id) },
            ...s.submissions.map((x) => ({ type: 'vote', submissionId: x.id })),
            { type: 'next' },
          ];
        },
        (s) => {
          // every point comes from a vote: the total never beats the number of votes cast
          const votes = s.history.length;
          expect(Object.values(s.scores).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(votes * s.order.length);
        },
        { rounds: 4 },
      );
      expect(state.phase).toBe('finished');
      expect(results.placements).toHaveLength(3 + (seed % 5));
    });
  }
});
