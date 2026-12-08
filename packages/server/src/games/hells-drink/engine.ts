/**
 * Hell's Drink rules engine (server authoritative). The real intensity of every glass, every
 * inspection and every secret trap stay in this state; getPublicState / getPlayerPrivateState
 * only hand out what each player is allowed to know.
 *
 * Turn flow: pick roles -> rounds. A round starts with an event and a card for everyone, then
 * every living player takes one turn: their glasses are poured, the others get one move each
 * while the glasses brew, then the active player plays cards/abilities and drinks one glass.
 * Cards aimed at a player holding a Ban open a short react window; a Solo Challenge opens a duel.
 */
import {
  HD_ABILITIES,
  HD_ABILITY_IDS,
  HD_CARDS,
  HD_CARD_KINDS,
  HD_DEFAULT_CONFIG,
  HD_EVENTS,
  HD_EVENT_IDS,
  HD_ROLES,
  HD_ROLE_IDS,
  HD_TIERS,
  hdStep,
  hdTeamSizes,
  isHDIntensity,
  type GameEventView,
  type HDAbilityId,
  type HDAction,
  type HDCard,
  type HDCardKind,
  type HDConfig,
  type HDDrinkView,
  type HDEventId,
  type HDIntensity,
  type HDMode,
  type HDNote,
  type HDPhase,
  type HDPrivateState,
  type HDPublicState,
  type HDRoleId,
  type HDStats,
  type HDTarget,
  type HDWhen,
} from '@pixel/shared';
import { shuffle, type Rng } from '../rng';
import { SYSTEM, fail, isInt, isObj, isStr, isStrArray, ok, type GameModule, type ProcessResult, type Validation } from '../types';

/* ------------------------------------------------------------------ state */

type GlassOp = 'inc' | 'dec' | 'random' | 'set1' | 'set10';

export interface Glass {
  id: string;
  slot: number;
  value: HDIntensity;
  /** public count of visible changes */
  marks: number;
  mystery: boolean;
  unstable: boolean;
  fake: { value: HDIntensity; by: string } | null;
  allowed: boolean;
  drunk: boolean;
  /** turn the glass was poured in */
  turn: number;
  history: { op: string; by: string; secret: boolean }[];
}

interface Known {
  value: HDIntensity;
  /** glass marks when seen: a later visible change makes it stale */
  marks: number;
}

interface Traps {
  reflect: boolean;
  counter: boolean;
  lastBreath: boolean;
}

export interface HDPlayer {
  id: string;
  name: string;
  role: HDRoleId | null;
  picked: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  left: boolean;
  team: number | null;
  hand: HDCard[];
  cd: Partial<Record<HDAbilityId, number>>;
  roundUses: Partial<Record<HDAbilityId, number>>;
  matchUses: Partial<Record<HDAbilityId, number>>;
  /** damage blocked from the next drink (Shield) */
  shield: number;
  /** damage blocked from the next drink (Counter Attack) */
  guard: number;
  traps: Traps;
  lastBreathUsed: boolean;
  /** own turn ends still under Target Lock */
  lockTurns: number;
  forcedNext: boolean;
  gamble: boolean;
  penalty: number;
  /** reflected glass effects, applied to the next pour */
  hexes: GlassOp[];
  acted: boolean;
  done: boolean;
  outOrder: number | null;
  charmUsed: boolean;
  sleightUsed: boolean;
  noseUsed: boolean;
  known: Record<string, Known>;
  notes: HDNote[];
  stats: HDStats;
}

type Source = { kind: 'card'; card: HDCardKind } | { kind: 'ability'; ability: HDAbilityId };

interface Params {
  glassIds: string[];
  targetIds: string[];
  value?: HDIntensity;
}

interface Pending {
  source: Source;
  userId: string;
  victimId: string;
  params: Params;
  resume: 'brew' | 'drink';
}

interface Duel {
  a: string;
  b: string;
  glasses: Record<string, HDIntensity[]>;
  picks: Record<string, number>;
  result: { values: Record<string, HDIntensity>; damage: Record<string, number>; loserId: string | null } | null;
}

export interface HDState {
  cfg: HDConfig;
  mode: HDMode;
  teamBonus: 'hp' | 'card' | 'none';
  eventsOn: boolean;
  /** false: no turn timers, the game waits for the players (the reveal still moves on) */
  timeLimits: boolean;
  players: HDPlayer[];
  order: string[];
  dir: 1 | -1;
  phase: HDPhase;
  round: number;
  turn: number;
  /** bumps on every phase entry, for timer keys */
  seq: number;
  activeId: string | null;
  event: HDEventId | null;
  glasses: Glass[];
  deck: HDCard[];
  discard: HDCard[];
  nextCard: number;
  nextNote: number;
  outCount: number;
  pending: Pending | null;
  duel: Duel | null;
  lastDrink: HDDrinkView | null;
  winners: string[];
  winnerTeam: number | null;
  mvpId: string | null;
}

type Internal = HDAction | { type: 'timeout' };

interface Ctx {
  s: HDState;
  rng: Rng;
  events: GameEventView[];
  log: string[];
  /** shared knock-out number for simultaneous knock-outs */
  batch?: number;
}

export const HD_TEAM_NAMES = ['Crimson', 'Gold'] as const;

/* ---------------------------------------------------------------- helpers */

const pl = (s: HDState, id: string) => s.players.find((p) => p.id === id)!;
const living = (s: HDState) => s.players.filter((p) => p.alive);
const handLimit = (s: HDState, p: HDPlayer) => (p.role === 'shark' ? s.cfg.cardSharkHandSize : s.cfg.handSize);
const glassOf = (s: HDState, id: string) => s.glasses.find((g) => g.id === id && !g.drunk);
const isOpponent = (s: HDState, a: string, b: string) => a !== b && (s.mode === 'solo' || pl(s, a).team !== pl(s, b).team);
const isAlly = (s: HDState, a: string, b: string) => a === b || (s.mode === 'team' && pl(s, a).team === pl(s, b).team);
const blocks = (s: HDState, p: HDPlayer) => p.role === 'bodyguard' && (s.event === 'cursed' || s.event === 'double-hell');
const sourceName = (src: Source) => (src.kind === 'card' ? HD_CARDS[src.card].name : HD_ABILITIES[src.ability].name);
const sourceKey = (src: Source): string => (src.kind === 'card' ? src.card : src.ability);

function weighted<K extends string | number>(rng: Rng, entries: [K, number][]): K {
  const total = entries.reduce((n, [, w]) => n + Math.max(0, w), 0);
  if (total <= 0) return entries[0][0];
  let r = rng.int(total);
  for (const [k, w] of entries) {
    r -= Math.max(0, w);
    if (r < 0) return k;
  }
  return entries[entries.length - 1][0];
}

function pour(s: HDState, rng: Rng): HDIntensity {
  return weighted(
    rng,
    HD_TIERS.map((t) => [t, s.cfg.intensityWeights[t]] as [HDIntensity, number]),
  );
}

function note(c: Ctx, p: HDPlayer, text: string, vars?: Record<string, string | number>) {
  p.notes.push({ id: ++c.s.nextNote, text, ...(vars ? { vars } : {}) });
  if (p.notes.length > 8) p.notes.splice(0, p.notes.length - 8);
}

function buildDeck(cfg: HDConfig): HDCardKind[] {
  const kinds: HDCardKind[] = [];
  for (const k of HD_CARD_KINDS) for (let i = 0; i < cfg.rarityCopies[HD_CARDS[k].rarity]; i++) kinds.push(k);
  return kinds;
}

