import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GAME_CATALOG } from '@pixel/shared';
import { io as connect, type Socket } from 'socket.io-client';
import type {
  AckResult,
  CCPrivateState,
  CCPublicState,
  ClientToServerEvents,
  GameSnapshot,
  JoinedRoomPayload,
  MatchResults,
  ServerToClientEvents,
} from '@pixel/shared';
import { createApp, type App } from '../src/app';
import { loadConfig } from '../src/config';
import { MemoryStore } from '../src/store/memory';
import { seededRng } from '../src/games/rng';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let app: App;
let base: string;
const sockets: Client[] = [];

beforeAll(async () => {
  app = await createApp({
    config: loadConfig({
      STORE: 'memory',
      JWT_SECRET: 'test-secret',
      RECONNECT_GRACE_SECONDS: '1',
      DISABLE_HTTP_RATE_LIMIT: '1',
      CLIENT_ORIGIN: 'http://localhost',
    } as NodeJS.ProcessEnv),
    store: new MemoryStore(),
    rng: seededRng(77),
    startDelayMs: 0,
  });
  const port = await app.listen(0);
  base = `http://localhost:${port}`;
});

afterAll(async () => {
  for (const s of sockets) s.disconnect();
  await app.close();
});

/** response bodies are asserted structurally, so they are deliberately loosely typed */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

let userN = 0;
async function register(name = `user${++userN}`) {
  const res = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: name, password: 'secret123' }),
  });
  const body: Json = await res.json();
  if (res.status !== 201) throw new Error(JSON.stringify(body));
  return { token: body.token as string, id: body.me.user.id as string, name };
}

function client(token: string): Promise<Client> {
  return new Promise((resolve, reject) => {
    const s: Client = connect(base, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(s);
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

function emit<T>(s: Client, event: keyof ClientToServerEvents, payload: unknown): Promise<AckResult<T>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw emits, including malformed payloads
  return new Promise((resolve) => (s.emit as any)(event, payload, resolve));
}

async function emitOk<T>(s: Client, event: keyof ClientToServerEvents, payload: unknown): Promise<T> {
  const r = await emit<T>(s, event, payload);
  if (!r.ok) throw new Error(`${event} failed: ${r.error}`);
  return r.data;
}

function waitFor<T>(s: Client, event: keyof ServerToClientEvents, pred: (x: T) => boolean = () => true, ms = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      s.off(event, h as never);
      reject(new Error(`timeout waiting for ${event}`));
    }, ms);
    const h = (x: T) => {
      if (pred(x)) {
        clearTimeout(t);
        s.off(event, h as never);
        resolve(x);
      }
    };
    s.on(event, h as never);
  });
}

