/**
 * Hell's Drink: an original pixel-art party survival game. Every turn the active player is poured
 * 3-6 glasses with hidden intensities (1, 5, 9 or 10) and must drink one; its intensity is the
 * damage taken. Roles, action cards and round events let players inspect, change, swap and fake
 * the glasses. The last player (or team) still standing wins.
 *
 * All drink values are fictional game statistics: nothing in the game asks anyone to drink.
 *
 * Every gameplay number lives in HD_DEFAULT_CONFIG; the server engine can be built with another
 * config (see createHellsDrink on the server) and some values are room settings.
 */

/* ------------------------------------------------------------------ config */

export const HD_TIERS = [1, 5, 9, 10] as const;
export type HDIntensity = (typeof HD_TIERS)[number];

export const HD_RARITIES = ['common', 'rare', 'epic', 'legendary'] as const;
export type HDRarity = (typeof HD_RARITIES)[number];

export const HD_EVENT_IDS = [
  'fog',
  'double-hell',
  'blessed',
  'shortage',
  'chaos',
  'cursed',
  'mercy',
  'silent',
  'festival',
  'mystery',
  'storm',
  'unstable',
] as const;
export type HDEventId = (typeof HD_EVENT_IDS)[number];

export interface HDConfig {
  startHp: number;
  glassMin: number;
  glassMax: number;
  /** relative weights of each intensity when a glass is poured or randomized */
  intensityWeights: Record<HDIntensity, number>;
  /** damage dealt by drinking a glass of each intensity */
  damage: Record<HDIntensity, number>;
  /** % chance for the active player to draw a card at the start of their turn */
  turnDrawChance: number;
  startCards: number;
  handSize: number;
  cardSharkHandSize: number;
  shieldBlock: number;
  counterBlock: number;
  counterDamage: number;
  secondChanceHeal: number;
  challengePenalty: number;
  duelGlasses: number;
  fortuneHeal: number;
  fortunePenalty: number;
  /** damage multiplier of the Double Hell event (rounded down) */
  doubleHellMultiplier: number;
  blessedHeal: number;
  cursedDamage: number;
  mercyHeal: number;
  /** % chance per glass to change in an Unstable Mixture round */
  unstableChance: number;
  /** copies of each card in the deck, by rarity */
  rarityCopies: Record<HDRarity, number>;
  /** relative weights of the round events (0 switches one off) */
  eventWeights: Record<HDEventId, number>;
  /** cooldown (in the owner's own turns) of every active ability */
  cooldowns: Record<HDAbilityId, number>;
  /** smaller team in an uneven Team Battle */
  teamBonusHp: number;
  timers: {
    pickSeconds: number;
    brewSeconds: number;
    turnSeconds: number;
    reactSeconds: number;
    duelSeconds: number;
    revealSeconds: number;
  };
}

/* ------------------------------------------------------------------- roles */

export const HD_ROLE_IDS = [
  'alchemist',
  'oracle',
  'manipulator',
  'fortune',
  'bodyguard',
  'gambler',
  'shark',
  'mixologist',
  'poison',
  'illusionist',
] as const;
export type HDRoleId = (typeof HD_ROLE_IDS)[number];

export const HD_ABILITY_IDS = [
  'transform',
  'second-sight',
  'rewrite',
  'forced-choice',
  'predict',
  'guard',
  'double',
  'theft',
  'mix',
  'toxic',
  'false-identity',
] as const;
export type HDAbilityId = (typeof HD_ABILITY_IDS)[number];

/**
 * What a card or ability needs from the player:
 * glass (one glass on the table), glass2 (two glasses), glass-value (a glass and an intensity),
 * player (an opponent), player2 (any two players), ally (you or a teammate), none.
 */
export type HDTarget = 'glass' | 'glass2' | 'glass-value' | 'player' | 'player2' | 'ally' | 'none' | 'react';

/**
 * When it can be used: own = your own turn (after the brewing), others = while another player's
 * glasses are brewing, any = both, react = only to answer a card played on you.
 */
export type HDWhen = 'own' | 'others' | 'any' | 'react';

export interface HDAbilityDef {
  id: HDAbilityId;
  role: HDRoleId;
  name: string;
  text: string;
  target: HDTarget;
  when: HDWhen;
  /** harmful when aimed at an opponent: can be reflected or countered */
  hostile: boolean;
  /** looks at hidden values: blocked by Hell's Fog */
  inspect?: boolean;
  perRound?: number;
  perMatch?: number;
}

