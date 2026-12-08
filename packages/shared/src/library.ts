/**
 * Card library: every card of every game, base set and expansion packs, with the rules text
 * shown when hovering a card. Expansion packs are switched on per room through boolean
 * settings (see `settingKey`), so the catalog, the engines and the library share one source.
 */
import type { CCCard, CCColor } from './games/color-clash';
import { FF_CARD_INFO, type FFKind } from './games/fuse-frenzy';
import { MB_NAMES, type MBMask } from './games/mask-and-bluff';
import { LD_INFO, type LDKind } from './games/lucky-dig';
import { NT_KIND_ATTRS, NT_KIND_NAMES, type NTColor, type NTKind, type NTRole } from './games/night-thief';
import { HD_CARDS, HD_CARD_KINDS, HD_DEFAULT_CONFIG, type HDCardKind } from './games/hells-drink';
import type { GameId, SettingValue } from './types';

export interface ExpansionPack {
  id: string;
  /** boolean room setting that switches the pack on */
  settingKey: string;
  name: string;
  description: string;
}

export type CardFace =
  | { game: 'color-clash'; card: Pick<CCCard, 'color' | 'kind' | 'value'> }
  | { game: 'fuse-frenzy'; kind: FFKind }
  | { game: 'mask-and-bluff'; mask: MBMask }
  | { game: 'lucky-dig'; kind: LDKind; value: number }
  | { game: 'night-thief'; kind: NTRole | NTKind | 'smoke' | 'disguise'; color?: NTColor }
  | { game: 'punchline'; kind: 'prompt' | 'answer' }
  | { game: 'hells-drink'; kind: HDCardKind };

export interface LibraryCard {
  id: string;
  /** 'base' or an ExpansionPack id */
  pack: string;
  name: string;
  text: string;
  /** copies in the deck, e.g. "x8" or "x2 per color" */
  count: string;
  face: CardFace;
}

export const EXPANSIONS: Record<GameId, ExpansionPack[]> = {
  'color-clash': [
    {
      id: 'storm',
      settingKey: 'expStorm',
      name: 'Storm Pack',
      description: 'Adds Echo and Burst: colored action cards that keep the pressure on.',
    },
    {
      id: 'swap',
      settingKey: 'expSwap',
      name: 'Swap Party',
      description: 'Adds Prism Swap and Prism Spin: wild cards that move whole hands around the table.',
    },
    {
      id: 'chaos',
      settingKey: 'expChaos',
      name: 'Chaos Pack',
      description: 'Adds Flush, Prism +2 and Prism Roulette: dump a whole color or make the next player dig for one.',
    },
  ],
  'fuse-frenzy': [
    {
      id: 'keg',
      settingKey: 'expKeg',
      name: 'Powder Keg',
      description: 'Adds Aimed Potato and Swap Ends: aim the danger and rearrange the deck.',
    },
    {
      id: 'toolbox',
      settingKey: 'expToolbox',
      name: 'Toolbox',
      description: 'Adds Pickpocket and Scanner: steal what you need and sense the bombs.',
    },
    {
      id: 'circuit',
      settingKey: 'expCircuit',
      name: 'Short Circuit',
      description: 'Adds Full Stop, Turnaround and Floodlight: shake off stacked turns, flip the order and light up the deck.',
    },
    {
      id: 'sabotage',
      settingKey: 'expSabotage',
      name: 'Sabotage',
      description: 'Adds Blackout, Scatter, Spotlight and Roundup: jam, rob and expose your rivals.',
    },
    {
      id: 'yard',
      settingKey: 'expYard',
      name: 'Salvage Yard',
      description: 'Adds Rewire, Salvage, Recycle, Junk and the Unstable Core: rebuild the deck and beware the core.',
    },
    {
      id: 'timer',
      settingKey: 'expTimer',
      name: 'Countdown',
      description: 'Adds the Time Bomb, Wire Cutter, Mimic and Jam: a bomb that ticks in front of you, and tricks to copy and block.',
    },
    {
      id: 'daredevil',
      settingKey: 'expDaredevil',
      name: 'Daredevil',
      description: 'Adds the Blast Vest, Blindfold, Pile-Up and Overtime: hold a live bomb, play blind and stack the turns.',
    },
  ],
  'mask-and-bluff': [
    {
      id: 'masquerade',
      settingKey: 'expMasquerade',
      name: 'Masquerade',
      description: 'Adds the Cat theme (9 cards) and the Mime, a wild mask that heals a Crack.',
    },
    {
      id: 'shop',
      settingKey: 'expShop',
      name: 'Mask Shop',
      description: 'Adds the Crown, a wild mask that punishes doubters, and the Veil, a bluff that bites back.',
    },
  ],
  'lucky-dig': [
    {
      id: 'deep',
      settingKey: 'expDeep',
      name: 'Deep Vein',
      description: 'Adds Quake and Mirror: shake your rivals and dig up the same trick twice.',
    },
    {
      id: 'charms',
      settingKey: 'expCharms',
      name: 'Lucky Charms',
      description: 'Adds Clover and Totem: a bonus for big carts and treasure that is always safe.',
    },
    {
      id: 'rivals',
      settingKey: 'expRivals',
      name: 'Rival Claims',
      description: 'Adds Grapple, Chest and Key: raid the leader and unlock buried treasure.',
    },
  ],
  'night-thief': [
    {
      id: 'watch',
      settingKey: 'expWatch',
      name: 'Night Watch',
      description: 'Adds the Watchman, a villager who can find out the truth about one player.',
    },
    {
      id: 'tricks',
      settingKey: 'expTricks',
      name: 'Dirty Tricks',
      description: 'Gives the Thief a Smoke Bomb and a Disguise to throw the village off the trail.',
    },
  ],
  punchline: [],
  'hells-drink': [],
};

