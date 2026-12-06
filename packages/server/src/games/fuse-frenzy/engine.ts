import {
  FF_CARD_INFO,
  FF_NEEDS_CARDS,
  FF_NO_ECHO,
  FF_PLAYABLE,
  FF_REWIRE_DEPTH,
  FF_SALVAGE_DEPTH,
  FF_SCRAP,
  FF_TARGETED,
  FF_TIMEBOMB_TICKS,
  packEnabled,
  type FFAction,
  type FFCard,
  type FFKind,
  type FFMeterLevel,
  type FFPrivateState,
  type FFPublicState,
  type FFScrap,
  type GameEventView,
} from '@pixel/shared';
import { shuffle, type Rng } from '../rng';
import {
  SYSTEM,
  fail,
  isInt,
  isObj,
  isStr,
  isStrArray,
  nextIndex,
  ok,
  type GameModule,
  type ProcessResult,
  type Validation,
} from '../types';

export const METER_MAX = 10;
export const HOT_AT = 7;
export const FLARE_RESET = 4;

/** Card counts for the action/scrap pool (configurable + testable). */
export const FF_POOL: Partial<Record<FFKind, number>> = {
  dodge: 4,
  hotpotato: 4,
  shuffle: 4,
  peek: 5,
  bottom: 4,
  coolant: 3,
  gear: 4,
  spring: 4,
  wire: 4,
  bolt: 4,
  battery: 4,
};
export const EXTRA_EXTINGUISHERS = 2;

/** extra cards shuffled into the pool by each expansion pack */
export const FF_PACKS: Record<string, Partial<Record<FFKind, number>>> = {
  keg: { aimedpotato: 3, swapends: 3 },
  toolbox: { pickpocket: 3, scanner: 3 },
  circuit: { fullstop: 3, turnaround: 3, floodlight: 3 },
  sabotage: { blackout: 3, scatter: 3, spotlight: 3, roundup: 1 },
  yard: { rewire: 3, salvage: 3, recycle: 2, junk: 4, core: 1 },
  timer: { timebomb: 2, cutter: 3, echo: 3, jam: 2 },
  daredevil: { vest: 1, blindfold: 2, pileup: 3, overtime: 2 },
};
/** cards that never start in a hand: they are shuffled into the deck after dealing */
const DECK_ONLY: FFKind[] = ['core', 'timebomb'];
export const SCATTER_COUNT = 2;
export const FLOODLIGHT_DEPTH = 3;
export const SCAN_DEPTH = 5;

export interface FFState {
  names: Record<string, string>;
  order: string[];
  alive: Record<string, boolean>;
  eliminated: string[];
  hands: Record<string, FFCard[]>;
  /** top of deck = last element */
  deck: FFCard[];
  discard: FFCard[];
  current: number;
  /** 1 = seat order, -1 = reversed */
  direction: 1 | -1;
  /** ids of the cards a Floodlight showed (top first); shown while they are still the top cards */
  revealedIds: string[];
  turnsRemaining: number;
  meter: number;
  phase: 'playing' | 'defusing' | 'choosing' | 'finished';
  /** a Pixel Bomb or Unstable Core waiting to be put back in the deck */
  pendingBomb: FFCard | null;
  /** the Unstable Core is face up in the deck: drawing it now knocks you out */
  coreArmed: boolean;
  /** card ids in each hand that a Spotlight showed to everyone */
  marked: Record<string, string[]>;
  /** players who cannot play cards on their next turn */
  blackedOut: Record<string, boolean>;
  /** Rewire / Salvage in progress: the shown card ids, top first */
  choice: { kind: 'rewire' | 'salvage'; ids: string[] } | null;
  /** Time Bombs ticking in front of each player */
  timebombs: Record<string, { card: FFCard; ticks: number }[]>;
  /** Pixel Bombs each player keeps in front of them thanks to a Blast Vest */
  held: Record<string, FFCard[]>;
  /** the jammed card id in each hand (until the end of that player's next turn) */
  jammed: Record<string, string | null>;
  /** blindfolded players cannot see their hand */
  blind: Record<string, boolean>;
  /** the last action card played, for Echo */
  lastAction: FFKind | null;
  peek: Record<string, FFCard[] | null>;
  scan: Record<string, { depth: number; bombs: number } | null>;
  lastDrawn: Record<string, FFCard | null>;
  winnerId: string | null;
  turnSeconds: number;
}

type Internal = FFAction | { type: 'timeout'; playerId: string };

export function meterLevel(m: number): FFMeterLevel {
  if (m >= METER_MAX) return 'critical';
  if (m >= HOT_AT) return 'hot';
  if (m >= 4) return 'warm';
  return 'calm';
}

const cur = (s: FFState) => s.order[s.current];
const aliveIds = (s: FFState) => s.order.filter((id) => s.alive[id]);
const DANGER: FFKind[] = ['bomb', 'core', 'timebomb'];

/** fills in fields that games started before the Countdown / Daredevil packs do not have */
function ensure(s: FFState) {
  s.timebombs ??= {};
  s.held ??= {};
  s.jammed ??= {};
  s.blind ??= {};
  s.lastAction ??= null;
  for (const id of s.order) {
    s.timebombs[id] ??= [];
    s.held[id] ??= [];
    s.jammed[id] ??= null;
    s.blind[id] ??= false;
  }
  return s;
}

/** takes the first usable (not jammed) card of the given kinds out of the hand */
function takeSaver(s: FFState, pid: string, kinds: FFKind[]): FFCard | null {
  for (const k of kinds) {
    const i = s.hands[pid].findIndex((c) => c.kind === k && c.id !== s.jammed[pid]);
    if (i >= 0) return s.hands[pid].splice(i, 1)[0];
  }
  return null;
}

