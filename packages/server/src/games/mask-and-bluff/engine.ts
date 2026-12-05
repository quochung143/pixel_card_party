import {
  MB_BASE_THEMES,
  MB_NAMES,
  MB_THEMES,
  MB_WILD,
  packEnabled,
  type GameEventView,
  type MBAction,
  type MBCard,
  type MBClaim,
  type MBMask,
  type MBPrivateState,
  type MBPublicState,
  type MBReveal,
  type MBTheme,
} from '@pixel/shared';
import { shuffle } from '../rng';
import { SYSTEM, fail, isObj, isStrArray, nextIndex, ok, type GameModule, type ProcessResult, type Validation } from '../types';

export const MB_DECK: Partial<Record<MBMask, number>> = { fox: 9, owl: 9, bear: 9, frog: 9, jester: 4 };
/** extra masks per expansion pack */
export const MB_PACKS: Record<string, Partial<Record<MBMask, number>>> = {
  masquerade: { cat: 9, mime: 2 },
  shop: { crown: 2, veil: 3 },
};

export interface MBState {
  names: Record<string, string>;
  order: string[];
  /** themes that can be called this match */
  themes: MBTheme[];
  hands: Record<string, MBCard[]>;
  cracks: Record<string, number>;
  eliminated: Record<string, boolean>;
  elimOrder: string[];
  current: number;
  leaderId: string;
  theme: MBTheme | null;
  stage: MBCard[];
  /** cards of the claim currently open to challenge */
  lastPlayed: MBCard[];
  openClaim: MBClaim | null;
  lastPlayerId: string | null;
  passesInRow: number;
  setAside: MBCard[];
  lastReveal: MBReveal | null;
  maxCracks: number;
  phase: 'playing' | 'finished';
  winnerId: string | null;
  turnSeconds: number;
}

type Internal = MBAction | { type: 'timeout'; playerId: string };

const cur = (s: MBState) => s.order[s.current];
const activeIds = (s: MBState) => s.order.filter((id) => !s.eliminated[id]);

export function isTruthful(cards: MBCard[], theme: MBTheme) {
  return cards.every((c) => c.mask === theme || MB_WILD.includes(c.mask));
}

function nextActive(s: MBState, from: number) {
  let i = from;
  for (let k = 0; k < s.order.length; k++) {
    i = nextIndex(i, s.order.length);
    if (!s.eliminated[s.order[i]]) return i;
  }
  return from;
}

function win(s: MBState, id: string, events: GameEventView[], log: string[]) {
  s.phase = 'finished';
  s.winnerId = id;
  events.push({ type: 'win', playerId: id });
  log.push(`${s.names[id]} wins!`);
}

/** the open claim was accepted (by a play or a pass): claimant wins if their hand is empty */
function acceptClaim(s: MBState, events: GameEventView[], log: string[]) {
  const c = s.openClaim;
  s.openClaim = null;
  s.lastPlayed = [];
  if (c && !s.eliminated[c.playerId] && s.hands[c.playerId].length === 0) win(s, c.playerId, events, log);
}

function eliminate(s: MBState, id: string) {
  s.eliminated[id] = true;
  s.elimOrder.push(id);
  s.setAside.push(...s.hands[id]);
  s.hands[id] = [];
}

function newStage(s: MBState, leaderId: string) {
  s.setAside.push(...s.stage);
  s.stage = [];
  s.theme = null;
  s.openClaim = null;
  s.lastPlayed = [];
  s.lastPlayerId = null;
  s.passesInRow = 0;
  const idx = s.order.indexOf(leaderId);
  s.current = s.eliminated[leaderId] ? nextActive(s, idx) : idx;
  s.leaderId = cur(s);
}