/** true when the pack is switched on in the given room settings */
export function packEnabled(settings: Record<string, SettingValue | undefined>, gameId: GameId, packId: string): boolean {
  const pack = EXPANSIONS[gameId].find((p) => p.id === packId);
  return !!pack && settings[pack.settingKey] === true;
}

const cc = (
  id: string,
  pack: string,
  name: string,
  text: string,
  count: string,
  kind: CCCard['kind'],
  color: CCColor | null,
  value?: number,
): LibraryCard => ({ id, pack, name, text, count, face: { game: 'color-clash', card: { kind, color, value } } });

const ff = (kind: FFKind, pack: string, count: string): LibraryCard => ({
  id: kind,
  pack,
  name: FF_CARD_INFO[kind].name,
  text: FF_CARD_INFO[kind].text,
  count,
  face: { game: 'fuse-frenzy', kind },
});

const ld = (kind: LDKind, pack: string, count: string, value: number): LibraryCard => ({
  id: kind,
  pack,
  name: LD_INFO[kind].name,
  text: LD_INFO[kind].text,
  count,
  face: { game: 'lucky-dig', kind, value },
});

const ntRole = (kind: NTRole | 'smoke' | 'disguise', pack: string, name: string, count: string, text: string): LibraryCard => ({
  id: kind,
  pack,
  name,
  text,
  count,
  face: { game: 'night-thief', kind },
});

const ntItem = (kind: NTKind, color: NTColor): LibraryCard => ({
  id: kind,
  pack: 'base',
  name: NT_KIND_NAMES[kind],
  text: `An item. ${NT_KIND_ATTRS[kind].material === 'metal' ? 'Metal' : NT_KIND_ATTRS[kind].material === 'cloth' ? 'Cloth' : 'Wood'}, ${NT_KIND_ATTRS[kind].size}. Comes in red, blue, green and yellow.`,
  count: 'x4 colors',
  face: { game: 'night-thief', kind, color },
});

const mb = (mask: MBMask, pack: string, count: string, text: string): LibraryCard => ({
  id: mask,
  pack,
  name: MB_NAMES[mask],
  text,
  count,
  face: { game: 'mask-and-bluff', mask },
});