const vests = (s: FFState, pid: string) => s.hands[pid].filter((c) => c.kind === 'vest').length;

export function defuseRange(s: FFState) {
  // the Unstable Core goes back anywhere; Pixel Bombs follow the Fuse Meter
  if (s.pendingBomb?.kind === 'core') return { minPosition: 0, maxPosition: s.deck.length };
  return { minPosition: 0, maxPosition: s.meter >= HOT_AT ? Math.floor(s.deck.length / 2) : s.deck.length };
}

/** insert card so that `position` cards lie above it (0 = top) */
function insertAt(s: FFState, card: FFCard, position: number) {
  s.deck.splice(s.deck.length - position, 0, card);
}

function nextAlive(s: FFState) {
  let i = s.current;
  for (let k = 0; k < s.order.length; k++) {
    i = nextIndex(i, s.order.length, s.direction ?? 1);
    if (s.alive[s.order[i]]) return i;
  }
  return s.current;
}

function clearPeeks(s: FFState) {
  for (const id of s.order) {
    s.peek[id] = null;
    s.scan[id] = null;
  }
}

function passTurnTo(s: FFState, idx: number, turns: number) {
  // a Blackout lasts until the end of the blacked-out player's turn
  const prev = cur(s);
  if (s.order[idx] !== prev) {
    if (s.blackedOut) s.blackedOut[prev] = false;
    // a Jam also lasts until the end of the jammed player's turn
    if (s.jammed) s.jammed[prev] = null;
  }
  s.current = idx;
  s.turnsRemaining = turns;
  clearPeeks(s);
}

function endOneTurn(s: FFState) {
  s.turnsRemaining--;
  if (s.turnsRemaining <= 0) passTurnTo(s, nextAlive(s), 1);
  else clearPeeks(s);
}

function maybeFlare(s: FFState, rng: Rng, events: GameEventView[], log: string[]) {
  if (s.meter < METER_MAX) return;
  const bombs = s.deck.filter((c) => c.kind === 'bomb');
  s.deck = s.deck.filter((c) => c.kind !== 'bomb');
  for (const b of bombs) insertAt(s, b, rng.int(Math.floor(s.deck.length / 2) + 1));
  s.meter = FLARE_RESET;
  clearPeeks(s);
  events.push({ type: 'flare', data: { bombs: bombs.length } });
  log.push(`The fuse FLARES! ${bombs.length} bomb${bombs.length === 1 ? '' : 's'} jumped toward the top of the deck`);
}

function eliminate(s: FFState, pid: string) {
  s.alive[pid] = false;
  s.eliminated.push(pid);
  s.discard.push(...s.hands[pid], ...(s.held?.[pid] ?? []), ...(s.timebombs?.[pid] ?? []).map((t) => t.card));
  s.hands[pid] = [];
  if (s.held) s.held[pid] = [];
  if (s.timebombs) s.timebombs[pid] = [];
  if (s.blind) s.blind[pid] = false;
  if (s.jammed) s.jammed[pid] = null;
  const left = aliveIds(s);
  if (left.length <= 1) {
    s.phase = 'finished';
    s.winnerId = left[0] ?? null;
  }
}

/** the player is out; the game may end, otherwise the turn passes if it was theirs */
function blowUp(s: FFState, pid: string, rng: Rng, events: GameEventView[], log: string[]) {
  const wasCurrent = cur(s) === pid;
  events.push({ type: 'explode', playerId: pid });
  eliminate(s, pid);
  if (s.phase === 'finished') {
    log.push(`${s.names[s.winnerId!]} is the last one standing!`);
    events.push({ type: 'win', playerId: s.winnerId! });
    return;
  }
  if (wasCurrent) passTurnTo(s, nextAlive(s), 1);
  maybeFlare(s, rng, events, log);
}

/** a Time Bomb is cut: it leaves the game and a Pixel Bomb is hidden at random in its place */
function replaceTimebomb(s: FFState, card: FFCard, rng: Rng) {
  s.discard.push(card);
  insertAt(s, { id: `${card.id}b`, kind: 'bomb' }, rng.int(s.deck.length + 1));
  clearPeeks(s);
}

/** after a draw: every Time Bomb in front of the player ticks. Returns true if the player blew up */
function tick(s: FFState, pid: string, rng: Rng, events: GameEventView[], log: string[]): boolean {
  const list = s.timebombs[pid];
  if (!list.length) return false;
  for (const t of list) t.ticks--;
  let due: number;
  while ((due = list.findIndex((t) => t.ticks <= 0)) >= 0) {
    const tb = list.splice(due, 1)[0];
    const cutter = takeSaver(s, pid, ['cutter']);
    if (cutter) {
      s.discard.push(cutter);
      replaceTimebomb(s, tb.card, rng);
      events.push({ type: 'cut', playerId: pid });
      log.push(`${s.names[pid]}'s Time Bomb hit zero - a Wire Cutter disarmed it just in time!`);
      continue;
    }
    s.discard.push(tb.card);
    log.push(`${s.names[pid]}'s Time Bomb went off! ${s.names[pid]} is out`);
    blowUp(s, pid, rng, events, log);
    return true;
  }
  if (list.length) events.push({ type: 'tick', playerId: pid, data: { left: Math.min(...list.map((t) => t.ticks)) } });
  return false;
}

