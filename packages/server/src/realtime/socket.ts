import type { Server, Socket } from 'socket.io';
import { isGameId, type AckResult, type ClientToServerEvents, type PublicUser, type ServerToClientEvents } from '@pixel/shared';
import { toPublicUser, verifyToken } from '../auth';
import type { Store } from '../store/types';
import { logger } from '../logger';
import type { Presence } from './presence';
import { RATE_LIMITS, TokenBucket } from './rateLimit';
import { GameError, type RoomManager } from './rooms';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
type S = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, { user: PublicUser }>;

export function registerSocketHandlers(io: IO, deps: { store: Store; rooms: RoomManager; presence: Presence; jwtSecret: string }) {
  const { store, rooms, presence } = deps;

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      const payload = typeof token === 'string' ? verifyToken(token, deps.jwtSecret) : null;
      if (!payload) return next(new Error('UNAUTHORIZED'));
      const user = await store.findUserById(payload.sub);
      if (!user) return next(new Error('UNAUTHORIZED'));
      (socket as S).data.user = toPublicUser(user);
      next();
    } catch (e) {
      logger.error('socket auth failed', e);
      next(new Error('UNAUTHORIZED'));
    }
  });

  async function notifyFriends(userId: string, online: boolean) {
    const fs = await store.listFriendships(userId);
    for (const f of fs) {
      if (f.status !== 'ACCEPTED') continue;
      const other = f.fromId === userId ? f.toId : f.fromId;
      io.to(`user:${other}`).emit('presence:changed', { userId, online });
    }
  }

  io.on('connection', (raw) => {
    const socket = raw as S;
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    presence
      .connect(user.id)
      .then((first) => {
        if (first) return notifyFriends(user.id, true);
      })
      .catch((e) => logger.warn('presence connect failed', e));

    const buckets = new Map<string, TokenBucket>();
    const limited = (event: string) => {
      let b = buckets.get(event);
      if (!b) {
        const [cap, rate] = RATE_LIMITS[event] ?? RATE_LIMITS.default;
        b = new TokenBucket(cap, rate);
        buckets.set(event, b);
      }
      return !b.take();
    };

    /** wraps a handler with rate limiting, ack plumbing and error mapping */
    // payloads are untrusted: each handler validates the fields it reads (RoomManager / parseAction)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    function on<E extends keyof ClientToServerEvents>(event: E, handler: (payload: any) => unknown | Promise<unknown>) {
      socket.on(event, (async (payload: unknown, ack: unknown) => {
        const reply = (res: AckResult<unknown>) => {
          if (typeof ack === 'function') ack(res);
        };
        if (limited(event)) {
          if (event === 'game:action')
            socket.emit('game:action-rejected', {
              actionId: String((payload as { actionId?: string })?.actionId ?? ''),
              reason: 'Slow down!',
              code: 'RATE_LIMITED',
            });
          return reply({ ok: false, error: 'Too many requests, slow down', code: 'RATE_LIMITED' });
        }
        try {
          const data = await handler(payload ?? {});
          reply({ ok: true, data: data ?? null });
        } catch (e) {
          if (e instanceof GameError) {
            if (event === 'game:action') {
              socket.emit('game:action-rejected', {
                actionId: String((payload as { actionId?: string })?.actionId ?? ''),
                reason: e.message,
                code: e.code,
              });
            }
            reply({ ok: false, error: e.message, code: e.code });
          } else {
            logger.error(`handler ${event} failed`, e);
            reply({ ok: false, error: 'Server error' });
          }
        }
      }) as never);
    }

    on('room:create', (p) => {
      if (!isGameId(p?.gameId)) throw new GameError('INVALID', 'Unknown game');
      return rooms.create(user, p, socket.id);
    });
    on('room:join', (p) => rooms.join(user, p?.code, socket.id));
    on('room:quick-play', (p) => {
      if (!isGameId(p?.gameId)) throw new GameError('INVALID', 'Unknown game');
      return rooms.quickPlay(user, p.gameId, socket.id);
    });
    on('room:leave', () => rooms.leave(user.id, 'left'));
    on('room:ready', (p) => rooms.setReady(user.id, p?.ready === true));
    on('room:settings', (p) => rooms.updateSettings(user.id, p ?? {}));
    on('room:kick', (p) => rooms.kick(user.id, String(p?.userId)));
    on('room:list', (p) => ({ rooms: rooms.listPublic(isGameId(p?.gameId) ? p.gameId : undefined) }));
    on('room:return', () => rooms.returnToLobby(user.id));
    on('room:invite', async (p) => {
      const room = rooms.roomOfUser(user.id);
      if (!room) throw new GameError('NOT_FOUND', 'You are not in a room');
      const targetId = String(p?.userId ?? '');
      const f = await store.findFriendship(user.id, targetId);
      if (!f || f.status !== 'ACCEPTED') throw new GameError('FORBIDDEN', 'You can only invite friends');
      if (!(await presence.isOnline(targetId))) throw new GameError('STATE', 'That friend is offline');
      io.to(`user:${targetId}`).emit('invite:received', { from: user, code: room.code, gameId: room.gameId });
      return null;
    });
    on('game:start', () => rooms.start(user.id));
    on('game:action', (p) => ({ version: rooms.handleAction(user.id, p) }));
    on('game:chat', (p) => rooms.chat(user.id, p?.text));
    on('game:reconnect', (p) => rooms.reconnect(user, p?.code, p?.seatToken, socket.id));

    socket.on('disconnect', () => {
      rooms.socketDisconnected(user.id, socket.id);
      presence
        .disconnect(user.id)
        .then((gone) => {
          if (gone) return notifyFriends(user.id, false);
        })
        .catch((e) => logger.warn('presence disconnect failed', e));
    });
  });
}