/** draws one card for the player: false for the Oracle, a full hand or an empty deck */
function drawCard(c: Ctx, p: HDPlayer): boolean {
  const { s, rng } = c;
  if (!p.alive || p.role === 'oracle' || p.hand.length >= handLimit(s, p)) return false;
  if (!s.deck.length) {
    if (!s.discard.length) return false;
    s.deck = shuffle(s.discard, rng);
    s.discard = [];
    c.events.push({ type: 'reshuffle' });
  }
  p.hand.push(s.deck.pop()!);
  return true;
}

function giveCard(s: HDState, p: HDPlayer, kind: HDCardKind) {
  p.hand.push({ id: `c${++s.nextCard}`, kind });
}

/* ------------------------------------------------------------- hp changes */

function knockOut(c: Ctx, p: HDPlayer) {
  const { s } = c;
  p.alive = false;
  p.hp = 0;
  p.outOrder = c.batch ?? ++s.outCount;
  s.discard.push(...p.hand);
  p.hand = [];
  p.traps = { reflect: false, counter: false, lastBreath: false };
  c.events.push({ type: 'out', playerId: p.id });
  c.log.push(p.left ? `${p.name} left the game` : `${p.name} is knocked out!`);
}

/** deals damage (Last Breath applies); returns the damage dealt */
function hurt(c: Ctx, p: HDPlayer, amount: number, attackerId?: string): number {
  if (!p.alive || amount <= 0) return 0;
  let dealt: number;
  if (p.hp - amount <= 0 && p.traps.lastBreath) {
    dealt = p.hp - 1;
    p.hp = 1;
    p.traps.lastBreath = false;
    c.events.push({ type: 'last-breath', playerId: p.id });
    c.log.push(`${p.name} is saved by Last Breath!`);
  } else {
    dealt = Math.min(p.hp, amount);
    p.hp -= dealt;
  }
  p.stats.damageTaken += dealt;
  if (attackerId && attackerId !== p.id) pl(c.s, attackerId).stats.damageDealt += dealt;
  c.events.push({ type: 'hurt', playerId: p.id, data: { amount: dealt } });
  if (p.hp <= 0) knockOut(c, p);
  return dealt;
}

function heal(c: Ctx, p: HDPlayer, amount: number): number {
  if (!p.alive) return 0;
  const healed = Math.max(0, Math.min(amount, p.maxHp - p.hp));
  p.hp += healed;
  p.stats.healed += healed;
  if (healed) {
    c.events.push({ type: 'heal', playerId: p.id, data: { amount: healed } });
    c.log.push(`${p.name} restores ${healed} HP`);
  }
  return healed;
}

/* ------------------------------------------------------------ glass ops */

function know(p: HDPlayer, g: Glass) {
  p.known[g.id] = { value: g.value, marks: g.marks };
}

/** visible changes leave a mark; the Illusionist hides the first change of each round */
function changeIsSecret(c: Ctx, userId: string | null, secret: boolean): boolean {
  if (secret || !userId) return secret;
  const u = pl(c.s, userId);
  if (u.role === 'illusionist' && !u.sleightUsed) {
    u.sleightUsed = true;
    note(c, u, 'Sleight of Hand: nobody saw your change.');
    return true;
  }
  return false;
}

function modify(c: Ctx, g: Glass, op: GlassOp, userId: string | null, secret = false) {
  const { s, rng } = c;
  const user = userId ? pl(s, userId) : null;
  const before = user?.known[g.id];
  const wasFresh = !!before && before.marks === g.marks;
  if (op === 'inc') g.value = hdStep(g.value, 1);
  else if (op === 'dec') g.value = hdStep(g.value, -1);
  else if (op === 'random') g.value = pour(s, rng);
  else g.value = op === 'set1' ? 1 : 10;
  const hidden = changeIsSecret(c, userId, secret);
  if (!hidden) g.marks++;
  g.history.push({ op, by: userId ?? SYSTEM, secret: hidden });
  c.events.push({ type: 'glass', data: { glassId: g.id, op: hidden ? 'secret' : op } });
  if (!user) return;
  if (op === 'set1' || op === 'set10' || (op !== 'random' && wasFresh)) know(user, g);
  if (op === 'dec' && user.role === 'alchemist' && s.event !== 'fog') {
    know(user, g);
    note(c, user, 'Assayer: glass {n} is now {v}.', { n: g.slot, v: g.value });
  }
}

function swapValues(c: Ctx, a: Glass, b: Glass, userId: string) {
  const u = pl(c.s, userId);
  const ka = u.known[a.id]?.marks === a.marks ? u.known[a.id] : null;
  const kb = u.known[b.id]?.marks === b.marks ? u.known[b.id] : null;
  [a.value, b.value] = [b.value, a.value];
  const hidden = changeIsSecret(c, userId, false);
  for (const g of [a, b]) {
    if (!hidden) g.marks++;
    g.history.push({ op: 'swap', by: userId, secret: hidden });
  }
  delete u.known[a.id];
  delete u.known[b.id];
  if (ka) u.known[b.id] = { value: ka.value, marks: b.marks };
  if (kb) u.known[a.id] = { value: kb.value, marks: a.marks };
  c.events.push({ type: 'swap', data: { glassIds: [a.id, b.id], secret: hidden } });
}

/** False Identity: everything the others know or see about a and b trades places */
function swapIdentity(c: Ctx, a: Glass, b: Glass, userId: string) {
  const { s } = c;
  [a.marks, b.marks] = [b.marks, a.marks];
  [a.fake, b.fake] = [b.fake, a.fake];
  [a.mystery, b.mystery] = [b.mystery, a.mystery];
  for (const p of s.players) {
    if (p.id === userId) {
      // the Illusionist keeps the truth
      if (p.known[a.id]) p.known[a.id].marks = a.marks;
      if (p.known[b.id]) p.known[b.id].marks = b.marks;
      continue;
    }
    const ka = p.known[a.id];
    const kb = p.known[b.id];
    delete p.known[a.id];
    delete p.known[b.id];
    if (ka) p.known[b.id] = ka;
    if (kb) p.known[a.id] = kb;
  }
  c.events.push({ type: 'illusion', data: { glassIds: [a.id, b.id] } });
}

function inspect(c: Ctx, p: HDPlayer, g: Glass) {
  know(p, g);
  note(c, p, 'Glass {n} is {v}.', { n: g.slot, v: g.value });
}

/* ------------------------------------------------------------ match end */

function mvpScore(s: HDState, p: HDPlayer) {
  const st = p.stats;
  return st.sabotage * 2 + st.damageDealt + st.cardsPlayed + st.abilitiesUsed + (p.alive ? p.hp : 0) + (s.winners.includes(p.id) ? 10 : 0);
}

function finish(c: Ctx) {
  const { s } = c;
  s.phase = 'finished';
  s.pending = null;
  let best: HDPlayer | null = null;
  for (const p of s.players) if (!best || mvpScore(s, p) > mvpScore(s, best)) best = p;
  s.mvpId = best?.id ?? null;
  c.events.push({ type: 'win', data: { winnerIds: s.winners } });
  if (!s.winners.length) c.log.push('Nobody survives...');
  else if (s.mode === 'team' && s.winnerTeam !== null) c.log.push(`Team ${HD_TEAM_NAMES[s.winnerTeam]} wins!`);
  else
    c.log.push(
      `${s.players
        .filter((p) => s.winners.includes(p.id))
        .map((p) => p.name)
        .join(' and ')} wins!`,
    );
}

