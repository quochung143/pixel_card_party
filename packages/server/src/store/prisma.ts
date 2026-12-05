import { PrismaClient, Prisma } from '@prisma/client';
import type { GameId, MatchHistoryEntry } from '@pixel/shared';
import { isGameId } from '@pixel/shared';
import type { FriendshipRecord, MatchRecordInput, ProfileRecord, RoomRecordInput, RoomRecordPatch, Store, UserRecord } from './types';

type UserWithProfile = Prisma.UserGetPayload<{ include: { profile: true } }>;

function toUser(u: UserWithProfile): UserRecord {
  const p = u.profile!;
  return {
    id: u.id,
    username: u.username,
    passwordHash: u.passwordHash,
    createdAt: u.createdAt,
    profile: {
      displayName: p.displayName,
      bio: p.bio,
      avatarSprite: p.avatarSprite,
      avatarColor: p.avatarColor,
      cardBack: p.cardBack,
      sound: p.sound,
      music: p.music,
      reducedMotion: p.reducedMotion,
    },
  };
}

export class PrismaStore implements Store {
  readonly kind = 'prisma' as const;
  private db = new PrismaClient();

  async init() {
    await this.db.$connect();
  }
  async close() {
    await this.db.$disconnect();
  }

  async createUser(username: string, passwordHash: string, displayName: string) {
    try {
      const u = await this.db.user.create({
        data: { username, passwordHash, profile: { create: { displayName } } },
        include: { profile: true },
      });
      return toUser(u);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new Error('UNIQUE', { cause: e });
      throw e;
    }
  }
  async findUserByUsername(username: string) {
    const u = await this.db.user.findFirst({
      where: { username: { equals: username, mode: 'insensitive' } },
      include: { profile: true },
    });
    return u ? toUser(u) : null;
  }
  async findUserById(id: string) {
    const u = await this.db.user.findUnique({ where: { id }, include: { profile: true } });
    return u ? toUser(u) : null;
  }
  async findUsersByIds(ids: string[]) {
    const us = await this.db.user.findMany({ where: { id: { in: ids } }, include: { profile: true } });
    return us.map(toUser);
  }
  async searchUsers(query: string, limit: number) {
    const us = await this.db.user.findMany({
      where: {
        OR: [
          { username: { contains: query, mode: 'insensitive' } },
          { profile: { displayName: { contains: query, mode: 'insensitive' } } },
        ],
      },
      include: { profile: true },
      take: limit,
    });
    return us.map(toUser);
  }
  async updateProfile(userId: string, patch: Partial<ProfileRecord>) {
    await this.db.userProfile.update({ where: { userId }, data: patch });
    return (await this.findUserById(userId))!;
  }

  async listFriendships(userId: string): Promise<FriendshipRecord[]> {
    return this.db.friend.findMany({
      where: { OR: [{ fromId: userId }, { toId: userId }] },
      select: { id: true, fromId: true, toId: true, status: true },
    });
  }
  async findFriendship(a: string, b: string) {
    return this.db.friend.findFirst({
      where: {
        OR: [
          { fromId: a, toId: b },
          { fromId: b, toId: a },
        ],
      },
      select: { id: true, fromId: true, toId: true, status: true },
    });
  }
  async createFriendRequest(fromId: string, toId: string) {
    return this.db.friend.create({
      data: { fromId, toId },
      select: { id: true, fromId: true, toId: true, status: true },
    });
  }
  async acceptFriendship(id: string) {
    await this.db.friend.update({ where: { id }, data: { status: 'ACCEPTED' } });
  }
  async deleteFriendship(id: string) {
    await this.db.friend.deleteMany({ where: { id } });
  }

  async createRoomRecord(input: RoomRecordInput) {
    const r = await this.db.gameRoom.create({
      data: { ...input, settings: input.settings as Prisma.InputJsonValue },
      select: { id: true },
    });
    return r.id;
  }
  async updateRoomRecord(id: string, patch: RoomRecordPatch) {
    const { settings, ...rest } = patch;
    await this.db.gameRoom.update({
      where: { id },
      data: { ...rest, ...(settings ? { settings: settings as Prisma.InputJsonValue } : {}) },
    });
  }
  async addRoomPlayer(roomId: string, userId: string, seat: number) {
    await this.db.roomPlayer.create({ data: { roomId, userId, seat } });
  }
  async markRoomPlayerLeft(roomId: string, userId: string) {
    await this.db.roomPlayer.updateMany({ where: { roomId, userId, leftAt: null }, data: { leftAt: new Date() } });
  }

  async recordMatch(input: MatchRecordInput) {
    await this.db.match.create({
      data: {
        id: input.id,
        roomId: input.roomId,
        gameId: input.gameId,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        summary: input.summary,
        players: { create: input.players },
      },
    });
  }
  async listMatchesForUser(userId: string, limit: number): Promise<MatchHistoryEntry[]> {
    const rows = await this.db.match.findMany({
      where: { players: { some: { userId } } },
      orderBy: { endedAt: 'desc' },
      take: limit,
      include: { players: true, room: { select: { code: true } } },
    });
    return rows
      .filter((m) => isGameId(m.gameId))
      .map((m) => {
        const me = m.players.find((p) => p.userId === userId)!;
        return {
          matchId: m.id,
          gameId: m.gameId as GameId,
          roomCode: m.room.code,
          startedAt: m.startedAt.toISOString(),
          endedAt: m.endedAt.toISOString(),
          place: me.place,
          playerCount: m.players.length,
          score: me.score,
          summary: m.summary,
          players: m.players
            .sort((a, b) => a.place - b.place)
            .map((p) => ({ userId: p.userId, displayName: p.displayName, place: p.place })),
        };
      });
  }

  async getStats(userId: string) {
    const rows = await this.db.gameStatistics.findMany({ where: { userId } });
    return rows
      .filter((r) => isGameId(r.gameId))
      .map((r) => ({ gameId: r.gameId as GameId, played: r.played, wins: r.wins, bestScore: r.bestScore }));
  }
  async bumpStats(userId: string, gameId: GameId, won: boolean, score: number) {
    const existing = await this.db.gameStatistics.findUnique({ where: { userId_gameId: { userId, gameId } } });
    await this.db.gameStatistics.upsert({
      where: { userId_gameId: { userId, gameId } },
      create: { userId, gameId, played: 1, wins: won ? 1 : 0, bestScore: Math.max(0, score) },
      update: {
        played: { increment: 1 },
        wins: { increment: won ? 1 : 0 },
        bestScore: Math.max(existing?.bestScore ?? 0, score),
      },
    });
  }

  async listAchievements(userId: string) {
    return this.db.achievement.findMany({ where: { userId }, select: { key: true, unlockedAt: true } });
  }
  async unlockAchievement(userId: string, key: string) {
    try {
      await this.db.achievement.create({ data: { userId, key } });
      return true;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return false;
      throw e;
    }
  }

  async listCosmetics(userId: string) {
    return this.db.userCosmetic.findMany({ where: { userId }, select: { kind: true, itemId: true } });
  }
  async unlockCosmetic(userId: string, kind: string, itemId: string) {
    await this.db.userCosmetic.upsert({
      where: { userId_kind_itemId: { userId, kind, itemId } },
      create: { userId, kind, itemId },
      update: {},
    });
  }
}
