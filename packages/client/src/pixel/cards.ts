/**
 * Procedural pixel-art card faces and backs (pure canvas drawing, shared by
 * Phaser textures and React previews). All artwork is original.
 */
import type { CardBack, CCCard, FFKind, HDCardKind, HDIntensity, HDRoleId, LDKind, MBMask, NTColor, NTKind } from '@pixel/shared';
import { HD_CARDS, HD_ROLES, NT_KIND_ATTRS } from '@pixel/shared';
import { AVATARS, ICONS, drawSprite, shade, type Sprite } from './sprites';
import { drawTinyText, tinyTextWidth } from './tinyfont';
import { currentLang } from '../i18n';

/**
 * Card-face labels use the 3x5 pixel font (A-Z only), so Vietnamese labels are written
 * without diacritics, the way Vietnamese is often typed casually.
 */
const VI_CARD_LABEL: Record<string, string> = {
  BOMB: 'BOM',
  'EXTIN-\nGUISHER': 'CUU\nHOA',
  DODGE: 'NE',
  'HOT POT': 'KHOAI\nNONG',
  SHUFFLE: 'XAO BAI',
  PEEK: 'NHIN\nTROM',
  BOTTOM: 'RUT DAY',
  COOLANT: 'LAM MAT',
  GEAR: 'BANH\nRANG',
  SPRING: 'LO XO',
  WIRE: 'DAY\nDIEN',
  BOLT: 'BU LONG',
  BATTERY: 'PIN',
  SCRAP: 'PHE LIEU',
  FOX: 'CAO',
  OWL: 'CU',
  BEAR: 'GAU',
  FROG: 'ECH',
  JESTER: 'HE',
  'AIMED\nPOTATO': 'KHOAI\nNEM',
  'SWAP\nENDS': 'DAO\nDAU DUOI',
  'PICK-\nPOCKET': 'MOC TUI',
  SCANNER: 'MAY DO',
  CAT: 'MEO',
  MIME: 'KICH CAM',
  CROWN: 'MIEN',
  VEIL: 'MANG CHE',
  GOLD: 'VANG',
  LANTERN: 'DEN MO',
  ROPE: 'DAY',
  BAT: 'DOI',
  PICKAXE: 'CUOC',
  MAGNET: 'NAM CHAM',
  CRYSTAL: 'PHA LE',
  QUAKE: 'DONG DAT',
  MIRROR: 'GUONG',
  CLOVER: 'CO 4 LA',
  TOTEM: 'BUA',
  VILLAGER: 'DAN LANG',
  THIEF: 'KE TROM',
  'ACCOMP.': 'DONG BON',
  WATCHMAN: 'GAC DEM',
  SMOKE: 'BOM KHOI',
  DISGUISE: 'GIA DANG',
  METAL: 'KIM',
  CLOTH: 'VAI',
  WOOD: 'GO',
  SM: 'NHO',
  LG: 'TO',
  KEY: 'CHIA',
  'FULL\nSTOP': 'DUNG\nHAN',
  'TURN-\nAROUND': 'QUAY\nDAU',
  'FLOOD-\nLIGHT': 'DEN\nPHA',
  GRAPPLE: 'MOC KEO',
  BLACKOUT: 'MAT DIEN',
  SCATTER: 'VUNG\nVAI',
  'SPOT-\nLIGHT': 'DEN\nROI',
  ROUNDUP: 'GOM BOM',
  REWIRE: 'NOI LAI',
  SALVAGE: 'LUOM\nLAT',
  RECYCLE: 'TAI CHE',
  JUNK: 'DO BO',
  WILD: 'TU DO',
  'UNSTABLE\nCORE': 'LOI\nBAT ON',
  'TIME\nBOMB': 'BOM\nHEN GIO',
  'WIRE\nCUTTER': 'KIM\nCAT DAY',
  MIMIC: 'BAT\nCHUOC',
  JAM: 'KET MAY',
  'BLAST\nVEST': 'AO CHONG\nNO',
  'BLIND-\nFOLD': 'BIT MAT',
  'PILE-UP': 'DON DAP',
  'OVER-\nTIME': 'TANG CA',
  PROMPT: 'CHU DE',
  REPLY: 'TRA LOI',
  CHEST: 'RUONG',
  GLOVE: 'GANG',
  FLUTE: 'SAO',
  CRATE: 'THUNG',
};
const cardLabel = (en: string) => (currentLang() === 'vi' ? (VI_CARD_LABEL[en] ?? en) : en);

