import {
  PL_HAND_SIZE,
  plFill,
  type GameEventView,
  type PLAction,
  type PLAnswer,
  type PLPhase,
  type PLPrivateState,
  type PLPrompt,
  type PLPublicState,
  type PLRoundSummary,
} from '@pixel/shared';
import { PL_ANSWERS, PL_PROMPTS } from '@pixel/shared/punchline-cards';
import { shuffle, type Rng } from '../rng';
import { SYSTEM, fail, isObj, isStr, isStrArray, ok, type GameModule, type ProcessResult, type Validation } from '../types';

/** how long the results stay up before the next round (everyone pressing Next skips it) */
export const PL_RESULTS_SECONDS = 15;
/** below this many players still in the game the match ends */
export const PL_MIN_PLAYERS = 3;

export interface PLSubmission {
  /** anonymous id: reassigned in shuffled order when the vote opens */
  id: string;
  ownerId: string;
  answers: PLAnswer[];
}

export interface PLState {
  names: Record<string, string>;
  order: string[];
  left: Record<string, boolean>;
  scores: Record<string, number>;
  hands: Record<string, PLAnswer[]>;
  answerDeck: PLAnswer[];
  answerDiscard: PLAnswer[];
  /** prompts still to come (top = last) */
  promptDeck: PLPrompt[];
  topic: string;
  phase: PLPhase;
  round: number;
  rounds: number;
  prompt: PLPrompt | null;
  /** this round's answers; in display order once the vote opens */
  submissions: PLSubmission[];
  /** voter -> submission id, at most one per voter */
  votes: Record<string, string>;
  /** results phase: players who pressed Next */
  ready: Record<string, boolean>;
  cancelled: boolean;
  history: PLRoundSummary[];
  submitSeconds: number;
  voteSeconds: number;
}

type Internal = PLAction | { type: 'timeout' };
interface Ctx {
  s: PLState;
  rng: Rng;
  events: GameEventView[];
  log: string[];
}

const inGame = (s: PLState) => s.order.filter((id) => !s.left[id]);
const submissionOf = (s: PLState, pid: string) => s.submissions.find((x) => x.ownerId === pid);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const nameList = (s: PLState, ids: string[]) =>
  ids.length <= 1
    ? (s.names[ids[0]] ?? '')
    : `${ids
        .slice(0, -1)
        .map((id) => s.names[id])
        .join(', ')} and ${s.names[ids[ids.length - 1]]}`;

function promptPool(topic: string): PLPrompt[] {
  const pool = topic === 'all' ? PL_PROMPTS : PL_PROMPTS.filter((p) => p.category === topic);
  return [...(pool.length ? pool : PL_PROMPTS)];
}

function drawAnswer(s: PLState, rng: Rng): PLAnswer | null {
  if (!s.answerDeck.length) {
    if (!s.answerDiscard.length) return null;
    s.answerDeck = shuffle(s.answerDiscard, rng);
    s.answerDiscard = [];
  }
  return s.answerDeck.pop()!;
}

function refill(s: PLState, rng: Rng) {
  for (const id of inGame(s)) {
    while (s.hands[id].length < PL_HAND_SIZE) {
      const card = drawAnswer(s, rng);
      if (!card) break;
      s.hands[id].push(card);
    }
  }
}

function finish(c: Ctx) {
  const { s } = c;
  s.phase = 'finished';
  const top = Math.max(...inGame(s).map((id) => s.scores[id]), 0);
  const winners = inGame(s).filter((id) => s.scores[id] === top);
  c.events.push({ type: 'win', data: { winnerIds: winners } });
  c.log.push(
    winners.length === 1
      ? `${s.names[winners[0]]} wins with ${plural(top, 'point')}!`
      : `${nameList(s, winners)} share the win with ${plural(top, 'point')}!`,
  );
}