export interface HDRoleDef {
  id: HDRoleId;
  name: string;
  specialty: string;
  passive: { name: string; text: string };
  abilities: HDAbilityId[];
  /** pixel icon key */
  icon: string;
  color: string;
}

export const HD_ROLES: Record<HDRoleId, HDRoleDef> = {
  alchemist: {
    id: 'alchemist',
    name: 'Alchemist',
    specialty: 'Intensity reduction',
    passive: { name: 'Assayer', text: 'Whenever you lower a glass with an ability or card, you secretly see its new intensity.' },
    abilities: ['transform'],
    icon: 'flask',
    color: '#6f9a58',
  },
  oracle: {
    id: 'oracle',
    name: 'Oracle',
    specialty: 'Hidden information',
    passive: {
      name: 'Future Sight',
      text: 'At the start of your turn you secretly see one random glass. You never receive action cards.',
    },
    abilities: ['second-sight', 'rewrite'],
    icon: 'eye',
    color: '#7fb2d9',
  },
  manipulator: {
    id: 'manipulator',
    name: 'Manipulator',
    specialty: 'Opponent control',
    passive: { name: 'Puppet Master', text: 'Your Forced Selection cards cannot be Banned.' },
    abilities: ['forced-choice'],
    icon: 'strings',
    color: '#c9a2d6',
  },
  fortune: {
    id: 'fortune',
    name: 'Fortune Teller',
    specialty: 'Prediction',
    passive: { name: 'Lucky Charm', text: 'Once per round, a glass of intensity 10 you drink deals 9 instead.' },
    abilities: ['predict'],
    icon: 'orb',
    color: '#8a6aa0',
  },
  bodyguard: {
    id: 'bodyguard',
    name: 'Bodyguard',
    specialty: 'Defense',
    passive: { name: 'Iron Liver', text: 'Cursed Table and Double Hell do not affect you.' },
    abilities: ['guard'],
    icon: 'shield',
    color: '#5c6f84',
  },
  gambler: {
    id: 'gambler',
    name: 'Gambler',
    specialty: 'Risk and reward',
    passive: { name: 'Lucky Streak', text: 'When Double or Nothing lands on nothing, you draw an action card.' },
    abilities: ['double'],
    icon: 'dice',
    color: '#d9b34a',
  },
  shark: {
    id: 'shark',
    name: 'Card Shark',
    specialty: 'Card control',
    passive: { name: 'Deep Pockets', text: 'You can hold 5 action cards instead of 4.' },
    abilities: ['theft'],
    icon: 'cards',
    color: '#4f86b8',
  },
  mixologist: {
    id: 'mixologist',
    name: 'Mixologist',
    specialty: 'Glass exchange',
    passive: {
      name: 'Keen Nose',
      text: 'Once per round, when your glasses are poured, you secretly learn how many of them are intensity 9 or higher.',
    },
    abilities: ['mix'],
    icon: 'shaker',
    color: '#e8a87c',
  },
  poison: {
    id: 'poison',
    name: 'Poison Master',
    specialty: 'Intensity increase',
    passive: { name: 'Tolerance', text: 'A glass of intensity 9 deals you 8 damage.' },
    abilities: ['toxic'],
    icon: 'skull',
    color: '#6a8a3a',
  },
  illusionist: {
    id: 'illusionist',
    name: 'Illusionist',
    specialty: 'Information deception',
    passive: {
      name: 'Sleight of Hand',
      text: 'Once per round, the first glass you change leaves no trace: nobody sees that it was changed.',
    },
    abilities: ['false-identity'],
    icon: 'mask',
    color: '#d26a5c',
  },
};