/** ends the match when one player (or team) is left standing; true when it is over */
function checkOver(c: Ctx): boolean {
  const { s } = c;
  if (s.phase === 'finished') return true;
  if (s.phase === 'pick') return false;
  const alive = living(s);
  if (s.mode === 'solo') {
    if (alive.length > 1) return false;
    if (alive.length) s.winners = [alive[0].id];
    else {
      const last = Math.max(...s.players.filter((p) => !p.left).map((p) => p.outOrder ?? 0), 0);
      s.winners = s.players.filter((p) => !p.left && p.outOrder === last).map((p) => p.id);
    }
  } else {
    const teams = new Set(alive.map((p) => p.team));
    if (teams.size > 1) return false;
    if (alive.length) s.winnerTeam = alive[0].team;
    else {
      const lastOut = [...s.players].sort((a, b) => (b.outOrder ?? 0) - (a.outOrder ?? 0))[0];
      s.winnerTeam = lastOut?.team ?? null;
    }
    s.winners = s.players.filter((p) => p.team === s.winnerTeam && !p.left).map((p) => p.id);
  }
  finish(c);
  return true;
}

/* ------------------------------------------------------------ turn flow */

function startMatch(c: Ctx) {
  const { s, rng } = c;
  s.order = shuffle(
    s.players.filter((p) => !p.left).map((p) => p.id),
    rng,
  );
  for (const p of s.players) {
    if (p.left) continue;
    if (!p.role) p.role = HD_ROLE_IDS[rng.int(HD_ROLE_IDS.length)];
    c.log.push(`${p.name} is the ${HD_ROLES[p.role].name}`);
  }
  if (s.mode === 'team') {
    const sizes = [0, 1].map((t) => s.players.filter((p) => p.team === t && !p.left).length);
    if (sizes[0] !== sizes[1] && s.teamBonus !== 'none') {
      const small = sizes[0] < sizes[1] ? 0 : 1;
      for (const p of s.players.filter((x) => x.team === small && !x.left)) {
        if (s.teamBonus === 'card' && p.role !== 'oracle') giveCard(s, p, 'shield');
        else {
          p.maxHp += s.cfg.teamBonusHp;
          p.hp += s.cfg.teamBonusHp;
        }
      }
    }
  }
  for (const p of s.players) for (let i = 0; i < s.cfg.startCards; i++) drawCard(c, p);
  c.events.push({ type: 'start' });
  c.log.push('The match begins!');
  if (checkOver(c)) return;
  startRound(c);
}

function pickEvent(c: Ctx): HDEventId | null {
  const { s, rng } = c;
  if (!s.eventsOn) return null;
  const entries = HD_EVENT_IDS.map((id) => [id, s.cfg.eventWeights[id] ?? 0] as [HDEventId, number]).filter(([, w]) => w > 0);
  return entries.length ? weighted(rng, entries) : null;
}

function startRound(c: Ctx) {
  const { s, rng } = c;
  const last = s.activeId;
  s.round++;
  for (const p of s.players) {
    p.done = false;
    p.roundUses = {};
    p.charmUsed = false;
    p.sleightUsed = false;
    p.noseUsed = false;
  }
  s.event = pickEvent(c);
  c.events.push({ type: 'round', data: { round: s.round, event: s.event } });
  c.log.push(s.event ? `Round ${s.round}: ${HD_EVENTS[s.event].name}` : `Round ${s.round} begins`);
  switch (s.event) {
    case 'blessed':
      for (const p of living(s)) heal(c, p, s.cfg.blessedHeal);
      break;
    case 'cursed': {
      c.batch = ++s.outCount;
      for (const p of living(s)) {
        if (blocks(s, p)) continue;
        hurt(c, p, s.cfg.cursedDamage);
        c.log.push(`${p.name} loses ${s.cfg.cursedDamage} HP`);
      }
      c.batch = undefined;
      break;
    }
    case 'mercy': {
      const low = Math.min(...living(s).map((p) => p.hp));
      for (const p of living(s).filter((x) => x.hp === low)) heal(c, p, s.cfg.mercyHeal);
      break;
    }
    case 'chaos':
      shuffle(s.order, rng);
      c.log.push('The turn order is shuffled');
      break;
  }
  if (checkOver(c)) return;
  for (const p of living(s)) {
    drawCard(c, p);
    if (s.event === 'festival') drawCard(c, p);
  }
  // first turn: the first seat in round 1, then whoever comes after the last player
  const n = s.order.length;
  const from = last ? s.order.indexOf(last) : -s.dir;
  for (let k = 1; k <= n; k++) {
    const id = s.order[(((from + k * s.dir) % n) + n) % n];
    if (pl(s, id).alive) return startTurn(c, id);
  }
}

function startTurn(c: Ctx, pid: string) {
  const { s, rng } = c;
  const a = pl(s, pid);
  s.turn++;
  s.seq++;
  s.activeId = pid;
  s.lastDrink = null;
  s.pending = null;
  s.duel = null;
  for (const id of Object.keys(a.cd) as HDAbilityId[]) a.cd[id] = Math.max(0, (a.cd[id] ?? 0) - 1);
  for (const p of s.players) {
    p.acted = false;
    p.known = {};
  }
  // pour
  const count = s.event === 'storm' ? 6 : s.cfg.glassMin + rng.int(s.cfg.glassMax - s.cfg.glassMin + 1);
  s.glasses = Array.from({ length: count }, (_, i) => ({
    id: `g${s.turn}-${i + 1}`,
    slot: i + 1,
    value: pour(s, rng),
    marks: 0,
    mystery: false,
    unstable: s.event === 'unstable',
    fake: null,
    allowed: true,
    drunk: false,
    turn: s.turn,
    history: [],
  }));
  if (s.event === 'mystery') {
    const g = s.glasses[rng.int(count)];
    modify(c, g, (['inc', 'dec', 'random'] as const)[rng.int(3)], null, true);
    g.mystery = true;
  }
  for (const op of a.hexes) {
    const g = s.glasses[rng.int(count)];
    modify(c, g, op, null);
    note(c, a, 'A reflected effect changed glass {n}.', { n: g.slot });
  }
  a.hexes = [];
  if (a.forcedNext) {
    a.forcedNext = false;
    const pair = shuffle([...s.glasses], rng).slice(0, 2);
    for (const g of s.glasses) g.allowed = pair.includes(g);
    const slots = pair.map((g) => g.slot).sort((x, y) => x - y);
    c.log.push(`${a.name} must drink glass ${slots[0]} or ${slots[1]}`);
  }
  // passives
  if (s.event !== 'fog') {
    if (a.role === 'oracle') {
      const g = s.glasses[rng.int(count)];
      know(a, g);
      note(c, a, 'Future Sight: glass {n} is {v}.', { n: g.slot, v: g.value });
    }
    if (a.role === 'mixologist' && !a.noseUsed) {
      a.noseUsed = true;
      note(c, a, 'Keen Nose: {n} of your glasses are 9 or higher.', { n: s.glasses.filter((g) => g.value >= 9).length });
    }
  }
  if (s.event !== 'shortage' && rng.int(100) < s.cfg.turnDrawChance && drawCard(c, a)) c.log.push(`${a.name} draws a card`);
  c.events.push({ type: 'turn', playerId: pid, data: { count } });
  c.log.push(`Turn of ${a.name}: ${count} glasses are poured`);
  s.phase = living(s).some((p) => p.id !== pid) ? 'brew' : 'drink';
}

function maybeEndBrew(c: Ctx) {
  const { s } = c;
  if (s.phase === 'brew' && living(s).every((p) => p.id === s.activeId || p.acted)) beginDrink(c);
}

function beginDrink(c: Ctx) {
  const { s, rng } = c;
  if (s.event === 'unstable') {
    let changed = 0;
    for (const g of s.glasses) {
      if (rng.int(100) < s.cfg.unstableChance) {
        g.value = pour(s, rng);
        g.history.push({ op: 'unstable', by: SYSTEM, secret: true });
        changed++;
      }
    }
    if (changed) c.events.push({ type: 'unstable' });
    c.log.push('The mixture bubbles...');
  }
  s.phase = 'drink';
  s.seq++;
}

