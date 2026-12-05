import {
  LD_BASE_KINDS,
  LD_COPYABLE,
  LD_INFO,
  ldWorth,
  packEnabled,
  type GameEventView,
  type LDAction,
  type LDCard,
  type LDKind,
  type LDPrivateState,
  type LDPublicState,
} from '@pixel/shared';
import { shuffle, type Rng } from '../rng';
import { SYSTEM, fail, isObj, nextIndex, ok, type GameModule, type ProcessResult, type Validation } from '../types';

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** card values of each kind in the base deck */
export const LD_DECK: Partial<Record<LDKind, number[]>> = {
  gold: range(3, 8),
  ...Object.fromEntries(LD_BASE_KINDS.filter((k) => k !== 'gold').map((k) => [k, range(1, 6)])),
};
/** extra kinds per expansion pack */
export const LD_PACKS: Record<string, Partial<Record<LDKind, number[]>>> = {
  deep: { quake: range(1, 5), mirror: range(1, 5) },
  charms: { clover: range(1, 5), totem: range(1, 5) },
  rivals: { grapple: range(1, 5), chest: range(1, 5), key: range(1, 5) },
};

/** index of the most valuable card in a vault (first one on ties), -1 when empty */
function bestIndex(v: LDCard[]) {
  let best = -1;
  v.forEach((x, i) => {
    if (best < 0 || ldWorth(x) > ldWorth(v[best])) best = i;
  });
  return best;
}

export interface LDState {
  names: Record<string, string>;
  order: string[];
  left: Record<string, boolean>;
  leftOrder: string[];
  kinds: LDKind[];
  /** deck[0] is the top card */
  deck: LDCard[];
  /** the last card is the top of the pile */
  discard: LDCard[];
  cart: LDCard[];
  ropes: number;
  vaults: Record<string, LDCard[]>;
  bonus: Record<string, number>;
  current: number;
  /** increases every time a turn ends */
  turn: number;
  peek: { playerId: string; card: LDCard } | null;
  lastBust: { playerId: string; cards: LDCard[] } | null;
  lastBank: { playerId: string; points: number } | null;
  phase: 'playing' | 'finished';
  winnerIds: string[];
  turnSeconds: number;
}

type Internal = LDAction | { type: 'timeout'; playerId: string };
interface Ctx {
  s: LDState;
  pid: string;
  rng: Rng;
  events: GameEventView[];
  log: string[];
}

const cur = (s: LDState) => s.order[s.current];
const activeIds = (s: LDState) => s.order.filter((id) => !s.left[id]);
export const cardName = (c: Pick<LDCard, 'kind' | 'value'>) => `${LD_INFO[c.kind].name} ${c.value}`;
export const ldScore = (s: LDState, id: string) => s.vaults[id].reduce((n, c) => n + ldWorth(c), 0) + s.bonus[id];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function nextActive(s: LDState, from: number) {
  let i = from;
  for (let k = 0; k < s.order.length; k++) {
    i = nextIndex(i, s.order.length);
    if (!s.left[s.order[i]]) return i;
  }
  return from;
}

function finish(s: LDState, events: GameEventView[], log: string[]) {
  s.phase = 'finished';
  const alive = activeIds(s);
  const best = Math.max(...alive.map((id) => ldScore(s, id)));
  s.winnerIds = alive.filter((id) => ldScore(s, id) === best);
  for (const id of s.winnerIds) {
    events.push({ type: 'win', playerId: id });
    log.push(`${s.names[id]} wins!`);
  }
}

function endTurn(s: LDState, events: GameEventView[], log: string[]) {
  s.cart = [];
  s.ropes = 0;
  s.peek = null;
  s.turn++;
  if (s.deck.length === 0) {
    log.push('The mine is empty');
    finish(s, events, log);
  } else s.current = nextActive(s, s.current);
}

