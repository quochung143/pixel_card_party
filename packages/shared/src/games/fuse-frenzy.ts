export const FF_SCRAP = ['gear', 'spring', 'wire', 'bolt', 'battery'] as const;
export type FFScrap = (typeof FF_SCRAP)[number];

export type FFKind =
  | 'bomb'
  | 'extinguisher'
  | 'dodge'
  | 'hotpotato'
  | 'shuffle'
  | 'peek'
  | 'bottom'
  | 'coolant'
  // Powder Keg expansion
  | 'aimedpotato'
  | 'swapends'
  // Toolbox expansion
  | 'pickpocket'
  | 'scanner'
  // Short Circuit expansion
  | 'fullstop'
  | 'turnaround'
  | 'floodlight'
  // Sabotage expansion
  | 'blackout'
  | 'scatter'
  | 'spotlight'
  | 'roundup'
  // Salvage Yard expansion
  | 'rewire'
  | 'salvage'
  | 'recycle'
  | 'junk'
  | 'core'
  // Countdown expansion
  | 'timebomb'
  | 'cutter'
  | 'echo'
  | 'jam'
  // Daredevil expansion
  | 'vest'
  | 'blindfold'
  | 'pileup'
  | 'overtime'
  | FFScrap;

/** action cards that need a target player when played */
export const FF_TARGETED: readonly FFKind[] = ['aimedpotato', 'pickpocket', 'blackout', 'scatter', 'spotlight', 'jam', 'blindfold'];
/** targeted cards that need the target to hold at least one card */
export const FF_NEEDS_CARDS: readonly FFKind[] = ['pickpocket', 'scatter', 'spotlight', 'jam', 'blindfold'];
/** action cards that can be played from the hand (Wire Cutter only while a Time Bomb ticks in front of you) */
export const FF_PLAYABLE: readonly FFKind[] = [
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
  'blackout',
  'scatter',
  'spotlight',
  'roundup',
  'rewire',
  'salvage',
  'recycle',
  'cutter',
  'echo',
  'jam',
  'blindfold',
  'pileup',
  'overtime',
];
/** cards a Mimic cannot copy */
export const FF_NO_ECHO: readonly FFKind[] = ['echo', 'cutter'];
/** turns a Time Bomb ticks before it goes off */
export const FF_TIMEBOMB_TICKS = 3;
/** cards a Rewire or Salvage shows */
export const FF_REWIRE_DEPTH = 3;
export const FF_SALVAGE_DEPTH = 5;

export interface FFCard {
  id: string;
  kind: FFKind;
}

export type FFMeterLevel = 'calm' | 'warm' | 'hot' | 'critical';

export interface FFPlayerPublic {
  id: string;
  handCount: number;
  alive: boolean;
  /** 1 = first eliminated */
  eliminatedOrder: number | null;
  /** cards in this player's hand that a Spotlight showed to everyone */
  marked: FFCard[];
  /** a Blackout stops this player from playing cards on their next turn */
  blackedOut: boolean;
  /** Time Bombs ticking in front of this player: draws left before each goes off */
  timebombs: number[];
  /** Pixel Bombs this player keeps in front of them thanks to a Blast Vest */
  heldBombs: number;
  /** one card in this player's hand is jammed until the end of their next turn */
  jammed: boolean;
  /** a Blindfold hides this player's hand from them until they draw a safe card */
  blind: boolean;
}

export interface FFPublicState {
  players: FFPlayerPublic[];
  currentPlayerId: string;
  /** turns the current player must still take (Hot Potato stacks this) */
  turnsRemaining: number;
  /** 1 = seat order, -1 = reversed by a Turnaround */
  direction: 1 | -1;
  /** top cards shown to everyone by a Floodlight (top first), until the deck changes */
  revealed: FFCard[] | null;
  deckCount: number;
  bombsInDeck: number;
  discardTop: FFCard | null;
  discardCount: number;
  meter: number;
  meterMax: number;
  meterLevel: FFMeterLevel;
  phase: 'playing' | 'defusing' | 'choosing' | 'finished';
  winnerId: string | null;
  /** an armed Unstable Core lies face up in the deck: how many cards are above it */
  coreFromTop: number | null;
  /** the last action card played: what an Echo copies */
  lastAction: FFKind | null;
}

export interface FFPrivateState {
  hand: FFCard[];
  /** result of this player's most recent Peek during the current turn (top first) */
  peek: FFCard[] | null;
  /** present while this player must hide a defused bomb: allowed positions from the top */
  defuse: { minPosition: number; maxPosition: number } | null;
  /** the card this player drew most recently (private) */
  lastDrawn: FFCard | null;
  /** result of this player's most recent Scanner during the current turn */
  scan: { depth: number; bombs: number } | null;
  /** present while this player must reorder (Rewire) or pick (Salvage) the top cards, top first */
  choice: { kind: 'rewire' | 'salvage'; cards: FFCard[] } | null;
  /** the jammed card in this player's hand, if any */
  jammedId: string | null;
  /** blindfolded: the hand is sent empty and the player can only play a random card */
  blind: boolean;
}