export const HD_ABILITIES: Record<HDAbilityId, HDAbilityDef> = {
  transform: {
    id: 'transform',
    role: 'alchemist',
    name: 'Pure Transformation',
    text: 'Lower one of your glasses by one intensity tier.',
    target: 'glass',
    when: 'own',
    hostile: false,
  },
  'second-sight': {
    id: 'second-sight',
    role: 'oracle',
    name: 'Second Sight',
    text: 'Once per round: secretly see one glass on the table.',
    target: 'glass',
    when: 'any',
    hostile: false,
    inspect: true,
    perRound: 1,
  },
  rewrite: {
    id: 'rewrite',
    role: 'oracle',
    name: 'Rewrite Fate',
    text: 'Once per match: give one glass a new random intensity.',
    target: 'glass',
    when: 'any',
    hostile: true,
    perMatch: 1,
  },
  'forced-choice': {
    id: 'forced-choice',
    role: 'manipulator',
    name: 'Forced Choice',
    text: 'On their next turn, an opponent must drink one of two random glasses.',
    target: 'player',
    when: 'any',
    hostile: true,
  },
  predict: {
    id: 'predict',
    role: 'fortune',
    name: 'Lucky Prediction',
    text: 'Once per round: name the intensity of a glass. Right: gain 3 HP. Wrong: take 2 extra damage on your next drink.',
    target: 'glass-value',
    when: 'any',
    hostile: false,
    perRound: 1,
  },
  guard: {
    id: 'guard',
    role: 'bodyguard',
    name: 'Shield',
    text: 'You or a teammate take 5 less damage from the next glass they drink.',
    target: 'ally',
    when: 'any',
    hostile: false,
  },
  double: {
    id: 'double',
    role: 'gambler',
    name: 'Double or Nothing',
    text: 'Before you drink: 50% chance the glass deals no damage, 50% chance it deals double.',
    target: 'none',
    when: 'own',
    hostile: false,
  },
  theft: {
    id: 'theft',
    role: 'shark',
    name: 'Card Theft',
    text: 'Steal a random action card from an opponent.',
    target: 'player',
    when: 'any',
    hostile: true,
  },
  mix: {
    id: 'mix',
    role: 'mixologist',
    name: 'Perfect Mix',
    text: 'Swap the intensities of two glasses on the table.',
    target: 'glass2',
    when: 'any',
    hostile: true,
  },
  toxic: {
    id: 'toxic',
    role: 'poison',
    name: 'Toxic Formula',
    text: "Raise one of an opponent's glasses by one tier, in secret: nobody sees that it was changed.",
    target: 'glass',
    when: 'others',
    hostile: true,
  },
  'false-identity': {
    id: 'false-identity',
    role: 'illusionist',
    name: 'False Identity',
    text: 'Swap what everyone else knows about two glasses (their labels and inspections). The real intensities stay put.',
    target: 'glass2',
    when: 'any',
    hostile: true,
  },
};

/* ------------------------------------------------------------------- cards */

export const HD_CARD_KINDS = [
  'inspector',
  'double-vision',
  'mind-reader',
  'fake-info',
  'purify',
  'injection',
  'exchange',
  'chaos',
  'holy-water',
  'devil',
  'contamination',
  'dilution',
  'challenge',
  'forced',
  'skip',
  'reverse',
  'swap-fate',
  'lock',
  'ban',
  'shield',
  'reflection',
  'second-chance',
  'last-breath',
  'counter',
] as const;
export type HDCardKind = (typeof HD_CARD_KINDS)[number];

export type HDCardCategory = 'info' | 'glass' | 'control' | 'defense';

export interface HDCardDef {
  kind: HDCardKind;
  num: number;
  name: string;
  text: string;
  rarity: HDRarity;
  category: HDCardCategory;
  target: HDTarget;
  when: HDWhen;
  hostile: boolean;
  inspect?: boolean;
  /** pixel icon key */
  icon: string;
}

const card = (
  num: number,
  kind: HDCardKind,
  name: string,
  rarity: HDRarity,
  category: HDCardCategory,
  target: HDTarget,
  when: HDWhen,
  hostile: boolean,
  icon: string,
  text: string,
  inspect = false,
): HDCardDef => ({ kind, num, name, text, rarity, category, target, when, hostile, icon, ...(inspect ? { inspect } : {}) });

