import { createServer, type Server as HttpServer } from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@pixel/shared';
import type { AppConfig } from './config';
import { createApiRouter } from './http';
import { logger } from './logger';
import { MemoryPresence, RedisPresence, type Presence } from './realtime/presence';
import { RoomManager } from './realtime/rooms';
import { registerSocketHandlers } from './realtime/socket';
import type { Rng } from './games/rng';
import { MemoryStore } from './store/memory';
import type { Store } from './store/types';

export interface AppOptions {
  config: AppConfig;
  store?: Store;
  rng?: Rng;
  startDelayMs?: number;
}

export interface App {
  http: HttpServer;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  rooms: RoomManager;
  store: Store;
  listen(port: number): Promise<number>;
  close(): Promise<void>;
}

export async function createApp(opts: AppOptions): Promise<App> {
  const { config } = opts;
  let store = opts.store;
  if (!store) {
    if (config.store === 'memory') store = new MemoryStore();
    else {
      const { PrismaStore } = await import('./store/prisma');
      store = new PrismaStore();
    }
  }
  await store.init();

  let presence: Presence = new MemoryPresence();
  if (config.redisUrl) {
    try {
      presence = new RedisPresence(config.redisUrl);
      logger.info('using Redis presence');
    } catch (e) {
      logger.warn('Redis unavailable, falling back to memory presence', e);
    }
  }

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '32kb' }));

  const http = createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, {
    cors: { origin: config.clientOrigins, credentials: true },
    maxHttpBufferSize: 64 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  const rooms = new RoomManager({
    io,
    store,
    rng: opts.rng,
    graceSeconds: config.reconnectGraceSeconds,
    turnTimeScale: config.turnTimeScale,
    startDelayMs: opts.startDelayMs,
  });

  app.use('/api', createApiRouter({ store, presence, rooms, config }));
  if (config.staticDir) serveClient(app, config.staticDir);
  registerSocketHandlers(io, { store, rooms, presence, jwtSecret: config.jwtSecret });

  return {
    http,
    io,
    rooms,
    store,
    listen(port) {
      return new Promise((resolve) => {
        http.listen(port, () => {
          const addr = http.address();
          resolve(typeof addr === 'object' && addr ? addr.port : port);
        });
      });
    },
    async close() {
      rooms.shutdown();
      io.close();
      await new Promise<void>((r) => http.close(() => r()));
      await presence.close();
      await store!.close();
    },
  };
}

/**
 * Serves the built client (single-page app) from the same origin as the API and Socket.IO.
 * Hashed assets are cached for a year; every other GET outside /api gets index.html.
 */
function serveClient(app: express.Express, dir: string) {
  const root = path.resolve(dir);
  app.use('/assets', express.static(path.join(root, 'assets'), { immutable: true, maxAge: '365d', fallthrough: false }));
  app.use(express.static(root, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(root, 'index.html'));
  });
  logger.info(`serving client from ${root}`);
}
