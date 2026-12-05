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
  | FFScrap;

/** action cards that need a target player when played */
export const FF_TARGETED: readonly FFKind[] = ['aimedpotato', 'pickpocket'];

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
}

export interface FFPublicState {
  players: FFPlayerPublic[];
  currentPlayerId: string;
  /** turns the current player must still take (Hot Potato stacks this) */
  turnsRemaining: number;
  deckCount: number;
  bombsInDeck: number;
  discardTop: FFCard | null;
  discardCount: number;
  meter: number;
  meterMax: number;
  meterLevel: FFMeterLevel;
  phase: 'playing' | 'defusing' | 'finished';
  winnerId: string | null;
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
}

export type FFAction =
  | { type: 'play'; cardId: string; /** Aimed Potato / Pickpocket */ targetId?: string }
  | { type: 'combo'; cardIds: string[]; targetId: string; namedKind?: FFKind }
  | { type: 'draw' }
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
  gear: { name: 'Gear', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  spring: { name: 'Spring', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  wire: { name: 'Wire', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  bolt: { name: 'Bolt', text: 'Scrap. Pair: steal random. Triple: name a card.' },
  battery: { name: 'Battery', text: 'Scrap. Pair: steal random. Triple: name a card.' },
};
