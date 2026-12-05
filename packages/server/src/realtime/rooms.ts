import { randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'socket.io';
import {
  GAME_CATALOG,
  sanitizeSettings,
  type ChatMessage,
  type ClientToServerEvents,
  type CreateRoomPayload,
  type ErrorCode,
  type GameActionPayload,
  type GameEventView,
  type GameId,
  type GameSnapshot,
  type JoinedRoomPayload,
  type LogEntry,
  type MatchResults,
  type PublicUser,
  type RoomStatus,
  type RoomView,
  type ServerToClientEvents,
  type SettingValue,
} from '@pixel/shared';
import { applyMatchResults, ACHIEVEMENTS } from '../achievements';
import { getGameModule } from '../games/registry';
import { cryptoRng, type Rng } from '../games/rng';
import { SYSTEM, type GameModule, type ProcessResult } from '../games/types';
import type { Store } from '../store/types';
import { logger } from '../logger';

export class GameError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

type IO = Server<ClientToServerEvents, ServerToClientEvents>;

interface Seat {
  user: PublicUser;
  ready: boolean;
  seat: number;
  seatToken: string;
  sockets: Set<string>;
  graceTimer: NodeJS.Timeout | null;
}

interface MatchRuntime {
  module: GameModule;
  state: unknown;
  version: number;
  log: LogEntry[];
  logSeq: number;
  startedAt: number;
  timer: NodeJS.Timeout | null;
  deadline: number | null;
  /** key of the scheduled timer (see TimerSpec.key) */
  timerKey: string | null;
  /** recently executed action ids per user (duplicate protection) */
  seen: Map<string, string[]>;
  participants: string[];
  names: Record<string, string>;
  lastEvents: GameEventView[];
  lastActive: string;
}

interface Room {
  dbId: string;
  code: string;
  gameId: GameId;
  name: string;
  isPrivate: boolean;
  hostId: string;
  status: RoomStatus;
  minPlayers: number;
  maxPlayers: number;
  settings: Record<string, SettingValue>;
  createdAt: number;
  players: Map<string, Seat>;
  chat: ChatMessage[];
  match: MatchRuntime | null;
  results: MatchResults | null;
  startTimer: NodeJS.Timeout | null;
}

/** Allowed lifecycle transitions. */
const TRANSITIONS: Record<RoomStatus, RoomStatus[]> = {
  WAITING: ['READY'],
  READY: ['WAITING', 'STARTING'],
  STARTING: ['PLAYING', 'WAITING'],
  PLAYING: ['FINISHED'],
  FINISHED: ['WAITING'],
};

export function canTransition(from: RoomStatus, to: RoomStatus) {
  return TRANSITIONS[from].includes(to);
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface RoomManagerOptions {
  io: IO;
  store: Store;
  rng?: Rng;
  graceSeconds: number;
  waitingGraceSeconds?: number;
  turnTimeScale?: number;
  startDelayMs?: number;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private userRoom = new Map<string, string>();
  private io: IO;
  private store: Store;
  private rng: Rng;

  constructor(private opts: RoomManagerOptions) {
    this.io = opts.io;
    this.store = opts.store;
    this.rng = opts.rng ?? cryptoRng;
  }

  // ---------------------------------------------------------------- queries

  roomOfUser(userId: string): Room | null {
    const code = this.userRoom.get(userId);
    return code ? (this.rooms.get(code) ?? null) : null;
  }

  getRoom(code: string) {
    return this.rooms.get(code.toUpperCase()) ?? null;
  }

  listPublic(gameId?: GameId): RoomView[] {
    return [...this.rooms.values()]
      .filter(
        (r) =>
          !r.isPrivate &&
          (r.status === 'WAITING' || r.status === 'READY') &&
          r.players.size < r.maxPlayers &&
          (!gameId || r.gameId === gameId),
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 50)
      .map((r) => this.view(r));
  }

  view(r: Room): RoomView {
    return {
      code: r.code,
      gameId: r.gameId,
      name: r.name,
      isPrivate: r.isPrivate,
      hostId: r.hostId,
      status: r.status,
      minPlayers: r.minPlayers,
      maxPlayers: r.maxPlayers,
      settings: r.settings,
      createdAt: r.createdAt,
      players: [...r.players.values()]
        .sort((a, b) => a.seat - b.seat)
        .map((s) => ({
          userId: s.user.id,
          username: s.user.username,
          displayName: s.user.displayName,
          avatar: s.user.avatar,
          ready: s.ready,
          isHost: s.user.id === r.hostId,
          connected: s.sockets.size > 0,
          seat: s.seat,
        })),
    };
  }

  // -------------------------------------------------------------- lifecycle

  private setStatus(r: Room, to: RoomStatus) {
    if (r.status === to) return;
    if (!canTransition(r.status, to)) throw new GameError('STATE', `Cannot go from ${r.status} to ${to}`);
    r.status = to;
    this.store.updateRoomRecord(r.dbId, { status: to }).catch((e) => logger.warn('room status persist failed', e));
  }

  private recomputeReady(r: Room) {
    if (r.status !== 'WAITING' && r.status !== 'READY') return;
    const allReady = r.players.size >= r.minPlayers && [...r.players.values()].every((s) => s.ready);
    this.setStatus(r, allReady ? 'READY' : 'WAITING');
  }

  private newCode(): string {
    for (;;) {
      const bytes = randomBytes(5);
      const code = [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
      if (!this.rooms.has(code)) return code;
    }
  }

  async create(user: PublicUser, p: CreateRoomPayload, socketId: string): Promise<JoinedRoomPayload> {
    const meta = GAME_CATALOG[p.gameId];
    if (!meta) throw new GameError('INVALID', 'Unknown game');
    this.leaveCurrent(user.id);
    const maxPlayers = Math.min(meta.maxPlayers, Math.max(meta.minPlayers, Math.round(p.maxPlayers ?? meta.maxPlayers)));
    const settings = sanitizeSettings(p.gameId, p.settings);
    const name = (typeof p.name === 'string' && p.name.trim().slice(0, 32)) || `${user.displayName}'s ${meta.name}`;
    const code = this.newCode();
    const dbId = await this.store.createRoomRecord({
      code,
      gameId: p.gameId,
      name,
      isPrivate: !!p.isPrivate,
      hostId: user.id,
      settings,
    });
    const room: Room = {
      dbId,
      code,
      gameId: p.gameId,
      name,
      isPrivate: !!p.isPrivate,
      hostId: user.id,
      status: 'WAITING',
      minPlayers: meta.minPlayers,
      maxPlayers,
      settings,
      createdAt: Date.now(),
      players: new Map(),
      chat: [],
      match: null,
      results: null,
      startTimer: null,
    };
    this.rooms.set(code, room);
    logger.info(`room ${code} created by ${user.username} (${p.gameId})`);
    return this.seatUser(room, user, socketId);
  }

  async join(user: PublicUser, rawCode: string, socketId: string): Promise<JoinedRoomPayload> {
    const code = String(rawCode ?? '')
      .trim()
      .toUpperCase();
    const room = this.rooms.get(code);
    if (!room) throw new GameError('NOT_FOUND', 'Room not found');
    const existing = room.players.get(user.id);
    if (existing) return this.attach(room, existing, socketId);
    if (room.status === 'PLAYING' || room.status === 'STARTING') throw new GameError('STATE', 'A match is already in progress');
    if (room.players.size >= room.maxPlayers) throw new GameError('FULL', 'Room is full');
    this.leaveCurrent(user.id);
    return this.seatUser(room, user, socketId);
  }

  async quickPlay(user: PublicUser, gameId: GameId, socketId: string): Promise<JoinedRoomPayload> {
    const candidates = this.listPublic(gameId).filter((r) => !r.players.some((p) => p.userId === user.id));
    candidates.sort((a, b) => b.players.length - a.players.length);
    if (candidates[0]) return this.join(user, candidates[0].code, socketId);
    return this.create(user, { gameId, isPrivate: false }, socketId);
  }

  private async seatUser(room: Room, user: PublicUser, socketId: string): Promise<JoinedRoomPayload> {
    const used = new Set([...room.players.values()].map((s) => s.seat));
    let seat = 0;
    while (used.has(seat)) seat++;
    const s: Seat = {
      user,
      ready: false,
      seat,
      seatToken: randomBytes(18).toString('base64url'),
      sockets: new Set(),
      graceTimer: null,
    };
    room.players.set(user.id, s);
    this.userRoom.set(user.id, room.code);
    this.store.addRoomPlayer(room.dbId, user.id, seat).catch((e) => logger.warn('seat persist failed', e));
    this.recomputeReady(room);
    const joined = this.attach(room, s, socketId);
    const view = this.view(room);
    this.io.to(`room:${room.code}`).emit('room:player-joined', {
      room: view,
      player: view.players.find((p) => p.userId === user.id)!,
    });
    this.systemChat(room, `${user.displayName} joined`);
    return joined;
  }

  /** binds a socket to a seat (first join, page reload or reconnect) */
  private attach(room: Room, s: Seat, socketId: string): JoinedRoomPayload {
    const wasOffline = s.sockets.size === 0;
    s.sockets.add(socketId);
    if (s.graceTimer) {
      clearTimeout(s.graceTimer);
      s.graceTimer = null;
    }
    this.io.in(socketId).socketsJoin(`room:${room.code}`);
    if (wasOffline && room.players.size > 0) {
      this.io.to(`room:${room.code}`).emit('player:reconnected', { userId: s.user.id });
      this.io.to(`room:${room.code}`).emit('room:updated', this.view(room));
    }
    return {
      room: this.view(room),
      seatToken: s.seatToken,
      snapshot: room.match && room.match.participants.includes(s.user.id) ? this.snapshot(room, s.user.id) : null,
      chat: room.chat.slice(-50),
      results: room.results,
    };
  }

  reconnect(user: PublicUser, rawCode: string, token: string, socketId: string): JoinedRoomPayload {
    const room = this.rooms.get(String(rawCode ?? '').toUpperCase());
    if (!room) throw new GameError('NOT_FOUND', 'Room no longer exists');
    const s = room.players.get(user.id);
    if (!s || typeof token !== 'string' || s.seatToken !== token) throw new GameError('FORBIDDEN', 'Your seat is no longer available');
    return this.attach(room, s, socketId);
  }

  socketDisconnected(userId: string, socketId: string) {
    const room = this.roomOfUser(userId);
    if (!room) return;
    const s = room.players.get(userId);
    if (!s || !s.sockets.delete(socketId) || s.sockets.size > 0) return;
    const playing = room.status === 'PLAYING' || room.status === 'STARTING';
    const grace = playing ? this.opts.graceSeconds : (this.opts.waitingGraceSeconds ?? Math.min(20, this.opts.graceSeconds));
    this.io.to(`room:${room.code}`).emit('player:disconnected', { userId, graceSeconds: grace });
    this.io.to(`room:${room.code}`).emit('room:updated', this.view(room));
    s.graceTimer = setTimeout(() => {
      s.graceTimer = null;
      if (s.sockets.size === 0 && room.players.get(userId) === s) {
        logger.info(`${s.user.username} did not reconnect to ${room.code}`);
        this.leave(userId, 'timeout');
      }
    }, grace * 1000);
  }

  private leaveCurrent(userId: string) {
    if (this.userRoom.has(userId)) this.leave(userId, 'left');
  }

  leave(userId: string, reason: 'left' | 'kicked' | 'timeout' = 'left') {
    const room = this.roomOfUser(userId);
    if (!room) throw new GameError('NOT_FOUND', 'You are not in a room');
    const s = room.players.get(userId)!;
    if (s.graceTimer) clearTimeout(s.graceTimer);
    room.players.delete(userId);
    this.userRoom.delete(userId);
    this.io.in(`user:${userId}`).socketsLeave(`room:${room.code}`);
    this.store.markRoomPlayerLeft(room.dbId, userId).catch(() => {});

    if (room.players.size === 0) {
      this.closeRoom(room);
      return;
    }
    if (room.hostId === userId) {
      const next = [...room.players.values()].sort((a, b) => a.seat - b.seat)[0];
      room.hostId = next.user.id;
      this.store.updateRoomRecord(room.dbId, { hostId: room.hostId }).catch(() => {});
    }
    if (room.status === 'STARTING' && room.players.size < room.minPlayers) {
      if (room.startTimer) clearTimeout(room.startTimer);
      room.startTimer = null;
      this.setStatus(room, 'WAITING');
    }
    if (room.status === 'PLAYING' && room.match?.participants.includes(userId)) {
      const m = room.match;
      this.applyResult(room, m.module.removePlayer(structuredClone(m.state), userId, this.rng));
    }
    this.recomputeReady(room);
    this.io.to(`room:${room.code}`).emit('room:player-left', { room: this.view(room), userId, kicked: reason === 'kicked' });
    const verb = reason === 'kicked' ? 'was removed' : reason === 'timeout' ? 'lost connection' : 'left';
    this.systemChat(room, `${s.user.displayName} ${verb}`);
  }

  private closeRoom(room: Room) {
    if (room.match?.timer) clearTimeout(room.match.timer);
    if (room.startTimer) clearTimeout(room.startTimer);
    for (const s of room.players.values()) if (s.graceTimer) clearTimeout(s.graceTimer);
    this.rooms.delete(room.code);
    this.store.updateRoomRecord(room.dbId, { status: 'CLOSED', closedAt: new Date() }).catch(() => {});
    logger.info(`room ${room.code} closed`);
  }

  private requireRoom(userId: string) {
    const room = this.roomOfUser(userId);
    if (!room) throw new GameError('NOT_FOUND', 'You are not in a room');
    return room;
  }

  private requireHost(userId: string) {
    const room = this.requireRoom(userId);
    if (room.hostId !== userId) throw new GameError('FORBIDDEN', 'Only the host can do that');
    return room;
  }

  setReady(userId: string, ready: boolean) {
    const room = this.requireRoom(userId);
    if (room.status !== 'WAITING' && room.status !== 'READY') throw new GameError('STATE', 'Cannot change ready now');
    room.players.get(userId)!.ready = !!ready;
    this.recomputeReady(room);
    this.broadcastRoom(room);
  }

  updateSettings(userId: string, p: { settings?: Record<string, SettingValue>; isPrivate?: boolean; maxPlayers?: number; name?: string }) {
    const room = this.requireHost(userId);
    if (room.status !== 'WAITING' && room.status !== 'READY') throw new GameError('STATE', 'Cannot change settings now');
    const meta = GAME_CATALOG[room.gameId];
    if (p.settings) room.settings = sanitizeSettings(room.gameId, p.settings, room.settings);
    if (typeof p.isPrivate === 'boolean') room.isPrivate = p.isPrivate;
    if (typeof p.name === 'string' && p.name.trim()) room.name = p.name.trim().slice(0, 32);
    if (typeof p.maxPlayers === 'number' && Number.isFinite(p.maxPlayers)) {
      room.maxPlayers = Math.min(meta.maxPlayers, Math.max(meta.minPlayers, room.players.size, Math.round(p.maxPlayers)));
    }
    for (const s of room.players.values()) s.ready = false;
    this.recomputeReady(room);
    this.store.updateRoomRecord(room.dbId, { settings: room.settings, isPrivate: room.isPrivate, name: room.name }).catch(() => {});
    this.broadcastRoom(room);
    this.systemChat(room, 'Room settings changed - everyone needs to ready up again');
  }

  kick(hostId: string, targetId: string) {
    const room = this.requireHost(hostId);
    if (targetId === hostId) throw new GameError('INVALID', 'You cannot kick yourself');
    if (!room.players.has(targetId)) throw new GameError('NOT_FOUND', 'Player not in room');
    if (room.status === 'PLAYING' || room.status === 'STARTING') throw new GameError('STATE', 'Cannot kick during a match');
    this.io.to(`user:${targetId}`).emit('room:kicked', { code: room.code });
    this.leave(targetId, 'kicked');
  }

  start(userId: string) {
    const room = this.requireHost(userId);
    if (room.players.size < room.minPlayers)
      throw new GameError('STATE', `Need at least ${room.minPlayers} player${room.minPlayers > 1 ? 's' : ''}`);
    if (room.status !== 'READY') throw new GameError('STATE', 'Everyone must be ready');
    this.setStatus(room, 'STARTING');
    this.broadcastRoom(room);
    room.startTimer = setTimeout(() => {
      room.startTimer = null;
      if (room.status !== 'STARTING' || !this.rooms.has(room.code)) return;
      try {
        this.beginMatch(room);
      } catch (e) {
        logger.error('failed to start match', e);
        this.setStatus(room, 'WAITING');
        for (const s of room.players.values()) s.ready = false;
        this.broadcastRoom(room);
      }
    }, this.opts.startDelayMs ?? 1500);
  }

  private beginMatch(room: Room) {
    const module = getGameModule(room.gameId);
    const seats = [...room.players.values()].sort((a, b) => a.seat - b.seat);
    const players = seats.map((s) => ({ id: s.user.id, name: s.user.displayName }));
    const state = module.initialize(players, room.settings, this.rng);
    room.results = null;
    room.match = {
      module,
      state,
      version: 1,
      log: [],
      logSeq: 0,
      startedAt: Date.now(),
      timer: null,
      deadline: null,
      timerKey: null,
      seen: new Map(),
      participants: players.map((p) => p.id),
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      lastEvents: [{ type: 'deal' }],
      lastActive: '',
    };
    this.pushLog(room.match, [`Match started with ${players.length} player${players.length > 1 ? 's' : ''}`]);
    this.setStatus(room, 'PLAYING');
    this.scheduleTimer(room);
    room.match.lastActive = module.getActivePlayers(state).join(',');
    this.broadcastRoom(room);
    for (const id of room.match.participants) {
      this.io.to(`user:${id}`).emit('game:started', this.snapshot(room, id));
    }
    logger.info(`match started in ${room.code}`);
  }

  returnToLobby(userId: string) {
    const room = this.requireHost(userId);
    if (room.status !== 'FINISHED') throw new GameError('STATE', 'The match is not finished');
    room.match = null;
    room.results = null;
    for (const s of room.players.values()) s.ready = false;
    this.setStatus(room, 'WAITING');
    this.broadcastRoom(room);
  }

  // ---------------------------------------------------------------- actions

  handleAction(userId: string, p: GameActionPayload): number {
    const room = this.requireRoom(userId);
    const m = room.match;
    if (!m || room.status !== 'PLAYING') throw new GameError('STATE', 'No match in progress');
    if (!m.participants.includes(userId)) throw new GameError('FORBIDDEN', 'You are not playing in this match');
    if (typeof p?.actionId !== 'string' || p.actionId.length < 4 || p.actionId.length > 64)
      throw new GameError('INVALID', 'Missing action id');
    const seen = m.seen.get(userId) ?? [];
    if (seen.includes(p.actionId)) throw new GameError('DUPLICATE', 'Action already processed');
    if (p.version !== m.version) throw new GameError('STALE', 'The game moved on - try again');
    const action = m.module.parseAction(p.action);
    if (!action) throw new GameError('INVALID', 'Malformed action');
    const v = m.module.validateAction(m.state, userId, action);
    if (!v.ok) throw new GameError('INVALID', v.reason);
    seen.push(p.actionId);
    if (seen.length > 200) seen.shift();
    m.seen.set(userId, seen);
    this.applyResult(room, m.module.processAction(structuredClone(m.state), userId, action, this.rng));
    return m.version;
  }

  private applyResult(room: Room, res: ProcessResult<unknown>) {
    const m = room.match!;
    m.state = res.state;
    m.version++;
    m.lastEvents = res.events;
    this.pushLog(m, res.log);
    if (m.module.checkGameOver(m.state)) {
      this.finish(room);
      return;
    }
    this.scheduleTimer(room);
    this.broadcastState(room);
  }

  private scheduleTimer(room: Room) {
    const m = room.match!;
    if (m.timer) clearTimeout(m.timer);
    m.timer = null;
    const prevDeadline = m.deadline;
    const prevKey = m.timerKey;
    m.deadline = null;
    m.timerKey = null;
    const spec = m.module.getTimer(m.state);
    if (!spec) return;
    // same phase (simultaneous actions): keep the clock running instead of restarting it
    const keep = !!spec.key && spec.key === prevKey && prevDeadline !== null;
    const delay = keep ? Math.max(50, prevDeadline - Date.now()) : Math.max(50, spec.delayMs * (this.opts.turnTimeScale ?? 1));
    const version = m.version;
    m.deadline = keep ? prevDeadline : Date.now() + delay;
    m.timerKey = spec.key ?? null;
    m.timer = setTimeout(() => {
      m.timer = null;
      if (room.match !== m || m.version !== version || room.status !== 'PLAYING') return;
      try {
        const v = m.module.validateAction(m.state, spec.actor, spec.action);
        if (!v.ok) {
          logger.warn(`timer action rejected in ${room.code}: ${v.reason}`);
          return;
        }
        this.applyResult(room, m.module.processAction(structuredClone(m.state), spec.actor, spec.action, this.rng));
      } catch (e) {
        logger.error('timer action failed', e);
      }
    }, delay);
  }

  private pushLog(m: MatchRuntime, lines: string[]) {
    for (const text of lines) m.log.push({ id: ++m.logSeq, text, at: Date.now() });
    if (m.log.length > 80) m.log.splice(0, m.log.length - 80);
  }

  snapshot(room: Room, userId: string): GameSnapshot {
    const m = room.match!;
    return {
      gameId: room.gameId,
      roomCode: room.code,
      version: m.version,
      public: m.module.getPublicState(m.state),
      private: m.module.getPlayerPrivateState(m.state, userId),
      activePlayerIds: m.module.getActivePlayers(m.state),
      deadline: m.deadline,
      serverTime: Date.now(),
      log: m.log.slice(-30),
      events: m.lastEvents,
    };
  }

  private broadcastState(room: Room) {
    const m = room.match!;
    for (const id of m.participants) {
      if (!room.players.has(id)) continue;
      this.io.to(`user:${id}`).emit('game:state-updated', this.snapshot(room, id));
    }
    const active = m.module.getActivePlayers(m.state).join(',');
    if (active !== m.lastActive) {
      m.lastActive = active;
      this.io.to(`room:${room.code}`).emit('game:turn-changed', { activePlayerIds: active ? active.split(',') : [], deadline: m.deadline });
    }
  }

  private finish(room: Room) {
    const m = room.match!;
    if (m.timer) clearTimeout(m.timer);
    m.timer = null;
    m.deadline = null;
    this.setStatus(room, 'FINISHED');
    const raw = m.module.calculateResults(m.state);
    const results: MatchResults = {
      matchId: randomUUID(),
      gameId: room.gameId,
      roomCode: room.code,
      placements: raw.placements.map((p) => ({
        userId: p.playerId,
        displayName: m.names[p.playerId] ?? '?',
        place: p.place,
        score: p.score,
        detail: p.detail,
      })),
      summary: raw.summary,
      startedAt: m.startedAt,
      endedAt: Date.now(),
    };
    room.results = results;
    this.broadcastState(room);
    this.broadcastRoom(room);
    this.io.to(`room:${room.code}`).emit('game:finished', results);
    logger.info(`match finished in ${room.code}: ${results.summary}`);
    void this.persistResults(room, results);
  }

  private async persistResults(room: Room, results: MatchResults) {
    try {
      await this.store.recordMatch({
        id: results.matchId,
        roomId: room.dbId,
        gameId: results.gameId,
        startedAt: new Date(results.startedAt),
        endedAt: new Date(results.endedAt),
        summary: results.summary,
        players: results.placements.map((p) => ({
          userId: p.userId,
          displayName: p.displayName,
          place: p.place,
          score: p.score,
          detail: p.detail,
        })),
      });
      const unlocked = await applyMatchResults(this.store, results, {
        expansions: Object.entries(room.settings).some(([k, v]) => k.startsWith('exp') && v === true),
      });
      for (const [uid, keys] of Object.entries(unlocked)) {
        const name = results.placements.find((p) => p.userId === uid)?.displayName;
        for (const key of keys) {
          const a = ACHIEVEMENTS.find((x) => x.key === key);
          if (a && this.rooms.get(room.code) === room) this.systemChat(room, `${name} unlocked "${a.name}"!`);
        }
      }
    } catch (e) {
      logger.error('failed to persist match results', e);
    }
  }

  // ------------------------------------------------------------------- misc

  chat(userId: string, text: string) {
    const room = this.requireRoom(userId);
    const clean = String(text ?? '')
      // eslint-disable-next-line no-control-regex -- strip control characters from chat
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 200);
    if (!clean) throw new GameError('INVALID', 'Empty message');
    const s = room.players.get(userId)!;
    const msg: ChatMessage = { id: randomUUID(), userId, displayName: s.user.displayName, text: clean, at: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > 100) room.chat.shift();
    this.io.to(`room:${room.code}`).emit('game:chat', msg);
  }

  private systemChat(room: Room, text: string) {
    const msg: ChatMessage = { id: randomUUID(), userId: SYSTEM, displayName: 'Party', text, at: Date.now(), system: true };
    room.chat.push(msg);
    if (room.chat.length > 100) room.chat.shift();
    this.io.to(`room:${room.code}`).emit('game:chat', msg);
  }

  private broadcastRoom(room: Room) {
    this.io.to(`room:${room.code}`).emit('room:updated', this.view(room));
  }

  shutdown() {
    for (const r of this.rooms.values()) {
      if (r.match?.timer) clearTimeout(r.match.timer);
      if (r.startTimer) clearTimeout(r.startTimer);
      for (const s of r.players.values()) if (s.graceTimer) clearTimeout(s.graceTimer);
    }
    this.rooms.clear();
    this.userRoom.clear();
  }
}