export const CW = 40;
export const CH = 56;

const INK = '#2b2522';
const CREAM = '#f6ecd9';

export const CC_HEX: Record<string, string> = { ember: '#d9774f', moss: '#6f9a58', tide: '#4f86b8', sun: '#d9b34a' };

function frame(ctx: CanvasRenderingContext2D, fill = CREAM) {
  ctx.clearRect(0, 0, CW, CH);
  ctx.fillStyle = INK;
  ctx.fillRect(1, 0, CW - 2, CH);
  ctx.fillRect(0, 1, CW, CH - 2);
  ctx.fillStyle = fill;
  ctx.fillRect(2, 1, CW - 4, CH - 2);
  ctx.fillRect(1, 2, CW - 2, CH - 4);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(2, CH - 3, CW - 4, 1);
}

function panel(ctx: CanvasRenderingContext2D, color: string, inset = 3) {
  ctx.fillStyle = color;
  ctx.fillRect(inset, inset, CW - inset * 2, CH - inset * 2);
  ctx.fillStyle = shade(color, -0.18);
  ctx.fillRect(inset, CH - inset - 2, CW - inset * 2, 2);
  ctx.fillStyle = shade(color, 0.18);
  ctx.fillRect(inset, inset, CW - inset * 2, 1);
}

function centered(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  color: string,
  scale: number,
  cy = CH / 2,
  override?: Record<string, string>,
) {
  const w = sprite[0].length * scale;
  const h = sprite.length * scale;
  drawSprite(ctx, sprite, Math.round((CW - w) / 2), Math.round(cy - h / 2), scale, color, override);
}

function shadowText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  scale: number,
  align: 'left' | 'center' | 'right' = 'center',
  color = CREAM,
) {
  drawTinyText(ctx, text, x + scale, y + scale, INK, scale, align);
  drawTinyText(ctx, text, x, y, color, scale, align);
}

/* ------------------------------------------------------------- backs */
export function drawCardBack(ctx: CanvasRenderingContext2D, back: CardBack | string) {
  frame(ctx);
  const x0 = 4;
  const y0 = 4;
  const w = CW - 8;
  const h = CH - 8;
  const fills: Record<string, [string, string]> = {
    classic: ['#8a5a3b', '#a8714c'],
    checker: ['#e8a87c', '#d98f63'],
    stars: ['#34405c', '#ecc864'],
    leaf: ['#5d7f4a', '#8fb573'],
    flame: ['#b8534a', '#ecc864'],
    gems: ['#3e3450', '#7fb2d9'],
    moon: ['#232a40', '#e6dcb0'],
  };
  const [a, b] = fills[back] ?? fills.classic;
  ctx.fillStyle = a;
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = b;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let on: boolean;
      if (back === 'checker') on = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0;
      else if (back === 'stars') on = (x * 7 + y * 13) % 29 === 0;
      else if (back === 'leaf') on = (x + y) % 6 === 0 || (x - y + 60) % 6 === 0 ? (x + y) % 12 < 6 : false;
      else if (back === 'moon') on = (x * 5 + y * 11) % 23 === 0 || (x - w / 2) ** 2 + (y - 9) ** 2 < 10;
      else if (back === 'gems') on = Math.abs((x % 8) - 4) + Math.abs((y % 10) - 5) === 3;
      else if (back === 'flame') on = y > h - 10 - Math.abs(((x * 3) % 10) - 5) * 2;
      else on = (x + y) % 6 === 0 || (x - y + 60) % 6 === 0;
      if (on) ctx.fillRect(x0 + x, y0 + y, 1, 1);
    }
  ctx.fillStyle = INK;
  ctx.fillRect(CW / 2 - 8, CH / 2 - 8, 16, 16);
  ctx.fillStyle = CREAM;
  ctx.fillRect(CW / 2 - 7, CH / 2 - 7, 14, 14);
  centered(ctx, ICONS.star, back === 'stars' ? '#34405c' : a, 1);
}

