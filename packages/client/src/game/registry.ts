import type { GameId } from '@pixel/shared';
import type { ClientGame } from './types';
import { colorClashClient } from './controls/colorClash';
import { fuseFrenzyClient } from './controls/fuseFrenzy';
import { maskAndBluffClient } from './controls/maskAndBluff';
import { luckyDigClient } from './controls/luckyDig';
import { nightThiefClient } from './controls/nightThief';
import { punchlineClient } from './controls/punchline';
import { hellsDrinkClient } from './controls/hellsDrink';

/** Client-side view modules, one per game. Adding a game = add a scene + controls and register here. */
export const CLIENT_GAMES: Record<GameId, ClientGame> = {
  'color-clash': colorClashClient,
  'fuse-frenzy': fuseFrenzyClient,
  'mask-and-bluff': maskAndBluffClient,
  'lucky-dig': luckyDigClient,
  'night-thief': nightThiefClient,
  punchline: punchlineClient,
  'hells-drink': hellsDrinkClient,
};