/** ends the match when too few players are left; returns true if it did */
function tooFew(c: Ctx) {
  if (c.s.phase === 'finished' || inGame(c.s).length >= PL_MIN_PLAYERS) return c.s.phase === 'finished';
  c.log.push('Not enough players left: the game ends');
  finish(c);
  return true;
}

function startRound(c: Ctx) {
  const { s, rng } = c;
  // the answers played last round leave the game, everyone draws back up to a full hand
  for (const sub of s.submissions) s.answerDiscard.push(...sub.answers);
  s.submissions = [];
  s.votes = {};
  s.ready = {};
  s.cancelled = false;
  refill(s, rng);
  if (s.round >= s.rounds) {
    finish(c);
    return;
  }
  s.round++;
  if (!s.promptDeck.length) s.promptDeck = shuffle(promptPool(s.topic), rng);
  s.prompt = s.promptDeck.pop()!;
  s.phase = 'submit';
  c.events.push({ type: 'round', data: { round: s.round } });
  c.log.push(`Round ${s.round}/${s.rounds}: a new prompt`);
}

/** the answers are locked: fewer than two cancels the round, otherwise they are shuffled for the vote */
function lockSubmissions(c: Ctx, timedOut: boolean) {
  const { s, rng } = c;
  if (s.submissions.length < 2) {
    // nothing to vote on: give the cards back
    for (const sub of s.submissions) if (!s.left[sub.ownerId]) s.hands[sub.ownerId].push(...sub.answers);
    s.submissions = [];
    s.cancelled = true;
    s.phase = 'results';
    s.history.push({ round: s.round, prompt: s.prompt!.text, winnerIds: [], best: null, cancelled: true });
    c.events.push({ type: 'cancel' });
    c.log.push('Not enough answers: the round is cancelled and scores nothing');
    return;
  }
  shuffle(s.submissions, rng);
  s.submissions.forEach((sub, i) => (sub.id = `r${s.round}-${i + 1}`));
  s.phase = 'vote';
  c.events.push({ type: 'locked', data: { count: s.submissions.length } });
  c.log.push(timedOut ? 'Time is up! Vote for the funniest answer' : 'Everyone has answered! Vote for the funniest answer');
}

/** players who still have to vote: everyone in the game with an answer to pick that is not theirs */
function voters(s: PLState) {
  return inGame(s).filter((id) => s.submissions.some((x) => x.ownerId !== id));
}

function resolveVotes(c: Ctx) {
  const { s } = c;
  const tally = new Map<string, number>(s.submissions.map((x) => [x.id, 0]));
  for (const subId of Object.values(s.votes)) tally.set(subId, (tally.get(subId) ?? 0) + 1);
  for (const sub of s.submissions) s.scores[sub.ownerId] += tally.get(sub.id)!;
  const top = Math.max(...tally.values());
  const best = top > 0 ? s.submissions.filter((x) => tally.get(x.id) === top) : [];
  const winnerIds = best.map((x) => x.ownerId);
  s.history.push({
    round: s.round,
    prompt: s.prompt!.text,
    winnerIds,
    best: best[0]
      ? plFill(
          s.prompt!.text,
          best[0].answers.map((a) => a.text),
        )
      : null,
    cancelled: false,
  });
  s.phase = 'results';
  c.events.push({ type: 'reveal', data: { winnerIds } });
  if (!best.length) c.log.push('Nobody got a vote this round');
  else if (best.length === 1) c.log.push(`${s.names[winnerIds[0]]} takes the round with ${plural(top, 'vote')}!`);
  else c.log.push(`${nameList(s, winnerIds)} tie with ${plural(top, 'vote')} each`);
}

function maybeAdvance(c: Ctx) {
  const { s } = c;
  if (s.phase === 'submit' && inGame(s).every((id) => submissionOf(s, id))) lockSubmissions(c, false);
  else if (s.phase === 'vote' && voters(s).every((id) => id in s.votes)) resolveVotes(c);
  else if (s.phase === 'results' && inGame(s).every((id) => s.ready[id])) startRound(c);
}