function doPlay(s: MBState, pid: string, cardIds: string[], theme: MBTheme | undefined, events: GameEventView[], log: string[]) {
  const leading = s.theme === null;
  if (!leading) acceptClaim(s, events, log);
  if (s.phase === 'finished') return;
  if (leading) {
    s.theme = theme!;
    s.leaderId = pid;
  }
  const hand = s.hands[pid];
  const cards = cardIds.map(
    (id) =>
      hand.splice(
        hand.findIndex((c) => c.id === id),
        1,
      )[0],
  );
  s.stage.push(...cards);
  s.lastPlayed = cards;
  s.openClaim = { playerId: pid, count: cards.length, theme: s.theme! };
  s.lastPlayerId = pid;
  s.passesInRow = 0;
  events.push({ type: 'play', playerId: pid, data: { count: cards.length, theme: s.theme } });
  log.push(
    `${s.names[pid]} ${leading ? `starts a ${MB_NAMES[s.theme!]} stage and` : ''} plays ${cards.length} card${cards.length > 1 ? 's' : ''} claiming ${MB_NAMES[s.theme!]}`.replace(
      '  ',
      ' ',
    ),
  );
  s.current = nextActive(s, s.current);
}

function doPass(s: MBState, pid: string, events: GameEventView[], log: string[], timedOut = false) {
  acceptClaim(s, events, log);
  log.push(`${s.names[pid]} passes${timedOut ? ' (time)' : ''}`);
  events.push({ type: 'pass', playerId: pid });
  if (s.phase === 'finished') return;
  s.passesInRow++;
  if (s.passesInRow >= activeIds(s).length - 1 && s.lastPlayerId) {
    const leader = s.lastPlayerId;
    log.push(`Everyone passed - the stage is cleared. ${s.names[leader]} leads`);
    events.push({ type: 'clear' });
    newStage(s, leader);
  } else {
    s.current = nextActive(s, s.current);
  }
}

