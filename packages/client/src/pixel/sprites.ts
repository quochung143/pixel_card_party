/**
 * Original pixel-art bitmaps. Each sprite is an array of equal-length rows.
 * Palette characters:
 *   .  transparent      k  ink (charcoal)   w  cream
 *   c  primary color    d  darker primary   y  yellow
 *   p  pink             r  red              g  green   b blue   o orange
 */
export type Sprite = string[];

export const PALETTE: Record<string, string> = {
  k: '#2b2522',
  w: '#f6ecd9',
  y: '#ecc864',
  p: '#e88fa0',
  r: '#d26a5c',
  g: '#8fb573',
  b: '#7fb2d9',
  o: '#e8a87c',
};

export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 + amt))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function colorFor(ch: string, primary: string): string | null {
  if (ch === '.') return null;
  if (ch === 'c') return primary;
  if (ch === 'd') return shade(primary, -0.3);
  return PALETTE[ch] ?? null;
}

/** draws a sprite into a 2D canvas context */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: Sprite,
  x: number,
  y: number,
  scale: number,
  primary = '#2b2522',
  override?: Record<string, string>,
) {
  for (let r = 0; r < sprite.length; r++) {
    for (let c = 0; c < sprite[r].length; c++) {
      const ch = sprite[r][c];
      const col = override?.[ch] ?? colorFor(ch, primary);
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
    }
  }
}

export const AVATARS: Record<string, Sprite> = {
  cat: [
    '.k........k.',
    'kck......kck',
    'kcck....kcck',
    'kccckkkkccck',
    'kcccccccccck',
    'kcwkccccwkck',
    'kcwkccccwkck',
    'kccccppcccck',
    'kcccckkcccck',
    '.kcccccccck.',
    '..kkkkkkkk..',
    '............',
  ],
  frog: [
    '.kkk....kkk.',
    'kwwwk..kwwwk',
    'kwkwkkkkwkwk',
    'kcccccccccck',
    'kcccccccccck',
    'kckcccccckck',
    'kcckkkkkkcck',
    'kcccccccccck',
    '.kcccccccck.',
    'kcck....kcck',
    'kkkk....kkkk',
    '............',
  ],
  robot: [
    '.....kk.....',
    '.....yy.....',
    '.kkkkkkkkkk.',
    '.kcccccccck.',
    '.kcwwccwwck.',
    '.kcwkccwkck.',
    '.kcccccccck.',
    '.kckkkkkkck.',
    '.kcccccccck.',
    '.kkkkkkkkkk.',
    '..kk....kk..',
    '..kk....kk..',
  ],
  ghost: [
    '....kkkk....',
    '..kkwwwwkk..',
    '.kwwwwwwwwk.',
    '.kwkkwwkkwk.',
    '.kwkkwwkkwk.',
    '.kwwwwwwwwk.',
    '.kwccwwccwk.',
    '.kwwwwwwwwk.',
    '.kwwwwwwwwk.',
    '.kwwkwwkwwk.',
    '.kk..kk..kk.',
    '............',
  ],
  knight: [
    '.....cc.....',
    '....ccc.....',
    '...kkkkkk...',
    '..kwwwwwwk..',
    '.kwwwwwwwwk.',
    '.kkkkkkkkkk.',
    '.kwkwkwkwwk.',
    '.kkkkkkkkkk.',
    '.kwwwwwwwwk.',
    '..kwwwwwwk..',
    '...kkkkkk...',
    '............',
  ],
  slime: [
    '............',
    '............',
    '.....kk.....',
    '....kcck....',
    '...kcwcck...',
    '..kcwcccck..',
    '.kcccccccck.',
    '.kckkcckkck.',
    'kcccccccccck',
    'kccccddcccck',
    '.kkkkkkkkkk.',
    '............',
  ],
  owl: [
    '.k........k.',
    '.kk......kk.',
    '.kckkkkkkck.',
    'kcwwwccwwwck',
    'kcwkwccwkwck',
    'kcwwwyywwwck',
    'kccccyycccck',
    'kcdcdccdcdck',
    'kcdcdccdcdck',
    '.kcccccccck.',
    '..kykkkkyk..',
    '............',
  ],
  mushroom: [
    '....kkkk....',
    '..kkccwckk..',
    '.kcwwcccwck.',
    'kcwwcccccwck',
    'kcccccwwccck',
    'kkkkkkkkkkkk',
    '...kwwwwk...',
    '..kwkwwkwk..',
    '..kwwwwwwk..',
    '..kwwwwwwk..',
    '...kkkkkk...',
    '............',
  ],
};

