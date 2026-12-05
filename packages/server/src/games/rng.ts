import { randomInt } from 'node:crypto';

export interface Rng {
  /** uniform integer in [0, maxExclusive) */
  int(maxExclusive: number): number;
}

/** Cryptographically secure server RNG used for real matches. */
export const cryptoRng: Rng = {
  int(max) {
    if (max <= 1) return 0;
    return randomInt(max);
  },
};

/** Deterministic RNG (mulberry32) for tests and replays. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return {
    int(max) {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      return Math.floor(r * Math.max(1, max));
    },
  };
}

/** Fisher-Yates shuffle (in place). */
export function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