function drink(c: Ctx, glassId: string) {
  const { s, rng } = c;
  const cfg = s.cfg;
  const a = pl(s, s.activeId!);
  const g = s.glasses.find((x) => x.id === glassId)!;
  g.drunk = true;
  let dmg = cfg.damage[g.value];
  if (a.role === 'poison' && g.value === 9) dmg = Math.max(0, dmg - 1);
  if (a.role === 'fortune' && g.value === 10 && !a.charmUsed) {
    a.charmUsed = true;
    dmg = cfg.damage[9];
    c.log.push(`${a.name}'s Lucky Charm softens the 10`);
  }
  if (s.event === 'double-hell' && !blocks(s, a)) dmg = Math.floor(dmg * cfg.doubleHellMultiplier);
  if (a.gamble) {
    a.gamble = false;
    if (rng.int(2) === 0) {
      dmg = 0;
      c.events.push({ type: 'gamble', playerId: a.id, data: { win: true } });
      c.log.push('Double or Nothing: nothing!');
      if (a.role === 'gambler') drawCard(c, a);
    } else {
      dmg *= 2;
      c.events.push({ type: 'gamble', playerId: a.id, data: { win: false } });
      c.log.push('Double or Nothing: double!');
    }
  }
  dmg += a.penalty;
  a.penalty = 0;
  const blocked = Math.min(a.shield + a.guard, dmg);
  a.shield = 0;
  a.guard = 0;
  dmg -= blocked;
  a.stats.drinks++;
  c.log.push(`${a.name} drinks glass ${g.slot}: intensity ${g.value}, ${dmg} damage`);
  c.events.push({ type: 'drink', playerId: a.id, data: { glassId: g.id, value: g.value, damage: dmg, blocked } });
  const dealt = hurt(c, a, dmg);
  s.lastDrink = { playerId: a.id, glassId: g.id, value: g.value, damage: dealt, skipped: false };
  toReveal(c);
}

/** the turn is over: show every glass for a moment */
function toReveal(c: Ctx, skipped = false) {
  const { s } = c;
  if (skipped && s.activeId) s.lastDrink = { playerId: s.activeId, glassId: null, value: null, damage: 0, skipped: true };
  s.pending = null;
  s.duel = null;
  if (checkOver(c)) return;
  s.phase = 'reveal';
  s.seq++;
}

function endTurn(c: Ctx) {
  const { s } = c;
  const a = pl(s, s.activeId!);
  a.done = true;
  a.gamble = false;
  if (a.lockTurns > 0) a.lockTurns--;
  if (checkOver(c)) return;
  const n = s.order.length;
  const idx = s.order.indexOf(a.id);
  for (let k = 1; k <= n; k++) {
    const id = s.order[(((idx + k * s.dir) % n) + n) % n];
    const p = pl(s, id);
    if (p.alive && !p.done) return startTurn(c, id);
  }
  startRound(c);
}

/** after any move: end the match, the turn or the brewing when due */
function afterMove(c: Ctx) {
  const { s } = c;
  if (checkOver(c)) return;
  if (s.phase !== 'brew' && s.phase !== 'drink') return;
  if (!pl(s, s.activeId!).alive) return toReveal(c, true);
  maybeEndBrew(c);
}

/* ------------------------------------------------------------ effects */

/** the opponent a card or ability is aimed at (null if it hurts nobody) */
function victimOf(s: HDState, userId: string, target: HDTarget, hostile: boolean, prm: Params): string | null {
  if (!hostile) return null;
  if (target === 'player') return prm.targetIds[0];
  const owner = s.activeId;
  return owner && isOpponent(s, userId, owner) ? owner : null;
}

function resolveHostile(c: Ctx, src: Source, userId: string, victimId: string, prm: Params) {
  const { s } = c;
  const v = pl(s, victimId);
  const u = pl(s, userId);
  if (v.alive && v.traps.reflect) {
    v.traps.reflect = false;
    c.events.push({ type: 'reflect', playerId: v.id, targetId: u.id });
    c.log.push(`${v.name}'s Reflection bounces ${sourceName(src)} back at ${u.name}!`);
    reflect(c, src, u, v);
    return;
  }
  if (v.alive && v.traps.counter) {
    v.traps.counter = false;
    v.guard += s.cfg.counterBlock;
    c.events.push({ type: 'counter', playerId: v.id, targetId: u.id });
    c.log.push(`${v.name}'s Counter Attack hits ${u.name}!`);
    hurt(c, u, s.cfg.counterDamage, v.id);
  }
  u.stats.sabotage++;
  apply(c, src, userId, prm);
}

function reflect(c: Ctx, src: Source, u: HDPlayer, v: HDPlayer) {
  const { s, rng } = c;
  const key = sourceKey(src);
  const hex: Partial<Record<string, GlassOp>> = {
    injection: 'inc',
    contamination: 'inc',
    toxic: 'inc',
    devil: 'set10',
    chaos: 'random',
    rewrite: 'random',
  };
  if (hex[key]) {
    u.hexes.push(hex[key]);
    return;
  }
  if (key === 'forced' || key === 'forced-choice') u.forcedNext = true;
  else if (key === 'lock') u.lockTurns = u.id === s.activeId ? 2 : 1;
  else if (key === 'theft') {
    if (u.hand.length && v.role !== 'oracle' && v.hand.length < handLimit(s, v)) {
      v.hand.push(u.hand.splice(rng.int(u.hand.length), 1)[0]);
      c.log.push(`${v.name} steals a card from ${u.name}`);
    }
  } else c.log.push(`${sourceName(src)} fizzles`);
}

function startDuel(c: Ctx, a: string, b: string) {
  const { s } = c;
  const mk = () => Array.from({ length: s.cfg.duelGlasses }, () => pour(s, c.rng));
  s.duel = { a, b, glasses: { [a]: mk(), [b]: mk() }, picks: {}, result: null };
  s.phase = 'duel';
  s.seq++;
  c.events.push({ type: 'duel', playerId: a, targetId: b });
}

function resolveDuel(c: Ctx) {
  const { s } = c;
  const d = s.duel!;
  const values: Record<string, HDIntensity> = {};
  const damage: Record<string, number> = {};
  for (const id of [d.a, d.b]) {
    values[id] = d.glasses[id][d.picks[id] ?? 0];
    damage[id] = s.cfg.damage[values[id]];
  }
  const A = pl(s, d.a);
  const B = pl(s, d.b);
  c.log.push(`Solo Challenge: ${A.name} takes ${damage[d.a]}, ${B.name} takes ${damage[d.b]}`);
  hurt(c, A, damage[d.a]);
  hurt(c, B, damage[d.b]);
  const loserId = damage[d.a] === damage[d.b] ? null : damage[d.a] > damage[d.b] ? d.a : d.b;
  if (loserId) {
    const winner = loserId === d.a ? d.b : d.a;
    c.log.push(`${pl(s, loserId).name} loses the duel and ${s.cfg.challengePenalty} more HP`);
    hurt(c, pl(s, loserId), s.cfg.challengePenalty, winner);
  } else c.log.push('The duel is a tie');
  d.result = { values, damage, loserId };
  c.events.push({ type: 'duel-end', data: { loserId } });
  s.phase = 'drink';
  s.seq++;
  afterMove(c);
}