export const ICONS: Record<string, Sprite> = {
  spades: ['...c...', '..ccc..', '.ccccc.', 'ccccccc', 'ccccccc', '.c.c.c.', '..ccc..'],
  hearts: ['.cc.cc.', 'ccccccc', 'ccccccc', 'ccccccc', '.ccccc.', '..ccc..', '...c...'],
  diamonds: ['...c...', '..ccc..', '.ccccc.', 'ccccccc', '.ccccc.', '..ccc..', '...c...'],
  clubs: ['..ccc..', '..ccc..', 'cc.c.cc', 'ccccccc', 'cc.c.cc', '...c...', '..ccc..'],
  bomb: ['.....k.y.', '....k.y..', '..kkkk...', '.kccckk..', 'kcwcccck.', 'kcwcccck.', 'kcccccck.', '.kcccck..', '..kkkk...'],
  flame: ['....c....', '...cc....', '...ccc...', '..cccc.c.', '.ccyccc..', '.cyyycc..', 'ccyyyycc.', '.cyyyyc..', '..cccc...'],
  shield: ['ccccccc', 'cwwcwwc', 'cwwcwwc', 'ccccccc', 'cwwcwwc', '.cwcwc.', '..ccc..'],
  eye: ['..ccccc..', '.cwwwwwc.', 'cwwkkkwwc', 'cwwkkkwwc', '.cwwwwwc.', '..ccccc..'],
  reverse: ['..c....', '.cccccc', '..c...c', 'c...c..', 'cccccc.', '....c..', '.......'],
  skip: ['.ccccc.', 'cc...cc', 'c.c...c', 'c..c..c', 'c...c.c', 'cc...cc', '.ccccc.'],
  star: ['....c....', '....c....', '...ccc...', 'ccccccccc', '.ccccccc.', '..ccccc..', '..cc.cc..', '.cc...cc.', 'c.......c'],
  mask: ['.ccccccc.', 'ccccccccc', 'cckkckkcc', 'cckkckkcc', 'ccccccccc', '.ccc.ccc.', '..c...c..'],
  fox: ['c.......c', 'cc.....cc', 'ccccccccc', 'ckccccckc', 'cwwcccwwc', '.cwwkwwc.', '..cwwwc..', '...ccc...'],
  owl: ['c.......c', '.ccccccc.', 'cwwcccwwc', 'wkwcccwkw', 'cwwcycwwc', 'ccccycccc', '.cdcdcdc.', '..ccccc..'],
  bear: ['.cc...cc.', 'ccccccccc', 'ccccccccc', 'ckccccckc', 'cccwwwccc', 'ccwwkwwcc', '.ccwwwcc.', '..ccccc..'],
  frog: ['.ww...ww.', 'wkwcccwkw', 'ccccccccc', 'ccccccccc', 'cckkkkkcc', '.ccccccc.', '..cc.cc..'],
  jester: ['c...c...c', 'cc.ccc.cc', '.ccccccc.', '.wwwwwww.', '.wkwwwkw.', '.wwwwwww.', '.wwkkkww.', '..wwwww..'],
  gear: ['..c.c.c..', '.ccccccc.', 'ccc...ccc', '.cc...cc.', 'ccc...ccc', '.ccccccc.', '..c.c.c..'],
  spring: ['ccccccc', '.....cc', 'ccccccc', 'cc.....', 'ccccccc', '.....cc', 'ccccccc'],
  wire: ['cc.....', '.cc....', '..ccc..', '....cc.', '.....cc', '....cc.', '..ccc..'],
  bolt: ['....cc', '...cc.', '..cc..', '.ccccc', '...cc.', '..cc..', '.cc...'],
  battery: ['..cc..', 'cccccc', 'cwwwwc', 'cccccc', 'cccccc', 'cccccc', 'cccccc'],
  dodge: ['...c...', '....c..', 'ccccccc', '....c..', '...c...'],
  potato: ['..ccc..', '.ccccc.', 'ccwcccc', 'ccccccc', 'cccccwc', '.ccccc.', '..ccc..'],
  bottom: ['...c...', '..ccc..', '.ccccc.', '...c...', '...c...', '.......', 'ccccccc'],
  coolant: ['c..c..c', '.c.c.c.', '..ccc..', 'ccccccc', '..ccc..', '.c.c.c.', 'c..c..c'],
  chip: ['..ccc..', '.cwcwc.', 'ccccccc', 'cwcccwc', 'ccccccc', '.cwcwc.', '..ccc..'],
  crack: ['..c....', '...c...', '..c....', '...cc..', '.....c.', '....c..', '.....c.'],
  crown: ['c..c..c', 'cc.c.cc', 'ccccccc', 'cycycyc', 'ccccccc'],
  heart: ['.cc.cc.', 'ccccccc', 'ccccccc', '.ccccc.', '..ccc..', '...c...'],
  // expansion cards
  echo: ['..c..c.', '.cc.cc.', 'ccccccc', '.cc.cc.', '..c..c.'],
  burst: ['...c...', '.c.c.c.', '..ccc..', 'cccwccc', '..ccc..', '.c.c.c.', '...c...'],
  swap: ['....c..', 'cccccc.', '....c..', '.......', '..c....', '.cccccc', '..c....'],
  spin: ['..cccc.', '.c...cc', 'c....cc', 'c......', 'c.....c', '.c...c.', '..ccc..'],
  target: ['..ccc..', '.c...c.', 'c..c..c', 'c.ccc.c', 'c..c..c', '.c...c.', '..ccc..'],
  swapends: ['.c.....', 'ccc....', '.c.....', '.c...c.', '.c...c.', '....ccc', '.....c.'],
  hand: ['.c.c.c.', '.c.c.c.', '.ccccc.', 'cccccc.', '.ccccc.', '..cccc.', '..ccc..'],
  radar: ['ccccccc', 'c.....c', 'c.c...c', 'c..c..c', 'c...c.c', 'c.....c', 'ccccccc'],
  cat: ['c.......c', 'cc.....cc', 'ccccccccc', 'cwwcccwwc', 'cwkcccwkc', 'ccccpcccc', '.cc.c.cc.', '..ccccc..'],
  mime: ['..ccccc..', '.cwwwwwc.', 'cwkwwwkwc', 'cwkwwwkwc', 'cwwwwwwwc', 'cwrrrrrwc', '.cwwwwwc.', '..ccccc..'],
  // Lucky Dig
  gold: ['...ccc...', '..cwwcc..', '.cwccccc.', 'ccccccccd', 'cccccccdd', '.cddddddd', '..ddddd..'],
  lantern: ['...k...', '..kkk..', '.kkkkk.', 'kcyyyck', 'kcywyck', 'kcyyyck', '.kkkkk.'],
  rope: ['..ccc..', '.c...c.', 'c..c..c', 'c.c.c.c', 'c..c..c', '.c...c.', '..ccc.c', '......c'],
  bat: ['c.......c', 'cc.c.c.cc', 'ccccccccc', 'cccwcwccc', '.ccccccc.', '.c..c..c.'],
  pickaxe: ['.ccccc.', 'cc.k.cc', 'c..k..c', '...k...', '...k...', '...k...', '...k...'],
  magnet: ['.ccccc.', 'ccccccc', 'cc...cc', 'cc...cc', 'cc...cc', 'ww...ww', 'ww...ww'],
  crystal: ['...c...', '..cwc..', '.cwccc.', 'cwccccd', '.ccccd.', '..ccd..', '...d...'],
  quake: ['....c....', '...c.c...', 'c.c...c.c', '.c.....c.', '.........', 'ccccccccc', 'c.cc.cc.c'],
  mirror: ['.ccccc.', 'cwwwwbc', 'cwwwbbc', 'cwwbbbc', 'cwbbbbc', '.ccccc.', '...c...', '..ccc..'],
  clover: ['.cc.cc.', 'ccc.ccc', '.ccccc.', 'ccc.ccc', '.cc.cc.', '...c...', '....c..'],
  totem: ['.ccccc.', 'cwkckwc', 'ccccccc', '.ckkkc.', '.ccccc.', 'cwkckwc', 'ccccccc', '.ckkkc.'],
  // Night Thief
  key: ['.ccc...', 'c...c..', 'c...c..', '.ccc...', '..c....', '..cc...', '..c....', '..cc...'],
  glove: ['.c.c.c.', '.c.c.c.', 'cc.c.c.', 'ccccccc', '.cccccc', '.ccccc.', '..cccc.', '..cccc.'],
  flute: ['......c', '.....c.', '....w..', '...c...', '..w....', '.c.....', 'c......'],
  crate: ['ccccccc', 'cwdddwc', 'cdwdwdc', 'cddwddc', 'cdwdwdc', 'cwdddwc', 'ccccccc'],
  house: ['...c...', '..ccc..', '.ccccc.', 'ccccccc', '.cwcwc.', '.cwcwc.', '.ccccc.'],
  smoke: ['..cc...', '.cccc.c', 'cccccc.', '.cccccc', 'cccccc.', '.cccc..', '..c....'],
  // Chaos Pack / Short Circuit / Rival Claims
  blackout: ['c.ccc..', '.c...c.', 'c.c..c.', 'c..c.c.', '.c..c..', '..cc.c.', '..cc..c'],
  scatter: ['c..c..c', '.......', '..c.c..', 'c..c..c', '..c.c..', '.......', 'c..c..c'],
  spot: ['ccc....', 'cccc...', '.cccc..', '..c.cc.', '...c.cc', '....ccc', '.....cc'],
  roundup: ['...c...', '..ccc..', '.c.c.c.', '...c...', '.......', 'ccc.ccc', 'ccc.ccc'],
  rewire: ['cc...cc', '.c...c.', '.ccccc.', '...c...', '.ccccc.', '.c...c.', 'cc...cc'],
  salvage: ['.ccc...', 'c...c..', 'c...c..', 'c...c..', '.ccc...', '....cc.', '.....cc'],
  recycle: ['..ccc..', '.c...c.', 'c.....c', 'c..c..c', 'c.ccc.c', '.c...c.', '..c....'],
  junk: ['c.c.cc.', '.ccc..c', 'cc.c.c.', '..ccc..', '.c.c.cc', 'c..cc..', '.cc..c.'],
  core: ['..ccc..', '.cwcwc.', 'ccwkwcc', 'cwkkkwc', 'ccwkwcc', '.cwcwc.', '..ccc..'],
  clock: ['c.....c', '.ccccc.', 'cwwkwwc', 'cwwkwwc', 'cwwkkwc', 'cwwwwwc', '.ccccc.'],
  cutter: ['c.....c', '.c...c.', '..c.c..', '...c...', '..c.c..', 'cc...cc', 'cc...cc'],
  mimic: ['ccc....', 'c.c....', 'ccccc..', '..c.c..', '..ccccc', '....c.c', '....ccc'],
  padlock: ['..ccc..', '.c...c.', '.c...c.', 'ccccccc', 'ccckccc', 'ccckccc', 'ccccccc'],
  vest: ['cc...cc', 'ccc.ccc', 'ccccccc', '.cwcwc.', '.ccccc.', '.cwcwc.', '.ccccc.'],
  blindfold: ['.ccccc.', 'c.....c', 'kkkkkkk', 'kkkkkkk', 'c.....c', 'c..c..c', '.ccccc.'],
  pileup: ['c..c..c', '.c.c.c.', '..ccc..', 'c..c..c', '.c.c.c.', '..ccc..', '...c...'],
  hourglass: ['ccccccc', '.c...c.', '..ccc..', '...c...', '..c.c..', '.ccccc.', 'ccccccc'],
  // Hell's Drink
  hdFlask: ['..ccc..', '...c...', '...c...', '..c.c..', '.cwwwc.', 'cwwwwwc', '.ccccc.'],
  hdStrings: ['ccccccc', '.c.c.c.', '.c.c.c.', '.c.c.c.', '.c...c.', '.c...c.', 'kk...kk'],
  hdOrb: ['..ccc..', '.cwccc.', 'cwccccc', 'ccccccc', '.ccccc.', '..kkk..', '.kkkkk.'],
  hdDice: ['ccccccc', 'cwcccwc', 'ccccccc', 'cccwccc', 'ccccccc', 'cwcccwc', 'ccccccc'],
  hdCards: ['..ccccc', '..cwwwc', 'ccccwwc', 'cwwcwwc', 'cwwcccc', 'cwwwc..', 'ccccc..'],
  hdShaker: ['..ccc..', '..ccc..', '.ccccc.', '.cwwwc.', '.cwwwc.', '.cwwwc.', '.ccccc.'],
  hdSkull: ['.ccccc.', 'ccccccc', 'ckkckkc', 'ccccccc', '.cc.cc.', '.c.c.c.', '.......'],
  hdEyes: ['.......', '.c...c.', 'cwc.cwc', 'ckc.ckc', 'cwc.cwc', '.c...c.', '.......'],
  hdBrain: ['.cc.cc.', 'cwccwcc', 'ccwcccw', 'cccwccc', 'cwcccwc', '.ccccc.', '...c...'],
  hdDrop: ['...c...', '...c...', '..ccc..', '.ccccc.', '.cwcccc', '.cwccc.', '..ccc..'],
  hdSyringe: ['......c', '.....c.', '..ccc..', '.cwwc..', 'cwwc...', '.cc....', 'c......'],
  hdSwirl: ['.ccccc.', 'c.....c', 'c.ccc.c', 'c.c.c.c', 'c.c...c', 'c.cccc.', 'c......'],
  hdHalo: ['.ccccc.', 'c.....c', '.ccccc.', '.......', '..www..', '.wwwww.', '..www..'],
  hdHorns: ['c.....c', 'cc...cc', '.ccccc.', 'ccrcrcc', 'ccccccc', '.ccccc.', '..ccc..'],
  hdBubbles: ['.....c.', '....cwc', '.c...c.', 'cwc....', '.c..cc.', '...cwwc', '....cc.'],
  hdDrops: ['.c...c.', '.c...c.', 'ccc.ccc', 'ccc.ccc', 'cwc.cwc', '.c...c.', '.......'],
  hdSwords: ['c.....c', '.c...c.', '..c.c..', '...c...', '..c.c..', 'kk...kk', 'k.....k'],
  hdFeather: ['.....cc', '....ccc', '...ccc.', '..cwc..', '.ccc...', '.c.....', 'c......'],
  hdFist: ['.cccc..', 'cwcwcc.', 'cccccc.', 'cccccc.', '.ccccc.', '..ccc..', '..ccc..'],
  hdCloud: ['.......', '..ccc..', '.ccwcc.', 'ccccccc', 'ccccccc', '.......', '.c.c.c.'],
  hdQuestion: ['.ccccc.', 'cc...cc', '....cc.', '...cc..', '...c...', '.......', '...c...'],
  hdStorm: ['.ccccc.', 'ccccccc', '.ccccc.', '...y...', '..yy...', '...yy..', '...y...'],
  hdGoblet: ['ccccccc', 'cwwwwwc', '.cwwwc.', '..ccc..', '...c...', '...c...', '.ccccc.'],
  // Punchline
  bubble: ['.ccccc.', 'ccccccc', 'cc.c.cc', 'ccccccc', '.ccccc.', '.cc....', 'c......'],
  laugh: ['.ccccc.', 'c.....c', 'c.c.c.c', 'c.....c', 'cwwwwwc', 'c.www.c', '.ccccc.'],
  blank: ['.......', '.......', '.......', '.......', '.......', 'ccccccc', 'ccccccc'],
  flush: ['c.c.c.c', '.c.c.c.', 'ccccccc', 'c.....c', '.c...c.', '..c.c..', '...c...'],
  roulette: ['..ccc..', '.c.c.c.', 'c..c..c', 'ccccccc', 'c..c..c', '.c.c.c.', '..ccc..'],
  stop: ['..ccc..', '.ccccc.', 'ccccccc', 'cwwwwwc', 'ccccccc', '.ccccc.', '..ccc..'],
  uturn: ['.cccc..', 'c....c.', 'c.....c', 'c.....c', 'c...ccc', 'c....c.', 'c......'],
  light: ['c.....c', '.c...c.', '...c...', '..ccc..', '.ccccc.', '.ccccc.', '..ccc..'],
  grapple: ['...c...', '...c...', '...c...', 'c..c..c', 'cc.c.cc', '.ccccc.', '..ccc..'],
  chest: ['.ccccc.', 'ccccccc', 'kkkkkkk', 'cccyccc', 'ccckccc', 'ccccccc', 'kkkkkkk'],
  veil: ['ccccccccc', 'c.c.c.c.c', 'cc.c.c.cc', 'c.c.c.c.c', 'cc.c.c.cc', 'c.c.c.c.c', '.c.c.c.c.', '..c...c..'],
};
