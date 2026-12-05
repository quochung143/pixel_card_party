import {
  CC_COLORS,
  CC_WILD_KINDS,
  packEnabled,
  type CCAction,
  type CCCard,
  type CCColor,
  type CCPrivateState,
  type CCPublicState,
  type GameEventView,
} from '@pixel/shared';
import { shuffle, type Rng } from '../rng';
import { SYSTEM, fail, isObj, isStr, nextIndex, ok, type GameModule, type PlayerSeat, type ProcessResult, type Validation } from '../types';
import { buildDeck, cardPoints, describeCard, isPlayable } from './cards';

export interface CCState {
  names: Record<string, string>;
  /** remaining players in seat order */
  order: string[];
  hands: Record<string, CCCard[]>;
  /** top of pile = last element */
  drawPile: CCCard[];
  discard: CCCard[];
  current: number;
  direction: 1 | -1;
  activeColor: CCColor;
  hasDrawn: boolean;
  drawnCardId: string | null;
  calledLast: Record<string, boolean>;
  phase: 'playing' | 'finished';
  winnerId: string | null;
  forfeited: string[];
  turnSeconds: number;
}

/** Prism Roulette never makes anyone draw more than this */
export const ROULETTE_MAX = 10;

type InternalAction = CCAction | { type: 'timeout'; playerId: string };

const top = (s: CCState) => s.discard[s.discard.length - 1];
const currentId = (s: CCState) => s.order[s.current];

function drawOne(s: CCState, rng: Rng, events: GameEventView[]): CCCard | null {
  if (s.drawPile.length === 0) {
    const t = s.discard.pop()!;
    s.drawPile = shuffle(s.discard, rng);
    s.discard = [t];
    if (s.drawPile.length > 0) events.push({ type: 'reshuffle' });
  }
  return s.drawPile.pop() ?? null;
}

function giveCards(s: CCState, pid: string, n: number, rng: Rng, events: GameEventView[]) {
  let given = 0;
  for (let i = 0; i < n; i++) {
    const c = drawOne(s, rng, events);
    if (!c) break;
    s.hands[pid].push(c);
    given++;
  }
  if (s.hands[pid].length > 1) s.calledLast[pid] = false;
  events.push({ type: 'draw', playerId: pid, data: { count: given } });
  return given;
}

/** after hands change owners, a player left holding one card is treated as having called it */
function settleLast(s: CCState, ids: string[]) {
  for (const id of ids) s.calledLast[id] = s.hands[id].length === 1;
}

function advance(s: CCState, steps: number) {
  s.current = nextIndex(s.current, s.order.length, s.direction * steps);
  s.hasDrawn = false;
  s.drawnCardId = null;
}

