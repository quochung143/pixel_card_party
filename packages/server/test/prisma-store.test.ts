/**
 * Runs the persistence layer against a real PostgreSQL (and Redis) instance.
 * Enabled when TEST_DATABASE_URL is set, e.g.
 *   TEST_DATABASE_URL=postgresql://pixel:pixel@localhost:5432/pixelparty npm test
 */
import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';

const url = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;

describe.skipIf(!url)('PrismaStore (PostgreSQL)', () => {
  it('round-trips users, friends, rooms, matches, stats and unlocks', async () => {
    process.env.DATABASE_URL = url;
    const { PrismaStore } = await import('../src/store/prisma');
    const { applyMatchResults } = await import('../src/achievements');
    const store = new PrismaStore();
    await store.init();
    try {
      const tag = randomUUID().slice(0, 8);
      const a = await store.createUser(`pa_${tag}`, 'hash', 'Alpha');
      const b = await store.createUser(`pb_${tag}`, 'hash', 'Beta');
      await expect(store.createUser(`PA_${tag}`.toLowerCase(), 'hash', 'dup')).rejects.toThrow('UNIQUE');
      expect((await store.findUserByUsername(`PA_${tag}`))?.id).toBe(a.id);

      const f = await store.createFriendRequest(a.id, b.id);
      await store.acceptFriendship(f.id);
      expect((await store.findFriendship(b.id, a.id))?.status).toBe('ACCEPTED');

      const roomId = await store.createRoomRecord({
        code: 'TEST1',
        gameId: 'color-clash',
        name: 'r',
        isPrivate: true,
        hostId: a.id,
        settings: { handSize: 7 },
      });
      await store.addRoomPlayer(roomId, a.id, 0);
      await store.updateRoomRecord(roomId, { status: 'FINISHED' });

      const matchId = randomUUID();
      await store.recordMatch({
        id: matchId,
        roomId,
        gameId: 'color-clash',
        startedAt: new Date(Date.now() - 1000),
        endedAt: new Date(),
        summary: 'test',
        players: [
          { userId: a.id, displayName: 'Alpha', place: 1, score: 42, detail: 'won' },
          { userId: b.id, displayName: 'Beta', place: 2, score: 0, detail: 'lost' },
        ],
      });
      const unlocked = await applyMatchResults(store, {
        matchId,
        gameId: 'color-clash',
        roomCode: 'TEST1',
        placements: [
          { userId: a.id, displayName: 'Alpha', place: 1, score: 42, detail: '' },
          { userId: b.id, displayName: 'Beta', place: 2, score: 0, detail: '' },
        ],
        summary: '',
        startedAt: 0,
        endedAt: 0,
      });
      expect(unlocked[a.id]).toContain('win-color-clash');
      const hist = await store.listMatchesForUser(a.id, 10);
      expect(hist[0]).toMatchObject({ matchId, place: 1, playerCount: 2, roomCode: 'TEST1' });
      expect((await store.getStats(a.id))[0]).toMatchObject({ played: 1, wins: 1, bestScore: 42 });
      expect((await store.listCosmetics(a.id)).some((c) => c.itemId === 'robot')).toBe(true);
    } finally {
      await store.close();
    }
  });
});

describe.skipIf(!redisUrl)('RedisPresence', () => {
  it('counts sockets per user', async () => {
    const { RedisPresence } = await import('../src/realtime/presence');
    const p = new RedisPresence(redisUrl!);
    const id = randomUUID();
    expect(await p.connect(id)).toBe(true);
    expect(await p.connect(id)).toBe(false);
    expect(await p.disconnect(id)).toBe(false);
    expect(await p.isOnline(id)).toBe(true);
    expect(await p.disconnect(id)).toBe(true);
    expect((await p.onlineMany([id])).size).toBe(0);
    await p.close();
  });
});
