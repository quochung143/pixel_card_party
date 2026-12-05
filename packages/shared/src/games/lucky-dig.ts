/**
 * Lucky Dig: an original push-your-luck game. Dig cards one at a time into your cart;
 * bank them whenever you like, but a second card of a kind already in the cart caves it in.
 */

export const LD_KINDS = [
  'gold',
  'lantern',
  'rope',
  'bat',
  'pickaxe',
  'magnet',
  'crystal',
  // Deep Vein expansion
  'quake',
  'mirror',
  // Lucky Charms expansion
  'clover',
  'totem',
  // Rival Claims expansion
  'grapple',
  'chest',
  'key',
] as const;
export type LDKind = (typeof LD_KINDS)[number];
export const LD_BASE_KINDS: readonly LDKind[] = ['gold', 'lantern', 'rope', 'bat', 'pickaxe', 'magnet', 'crystal'];
/** effects a Mirror can copy (the others are passive or only act on themselves) */
export const LD_COPYABLE: readonly LDKind[] = ['lantern', 'rope', 'bat', 'pickaxe', 'magnet', 'quake', 'grapple'];

export interface LDCard {
  id: string;
  kind: LDKind;
  value: number;
}

/** points a card is worth in a vault: Crystals count double */
export function ldWorth(c: Pick<LDCard, 'kind' | 'value'>) {
  return c.kind === 'crystal' ? c.value * 2 : c.value;
}

export interface LDPlayerPublic {
  id: string;
  vault: LDCard[];
  /** Clover bonus points */
  bonus: number;
  score: number;
  left: boolean;
}

export interface LDPublicState {
  players: LDPlayerPublic[];
  currentPlayerId: string;
  /** cards dug this turn, at risk */
  cart: LDCard[];
  /** Ropes left this turn: each one stops one cave-in */
  ropes: number;
  deckCount: number;
  /** cards of each kind still in the deck (every other card is public, so this is common knowledge) */
  deckKinds: Partial<Record<LDKind, number>>;
  discardCount: number;
  discardTop: LDCard | null;
  /** kinds in this match */
  kinds: LDKind[];
  lastBust: { playerId: string; cards: LDCard[] } | null;
  lastBank: { playerId: string; points: number } | null;
  phase: 'playing' | 'finished';
  winnerIds: string[];
}

export interface LDPrivateState {
  /** top card of the deck, seen with a Lantern (only until the deck changes) */
  peek: LDCard | null;
}

export type LDAction = { type: 'draw' } | { type: 'bank' };

export const LD_INFO: Record<LDKind, { name: string; text: string }> = {
  gold: { name: 'Gold', text: 'No effect, but worth 3 to 8 points.' },
  lantern: { name: 'Lantern', text: 'You secretly see the top card of the deck before deciding.' },
  rope: { name: 'Rope', text: 'Saves you from one cave-in this turn: the duplicate card is thrown away instead.' },
  bat: { name: 'Bat', text: 'Startled! You must dig another card right away.' },
  pickaxe: { name: 'Pickaxe', text: 'Break the top card of the deck: it is revealed and discarded.' },
  magnet: {
    name: 'Magnet',
    text: 'Pull a random card from the discard pile into your cart. Its effect does not trigger, but it can cause a cave-in.',
  },
  crystal: { name: 'Crystal', text: 'No effect, but worth double points in your vault.' },
  quake: { name: 'Quake', text: 'Every other player loses the most valuable card in their vault.' },
  mirror: {
    name: 'Mirror',
    text: 'Copies the effect of the card just before it in your cart (Lantern, Rope, Bat, Pickaxe, Magnet, Quake or Grapple).',
  },
  clover: { name: 'Clover', text: 'When you bank a cart with a Clover, gain 1 bonus point per card in the cart.' },
  totem: { name: 'Totem', text: 'Goes straight into your vault, safe from cave-ins. Then keep digging or bank.' },
  grapple: {
    name: 'Grapple',
    text: "Pull the most valuable card from the leading rival's vault into your cart. Its effect does not trigger, but it can cause a cave-in.",
  },
  chest: { name: 'Chest', text: 'Bank it together with a Key to also take 1 random discarded card per card in the cart.' },
  key: { name: 'Key', text: 'Opens a Chest: bank both in one cart for extra treasure from the discard pile.' },
};
