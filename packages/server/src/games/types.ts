import type { GameEventView, GameId, SettingValue } from '@pixel/shared';
import type { Rng } from './rng';

/** Actor id used for server-driven actions (dealing the next hand etc.). */
export const SYSTEM = '__system__';

export interface PlayerSeat {
  id: string;
  name: string;
}

export type Validation = { ok: true } | { ok: false; reason: string };

export interface ProcessResult<S> {
  state: S;
  /** public animation events */
  events: GameEventView[];
  /** human readable public log lines */
  log: string[];
}

export interface TimerSpec {
  delayMs: number;
  /** player id, or SYSTEM */
  actor: string;
  action: unknown;
  /**
   * Phase key for simultaneous phases: while consecutive timers share a key the room keeps the
   * original deadline instead of restarting the clock after every action.
   */
  key?: string;
}

export interface GameResultsRaw {
  placements: { playerId: string; place: number; score: number; detail: string }[];
  summary: string;
}

/**
 * Common interface every game rules engine implements.
 * Engines are pure, synchronous and know nothing about sockets or rooms.
 * The room passes a deep copy of the state into processAction/removePlayer,
 * so engines may mutate the state they receive.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the registry holds engines of different state/action types
export interface GameModule<S = any, A = any, Pub = unknown, Priv = unknown> {
  id: GameId;
  initialize(players: PlayerSeat[], settings: Record<string, SettingValue>, rng: Rng): S;
  /** structural check of untrusted client input; returns null when malformed */
  parseAction(raw: unknown): A | null;
  validateAction(state: S, playerId: string, action: A): Validation;
  processAction(state: S, playerId: string, action: A, rng: Rng): ProcessResult<S>;
  getPublicState(state: S): Pub;
  getPlayerPrivateState(state: S, playerId: string): Priv;
  /** players currently expected to act */
  getActivePlayers(state: S): string[];
  /** next automatic action (turn timeout or system step), if any */
  getTimer(state: S): TimerSpec | null;
  /** a player left / forfeited the running match */
  removePlayer(state: S, playerId: string, rng: Rng): ProcessResult<S>;
  checkGameOver(state: S): boolean;
  calculateResults(state: S): GameResultsRaw;
}

export function ok(): Validation {
  return { ok: true };
}
export function fail(reason: string): Validation {
  return { ok: false, reason };
}

/** helpers for parseAction */
export function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
export function isStr(v: unknown, max = 64): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= max;
}
export function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v);
}
export function isStrArray(v: unknown, maxLen: number): v is string[] {
  return Array.isArray(v) && v.length <= maxLen && v.every((x) => isStr(x));
}

export function nextIndex(i: number, n: number, dir = 1) {
  return (((i + dir) % n) + n) % n;
}