export const punchline: GameModule<PLState, Internal, PLPublicState, PLPrivateState> = {
  id: 'punchline',

  initialize(players, settings, rng) {
    const topic = typeof settings.topic === 'string' ? settings.topic : 'all';
    const s: PLState = {
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order: players.map((p) => p.id),
      left: Object.fromEntries(players.map((p) => [p.id, false])),
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      hands: Object.fromEntries(players.map((p) => [p.id, []])),
      answerDeck: shuffle([...PL_ANSWERS], rng),
      answerDiscard: [],
      promptDeck: shuffle(promptPool(topic), rng),
      topic,
      phase: 'submit',
      round: 0,
      rounds: Number(settings.rounds ?? 8),
      prompt: null,
      submissions: [],
      votes: {},
      ready: {},
      cancelled: false,
      history: [],
      submitSeconds: Number(settings.submitSeconds ?? 60),
      voteSeconds: Number(settings.voteSeconds ?? 40),
    };
    startRound({ s, rng, events: [], log: [] });
    return s;
  },

  parseAction(raw) {
    if (!isObj(raw)) return null;
    switch (raw.type) {
      case 'submit':
        return isStrArray(raw.cardIds, 3) && raw.cardIds.length > 0 ? { type: 'submit', cardIds: raw.cardIds } : null;
      case 'vote':
        return isStr(raw.submissionId) ? { type: 'vote', submissionId: raw.submissionId } : null;
      case 'next':
        return { type: 'next' };
      default:
        return null;
    }
  },

  validateAction(s, pid, a): Validation {
    if (s.phase === 'finished') return fail('The game is over');
    if (a.type === 'timeout') return pid === SYSTEM ? ok() : fail('Not allowed');
    if (!(pid in s.names) || s.left[pid]) return fail('You are not in the game');
    switch (a.type) {
      case 'submit': {
        if (s.phase !== 'submit') return fail('It is not time to answer');
        if (submissionOf(s, pid)) return fail('You already answered this round');
        const need = s.prompt!.blanks;
        if (a.cardIds.length !== need) return fail(need === 1 ? 'Pick exactly 1 answer card' : `Pick exactly ${need} answer cards`);
        if (new Set(a.cardIds).size !== a.cardIds.length) return fail('Pick different cards');
        return a.cardIds.every((id) => s.hands[pid].some((c) => c.id === id)) ? ok() : fail('You do not have that card');
      }
      case 'vote': {
        if (s.phase !== 'vote') return fail('It is not time to vote');
        if (pid in s.votes) return fail('You already voted this round');
        const sub = s.submissions.find((x) => x.id === a.submissionId);
        if (!sub) return fail('That answer is not in this round');
        if (sub.ownerId === pid) return fail('You cannot vote for your own answer');
        return ok();
      }
      case 'next':
        if (s.phase !== 'results') return fail('The round is not over yet');
        return s.ready[pid] ? fail('You are already ready') : ok();
    }
  },

  processAction(s, pid, a, rng): ProcessResult<PLState> {
    const c: Ctx = { s, rng, events: [], log: [] };
    switch (a.type) {
      case 'timeout':
        if (s.phase === 'submit') lockSubmissions(c, true);
        else if (s.phase === 'vote') resolveVotes(c);
        else if (s.phase === 'results') startRound(c);
        break;
      case 'submit': {
        const hand = s.hands[pid];
        const answers = a.cardIds.map(
          (id) =>
            hand.splice(
              hand.findIndex((x) => x.id === id),
              1,
            )[0],
        );
        s.submissions.push({ id: `${pid}-${s.round}`, ownerId: pid, answers });
        c.events.push({ type: 'submit', playerId: pid });
        maybeAdvance(c);
        break;
      }
      case 'vote':
        s.votes[pid] = a.submissionId;
        c.events.push({ type: 'voted', playerId: pid });
        maybeAdvance(c);
        break;
      case 'next':
        s.ready[pid] = true;
        maybeAdvance(c);
        break;
    }
    return { state: s, events: c.events, log: c.log };
  },

  getPublicState(s): PLPublicState {
    const reveal = s.phase === 'results' || s.phase === 'finished';
    const voting = s.phase === 'vote';
    const tally = (id: string) => Object.values(s.votes).filter((v) => v === id).length;
    return {
      players: s.order.map((id) => ({
        id,
        score: s.scores[id],
        left: s.left[id],
        acted:
          s.phase === 'submit' ? !!submissionOf(s, id) : s.phase === 'vote' ? id in s.votes : s.phase === 'results' ? !!s.ready[id] : false,
      })),
      phase: s.phase,
      round: s.round,
      rounds: s.rounds,
      prompt: s.prompt,
      // while answering, nothing about the answers is public
      submissions:
        voting || reveal
          ? s.submissions.map((x) => ({
              id: x.id,
              answers: x.answers,
              ownerId: reveal ? x.ownerId : null,
              votes: reveal ? tally(x.id) : null,
            }))
          : [],
      cancelled: s.cancelled,
      history: s.history,
    };
  },

  getPlayerPrivateState(s, pid): PLPrivateState {
    return {
      hand: s.hands[pid] ?? [],
      submissionId: submissionOf(s, pid)?.id ?? null,
      voteId: s.votes[pid] ?? null,
    };
  },

  getActivePlayers(s) {
    switch (s.phase) {
      case 'submit':
        return inGame(s).filter((id) => !submissionOf(s, id));
      case 'vote':
        return voters(s).filter((id) => !(id in s.votes));
      case 'results':
        return inGame(s).filter((id) => !s.ready[id]);
      default:
        return [];
    }
  },

  getTimer(s) {
    if (s.phase === 'finished') return null;
    const secs = s.phase === 'submit' ? s.submitSeconds : s.phase === 'vote' ? s.voteSeconds : PL_RESULTS_SECONDS;
    return { delayMs: secs * 1000, actor: SYSTEM, action: { type: 'timeout' }, key: `${s.phase}-${s.round}` };
  },

  removePlayer(s, pid, rng) {
    const c: Ctx = { s, rng, events: [{ type: 'leave', playerId: pid }], log: [`${s.names[pid]} left the game`] };
    if (s.phase === 'finished' || s.left[pid] || !(pid in s.names)) return { state: s, events: c.events, log: c.log };
    s.left[pid] = true;
    // an answer already submitted stays in the round; the rest of the hand leaves the game
    s.answerDiscard.push(...s.hands[pid]);
    s.hands[pid] = [];
    if (!tooFew(c)) maybeAdvance(c);
    return { state: s, events: c.events, log: c.log };
  },

  checkGameOver(s) {
    return s.phase === 'finished';
  },

  calculateResults(s) {
    // players still at the table first, by score; equal scores share the place
    const ranked = [...s.order].sort((a, b) => Number(s.left[a]) - Number(s.left[b]) || s.scores[b] - s.scores[a]);
    const placeOf = (i: number): number =>
      i > 0 && !s.left[ranked[i]] && s.scores[ranked[i]] === s.scores[ranked[i - 1]] && !s.left[ranked[i - 1]] ? placeOf(i - 1) : i + 1;
    const top = ranked.filter((id) => !s.left[id] && s.scores[id] === s.scores[ranked[0]]);
    return {
      placements: ranked.map((id, i) => ({
        playerId: id,
        place: placeOf(i),
        score: s.scores[id],
        detail: `${plural(s.scores[id], 'point')}${s.left[id] ? ' (left)' : ''}`,
      })),
      summary: top.length === 1 ? `${s.names[top[0]]} was the funniest at the table` : `${nameList(s, top)} share the crown`,
    };
  },
};
