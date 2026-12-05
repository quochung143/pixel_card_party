import {
  FF_CARD_INFO,
  FF_SCRAP,
  FF_TARGETED,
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
};
export const FLOODLIGHT_DEPTH = 3;
export const SCAN_DEPTH = 5;

const PLAYABLE: FFKind[] = [
  'dodge',
  'hotpotato',
  'shuffle',
  'peek',
  'bottom',
  'coolant',
  'aimedpotato',
  'swapends',
  'pickpocket',
  'scanner',
  'fullstop',
  'turnaround',
  'floodlight',
];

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
  phase: 'playing' | 'defusing' | 'finished';
  pendingBomb: FFCard | null;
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

export function defuseRange(s: FFState) {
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
  s.discard.push(...s.hands[pid]);
  s.hands[pid] = [];
  const left = aliveIds(s);
  if (left.length <= 1) {
    s.phase = 'finished';
    s.winnerId = left[0] ?? null;
  }
}

function resolveDraw(s: FFState, pid: string, card: FFCard, rng: Rng, events: GameEventView[], log: string[]) {
  const name = s.names[pid];
  s.meter = Math.min(METER_MAX, s.meter + 1);
  if (card.kind === 'bomb') {
    events.push({ type: 'bomb', playerId: pid });
    const ext = s.hands[pid].findIndex((c) => c.kind === 'extinguisher');
    if (ext >= 0) {
      s.discard.push(s.hands[pid].splice(ext, 1)[0]);
      s.phase = 'defusing';
      s.pendingBomb = card;
      events.push({ type: 'defused', playerId: pid });
      log.push(`${name} drew a Pixel Bomb and used an Extinguisher!`);
      return;
    }
    s.discard.push(card);
    log.push(`${name} drew a Pixel Bomb... BOOM! ${name} is out`);
    events.push({ type: 'explode', playerId: pid });
    eliminate(s, pid);
    if (s.phase === 'finished') {
      log.push(`${s.names[s.winnerId!]} is the last one standing!`);
      events.push({ type: 'win', playerId: s.winnerId! });
      return;
    }
    passTurnTo(s, nextAlive(s), 1);
    maybeFlare(s, rng, events, log);
    return;
  }
  s.hands[pid].push(card);
  s.lastDrawn[pid] = card;
  events.push({ type: 'draw', playerId: pid });
  log.push(`${name} drew a card`);
  endOneTurn(s);
  maybeFlare(s, rng, events, log);
}

