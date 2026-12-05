export const CC_COLORS = ['ember', 'moss', 'tide', 'sun'] as const;
export type CCColor = (typeof CC_COLORS)[number];
export type CCKind =
  | 'number'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4'
  // Storm Pack expansion
  | 'echo'
  | 'burst'
  // Swap Party expansion (wild)
  | 'swap'
  | 'spin'
  // Chaos Pack expansion
  | 'flush'
  | 'wild2'
  | 'roulette';

/** Prism (wild) kinds: playable on anything, the player picks the next color */
export const CC_WILD_KINDS: readonly CCKind[] = ['wild', 'wild4', 'swap', 'spin', 'wild2', 'roulette'];

export interface CCCard {
  id: string;
  /** null for Prism (wild) cards */
  color: CCColor | null;
  kind: CCKind;
  value?: number;
}

export interface CCPlayerPublic {
  id: string;
  handCount: number;
  calledLast: boolean;
}

export interface CCPublicState {
  players: CCPlayerPublic[];
  currentPlayerId: string;
  direction: 1 | -1;
  topCard: CCCard;
  activeColor: CCColor;
  drawPileCount: number;
  discardCount: number;
  phase: 'playing' | 'finished';
  winnerId: string | null;
  /** true when the current player has drawn this turn and may play that card or pass */
  hasDrawn: boolean;
  /** players with one card who have not called "Last Card!" and can be caught */
  catchable: string[];
}

export interface CCPrivateState {
  hand: CCCard[];
  /** ids of cards in hand the player may legally play right now */
  playableIds: string[];
  drawnCardId: string | null;
}

export type CCAction =
  | { type: 'play'; cardId: string; color?: CCColor; callLast?: boolean; /** Prism Swap only */ targetId?: string }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'callLast' }
  | { type: 'catch'; targetId: string };

export const CC_COLOR_NAMES: Record<CCColor, string> = {
  ember: 'Ember',
  moss: 'Moss',
  tide: 'Tide',
  sun: 'Sun',
};
