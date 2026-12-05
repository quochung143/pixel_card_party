import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import {
  AVATAR_COLORS,
  AVATAR_SPRITES,
  CARD_BACKS,
  GAME_IDS,
  isGameId,
  type FriendView,
  type MeResponse,
  type ProfileView,
} from '@pixel/shared';
import { ACHIEVEMENTS, STARTER_COSMETICS, ownsCosmetic } from './achievements';
import { hashPassword, signToken, toPublicUser, validateCredentials, verifyPassword, verifyToken } from './auth';
import type { AppConfig } from './config';
import { logger } from './logger';
import type { Presence } from './realtime/presence';
import type { RoomManager } from './realtime/rooms';
import type { Store, UserRecord } from './store/types';

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type AuthedRequest = Request & { userId: string };

export function createApiRouter(deps: { store: Store; presence: Presence; rooms: RoomManager; config: AppConfig }) {
  const { store, presence, rooms, config } = deps;
  const r = express.Router();

  const authLimiter = rateLimit({
    windowMs: 60_000,
    limit: config.disableHttpRateLimit ? 10_000 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts, please wait a minute' },
  });

  const requireAuth = (req: Request, _res: Response, next: NextFunction) => {
    const h = req.headers.authorization ?? '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    const p = token ? verifyToken(token, config.jwtSecret) : null;
    if (!p) return next(new HttpError(401, 'Please log in'));
    (req as AuthedRequest).userId = p.sub;
    next();
  };

  const uid = (req: Request) => (req as AuthedRequest).userId;

  async function meResponse(u: UserRecord): Promise<MeResponse> {
    const owned = await store.listCosmetics(u.id);
    return {
      user: toPublicUser(u),
      bio: u.profile.bio,
      settings: {
        sound: u.profile.sound,
        music: u.profile.music,
        reducedMotion: u.profile.reducedMotion,
        cardBack: u.profile.cardBack as MeResponse['settings']['cardBack'],
      },
      cosmetics: [...STARTER_COSMETICS, ...owned] as MeResponse['cosmetics'],
      createdAt: u.createdAt.toISOString(),
    };
  }

  r.get('/health', (_req, res) => {
    res.json({ ok: true, store: store.kind, time: Date.now() });
  });

  r.post('/auth/register', authLimiter, async (req, res) => {
    const { username, password, displayName } = req.body ?? {};
    const err = validateCredentials(username, password);
    if (err) throw new HttpError(400, err);
    const dn = typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 24) : username;
    try {
      const u = await store.createUser(username, await hashPassword(password), dn);
      res.status(201).json({ token: signToken(u.id, config.jwtSecret), me: await meResponse(u) });
    } catch (e) {
      if (e instanceof Error && e.message === 'UNIQUE') throw new HttpError(409, 'That username is taken');
      throw e;
    }
  });

  r.post('/auth/login', authLimiter, async (req, res) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Missing credentials');
    const u = await store.findUserByUsername(username);
    if (!u || !(await verifyPassword(password, u.passwordHash))) throw new HttpError(401, 'Wrong username or password');
    res.json({ token: signToken(u.id, config.jwtSecret), me: await meResponse(u) });
  });

  r.get('/me', requireAuth, async (req, res) => {
    const u = await store.findUserById(uid(req));
    if (!u) throw new HttpError(401, 'Account not found');
    res.json(await meResponse(u));
  });

  r.patch('/me', requireAuth, async (req, res) => {
    const b = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (b.displayName !== undefined) {
      if (typeof b.displayName !== 'string' || !b.displayName.trim() || b.displayName.length > 24)
        throw new HttpError(400, 'Display name must be 1-24 characters');
      patch.displayName = b.displayName.trim();
    }
    if (b.bio !== undefined) {
      if (typeof b.bio !== 'string' || b.bio.length > 160) throw new HttpError(400, 'Bio must be under 160 characters');
      patch.bio = b.bio;
    }
    if (b.avatarSprite !== undefined) {
      if (!(AVATAR_SPRITES as readonly string[]).includes(b.avatarSprite)) throw new HttpError(400, 'Unknown avatar');
      if (!(await ownsCosmetic(store, uid(req), 'avatar', b.avatarSprite))) throw new HttpError(403, 'Avatar not unlocked yet');
      patch.avatarSprite = b.avatarSprite;
    }
    if (b.avatarColor !== undefined) {
      if (!(AVATAR_COLORS as readonly string[]).includes(b.avatarColor)) throw new HttpError(400, 'Unknown color');
      patch.avatarColor = b.avatarColor;
    }
    if (b.cardBack !== undefined) {
      if (!(CARD_BACKS as readonly string[]).includes(b.cardBack)) throw new HttpError(400, 'Unknown card back');
      if (!(await ownsCosmetic(store, uid(req), 'cardBack', b.cardBack))) throw new HttpError(403, 'Card back not unlocked yet');
      patch.cardBack = b.cardBack;
    }
    for (const k of ['sound', 'music', 'reducedMotion'] as const) {
      if (b[k] !== undefined) {
        if (typeof b[k] !== 'boolean') throw new HttpError(400, `${k} must be true or false`);
        patch[k] = b[k];
      }
    }
    const u = await store.updateProfile(uid(req), patch);
    res.json(await meResponse(u));
  });

  r.get('/users/search', requireAuth, async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) return void res.json([]);
    const users = await store.searchUsers(q.slice(0, 20), 10);
    res.json(users.filter((u) => u.id !== uid(req)).map(toPublicUser));
  });

  r.get('/users/:id/profile', requireAuth, async (req, res) => {
    const u = await store.findUserById(String(req.params.id));
    if (!u) throw new HttpError(404, 'Player not found');
    const [stats, achievements] = await Promise.all([store.getStats(u.id), store.listAchievements(u.id)]);
    const full = GAME_IDS.map((g) => stats.find((s) => s.gameId === g) ?? { gameId: g, played: 0, wins: 0, bestScore: 0 });
    const body: ProfileView = {
      user: toPublicUser(u),
      bio: u.profile.bio,
      createdAt: u.createdAt.toISOString(),
      stats: full,
      achievements: ACHIEVEMENTS.map((a) => ({
        key: a.key,
        name: a.name,
        description: a.description,
        unlockedAt: achievements.find((x) => x.key === a.key)?.unlockedAt.toISOString() ?? null,
      })),
      totals: { played: full.reduce((n, s) => n + s.played, 0), wins: full.reduce((n, s) => n + s.wins, 0) },
    };
    res.json(body);
  });

  r.get('/matches', requireAuth, async (req, res) => {
    // matches of retired games (e.g. Pixel Poker, Blackjack 21) stay in the database but are not listed
    res.json((await store.listMatchesForUser(uid(req), 50)).filter((m) => isGameId(m.gameId)));
  });

  r.get('/rooms', requireAuth, (req, res) => {
    const g = String(req.query.gameId ?? '');
    res.json(rooms.listPublic((GAME_IDS as readonly string[]).includes(g) ? (g as never) : undefined));
  });

  r.get('/friends', requireAuth, async (req, res) => {
    const me = uid(req);
    const fs = await store.listFriendships(me);
    const otherIds = fs.map((f) => (f.fromId === me ? f.toId : f.fromId));
    const [users, online] = await Promise.all([store.findUsersByIds(otherIds), presence.onlineMany(otherIds)]);
    const out: FriendView[] = [];
    for (const f of fs) {
      const otherId = f.fromId === me ? f.toId : f.fromId;
      const u = users.find((x) => x.id === otherId);
      if (!u) continue;
      out.push({
        user: toPublicUser(u),
        status: f.status === 'ACCEPTED' ? 'accepted' : f.fromId === me ? 'outgoing' : 'incoming',
        online: f.status === 'ACCEPTED' && online.has(otherId),
      });
    }
    res.json(out);
  });

  r.post('/friends/request', requireAuth, async (req, res) => {
    const me = uid(req);
    const target = await store.findUserByUsername(String(req.body?.username ?? ''));
    if (!target) throw new HttpError(404, 'No player with that username');
    if (target.id === me) throw new HttpError(400, 'You cannot befriend yourself (but we like the energy)');
    const existing = await store.findFriendship(me, target.id);
    if (existing) {
      if (existing.status === 'PENDING' && existing.toId === me) {
        await store.acceptFriendship(existing.id);
        return void res.json({ status: 'accepted' });
      }
      throw new HttpError(409, existing.status === 'ACCEPTED' ? 'Already friends' : 'Request already sent');
    }
    await store.createFriendRequest(me, target.id);
    res.status(201).json({ status: 'outgoing' });
  });

  r.post('/friends/:userId/accept', requireAuth, async (req, res) => {
    const f = await store.findFriendship(uid(req), String(req.params.userId));
    if (!f || f.status !== 'PENDING' || f.toId !== uid(req)) throw new HttpError(404, 'No pending request');
    await store.acceptFriendship(f.id);
    res.json({ status: 'accepted' });
  });

  r.delete('/friends/:userId', requireAuth, async (req, res) => {
    const f = await store.findFriendship(uid(req), String(req.params.userId));
    if (!f) throw new HttpError(404, 'Not friends');
    await store.deleteFriendship(f.id);
    res.json({ ok: true });
  });

  r.use((_req, _res, next) => next(new HttpError(404, 'Not found')));

  r.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed')
      return void res.status(400).json({ error: 'Invalid JSON' });
    logger.error('HTTP error', err);
    res.status(500).json({ error: 'Something went wrong on our side' });
  });

  return r;
}
