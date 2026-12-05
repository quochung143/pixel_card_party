import type { FC } from 'react';
import type { GameSnapshot, RoomView } from '@pixel/shared';
import type { TableScene } from './TableScene';

export interface GameUiState {
  selected: string[];
  /** game specific pending interaction (e.g. a prism card waiting for a color) */
  pending: Record<string, unknown> | null;
  target: string | null;
  flags: Record<string, boolean>;
}

export interface ControlsCtx<Pub = unknown, Priv = unknown> {
  snap: GameSnapshot<Pub, Priv>;
  pub: Pub;
  priv: Priv;
  room: RoomView;
  meId: string;
  acting: boolean;
  ui: GameUiState;
  setUi(patch: Partial<GameUiState>): void;
  send(action: unknown): Promise<boolean>;
  name(id: string): string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the registry holds modules of different state types
export interface ClientGame<Pub = any, Priv = any> {
  Scene: new () => TableScene;
  Controls: FC<{ ctx: ControlsCtx<Pub, Priv> }>;
  onCardClick(id: string, ctx: ControlsCtx<Pub, Priv>): void;
  onSeatClick?(playerId: string, ctx: ControlsCtx<Pub, Priv>): void;
  targetable?(ctx: ControlsCtx<Pub, Priv>): string[];
  /** one-line status for the HUD */
  status(ctx: ControlsCtx<Pub, Priv>): string;
}

export const emptyUi = (): GameUiState => ({ selected: [], pending: null, target: null, flags: {} });