/* ------------------------------------------------------- color clash */
export function ccKey(c: Pick<CCCard, 'color' | 'kind' | 'value'>) {
  return `cc-${c.color ?? 'prism'}-${c.kind}-${c.value ?? ''}`;
}

export function drawColorClash(ctx: CanvasRenderingContext2D, c: Pick<CCCard, 'color' | 'kind' | 'value'>) {
  frame(ctx);
  if (!c.color) {
    // prism: four quadrants
    const cols = [CC_HEX.ember, CC_HEX.sun, CC_HEX.tide, CC_HEX.moss];
    const hw = (CW - 6) / 2;
    const hh = (CH - 6) / 2;
    cols.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(3 + (i % 2) * hw, 3 + Math.floor(i / 2) * hh, hw, hh);
    });
    ctx.fillStyle = INK;
    ctx.fillRect(CW / 2 - 11, CH / 2 - 11, 22, 22);
    ctx.fillStyle = CREAM;
    ctx.fillRect(CW / 2 - 10, CH / 2 - 10, 20, 20);
    const prismIcon = { swap: ICONS.swap, spin: ICONS.spin, roulette: ICONS.roulette }[c.kind as string] ?? ICONS.star;
    centered(ctx, prismIcon, INK, 2);
    const plus = c.kind === 'wild4' ? '+4' : c.kind === 'wild2' ? '+2' : '';
    if (plus) {
      shadowText(ctx, plus, 6, 6, 1, 'left');
      shadowText(ctx, plus, CW - 6, CH - 11, 1, 'right');
    }
    return;
  }
  const col = CC_HEX[c.color];
  panel(ctx, col);
  // central oval
  ctx.fillStyle = CREAM;
  ctx.fillRect(9, 13, CW - 18, CH - 26);
  ctx.fillRect(11, 11, CW - 22, CH - 22);
  const label = c.kind === 'number' ? String(c.value) : c.kind === 'draw2' ? '+2' : '';
  if (label) {
    drawTinyText(ctx, label, CW / 2 + 1, CH / 2 - 7 + 1, shade(col, -0.45), 3, 'center');
    drawTinyText(ctx, label, CW / 2, CH / 2 - 7, col, 3, 'center');
  } else {
    const icon =
      { skip: ICONS.skip, reverse: ICONS.reverse, echo: ICONS.echo, burst: ICONS.burst, flush: ICONS.flush }[c.kind as string] ??
      ICONS.star;
    centered(ctx, icon, col, 2);
  }
  const corner =
    c.kind === 'number'
      ? String(c.value)
      : c.kind === 'draw2'
        ? '+2'
        : (({ skip: 'S', reverse: 'R', echo: 'E', burst: 'B', flush: 'F' } as Record<string, string>)[c.kind] ?? '');
  shadowText(ctx, corner, 5, 5, 1, 'left');
  shadowText(ctx, corner, CW - 5, CH - 10, 1, 'right');
}