function apply(c: Ctx, src: Source, userId: string, prm: Params) {
  const { s, rng } = c;
  const u = pl(s, userId);
  const g = prm.glassIds.map((id) => glassOf(s, id)!).filter(Boolean);
  const t = prm.targetIds.map((id) => pl(s, id));
  switch (sourceKey(src)) {
    case 'inspector':
    case 'second-sight':
    case 'double-vision':
      for (const x of g) inspect(c, u, x);
      break;
    case 'mind-reader': {
      const a = pl(s, s.activeId!);
      let n = 0;
      for (const [id, k] of Object.entries(a.known)) {
        const x = glassOf(s, id);
        if (x && k.marks === x.marks) {
          u.known[id] = { ...k };
          n++;
        }
      }
      const open = s.glasses.filter((x) => !x.drunk);
      if (open.length) inspect(c, u, open[rng.int(open.length)]);
      note(c, u, 'Mind Reader: you learned {n} of their findings.', { n });
      break;
    }
    case 'fake-info':
      g[0].fake = { value: prm.value!, by: userId };
      c.events.push({ type: 'fake', data: { glassId: g[0].id } });
      break;
    case 'purify':
    case 'transform':
      modify(c, g[0], 'dec', userId);
      break;
    case 'dilution':
      for (const x of g) modify(c, x, 'dec', userId);
      break;
    case 'injection':
      modify(c, g[0], 'inc', userId);
      break;
    case 'toxic':
      modify(c, g[0], 'inc', userId, true);
      break;
    case 'exchange':
    case 'mix':
      swapValues(c, g[0], g[1], userId);
      break;
    case 'chaos':
    case 'rewrite':
      modify(c, g[0], 'random', userId);
      break;
    case 'holy-water':
      modify(c, g[0], 'set1', userId);
      break;
    case 'devil':
      modify(c, g[0], 'set10', userId);
      break;
    case 'contamination': {
      const open = s.glasses.filter((x) => !x.drunk);
      if (open.length) modify(c, open[rng.int(open.length)], 'inc', userId);
      break;
    }
    case 'false-identity':
      swapIdentity(c, g[0], g[1], userId);
      break;
    case 'challenge':
      startDuel(c, userId, t[0].id);
      break;
    case 'forced':
    case 'forced-choice':
      t[0].forcedNext = true;
      break;
    case 'lock':
      t[0].lockTurns = t[0].id === s.activeId ? 2 : 1;
      break;
    case 'theft': {
      const victim = t[0];
      if (victim.hand.length && u.hand.length < handLimit(s, u)) {
        u.hand.push(victim.hand.splice(rng.int(victim.hand.length), 1)[0]);
        c.log.push(`${u.name} steals a card from ${victim.name}`);
      }
      break;
    }
    case 'skip':
      c.log.push(`${u.name} skips the drink`);
      toReveal(c, true);
      break;
    case 'reverse':
      s.dir = s.dir === 1 ? -1 : 1;
      c.log.push('The turn order is reversed');
      break;
    case 'swap-fate': {
      const [i, j] = t.map((p) => s.order.indexOf(p.id));
      [s.order[i], s.order[j]] = [s.order[j], s.order[i]];
      c.log.push(`${t[0].name} and ${t[1].name} swap places in the turn order`);
      break;
    }
    case 'shield':
    case 'guard':
      t[0].shield += s.cfg.shieldBlock;
      break;
    case 'second-chance':
      heal(c, t[0], s.cfg.secondChanceHeal);
      break;
    case 'reflection':
      u.traps.reflect = true;
      break;
    case 'counter':
      u.traps.counter = true;
      break;
    case 'last-breath':
      u.traps.lastBreath = true;
      u.lastBreathUsed = true;
      break;
    case 'predict': {
      const right = g[0].value === prm.value;
      if (right) {
        note(c, u, 'Your prediction was right: glass {n} is {v}.', { n: g[0].slot, v: g[0].value });
        c.log.push(`${u.name}'s prediction is right!`);
        heal(c, u, s.cfg.fortuneHeal);
      } else {
        u.penalty += s.cfg.fortunePenalty;
        note(c, u, 'Your prediction was wrong: glass {n} is not {v}.', { n: g[0].slot, v: prm.value! });
        c.log.push(`${u.name}'s prediction is wrong`);
      }
      break;
    }
    case 'double':
      u.gamble = true;
      break;
  }
}

/* ------------------------------------------------------------ validation */

function checkTiming(s: HDState, pid: string, when: HDWhen): string | null {
  const p = pl(s, pid);
  if (!p.alive) return 'You are out of the game';
  if (when === 'react') return 'Ban is played when a card is aimed at you';
  if (s.phase === 'drink') {
    if (pid !== s.activeId) return 'Wait for the next brewing';
    if (when === 'others') return "Use this while another player's glasses brew";
    return null;
  }
  if (s.phase === 'brew') {
    if (pid === s.activeId) return 'Your glasses are still brewing';
    if (p.acted) return 'You already made your move this brewing';
    if (when === 'own') return 'You can only use this on your own turn';
    return null;
  }
  return 'You cannot do that now';
}

function checkTargets(s: HDState, pid: string, target: HDTarget, prm: Params): string | null {
  const glassCount = target === 'glass' || target === 'glass-value' ? 1 : target === 'glass2' ? 2 : 0;
  if (glassCount) {
    if (prm.glassIds.length !== glassCount || new Set(prm.glassIds).size !== glassCount)
      return glassCount === 1 ? 'Pick one glass' : 'Pick two different glasses';
    if (!prm.glassIds.every((id) => glassOf(s, id))) return 'That glass is not on the table';
  }
  if (target === 'glass-value' && !isHDIntensity(prm.value)) return 'Pick an intensity';
  const alive = (id: string) => s.players.some((p) => p.id === id && p.alive);
  if (target === 'player') {
    const [id] = prm.targetIds;
    if (prm.targetIds.length !== 1 || !alive(id)) return 'Pick a player still in the game';
    if (!isOpponent(s, pid, id)) return 'Pick an opponent';
  }
  if (target === 'player2' && (prm.targetIds.length !== 2 || prm.targetIds[0] === prm.targetIds[1] || !prm.targetIds.every(alive)))
    return 'Pick two players still in the game';
  if (target === 'ally') {
    const [id] = prm.targetIds;
    if (prm.targetIds.length !== 1 || !alive(id) || !isAlly(s, pid, id)) return 'Pick yourself or a teammate';
  }
  return null;
}

function validateCard(s: HDState, pid: string, cardId: string, prm: Params): Validation {
  const p = pl(s, pid);
  const c = p.hand.find((x) => x.id === cardId);
  if (!c) return fail('You do not have that card');
  const def = HD_CARDS[c.kind];
  const timing = checkTiming(s, pid, def.when);
  if (timing) return fail(timing);
  if (def.inspect && s.event === 'fog') return fail("Hell's Fog: glasses cannot be inspected this round");
  const bad = checkTargets(s, pid, def.target, prm);
  if (bad) return fail(bad);
  switch (c.kind) {
    case 'mind-reader':
      if (!isOpponent(s, pid, s.activeId!)) return fail("Mind Reader only reads an opponent's mind");
      break;
    case 'contamination':
    case 'chaos':
      if (!s.glasses.some((g) => !g.drunk)) return fail('That glass is not on the table');
      break;
    case 'reflection':
      if (p.traps.reflect) return fail('Your Reflection is already set');
      break;
    case 'counter':
      if (p.traps.counter) return fail('Your Counter Attack is already set');
      break;
    case 'last-breath':
      if (p.lastBreathUsed) return fail('Last Breath can only be used once per match');
      break;
  }
  return ok();
}

