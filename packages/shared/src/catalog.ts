import { PL_CATEGORIES } from './games/punchline';
import type { GameId, SettingValue } from './types';

export interface SettingDef {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'select';
  default: SettingValue;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  help?: string;
}

export interface GameMeta {
  id: GameId;
  name: string;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  /** Approximate match length in minutes */
  minutes: string;
  accent: string;
  rules: { title: string; body: string }[];
  tutorial?: { title: string; body: string }[];
  settings: SettingDef[];
}

export const GAME_CATALOG: Record<GameId, GameMeta> = {
  'color-clash': {
    id: 'color-clash',
    name: 'Color Clash',
    tagline: 'Match colors, dump your hand, shout "Last Card!"',
    description:
      'A fast card-shedding game. Match the top card by color or symbol, bend the turn order with action cards and be the first to empty your hand.',
    minPlayers: 2,
    maxPlayers: 6,
    minutes: '5-15',
    accent: '#e8a87c',
    rules: [
      {
        title: 'Deck',
        body: '108 cards in four colors (Ember, Moss, Tide, Sun): one 0 and two each of 1-9, plus two Skip, two Reverse and two +2 per color, four Prism (wild) and four Prism +4.',
      },
      {
        title: 'Your turn',
        body: 'Play one card that matches the top card by color, number or symbol, or any Prism card. If you cannot (or do not want to) play, draw one card. If the drawn card is playable you may play it, otherwise your turn passes.',
      },
      {
        title: 'Action cards',
        body: 'Skip: next player loses their turn. Reverse: turn order flips (with 2 players it acts as Skip). +2: next player draws two and loses their turn. Prism: choose the next color. Prism +4: choose the color; next player draws four and loses their turn.',
      },
      {
        title: 'Last Card!',
        body: 'When you go down to one card you must call "Last Card!" (tick the box when playing your second-to-last card, or press the button right after). Any other player can Catch you before you call it: you draw two penalty cards.',
      },
      {
        title: 'Winning',
        body: 'The first player to empty their hand wins. Everyone else is ranked by the number of cards left in hand. If the draw pile runs out, the discard pile (minus the top card) is reshuffled.',
      },
      {
        title: 'Expansions',
        body: 'The host can switch on expansion packs in the table rules. Storm Pack adds Echo (take another turn) and Burst (everyone else draws 1). Swap Party adds Prism Swap (swap hands with a player) and Prism Spin (every hand moves to the next player). After a hand swap, anyone left with one card is safe from Catch. Chaos Pack adds Flush (also throw away every other card of its color from your hand), Prism +2 (the next player draws 2 and is skipped) and Prism Roulette (the next player draws until they get the chosen color, at most 10, and is skipped).',
      },
    ],
    tutorial: [
      {
        title: 'Match it',
        body: 'The big card in the middle is the top card. Click a glowing card in your hand that shares its color or symbol.',
      },
      { title: 'Stuck?', body: 'Press DRAW to take one card. If it fits you can play it right away.' },
      { title: 'Prism cards', body: 'Prism cards fit on anything. After playing one, pick the color the next player must follow.' },
      { title: 'One left!', body: 'Tick "Last Card!" when playing down to one card - or get caught and draw two.' },
    ],
    settings: [
      { key: 'handSize', label: 'Starting hand', type: 'number', default: 7, min: 5, max: 10, step: 1 },
      { key: 'turnSeconds', label: 'Turn timer (s)', type: 'number', default: 30, min: 10, max: 120, step: 5 },
      { key: 'expStorm', label: 'Expansion: Storm Pack', type: 'boolean', default: false },
      { key: 'expSwap', label: 'Expansion: Swap Party', type: 'boolean', default: false },
      { key: 'expChaos', label: 'Expansion: Chaos Pack', type: 'boolean', default: false },
    ],
  },
  'fuse-frenzy': {
    id: 'fuse-frenzy',
    name: 'Fuse Frenzy',
    tagline: 'Draw carefully. The fuse is burning.',
    description:
      'A survival card game. Bombs hide in the draw pile and the Fuse Meter keeps heating up. Dodge, peek, shuffle and pass the danger along - the last player standing wins.',
    minPlayers: 2,
    maxPlayers: 5,
    minutes: '8-15',
    accent: '#e07b5f',
    rules: [
      {
        title: 'Setup',
        body: 'Everyone starts with one Extinguisher and 7 random cards. The deck holds (players - 1) Pixel Bombs, spare Extinguishers and action cards.',
      },
      {
        title: 'Your turn',
        body: 'Play as many cards as you like, then end your turn by drawing the top card. Draw a Pixel Bomb without an Extinguisher and you are out. With one, you use it and secretly put the bomb back anywhere in the deck.',
      },
      {
        title: 'Action cards',
        body: 'Dodge: end your turn without drawing. Hot Potato: end your turn without drawing; the next player must take 2 turns (stacks). Shuffle: shuffle the deck. Peek: secretly see the top 3 cards. Bottom Draw: end your turn by drawing from the bottom. Coolant: lower the Fuse Meter by 3.',
      },
      {
        title: 'Scrap combos',
        body: 'Scrap cards (Gear, Spring, Wire, Bolt, Battery) do nothing alone. Play a matching pair to steal a random card from a player. Play three of a kind to name a card - if the target has one, they must hand it over.',
      },
      {
        title: 'The Fuse Meter',
        body: 'The meter (0-10) rises by 1 every time a card is drawn and by 2 for every Hot Potato. At HOT (7+), defused bombs must be hidden in the top half of the deck. At 10 the fuse FLARES: every bomb in the deck jumps into the top half, then the meter drops to 4. Use Coolant to control it.',
      },
      { title: 'Winning', body: 'The last player not blown up wins. Eliminated players are ranked by elimination order.' },
      {
        title: 'Expansions',
        body: "The host can switch on expansion packs in the table rules. Powder Keg adds Aimed Potato (pick who takes 2 turns) and Swap Ends (swap the top and bottom cards of the deck). Toolbox adds Pickpocket (steal a random card from a player) and Scanner (secretly count the bombs in the top 5 cards). Short Circuit adds Full Stop (end your turn and every extra turn you owe), Turnaround (reverse the turn order and end your turn) and Floodlight (show everyone the top 3 cards). Sabotage adds Blackout (a player cannot play cards on their next turn), Scatter (a player discards 2 random cards), Spotlight (show everyone a random card from a player's hand) and Roundup (every bomb goes on top of the deck, then end your turn). Salvage Yard adds Rewire (reorder the top 3 cards), Salvage (take a card from the top 5), Recycle (everyone shuffles a random card back into the deck), Junk (wild Scrap) and the Unstable Core (put it back face up when drawn face down; drawn face up it knocks you out). Countdown adds the Time Bomb (it ticks in front of you and goes off after your next 3 draws unless you hold a Wire Cutter), the Wire Cutter (disarms a Time Bomb or saves you from a Pixel Bomb), Mimic (copy the last action card played) and Jam (a random card of a player cannot be played or used to defuse until the end of their next turn). Daredevil adds the Blast Vest (keep a drawn bomb in front of you; lose the vest and it goes off), Blindfold (a player cannot see their hand until they draw a safe card and can only play random cards), Pile-Up (the next player takes your remaining turns + 3) and Overtime (take 2 more turns, the fuse cools by 2).",
      },
    ],
    settings: [
      { key: 'turnSeconds', label: 'Turn timer (s)', type: 'number', default: 40, min: 15, max: 120, step: 5 },
      { key: 'handSize', label: 'Starting cards', type: 'number', default: 7, min: 4, max: 8, step: 1 },
      { key: 'expKeg', label: 'Expansion: Powder Keg', type: 'boolean', default: false },
      { key: 'expToolbox', label: 'Expansion: Toolbox', type: 'boolean', default: false },
      { key: 'expCircuit', label: 'Expansion: Short Circuit', type: 'boolean', default: false },
      { key: 'expSabotage', label: 'Expansion: Sabotage', type: 'boolean', default: false },
      { key: 'expYard', label: 'Expansion: Salvage Yard', type: 'boolean', default: false },
      { key: 'expTimer', label: 'Expansion: Countdown', type: 'boolean', default: false },
      { key: 'expDaredevil', label: 'Expansion: Daredevil', type: 'boolean', default: false },
    ],
  },
  'mask-and-bluff': {
    id: 'mask-and-bluff',
    name: 'Mask & Bluff',
    tagline: 'Every mask hides a lie. Or does it?',
    description:
      'An original bluffing game. Play masks face down and claim they match the stage theme. The next player can believe you - or call your bluff. Wrong challenges crack your own mask.',
    minPlayers: 3,
    maxPlayers: 6,
    minutes: '10-20',
    accent: '#c9a2d6',
    rules: [
      {
        title: 'Cards',
        body: '40 cards: 9 each of Fox, Owl, Bear and Frog masks, plus 4 Jesters that count as any mask. All cards are dealt out; leftover cards are set aside unseen.',
      },
      {
        title: 'The stage',
        body: 'The lead player picks a theme (Fox, Owl, Bear or Frog) and plays 1-3 cards face down, claiming they all match the theme. Then play goes around the table.',
      },
      {
        title: 'Responding',
        body: 'Only the next player may respond to a claim: CHALLENGE it, or accept it by playing 1-3 cards of their own (same theme) or PASSING.',
      },
      {
        title: 'Challenges',
        body: 'The challenged cards are revealed. Caught bluffing: the bluffer takes the whole stage pile into their hand. Honest claim: the challenger takes the stage pile AND gains a Crack. Whoever won the challenge leads the next stage.',
      },
      {
        title: 'Cracks',
        body: 'A player with 3 Cracks is eliminated - their hand is set aside. Bluff boldly, but challenge wisely.',
      },
      {
        title: 'Clearing the stage',
        body: 'If everyone else passes after a play, the stage pile is set aside face down and the last player to play leads a new stage.',
      },
      {
        title: 'Winning',
        body: 'Empty your hand and have your final claim accepted (or proven honest) to win. If only one player remains un-eliminated, they win. Others are ranked by fewest cards, then fewest Cracks.',
      },
      {
        title: 'Expansions',
        body: 'The host can switch on expansion packs in the table rules. Masquerade adds Cat as a fifth theme plus the Mime, a wild mask that heals its owner one Crack when revealed. Mask Shop adds the Crown, a wild mask that makes a failed challenge cost 2 Cracks, and the Veil, which never matches but cracks whoever exposes it.',
      },
    ],
    settings: [
      { key: 'maxCracks', label: 'Cracks to be eliminated', type: 'number', default: 3, min: 1, max: 5, step: 1 },
      { key: 'turnSeconds', label: 'Turn timer (s)', type: 'number', default: 40, min: 15, max: 120, step: 5 },
      { key: 'expMasquerade', label: 'Expansion: Masquerade', type: 'boolean', default: false },
      { key: 'expShop', label: 'Expansion: Mask Shop', type: 'boolean', default: false },
    ],
  },
  'lucky-dig': {
    id: 'lucky-dig',
    name: 'Lucky Dig',
    tagline: 'One more card... what could go wrong?',
    description:
      'An original push-your-luck game. Dig treasures into your mine cart one card at a time and bank them whenever you like. Dig a kind you already have in the cart and the tunnel caves in: the whole cart is lost.',
    minPlayers: 2,
    maxPlayers: 5,
    minutes: '10-20',
    accent: '#e6c86e',
    rules: [
      {
        title: 'Cards',
        body: '42 cards in 7 kinds, 6 of each: Gold (worth 3-8), and Lantern, Rope, Bat, Pickaxe, Magnet and Crystal (worth 1-6). Most kinds have an effect that triggers when you dig them.',
      },
      {
        title: 'Your turn',
        body: 'DIG: turn over the top card of the deck into your cart and apply its effect. Then dig again or BANK: move every card in your cart into your vault, where it is safe.',
      },
      {
        title: 'Cave-in!',
        body: 'If you dig a card of a kind that is already in your cart, the tunnel caves in: every card in your cart goes to the discard pile and your turn ends. A Rope in your cart stops one cave-in.',
      },
      {
        title: 'Effects',
        body: 'Lantern: secretly see the next card. Rope: stops one cave-in this turn. Bat: you must dig again right away. Pickaxe: the top card of the deck is discarded. Magnet: pull a random card from the discard pile into your cart (no effect, but it can cave you in). Gold and Crystal have no effect.',
      },
      {
        title: 'Scoring and end',
        body: 'Your score is the total value of your vault; Crystals count double. When the deck runs out, the game ends: the turn in progress is banked and the highest score wins.',
      },
      {
        title: 'Odds',
        body: 'Every card outside the deck is face up, so the table always shows how many cards of each kind are still in the deck and your chance of a cave-in.',
      },
      {
        title: 'Expansions',
        body: "The host can switch on expansion packs in the table rules. Deep Vein adds Quake (every other player loses their most valuable vault card) and Mirror (copies the effect of the card before it). Lucky Charms adds Clover (bonus points when you bank) and Totem (goes straight to your vault, safe). Rival Claims adds Grapple (pull the best card from the leading rival's vault into your cart) and Chest and Key (bank both in one cart to also take 1 random discarded card per card in the cart).",
      },
    ],
    tutorial: [
      { title: 'Dig', body: 'Press DIG (or click the deck) to turn over a card into your cart.' },
      {
        title: 'Watch the cart',
        body: 'Each kind may appear only once in your cart. A second one caves the tunnel in and you lose the cart.',
      },
      { title: 'Bank it', body: 'Press BANK to keep everything in your cart. The table shows your chance of a cave-in on the next dig.' },
    ],
    settings: [
      { key: 'turnSeconds', label: 'Turn timer (s)', type: 'number', default: 30, min: 10, max: 120, step: 5 },
      { key: 'expDeep', label: 'Expansion: Deep Vein', type: 'boolean', default: false },
      { key: 'expCharms', label: 'Expansion: Lucky Charms', type: 'boolean', default: false },
      { key: 'expRivals', label: 'Expansion: Rival Claims', type: 'boolean', default: false },
    ],
  },
  'night-thief': {
    id: 'night-thief',
    name: 'Night Thief',
    tagline: 'Someone at this table is lying. Find them before dawn.',
    description:
      'An original social deduction game. A thief hides among the villagers and used one of their own items for the crime. Follow the clues, investigate each other, argue in the chat and vote to arrest the culprit before the third night ends.',
    minPlayers: 4,
    maxPlayers: 8,
    minutes: '10-20',
    accent: '#7fb2d9',
    rules: [
      {
        title: 'Roles and items',
        body: 'Everyone gets a secret role: one Thief (plus an Accomplice with 7-8 players; the two know each other), everyone else is a Villager. Every player also shows three items. Each item has a color (red, blue, green, yellow), a material (metal, cloth, wood) and a size (small, big).',
      },
      {
        title: 'The crime',
        body: 'Before the first night the Thief secretly picks one of their own three items: the stolen item. The village wins by arresting every thief; the thieves win if they are still free after three nights, or once they are as many as the villagers left.',
      },
      {
        title: 'Clues',
        body: 'On nights 1 and 2 the Thief is offered two kinds of clue (color, material or size) and must reveal one of them, truthfully, about the stolen item. The third night has no clue.',
      },
      {
        title: 'Investigate',
        body: 'Every night each player secretly investigates another player and learns one of their items that is NOT the stolen one. Only you see the result: share it in the chat, or keep it quiet. The thieves investigate too, and can lie about what they found.',
      },
      {
        title: 'Vote',
        body: 'Then everyone votes to arrest a player, or votes for nobody. A player with more than half of the votes is arrested and their role is revealed; arrested players are out. Talk it over in the chat before the vote timer runs out.',
      },
      {
        title: 'Expansions',
        body: "Night Watch adds the Watchman, a villager who can once per game learn whether a player is a thief. Dirty Tricks gives the Thief a Smoke Bomb (cancel one night's clue) and a Disguise (once, switch the stolen item to another of their items that still matches every clue: earlier findings may become wrong).",
      },
    ],
    tutorial: [
      { title: 'Your role', body: 'Your role card sits next to your items at the bottom. Keep it secret!' },
      { title: 'Clues', body: 'Clues about the stolen item appear in the middle of the table. Find the items that match them.' },
      { title: 'Investigate and vote', body: 'Click a player to investigate them, then talk in the chat and vote to arrest the thief.' },
    ],
    settings: [
      { key: 'nightSeconds', label: 'Investigation timer (s)', type: 'number', default: 45, min: 20, max: 120, step: 5 },
      { key: 'voteSeconds', label: 'Discussion and vote timer (s)', type: 'number', default: 90, min: 30, max: 300, step: 10 },
      { key: 'expWatch', label: 'Expansion: Night Watch', type: 'boolean', default: false },
      { key: 'expTricks', label: 'Expansion: Dirty Tricks', type: 'boolean', default: false },
    ],
  },
  punchline: {
    id: 'punchline',
    name: 'Punchline',
    tagline: 'Fill in the blank. Make the table laugh.',
    description:
      'An original fill-in-the-blank party game. Everyone answers the same prompt card with an answer card from their hand, the answers are shown anonymously, and the table votes for the funniest one. Every vote is a point for its author. Cards are in Vietnamese.',
    minPlayers: 3,
    maxPlayers: 10,
    minutes: '15-30',
    accent: '#e8a87c',
    rules: [
      {
        title: 'Answer the prompt',
        body: 'Everyone holds 7 answer cards. Each round reveals a prompt card with a blank (____). Pick the answer card that fills it best and submit it face down. A prompt with two blanks takes two answer cards, in order. You draw back up to 7 after each round.',
      },
      {
        title: 'Vote',
        body: 'When everyone has answered (or the timer runs out) the answers are shuffled and shown without names. Everyone votes for the one they like best. You cannot vote for your own answer, and you vote only once per round.',
      },
      {
        title: 'Points',
        body: 'Every vote is 1 point for the author of that answer. When the vote closes the authors, votes and scores are revealed. Answers that tie keep the votes they got: no bonus. A round with fewer than two answers is cancelled and scores nothing.',
      },
      {
        title: 'Winning',
        body: 'After the last round the player with the most points wins. Players with the same score share the place.',
      },
    ],
    tutorial: [
      { title: 'Your hand', body: 'Your answer cards are at the bottom. Click one (or two, for a double prompt), then press Submit.' },
      { title: 'Vote', body: 'Click the funniest answer in the middle. Your own answer is marked and cannot be picked.' },
    ],
    settings: [
      { key: 'rounds', label: 'Rounds', type: 'number', default: 8, min: 3, max: 15, step: 1 },
      { key: 'submitSeconds', label: 'Answer timer (s)', type: 'number', default: 60, min: 20, max: 180, step: 5 },
      { key: 'voteSeconds', label: 'Vote timer (s)', type: 'number', default: 40, min: 15, max: 120, step: 5 },
      {
        key: 'topic',
        label: 'Prompt topic',
        type: 'select',
        default: 'all',
        options: [{ value: 'all', label: 'All topics' }, ...PL_CATEGORIES.map((c) => ({ value: c.id, label: c.name }))],
      },
    ],
  },
  'hells-drink': {
    id: 'hells-drink',
    name: "Hell's Drink",
    tagline: 'Pick a glass. Pray it is a 1.',
    description:
      'An original party survival game in an underground tavern. Every turn you are poured 3-6 glasses with hidden intensities and must drink one: its intensity is your damage. Pick a role, inspect, swap, fake and poison the glasses with action cards, survive the round events, and be the last one (or team) standing. All drinks are fictional game stats.',
    minPlayers: 2,
    maxPlayers: 5,
    minutes: '15-30',
    accent: '#d2463c',
    rules: [
      {
        title: 'Roles',
        body: 'Everyone starts with 30 HP and secretly picks one of 10 roles (duplicates allowed). Every role has a passive and one or two active abilities with cooldowns counted in your own turns. Roles are revealed when the match starts.',
      },
      {
        title: 'Glasses',
        body: 'On your turn 3-6 glasses are poured for you. Each has a hidden intensity: 1 (40%), 5 (30%), 9 (20%) or 10 (10%). Drinking a glass deals damage equal to its intensity. At 0 HP you are knocked out.',
      },
      {
        title: 'Brewing',
        body: "While your glasses brew, every other player gets one move: an action card, a role ability, or pass. Changes they make leave a visible mark on the glass, unless they are secret (Toxic Formula, the Illusionist's first change each round).",
      },
      {
        title: 'Your turn',
        body: 'When the brewing is over you can play any number of cards and abilities, then drink one glass. Its damage is applied, then every glass of the pour is revealed. A turn timer drinks a random glass for you.',
      },
      {
        title: 'Action cards',
        body: 'Everyone starts with 1 card, draws 1 at the start of each round, and has a 50% chance to draw 1 at the start of their turn. You hold at most 4 (Card Shark: 5); the Oracle never gets cards. 24 cards in four rarities: information, glass changes, player control and defense.',
      },
      {
        title: 'Ban, traps and duels',
        body: 'When a hostile card is aimed at you or your glasses and you hold a Ban, you get a few seconds to cancel it (a Ban cannot be Banned). Reflection, Counter Attack and Last Breath are secret traps. A Solo Challenge makes two players drink one of 3 secret glasses each; whoever takes more damage loses 3 more HP.',
      },
      {
        title: 'Rounds and events',
        body: "A round ends when every living player has had a turn. If events are on, each round starts with one of 12 events: Hell's Fog, Double Hell, Blessed Table, Card Shortage, Chaos Round, Cursed Table, Mercy, Silent Round, Card Festival, Mystery Glass, Glass Storm or Unstable Mixture.",
      },
      {
        title: 'Winning',
        body: 'Solo Survival: the last player standing wins. Team Battle: teams of 1v1, 1v2, 2v2 or 2v3; the smaller team gets a bonus (5 HP or a Shield card). Teammates can shield, heal and give cards to each other. The last team with a player standing wins.',
      },
    ],
    tutorial: [
      { title: 'Pick a role', body: 'Choose one of the 10 roles at the start. Hover a role to read its passive and abilities.' },
      {
        title: 'Brewing',
        body: "On another player's turn you get one move while their glasses brew: play a card, use your ability on their glasses, or pass.",
      },
      {
        title: 'Drink',
        body: 'On your turn, click a card or ability, pick its targets on the table, then click DRINK on a glass. Numbers you have seen are shown on the glasses.',
      },
    ],
    settings: [
      {
        key: 'mode',
        label: 'Game mode',
        type: 'select',
        default: 'solo',
        options: [
          { value: 'solo', label: 'Solo Survival' },
          { value: 'team', label: 'Team Battle' },
        ],
      },
      { key: 'startHp', label: 'Starting HP', type: 'number', default: 30, min: 15, max: 60, step: 5 },
      {
        key: 'timeLimits',
        label: 'Time limits',
        type: 'boolean',
        default: true,
        help: 'Off: nobody is rushed, the game waits for every move.',
      },
      { key: 'turnSeconds', label: 'Turn timer (s)', type: 'number', default: 45, min: 15, max: 120, step: 5 },
      { key: 'brewSeconds', label: 'Brewing timer (s)', type: 'number', default: 15, min: 5, max: 60, step: 5 },
      { key: 'drawChance', label: 'Turn card draw chance (%)', type: 'number', default: 50, min: 0, max: 100, step: 10 },
      { key: 'events', label: 'Random round events', type: 'boolean', default: true },
      {
        key: 'teamBonus',
        label: 'Smaller team bonus',
        type: 'select',
        default: 'hp',
        options: [
          { value: 'hp', label: '+5 HP' },
          { value: 'card', label: 'A Shield card' },
          { value: 'none', label: 'No bonus' },
        ],
      },
    ],
  },
};

export function defaultSettings(gameId: GameId): Record<string, SettingValue> {
  const out: Record<string, SettingValue> = {};
  for (const s of GAME_CATALOG[gameId].settings) out[s.key] = s.default;
  return out;
}

/** Validates and clamps user-provided settings against the catalog definitions. */
export function sanitizeSettings(
  gameId: GameId,
  input: Record<string, unknown> | undefined,
  base: Record<string, SettingValue> = defaultSettings(gameId),
): Record<string, SettingValue> {
  const out = { ...base };
  if (!input || typeof input !== 'object') return out;
  for (const def of GAME_CATALOG[gameId].settings) {
    const v = input[def.key];
    if (v === undefined) continue;
    if (def.type === 'number' && typeof v === 'number' && Number.isFinite(v)) {
      let n = Math.round(v);
      if (def.min !== undefined) n = Math.max(def.min, n);
      if (def.max !== undefined) n = Math.min(def.max, n);
      out[def.key] = n;
    } else if (def.type === 'boolean' && typeof v === 'boolean') {
      out[def.key] = v;
    } else if (def.type === 'select' && typeof v === 'string' && def.options?.some((o) => o.value === v)) {
      out[def.key] = v;
    }
  }
  return out;
}
