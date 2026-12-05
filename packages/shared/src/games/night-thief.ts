/**
 * Night Thief: an original social deduction game. Every player shows three items; the thief
 * secretly picked one of theirs for the crime. Clues about that item come out night by night,
 * everyone investigates someone, then the table votes to arrest a suspect.
 */

export const NT_COLORS = ['red', 'blue', 'green', 'yellow'] as const;
export type NTColor = (typeof NT_COLORS)[number];
export const NT_KINDS = ['key', 'lantern', 'glove', 'rope', 'flute', 'crate'] as const;
export type NTKind = (typeof NT_KINDS)[number];
export type NTMaterial = 'metal' | 'cloth' | 'wood';
export type NTSize = 'small' | 'big';
/** material + size pin down the kind of item; the color is separate */
export const NT_KIND_ATTRS: Record<NTKind, { material: NTMaterial; size: NTSize }> = {
  key: { material: 'metal', size: 'small' },
  lantern: { material: 'metal', size: 'big' },
  glove: { material: 'cloth', size: 'small' },
  rope: { material: 'cloth', size: 'big' },
  flute: { material: 'wood', size: 'small' },
  crate: { material: 'wood', size: 'big' },
};
export const NT_ATTRS = ['color', 'material', 'size'] as const;
export type NTAttr = (typeof NT_ATTRS)[number];

export type NTRole = 'villager' | 'thief' | 'accomplice' | 'watchman';
export const NT_THIEVES: readonly NTRole[] = ['thief', 'accomplice'];

export interface NTItem {
  id: string;
  kind: NTKind;
  color: NTColor;
}

export function ntAttr(item: Pick<NTItem, 'kind' | 'color'>, attr: NTAttr): string {
  return attr === 'color' ? item.color : NT_KIND_ATTRS[item.kind][attr];
}

export interface NTClue {
  attr: NTAttr;
  value: string;
}

export type NTPhase = 'choose' | 'clue' | 'investigate' | 'vote' | 'finished';

export interface NTPlayerPublic {
  id: string;
  items: NTItem[];
  arrested: boolean;
  left: boolean;
  /** revealed when arrested and at the end of the game */
  role: NTRole | null;
  /** has acted in the current simultaneous phase */
  acted: boolean;
}

export interface NTPublicState {
  players: NTPlayerPublic[];
  phase: NTPhase;
  /** night 1..3 */
  round: number;
  rounds: number;
  clues: NTClue[];
  /** the two clue types the thief chooses between this night */
  clueOptions: NTAttr[];
  /** expansions in play */
  watch: boolean;
  tricks: boolean;
  smokeUsed: boolean;
  disguiseUsed: boolean;
  lastVote: { votes: Record<string, string | null>; arrestedId: string | null } | null;
  winner: 'village' | 'thieves' | null;
  /** revealed at the end */
  evidenceId: string | null;
}

export interface NTFinding {
  targetId: string;
  /** an item of the target that was NOT used (null: nothing new to find) */
  itemId: string | null;
  round: number;
}

export interface NTPrivateState {
  role: NTRole | null;
  /** thieves see each other */
  partners: string[];
  /** thieves know the stolen item */
  evidenceId: string | null;
  findings: NTFinding[];
  watchUsed: boolean;
  watchResult: { targetId: string; thief: boolean } | null;
  /** my choice in the current phase */
  investigateId: string | null;
  voteId: string | null | undefined;
}

export type NTAction =
  | { type: 'choose'; itemId: string }
  | { type: 'clue'; attr: NTAttr }
  | { type: 'smoke' }
  | { type: 'disguise'; itemId: string }
  | { type: 'investigate'; targetId: string }
  | { type: 'watch'; targetId: string }
  | { type: 'vote'; targetId: string | null };

export const NT_KIND_NAMES: Record<NTKind, string> = {
  key: 'Key',
  lantern: 'Lantern',
  glove: 'Glove',
  rope: 'Rope',
  flute: 'Flute',
  crate: 'Crate',
};
export const NT_COLOR_NAMES: Record<NTColor, string> = { red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow' };
export const NT_ROLE_NAMES: Record<NTRole, string> = {
  villager: 'Villager',
  thief: 'Thief',
  accomplice: 'Accomplice',
  watchman: 'Watchman',
};
export const ntItemName = (i: Pick<NTItem, 'kind' | 'color'>) => `${NT_COLOR_NAMES[i.color]} ${NT_KIND_NAMES[i.kind]}`;