/* ------------------------------------------------------- fuse frenzy */
const FF_STYLE: Record<FFKind, { color: string; icon: keyof typeof ICONS; label: string }> = {
  bomb: { color: '#3b332f', icon: 'bomb', label: 'BOMB' },
  extinguisher: { color: '#4f86b8', icon: 'shield', label: 'EXTIN-\nGUISHER' },
  dodge: { color: '#6f9a58', icon: 'dodge', label: 'DODGE' },
  hotpotato: { color: '#d9774f', icon: 'potato', label: 'HOT POT' },
  shuffle: { color: '#8a6aa0', icon: 'reverse', label: 'SHUFFLE' },
  peek: { color: '#5c8fa8', icon: 'eye', label: 'PEEK' },
  bottom: { color: '#a8714c', icon: 'bottom', label: 'BOTTOM' },
  coolant: { color: '#7fb2d9', icon: 'coolant', label: 'COOLANT' },
  gear: { color: '#8a7a6a', icon: 'gear', label: 'GEAR' },
  spring: { color: '#8a7a6a', icon: 'spring', label: 'SPRING' },
  wire: { color: '#8a7a6a', icon: 'wire', label: 'WIRE' },
  bolt: { color: '#8a7a6a', icon: 'bolt', label: 'BOLT' },
  battery: { color: '#8a7a6a', icon: 'battery', label: 'BATTERY' },
  aimedpotato: { color: '#b8534a', icon: 'target', label: 'AIMED\nPOTATO' },
  swapends: { color: '#6a5a8a', icon: 'swapends', label: 'SWAP\nENDS' },
  pickpocket: { color: '#5d7f4a', icon: 'hand', label: 'PICK-\nPOCKET' },
  scanner: { color: '#4f6f84', icon: 'radar', label: 'SCANNER' },
  fullstop: { color: '#b8534a', icon: 'stop', label: 'FULL\nSTOP' },
  turnaround: { color: '#6a5a8a', icon: 'uturn', label: 'TURN-\nAROUND' },
  floodlight: { color: '#c9a24a', icon: 'light', label: 'FLOOD-\nLIGHT' },
  blackout: { color: '#3f3a52', icon: 'blackout', label: 'BLACKOUT' },
  scatter: { color: '#b8734a', icon: 'scatter', label: 'SCATTER' },
  spotlight: { color: '#a8873a', icon: 'spot', label: 'SPOT-\nLIGHT' },
  roundup: { color: '#8a3f3a', icon: 'roundup', label: 'ROUNDUP' },
  rewire: { color: '#4f6f84', icon: 'rewire', label: 'REWIRE' },
  salvage: { color: '#6f7f5a', icon: 'salvage', label: 'SALVAGE' },
  recycle: { color: '#5d7f4a', icon: 'recycle', label: 'RECYCLE' },
  junk: { color: '#7a6a5a', icon: 'junk', label: 'JUNK' },
  core: { color: '#3b332f', icon: 'core', label: 'UNSTABLE\nCORE' },
  timebomb: { color: '#3b332f', icon: 'clock', label: 'TIME\nBOMB' },
  cutter: { color: '#4f86b8', icon: 'cutter', label: 'WIRE\nCUTTER' },
  echo: { color: '#6a5a8a', icon: 'mimic', label: 'MIMIC' },
  jam: { color: '#7a5a4a', icon: 'padlock', label: 'JAM' },
  vest: { color: '#5d6f4a', icon: 'vest', label: 'BLAST\nVEST' },
  blindfold: { color: '#3f3a52', icon: 'blindfold', label: 'BLIND-\nFOLD' },
  pileup: { color: '#b8534a', icon: 'pileup', label: 'PILE-UP' },
  overtime: { color: '#a8873a', icon: 'hourglass', label: 'OVER-\nTIME' },
};

export function drawFuse(ctx: CanvasRenderingContext2D, kind: FFKind) {
  const st = FF_STYLE[kind];
  frame(ctx);
  panel(ctx, st.color);
  const iconColor = kind === 'bomb' || kind === 'timebomb' ? '#d26a5c' : kind === 'core' ? '#c9a2d6' : CREAM;
  const icon = ICONS[st.icon];
  const scale = icon[0].length > 7 ? 2 : 3;
  centered(ctx, icon, iconColor, scale, 22, kind === 'bomb' ? { c: '#5a4f49', k: '#1a1513' } : { k: INK });
  const lines = cardLabel(st.label).split('\n');
  lines.forEach((l, i) => shadowText(ctx, l, CW / 2, CH - 14 - (lines.length - 1 - i) * 7, 1));
  if (kind === 'gear' || kind === 'spring' || kind === 'wire' || kind === 'bolt' || kind === 'battery') {
    drawTinyText(ctx, cardLabel('SCRAP'), 5, 5, shade(st.color, 0.5), 1);
  }
  if (kind === 'junk') drawTinyText(ctx, cardLabel('WILD'), 5, 5, shade(st.color, 0.5), 1);
}

