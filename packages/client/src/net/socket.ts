import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import type { AckResult, ClientToServerEvents, ErrorCode, ServerToClientEvents } from '@pixel/shared';
import { useRoom } from '../store/room';
import { useUi, toast } from '../store/ui';
import { sfx } from '../audio';

export type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: Client | null = null;

export const useConnection = create<{ status: 'offline' | 'connecting' | 'online' | 'reconnecting' }>(() => ({
  status: 'offline',
}));

export class SocketError extends Error {
  constructor(
    message: string,
    public code?: ErrorCode,
  ) {
    super(message);
  }
}

export function connectSocket(token: string) {
  disconnectSocket();
  useConnection.setState({ status: 'connecting' });
  const s: Client = io({
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
  });
  socket = s;

  s.on('connect', () => {
    useConnection.setState({ status: 'online' });
    void useRoom.getState().onConnected();
  });
  s.on('disconnect', (reason) => {
    if (socket !== s) return;
    useConnection.setState({ status: reason === 'io client disconnect' ? 'offline' : 'reconnecting' });
  });
  s.on('connect_error', (err) => {
    if (err.message === 'UNAUTHORIZED') {
      toast('Your session expired - please log in again', 'error');
      void import('../store/auth').then(({ useAuth }) => useAuth.getState().logout());
    } else useConnection.setState({ status: 'reconnecting' });
  });

  const room = () => useRoom.getState();
  s.on('room:updated', (r) => room().onRoomUpdated(r));
  s.on('room:player-joined', ({ room: r }) => {
    room().onRoomUpdated(r);
    sfx('join');
  });
  s.on('room:player-left', ({ room: r }) => room().onRoomUpdated(r));
  s.on('room:kicked', () => room().onKicked());
  s.on('game:started', (snap) => room().onSnapshot(snap, true));
  s.on('game:state-updated', (snap) => room().onSnapshot(snap, false));
  s.on('game:turn-changed', () => {});
  s.on('game:action-rejected', ({ reason, code }) => {
    if (code !== 'STALE') {
      toast(reason, 'error');
      sfx('error');
    }
  });
  s.on('game:finished', (results) => room().onFinished(results));
  s.on('game:chat', (msg) => room().onChat(msg));
  s.on('player:disconnected', ({ userId }) => room().onPresence(userId, false));
  s.on('player:reconnected', ({ userId }) => room().onPresence(userId, true));
  s.on('invite:received', (inv) => {
    useUi.getState().addInvite(inv);
    sfx('join');
  });
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  useConnection.setState({ status: 'offline' });
}

export function getSocket(): Client | null {
  return socket;
}

/** emits an event and resolves with the ack payload, rejecting with SocketError */
export function request<T>(event: keyof ClientToServerEvents, payload: unknown, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const s = socket;
    if (!s || !s.connected) return reject(new SocketError('Not connected to the server'));
    const timer = setTimeout(() => reject(new SocketError('The server did not respond')), timeoutMs);
    (s.emit as (e: string, p: unknown, cb: (r: AckResult<T>) => void) => void)(event, payload, (res) => {
      clearTimeout(timer);
      if (res.ok) resolve(res.data);
      else reject(new SocketError(res.error, res.code));
    });
  });
}
