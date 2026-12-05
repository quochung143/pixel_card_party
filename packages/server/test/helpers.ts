import { defaultSettings, type GameId } from '@pixel/shared';
import { seededRng, type Rng } from '../src/games/rng';
import { SYSTEM, type GameModule } from '../src/games/types';

export const P = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Player ${i + 1}` }));

/** validate + process on a clone, like the room does; throws on invalid actions */
export function act<S>(m: GameModule<S>, s: S, pid: string, action: unknown, rng: Rng = seededRng(1)) {
  const a = m.parseAction(action) ?? (action as never);
  const v = m.validateAction(s, pid, a);
  if (!v.ok) throw new Error(`invalid action ${JSON.stringify(action)} by ${pid}: ${v.reason}`);
  return m.processAction(structuredClone(s), pid, a, rng).state;
}

export function reason<S>(m: GameModule<S>, s: S, pid: string, action: unknown): string | null {
  const a = m.parseAction(action);
  if (!a) return 'malformed';
  const v = m.validateAction(s, pid, a);
  return v.ok ? null : v.reason;
}

/** fires the engine's pending timer action */
export function fireTimer<S>(m: GameModule<S>, s: S, rng: Rng = seededRng(2)) {
  const t = m.getTimer(s);
  if (!t) throw new Error('no timer');
  const v = m.validateAction(s, t.actor, t.action);
  if (!v.ok) throw new Error('timer action invalid: ' + v.reason);
  return m.processAction(structuredClone(s), t.actor, t.action, rng).state;
}

/**
 * Plays a full game with a random bot. `choose` returns a list of candidate
 * actions for the active player; the first valid one (after shuffling) is used.
 * Falls back to the timer action when no candidate is valid.
 */
export function simulate<S>(
  m: GameModule<S>,
  gameId: GameId,
  players: number,
  seed: number,
  choose: (s: S, pid: string, rng: Rng) => unknown[],
  invariant: (s: S) => void,
  settings: Record<string, unknown> = {},
  maxSteps = 5000,
) {
  const rng = seededRng(seed);
  let s = m.initialize(P(players), { ...defaultSettings(gameId), ...settings } as never, rng);
  invariant(s);
  let steps = 0;
  while (!m.checkGameOver(s)) {
    if (++steps > maxSteps) throw new Error(`game did not finish in ${maxSteps} steps`);
    const active = m.getActivePlayers(s);
    let done = false;
    if (active.length > 0) {
      const pid = active[rng.int(active.length)];
      const cands = choose(s, pid, rng);
      for (const c of cands) {
        const a = m.parseAction(c);
        if (a && m.validateAction(s, pid, a).ok) {
          s = m.processAction(structuredClone(s), pid, a, rng).state;
          done = true;
          break;
        }
      }
    }
    if (!done) {
      const t = m.getTimer(s);
      if (!t) throw new Error('stuck: no valid action and no timer');
      expectValid(m.validateAction(s, t.actor, t.action));
      s = m.processAction(structuredClone(s), t.actor, t.action, rng).state;
    }
    invariant(s);
  }
  return { state: s, steps, results: m.calculateResults(s) };
}

function expectValid(v: { ok: boolean; reason?: string }) {
  if (!v.ok) throw new Error('timer action invalid: ' + (v as { reason: string }).reason);
}

export { SYSTEM, seededRng };