/* ---------------------------------------------------- mask & bluff */
export const MB_HEX: Record<MBMask, string> = {
  fox: '#d9774f',
  owl: '#8a6a4a',
  bear: '#a8714c',
  frog: '#6f9a58',
  jester: '#8a6aa0',
  cat: '#7a7f8f',
  mime: '#4d433d',
  crown: '#c9a24a',
  veil: '#6a4a6a',
};

export function drawMask(ctx: CanvasRenderingContext2D, mask: MBMask) {
  frame(ctx);
  panel(ctx, MB_HEX[mask]);
  ctx.fillStyle = CREAM;
  ctx.fillRect(7, 9, CW - 14, 30);
  const iconColor = mask === 'jester' ? '#c9a2d6' : mask === 'crown' ? '#ecc864' : mask === 'veil' ? '#c9a2d6' : MB_HEX[mask];
  centered(ctx, ICONS[mask], iconColor, 3, 24);
  shadowText(ctx, cardLabel(mask.toUpperCase()), CW / 2, CH - 12, 1);
}

/* --------------------------------------------------------- lucky dig */
export const LD_HEX: Record<LDKind, string> = {
  gold: '#c9a24a',
  lantern: '#d9774f',
  rope: '#a8714c',
  bat: '#5a4f6a',
  pickaxe: '#6a7480',
  magnet: '#b85a5a',
  crystal: '#4f86b8',
  quake: '#8a6a4a',
  mirror: '#5f9aa0',
  clover: '#6f9a58',
  totem: '#8a6aa0',
  grapple: '#6a7480',
  chest: '#a8714c',
  key: '#c9a24a',
};

export function drawDig(ctx: CanvasRenderingContext2D, kind: LDKind, value: number) {
  const col = LD_HEX[kind];
  frame(ctx);
  panel(ctx, col);
  ctx.fillStyle = CREAM;
  ctx.fillRect(6, 17, CW - 12, 25);
  const icon = ICONS[kind];
  const iconColor = kind === 'gold' ? '#ecc864' : kind === 'lantern' || kind === 'key' ? '#8a6a4a' : col;
  centered(ctx, icon, iconColor, icon[0].length > 7 || icon.length > 7 ? 2 : 3, 29);
  shadowText(ctx, String(value), 5, 4, 2, 'left');
  if (kind === 'crystal') shadowText(ctx, 'X2', CW - 5, 5, 1, 'right');
  shadowText(ctx, cardLabel(kind.toUpperCase()), CW / 2, CH - 11, 1);
}

/* -------------------------------------------------------- night thief */
export const NT_HEX: Record<NTColor, string> = { red: '#d26a5c', blue: '#4f86b8', green: '#6f9a58', yellow: '#d9b34a' };
const NT_ROLE_STYLE: Record<string, { color: string; icon: keyof typeof ICONS; label: string }> = {
  villager: { color: '#6f9a58', icon: 'house', label: 'VILLAGER' },
  thief: { color: '#4d433d', icon: 'mask', label: 'THIEF' },
  accomplice: { color: '#6a4a6a', icon: 'hand', label: 'ACCOMP.' },
  watchman: { color: '#4f86b8', icon: 'eye', label: 'WATCHMAN' },
  smoke: { color: '#7a7f8f', icon: 'smoke', label: 'SMOKE' },
  disguise: { color: '#8a6aa0', icon: 'mask', label: 'DISGUISE' },
};