/** a player who lost a Blast Vest while keeping a bomb: the bomb goes off (an Extinguisher or Wire Cutter still saves them) */
function checkVest(s: FFState, pid: string, rng: Rng, events: GameEventView[], log: string[]) {
  const held = s.held[pid];
  while (s.alive[pid] && held.length > vests(s, pid)) {
    const bomb = held.pop()!;
    events.push({ type: 'bomb', playerId: pid });
    const saver = takeSaver(s, pid, ['extinguisher', 'cutter']);
    if (saver) {
      s.discard.push(saver);
      insertAt(s, bomb, rng.int(s.deck.length + 1));
      clearPeeks(s);
      events.push({ type: 'defused', playerId: pid });
      log.push(`${s.names[pid]} lost the Blast Vest! A ${FF_CARD_INFO[saver.kind].name} saved them and the bomb went back into the deck`);
      continue;
    }
    s.discard.push(bomb);
    log.push(`${s.names[pid]} lost the Blast Vest... BOOM! ${s.names[pid]} is out`);
    blowUp(s, pid, rng, events, log);
  }
}

/** puts a pending bomb or core back at `position` (0 = top) and ends one turn */
function hidePending(s: FFState, position: number, rng: Rng, events: GameEventView[], log: string[]) {
  const card = s.pendingBomb!;
  const pid = cur(s);
  insertAt(s, card, position);
  if (card.kind === 'core') s.coreArmed = true;
  s.pendingBomb = null;
  s.phase = 'playing';
  if (tick(s, pid, rng, events, log)) return;
  endOneTurn(s);
  maybeFlare(s, rng, events, log);
}

function resolveDraw(s: FFState, pid: string, card: FFCard, rng: Rng, events: GameEventView[], log: string[]) {
  const name = s.names[pid];
  s.meter = Math.min(METER_MAX, s.meter + 1);
  if (card.kind === 'core') {
    if (s.coreArmed) {
      s.coreArmed = false;
      s.discard.push(card);
      log.push(`${name} drew the Unstable Core face up... BOOM! ${name} is out`);
      blowUp(s, pid, rng, events, log);
      return;
    }
    s.phase = 'defusing';
    s.pendingBomb = card;
    events.push({ type: 'core', playerId: pid });
    log.push(`${name} drew the Unstable Core and must put it back face up`);
    return;
  }
  if (card.kind === 'timebomb') {
    s.timebombs[pid].push({ card, ticks: FF_TIMEBOMB_TICKS });
    events.push({ type: 'timebomb', playerId: pid });
    log.push(`${name} drew a Time Bomb! It goes off after ${FF_TIMEBOMB_TICKS} more draws`);
    endOneTurn(s);
    maybeFlare(s, rng, events, log);
    return;
  }
  if (card.kind === 'bomb') {
    events.push({ type: 'bomb', playerId: pid });
    if (vests(s, pid) > s.held[pid].length) {
      s.held[pid].push(card);
      events.push({ type: 'vest', playerId: pid });
      log.push(`${name} drew a Pixel Bomb and kept it under the Blast Vest`);
      if (tick(s, pid, rng, events, log)) return;
      endOneTurn(s);
      maybeFlare(s, rng, events, log);
      return;
    }
    const saver = takeSaver(s, pid, ['extinguisher', 'cutter']);
    if (saver) {
      s.discard.push(saver);
      s.phase = 'defusing';
      s.pendingBomb = card;
      events.push({ type: 'defused', playerId: pid });
      log.push(`${name} drew a Pixel Bomb and used ${saver.kind === 'cutter' ? 'a Wire Cutter' : 'an Extinguisher'}!`);
      return;
    }
    s.discard.push(card);
    log.push(`${name} drew a Pixel Bomb... BOOM! ${name} is out`);
    blowUp(s, pid, rng, events, log);
    return;
  }
  s.hands[pid].push(card);
  s.lastDrawn[pid] = card;
  events.push({ type: 'draw', playerId: pid });
  log.push(`${name} drew a card`);
  if (s.blind[pid]) {
    s.blind[pid] = false;
    events.push({ type: 'unblind', playerId: pid });
    log.push(`${name} can see their hand again`);
  }
  if (tick(s, pid, rng, events, log)) return;
  endOneTurn(s);
  maybeFlare(s, rng, events, log);
}

/** how many cards lie above the armed Unstable Core, or null */
function coreFromTop(s: FFState): number | null {
  if (!s.coreArmed) return null;
  const i = s.deck.findIndex((c) => c.kind === 'core');
  return i < 0 ? null : s.deck.length - 1 - i;
}

/** Rewire: put the shown cards back with `ids[0]` on top */
function arrange(s: FFState, pid: string, ids: string[], log: string[]) {
  const k = ids.length;
  const removed = s.deck.splice(s.deck.length - k, k);
  const byId = new Map(removed.map((c) => [c.id, c]));
  s.deck.push(...[...ids].reverse().map((id) => byId.get(id)!));
  s.peek[pid] = ids.map((id) => byId.get(id)!);
  s.choice = null;
  s.phase = 'playing';
  log.push(`${s.names[pid]} rewired the top of the deck`);
}

/** Salvage: take one shown card into the hand, then shuffle the deck */
function salvage(s: FFState, pid: string, cardId: string, rng: Rng, log: string[]) {
  const i = s.deck.findIndex((c) => c.id === cardId);
  const card = s.deck.splice(i, 1)[0];
  s.hands[pid].push(card);
  s.lastDrawn[pid] = card;
  shuffle(s.deck, rng);
  clearPeeks(s);
  s.choice = null;
  s.phase = 'playing';
  log.push(`${s.names[pid]} salvaged a card and shuffled the deck`);
}