export type FFAction =
  | { type: 'play'; cardId: string; /** Aimed Potato / Pickpocket */ targetId?: string }
  | { type: 'combo'; cardIds: string[]; targetId: string; namedKind?: FFKind }
  | { type: 'draw' }
  /** Rewire: the shown card ids in their new order, top first */
  | { type: 'arrange'; cardIds: string[] }
  /** Salvage: the card to take into your hand */
  | { type: 'pick'; cardId: string }
  /** blindfolded: play a random card from your hand */
  | { type: 'blindplay' }
  | { type: 'defuse'; position: number };

export const FF_CARD_INFO: Record<FFKind, { name: string; text: string }> = {
  bomb: { name: 'Pixel Bomb', text: 'Draw it without an Extinguisher and you are out.' },
  extinguisher: { name: 'Extinguisher', text: 'Saves you from a bomb. Hide the bomb back in the deck.' },
  dodge: { name: 'Dodge', text: 'End your turn without drawing.' },
  hotpotato: { name: 'Hot Potato', text: 'End your turn without drawing. Next player takes 2 turns. Fuse +2.' },
  shuffle: { name: 'Shuffle', text: 'Shuffle the draw pile.' },
  peek: { name: 'Peek', text: 'Secretly look at the top 3 cards.' },
  bottom: { name: 'Bottom Draw', text: 'End your turn by drawing from the bottom of the deck.' },
  coolant: { name: 'Coolant', text: 'Lower the Fuse Meter by 3.' },
  aimedpotato: {
    name: 'Aimed Potato',
    text: 'End your turn without drawing. A player you choose takes 2 turns. Fuse +2.',
  },
  swapends: { name: 'Swap Ends', text: 'Swap the top and bottom cards of the deck.' },
  pickpocket: { name: 'Pickpocket', text: 'Steal a random card from a player you choose.' },
  scanner: { name: 'Scanner', text: 'Secretly learn how many bombs are in the top 5 cards.' },
  fullstop: { name: 'Full Stop', text: 'End your turn without drawing, and cancel every extra turn you still owe.' },
  turnaround: { name: 'Turnaround', text: 'Reverse the turn order and end your turn without drawing.' },
  floodlight: { name: 'Floodlight', text: 'Show everyone the top 3 cards of the deck.' },
  blackout: { name: 'Blackout', text: 'Pick a player: on their next turn they cannot play any cards, only draw.' },
  scatter: { name: 'Scatter', text: 'Pick a player: they discard 2 random cards from their hand.' },
  spotlight: {
    name: 'Spotlight',
    text: 'Pick a player: one random card in their hand is shown to everyone until it leaves their hand.',
  },
  roundup: { name: 'Roundup', text: 'Shuffle the deck and put every Pixel Bomb on top of it. End your turn without drawing.' },
  rewire: { name: 'Rewire', text: 'Look at the top 3 cards and put them back in any order.' },
  salvage: { name: 'Salvage', text: 'Look at the top 5 cards, take one that is not a bomb into your hand, then shuffle the deck.' },
  recycle: { name: 'Recycle', text: 'Every living player shuffles one random card from their hand into the deck.' },
  junk: { name: 'Junk', text: 'Wild Scrap: counts as any Scrap card in a pair or triple (with at least one real Scrap).' },
  core: {
    name: 'Unstable Core',
    text: 'Drawn face down: put it back anywhere, face up, no Extinguisher needed. Drawn face up: you are out, no Extinguisher can help.',
  },
  timebomb: {
    name: 'Time Bomb',
    text: 'Drawn: it ticks in front of you. After your next 3 draws it goes off and you are out, unless you hold a Wire Cutter. An Extinguisher cannot stop it.',
  },
  cutter: {
    name: 'Wire Cutter',
    text: 'Play it to disarm a Time Bomb in front of you (a Pixel Bomb is hidden in the deck instead). Also saves you from a drawn Pixel Bomb.',
  },
  echo: { name: 'Mimic', text: 'Copy the last action card anyone played (not a Mimic or a Wire Cutter).' },
  jam: {
    name: 'Jam',
    text: 'Pick a player: one random card in their hand is jammed until the end of their next turn. It cannot be played or used to defuse.',
  },
  vest: {
    name: 'Blast Vest',
    text: 'Keep it in your hand: when you draw a Pixel Bomb, keep it in front of you instead (one bomb per vest). Lose the vest and that bomb goes off.',
  },
  blindfold: {
    name: 'Blindfold',
    text: 'Pick a player: they cannot see their hand until they draw a safe card. Meanwhile they can only play a random card.',
  },
  pileup: { name: 'Pile-Up', text: 'End your turn without drawing. The next player takes your remaining turns + 3. Fuse +3.' },
  overtime: { name: 'Overtime', text: 'You must take 2 more turns. The fuse cools by 2.' },
  gear: { name: 'Gear', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  spring: { name: 'Spring', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  wire: { name: 'Wire', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  bolt: { name: 'Bolt', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  battery: { name: 'Battery', text: 'Scrap. Pair: steal random. Triple: name a card.' },
};