/** an item card (kind + color) or a role / ability card */
export function drawNight(ctx: CanvasRenderingContext2D, kind: string, color?: NTColor | null) {
  frame(ctx);
  const role = NT_ROLE_STYLE[kind];
  if (role) {
    panel(ctx, role.color);
    ctx.fillStyle = CREAM;
    ctx.fillRect(7, 9, CW - 14, 30);
    centered(ctx, ICONS[role.icon], role.color, 3, 24);
    shadowText(ctx, cardLabel(role.label), CW / 2, CH - 12, 1);
    return;
  }
  const col = NT_HEX[color ?? 'red'];
  const attrs = NT_KIND_ATTRS[kind as NTKind];
  panel(ctx, col);
  ctx.fillStyle = CREAM;
  ctx.fillRect(6, 13, CW - 12, 28);
  const icon = ICONS[kind];
  centered(ctx, icon, kind === 'lantern' ? '#8a6a4a' : col, icon[0].length > 7 || icon.length > 7 ? 2 : 3, 27);
  shadowText(ctx, cardLabel(attrs.material.toUpperCase()), 5, 5, 1, 'left');
  shadowText(ctx, cardLabel(attrs.size === 'small' ? 'SM' : 'LG'), CW - 5, 5, 1, 'right');
  shadowText(ctx, cardLabel(kind.toUpperCase()), CW / 2, CH - 11, 1);
}

/* ---------------------------------------------------------- punchline */
/** library face of a Punchline card type: a dark prompt card or a cream answer card */
export function drawPunch(ctx: CanvasRenderingContext2D, kind: 'prompt' | 'answer') {
  frame(ctx);
  if (kind === 'prompt') {
    panel(ctx, '#3b332f');
    centered(ctx, ICONS.blank, '#ecc864', 3, 22);
    shadowText(ctx, cardLabel('PROMPT'), CW / 2, CH - 12, 1);
    return;
  }
  panel(ctx, '#b8734a');
  centered(ctx, ICONS.bubble, CREAM, 3, 22);
  shadowText(ctx, cardLabel('REPLY'), CW / 2, CH - 12, 1);
}

/* ---------------------------------------------------------- hell's drink */
const HD_CATEGORY_HEX = { info: '#3f6f9c', glass: '#7a4a8a', control: '#b8862e', defense: '#4f7a45' } as const;
const HD_RARITY_HEX = { common: '#a89a8c', rare: '#7fb2d9', epic: '#c9a2d6', legendary: '#ecc864' } as const;
/** liquid color by intensity (null: unknown) */
export const HD_LIQUID: Record<string, string> = { unknown: '#6a3a7a', 1: '#8fb573', 5: '#e6c86e', 9: '#e8743c', 10: '#d2463c' };

const HD_LABEL: Record<HDCardKind, [string, string]> = {
  inspector: ['INSPECT', 'SOI LY'],
  'double-vision': ['DOUBLE\nVISION', 'NHIN\nKEP'],
  'mind-reader': ['MIND\nREADER', 'DOC\nY NGHI'],
  'fake-info': ['FAKE\nINFO', 'TIN\nGIA'],
  purify: ['PURIFY', 'THANH\nLOC'],
  injection: ['HELL\nSHOT', 'TIEM\nDOC'],
  exchange: ['EXCHANGE', 'DOI LY'],
  chaos: ['CHAOS', 'HON\nLOAN'],
  'holy-water': ['HOLY\nWATER', 'NUOC\nTHANH'],
  devil: ['DEVIL', 'KHE UOC\nQUY'],
  contamination: ['CONTAM-\nINATE', 'LAY\nNHIEM'],
  dilution: ['DILUTE', 'PHA\nLOANG'],
  challenge: ['DUEL', 'THACH\nDAU'],
  forced: ['FORCED', 'EP\nCHON'],
  skip: ['SKIP', 'BO LUOT'],
  reverse: ['REVERSE', 'DAO\nCHIEU'],
  'swap-fate': ['SWAP\nFATE', 'DOI\nSO'],
  lock: ['LOCK', 'KHOA'],
  ban: ['BAN', 'CAM'],
  shield: ['SHIELD', 'KHIEN'],
  reflection: ['REFLECT', 'PHAN\nCHIEU'],
  'second-chance': ['2ND\nCHANCE', 'CO HOI\n2'],
  'last-breath': ['LAST\nBREATH', 'HOI THO\nCUOI'],
  counter: ['COUNTER', 'PHAN\nDON'],
};

/** an icon key from the shared definitions: Hell's Drink icons are stored as hdName */
export function hdIcon(key: string): Sprite {
  if (key === 'lock') return ICONS.padlock;
  return ICONS[`hd${key[0].toUpperCase()}${key.slice(1)}`] ?? ICONS[key] ?? ICONS.hdQuestion;
}