/** the Floodlight cards, as long as they are still the top of the deck in the same order */
function revealed(s: FFState): FFCard[] | null {
  const ids = s.revealedIds ?? [];
  if (!ids.length) return null;
  const top = s.deck.slice(-ids.length).reverse();
  return top.length === ids.length && top.every((c, i) => c.id === ids[i]) ? top : null;
}

/** why `pid` cannot play `card` (aimed at `targetId`), or null if they can */
function checkPlay(s: FFState, pid: string, card: FFCard, targetId?: string): string | null {
  if (!FF_PLAYABLE.includes(card.kind)) return `${FF_CARD_INFO[card.kind].name} cannot be played on its own`;
  if (card.id === s.jammed[pid]) return 'That card is jammed';
  const kind = card.kind === 'echo' ? s.lastAction : card.kind;
  if (card.kind === 'echo' && (!kind || FF_NO_ECHO.includes(kind))) return 'There is nothing to mimic yet';
  if (!kind) return 'There is nothing to mimic yet';
  if (kind === 'cutter' && !s.timebombs[pid].length) return 'No Time Bomb is ticking in front of you';
  if (['bottom', 'swapends', 'rewire', 'salvage'].includes(kind) && s.deck.length === 0) return 'The deck is empty';
  if (FF_TARGETED.includes(kind)) {
    if (!targetId || targetId === pid || !s.alive[targetId]) return 'Pick another living player';
    if (FF_NEEDS_CARDS.includes(kind) && s.hands[targetId].length === 0) return 'That player has no cards';
    if (kind === 'spotlight' && s.hands[targetId].every((c) => s.marked[targetId]?.includes(c.id)))
      return 'Every card of that player is already in the spotlight';
  }
  return null;
}