export const HD_CARDS: Record<HDCardKind, HDCardDef> = {
  inspector: card(
    1,
    'inspector',
    'Glass Inspector',
    'common',
    'info',
    'glass',
    'any',
    false,
    'eye',
    'Secretly see the intensity of one glass.',
    true,
  ),
  'double-vision': card(
    2,
    'double-vision',
    'Double Vision',
    'rare',
    'info',
    'glass2',
    'any',
    false,
    'eyes',
    'Secretly see the intensities of two glasses.',
    true,
  ),
  'mind-reader': card(
    3,
    'mind-reader',
    'Mind Reader',
    'rare',
    'info',
    'none',
    'others',
    false,
    'brain',
    "While an opponent's glasses brew: learn everything they have seen about them, plus one random glass.",
    true,
  ),
  'fake-info': card(
    4,
    'fake-info',
    'Fake Information',
    'rare',
    'info',
    'glass-value',
    'any',
    true,
    'mask',
    'Label a glass with a false intensity that everyone else sees. The real intensity does not change.',
  ),
  purify: card(5, 'purify', 'Purification', 'common', 'glass', 'glass', 'any', false, 'drop', 'Lower one glass by one tier.'),
  injection: card(6, 'injection', 'Hell Injection', 'common', 'glass', 'glass', 'any', true, 'syringe', 'Raise one glass by one tier.'),
  exchange: card(7, 'exchange', 'Perfect Exchange', 'rare', 'glass', 'glass2', 'any', true, 'swap', 'Swap the intensities of two glasses.'),
  chaos: card(8, 'chaos', 'Chaos Formula', 'common', 'glass', 'glass', 'any', true, 'swirl', 'Give one glass a new random intensity.'),
  'holy-water': card(9, 'holy-water', 'Holy Water', 'legendary', 'glass', 'glass', 'any', false, 'halo', 'Set one glass to intensity 1.'),
  devil: card(10, 'devil', "Devil's Contract", 'legendary', 'glass', 'glass', 'any', true, 'horns', 'Set one glass to intensity 10.'),
  contamination: card(
    11,
    'contamination',
    'Contamination',
    'common',
    'glass',
    'none',
    'any',
    true,
    'bubbles',
    'Raise one random glass by one tier.',
  ),
  dilution: card(12, 'dilution', 'Dilution', 'rare', 'glass', 'glass2', 'any', false, 'drops', 'Lower two glasses by one tier.'),
  challenge: card(
    13,
    'challenge',
    'Solo Challenge',
    'epic',
    'control',
    'player',
    'own',
    true,
    'swords',
    'Duel an opponent: you both drink one of 3 secret glasses. Whoever takes more damage loses 3 more HP.',
  ),
  forced: card(
    14,
    'forced',
    'Forced Selection',
    'rare',
    'control',
    'player',
    'any',
    true,
    'target',
    'On their next turn, an opponent must drink one of two random glasses.',
  ),
  skip: card(15, 'skip', 'Skip Turn', 'epic', 'control', 'none', 'own', false, 'skip', 'Your turn ends without drinking.'),
  reverse: card(16, 'reverse', 'Reverse', 'common', 'control', 'none', 'any', false, 'reverse', 'Reverse the turn order.'),
  'swap-fate': card(
    17,
    'swap-fate',
    'Swap Fate',
    'rare',
    'control',
    'player2',
    'any',
    false,
    'hourglass',
    'Two players swap places in the turn order.',
  ),
  lock: card(
    18,
    'lock',
    'Target Lock',
    'rare',
    'control',
    'player',
    'any',
    true,
    'lock',
    'An opponent cannot use role abilities until the end of their next turn.',
  ),
  ban: card(
    19,
    'ban',
    'Ban',
    'rare',
    'defense',
    'react',
    'react',
    false,
    'stop',
    'Answer a card an opponent plays on you or your glasses: it is cancelled. A Ban cannot be Banned.',
  ),
  shield: card(
    20,
    'shield',
    'Shield',
    'common',
    'defense',
    'ally',
    'any',
    false,
    'shield',
    'You or a teammate take 5 less damage from the next glass they drink.',
  ),
  reflection: card(
    21,
    'reflection',
    'Reflection',
    'epic',
    'defense',
    'none',
    'any',
    false,
    'mirror',
    'Secretly set a trap: the next hostile card or ability aimed at you bounces back to its user.',
  ),
  'second-chance': card(
    22,
    'second-chance',
    'Second Chance',
    'rare',
    'defense',
    'ally',
    'any',
    false,
    'heart',
    'You or a teammate restore 5 HP.',
  ),
  'last-breath': card(
    23,
    'last-breath',
    'Last Breath',
    'legendary',
    'defense',
    'none',
    'any',
    false,
    'feather',
    'Secretly set: the next damage that would knock you out leaves you at 1 HP. Once per match.',
  ),
  counter: card(
    24,
    'counter',
    'Counter Attack',
    'rare',
    'defense',
    'none',
    'any',
    false,
    'fist',
    'Secretly set a trap: the next opponent who aims a hostile card or ability at you takes 3 damage, and your next drink deals 3 less.',
  ),
};

/* ------------------------------------------------------------------ events */

export interface HDEventDef {
  id: HDEventId;
  num: number;
  name: string;
  text: string;
  icon: string;
}