export const colorClash: GameModule<CCState, InternalAction, CCPublicState, CCPrivateState> = {
  id: 'color-clash',

  initialize(players: PlayerSeat[], settings, rng) {
    const handSize = Number(settings.handSize ?? 7);
    const deck = shuffle(
      buildDeck({
        storm: packEnabled(settings, 'color-clash', 'storm'),
        swap: packEnabled(settings, 'color-clash', 'swap'),
        chaos: packEnabled(settings, 'color-clash', 'chaos'),
      }),
      rng,
    );
    const s: CCState = {
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order: players.map((p) => p.id),
      hands: {},
      drawPile: deck,
      discard: [],
      current: rng.int(players.length),
      direction: 1,
      activeColor: 'ember',
      hasDrawn: false,
      drawnCardId: null,
      calledLast: {},
      phase: 'playing',
      winnerId: null,
      forfeited: [],
      turnSeconds: Number(settings.turnSeconds ?? 30),
    };
    for (const p of players) {
      s.hands[p.id] = deck.splice(deck.length - handSize, handSize);
      s.calledLast[p.id] = false;
    }
    // Flip a number card to start; action/prism cards go to the bottom of the pile.
    for (;;) {
      const c = s.drawPile.pop()!;
      if (c.kind === 'number') {
        s.discard.push(c);
        s.activeColor = c.color!;
        break;
      }
      s.drawPile.unshift(c);
    }
    return s;
  },

  parseAction(raw) {
    if (!isObj(raw)) return null;
    switch (raw.type) {
      case 'play':
        if (!isStr(raw.cardId)) return null;
        if (raw.color !== undefined && !CC_COLORS.includes(raw.color as CCColor)) return null;
        if (raw.targetId !== undefined && !isStr(raw.targetId)) return null;
        return {
          type: 'play',
          cardId: raw.cardId,
          color: raw.color as CCColor | undefined,
          callLast: raw.callLast === true,
          targetId: raw.targetId as string | undefined,
        };
      case 'draw':
      case 'pass':
      case 'callLast':
        return { type: raw.type };
      case 'catch':
        return isStr(raw.targetId) ? { type: 'catch', targetId: raw.targetId } : null;
      default:
        return null;
    }
  },

  validateAction(s, pid, a): Validation {
    if (s.phase !== 'playing') return fail('The game is over');
    if (a.type === 'timeout') return pid === SYSTEM ? ok() : fail('Not allowed');
    if (!s.order.includes(pid)) return fail('You are not in this game');
    const isTurn = currentId(s) === pid;
    switch (a.type) {
      case 'play': {
        if (!isTurn) return fail('Not your turn');
        const card = s.hands[pid].find((c) => c.id === a.cardId);
        if (!card) return fail('You do not have that card');
        if (s.hasDrawn && card.id !== s.drawnCardId) return fail('After drawing you may only play the drawn card');
        if (!isPlayable(card, top(s), s.activeColor)) return fail('That card does not match');
        if (CC_WILD_KINDS.includes(card.kind) && !a.color) return fail('Choose a color');
        if (card.kind === 'swap' && s.hands[pid].length > 1) {
          if (!a.targetId || a.targetId === pid || !s.order.includes(a.targetId)) return fail('Choose a player to swap hands with');
        }
        if (a.callLast && s.hands[pid].length !== 2) return fail('You can only call Last Card when going down to one');
        return ok();
      }
      case 'draw':
        if (!isTurn) return fail('Not your turn');
        if (s.hasDrawn) return fail('You already drew this turn');
        return ok();
      case 'pass':
        if (!isTurn) return fail('Not your turn');
        if (!s.hasDrawn) return fail('Draw a card before passing');
        return ok();
      case 'callLast':
        if (s.hands[pid].length !== 1 || s.calledLast[pid]) return fail('Nothing to call');
        return ok();
      case 'catch':
        if (a.targetId === pid) return fail('You cannot catch yourself');
        if (!s.order.includes(a.targetId)) return fail('Unknown player');
        if (s.hands[a.targetId].length !== 1 || s.calledLast[a.targetId]) return fail('That player is safe');
        return ok();
    }
  },

  processAction(s, pid, a, rng): ProcessResult<CCState> {
    const events: GameEventView[] = [];
    const log: string[] = [];
    const name = (id: string) => s.names[id] ?? '?';

    switch (a.type) {
      case 'timeout': {
        const p = a.playerId;
        if (!s.hasDrawn) {
          giveCards(s, p, 1, rng, events);
          log.push(`${name(p)} ran out of time and drew a card`);
        } else log.push(`${name(p)} ran out of time`);
        advance(s, 1);
        break;
      }
      case 'draw': {
        const before = s.hands[pid].length;
        giveCards(s, pid, 1, rng, events);
        const drawn = s.hands[pid].length > before ? s.hands[pid][s.hands[pid].length - 1] : null;
        log.push(`${name(pid)} drew a card`);
        if (drawn && isPlayable(drawn, top(s), s.activeColor)) {
          s.hasDrawn = true;
          s.drawnCardId = drawn.id;
        } else {
          advance(s, 1);
        }
        break;
      }
      case 'pass':
        log.push(`${name(pid)} passed`);
        advance(s, 1);
        break;
      case 'callLast':
        s.calledLast[pid] = true;
        events.push({ type: 'lastcard', playerId: pid });
        log.push(`${name(pid)} called LAST CARD!`);
        break;
      case 'catch': {
        giveCards(s, a.targetId, 2, rng, events);
        events.push({ type: 'catch', playerId: pid, targetId: a.targetId });
        log.push(`${name(pid)} caught ${name(a.targetId)}! +2 cards`);
        break;
      }
      case 'play': {
        const hand = s.hands[pid];
        const card = hand.splice(
          hand.findIndex((c) => c.id === a.cardId),
          1,
        )[0];
        s.discard.push(card);
        s.activeColor = card.color ?? a.color!;
        s.calledLast[pid] = hand.length === 1 ? !!a.callLast : false;
        events.push({ type: 'play', playerId: pid, data: { card, color: s.activeColor } });
        log.push(
          `${name(pid)} played ${describeCard(card)}` +
            (card.color ? '' : ` and chose ${s.activeColor}`) +
            (s.calledLast[pid] ? ' - LAST CARD!' : ''),
        );
        if (s.calledLast[pid]) events.push({ type: 'lastcard', playerId: pid });

        if (card.kind === 'flush') {
          // the rest of that color goes under the Flush, so the Flush stays on top
          const dumped = hand.filter((c) => c.color === card.color);
          s.hands[pid] = hand.filter((c) => c.color !== card.color);
          s.discard.splice(s.discard.length - 1, 0, ...dumped);
          settleLast(s, [pid]);
          events.push({ type: 'flush', playerId: pid, data: { count: dumped.length } });
          log.push(`${name(pid)} flushed ${dumped.length} more ${card.color} card${dumped.length === 1 ? '' : 's'}`);
        }

        if (s.hands[pid].length === 0) {
          s.phase = 'finished';
          s.winnerId = pid;
          events.push({ type: 'win', playerId: pid });
          log.push(`${name(pid)} wins!`);
          break;
        }
        const n = s.order.length;
        const nextId = () => s.order[nextIndex(s.current, n, s.direction)];
        switch (card.kind) {
          case 'skip':
            events.push({ type: 'skip', targetId: nextId() });
            advance(s, 2);
            break;
          case 'reverse':
            if (n === 2) {
              events.push({ type: 'skip', targetId: nextId() });
              advance(s, 2);
            } else {
              s.direction = s.direction === 1 ? -1 : 1;
              events.push({ type: 'reverse', data: { direction: s.direction } });
              advance(s, 1);
            }
            break;
          case 'draw2':
          case 'wild2':
          case 'wild4': {
            const victim = nextId();
            const count = card.kind === 'wild4' ? 4 : 2;
            giveCards(s, victim, count, rng, events);
            events.push({ type: 'skip', targetId: victim });
            log.push(`${name(victim)} draws ${count} and is skipped`);
            advance(s, 2);
            break;
          }
          case 'roulette': {
            const victim = nextId();
            let count = 0;
            for (; count < ROULETTE_MAX;) {
              const c = drawOne(s, rng, events);
              if (!c) break;
              s.hands[victim].push(c);
              count++;
              if (c.color === s.activeColor) break;
            }
            if (s.hands[victim].length > 1) s.calledLast[victim] = false;
            events.push({ type: 'draw', playerId: victim, data: { count } });
            events.push({ type: 'roulette', playerId: pid, targetId: victim, data: { count } });
            events.push({ type: 'skip', targetId: victim });
            log.push(`Roulette! ${name(victim)} draws ${count} card${count === 1 ? '' : 's'} and is skipped`);
            advance(s, 2);
            break;
          }
          case 'echo':
            // same player goes again
            s.hasDrawn = false;
            s.drawnCardId = null;
            events.push({ type: 'echo', playerId: pid });
            log.push(`${name(pid)} takes another turn`);
            break;
          case 'burst': {
            for (const id of s.order) if (id !== pid) giveCards(s, id, 1, rng, events);
            events.push({ type: 'burst', playerId: pid });
            log.push(`Everyone else draws 1`);
            advance(s, 1);
            break;
          }
          case 'swap': {
            const t = a.targetId!;
            [s.hands[pid], s.hands[t]] = [s.hands[t], s.hands[pid]];
            settleLast(s, [pid, t]);
            events.push({ type: 'swap', playerId: pid, targetId: t });
            log.push(`${name(pid)} swapped hands with ${name(t)}`);
            advance(s, 1);
            break;
          }
          case 'spin': {
            // every hand moves one seat along the direction of play
            const hands = s.order.map((id) => s.hands[id]);
            s.order.forEach((id, i) => {
              s.hands[s.order[nextIndex(i, n, s.direction)]] = hands[i];
            });
            settleLast(s, s.order);
            events.push({ type: 'spin', data: { direction: s.direction } });
            log.push(`Every hand moves to the next player`);
            advance(s, 1);
            break;
          }
          default:
            advance(s, 1);
        }
        break;
      }
    }
    return { state: s, events, log };
  },

  getPublicState(s): CCPublicState {
    return {
      players: s.order.map((id) => ({ id, handCount: s.hands[id].length, calledLast: s.calledLast[id] })),
      currentPlayerId: currentId(s),
      direction: s.direction,
      topCard: top(s),
      activeColor: s.activeColor,
      drawPileCount: s.drawPile.length,
      discardCount: s.discard.length,
      phase: s.phase,
      winnerId: s.winnerId,
      hasDrawn: s.hasDrawn,
      catchable: s.order.filter((id) => s.hands[id].length === 1 && !s.calledLast[id]),
    };
  },

  getPlayerPrivateState(s, pid): CCPrivateState {
    const hand = s.hands[pid] ?? [];
    const isTurn = s.phase === 'playing' && currentId(s) === pid;
    const playableIds = isTurn
      ? hand.filter((c) => (!s.hasDrawn || c.id === s.drawnCardId) && isPlayable(c, top(s), s.activeColor)).map((c) => c.id)
      : [];
    return { hand, playableIds, drawnCardId: isTurn ? s.drawnCardId : null };
  },

  getActivePlayers(s) {
    return s.phase === 'playing' ? [currentId(s)] : [];
  },

  getTimer(s) {
    if (s.phase !== 'playing') return null;
    return { delayMs: s.turnSeconds * 1000, actor: SYSTEM, action: { type: 'timeout', playerId: currentId(s) } };
  },

  removePlayer(s, pid) {
    const log: string[] = [];
    const idx = s.order.indexOf(pid);
    if (idx < 0 || s.phase !== 'playing') return { state: s, events: [], log };
    const wasCurrent = idx === s.current;
    s.order.splice(idx, 1);
    s.drawPile.unshift(...s.hands[pid]);
    s.hands[pid] = [];
    s.forfeited.push(pid);
    log.push(`${s.names[pid]} left the game`);
    const n = s.order.length;
    if (idx < s.current) s.current--;
    if (wasCurrent) {
      s.current = s.direction === 1 ? s.current % n : (idx - 1 + n) % n;
      s.hasDrawn = false;
      s.drawnCardId = null;
    }
    s.current = ((s.current % n) + n) % n;
    if (n === 1) {
      s.phase = 'finished';
      s.winnerId = s.order[0];
      log.push(`${s.names[s.winnerId]} wins!`);
    }
    return { state: s, events: [{ type: 'leave', playerId: pid }], log };
  },

  checkGameOver(s) {
    return s.phase === 'finished';
  },

  calculateResults(s) {
    const points = (id: string) => s.hands[id].reduce((n, c) => n + cardPoints(c), 0);
    const remaining = s.order
      .filter((id) => id !== s.winnerId)
      .sort((a, b) => s.hands[a].length - s.hands[b].length || points(a) - points(b));
    const ranked = [...(s.winnerId ? [s.winnerId] : []), ...remaining];
    const winnerScore = remaining.reduce((n, id) => n + points(id), 0);
    const placements = ranked.map((id, i) => ({
      playerId: id,
      place: i + 1,
      score: id === s.winnerId ? winnerScore : 0,
      detail: id === s.winnerId ? `Emptied hand (+${winnerScore} pts)` : `${s.hands[id].length} cards left`,
    }));
    // forfeited players last, most recent forfeit ranked lowest
    [...s.forfeited].reverse().forEach((id) => {
      placements.push({ playerId: id, place: placements.length + 1, score: 0, detail: 'Left the game' });
    });
    return {
      placements,
      summary: s.winnerId ? `${s.names[s.winnerId]} emptied their hand first` : 'Game ended',
    };
  },
};