function validateAbility(s: HDState, pid: string, id: HDAbilityId, prm: Params): Validation {
  const p = pl(s, pid);
  const def = HD_ABILITIES[id];
  if (def.role !== p.role) return fail('Your role does not have that ability');
  const timing = checkTiming(s, pid, def.when);
  if (timing) return fail(timing);
  if (s.event === 'silent') return fail('Silent Round: role abilities are disabled');
  if (p.lockTurns > 0) return fail('You are under Target Lock');
  if ((p.cd[id] ?? 0) > 0) return fail('That ability is cooling down');
  if (def.perRound && (p.roundUses[id] ?? 0) >= def.perRound) return fail('You already used that ability this round');
  if (def.perMatch && (p.matchUses[id] ?? 0) >= def.perMatch) return fail('You already used that ability this match');
  if (def.inspect && s.event === 'fog') return fail("Hell's Fog: glasses cannot be inspected this round");
  const bad = checkTargets(s, pid, def.target, prm);
  if (bad) return fail(bad);
  if (id === 'toxic' && !isOpponent(s, pid, s.activeId!)) return fail("Toxic Formula only works on an opponent's glasses");
  if (id === 'double' && p.gamble) return fail('Double or Nothing is already set');
  if (id === 'theft') {
    if (!pl(s, prm.targetIds[0]).hand.length) return fail('They have no cards');
    if (p.hand.length >= handLimit(s, p)) return fail('Your hand is full');
  }
  return ok();
}

/* --------------------------------------------------------------- actions */

function params(a: { glassIds?: string[]; targetIds?: string[]; value?: HDIntensity }): Params {
  return { glassIds: a.glassIds ?? [], targetIds: a.targetIds ?? [], ...(a.value !== undefined ? { value: a.value } : {}) };
}

function playCard(c: Ctx, pid: string, cardId: string, prm: Params) {
  const { s } = c;
  const p = pl(s, pid);
  const card = p.hand.splice(
    p.hand.findIndex((x) => x.id === cardId),
    1,
  )[0];
  const def = HD_CARDS[card.kind];
  s.discard.push(card);
  p.stats.cardsPlayed++;
  if (s.phase === 'brew') p.acted = true;
  const src: Source = { kind: 'card', card: card.kind };
  const secretCard = card.kind === 'reflection' || card.kind === 'counter' || card.kind === 'last-breath';
  const targets = prm.targetIds.map((id) => pl(s, id).name);
  if (secretCard) c.log.push(`${p.name} plays a secret card`);
  else if (def.target === 'player' || (def.target === 'ally' && prm.targetIds[0] !== pid))
    c.log.push(`${p.name} plays ${def.name} on ${targets[0]}`);
  else c.log.push(`${p.name} plays ${def.name}`);
  c.events.push({ type: 'card', playerId: pid, data: { kind: secretCard ? null : card.kind } });
  const victim = victimOf(s, pid, def.target, def.hostile, prm);
  if (victim) {
    const v = pl(s, victim);
    const unbannable = card.kind === 'forced' && p.role === 'manipulator';
    if (!unbannable && v.alive && v.hand.some((x) => x.kind === 'ban')) {
      s.pending = { source: src, userId: pid, victimId: victim, params: prm, resume: s.phase === 'brew' ? 'brew' : 'drink' };
      s.phase = 'react';
      s.seq++;
      c.events.push({ type: 'react', playerId: victim, targetId: pid });
      return;
    }
    resolveHostile(c, src, pid, victim, prm);
  } else apply(c, src, pid, prm);
  afterMove(c);
}

function useAbility(c: Ctx, pid: string, id: HDAbilityId, prm: Params) {
  const { s } = c;
  const p = pl(s, pid);
  const def = HD_ABILITIES[id];
  const cd = s.cfg.cooldowns[id] ?? 0;
  if (cd > 0) p.cd[id] = cd;
  p.roundUses[id] = (p.roundUses[id] ?? 0) + 1;
  p.matchUses[id] = (p.matchUses[id] ?? 0) + 1;
  p.stats.abilitiesUsed++;
  if (s.phase === 'brew') p.acted = true;
  if (id === 'toxic') c.log.push(`${p.name} made a secret move`);
  else if (def.target === 'player' || (def.target === 'ally' && prm.targetIds[0] !== pid))
    c.log.push(`${p.name} uses ${def.name} on ${pl(s, prm.targetIds[0]).name}`);
  else c.log.push(`${p.name} uses ${def.name}`);
  c.events.push({ type: 'ability', playerId: pid, data: { abilityId: id === 'toxic' ? null : id } });
  const src: Source = { kind: 'ability', ability: id };
  const victim = victimOf(s, pid, def.target, def.hostile, prm);
  if (victim) resolveHostile(c, src, pid, victim, prm);
  else apply(c, src, pid, prm);
  afterMove(c);
}

function resolvePending(c: Ctx, banned: boolean) {
  const { s } = c;
  const pend = s.pending!;
  s.pending = null;
  s.phase = pend.resume;
  s.seq++;
  const v = pl(s, pend.victimId);
  const u = pl(s, pend.userId);
  if (banned) {
    const i = v.hand.findIndex((x) => x.kind === 'ban');
    s.discard.push(v.hand.splice(i, 1)[0]);
    v.stats.cardsPlayed++;
    c.events.push({ type: 'ban', playerId: v.id, targetId: u.id });
    c.log.push(`${v.name} Bans ${u.name}'s ${sourceName(pend.source)}!`);
  } else if (u.alive) resolveHostile(c, pend.source, pend.userId, pend.victimId, pend.params);
  afterMove(c);
}

function timeout(c: Ctx) {
  const { s, rng } = c;
  switch (s.phase) {
    case 'pick':
      startMatch(c);
      break;
    case 'brew':
      c.log.push('The brewing is over');
      beginDrink(c);
      break;
    case 'drink': {
      const open = s.glasses.filter((g) => !g.drunk && g.allowed);
      c.log.push(`Time is up: ${pl(s, s.activeId!).name} drinks a random glass`);
      drink(c, open[rng.int(open.length)].id);
      break;
    }
    case 'react':
      resolvePending(c, false);
      break;
    case 'duel': {
      const d = s.duel!;
      for (const id of [d.a, d.b]) if (d.picks[id] === undefined) d.picks[id] = rng.int(s.cfg.duelGlasses);
      resolveDuel(c);
      break;
    }
    case 'reveal':
      endTurn(c);
      break;
  }
}

/* ---------------------------------------------------------------- module */

const parseIds = (v: unknown) => (v === undefined ? [] : isStrArray(v, 2) ? v : null);

function parseTargets(raw: Record<string, unknown>) {
  const glassIds = parseIds(raw.glassIds);
  const targetIds = parseIds(raw.targetIds);
  if (!glassIds || !targetIds) return null;
  if (raw.value !== undefined && !isHDIntensity(raw.value)) return null;
  return { glassIds, targetIds, ...(raw.value !== undefined ? { value: raw.value as HDIntensity } : {}) };
}

function newPlayer(id: string, name: string, cfg: HDConfig): HDPlayer {
  return {
    id,
    name,
    role: null,
    picked: false,
    hp: cfg.startHp,
    maxHp: cfg.startHp,
    alive: true,
    left: false,
    team: null,
    hand: [],
    cd: {},
    roundUses: {},
    matchUses: {},
    shield: 0,
    guard: 0,
    traps: { reflect: false, counter: false, lastBreath: false },
    lastBreathUsed: false,
    lockTurns: 0,
    forcedNext: false,
    gamble: false,
    penalty: 0,
    hexes: [],
    acted: false,
    done: false,
    outOrder: null,
    charmUsed: false,
    sleightUsed: false,
    noseUsed: false,
    known: {},
    notes: [],
    stats: { drinks: 0, damageTaken: 0, damageDealt: 0, healed: 0, cardsPlayed: 0, abilitiesUsed: 0, sabotage: 0 },
  };
}