function bank(c: Ctx) {
  const { s, pid } = c;
  const count = s.cart.length;
  const unlocked = s.cart.some((card) => card.kind === 'chest') && s.cart.some((card) => card.kind === 'key');
  if (unlocked) {
    const loot: LDCard[] = [];
    for (let i = 0; i < count && s.discard.length; i++) loot.push(s.discard.splice(c.rng.int(s.discard.length), 1)[0]);
    s.cart.push(...loot);
    c.events.push({ type: 'chest', playerId: pid, data: { count: loot.length } });
    c.log.push(
      loot.length
        ? `The Key opens the Chest! ${plural(loot.length, 'extra card')} from the discard pile`
        : 'The Key opens the Chest... it is empty',
    );
  }
  const points = s.cart.reduce((n, card) => n + ldWorth(card), 0);
  s.vaults[pid].push(...s.cart);
  s.lastBank = { playerId: pid, points };
  c.events.push({ type: 'bank', playerId: pid, data: { count: s.cart.length, points } });
  c.log.push(`${s.names[pid]} banks ${plural(s.cart.length, 'card')} for ${plural(points, 'point')}`);
  if (s.cart.some((card) => card.kind === 'clover')) {
    s.bonus[pid] += count;
    c.events.push({ type: 'clover', playerId: pid, data: { bonus: count } });
    c.log.push(`Clover luck! +${count} bonus points`);
  }
  endTurn(s, c.events, c.log);
}

/** puts a card in the cart; false when it did not stay there (Rope save or cave-in) */
function addToCart(c: Ctx, card: LDCard): boolean {
  const { s, pid } = c;
  if (!s.cart.some((x) => x.kind === card.kind)) {
    s.cart.push(card);
    return true;
  }
  if (s.ropes > 0) {
    s.ropes--;
    s.discard.push(card);
    c.events.push({ type: 'rope', playerId: pid, data: { card } });
    c.log.push(`The Rope holds! The ${cardName(card)} is thrown away`);
    return false;
  }
  const lost = [...s.cart, card];
  s.discard.push(...lost);
  s.lastBust = { playerId: pid, cards: lost };
  c.events.push({ type: 'bust', playerId: pid, data: { count: lost.length } });
  c.log.push(`Cave-in! ${s.names[pid]} loses ${plural(lost.length, 'card')}`);
  endTurn(s, c.events, c.log);
  return false;
}

function effect(c: Ctx, kind: LDKind, self: LDCard) {
  const { s, pid } = c;
  const name = s.names[pid];
  switch (kind) {
    case 'lantern':
      if (s.deck.length) {
        s.peek = { playerId: pid, card: s.deck[0] };
        c.events.push({ type: 'peek', playerId: pid });
        c.log.push(`${name} lights a Lantern`);
      }
      break;
    case 'rope':
      s.ropes++;
      c.events.push({ type: 'tie', playerId: pid });
      c.log.push(`${name} ties a Rope`);
      break;
    case 'bat':
      c.events.push({ type: 'bat', playerId: pid });
      c.log.push(`A Bat! ${name} must dig again`);
      dig(c);
      break;
    case 'pickaxe': {
      const top = s.deck.shift();
      if (!top) break;
      s.peek = null;
      s.discard.push(top);
      c.events.push({ type: 'break', playerId: pid, data: { card: top } });
      c.log.push(`${name} breaks the top card: ${cardName(top)}`);
      break;
    }
    case 'magnet': {
      if (!s.discard.length) {
        c.log.push('The Magnet finds nothing');
        break;
      }
      const card = s.discard.splice(c.rng.int(s.discard.length), 1)[0];
      c.events.push({ type: 'magnet', playerId: pid, data: { card } });
      c.log.push(`${name}'s Magnet pulls ${cardName(card)} from the discard pile`);
      addToCart(c, card);
      break;
    }
    case 'quake':
      c.events.push({ type: 'quake', playerId: pid });
      for (const id of activeIds(s)) {
        const v = s.vaults[id];
        if (id === pid || !v.length) continue;
        const lost = v.splice(bestIndex(v), 1)[0];
        s.discard.push(lost);
        c.log.push(`Quake! ${s.names[id]} loses ${cardName(lost)}`);
      }
      break;
    case 'grapple': {
      // the leading rival: highest score, earliest seat on ties
      let target: string | null = null;
      for (const id of activeIds(s)) {
        if (id === pid || !s.vaults[id].length) continue;
        if (!target || ldScore(s, id) > ldScore(s, target)) target = id;
      }
      if (!target) {
        c.log.push('The Grapple finds nothing to grab');
        break;
      }
      const card = s.vaults[target].splice(bestIndex(s.vaults[target]), 1)[0];
      c.events.push({ type: 'grapple', playerId: pid, targetId: target, data: { card } });
      c.log.push(`${name}'s Grapple pulls ${cardName(card)} from ${s.names[target]}'s vault`);
      addToCart(c, card);
      break;
    }
    case 'mirror': {
      const prev = s.cart[s.cart.indexOf(self) - 1];
      if (prev && LD_COPYABLE.includes(prev.kind)) {
        c.events.push({ type: 'mirror', playerId: pid, data: { kind: prev.kind } });
        c.log.push(`The Mirror copies the ${LD_INFO[prev.kind].name}`);
        effect(c, prev.kind, self);
      } else c.log.push('The Mirror reflects nothing');
      break;
    }
    default:
      break;
  }
}

