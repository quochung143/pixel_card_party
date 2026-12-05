/**
 * PIXEL PARTY Socket.IO event protocol. See docs/PROTOCOL.md for prose docs.
 *
 * Every client->server request takes an acknowledgement callback that
 * receives either { ok: true, data } or { ok: false, error }.
 */
import type { ChatMessage, GameId, GameSnapshot, MatchResults, PublicUser, RoomPlayerView, RoomView, SettingValue } from './types';

export type AckResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: ErrorCode };
export type Ack<T> = (res: AckResult<T>) => void;

export type ErrorCode = 'UNAUTHORIZED' | 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID' | 'RATE_LIMITED' | 'STALE' | 'DUPLICATE' | 'FULL' | 'STATE';

export interface JoinedRoomPayload {
  room: RoomView;
  /** Secret seat token. Store it to reclaim the seat after a network drop. */
  seatToken: string;
  snapshot: GameSnapshot | null;
  chat: ChatMessage[];
  results: MatchResults | null;
}

export interface CreateRoomPayload {
  gameId: GameId;
  isPrivate: boolean;
  name?: string;
  maxPlayers?: number;
  settings?: Record<string, SettingValue>;
}

export interface GameActionPayload {
  /** Client-generated unique id; the server executes each id at most once. */
  actionId: string;
  /** The snapshot version the client acted on; stale actions are rejected. */
  version: number;
  action: unknown;
}

export interface ClientToServerEvents {
  'room:create': (p: CreateRoomPayload, ack: Ack<JoinedRoomPayload>) => void;
  'room:join': (p: { code: string }, ack: Ack<JoinedRoomPayload>) => void;
  'room:quick-play': (p: { gameId: GameId }, ack: Ack<JoinedRoomPayload>) => void;
  'room:leave': (p: Record<string, never>, ack: Ack<null>) => void;
  'room:ready': (p: { ready: boolean }, ack: Ack<null>) => void;
  'room:settings': (
    p: { settings?: Record<string, SettingValue>; isPrivate?: boolean; maxPlayers?: number; name?: string },
    ack: Ack<null>,
  ) => void;
  'room:kick': (p: { userId: string }, ack: Ack<null>) => void;
  'room:invite': (p: { userId: string }, ack: Ack<null>) => void;
  'room:list': (p: { gameId?: GameId }, ack: Ack<{ rooms: RoomView[] }>) => void;
  /** Host returns a FINISHED room to WAITING for a rematch. */
  'room:return': (p: Record<string, never>, ack: Ack<null>) => void;
  'game:start': (p: Record<string, never>, ack: Ack<null>) => void;
  'game:action': (p: GameActionPayload, ack: Ack<{ version: number }>) => void;
  'game:chat': (p: { text: string }, ack: Ack<null>) => void;
  'game:reconnect': (p: { code: string; seatToken: string }, ack: Ack<JoinedRoomPayload>) => void;
}

export interface ServerToClientEvents {
  'room:updated': (room: RoomView) => void;
  'room:player-joined': (p: { room: RoomView; player: RoomPlayerView }) => void;
  'room:player-left': (p: { room: RoomView; userId: string; kicked?: boolean }) => void;
  'room:kicked': (p: { code: string }) => void;
  'game:started': (snapshot: GameSnapshot) => void;
  'game:state-updated': (snapshot: GameSnapshot) => void;
  'game:turn-changed': (p: { activePlayerIds: string[]; deadline: number | null }) => void;
  'game:action-rejected': (p: { actionId: string; reason: string; code?: ErrorCode }) => void;
  'game:finished': (results: MatchResults) => void;
  'game:chat': (msg: ChatMessage) => void;
  'player:disconnected': (p: { userId: string; graceSeconds: number }) => void;
  'player:reconnected': (p: { userId: string }) => void;
  'invite:received': (p: { from: PublicUser; code: string; gameId: GameId }) => void;
  'presence:changed': (p: { userId: string; online: boolean }) => void;
}