export const CARD_LIBRARY: Record<GameId, LibraryCard[]> = {
  'color-clash': [
    cc('number', 'base', 'Number', 'Play on the same color or the same number.', 'x19 per color', 'number', 'ember', 7),
    cc('skip', 'base', 'Skip', 'The next player loses their turn.', 'x2 per color', 'skip', 'moss'),
    cc('reverse', 'base', 'Reverse', 'Flip the turn order. With two players it works like Skip.', 'x2 per color', 'reverse', 'tide'),
    cc('draw2', 'base', '+2', 'The next player draws 2 cards and loses their turn.', 'x2 per color', 'draw2', 'sun'),
    cc('wild', 'base', 'Prism', 'Play on anything, then choose the next color.', 'x4', 'wild', null),
    cc(
      'wild4',
      'base',
      'Prism +4',
      'Play on anything and choose the next color. The next player draws 4 and loses their turn.',
      'x4',
      'wild4',
      null,
    ),
    cc('echo', 'storm', 'Echo', 'Take another turn right away. Matches its color or another Echo.', 'x2 per color', 'echo', 'ember'),
    cc('burst', 'storm', 'Burst', 'Every other player draws 1 card. Matches its color or another Burst.', 'x1 per color', 'burst', 'tide'),
    cc('swap', 'swap', 'Prism Swap', 'Play on anything, choose the next color and a player: you swap hands with them.', 'x2', 'swap', null),
    cc(
      'spin',
      'swap',
      'Prism Spin',
      'Play on anything and choose the next color. Everyone passes their hand to the next player in turn order.',
      'x2',
      'spin',
      null,
    ),
    cc(
      'flush',
      'chaos',
      'Flush',
      'Also throw away every other card of its color from your hand. Matches its color or another Flush.',
      'x1 per color',
      'flush',
      'sun',
    ),
    cc(
      'wild2',
      'chaos',
      'Prism +2',
      'Play on anything and choose the next color. The next player draws 2 and loses their turn.',
      'x2',
      'wild2',
      null,
    ),
    cc(
      'roulette',
      'chaos',
      'Prism Roulette',
      'Play on anything and choose the next color. The next player draws until they get a card of that color (at most 10), then loses their turn.',
      'x2',
      'roulette',
      null,
    ),
  ],
  'fuse-frenzy': [
    ff('bomb', 'base', 'players - 1'),
    ff('extinguisher', 'base', '1 each + 2'),
    ff('dodge', 'base', 'x4'),
    ff('hotpotato', 'base', 'x4'),
    ff('shuffle', 'base', 'x4'),
    ff('peek', 'base', 'x5'),
    ff('bottom', 'base', 'x4'),
    ff('coolant', 'base', 'x3'),
    ff('gear', 'base', 'x4'),
    ff('spring', 'base', 'x4'),
    ff('wire', 'base', 'x4'),
    ff('bolt', 'base', 'x4'),
    ff('battery', 'base', 'x4'),
    ff('aimedpotato', 'keg', 'x3'),
    ff('swapends', 'keg', 'x3'),
    ff('pickpocket', 'toolbox', 'x3'),
    ff('scanner', 'toolbox', 'x3'),
    ff('fullstop', 'circuit', 'x3'),
    ff('turnaround', 'circuit', 'x3'),
    ff('floodlight', 'circuit', 'x3'),
    ff('blackout', 'sabotage', 'x3'),
    ff('scatter', 'sabotage', 'x3'),
    ff('spotlight', 'sabotage', 'x3'),
    ff('roundup', 'sabotage', 'x1'),
    ff('rewire', 'yard', 'x3'),
    ff('salvage', 'yard', 'x3'),
    ff('recycle', 'yard', 'x2'),
    ff('junk', 'yard', 'x4'),
    ff('core', 'yard', 'x1'),
    ff('timebomb', 'timer', 'x2'),
    ff('cutter', 'timer', 'x3'),
    ff('echo', 'timer', 'x3'),
    ff('jam', 'timer', 'x2'),
    ff('vest', 'daredevil', 'x1'),
    ff('blindfold', 'daredevil', 'x2'),
    ff('pileup', 'daredevil', 'x3'),
    ff('overtime', 'daredevil', 'x2'),
  ],
  'mask-and-bluff': [
    mb('fox', 'base', 'x9', 'A Fox mask. Honest when the stage theme is Fox.'),
    mb('owl', 'base', 'x9', 'An Owl mask. Honest when the stage theme is Owl.'),
    mb('bear', 'base', 'x9', 'A Bear mask. Honest when the stage theme is Bear.'),
    mb('frog', 'base', 'x9', 'A Frog mask. Honest when the stage theme is Frog.'),
    mb('jester', 'base', 'x4', 'Wild: counts as any theme, so it is always honest.'),
    mb('cat', 'masquerade', 'x9', 'A Cat mask. Adds Cat as a fifth stage theme.'),
    mb('mime', 'masquerade', 'x2', 'Wild: counts as any theme. When revealed by a challenge, its owner heals one Crack.'),
    mb(
      'crown',
      'shop',
      'x2',
      'Wild: counts as any theme. If an honest claim with a Crown is challenged, the challenger gains 2 Cracks instead of 1.',
    ),
    mb(
      'veil',
      'shop',
      'x3',
      'Never matches any theme, so a claim with it is a bluff. But whoever challenges and reveals it gains a Crack too.',
    ),
  ],
  'lucky-dig': [
    ld('gold', 'base', 'x6 (3-8)', 8),
    ld('lantern', 'base', 'x6 (1-6)', 3),
    ld('rope', 'base', 'x6 (1-6)', 2),
    ld('bat', 'base', 'x6 (1-6)', 4),
    ld('pickaxe', 'base', 'x6 (1-6)', 5),
    ld('magnet', 'base', 'x6 (1-6)', 3),
    ld('crystal', 'base', 'x6 (1-6)', 4),
    ld('quake', 'deep', 'x5 (1-5)', 2),
    ld('mirror', 'deep', 'x5 (1-5)', 3),
    ld('clover', 'charms', 'x5 (1-5)', 4),
    ld('totem', 'charms', 'x5 (1-5)', 1),
    ld('grapple', 'rivals', 'x5 (1-5)', 3),
    ld('chest', 'rivals', 'x5 (1-5)', 5),
    ld('key', 'rivals', 'x5 (1-5)', 2),
  ],
  'night-thief': [
    ntRole('villager', 'base', 'Villager', 'x rest', 'Find the thief: follow the clues, investigate, and vote to arrest them.'),
    ntRole(
      'thief',
      'base',
      'Thief',
      'x1',
      'Picks the stolen item among their own and chooses which clue comes out each night. Stay free for three nights.',
    ),
    ntRole('accomplice', 'base', 'Accomplice', 'x1 (7-8 players)', 'Knows the Thief and wins with them. Their own items are innocent.'),
    ntItem('key', 'yellow'),
    ntItem('lantern', 'red'),
    ntItem('glove', 'blue'),
    ntItem('rope', 'green'),
    ntItem('flute', 'yellow'),
    ntItem('crate', 'red'),
    ntRole(
      'watchman',
      'watch',
      'Watchman',
      'x1',
      'A villager. Once per game, instead of investigating, learn whether a player is a thief.',
    ),
    ntRole('smoke', 'tricks', 'Smoke Bomb', 'once per game', "The Thief cancels one night's clue: nothing is revealed that night."),
    ntRole(
      'disguise',
      'tricks',
      'Disguise',
      'once per game',
      'The Thief switches the stolen item to another of their items that matches every clue so far. Earlier findings may now be wrong.',
    ),
  ],
  punchline: [
    {
      id: 'prompt',
      pack: 'base',
      name: 'Prompt card',
      text: 'A sentence with a blank (____). Everyone answers it with cards from their hand. 20 topics.',
      count: 'x200',
      face: { game: 'punchline', kind: 'prompt' },
    },
    {
      id: 'answer',
      pack: 'base',
      name: 'Answer card',
      text: 'Fills a blank. You hold 7 and draw back up after every round.',
      count: 'x1049',
      face: { game: 'punchline', kind: 'answer' },
    },
  ],
  'hells-drink': HD_CARD_KINDS.map((kind) => ({
    id: kind,
    pack: 'base',
    name: HD_CARDS[kind].name,
    text: HD_CARDS[kind].text,
    count: `x${HD_DEFAULT_CONFIG.rarityCopies[HD_CARDS[kind].rarity]}`,
    face: { game: 'hells-drink', kind },
  })),
};
