/**
 * Name and rules text for any card, translated, from the shared card library.
 * Used by the card library page, in-game hover tooltips and accessible button labels.
 */
import {
  CARD_LIBRARY,
  CC_COLOR_NAMES,
  EXPANSIONS,
  type CCCard,
  type FFKind,
  type GameId,
  type HDCardKind,
  type LDKind,
  type MBMask,
  type NTColor,
  NT_COLOR_NAMES,
  HD_CARDS,
} from '@pixel/shared';
import { t } from '../i18n';

export interface CardInfo {
  name: string;
  text: string;
  /** translated pack name, null for the base set */
  pack: string | null;
}

function lookup(gameId: GameId, id: string): CardInfo | null {
  const c = CARD_LIBRARY[gameId].find((x) => x.id === id);
  if (!c) return null;
  const pack = c.pack === 'base' ? null : (EXPANSIONS[gameId].find((p) => p.id === c.pack)?.name ?? null);
  return { name: t(c.name), text: t(c.text), pack: pack && t(pack) };
}

export function ccInfo(c: Pick<CCCard, 'color' | 'kind' | 'value'>): CardInfo {
  const base = lookup('color-clash', c.kind) ?? { name: c.kind, text: '', pack: null };
  const color = c.color ? t(CC_COLOR_NAMES[c.color]) : '';
  const name = c.kind === 'number' ? `${color} ${c.value}` : color ? `${color} ${base.name}` : base.name;
  return { ...base, name };
}

export function ffInfo(kind: FFKind): CardInfo {
  return lookup('fuse-frenzy', kind) ?? { name: kind, text: '', pack: null };
}

export function mbInfo(mask: MBMask): CardInfo {
  return lookup('mask-and-bluff', mask) ?? { name: mask, text: '', pack: null };
}

export function ldInfo(kind: LDKind): CardInfo {
  return lookup('lucky-dig', kind) ?? { name: kind, text: '', pack: null };
}

/** a Night Thief item (with its color) or role / ability card */
export function ntInfo(kind: string, color?: NTColor | null): CardInfo {
  const base = lookup('night-thief', kind) ?? { name: kind, text: '', pack: null };
  return color ? { ...base, name: t('{color} {kind}', { color: t(NT_COLOR_NAMES[color]), kind: base.name }) } : base;
}

const HD_RARITY_NAMES = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' } as const;

/** a Hell's Drink action card; the rarity is shown where other games show the pack */
export function hdInfo(kind: HDCardKind): CardInfo {
  const def = HD_CARDS[kind];
  return { name: t(def.name), text: t(def.text), pack: t(HD_RARITY_NAMES[def.rarity]) };
}

/** hover text for a card id in the current game snapshot (hand, discard, peek...) */
export function describeCardFor(gameId: GameId, card: unknown): CardInfo | null {
  if (!card || typeof card !== 'object') return null;
  if (gameId === 'color-clash' && 'kind' in card) return ccInfo(card as CCCard);
  if (gameId === 'fuse-frenzy' && 'kind' in card) return ffInfo((card as { kind: FFKind }).kind);
  if (gameId === 'mask-and-bluff' && 'mask' in card) return mbInfo((card as { mask: MBMask }).mask);
  if (gameId === 'night-thief' && 'kind' in card) {
    const c = card as { kind: string; color?: NTColor };
    return ntInfo(c.kind, c.color);
  }
  if (gameId === 'hells-drink' && 'kind' in card) return hdInfo((card as { kind: HDCardKind }).kind);
  if (gameId === 'lucky-dig' && 'kind' in card) {
    const c = card as { kind: LDKind; value: number };
    const i = ldInfo(c.kind);
    return { ...i, name: `${i.name} ${c.value}` };
  }
  return null;
}