/** plays a card from the hand of `pid` (already checked); an Echo plays as the last action card */
function playCard(s: FFState, pid: string, card: FFCard, targetId: string | undefined, rng: Rng, events: GameEventView[], log: string[]) {
  const name = (id: string) => s.names[id];
  const hand = s.hands[pid];
  hand.splice(hand.indexOf(card), 1);
  s.discard.push(card);
  events.push({ type: 'play', playerId: pid, data: { card } });
  const kind = card.kind === 'echo' ? s.lastAction! : card.kind;
  const cardName = FF_CARD_INFO[kind].name;
  if (card.kind === 'echo') {
    events.push({ type: 'echo', playerId: pid, data: { kind } });
    log.push(`${name(pid)} played Mimic, copying ${cardName}`);
  }
  if (kind !== 'cutter') s.lastAction = kind;
  switch (kind) {
    case 'dodge':
      log.push(`${name(pid)} played Dodge`);
      endOneTurn(s);
      break;
    case 'hotpotato': {
      const carry = s.turnsRemaining > 1 ? s.turnsRemaining - 1 : 0;
      const next = nextAlive(s);
      s.meter = Math.min(METER_MAX, s.meter + 2);
      log.push(`${name(pid)} tossed a Hot Potato! ${name(s.order[next])} must take ${carry + 2} turns`);
      events.push({ type: 'attack', playerId: pid, targetId: s.order[next] });
      passTurnTo(s, next, carry + 2);
      maybeFlare(s, rng, events, log);
      break;
    }
    case 'shuffle':
      shuffle(s.deck, rng);
      clearPeeks(s);
      events.push({ type: 'shuffle' });
      log.push(`${name(pid)} shuffled the deck`);
      break;
    case 'peek':
      s.peek[pid] = s.deck.slice(-3).reverse();
      log.push(`${name(pid)} peeked at the top of the deck`);
      break;
    case 'coolant':
      s.meter = Math.max(0, s.meter - 3);
      log.push(`${name(pid)} cooled the fuse down`);
      events.push({ type: 'cool' });
      break;
    case 'bottom':
      log.push(`${name(pid)} drew from the bottom`);
      resolveDraw(s, pid, s.deck.shift()!, rng, events, log);
      break;
    case 'aimedpotato': {
      const carry = s.turnsRemaining > 1 ? s.turnsRemaining - 1 : 0;
      const t = s.order.indexOf(targetId!);
      s.meter = Math.min(METER_MAX, s.meter + 2);
      log.push(`${name(pid)} aimed a Hot Potato at ${name(targetId!)}! They must take ${carry + 2} turns`);
      events.push({ type: 'attack', playerId: pid, targetId: targetId });
      passTurnTo(s, t, carry + 2);
      maybeFlare(s, rng, events, log);
      break;
    }
    case 'swapends': {
      const last = s.deck.length - 1;
      [s.deck[0], s.deck[last]] = [s.deck[last], s.deck[0]];
      clearPeeks(s);
      events.push({ type: 'swapends', playerId: pid });
      log.push(`${name(pid)} swapped the top and bottom cards of the deck`);
      break;
    }
    case 'pickpocket': {
      const target = s.hands[targetId!];
      const stolen = target.splice(rng.int(target.length), 1)[0];
      s.hands[pid].push(stolen);
      s.lastDrawn[pid] = stolen;
      events.push({ type: 'steal', playerId: pid, targetId: targetId });
      log.push(`${name(pid)} picked ${name(targetId!)}'s pocket`);
      checkVest(s, targetId!, rng, events, log);
      break;
    }
    case 'fullstop':
      log.push(
        s.turnsRemaining > 1 ? `${name(pid)} played Full Stop and skipped all ${s.turnsRemaining} turns` : `${name(pid)} played Full Stop`,
      );
      events.push({ type: 'fullstop', playerId: pid, data: { turns: s.turnsRemaining } });
      s.turnsRemaining = 1;
      endOneTurn(s);
      break;
    case 'turnaround':
      s.direction = s.direction === 1 ? -1 : 1;
      events.push({ type: 'reverse', playerId: pid, data: { direction: s.direction } });
      log.push(`${name(pid)} played Turnaround: the turn order is reversed`);
      endOneTurn(s);
      break;
    case 'floodlight': {
      const top = s.deck.slice(-FLOODLIGHT_DEPTH).reverse();
      s.revealedIds = top.map((c) => c.id);
      events.push({ type: 'floodlight', playerId: pid, data: { cards: top } });
      log.push(`${name(pid)} lit a Floodlight: everyone sees the top of the deck`);
      break;
    }
    case 'blackout': {
      const t = targetId!;
      s.blackedOut[t] = true;
      events.push({ type: 'blackout', playerId: pid, targetId: t });
      log.push(`${name(pid)} blacked out ${name(t)}: no cards on their next turn`);
      break;
    }
    case 'scatter': {
      const t = targetId!;
      const lost: FFCard[] = [];
      for (let i = 0; i < SCATTER_COUNT && s.hands[t].length; i++) lost.push(s.hands[t].splice(rng.int(s.hands[t].length), 1)[0]);
      // keep the Scatter on top of the discard pile
      s.discard.splice(s.discard.length - 1, 0, ...lost);
      events.push({ type: 'scatter', playerId: pid, targetId: t, data: { count: lost.length } });
      log.push(`${name(pid)} scattered ${name(t)}'s hand: ${lost.map((c) => FF_CARD_INFO[c.kind].name).join(', ')} discarded`);
      checkVest(s, t, rng, events, log);
      break;
    }
    case 'spotlight': {
      const t = targetId!;
      const hidden = s.hands[t].filter((c) => !s.marked[t].includes(c.id));
      const shown = hidden[rng.int(hidden.length)];
      s.marked[t].push(shown.id);
      events.push({ type: 'spotlight', playerId: pid, targetId: t, data: { card: shown } });
      log.push(`${name(pid)} put ${name(t)} in the Spotlight: they hold ${FF_CARD_INFO[shown.kind].name}`);
      break;
    }
    case 'roundup': {
      const bombs = s.deck.filter((c) => c.kind === 'bomb');
      s.deck = [
        ...shuffle(
          s.deck.filter((c) => c.kind !== 'bomb'),
          rng,
        ),
        ...bombs,
      ];
      clearPeeks(s);
      events.push({ type: 'roundup', playerId: pid, data: { bombs: bombs.length } });
      log.push(`${name(pid)} played Roundup: ${bombs.length} bomb${bombs.length === 1 ? '' : 's'} on top of the deck`);
      endOneTurn(s);
      break;
    }
    case 'rewire':
      s.choice = {
        kind: 'rewire',
        ids: s.deck
          .slice(-FF_REWIRE_DEPTH)
          .reverse()
          .map((c) => c.id),
      };
      s.phase = 'choosing';
      log.push(`${name(pid)} is rewiring the top of the deck`);
      break;
    case 'salvage': {
      const top = s.deck.slice(-FF_SALVAGE_DEPTH).reverse();
      if (top.every((c) => DANGER.includes(c.kind))) {
        shuffle(s.deck, rng);
        clearPeeks(s);
        log.push(`${name(pid)} found nothing to salvage and shuffled the deck`);
        break;
      }
      s.choice = { kind: 'salvage', ids: top.map((c) => c.id) };
      s.phase = 'choosing';
      log.push(`${name(pid)} is searching the top of the deck`);
      break;
    }
    case 'recycle': {
      let count = 0;
      for (const id of aliveIds(s)) {
        const h = s.hands[id];
        if (!h.length) continue;
        s.deck.push(h.splice(rng.int(h.length), 1)[0]);
        count++;
      }
      shuffle(s.deck, rng);
      clearPeeks(s);
      events.push({ type: 'shuffle' });
      log.push(`${name(pid)} played Recycle: ${count} card${count === 1 ? '' : 's'} went back into the deck`);
      for (const id of aliveIds(s)) checkVest(s, id, rng, events, log);
      break;
    }
    case 'scanner': {
      const top = s.deck.slice(-SCAN_DEPTH);
      s.scan[pid] = { depth: top.length, bombs: top.filter((c) => c.kind === 'bomb' || c.kind === 'timebomb').length };
      log.push(`${name(pid)} scanned the top of the deck`);
      break;
    }
    case 'cutter': {
      const list = s.timebombs[pid];
      const tb = list.splice(list.indexOf(list.reduce((m, t) => (t.ticks < m.ticks ? t : m))), 1)[0];
      replaceTimebomb(s, tb.card, rng);
      events.push({ type: 'cut', playerId: pid });
      log.push(`${name(pid)} cut the wires of a Time Bomb! A Pixel Bomb was hidden in the deck instead`);
      break;
    }
    case 'jam': {
      const t = targetId!;
      const h = s.hands[t];
      s.jammed[t] = h[rng.int(h.length)].id;
      events.push({ type: 'jam', playerId: pid, targetId: t });
      log.push(`${name(pid)} jammed one of ${name(t)}'s cards`);
      break;
    }
    case 'blindfold': {
      const t = targetId!;
      s.blind[t] = true;
      events.push({ type: 'blindfold', playerId: pid, targetId: t });
      log.push(`${name(pid)} blindfolded ${name(t)}: they cannot see their hand until they draw a safe card`);
      break;
    }
    case 'pileup': {
      const carry = s.turnsRemaining > 1 ? s.turnsRemaining - 1 : 0;
      const next = nextAlive(s);
      s.meter = Math.min(METER_MAX, s.meter + 3);
      log.push(`${name(pid)} started a Pile-Up! ${name(s.order[next])} must take ${carry + 3} turns`);
      events.push({ type: 'pileup', playerId: pid, targetId: s.order[next] });
      passTurnTo(s, next, carry + 3);
      maybeFlare(s, rng, events, log);
      break;
    }
    case 'overtime':
      s.turnsRemaining += 2;
      s.meter = Math.max(0, s.meter - 2);
      events.push({ type: 'overtime', playerId: pid });
      log.push(`${name(pid)} works Overtime: ${s.turnsRemaining} turns to go`);
      break;
    default:
      log.push(`${name(pid)} played ${cardName}`);
  }
}

