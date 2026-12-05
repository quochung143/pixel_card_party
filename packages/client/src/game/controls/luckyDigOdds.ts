import type { LDCard, LDPublicState } from '@pixel/shared';

/**
 * Chance (0-100) that the next dig caves the cart in, from public information: the cards
 * of each kind still in the deck. A Totem never enters the cart, so it is never a risk.
 * With a Lantern peek the answer is certain.
 */
export function caveInChance(pub: Pick<LDPublicState, 'cart' | 'deckKinds' | 'deckCount'>, peek: LDCard | null = null) {
  const inCart = new Set(pub.cart.map((c) => c.kind));
  if (peek) return peek.kind !== 'totem' && inCart.has(peek.kind) ? 100 : 0;
  if (!pub.deckCount) return 0;
  let risky = 0;
  for (const kind of inCart) if (kind !== 'totem') risky += pub.deckKinds[kind] ?? 0;
  return Math.round((risky / pub.deckCount) * 100);
}