export const maskAndBluff: GameModule<MBState, Internal, MBPublicState, MBPrivateState> = {
  id: 'mask-and-bluff',

  initialize(players, settings, rng) {
    let n = 0;
    const deck: MBCard[] = [];
    const counts: Partial<Record<MBMask, number>> = { ...MB_DECK };
    for (const [pack, extra] of Object.entries(MB_PACKS)) if (packEnabled(settings, 'mask-and-bluff', pack)) Object.assign(counts, extra);
    for (const [mask, count] of Object.entries(counts)) for (let i = 0; i < count!; i++) deck.push({ id: `m${n++}`, mask: mask as MBMask });
    shuffle(deck, rng);
    const per = Math.floor(deck.length / players.length);
    const s: MBState = {
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order: players.map((p) => p.id),
      themes: counts.cat ? [...MB_THEMES] : [...MB_BASE_THEMES],
      hands: {},
      cracks: Object.fromEntries(players.map((p) => [p.id, 0])),
      eliminated: Object.fromEntries(players.map((p) => [p.id, false])),
      elimOrder: [],
      current: rng.int(players.length),
      leaderId: '',
      theme: null,
      stage: [],
      lastPlayed: [],
      openClaim: null,
      lastPlayerId: null,
      passesInRow: 0,
      setAside: [],
      lastReveal: null,
      maxCracks: Number(settings.maxCracks ?? 3),
      phase: 'playing',
      winnerId: null,
      turnSeconds: Number(settings.turnSeconds ?? 40),
    };
    for (const p of players) s.hands[p.id] = deck.splice(0, per);
    s.setAside = deck;
    s.leaderId = cur(s);
    return s;
  },

  parseAction(raw) {
    if (!isObj(raw)) return null;
    switch (raw.type) {
      case 'play':
        if (!isStrArray(raw.cardIds, 3)) return null;
        if (raw.theme !== undefined && !MB_THEMES.includes(raw.theme as MBTheme)) return null;
        return { type: 'play', cardIds: raw.cardIds, theme: raw.theme as MBTheme | undefined };
      case 'pass':
      case 'challenge':
        return { type: raw.type };
      default:
        return null;
    }
  },

  validateAction(s, pid, a): Validation {
    if (s.phase !== 'playing') return fail('The game is over');
    if (a.type === 'timeout') return pid === SYSTEM ? ok() : fail('Not allowed');
    if (s.eliminated[pid] ?? true) return fail('You are not in the game');
    if (cur(s) !== pid) return fail('Not your turn');
    switch (a.type) {
      case 'play': {
        if (a.cardIds.length < 1 || a.cardIds.length > 3) return fail('Play 1 to 3 cards');
        if (new Set(a.cardIds).size !== a.cardIds.length) return fail('Duplicate cards');
        if (!a.cardIds.every((id) => s.hands[pid].some((c) => c.id === id))) return fail('You do not have those cards');
        if (s.theme === null && !a.theme) return fail('Choose a theme for the new stage');
        if (a.theme && !s.themes.includes(a.theme)) return fail('That theme is not in play');
        if (s.theme !== null && a.theme && a.theme !== s.theme) return fail(`The stage theme is ${MB_NAMES[s.theme]}`);
        return ok();
      }
      case 'pass':
        return s.theme === null ? fail('You lead this stage - play some cards') : ok();
      case 'challenge':
        if (!s.openClaim) return fail('There is no claim to challenge');
        if (s.openClaim.playerId === pid) return fail('You cannot challenge yourself');
        return ok();
    }
  },

  processAction(s, pid, a, rng): ProcessResult<MBState> {
    const events: GameEventView[] = [];
    const log: string[] = [];
    switch (a.type) {
      case 'timeout': {
        const p = a.playerId;
        if (s.theme === null) {
          const hand = s.hands[p];
          const card = hand[rng.int(hand.length)];
          const theme = s.themes.includes(card.mask as MBTheme) ? (card.mask as MBTheme) : s.themes[rng.int(s.themes.length)];
          log.push(`${s.names[p]} ran out of time`);
          doPlay(s, p, [card.id], theme, events, log);
        } else doPass(s, p, events, log, true);
        break;
      }
      case 'play':
        doPlay(s, pid, a.cardIds, a.theme, events, log);
        break;
      case 'pass':
        doPass(s, pid, events, log);
        break;
      case 'challenge': {
        const claim = s.openClaim!;
        const truthful = isTruthful(s.lastPlayed, claim.theme);
        const loserId = truthful ? pid : claim.playerId;
        const winnerId = truthful ? claim.playerId : pid;
        const pile = s.stage.length;
        s.lastReveal = { claimantId: claim.playerId, challengerId: pid, cards: s.lastPlayed, truthful, loserId, pileSize: pile };
        events.push({ type: 'reveal', playerId: pid, targetId: claim.playerId, data: { truthful } });
        log.push(
          `${s.names[pid]} challenges ${s.names[claim.playerId]}... ` +
            (truthful ? 'the claim was TRUE!' : 'it was a BLUFF!') +
            ` ${s.names[loserId]} takes ${pile} card${pile === 1 ? '' : 's'}`,
        );
        s.hands[loserId].push(...s.stage);
        s.stage = [];
        s.openClaim = null;
        s.lastPlayed = [];
        const revealed = s.lastReveal.cards;
        const count = (m: MBMask) => revealed.filter((c) => c.mask === m).length;
        // Mime: the claimant heals one Crack per Mime revealed
        const heal = Math.min(count('mime'), s.cracks[claim.playerId]);
        if (heal > 0) {
          s.cracks[claim.playerId] -= heal;
          events.push({ type: 'heal', playerId: claim.playerId });
          log.push(`A Mime heals ${s.names[claim.playerId]}'s mask (${s.cracks[claim.playerId]}/${s.maxCracks})`);
        }
        // honest claim: 1 Crack (+1 per Crown); exposed Veil: 1 Crack even though the bluff was caught
        const cracks = truthful ? 1 + count('crown') : count('veil') > 0 ? 1 : 0;
        if (cracks > 0) {
          s.cracks[pid] += cracks;
          events.push({ type: 'crack', playerId: pid });
          if (!truthful) log.push(`The Veil bites back!`);
          log.push(`${s.names[pid]}'s mask cracks (${s.cracks[pid]}/${s.maxCracks})`);
          if (s.cracks[pid] >= s.maxCracks) {
            eliminate(s, pid);
            events.push({ type: 'eliminated', playerId: pid });
            log.push(`${s.names[pid]}'s mask shatters - eliminated!`);
          }
        }
        if (truthful) {
          if (s.hands[claim.playerId].length === 0) {
            win(s, claim.playerId, events, log);
            break;
          }
        }
        const left = activeIds(s);
        if (left.length === 1) {
          win(s, left[0], events, log);
          break;
        }
        // the challenger may have been eliminated by a Veil: newStage skips to the next active player
        newStage(s, winnerId);
        log.push(`${s.names[s.leaderId]} leads the next stage`);
        break;
      }
    }
    return { state: s, events, log };
  },

  getPublicState(s): MBPublicState {
    return {
      players: s.order.map((id) => ({
        id,
        handCount: s.hands[id].length,
        cracks: s.cracks[id],
        eliminated: s.eliminated[id],
      })),
      currentPlayerId: cur(s),
      themes: s.themes,
      theme: s.theme,
      leaderId: s.leaderId,
      stagePileCount: s.stage.length,
      openClaim: s.openClaim,
      passesInRow: s.passesInRow,
      lastReveal: s.lastReveal,
      setAsideCount: s.setAside.length,
      maxCracks: s.maxCracks,
      phase: s.phase,
      winnerId: s.winnerId,
    };
  },

  getPlayerPrivateState(s, pid): MBPrivateState {
    return { hand: s.hands[pid] ?? [] };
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
    if (s.phase !== 'playing' || s.eliminated[pid] !== false) return { state: s, events, log };
    const wasCurrent = cur(s) === pid;
    eliminate(s, pid);
    const left = activeIds(s);
    if (left.length === 1) {
      win(s, left[0], events, log);
      return { state: s, events, log };
    }
    if (s.openClaim?.playerId === pid) {
      s.openClaim = null;
      s.lastPlayed = [];
    }
    if (wasCurrent) {
      if (s.theme === null) newStage(s, s.order[nextActive(s, s.current)]);
      else {
        acceptClaim(s, events, log);
        if (s.phase === 'playing') {
          if (s.passesInRow >= left.length - 1 && s.lastPlayerId && !s.eliminated[s.lastPlayerId]) newStage(s, s.lastPlayerId);
          else s.current = nextActive(s, s.current);
        }
      }
    } else if (s.lastPlayerId === pid && s.passesInRow >= left.length - 1) {
      newStage(s, cur(s));
    }
    return { state: s, events, log };
  },

  checkGameOver(s) {
    return s.phase === 'finished';
  },

  calculateResults(s) {
    const alive = s.order
      .filter((id) => !s.eliminated[id] && id !== s.winnerId)
      .sort((a, b) => s.hands[a].length - s.hands[b].length || s.cracks[a] - s.cracks[b]);
    const ranked = [...(s.winnerId ? [s.winnerId] : []), ...alive, ...[...s.elimOrder].reverse().filter((id) => id !== s.winnerId)];
    const others = s.order.filter((id) => id !== s.winnerId).reduce((n, id) => n + s.hands[id].length, 0);
    return {
      placements: ranked.map((id, i) => ({
        playerId: id,
        place: i + 1,
        score: id === s.winnerId ? others : 0,
        detail:
          id === s.winnerId
            ? 'Unmasked victory'
            : s.eliminated[id]
              ? 'Mask shattered'
              : `${s.hands[id].length} cards, ${s.cracks[id]} crack${s.cracks[id] === 1 ? '' : 's'}`,
      })),
      summary: s.winnerId ? `${s.names[s.winnerId]} out-bluffed the table` : 'Game ended',
    };
  },
};