/** an action card face: category color, rarity stripe, icon and a short label */
export function drawHellCard(ctx: CanvasRenderingContext2D, kind: HDCardKind) {
  const def = HD_CARDS[kind];
  frame(ctx, '#2b1d2e');
  panel(ctx, HD_CATEGORY_HEX[def.category]);
  ctx.fillStyle = HD_RARITY_HEX[def.rarity];
  ctx.fillRect(3, 3, CW - 6, 3);
  ctx.fillStyle = CREAM;
  ctx.fillRect(8, 10, CW - 16, 22);
  centered(ctx, hdIcon(def.icon), HD_CATEGORY_HEX[def.category], 2, 21);
  const label = HD_LABEL[kind][currentLang() === 'vi' ? 1 : 0].split('\n');
  label.forEach((line, i) => shadowText(ctx, line, CW / 2, CH - 17 + i * 7 - (label.length === 1 ? -3 : 0), 1));
}

/** a role tile for the pick screen and the seat badges */
export function drawHellRole(ctx: CanvasRenderingContext2D, role: HDRoleId) {
  const def = HD_ROLES[role];
  frame(ctx, '#2b1d2e');
  panel(ctx, def.color);
  centered(ctx, hdIcon(def.icon), CREAM, 3, 24);
}

/**
 * A goblet on a CW x CH canvas. value: the intensity you know (null = unknown liquid).
 * empty: already drunk. dim: cannot be picked (forced pair).
 */
export function drawGlass(ctx: CanvasRenderingContext2D, value: HDIntensity | null, empty = false, dim = false) {
  ctx.clearRect(0, 0, CW, CH);
  const liquid = empty ? null : HD_LIQUID[value === null ? 'unknown' : String(value)];
  const ink = INK;
  const glass = dim ? '#5a4d5e' : '#c9bfd6';
  // bowl
  const bowl = [
    [6, 8, 28],
    [6, 10, 28],
    [7, 12, 26],
    [7, 14, 26],
    [8, 16, 24],
    [9, 18, 22],
    [10, 20, 20],
    [12, 22, 16],
    [14, 24, 12],
  ];
  ctx.fillStyle = ink;
  ctx.fillRect(5, 6, 30, 2);
  for (const [x, y, w] of bowl) {
    ctx.fillStyle = ink;
    ctx.fillRect(x - 1, y, w + 2, 2);
    ctx.fillStyle = glass;
    ctx.fillRect(x, y, w, 2);
  }
  if (liquid) {
    for (const [x, y, w] of bowl.slice(2)) {
      ctx.fillStyle = dim ? shade(liquid, -0.45) : liquid;
      ctx.fillRect(x + 1, y, w - 2, 2);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(10, 13, 3, 6);
  }
  // stem and foot
  ctx.fillStyle = ink;
  ctx.fillRect(18, 26, 4, 14);
  ctx.fillRect(10, 40, 20, 4);
  ctx.fillStyle = glass;
  ctx.fillRect(19, 26, 2, 14);
  ctx.fillRect(11, 41, 18, 2);
  if (value !== null && !empty) {
    const txt = String(value);
    drawTinyText(ctx, txt, CW / 2 + 1, 15, INK, 2, 'center');
    drawTinyText(ctx, txt, CW / 2, 14, CREAM, 2, 'center');
  }
  if (empty) shadowText(ctx, currentLang() === 'vi' ? 'CAN' : 'EMPTY', CW / 2, 50, 1);
}

/* ---------------------------------------------------------- avatars */
export function drawAvatar(ctx: CanvasRenderingContext2D, sprite: string, color: string, size: number) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#efe0c4';
  ctx.fillRect(1, 1, size - 2, size - 2);
  const sp = AVATARS[sprite] ?? AVATARS.cat;
  drawSprite(ctx, sp, Math.floor((size - 12) / 2), Math.floor((size - 12) / 2), 1, color);
}

export { tinyTextWidth };
