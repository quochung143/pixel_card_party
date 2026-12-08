import type { GameId, MatchResults } from '@pixel/shared';
import { GAME_IDS } from '@pixel/shared';
import type { Store } from './store/types';

export interface AchievementDef {
  key: string;
  name: string;
  description: string;
  /** cosmetic unlocked together with the achievement */
  reward?: { kind: 'avatar' | 'cardBack'; itemId: string };
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: 'first-match', name: 'Pull Up a Chair', description: 'Finish your first match.' },
  {
    key: 'first-win',
    name: 'Beginner’s Luck',
    description: 'Win any match.',
    reward: { kind: 'cardBack', itemId: 'stars' },
  },
  {
    key: 'win-color-clash',
    name: 'Color Theory',
    description: 'Win a game of Color Clash.',
    reward: { kind: 'avatar', itemId: 'robot' },
  },
  {
    key: 'win-fuse-frenzy',
    name: 'Still Standing',
    description: 'Win a game of Fuse Frenzy.',
    reward: { kind: 'cardBack', itemId: 'flame' },
  },
  {
    key: 'win-mask-and-bluff',
    name: 'Poker Face',
    description: 'Win a game of Mask & Bluff.',
    reward: { kind: 'avatar', itemId: 'owl' },
  },
  {
    key: 'win-lucky-dig',
    name: 'Struck Gold',
    description: 'Win a game of Lucky Dig.',
    reward: { kind: 'cardBack', itemId: 'gems' },
  },
  {
    key: 'win-night-thief',
    name: 'Case Closed',
    description: 'Win a game of Night Thief.',
    reward: { kind: 'cardBack', itemId: 'moon' },
  },
  {
    key: 'win-punchline',
    name: 'Crowd Favorite',
    description: 'Win a game of Punchline.',
  },
  {
    key: 'win-hells-drink',
    name: 'Iron Stomach',
    description: "Win a game of Hell's Drink.",
  },
  {
    key: 'collector',
    name: 'Party Animal',
    description: 'Play all seven games.',
    reward: { kind: 'cardBack', itemId: 'leaf' },
  },
  {
    key: 'expansion',
    name: 'New Cards in Town',
    description: 'Finish a match with an expansion pack switched on.',
    reward: { kind: 'avatar', itemId: 'knight' },
  },
  { key: 'regular', name: 'Regular', description: 'Finish 10 matches.', reward: { kind: 'avatar', itemId: 'mushroom' } },
  { key: 'veteran', name: 'Veteran', description: 'Finish 25 matches.', reward: { kind: 'avatar', itemId: 'ghost' } },
];

/** Cosmetics everyone owns from the start. */
export const STARTER_COSMETICS = [
  { kind: 'avatar', itemId: 'cat' },
  { kind: 'avatar', itemId: 'frog' },
  { kind: 'avatar', itemId: 'slime' },
  { kind: 'cardBack', itemId: 'classic' },
  { kind: 'cardBack', itemId: 'checker' },
] as const;

export async function ownsCosmetic(store: Store, userId: string, kind: string, itemId: string) {
  if (STARTER_COSMETICS.some((c) => c.kind === kind && c.itemId === itemId)) return true;
  const list = await store.listCosmetics(userId);
  return list.some((c) => c.kind === kind && c.itemId === itemId);
}

async function unlock(store: Store, userId: string, key: string, out: string[]) {
  const def = ACHIEVEMENTS.find((a) => a.key === key);
  if (!def) return;
  if (await store.unlockAchievement(userId, key)) {
    out.push(key);
    if (def.reward) await store.unlockCosmetic(userId, def.reward.kind, def.reward.itemId);
  }
}

/** Persists stats for a finished match and unlocks achievements. Returns newly unlocked keys per user. */
export async function applyMatchResults(
  store: Store,
  results: MatchResults,
  opts: { expansions?: boolean } = {},
): Promise<Record<string, string[]>> {
  const unlocked: Record<string, string[]> = {};
  for (const p of results.placements) {
    const won = p.place === 1;
    await store.bumpStats(p.userId, results.gameId, won, p.score);
    const out: string[] = [];
    await unlock(store, p.userId, 'first-match', out);
    if (won) {
      await unlock(store, p.userId, 'first-win', out);
      await unlock(store, p.userId, `win-${results.gameId}`, out);
    }
    const stats = await store.getStats(p.userId);
    const played = new Set<GameId>(stats.filter((s) => s.played > 0).map((s) => s.gameId));
    if (GAME_IDS.every((g) => played.has(g))) await unlock(store, p.userId, 'collector', out);
    if (opts.expansions) await unlock(store, p.userId, 'expansion', out);
    const total = stats.reduce((n, s) => n + s.played, 0);
    if (total >= 10) await unlock(store, p.userId, 'regular', out);
    if (total >= 25) await unlock(store, p.userId, 'veteran', out);
    unlocked[p.userId] = out;
  }
  return unlocked;
}
