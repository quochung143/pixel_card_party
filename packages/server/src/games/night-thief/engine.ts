import {
  NT_ATTRS,
  NT_COLORS,
  NT_KINDS,
  NT_ROLE_NAMES,
  NT_THIEVES,
  ntAttr,
  ntItemName,
  packEnabled,
  type GameEventView,
  type NTAction,
  type NTAttr,
  type NTClue,
  type NTFinding,
  type NTItem,
  type NTPhase,
  type NTPrivateState,
  type NTPublicState,
  type NTRole,
} from '@pixel/shared';
import { shuffle, type Rng } from '../rng';
import { SYSTEM, fail, isObj, isStr, ok, type GameModule, type ProcessResult, type Validation } from '../types';

export const NT_ROUNDS = 3;
/** nights that reveal a clue (the last night is investigation and a final vote only) */
export const NT_CLUE_ROUNDS = 2;
const CLUE_SECONDS = 30;

export interface NTState {
  names: Record<string, string>;
  order: string[];
  roles: Record<string, NTRole>;
  items: Record<string, NTItem[]>;
  leadThief: string;
  evidenceId: string | null;
  arrested: Record<string, boolean>;
  left: Record<string, boolean>;
  phase: NTPhase;
  round: number;
  clues: NTClue[];
  clueOptions: NTAttr[];
  watch: boolean;
  tricks: boolean;
  smokeUsed: boolean;
  disguiseUsed: boolean;
  findings: Record<string, NTFinding[]>;
  /** item ids already reported clean to each investigator */
  shown: Record<string, string[]>;
  watchUsed: Record<string, boolean>;
  watchResult: Record<string, { targetId: string; thief: boolean } | null>;
  /** investigations this night: investigator -> target */
  investigations: Record<string, string>;
  /** votes this night: voter -> target (null = no arrest) */
  votes: Record<string, string | null>;
  lastVote: { votes: Record<string, string | null>; arrestedId: string | null } | null;
  winner: 'village' | 'thieves' | null;
  nightSeconds: number;
  voteSeconds: number;
}

type Internal = NTAction | { type: 'timeout' };
interface Ctx {
  s: NTState;
  rng: Rng;
  events: GameEventView[];
  log: string[];
}

const alive = (s: NTState) => s.order.filter((id) => !s.arrested[id] && !s.left[id]);
const isThief = (s: NTState, id: string) => NT_THIEVES.includes(s.roles[id]);
const leadIn = (s: NTState) => !s.arrested[s.leadThief] && !s.left[s.leadThief];
const evidence = (s: NTState) => s.items[s.leadThief].find((i) => i.id === s.evidenceId)!;
const matchesClues = (s: NTState, item: NTItem) => s.clues.every((c) => ntAttr(item, c.attr) === c.value);

function rolesFor(n: number, watch: boolean, rng: Rng): NTRole[] {
  const roles: NTRole[] = ['thief'];
  if (n >= 7) roles.push('accomplice');
  if (watch) roles.push('watchman');
  while (roles.length < n) roles.push('villager');
  return shuffle(roles, rng);
}

function checkWin(c: Ctx): boolean {
  const { s } = c;
  const living = alive(s);
  const thieves = living.filter((id) => isThief(s, id)).length;
  if (thieves === 0) end(c, 'village');
  else if (thieves >= living.length - thieves) end(c, 'thieves');
  return s.phase === 'finished';
}

function end(c: Ctx, winner: 'village' | 'thieves') {
  const { s } = c;
  s.phase = 'finished';
  s.winner = winner;
  c.events.push({ type: 'win', data: { winner } });
  c.log.push(winner === 'village' ? 'The village caught every thief!' : 'The thieves got away!');
  if (s.evidenceId) c.log.push(`The stolen item was ${s.names[s.leadThief]}'s ${ntItemName(evidence(s))}`);
}

function startNight(c: Ctx, round: number) {
  const { s, rng } = c;
  s.round = round;
  s.investigations = {};
  s.votes = {};
  c.events.push({ type: 'night', data: { round } });
  c.log.push(`Night ${round} falls`);
  const open = NT_ATTRS.filter((a) => !s.clues.some((x) => x.attr === a));
  if (round <= NT_CLUE_ROUNDS && open.length) {
    s.clueOptions = shuffle([...open], rng).slice(0, 2);
    s.phase = 'clue';
  } else {
    s.clueOptions = [];
    s.phase = 'investigate';
  }
}