/** turns over the top card of the deck into the cart and applies its effect */
function dig(c: Ctx) {
  const { s, pid } = c;
  const card = s.deck.shift();
  if (!card) return;
  s.peek = null;
  c.events.push({ type: 'draw', playerId: pid, data: { card } });
  c.log.push(`${s.names[pid]} digs ${cardName(card)}`);
  if (card.kind === 'totem') {
    s.vaults[pid].push(card);
    c.events.push({ type: 'totem', playerId: pid });
    c.log.push(`The Totem goes straight into ${s.names[pid]}'s vault`);
    return;
  }
  if (addToCart(c, card)) effect(c, card.kind, card);
}

export const luckyDig: GameModule<LDState, Internal, LDPublicState, LDPrivateState> = {
  id: 'lucky-dig',

  initialize(players, settings, rng) {
    const kinds: Partial<Record<LDKind, number[]>> = { ...LD_DECK };
    for (const [pack, extra] of Object.entries(LD_PACKS)) if (packEnabled(settings, 'lucky-dig', pack)) Object.assign(kinds, extra);
    let n = 0;
    const deck: LDCard[] = [];
    for (const [kind, values] of Object.entries(kinds))
      for (const value of values!) deck.push({ id: `d${n++}`, kind: kind as LDKind, value });
    shuffle(deck, rng);
    return {
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order: players.map((p) => p.id),
      left: Object.fromEntries(players.map((p) => [p.id, false])),
      leftOrder: [],
      kinds: Object.keys(kinds) as LDKind[],
      deck,
      discard: [],
      cart: [],
      ropes: 0,
      vaults: Object.fromEntries(players.map((p) => [p.id, []])),
      bonus: Object.fromEntries(players.map((p) => [p.id, 0])),
      current: rng.int(players.length),
      turn: 0,
      peek: null,
      lastBust: null,
      lastBank: null,
      phase: 'playing',
      winnerIds: [],
      turnSeconds: Number(settings.turnSeconds ?? 30),
    };
  },

  parseAction(raw) {
    if (!isObj(raw)) return null;
    return raw.type === 'draw' || raw.type === 'bank' ? { type: raw.type } : null;
  },

  validateAction(s, pid, a): Validation {
    if (s.phase !== 'playing') return fail('The game is over');
    if (a.type === 'timeout') return pid === SYSTEM ? ok() : fail('Not allowed');
    if (s.left[pid] ?? true) return fail('You are not in the game');
    if (cur(s) !== pid) return fail('Not your turn');
    if (a.type === 'bank' && s.cart.length === 0) return fail('Your cart is empty - dig first');
    return ok();
  },

  processAction(s, actor, a, rng): ProcessResult<LDState> {
    const events: GameEventView[] = [];
    const log: string[] = [];
    let type = a.type;
    let pid = actor;
    if (a.type === 'timeout') {
      pid = a.playerId;
      log.push(`${s.names[pid]} ran out of time`);
      type = s.cart.length ? 'bank' : 'draw';
    }
    const c: Ctx = { s, pid, rng, events, log };
    if (type === 'bank') bank(c);
    else {
      const turn = s.turn;
      dig(c);
      // the deck ran out mid-turn: the cart is banked and the game ends
      if (s.phase === 'playing' && s.turn === turn && s.deck.length === 0) bank(c);
    }
    return { state: s, events, log };
  },

  getPublicState(s): LDPublicState {
    const deckKinds: Partial<Record<LDKind, number>> = {};
    for (const card of s.deck) deckKinds[card.kind] = (deckKinds[card.kind] ?? 0) + 1;
    return {
      players: s.order.map((id) => ({ id, vault: s.vaults[id], bonus: s.bonus[id], score: ldScore(s, id), left: s.left[id] })),
      currentPlayerId: cur(s),
      cart: s.cart,
      ropes: s.ropes,
      deckCount: s.deck.length,
      deckKinds,
      discardCount: s.discard.length,
      discardTop: s.discard[s.discard.length - 1] ?? null,
      kinds: s.kinds,
      lastBust: s.lastBust,
      lastBank: s.lastBank,
      phase: s.phase,
      winnerIds: s.winnerIds,
    };
  },

  getPlayerPrivateState(s, pid): LDPrivateState {
    return { peek: s.peek?.playerId === pid ? s.peek.card : null };
  },

  getActivePlayers(s) {
    return s.phase === 'playing' ? [cur(s)] : [];
  },

  getTimer(s) {
    if (s.phase !== 'playing') return null;
    return { delayMs: s.turnSeconds * 1000, actor: SYSTEM, action: { type: 'timeout', playerId: cur(s) } };
  },

  removePlayer(s, pid) {
    const events: GameEventView[] = [{ type: 'leave', playerId: pid }];
    const log: string[] = [`${s.names[pid]} left the game`];
    if (s.phase !== 'playing' || s.left[pid] !== false) return { state: s, events, log };
    const wasCurrent = cur(s) === pid;
    s.left[pid] = true;
    s.leftOrder.push(pid);
    if (activeIds(s).length <= 1) {
      finish(s, events, log);
      return { state: s, events, log };
    }
    if (wasCurrent) {
      s.discard.push(...s.cart);
      endTurn(s, events, log);
    }
    return { state: s, events, log };
  },

  checkGameOver(s) {
    return s.phase === 'finished';
  },

  calculateResults(s) {
    const alive = activeIds(s).sort((a, b) => ldScore(s, b) - ldScore(s, a));
    const placements: { playerId: string; place: number; score: number; detail: string }[] = [];
    alive.forEach((id, i) => {
      const score = ldScore(s, id);
      const prev = placements[i - 1];
      const place = prev && prev.score === score ? prev.place : i + 1;
      placements.push({ playerId: id, place, score, detail: plural(score, 'point') });
    });
    for (const id of [...s.leftOrder].reverse())
      placements.push({ playerId: id, place: placements.length + 1, score: ldScore(s, id), detail: 'Left the game' });
    const best = alive.length ? ldScore(s, alive[0]) : 0;
    const winners = alive.filter((id) => ldScore(s, id) === best).map((id) => s.names[id]);
    return {
      placements,
      summary:
        winners.length === 1
          ? `${winners[0]} struck it rich with ${plural(best, 'point')}`
          : `${winners.join(' & ')} tie with ${plural(best, 'point')}`,
    };
  },
};
