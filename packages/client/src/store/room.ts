import { create } from 'zustand';
import type {
  ChatMessage,
  CreateRoomPayload,
  GameId,
  GameSnapshot,
  JoinedRoomPayload,
  MatchResults,
  RoomView,
  SettingValue,
} from '@pixel/shared';
import { request, SocketError } from '../net/socket';
import { toast } from './ui';
import { sfx } from '../audio';

const SEAT_KEY = 'pp.seat';

interface RoomState {
  room: RoomView | null;
  seatToken: string | null;
  snapshot: GameSnapshot | null;
  /** serverTime - Date.now() at receipt */
  clockOffset: number;
  chat: ChatMessage[];
  results: MatchResults | null;
  acting: boolean;
  restoring: boolean;
  kicked: boolean;

  create(p: CreateRoomPayload): Promise<string>;
  join(code: string): Promise<string>;
  quickPlay(gameId: GameId): Promise<string>;
  leave(): Promise<void>;
  setReady(ready: boolean): Promise<void>;
  start(): Promise<void>;
  updateSettings(p: { settings?: Record<string, SettingValue>; isPrivate?: boolean; maxPlayers?: number }): Promise<void>;
  kick(userId: string): Promise<void>;
  invite(userId: string): Promise<void>;
  returnToLobby(): Promise<void>;
  sendChat(text: string): Promise<void>;
  sendAction(action: unknown): Promise<boolean>;

  onConnected(): Promise<void>;
  onRoomUpdated(r: RoomView): void;
  onSnapshot(s: GameSnapshot, started: boolean): void;
  onChat(m: ChatMessage): void;
  onFinished(r: MatchResults): void;
  onPresence(userId: string, online: boolean): void;
  onKicked(): void;
  clear(): void;
}

function uid() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function saveSeat(code: string, token: string) {
  sessionStorage.setItem(SEAT_KEY, JSON.stringify({ code, seatToken: token }));
}

export const useRoom = create<RoomState>((set, get) => {
  const applyJoined = (p: JoinedRoomPayload) => {
    saveSeat(p.room.code, p.seatToken);
    set({
      room: p.room,
      seatToken: p.seatToken,
      snapshot: p.snapshot,
      clockOffset: p.snapshot ? p.snapshot.serverTime - Date.now() : get().clockOffset,
      chat: p.chat,
      results: p.results,
      kicked: false,
    });
    return p.room.code;
  };

  const wrap = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong';
      toast(msg, 'error');
      sfx('error');
      throw e;
    }
  };

  return {
    room: null,
    seatToken: null,
    snapshot: null,
    clockOffset: 0,
    chat: [],
    results: null,
    acting: false,
    restoring: false,
    kicked: false,

    create: (p) => wrap(async () => applyJoined(await request<JoinedRoomPayload>('room:create', p))),
    join: (code) => wrap(async () => applyJoined(await request<JoinedRoomPayload>('room:join', { code }))),
    quickPlay: (gameId) => wrap(async () => applyJoined(await request<JoinedRoomPayload>('room:quick-play', { gameId }))),
    async leave() {
      try {
        await request('room:leave', {});
      } catch {
        /* already gone */
      }
      get().clear();
    },
    setReady: (ready) => wrap(() => request('room:ready', { ready })),
    start: () => wrap(() => request('game:start', {})),
    updateSettings: (p) => wrap(() => request('room:settings', p)),
    kick: (userId) => wrap(() => request('room:kick', { userId })),
    invite: (userId) =>
      wrap(async () => {
        await request('room:invite', { userId });
        toast('Invite sent!', 'success');
      }),
    returnToLobby: () => wrap(() => request('room:return', {})),
    sendChat: (text) => wrap(() => request('game:chat', { text })),

    async sendAction(action) {
      const snap = get().snapshot;
      if (!snap || get().acting) return false;
      set({ acting: true });
      try {
        await request('game:action', { actionId: uid(), version: snap.version, action });
        return true;
      } catch (e) {
        // rejection reasons are also pushed via game:action-rejected; only report transport errors here
        if (e instanceof SocketError && !e.code) toast(e.message, 'error');
        return false;
      } finally {
        set({ acting: false });
      }
    },

    async onConnected() {
      const raw = sessionStorage.getItem(SEAT_KEY);
      if (!raw) return;
      const { code, seatToken } = JSON.parse(raw) as { code: string; seatToken: string };
      set({ restoring: true });
      try {
        const p = await request<JoinedRoomPayload>('game:reconnect', { code, seatToken });
        applyJoined(p);
        if (p.snapshot) toast('Reconnected to your match', 'success');
      } catch {
        sessionStorage.removeItem(SEAT_KEY);
        if (get().room) toast('Your previous room is no longer available', 'info');
        set({ room: null, snapshot: null, results: null, seatToken: null });
      } finally {
        set({ restoring: false });
      }
    },

    onRoomUpdated(r) {
      const prev = get().room;
      if (prev && prev.code !== r.code) return;
      if (r.status === 'WAITING' && prev?.status === 'FINISHED') set({ snapshot: null, results: null });
      set({ room: r });
    },

    onSnapshot(s, started) {
      if (get().room && s.roomCode !== get().room!.code) return;
      const cur = get().snapshot;
      if (!started && cur && s.version < cur.version) return; // out-of-order
      if (started) {
        set({ results: null });
        sfx('shuffle');
      }
      const wasMyTurn = cur?.activePlayerIds;
      set({ snapshot: s, clockOffset: s.serverTime - Date.now() });
      void wasMyTurn;
    },

    onChat(m) {
      set((st) => ({ chat: [...st.chat.slice(-99), m] }));
    },

    onFinished(r) {
      set({ results: r });
    },

    onPresence(userId, online) {
      const room = get().room;
      if (!room) return;
      set({ room: { ...room, players: room.players.map((p) => (p.userId === userId ? { ...p, connected: online } : p)) } });
    },

    onKicked() {
      toast('You were removed from the room', 'error');
      get().clear();
      set({ kicked: true });
    },

    clear() {
      sessionStorage.removeItem(SEAT_KEY);
      set({ room: null, seatToken: null, snapshot: null, chat: [], results: null });
    },
  };
});
