import { CC_COLORS, CC_WILD_KINDS, type CCCard, type CCColor } from '@pixel/shared';

export interface DeckOptions {
  /** Storm Pack: Echo x2 and Burst x1 per color */
  storm?: boolean;
  /** Swap Party: Prism Swap x2, Prism Spin x2 */
  swap?: boolean;
  /** Chaos Pack: Flush x1 per color, Prism +2 x2, Prism Roulette x2 */
  chaos?: boolean;
}

/** Builds the Color Clash deck: 108 base cards plus any expansion packs. */
export function buildDeck(opts: DeckOptions = {}): CCCard[] {
  const deck: CCCard[] = [];
  let n = 0;
  const id = () => `c${n++}`;
  for (const color of CC_COLORS) {
    deck.push({ id: id(), color, kind: 'number', value: 0 });
    for (let v = 1; v <= 9; v++) {
      deck.push({ id: id(), color, kind: 'number', value: v });
      deck.push({ id: id(), color, kind: 'number', value: v });
    }
    for (const kind of ['skip', 'reverse', 'draw2'] as const) {
      deck.push({ id: id(), color, kind });
      deck.push({ id: id(), color, kind });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: id(), color: null, kind: 'wild' });
    deck.push({ id: id(), color: null, kind: 'wild4' });
  }
  if (opts.storm)
    for (const color of CC_COLORS) {
      deck.push({ id: id(), color, kind: 'echo' }, { id: id(), color, kind: 'echo' }, { id: id(), color, kind: 'burst' });
    }
  if (opts.swap)
    for (let i = 0; i < 2; i++) {
      deck.push({ id: id(), color: null, kind: 'swap' }, { id: id(), color: null, kind: 'spin' });
    }
  if (opts.chaos) {
    for (const color of CC_COLORS) deck.push({ id: id(), color, kind: 'flush' });
    for (let i = 0; i < 2; i++) deck.push({ id: id(), color: null, kind: 'wild2' }, { id: id(), color: null, kind: 'roulette' });
  }
  return deck;
}

export function isPlayable(card: CCCard, top: CCCard, activeColor: CCColor): boolean {
  if (CC_WILD_KINDS.includes(card.kind)) return true;
  if (card.color === activeColor) return true;
  if (card.kind !== top.kind) return false;
  return card.kind !== 'number' || card.value === top.value;
}

/** Scoring points of a card left in hand (winner collects these). */
export function cardPoints(card: CCCard): number {
  if (card.kind === 'number') return card.value ?? 0;
  if (CC_WILD_KINDS.includes(card.kind)) return 50;
  return 20;
}

export function describeCard(card: CCCard): string {
  const color = card.color ? card.color[0].toUpperCase() + card.color.slice(1) + ' ' : '';
  switch (card.kind) {
    case 'number':
      return `${color}${card.value}`;
    case 'skip':
      return `${color}Skip`;
    case 'reverse':
      return `${color}Reverse`;
    case 'draw2':
      return `${color}+2`;
    case 'wild':
      return 'Prism';
    case 'wild4':
      return 'Prism +4';
    case 'echo':
      return `${color}Echo`;
    case 'burst':
      return `${color}Burst`;
    case 'swap':
      return 'Prism Swap';
    case 'spin':
      return 'Prism Spin';
    case 'flush':
      return `${color}Flush`;
    case 'wild2':
      return 'Prism +2';
    case 'roulette':
      return 'Prism Roulette';
  }
}
