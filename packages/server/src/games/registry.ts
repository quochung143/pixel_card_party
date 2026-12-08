import type { GameId } from '@pixel/shared';
import type { GameModule } from './types';
import { colorClash } from './color-clash/engine';
import { fuseFrenzy } from './fuse-frenzy/engine';
import { maskAndBluff } from './mask-and-bluff/engine';
import { luckyDig } from './lucky-dig/engine';
import { nightThief } from './night-thief/engine';
import { punchline } from './punchline/engine';
import { hellsDrink } from './hells-drink/engine';

/**
 * Registry of all game modules. To add a new game: implement GameModule in
 * games/<id>/engine.ts, add its id + catalog entry in @pixel/shared and
 * register it here. The room/multiplayer layer needs no changes.
 */
const MODULES: Record<GameId, GameModule> = {
  'color-clash': colorClash,
  'fuse-frenzy': fuseFrenzy,
  'mask-and-bluff': maskAndBluff,
  'lucky-dig': luckyDig,
  'night-thief': nightThief,
  punchline,
  'hells-drink': hellsDrink,
};

export function getGameModule(id: GameId): GameModule {
  const m = MODULES[id];
  if (!m) throw new Error(`No module for game ${id}`);
  return m;
}