/** builds the engine with a gameplay config (the registered module uses HD_DEFAULT_CONFIG) */
export function createHellsDrink(base: HDConfig = HD_DEFAULT_CONFIG): GameModule<HDState, Internal, HDPublicState, HDPrivateState> {
  return {
    id: 'hells-drink',

    initialize(players, settings, rng) {
      const num = (k: string, d: number) => (typeof settings[k] === 'number' ? (settings[k] as number) : d);
      const cfg: HDConfig = structuredClone(base);
      cfg.startHp = num('startHp', cfg.startHp);
      cfg.turnDrawChance = num('drawChance', cfg.turnDrawChance);
      cfg.timers.brewSeconds = num('brewSeconds', cfg.timers.brewSeconds);
      cfg.timers.turnSeconds = num('turnSeconds', cfg.timers.turnSeconds);
      const mode: HDMode = settings.mode === 'team' && players.length >= 2 ? 'team' : 'solo';
      const bonus = settings.teamBonus;
      const s: HDState = {
        cfg,
        mode,
        teamBonus: bonus === 'card' || bonus === 'none' ? bonus : 'hp',
        eventsOn: settings.events !== false,
        timeLimits: settings.timeLimits !== false,
        players: players.map((p) => newPlayer(p.id, p.name, cfg)),
        order: players.map((p) => p.id),
        dir: 1,
        phase: 'pick',
        round: 0,
        turn: 0,
        seq: 0,
        activeId: null,
        event: null,
        glasses: [],
        deck: [],
        discard: [],
        nextCard: 0,
        nextNote: 0,
        outCount: 0,
        pending: null,
        duel: null,
        lastDrink: null,
        winners: [],
        winnerTeam: null,
        mvpId: null,
      };
      s.deck = shuffle(
        buildDeck(cfg).map((kind) => ({ id: `c${++s.nextCard}`, kind })),
        rng,
      );
      if (mode === 'team') {
        const [small] = hdTeamSizes(players.length);
        shuffle([...s.players], rng).forEach((p, i) => (p.team = i < small ? 0 : 1));
      }
      return s;
    },

    parseAction(raw): Internal | null {
      if (!isObj(raw)) return null;
      switch (raw.type) {
        case 'pick':
          return typeof raw.role === 'string' && (HD_ROLE_IDS as readonly string[]).includes(raw.role)
            ? { type: 'pick', role: raw.role as HDRoleId }
            : null;
        case 'play': {
          const t = parseTargets(raw);
          return t && isStr(raw.cardId) ? { type: 'play', cardId: raw.cardId, ...t } : null;
        }
        case 'ability': {
          const t = parseTargets(raw);
          return t && typeof raw.abilityId === 'string' && (HD_ABILITY_IDS as readonly string[]).includes(raw.abilityId)
            ? { type: 'ability', abilityId: raw.abilityId as HDAbilityId, ...t }
            : null;
        }
        case 'give':
          return isStr(raw.cardId) && isStr(raw.targetId) ? { type: 'give', cardId: raw.cardId, targetId: raw.targetId } : null;
        case 'drink':
          return isStr(raw.glassId) ? { type: 'drink', glassId: raw.glassId } : null;
        case 'duel':
          return isInt(raw.index) && raw.index >= 0 && raw.index < 10 ? { type: 'duel', index: raw.index } : null;
        case 'pass':
        case 'ban':
        case 'allow':
          return { type: raw.type };
        default:
          return null;
      }
    },

    validateAction(s, pid, a): Validation {
      if (s.phase === 'finished') return fail('The game is over');
      if (a.type === 'timeout') return pid === SYSTEM ? ok() : fail('Not allowed');
      const p = s.players.find((x) => x.id === pid);
      if (!p || p.left) return fail('You are not in the game');
      if (a.type === 'pick') {
        if (s.phase !== 'pick') return fail('Roles are already chosen');
        return p.picked ? fail('You already picked a role') : ok();
      }
      if (s.phase === 'pick') return fail('Pick a role first');
      if (!p.alive) return fail('You are out of the game');
      switch (a.type) {
        case 'play':
          return validateCard(s, pid, a.cardId, params(a));
        case 'ability':
          return validateAbility(s, pid, a.abilityId, params(a));
        case 'give': {
          if (s.mode !== 'team') return fail('Cards can only be given in Team Battle');
          const timing = checkTiming(s, pid, 'any');
          if (timing) return fail(timing);
          if (!p.hand.some((x) => x.id === a.cardId)) return fail('You do not have that card');
          const t = s.players.find((x) => x.id === a.targetId);
          if (!t || !t.alive || t.id === pid || t.team !== p.team) return fail('Pick a teammate still in the game');
          if (t.role === 'oracle') return fail('The Oracle cannot receive action cards');
          return t.hand.length >= handLimit(s, t) ? fail('Their hand is full') : ok();
        }
        case 'pass':
          if (s.phase !== 'brew' || pid === s.activeId) return fail('You cannot pass now');
          return p.acted ? fail('You already made your move this brewing') : ok();
        case 'drink': {
          if (s.phase !== 'drink' || pid !== s.activeId) return fail('It is not your turn to drink');
          const g = glassOf(s, a.glassId);
          if (!g) return fail('That glass is not on the table');
          return g.allowed ? ok() : fail('You are forced to pick one of the two marked glasses');
        }
        case 'ban':
        case 'allow':
          if (s.phase !== 'react' || s.pending?.victimId !== pid) return fail('There is nothing to answer');
          return a.type === 'ban' && !p.hand.some((x) => x.kind === 'ban') ? fail('You do not have a Ban') : ok();
        case 'duel': {
          const d = s.duel;
          if (s.phase !== 'duel' || !d || (pid !== d.a && pid !== d.b)) return fail('You are not in a duel');
          if (d.picks[pid] !== undefined) return fail('You already picked your glass');
          return a.index < s.cfg.duelGlasses ? ok() : fail('That glass is not on the table');
        }
      }
    },

    processAction(s, pid, a, rng): ProcessResult<HDState> {
      const c: Ctx = { s, rng, events: [], log: [] };
      switch (a.type) {
        case 'timeout':
          timeout(c);
          break;
        case 'pick': {
          const p = pl(s, pid);
          p.role = a.role;
          p.picked = true;
          c.events.push({ type: 'picked', playerId: pid });
          if (s.players.every((x) => x.picked || x.left)) startMatch(c);
          break;
        }
        case 'play':
          playCard(c, pid, a.cardId, params(a));
          break;
        case 'ability':
          useAbility(c, pid, a.abilityId, params(a));
          break;
        case 'give': {
          const p = pl(s, pid);
          const t = pl(s, a.targetId);
          t.hand.push(
            p.hand.splice(
              p.hand.findIndex((x) => x.id === a.cardId),
              1,
            )[0],
          );
          if (s.phase === 'brew') p.acted = true;
          c.log.push(`${p.name} gives a card to ${t.name}`);
          c.events.push({ type: 'give', playerId: pid, targetId: t.id });
          afterMove(c);
          break;
        }
        case 'pass':
          pl(s, pid).acted = true;
          c.log.push(`${pl(s, pid).name} passes`);
          afterMove(c);
          break;
        case 'drink':
          drink(c, a.glassId);
          break;
        case 'ban':
        case 'allow':
          resolvePending(c, a.type === 'ban');
          break;
        case 'duel': {
          const d = s.duel!;
          d.picks[pid] = a.index;
          c.events.push({ type: 'duel-pick', playerId: pid });
          if (d.picks[d.a] !== undefined && d.picks[d.b] !== undefined) resolveDuel(c);
          break;
        }
      }
      return { state: s, events: c.events, log: c.log };
    },

    getPublicState(s): HDPublicState {
      const over = s.phase === 'reveal' || s.phase === 'finished';
      const rolesOpen = s.phase !== 'pick';
      return {
        mode: s.mode,
        phase: s.phase,
        round: s.round,
        turn: s.turn,
        order: s.order,
        dir: s.dir,
        activeId: s.activeId,
        event: s.event,
        eventsOn: s.eventsOn,
        players: s.players.map((p) => ({
          id: p.id,
          role: rolesOpen ? p.role : null,
          picked: p.picked,
          hp: p.hp,
          maxHp: p.maxHp,
          alive: p.alive,
          left: p.left,
          team: p.team,
          handCount: p.hand.length,
          cooldowns: { ...p.cd },
          roundUses: { ...p.roundUses },
          matchUses: { ...p.matchUses },
          statuses: {
            shield: p.shield + p.guard,
            locked: p.lockTurns > 0,
            forcedNext: p.forcedNext,
            gamble: p.gamble,
            penalty: p.penalty,
            hexes: p.hexes.length,
          },
          lastBreathUsed: p.lastBreathUsed,
          acted: p.acted,
          done: p.done,
          outOrder: p.outOrder,
          stats: { ...p.stats },
        })),
        glasses: s.glasses.map((g) => ({
          id: g.id,
          slot: g.slot,
          marks: g.marks,
          shown: over || g.drunk ? g.value : (g.fake?.value ?? null),
          mystery: g.mystery,
          unstable: g.unstable,
          allowed: g.allowed,
          drunk: g.drunk,
          value: over || g.drunk ? g.value : null,
        })),
        deckCount: s.deck.length,
        discardCount: s.discard.length,
        react: s.pending
          ? {
              userId: s.pending.userId,
              victimId: s.pending.victimId,
              kind: s.pending.source.kind === 'card' ? s.pending.source.card : 'ban',
            }
          : null,
        duel: s.duel
          ? {
              a: s.duel.a,
              b: s.duel.b,
              glasses: s.cfg.duelGlasses,
              picked: Object.keys(s.duel.picks),
              result: s.duel.result,
            }
          : null,
        lastDrink: s.lastDrink,
        winners: s.winners,
        winnerTeam: s.winnerTeam,
        mvpId: s.mvpId,
        teamBonus: s.teamBonus,
        config: { startHp: s.cfg.startHp, handSize: s.cfg.handSize, cardSharkHandSize: s.cfg.cardSharkHandSize },
      };
    },

    getPlayerPrivateState(s, pid): HDPrivateState {
      const p = s.players.find((x) => x.id === pid);
      if (!p)
        return {
          role: null,
          hand: [],
          known: {},
          myFakes: [],
          traps: { reflect: false, counter: false, lastBreath: false },
          teamTraps: {},
          notes: [],
          tableIds: [],
        };
      const known: HDPrivateState['known'] = {};
      for (const [id, k] of Object.entries(p.known)) {
        const g = s.glasses.find((x) => x.id === id);
        if (g) known[id] = { value: k.value, stale: k.marks !== g.marks };
      }
      const teamTraps: HDPrivateState['teamTraps'] = {};
      if (s.mode === 'team') for (const t of s.players) if (t.id !== pid && t.team === p.team) teamTraps[t.id] = { ...t.traps };
      return {
        role: p.role,
        hand: p.hand,
        known,
        myFakes: s.glasses.filter((g) => g.fake?.by === pid).map((g) => g.id),
        traps: { ...p.traps },
        teamTraps,
        notes: p.notes,
        tableIds: [...s.glasses.map((g) => g.id), ...s.players.map((x) => x.id)],
      };
    },

    getActivePlayers(s) {
      switch (s.phase) {
        case 'pick':
          return s.players.filter((p) => !p.picked && !p.left).map((p) => p.id);
        case 'brew':
          return living(s)
            .filter((p) => p.id !== s.activeId && !p.acted)
            .map((p) => p.id);
        case 'drink':
          return s.activeId ? [s.activeId] : [];
        case 'react':
          return s.pending ? [s.pending.victimId] : [];
        case 'duel':
          return s.duel ? [s.duel.a, s.duel.b].filter((id) => s.duel!.picks[id] === undefined) : [];
        default:
          return [];
      }
    },

    getTimer(s) {
      const t = s.cfg.timers;
      const spec = (secs: number, key: string) => ({ delayMs: secs * 1000, actor: SYSTEM, action: { type: 'timeout' }, key });
      // without time limits only the automatic reveal step keeps a timer
      if (s.timeLimits === false && s.phase !== 'reveal') return null;
      switch (s.phase) {
        case 'pick':
          return spec(t.pickSeconds, 'pick');
        case 'brew':
          return spec(t.brewSeconds, `brew-${s.turn}-${s.seq}`);
        case 'drink':
          return spec(t.turnSeconds, `drink-${s.turn}-${s.seq}`);
        case 'react':
          return spec(t.reactSeconds, `react-${s.seq}`);
        case 'duel':
          return spec(t.duelSeconds, `duel-${s.seq}`);
        case 'reveal':
          return spec(t.revealSeconds, `reveal-${s.seq}`);
        default:
          return null;
      }
    },

    removePlayer(s, pid, rng) {
      const c: Ctx = { s, rng, events: [{ type: 'leave', playerId: pid }], log: [] };
      const p = s.players.find((x) => x.id === pid);
      if (!p || p.left || s.phase === 'finished') return { state: s, events: c.events, log: c.log };
      p.left = true;
      if (s.phase === 'pick') {
        p.alive = false;
        c.log.push(`${p.name} left the game`);
        const rest = s.players.filter((x) => !x.left);
        if (rest.length < 2) {
          s.phase = 'brew';
          checkOver(c);
        } else if (rest.every((x) => x.picked)) startMatch(c);
        return { state: s, events: c.events, log: c.log };
      }
      if (p.alive) knockOut(c, p);
      if (checkOver(c)) return { state: s, events: c.events, log: c.log };
      if (s.phase === 'react' && s.pending && (s.pending.victimId === pid || s.pending.userId === pid)) {
        resolvePending(c, false);
      } else if (s.phase === 'duel' && s.duel && (s.duel.a === pid || s.duel.b === pid)) {
        if (s.duel.picks[pid] === undefined) s.duel.picks[pid] = rng.int(s.cfg.duelGlasses);
        const d = s.duel;
        if (d.picks[d.a] !== undefined && d.picks[d.b] !== undefined) resolveDuel(c);
      } else if ((s.phase === 'brew' || s.phase === 'drink') && s.activeId === pid) toReveal(c, true);
      else if (s.phase === 'brew') maybeEndBrew(c);
      return { state: s, events: c.events, log: c.log };
    },

    checkGameOver(s) {
      return s.phase === 'finished';
    },

    calculateResults(s) {
      const rank = [...s.players].sort((a, b) => {
        const wa = s.winners.includes(a.id) ? 1 : 0;
        const wb = s.winners.includes(b.id) ? 1 : 0;
        return wb - wa || (b.outOrder ?? Infinity) - (a.outOrder ?? Infinity) || b.hp - a.hp;
      });
      const won = (p: HDPlayer) => s.winners.includes(p.id);
      const placements = rank.map((p) => {
        // winners share first place; the others rank by how long they lasted (same knock-out = same place)
        const place = won(p) ? 1 : 1 + rank.filter((q) => won(q) || (q.outOrder ?? Infinity) > (p.outOrder ?? Infinity)).length;
        const detail = won(p) && p.alive ? `${p.hp} HP left` : p.left ? 'Left the game' : `Knocked out #${p.outOrder ?? 0}`;
        return { playerId: p.id, place, score: p.hp, detail };
      });
      const mvp = s.mvpId ? pl(s, s.mvpId).name : '';
      const names = s.players.filter((p) => s.winners.includes(p.id)).map((p) => p.name);
      const head =
        s.mode === 'team' && s.winnerTeam !== null
          ? `Team ${HD_TEAM_NAMES[s.winnerTeam]} wins`
          : names.length === 1
            ? `${names[0]} is the last one standing`
            : names.length
              ? `${names.join(' and ')} go down together`
              : 'Nobody survives';
      return { placements, summary: mvp ? `${head}. MVP: ${mvp}` : head };
    },
  };
}

export const hellsDrink = createHellsDrink();