export const HD_EVENTS: Record<HDEventId, HDEventDef> = {
  fog: { id: 'fog', num: 1, name: "Hell's Fog", text: 'Glasses cannot be inspected this round.', icon: 'cloud' },
  'double-hell': {
    id: 'double-hell',
    num: 2,
    name: 'Double Hell',
    text: 'Glass damage is multiplied by 1.5 (rounded down).',
    icon: 'flame',
  },
  blessed: { id: 'blessed', num: 3, name: 'Blessed Table', text: 'Everyone restores 3 HP.', icon: 'halo' },
  shortage: { id: 'shortage', num: 4, name: 'Card Shortage', text: 'No extra cards are drawn during turns.', icon: 'cards' },
  chaos: { id: 'chaos', num: 5, name: 'Chaos Round', text: 'The turn order is shuffled.', icon: 'swirl' },
  cursed: { id: 'cursed', num: 6, name: 'Cursed Table', text: 'Everyone loses 1 HP.', icon: 'skull' },
  mercy: { id: 'mercy', num: 7, name: 'Mercy', text: 'The player with the lowest HP restores 5 HP.', icon: 'heart' },
  silent: { id: 'silent', num: 8, name: 'Silent Round', text: 'Role abilities cannot be used this round.', icon: 'stop' },
  festival: { id: 'festival', num: 9, name: 'Card Festival', text: 'Everyone draws one more action card.', icon: 'star' },
  mystery: {
    id: 'mystery',
    num: 10,
    name: 'Mystery Glass',
    text: 'Every pour has one marked glass that was changed in secret.',
    icon: 'question',
  },
  storm: { id: 'storm', num: 11, name: 'Glass Storm', text: 'Every pour has 6 glasses.', icon: 'storm' },
  unstable: {
    id: 'unstable',
    num: 12,
    name: 'Unstable Mixture',
    text: 'When the brewing ends, every glass may change its intensity.',
    icon: 'bubbles',
  },
};

export const HD_DEFAULT_CONFIG: HDConfig = {
  startHp: 30,
  glassMin: 3,
  glassMax: 6,
  intensityWeights: { 1: 40, 5: 30, 9: 20, 10: 10 },
  damage: { 1: 1, 5: 5, 9: 9, 10: 10 },
  turnDrawChance: 50,
  startCards: 1,
  handSize: 4,
  cardSharkHandSize: 5,
  shieldBlock: 5,
  counterBlock: 3,
  counterDamage: 3,
  secondChanceHeal: 5,
  challengePenalty: 3,
  duelGlasses: 3,
  fortuneHeal: 3,
  fortunePenalty: 2,
  doubleHellMultiplier: 1.5,
  blessedHeal: 3,
  cursedDamage: 1,
  mercyHeal: 5,
  unstableChance: 25,
  rarityCopies: { common: 4, rare: 3, epic: 2, legendary: 1 },
  eventWeights: Object.fromEntries(HD_EVENT_IDS.map((id) => [id, 1])) as Record<HDEventId, number>,
  cooldowns: {
    transform: 2,
    'second-sight': 0,
    rewrite: 0,
    'forced-choice': 3,
    predict: 0,
    guard: 3,
    double: 3,
    theft: 3,
    mix: 2,
    toxic: 3,
    'false-identity': 3,
  },
  teamBonusHp: 5,
  timers: { pickSeconds: 45, brewSeconds: 15, turnSeconds: 45, reactSeconds: 10, duelSeconds: 20, revealSeconds: 4 },
};

/** the next tier up or down (clamped at 1 and 10) */
export function hdStep(v: HDIntensity, dir: 1 | -1): HDIntensity {
  const i = HD_TIERS.indexOf(v) + dir;
  return HD_TIERS[Math.max(0, Math.min(HD_TIERS.length - 1, i))];
}

export function isHDIntensity(v: unknown): v is HDIntensity {
  return typeof v === 'number' && (HD_TIERS as readonly number[]).includes(v);
}

/** team sizes for Team Battle: the smaller team first */
export function hdTeamSizes(players: number): [number, number] {
  const small = Math.floor(players / 2);
  return [small, players - small];
}

/* ------------------------------------------------------------- state views */

export type HDMode = 'solo' | 'team';
export type HDPhase = 'pick' | 'brew' | 'drink' | 'react' | 'duel' | 'reveal' | 'finished';

export interface HDCard {
  id: string;
  kind: HDCardKind;
}