/** blindfolded: a random card is turned face up and used if it can be (random target); otherwise it is wasted */
function blindPlay(s: FFState, pid: string, rng: Rng, events: GameEventView[], log: string[]) {
  const hand = s.hands[pid];
  const card = hand[rng.int(hand.length)];
  const kind = card.kind === 'echo' ? s.lastAction : card.kind;
  log.push(`${s.names[pid]} played a card blind: ${FF_CARD_INFO[card.kind].name}`);
  const others = shuffle(
    aliveIds(s).filter((id) => id !== pid),
    rng,
  );
  const targetId = kind && FF_TARGETED.includes(kind) ? others.find((t) => !checkPlay(s, pid, card, t)) : undefined;
  if (!checkPlay(s, pid, card, targetId)) {
    playCard(s, pid, card, targetId, rng, events, log);
    return;
  }
  hand.splice(hand.indexOf(card), 1);
  s.discard.push(card);
  events.push({ type: 'play', playerId: pid, data: { card } });
  events.push({ type: 'fizzle', playerId: pid });
  log.push(`${s.names[pid]}'s ${FF_CARD_INFO[card.kind].name} did nothing`);
}

export const fuseFrenzy: GameModule<FFState, Internal, FFPublicState, FFPrivateState> = {
  id: 'fuse-frenzy',

  initialize(players, settings, rng) {
    const handSize = Number(settings.handSize ?? 7);
    let n = 0;
    const mk = (kind: FFKind): FFCard => ({ id: `f${n++}`, kind });
    const pool: FFCard[] = [];
    const counts: Partial<Record<FFKind, number>> = { ...FF_POOL };
    for (const [pack, extra] of Object.entries(FF_PACKS)) if (packEnabled(settings, 'fuse-frenzy', pack)) Object.assign(counts, extra);
    const deckOnly: FFCard[] = [];
    for (const [kind, count] of Object.entries(counts))
      for (let i = 0; i < count!; i++) (DECK_ONLY.includes(kind as FFKind) ? deckOnly : pool).push(mk(kind as FFKind));
    shuffle(pool, rng);
    const s: FFState = {
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order: players.map((p) => p.id),
      alive: Object.fromEntries(players.map((p) => [p.id, true])),
      eliminated: [],
      hands: {},
      deck: [],
      discard: [],
      current: rng.int(players.length),
      direction: 1,
      revealedIds: [],
      coreArmed: false,
      marked: Object.fromEntries(players.map((p) => [p.id, []])),
      blackedOut: Object.fromEntries(players.map((p) => [p.id, false])),
      choice: null,
      timebombs: Object.fromEntries(players.map((p) => [p.id, []])),
      held: Object.fromEntries(players.map((p) => [p.id, []])),
      jammed: Object.fromEntries(players.map((p) => [p.id, null])),
      blind: Object.fromEntries(players.map((p) => [p.id, false])),
      lastAction: null,
      turnsRemaining: 1,
      meter: 1,
      phase: 'playing',
      pendingBomb: null,
      peek: Object.fromEntries(players.map((p) => [p.id, null])),
      scan: Object.fromEntries(players.map((p) => [p.id, null])),
      lastDrawn: Object.fromEntries(players.map((p) => [p.id, null])),
      winnerId: null,
      turnSeconds: Number(settings.turnSeconds ?? 40),
    };
    for (const p of players) s.hands[p.id] = [mk('extinguisher'), ...pool.splice(0, handSize)];
    s.deck = [...pool, ...deckOnly];
    for (let i = 0; i < EXTRA_EXTINGUISHERS; i++) s.deck.push(mk('extinguisher'));
    for (let i = 0; i < players.length - 1; i++) s.deck.push(mk('bomb'));
    shuffle(s.deck, rng);
    return s;
  },

  parseAction(raw) {
    if (!isObj(raw)) return null;
    switch (raw.type) {
      case 'play':
        if (!isStr(raw.cardId) || (raw.targetId !== undefined && !isStr(raw.targetId))) return null;
        return { type: 'play', cardId: raw.cardId, targetId: raw.targetId as string | undefined };
      case 'combo':
        if (!isStrArray(raw.cardIds, 3) || !isStr(raw.targetId)) return null;
        if (raw.namedKind !== undefined && !(typeof raw.namedKind === 'string' && raw.namedKind in FF_CARD_INFO)) return null;
        return { type: 'combo', cardIds: raw.cardIds, targetId: raw.targetId, namedKind: raw.namedKind as FFKind };
      case 'draw':
        return { type: 'draw' };
      case 'defuse':
        return isInt(raw.position) ? { type: 'defuse', position: raw.position } : null;
      case 'arrange':
        return isStrArray(raw.cardIds, FF_SALVAGE_DEPTH) ? { type: 'arrange', cardIds: raw.cardIds } : null;
      case 'pick':
        return isStr(raw.cardId) ? { type: 'pick', cardId: raw.cardId } : null;
      case 'blindplay':
        return { type: 'blindplay' };
      default:
        return null;
    }
  },

  validateAction(s, pid, a): Validation {
    ensure(s);
    if (s.phase === 'finished') return fail('The game is over');
    if (a.type === 'timeout') return pid === SYSTEM ? ok() : fail('Not allowed');
    if (!s.alive[pid]) return fail('You are out of the game');
    if (cur(s) !== pid) return fail('Not your turn');
    if (s.phase === 'defusing') {
      if (a.type !== 'defuse') return fail('Hide the bomb first');
      const r = defuseRange(s);
      if (a.position < r.minPosition || a.position > r.maxPosition) return fail('You cannot hide the bomb there');
      return ok();
    }
    if (s.phase === 'choosing') {
      const ch = s.choice!;
      if (ch.kind === 'rewire') {
        if (a.type !== 'arrange') return fail('Put the cards back in order first');
        if (a.cardIds.length !== ch.ids.length || new Set(a.cardIds).size !== ch.ids.length || a.cardIds.some((id) => !ch.ids.includes(id)))
          return fail('Use each shown card exactly once');
        return ok();
      }
      if (a.type !== 'pick') return fail('Pick a card first');
      const card = s.deck.find((c) => c.id === a.cardId);
      if (!card || !ch.ids.includes(a.cardId)) return fail('Pick one of the shown cards');
      if (DANGER.includes(card.kind)) return fail('You cannot take a bomb');
      return ok();
    }
    if ((a.type === 'play' || a.type === 'combo' || a.type === 'blindplay') && s.blackedOut?.[pid])
      return fail('You are blacked out: you can only draw this turn');
    switch (a.type) {
      case 'arrange':
      case 'pick':
        return fail('There is nothing to choose');
      case 'defuse':
        return fail('There is no bomb to hide');
      case 'draw':
        return s.deck.length > 0 ? ok() : fail('The deck is empty');
      case 'play': {
        if (s.blind[pid]) return fail('You are blindfolded: play a random card or draw');
        const card = s.hands[pid].find((c) => c.id === a.cardId);
        if (!card) return fail('You do not have that card');
        const why = checkPlay(s, pid, card, a.targetId);
        return why ? fail(why) : ok();
      }
      case 'blindplay':
        if (!s.blind[pid]) return fail('You are not blindfolded');
        return s.hands[pid].length ? ok() : fail('You have no cards');
      case 'combo': {
        if (s.blind[pid]) return fail('You are blindfolded: play a random card or draw');
        if (new Set(a.cardIds).size !== a.cardIds.length) return fail('Duplicate cards');
        if (a.cardIds.length < 2) return fail('Combos need 2 or 3 matching cards');
        const cards = a.cardIds.map((id) => s.hands[pid].find((c) => c.id === id));
        if (cards.some((c) => !c)) return fail('You do not have those cards');
        if (a.cardIds.includes(s.jammed[pid] ?? '')) return fail('That card is jammed');
        const real = cards.filter((c) => c!.kind !== 'junk');
        if (!real.length) return fail('Junk needs at least one real Scrap card');
        const kind = real[0]!.kind;
        if (!(FF_SCRAP as readonly string[]).includes(kind)) return fail('Only Scrap cards form combos');
        if (real.some((c) => c!.kind !== kind)) return fail('Combo cards must match');
        if (a.targetId === pid || !s.alive[a.targetId]) return fail('Pick another living player');
        if (s.hands[a.targetId].length === 0) return fail('That player has no cards');
        if (a.cardIds.length === 3 && !a.namedKind) return fail('Name a card to ask for');
        return ok();
      }
    }
  },

  processAction(s, pid, a, rng): ProcessResult<FFState> {
    ensure(s);
    const events: GameEventView[] = [];
    const log: string[] = [];
    const name = (id: string) => s.names[id];

    if (a.type === 'timeout') {
      const p = a.playerId;
      if (s.phase === 'defusing') {
        const r = defuseRange(s);
        log.push(`${name(p)} hid the bomb somewhere (time ran out)`);
        hidePending(s, r.minPosition + rng.int(r.maxPosition - r.minPosition + 1), rng, events, log);
      } else if (s.phase === 'choosing') {
        const ch = s.choice!;
        if (ch.kind === 'rewire') arrange(s, p, ch.ids, log);
        else {
          const picks = ch.ids.filter((id) => !DANGER.includes(s.deck.find((c) => c.id === id)!.kind));
          salvage(s, p, picks[rng.int(picks.length)], rng, log);
        }
      } else {
        log.push(`${name(p)} ran out of time and must draw`);
        resolveDraw(s, p, s.deck.pop()!, rng, events, log);
      }
      return { state: s, events, log };
    }

    switch (a.type) {
      case 'draw':
        resolveDraw(s, pid, s.deck.pop()!, rng, events, log);
        break;
      case 'defuse':
        events.push({ type: 'hide', playerId: pid });
        log.push(
          s.pendingBomb?.kind === 'core'
            ? `${name(pid)} put the Unstable Core back, face up, ${a.position} from the top`
            : `${name(pid)} secretly hid the bomb back in the deck`,
        );
        hidePending(s, a.position, rng, events, log);
        break;
      case 'arrange':
        arrange(s, pid, a.cardIds, log);
        break;
      case 'pick':
        salvage(s, pid, a.cardId, rng, log);
        break;
      case 'play':
        playCard(
          s,
          pid,
          s.hands[pid].find((c) => c.id === a.cardId)!,
          a.targetId,
          rng,
          events,
          log,
        );
        break;
      case 'blindplay':
        blindPlay(s, pid, rng, events, log);
        break;
      case 'combo': {
        const hand = s.hands[pid];
        const used = a.cardIds.map(
          (id) =>
            hand.splice(
              hand.findIndex((c) => c.id === id),
              1,
            )[0],
        );
        s.discard.push(...used);
        const target = s.hands[a.targetId];
        const kindName = FF_CARD_INFO[used.find((c) => c.kind !== 'junk')!.kind].name;
        if (a.cardIds.length === 2) {
          const stolen = target.splice(rng.int(target.length), 1)[0];
          hand.push(stolen);
          s.lastDrawn[pid] = stolen;
          events.push({ type: 'steal', playerId: pid, targetId: a.targetId });
          log.push(`${name(pid)} played a pair of ${kindName} and stole a random card from ${name(a.targetId)}`);
          checkVest(s, a.targetId, rng, events, log);
        } else {
          const idx = target.findIndex((c) => c.kind === a.namedKind);
          const askName = FF_CARD_INFO[a.namedKind!].name;
          if (idx >= 0) {
            const got = target.splice(idx, 1)[0];
            hand.push(got);
            s.lastDrawn[pid] = got;
            events.push({ type: 'steal', playerId: pid, targetId: a.targetId });
            log.push(`${name(pid)} asked ${name(a.targetId)} for ${askName} - and got it!`);
            checkVest(s, a.targetId, rng, events, log);
          } else {
            log.push(`${name(pid)} asked ${name(a.targetId)} for ${askName} - no luck`);
          }
        }
        break;
      }
    }
    return { state: s, events, log };
  },

  getPublicState(s): FFPublicState {
    ensure(s);
    return {
      players: s.order.map((id) => ({
        id,
        handCount: s.hands[id].length,
        alive: s.alive[id],
        eliminatedOrder: s.alive[id] ? null : s.eliminated.indexOf(id) + 1,
        marked: s.hands[id].filter((c) => s.marked?.[id]?.includes(c.id)),
        blackedOut: !!s.blackedOut?.[id],
        timebombs: s.timebombs[id].map((t) => t.ticks),
        heldBombs: s.held[id].length,
        jammed: !!s.jammed[id],
        blind: s.blind[id],
      })),
      currentPlayerId: cur(s),
      turnsRemaining: s.turnsRemaining,
      direction: s.direction ?? 1,
      revealed: revealed(s),
      deckCount: s.deck.length,
      bombsInDeck: s.deck.filter((c) => c.kind === 'bomb').length,
      discardTop: s.discard[s.discard.length - 1] ?? null,
      discardCount: s.discard.length,
      meter: s.meter,
      meterMax: METER_MAX,
      meterLevel: meterLevel(s.meter),
      phase: s.phase,
      winnerId: s.winnerId,
      coreFromTop: coreFromTop(s),
      lastAction: s.lastAction,
    };
  },

  getPlayerPrivateState(s, pid): FFPrivateState {
    ensure(s);
    const blind = !!s.blind[pid];
    return {
      hand: blind ? [] : (s.hands[pid] ?? []),
      peek: s.peek[pid] ?? null,
      defuse: s.phase === 'defusing' && cur(s) === pid ? defuseRange(s) : null,
      lastDrawn: blind ? null : (s.lastDrawn[pid] ?? null),
      scan: s.scan[pid] ?? null,
      choice:
        s.phase === 'choosing' && cur(s) === pid && s.choice
          ? { kind: s.choice.kind, cards: s.choice.ids.map((id) => s.deck.find((c) => c.id === id)!) }
          : null,
      jammedId: s.jammed[pid] ?? null,
      blind,
    };
  },

  getActivePlayers(s) {
    return s.phase === 'finished' ? [] : [cur(s)];
  },

  getTimer(s) {
    if (s.phase === 'finished') return null;
    const ms = s.phase === 'defusing' || s.phase === 'choosing' ? Math.min(20, s.turnSeconds) * 1000 : s.turnSeconds * 1000;
    return { delayMs: ms, actor: SYSTEM, action: { type: 'timeout', playerId: cur(s) } };
  },

  removePlayer(s, pid, rng) {
    ensure(s);
    const events: GameEventView[] = [];
    const log: string[] = [];
    if (!s.alive[pid] || s.phase === 'finished') return { state: s, events, log };
    const wasCurrent = cur(s) === pid;
    if (wasCurrent && s.phase === 'defusing') {
      insertAt(s, s.pendingBomb!, rng.int(s.deck.length + 1));
      if (s.pendingBomb!.kind === 'core') s.coreArmed = true;
      s.pendingBomb = null;
      s.phase = 'playing';
    }
    if (wasCurrent && s.phase === 'choosing') {
      s.choice = null;
      s.phase = 'playing';
    }
    log.push(`${s.names[pid]} left the game`);
    eliminate(s, pid);
    if ((s.phase as string) === 'finished') {
      log.push(`${s.names[s.winnerId!]} is the last one standing!`);
    } else if (wasCurrent) passTurnTo(s, nextAlive(s), 1);
    events.push({ type: 'leave', playerId: pid });
    return { state: s, events, log };
  },

  checkGameOver(s) {
    return s.phase === 'finished';
  },

  calculateResults(s) {
    const ranked = [...(s.winnerId ? [s.winnerId] : []), ...[...s.eliminated].reverse()];
    const n = s.order.length;
    return {
      placements: ranked.map((id, i) => ({
        playerId: id,
        place: i + 1,
        score: (n - 1 - i) * 10,
        detail: id === s.winnerId ? 'Last one standing' : `Blown up #${s.eliminated.indexOf(id) + 1}`,
      })),
      summary: s.winnerId ? `${s.names[s.winnerId]} survived the frenzy` : 'Everyone blew up',
    };
  },
};

export type { FFScrap };
