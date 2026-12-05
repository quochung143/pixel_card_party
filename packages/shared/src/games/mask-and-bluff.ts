/** every theme that exists; Cat only joins the stage with the Masquerade expansion */
export const MB_THEMES = ['fox', 'owl', 'bear', 'frog', 'cat'] as const;
export const MB_BASE_THEMES = ['fox', 'owl', 'bear', 'frog'] as const;
export type MBTheme = (typeof MB_THEMES)[number];
/** jester, mime and crown match any theme; veil never matches */
export type MBMask = MBTheme | 'jester' | 'mime' | 'crown' | 'veil';
export const MB_WILD: readonly MBMask[] = ['jester', 'mime', 'crown'];

export interface MBCard {
  id: string;
  mask: MBMask;
}

export interface MBPlayerPublic {
  id: string;
  handCount: number;
  cracks: number;
  eliminated: boolean;
}

export interface MBClaim {
  playerId: string;
  count: number;
  theme: MBTheme;
}

export interface MBReveal {
  claimantId: string;
  challengerId: string;
  cards: MBCard[];
  truthful: boolean;
  /** who picked up the stage pile */
  loserId: string;
  pileSize: number;
}

export interface MBPublicState {
  players: MBPlayerPublic[];
  /** themes in play this match */
  themes: MBTheme[];
  currentPlayerId: string;
  /** null while the lead player has not chosen a theme yet */
  theme: MBTheme | null;
  leaderId: string;
  stagePileCount: number;
  /** most recent claim still open to challenge (only by currentPlayerId) */
  openClaim: MBClaim | null;
  passesInRow: number;
  lastReveal: MBReveal | null;
  setAsideCount: number;
  maxCracks: number;
  phase: 'playing' | 'finished';
  winnerId: string | null;
}

export interface MBPrivateState {
  hand: MBCard[];
}

export type MBAction = { type: 'play'; cardIds: string[]; theme?: MBTheme } | { type: 'pass' } | { type: 'challenge' };

export const MB_NAMES: Record<MBMask, string> = {
  fox: 'Fox',
  owl: 'Owl',
  bear: 'Bear',
  frog: 'Frog',
  cat: 'Cat',
  jester: 'Jester',
  mime: 'Mime',
  crown: 'Crown',
  veil: 'Veil',
};