async function api(path: string, token: string, init: RequestInit = {}) {
  const res = await fetch(`${base}/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  return { status: res.status, body: (await res.json()) as Json };
}

/** two players in a started Color Clash room */
async function startedColorClash() {
  const a = await register();
  const b = await register();
  const sa = await client(a.token);
  const sb = await client(b.token);
  const created = await emitOk<JoinedRoomPayload>(sa, 'room:create', { gameId: 'color-clash', isPrivate: true });
  const joined = await emitOk<JoinedRoomPayload>(sb, 'room:join', { code: created.room.code });
  await emitOk(sa, 'room:ready', { ready: true });
  await emitOk(sb, 'room:ready', { ready: true });
  const startedA = waitFor<GameSnapshot>(sa, 'game:started');
  const startedB = waitFor<GameSnapshot>(sb, 'game:started');
  await emitOk(sa, 'game:start', {});
  return { a, b, sa, sb, code: created.room.code, tokenB: joined.seatToken, snapA: await startedA, snapB: await startedB };
}

describe('auth & REST', () => {
  it('registers, logs in and rejects bad credentials', async () => {
    const u = await register('alice_test');
    const dup = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'ALICE_test', password: 'secret123' }),
    });
    expect(dup.status).toBe(409);
    const bad = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'alice_test', password: 'wrong' }),
    });
    expect(bad.status).toBe(401);
    const me = await api('/me', u.token);
    expect(me.body.user.username).toBe('alice_test');
    expect((await api('/me', 'garbage')).status).toBe(401);
  });

  it('validates usernames and passwords', async () => {
    const res = await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'x', password: '1' }),
    });
    expect(res.status).toBe(400);
  });

  it('friend requests can be sent and accepted', async () => {
    const a = await register();
    const b = await register();
    expect((await api('/friends/request', a.token, { method: 'POST', body: JSON.stringify({ username: b.name }) })).status).toBe(201);
    const inc = await api('/friends', b.token);
    expect(inc.body[0]).toMatchObject({ status: 'incoming' });
    await api(`/friends/${a.id}/accept`, b.token, { method: 'POST' });
    const list = await api('/friends', a.token);
    expect(list.body[0]).toMatchObject({ status: 'accepted', user: { id: b.id } });
  });

  it('refuses locked cosmetics', async () => {
    const a = await register();
    const r = await api('/me', a.token, { method: 'PATCH', body: JSON.stringify({ avatarSprite: 'knight' }) });
    expect(r.status).toBe(403);
    const ok = await api('/me', a.token, { method: 'PATCH', body: JSON.stringify({ avatarSprite: 'frog', displayName: 'Froggy' }) });
    expect(ok.body.user).toMatchObject({ displayName: 'Froggy', avatar: { sprite: 'frog' } });
  });
});

describe('rooms', () => {
  it('rejects unauthenticated sockets', async () => {
    await expect(client('bad-token')).rejects.toThrow(/UNAUTHORIZED/);
  });

  it('creates, lists, joins and enforces the lifecycle', async () => {
    const a = await register();
    const b = await register();
    const sa = await client(a.token);
    const sb = await client(b.token);
    const created = await emitOk<JoinedRoomPayload>(sa, 'room:create', { gameId: 'mask-and-bluff', isPrivate: false, maxPlayers: 3 });
    expect(created.room.status).toBe('WAITING');
    expect(created.room.code).toMatch(/^[A-Z0-9]{5}$/);
    const list = await emitOk<{ rooms: { code: string }[] }>(sb, 'room:list', { gameId: 'mask-and-bluff' });
    expect(list.rooms.some((r) => r.code === created.room.code)).toBe(true);

    const joinedEvt = waitFor(sa, 'room:player-joined');
    await emitOk(sb, 'room:join', { code: created.room.code.toLowerCase() });
    await joinedEvt;

    // not enough players (min 3) even when all ready
    await emitOk(sa, 'room:ready', { ready: true });
    await emitOk(sb, 'room:ready', { ready: true });
    const start = await emit(sa, 'game:start', {});
    expect(start).toMatchObject({ ok: false });
    // only host can start or change settings
    expect(await emit(sb, 'game:start', {})).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(await emit(sb, 'room:settings', { settings: { maxCracks: 1 } })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    const c = await register();
    const sc = await client(c.token);
    await emitOk(sc, 'room:join', { code: created.room.code });
    const d = await register();
    const sd = await client(d.token);
    expect(await emit(sd, 'room:join', { code: created.room.code })).toMatchObject({ ok: false, code: 'FULL' });
    expect(await emit(sd, 'room:join', { code: 'ZZZZZ' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });

    // settings change resets ready
    await emitOk(sa, 'room:settings', { settings: { maxCracks: 2 } });
    const room = await emitOk<JoinedRoomPayload>(sa, 'room:join', { code: created.room.code });
    expect(room.room.settings.maxCracks).toBe(2);
    expect(room.room.players.every((p) => !p.ready)).toBe(true);

    // host leaves -> host migrates
    const left = waitFor<{ room: { hostId: string } }>(sb, 'room:player-left');
    await emitOk(sa, 'room:leave', {});
    expect((await left).room.hostId).toBe(b.id);
  });

  it('host can kick players in the waiting room', async () => {
    const a = await register();
    const b = await register();
    const sa = await client(a.token);
    const sb = await client(b.token);
    const { room } = await emitOk<JoinedRoomPayload>(sa, 'room:create', { gameId: 'mask-and-bluff', isPrivate: true });
    await emitOk(sb, 'room:join', { code: room.code });
    const kicked = waitFor(sb, 'room:kicked');
    await emitOk(sa, 'room:kick', { userId: b.id });
    await kicked;
    expect(await emit(sb, 'room:ready', { ready: true })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('quick play joins an open public room', async () => {
    const a = await register();
    const b = await register();
    const sa = await client(a.token);
    const sb = await client(b.token);
    const r1 = await emitOk<JoinedRoomPayload>(sa, 'room:quick-play', { gameId: 'fuse-frenzy' });
    const r2 = await emitOk<JoinedRoomPayload>(sb, 'room:quick-play', { gameId: 'fuse-frenzy' });
    expect(r2.room.code).toBe(r1.room.code);
    expect(r2.room.players).toHaveLength(2);
  });
});

describe('online match', () => {
  it('starts a match and sends each player only their own hand', async () => {
    const { snapA, snapB } = await startedColorClash();
    const pa = snapA.private as CCPrivateState;
    const pb = snapB.private as CCPrivateState;
    expect(pa.hand).toHaveLength(7);
    expect(pb.hand).toHaveLength(7);
    const aJson = JSON.stringify(snapA);
    for (const c of pb.hand) expect(aJson).not.toContain(`"${c.id}"`);
    expect((snapA.public as CCPublicState).players.map((p) => p.handCount)).toEqual([7, 7]);
  });

  it('rejects out-of-turn, malformed, stale and duplicate actions', async () => {
    const { a, b, sa, sb, snapA } = await startedColorClash();
    const pub = snapA.public as CCPublicState;
    const [turn, other] = pub.currentPlayerId === a.id ? [sa, sb] : [sb, sa];
    void b;
    const v = snapA.version;

    expect(await emit(other, 'game:action', { actionId: 'act-1', version: v, action: { type: 'draw' } })).toMatchObject({
      ok: false,
      error: 'Not your turn',
    });
    expect(await emit(turn, 'game:action', { actionId: 'act-2', version: v, action: { type: 'hack' } })).toMatchObject({
      ok: false,
      code: 'INVALID',
    });
    expect(await emit(turn, 'game:action', { actionId: 'act-3', version: v - 1, action: { type: 'draw' } })).toMatchObject({
      ok: false,
      code: 'STALE',
    });
    expect(await emit(turn, 'game:action', { actionId: 'act-4', version: v, action: { type: 'timeout', playerId: a.id } })).toMatchObject({
      ok: false,
    });

    const updated = waitFor<GameSnapshot>(other, 'game:state-updated');
    const r = await emit<{ version: number }>(turn, 'game:action', { actionId: 'act-5', version: v, action: { type: 'draw' } });
    expect(r).toMatchObject({ ok: true });
    const snap = await updated;
    expect(snap.version).toBe(v + 1);
    expect(await emit(turn, 'game:action', { actionId: 'act-5', version: snap.version, action: { type: 'draw' } })).toMatchObject({
      ok: false,
      code: 'DUPLICATE',
    });
  });

  it('plays a full Color Clash game online to a result', async () => {
    const { a, b, sa, sb, snapA, snapB } = await startedColorClash();
    const snaps: Record<string, GameSnapshot> = { [a.id]: snapA, [b.id]: snapB };
    const socks: Record<string, Client> = { [a.id]: sa, [b.id]: sb };
    sa.on('game:state-updated', (s) => (snaps[a.id] = s));
    sb.on('game:state-updated', (s) => (snaps[b.id] = s));
    const finished = waitFor<MatchResults>(sa, 'game:finished', () => true, 30000);
    let done = false;
    finished.then(() => (done = true));
    let n = 0;
    while (!done && n < 800) {
      n++;
      const pub = snaps[a.id].public as CCPublicState;
      if (pub.phase !== 'playing') break;
      const pid = pub.currentPlayerId;
      const snap = snaps[pid];
      const priv = snap.private as CCPrivateState;
      const action = priv.playableIds.length
        ? { type: 'play', cardId: priv.playableIds[0], color: 'tide', callLast: priv.hand.length === 2 }
        : pub.hasDrawn
          ? { type: 'pass' }
          : { type: 'draw' };
      const r = await emit(socks[pid], 'game:action', { actionId: `x${n}-${pid}`, version: snap.version, action });
      if (!r.ok) await new Promise((res) => setTimeout(res, 20));
      else await new Promise((res) => setTimeout(res, 5));
    }
    const results = await finished;
    expect(results.placements).toHaveLength(2);
    expect(results.placements[0].place).toBe(1);
    // results are persisted to match history
    await new Promise((r) => setTimeout(r, 100));
    const hist = await api('/matches', a.token);
    expect(hist.body[0]).toMatchObject({ gameId: 'color-clash', playerCount: 2 });
    const prof = await api(`/users/${a.id}/profile`, a.token);
    expect(prof.body.totals.played).toBe(1);
    expect(prof.body.achievements.find((x: { key: string }) => x.key === 'first-match').unlockedAt).not.toBeNull();
    // host returns the room to the lobby for a rematch
    await emitOk(sa, 'room:return', {});
  }, 60000);

  it('players can reconnect with their seat token and get their private state back', async () => {
    const { b, sa, code, tokenB, snapB } = await startedColorClash();
    const sb2Promise = client(b.token);
    const old = sockets.find((s) => s.connected && (s.auth as { token: string }).token === b.token && s !== sa);
    const disc = waitFor<{ userId: string }>(sa, 'player:disconnected');
    old!.disconnect();
    expect((await disc).userId).toBe(b.id);
    const sb2 = await sb2Promise;
    // wrong token is refused
    expect(await emit(sb2, 'game:reconnect', { code, seatToken: 'nope' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    const back = waitFor<{ userId: string }>(sa, 'player:reconnected');
    const rejoin = await emitOk<JoinedRoomPayload>(sb2, 'game:reconnect', { code, seatToken: tokenB });
    await back;
    expect(rejoin.snapshot).not.toBeNull();
    expect((rejoin.snapshot!.private as CCPrivateState).hand.map((c) => c.id)).toEqual(
      (snapB.private as CCPrivateState).hand.map((c) => c.id),
    );
  });

  it('a player who does not come back within the grace period forfeits', async () => {
    const { a, b, sa, sb } = await startedColorClash();
    void b;
    const fin = waitFor<MatchResults>(sa, 'game:finished', () => true, 5000);
    sb.disconnect();
    const results = await fin;
    expect(results.placements[0].userId).toBe(a.id);
    expect(results.placements[1].detail).toMatch(/Left/);
  });

  it('strangers cannot act in a room they are not in', async () => {
    await startedColorClash();
    const x = await register();
    const sx = await client(x.token);
    expect(await emit(sx, 'game:action', { actionId: 'zzzz', version: 1, action: { type: 'draw' } })).toMatchObject({
      ok: false,
      code: 'NOT_FOUND',
    });
  });

  it('cannot join a match in progress', async () => {
    const { code } = await startedColorClash();
    const x = await register();
    const sx = await client(x.token);
    expect(await emit(sx, 'room:join', { code })).toMatchObject({ ok: false, code: 'STATE' });
  });

  it('rate-limits action spam', async () => {
    const { sa } = await startedColorClash();
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => emit(sa, 'game:action', { actionId: `spam-${i}`, version: 0, action: { type: 'draw' } })),
    );
    expect(results.some((r) => !r.ok && r.code === 'RATE_LIMITED')).toBe(true);
  });

  it('broadcasts chat to the room and sanitizes it', async () => {
    const { sa, sb } = await startedColorClash();
    const got = waitFor<{ text: string; system?: boolean }>(sb, 'game:chat', (m) => !m.system);
    await emitOk(sa, 'game:chat', { text: '  hello\u0007 there  ' });
    expect((await got).text).toBe('hello there');
    expect(await emit(sa, 'game:chat', { text: '   ' })).toMatchObject({ ok: false });
  });

  it('every game module can start a match online', async () => {
    for (const gameId of ['fuse-frenzy', 'mask-and-bluff', 'lucky-dig', 'night-thief', 'punchline', 'hells-drink'] as const) {
      const n = Math.max(3, GAME_CATALOG[gameId].minPlayers);
      const users = await Promise.all(Array.from({ length: n }, () => register()));
      const socks = await Promise.all(users.map((u) => client(u.token)));
      const { room } = await emitOk<JoinedRoomPayload>(socks[0], 'room:create', { gameId, isPrivate: true });
      for (const s of socks.slice(1)) await emitOk(s, 'room:join', { code: room.code });
      for (const s of socks) await emitOk(s, 'room:ready', { ready: true });
      const started = Promise.all(socks.map((s) => waitFor<GameSnapshot>(s, 'game:started')));
      await emitOk(socks[0], 'game:start', {});
      const snaps = await started;
      expect(snaps.every((s) => s.gameId === gameId)).toBe(true);
      for (const s of socks) s.disconnect();
    }
  });
});