function revealClue(c: Ctx, attr: NTAttr) {
  const { s } = c;
  const value = ntAttr(evidence(s), attr);
  s.clues.push({ attr, value });
  s.clueOptions = [];
  c.events.push({ type: 'clue', data: { attr, value } });
  c.log.push(`Clue: the stolen item is ${value.toUpperCase()}`);
  s.phase = 'investigate';
}

/** an item of the target that is not the stolen one and not yet shown to the investigator */
function investigate(c: Ctx, by: string, target: string) {
  const { s, rng } = c;
  const shown = (s.shown[by] ??= []);
  const pool = s.items[target].filter((i) => i.id !== s.evidenceId && !shown.includes(i.id));
  const item = pool.length ? pool[rng.int(pool.length)] : null;
  if (item) shown.push(item.id);
  (s.findings[by] ??= []).push({ targetId: target, itemId: item?.id ?? null, round: s.round });
  s.investigations[by] = target;
  c.events.push({ type: 'investigate', playerId: by, targetId: target });
}

function maybeEndInvestigations(c: Ctx, force = false) {
  const { s } = c;
  if (!force && alive(s).some((id) => !(id in s.investigations))) return;
  c.log.push('The village wakes up. Time to vote');
  s.phase = 'vote';
}

function maybeResolveVote(c: Ctx, force = false) {
  const { s } = c;
  const living = alive(s);
  if (!force && living.some((id) => !(id in s.votes))) return;
  const votes: Record<string, string | null> = {};
  for (const id of living) votes[id] = s.votes[id] ?? null;
  const tally = new Map<string, number>();
  for (const t of Object.values(votes)) if (t) tally.set(t, (tally.get(t) ?? 0) + 1);
  let arrestedId: string | null = null;
  for (const [t, n] of tally) if (n > living.length / 2) arrestedId = t;
  s.lastVote = { votes, arrestedId };
  c.events.push({ type: 'vote', targetId: arrestedId ?? undefined });
  if (arrestedId) {
    s.arrested[arrestedId] = true;
    const role = s.roles[arrestedId];
    c.log.push(`${s.names[arrestedId]} is arrested... and was ${role === 'villager' ? 'a' : 'the'} ${NT_ROLE_NAMES[role]}!`);
    c.events.push({ type: 'arrest', targetId: arrestedId, data: { thief: isThief(s, arrestedId) } });
    if (checkWin(c)) return;
  } else c.log.push('No majority: nobody is arrested');
  if (s.round >= NT_ROUNDS) end(c, 'thieves');
  else startNight(c, s.round + 1);
}