export interface HDGlassView {
  id: string;
  /** 1-based label shown on the table */
  slot: number;
  /** public count of visible changes */
  marks: number;
  /** a public label (a Fake Information value, or the real one once revealed) */
  shown: HDIntensity | null;
  /** Mystery Glass: changed in secret before the pour */
  mystery: boolean;
  /** Unstable Mixture round: may change when the brewing ends */
  unstable: boolean;
  /** can be drunk (false for the glasses outside a forced pair) */
  allowed: boolean;
  drunk: boolean;
  /** the real intensity, only once the turn is over */
  value: HDIntensity | null;
}

export interface HDStatuses {
  /** total damage blocked from the next drink */
  shield: number;
  locked: boolean;
  /** must drink from two random glasses on their next turn */
  forcedNext: boolean;
  gamble: boolean;
  /** extra damage on the next drink (Fortune Teller misses) */
  penalty: number;
  /** reflected glass effects waiting for their next pour */
  hexes: number;
}

export interface HDStats {
  drinks: number;
  damageTaken: number;
  damageDealt: number;
  healed: number;
  cardsPlayed: number;
  abilitiesUsed: number;
  /** hostile cards and abilities that landed on an opponent */
  sabotage: number;
}

export interface HDPlayerPublic {
  id: string;
  /** hidden until the role pick is over */
  role: HDRoleId | null;
  picked: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  left: boolean;
  team: number | null;
  handCount: number;
  cooldowns: Partial<Record<HDAbilityId, number>>;
  roundUses: Partial<Record<HDAbilityId, number>>;
  matchUses: Partial<Record<HDAbilityId, number>>;
  statuses: HDStatuses;
  lastBreathUsed: boolean;
  /** brewing: has used their one move (or passed) */
  acted: boolean;
  /** has had their turn this round */
  done: boolean;
  /** 1 = first knocked out */
  outOrder: number | null;
  stats: HDStats;
}

export interface HDReactView {
  userId: string;
  victimId: string;
  kind: HDCardKind;
}

export interface HDDuelView {
  a: string;
  b: string;
  glasses: number;
  picked: string[];
  /** filled once both have picked */
  result: { values: Record<string, HDIntensity>; damage: Record<string, number>; loserId: string | null } | null;
}

export interface HDDrinkView {
  playerId: string;
  glassId: string | null;
  value: HDIntensity | null;
  damage: number;
  skipped: boolean;
}

export interface HDPublicState {
  mode: HDMode;
  phase: HDPhase;
  round: number;
  turn: number;
  order: string[];
  dir: 1 | -1;
  activeId: string | null;
  event: HDEventId | null;
  eventsOn: boolean;
  players: HDPlayerPublic[];
  glasses: HDGlassView[];
  deckCount: number;
  discardCount: number;
  react: HDReactView | null;
  duel: HDDuelView | null;
  lastDrink: HDDrinkView | null;
  winners: string[];
  winnerTeam: number | null;
  mvpId: string | null;
  /** team sizes and starting hp (for the bonus note) */
  teamBonus: 'hp' | 'card' | 'none';
  config: { startHp: number; handSize: number; cardSharkHandSize: number };
}

/** a private message: an English template with {placeholders}, translated by the client */
export interface HDNote {
  id: number;
  text: string;
  vars?: Record<string, string | number>;
}

export interface HDKnown {
  value: HDIntensity;
  /** the glass was visibly changed since you saw it */
  stale: boolean;
}

export interface HDPrivateState {
  role: HDRoleId | null;
  hand: HDCard[];
  /** what I have seen of the glasses on the table, by glass id */
  known: Record<string, HDKnown>;
  /** glasses whose public label is my own Fake Information */
  myFakes: string[];
  /** my secret traps (also my teammates' in Team Battle) */
  traps: { reflect: boolean; counter: boolean; lastBreath: boolean };
  teamTraps: Record<string, { reflect: boolean; counter: boolean; lastBreath: boolean }>;
  notes: HDNote[];
  /** glass and player ids on the table: lets the client keep a target selection across updates */
  tableIds: string[];
}

export type HDAction =
  | { type: 'pick'; role: HDRoleId }
  | { type: 'play'; cardId: string; glassIds?: string[]; targetIds?: string[]; value?: HDIntensity }
  | { type: 'ability'; abilityId: HDAbilityId; glassIds?: string[]; targetIds?: string[]; value?: HDIntensity }
  | { type: 'give'; cardId: string; targetId: string }
  | { type: 'pass' }
  | { type: 'drink'; glassId: string }
  | { type: 'ban' }
  | { type: 'allow' }
  | { type: 'duel'; index: number };