/** the Floodlight cards, as long as they are still the top of the deck in the same order */
function revealed(s: FFState): FFCard[] | null {
  const ids = s.revealedIds ?? [];
  if (!ids.length) return null;
  const top = s.deck.slice(-ids.length).reverse();
  return top.length === ids.length && top.every((c, i) => c.id === ids[i]) ? top : null;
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
    for (const [kind, count] of Object.entries(counts)) for (let i = 0; i < count!; i++) pool.push(mk(kind as FFKind));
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
    s.deck = pool;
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
      default:
        return null;
    }
  },

  validateAction(s, pid, a): Validation {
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
    switch (a.type) {
      case 'defuse':
        return fail('There is no bomb to hide');
      case 'draw':
        return s.deck.length > 0 ? ok() : fail('The deck is empty');
      case 'play': {
        const card = s.hands[pid].find((c) => c.id === a.cardId);
        if (!card) return fail('You do not have that card');
        if (!PLAYABLE.includes(card.kind)) return fail(`${FF_CARD_INFO[card.kind].name} cannot be played on its own`);
        if ((card.kind === 'bottom' || card.kind === 'swapends') && s.deck.length === 0) return fail('The deck is empty');
        if (FF_TARGETED.includes(card.kind)) {
          if (!a.targetId || a.targetId === pid || !s.alive[a.targetId]) return fail('Pick another living player');
          if (card.kind === 'pickpocket' && s.hands[a.targetId].length === 0) return fail('That player has no cards');
        }
        return ok();
      }
      case 'combo': {
        if (new Set(a.cardIds).size !== a.cardIds.length) return fail('Duplicate cards');
        if (a.cardIds.length < 2) return fail('Combos need 2 or 3 matching cards');
        const cards = a.cardIds.map((id) => s.hands[pid].find((c) => c.id === id));
        if (cards.some((c) => !c)) return fail('You do not have those cards');
        const kind = cards[0]!.kind;
        if (!(FF_SCRAP as readonly string[]).includes(kind)) return fail('Only Scrap cards form combos');
        if (cards.some((c) => c!.kind !== kind)) return fail('Combo cards must match');
        if (a.targetId === pid || !s.alive[a.targetId]) return fail('Pick another living player');
        if (s.hands[a.targetId].length === 0) return fail('That player has no cards');
        if (a.cardIds.length === 3 && !a.namedKind) return fail('Name a card to ask for');
        return ok();
      }
    }
  },

  processAction(s, pid, a, rng): ProcessResult<FFState> {
    const events: GameEventView[] = [];
    const log: string[] = [];
    const name = (id: string) => s.names[id];

    if (a.type === 'timeout') {
      const p = a.playerId;
      if (s.phase === 'defusing') {
        const r = defuseRange(s);
        insertAt(s, s.pendingBomb!, r.minPosition + rng.int(r.maxPosition - r.minPosition + 1));
        s.pendingBomb = null;
        s.phase = 'playing';
        log.push(`${name(p)} hid the bomb somewhere (time ran out)`);
        endOneTurn(s);
        maybeFlare(s, rng, events, log);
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
        insertAt(s, s.pendingBomb!, a.position);
        s.pendingBomb = null;
        s.phase = 'playing';
        events.push({ type: 'hide', playerId: pid });
        log.push(`${name(pid)} secretly hid the bomb back in the deck`);
        endOneTurn(s);
        maybeFlare(s, rng, events, log);
        break;
      case 'play': {
        const hand = s.hands[pid];
        const card = hand.splice(
          hand.findIndex((c) => c.id === a.cardId),
          1,
        )[0];
        s.discard.push(card);
        events.push({ type: 'play', playerId: pid, data: { card } });
        const cardName = FF_CARD_INFO[card.kind].name;
        switch (card.kind) {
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
            const t = s.order.indexOf(a.targetId!);
            s.meter = Math.min(METER_MAX, s.meter + 2);
            log.push(`${name(pid)} aimed a Hot Potato at ${name(a.targetId!)}! They must take ${carry + 2} turns`);
            events.push({ type: 'attack', playerId: pid, targetId: a.targetId });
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
            const target = s.hands[a.targetId!];
            const stolen = target.splice(rng.int(target.length), 1)[0];
            s.hands[pid].push(stolen);
            s.lastDrawn[pid] = stolen;
            events.push({ type: 'steal', playerId: pid, targetId: a.targetId });
            log.push(`${name(pid)} picked ${name(a.targetId!)}'s pocket`);
            break;
          }
          case 'fullstop':
            log.push(
              s.turnsRemaining > 1
                ? `${name(pid)} played Full Stop and skipped all ${s.turnsRemaining} turns`
                : `${name(pid)} played Full Stop`,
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
          case 'scanner': {
            const top = s.deck.slice(-SCAN_DEPTH);
            s.scan[pid] = { depth: top.length, bombs: top.filter((c) => c.kind === 'bomb').length };
            log.push(`${name(pid)} scanned the top of the deck`);
            break;
          }
          default:
            log.push(`${name(pid)} played ${cardName}`);
        }
        break;
      }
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
        const kindName = FF_CARD_INFO[used[0].kind].name;
        if (a.cardIds.length === 2) {
          const stolen = target.splice(rng.int(target.length), 1)[0];
          hand.push(stolen);
          s.lastDrawn[pid] = stolen;
          events.push({ type: 'steal', playerId: pid, targetId: a.targetId });
          log.push(`${name(pid)} played a pair of ${kindName} and stole a random card from ${name(a.targetId)}`);
        } else {
          const idx = target.findIndex((c) => c.kind === a.namedKind);
          const askName = FF_CARD_INFO[a.namedKind!].name;
          if (idx >= 0) {
            const got = target.splice(idx, 1)[0];
            hand.push(got);
            s.lastDrawn[pid] = got;
            events.push({ type: 'steal', playerId: pid, targetId: a.targetId });
            log.push(`${name(pid)} asked ${name(a.targetId)} for ${askName} - and got it!`);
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
    return {
      players: s.order.map((id) => ({
        id,
        handCount: s.hands[id].length,
        alive: s.alive[id],
        eliminatedOrder: s.alive[id] ? null : s.eliminated.indexOf(id) + 1,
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
    };
  },

  getPlayerPrivateState(s, pid): FFPrivateState {
    return {
      hand: s.hands[pid] ?? [],
      peek: s.peek[pid] ?? null,
      defuse: s.phase === 'defusing' && cur(s) === pid ? defuseRange(s) : null,
      lastDrawn: s.lastDrawn[pid] ?? null,
      scan: s.scan[pid] ?? null,
    };
  },

  getActivePlayers(s) {
    return s.phase === 'finished' ? [] : [cur(s)];
  },

  getTimer(s) {
    if (s.phase === 'finished') return null;
    const ms = s.phase === 'defusing' ? Math.min(20, s.turnSeconds) * 1000 : s.turnSeconds * 1000;
    return { delayMs: ms, actor: SYSTEM, action: { type: 'timeout', playerId: cur(s) } };
  },

  removePlayer(s, pid, rng) {
    const events: GameEventView[] = [];
    const log: string[] = [];
    if (!s.alive[pid] || s.phase === 'finished') return { state: s, events, log };
    const wasCurrent = cur(s) === pid;
    if (wasCurrent && s.phase === 'defusing') {
      insertAt(s, s.pendingBomb!, rng.int(s.deck.length + 1));
      s.pendingBomb = null;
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