export const nightThief: GameModule<NTState, Internal, NTPublicState, NTPrivateState> = {
  id: 'night-thief',

  initialize(players, settings, rng) {
    const watch = packEnabled(settings, 'night-thief', 'watch');
    const tricks = packEnabled(settings, 'night-thief', 'tricks');
    let n = 0;
    const pool: NTItem[] = [];
    for (const kind of NT_KINDS) for (const color of NT_COLORS) pool.push({ id: `i${n++}`, kind, color });
    shuffle(pool, rng);
    const roles = rolesFor(players.length, watch, rng);
    const s: NTState = {
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order: players.map((p) => p.id),
      roles: Object.fromEntries(players.map((p, i) => [p.id, roles[i]])),
      items: Object.fromEntries(players.map((p) => [p.id, pool.splice(0, 3)])),
      leadThief: players[roles.indexOf('thief')].id,
      evidenceId: null,
      arrested: Object.fromEntries(players.map((p) => [p.id, false])),
      left: Object.fromEntries(players.map((p) => [p.id, false])),
      phase: 'choose',
      round: 0,
      clues: [],
      clueOptions: [],
      watch,
      tricks,
      smokeUsed: false,
      disguiseUsed: false,
      findings: {},
      shown: {},
      watchUsed: {},
      watchResult: {},
      investigations: {},
      votes: {},
      lastVote: null,
      winner: null,
      nightSeconds: Number(settings.nightSeconds ?? 45),
      voteSeconds: Number(settings.voteSeconds ?? 90),
    };
    return s;
  },

  parseAction(raw) {
    if (!isObj(raw)) return null;
    switch (raw.type) {
      case 'choose':
      case 'disguise':
        return isStr(raw.itemId) ? { type: raw.type, itemId: raw.itemId } : null;
      case 'clue':
        return NT_ATTRS.includes(raw.attr as NTAttr) ? { type: 'clue', attr: raw.attr as NTAttr } : null;
      case 'smoke':
        return { type: 'smoke' };
      case 'investigate':
      case 'watch':
        return isStr(raw.targetId) ? { type: raw.type, targetId: raw.targetId } : null;
      case 'vote':
        return raw.targetId === null || isStr(raw.targetId) ? { type: 'vote', targetId: raw.targetId as string | null } : null;
      default:
        return null;
    }
  },

  validateAction(s, pid, a): Validation {
    if (s.phase === 'finished') return fail('The game is over');
    if (a.type === 'timeout') return pid === SYSTEM ? ok() : fail('Not allowed');
    if (!(pid in s.roles) || s.left[pid]) return fail('You are not in the game');
    if (s.arrested[pid]) return fail('You have been arrested');
    const living = alive(s);
    const otherLiving = (t: string) => t !== pid && living.includes(t);
    switch (a.type) {
      case 'choose':
        if (s.phase !== 'choose' || pid !== s.leadThief) return fail('Only the thief chooses the stolen item');
        return s.items[pid].some((i) => i.id === a.itemId) ? ok() : fail('That is not one of your items');
      case 'clue':
        if (s.phase !== 'clue' || pid !== s.leadThief) return fail('Only the thief picks the clue');
        return s.clueOptions.includes(a.attr) ? ok() : fail('That clue is not on offer');
      case 'smoke':
        if (!s.tricks || s.smokeUsed) return fail('No Smoke Bomb available');
        if (s.phase !== 'clue' || pid !== s.leadThief) return fail('Only the thief can throw it, before the clue');
        return ok();
      case 'disguise': {
        if (!s.tricks || s.disguiseUsed) return fail('No Disguise available');
        if (pid !== s.leadThief || s.phase === 'choose') return fail('Only the thief can use a Disguise');
        const item = s.items[pid].find((i) => i.id === a.itemId);
        if (!item || item.id === s.evidenceId) return fail('Pick another of your items');
        return matchesClues(s, item) ? ok() : fail('That item does not match the clues');
      }
      case 'investigate':
        if (s.phase !== 'investigate') return fail('It is not time to investigate');
        if (pid in s.investigations) return fail('You already acted tonight');
        return otherLiving(a.targetId) ? ok() : fail('Pick another player still in the game');
      case 'watch':
        if (s.roles[pid] !== 'watchman' || s.watchUsed[pid]) return fail('Only the Watchman can do that, once');
        if (s.phase !== 'investigate') return fail('It is not time to investigate');
        if (pid in s.investigations) return fail('You already acted tonight');
        return otherLiving(a.targetId) ? ok() : fail('Pick another player still in the game');
      case 'vote':
        if (s.phase !== 'vote') return fail('It is not time to vote');
        if (pid in s.votes) return fail('You already voted');
        return a.targetId === null || otherLiving(a.targetId) ? ok() : fail('Pick another player still in the game');
    }
  },

  processAction(s, pid, a, rng): ProcessResult<NTState> {
    const c: Ctx = { s, rng, events: [], log: [] };
    switch (a.type) {
      case 'timeout':
        if (s.phase === 'choose') {
          const mine = s.items[s.leadThief];
          s.evidenceId = mine[rng.int(mine.length)].id;
          c.log.push('The thief has struck!');
          startNight(c, 1);
        } else if (s.phase === 'clue') revealClue(c, s.clueOptions[rng.int(s.clueOptions.length)]);
        else if (s.phase === 'investigate') maybeEndInvestigations(c, true);
        else if (s.phase === 'vote') maybeResolveVote(c, true);
        break;
      case 'choose':
        s.evidenceId = a.itemId;
        c.log.push('The thief has struck!');
        startNight(c, 1);
        break;
      case 'clue':
        revealClue(c, a.attr);
        break;
      case 'smoke':
        s.smokeUsed = true;
        s.clueOptions = [];
        s.phase = 'investigate';
        c.events.push({ type: 'smoke' });
        c.log.push('A Smoke Bomb! No clue tonight');
        break;
      case 'disguise':
        s.disguiseUsed = true;
        s.evidenceId = a.itemId;
        c.events.push({ type: 'disguise' });
        c.log.push('The thief used a Disguise: earlier findings may be wrong!');
        break;
      case 'investigate':
        investigate(c, pid, a.targetId);
        maybeEndInvestigations(c);
        break;
      case 'watch':
        s.watchUsed[pid] = true;
        s.watchResult[pid] = { targetId: a.targetId, thief: isThief(s, a.targetId) };
        s.investigations[pid] = a.targetId;
        c.events.push({ type: 'investigate', playerId: pid, targetId: a.targetId });
        maybeEndInvestigations(c);
        break;
      case 'vote':
        s.votes[pid] = a.targetId;
        c.events.push({ type: 'voted', playerId: pid });
        maybeResolveVote(c);
        break;
    }
    return { state: s, events: c.events, log: c.log };
  },

  getPublicState(s): NTPublicState {
    const done = s.phase === 'finished';
    return {
      players: s.order.map((id) => ({
        id,
        items: s.items[id],
        arrested: s.arrested[id],
        left: s.left[id],
        role: done || s.arrested[id] || s.left[id] ? s.roles[id] : null,
        acted: s.phase === 'investigate' ? id in s.investigations : s.phase === 'vote' ? id in s.votes : false,
      })),
      phase: s.phase,
      round: s.round,
      rounds: NT_ROUNDS,
      clues: s.clues,
      clueOptions: s.clueOptions,
      watch: s.watch,
      tricks: s.tricks,
      smokeUsed: s.smokeUsed,
      disguiseUsed: s.disguiseUsed,
      lastVote: s.lastVote,
      winner: s.winner,
      evidenceId: done ? s.evidenceId : null,
    };
  },

  getPlayerPrivateState(s, pid): NTPrivateState {
    const role = s.roles[pid] ?? null;
    const thief = role !== null && NT_THIEVES.includes(role);
    return {
      role,
      partners: thief ? s.order.filter((id) => id !== pid && isThief(s, id)) : [],
      evidenceId: thief ? s.evidenceId : null,
      findings: s.findings[pid] ?? [],
      watchUsed: !!s.watchUsed[pid],
      watchResult: s.watchResult[pid] ?? null,
      investigateId: s.investigations[pid] ?? null,
      voteId: pid in s.votes ? s.votes[pid] : undefined,
    };
  },

  getActivePlayers(s) {
    switch (s.phase) {
      case 'choose':
      case 'clue':
        return leadIn(s) ? [s.leadThief] : [];
      case 'investigate':
        return alive(s).filter((id) => !(id in s.investigations));
      case 'vote':
        return alive(s).filter((id) => !(id in s.votes));
      default:
        return [];
    }
  },

  getTimer(s) {
    if (s.phase === 'finished') return null;
    const key = `${s.phase}-${s.round}`;
    const secs = s.phase === 'investigate' ? s.nightSeconds : s.phase === 'vote' ? s.voteSeconds : leadIn(s) ? CLUE_SECONDS : 1; // the thief left: the system picks at once
    return { delayMs: secs * 1000, actor: SYSTEM, action: { type: 'timeout' }, key };
  },

  removePlayer(s, pid, rng) {
    const c: Ctx = { s, rng, events: [{ type: 'leave', playerId: pid }], log: [`${s.names[pid]} left the game`] };
    if (s.phase === 'finished' || s.left[pid] || !(pid in s.roles)) return { state: s, events: c.events, log: c.log };
    s.left[pid] = true;
    if (!s.arrested[pid]) c.log.push(`${s.names[pid]} was ${s.roles[pid] === 'villager' ? 'a' : 'the'} ${NT_ROLE_NAMES[s.roles[pid]]}`);
    if (!s.evidenceId && pid === s.leadThief) {
      const mine = s.items[pid];
      s.evidenceId = mine[rng.int(mine.length)].id;
    }
    if (checkWin(c)) return { state: s, events: c.events, log: c.log };
    if (s.phase === 'choose' && pid === s.leadThief) startNight(c, 1);
    else if (s.phase === 'investigate') maybeEndInvestigations(c);
    else if (s.phase === 'vote') maybeResolveVote(c);
    return { state: s, events: c.events, log: c.log };
  },

  checkGameOver(s) {
    return s.phase === 'finished';
  },

  calculateResults(s) {
    const won = (id: string) => (s.winner === 'thieves') === isThief(s, id);
    const ranked = [...s.order].sort((a, b) => Number(won(b)) - Number(won(a)));
    return {
      placements: ranked.map((id) => ({
        playerId: id,
        place: won(id) ? 1 : 2,
        score: won(id) ? 1 : 0,
        detail: `${NT_ROLE_NAMES[s.roles[id]]}${s.left[id] ? ' (left)' : s.arrested[id] ? ' (arrested)' : ''}`,
      })),
      summary: s.winner === 'village' ? 'The village caught the thief' : 'The thief got away',
    };
  },
};
