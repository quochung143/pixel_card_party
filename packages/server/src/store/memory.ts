import { randomUUID } from 'node:crypto';
import type { GameId, GameStatsView, MatchHistoryEntry } from '@pixel/shared';
import {
  DEFAULT_PROFILE,
  type FriendshipRecord,
  type MatchRecordInput,
  type ProfileRecord,
  type RoomRecordInput,
  type RoomRecordPatch,
  type Store,
  type UserRecord,
} from './types';

/** Non-persistent store used by tests and STORE=memory. */
export class MemoryStore implements Store {
  readonly kind = 'memory' as const;
  private users = new Map<string, UserRecord>();
  private friends = new Map<string, FriendshipRecord>();
  private rooms = new Map<string, RoomRecordInput & RoomRecordPatch>();
  private matches: MatchRecordInput[] = [];
  private stats = new Map<string, GameStatsView>();
  private achievements = new Map<string, { key: string; unlockedAt: Date }[]>();
  private cosmetics = new Map<string, { kind: string; itemId: string }[]>();

  async init() {}
  async close() {}

  async createUser(username: string, passwordHash: string, displayName: string) {
    if (await this.findUserByUsername(username)) throw new Error('UNIQUE');
    const u: UserRecord = {
      id: randomUUID(),
      username,
      passwordHash,
      createdAt: new Date(),
      profile: { ...DEFAULT_PROFILE, displayName },
    };
    this.users.set(u.id, u);
    return structuredClone(u);
  }
  async findUserByUsername(username: string) {
    const lower = username.toLowerCase();
    for (const u of this.users.values()) if (u.username.toLowerCase() === lower) return structuredClone(u);
    return null;
  }
  async findUserById(id: string) {
    const u = this.users.get(id);
    return u ? structuredClone(u) : null;
  }
  async findUsersByIds(ids: string[]) {
    return ids
      .map((id) => this.users.get(id))
      .filter((u): u is UserRecord => !!u)
      .map((u) => structuredClone(u));
  }
  async searchUsers(query: string, limit: number) {
    const q = query.toLowerCase();
    return [...this.users.values()]
      .filter((u) => u.username.toLowerCase().includes(q) || u.profile.displayName.toLowerCase().includes(q))
      .slice(0, limit)
      .map((u) => structuredClone(u));
  }
  async updateProfile(userId: string, patch: Partial<ProfileRecord>) {
    const u = this.users.get(userId);
    if (!u) throw new Error('NOT_FOUND');
    u.profile = { ...u.profile, ...patch };
    return structuredClone(u);
  }

  async listFriendships(userId: string) {
    return [...this.friends.values()].filter((f) => f.fromId === userId || f.toId === userId).map((f) => ({ ...f }));
  }
  async findFriendship(a: string, b: string) {
    for (const f of this.friends.values()) {
      if ((f.fromId === a && f.toId === b) || (f.fromId === b && f.toId === a)) return { ...f };
    }
    return null;
  }
  async createFriendRequest(fromId: string, toId: string) {
    const f: FriendshipRecord = { id: randomUUID(), fromId, toId, status: 'PENDING' };
    this.friends.set(f.id, f);
    return { ...f };
  }
  async acceptFriendship(id: string) {
    const f = this.friends.get(id);
    if (f) f.status = 'ACCEPTED';
  }
  async deleteFriendship(id: string) {
    this.friends.delete(id);
  }

  async createRoomRecord(input: RoomRecordInput) {
    const id = randomUUID();
    this.rooms.set(id, { ...input });
    return id;
  }
  async updateRoomRecord(id: string, patch: RoomRecordPatch) {
    const r = this.rooms.get(id);
    if (r) Object.assign(r, patch);
  }
  async addRoomPlayer() {}
  async markRoomPlayerLeft() {}

  async recordMatch(input: MatchRecordInput) {
    this.matches.push(structuredClone(input));
  }
  async listMatchesForUser(userId: string, limit: number): Promise<MatchHistoryEntry[]> {
    return this.matches
      .filter((m) => m.players.some((p) => p.userId === userId))
      .sort((a, b) => b.endedAt.getTime() - a.endedAt.getTime())
      .slice(0, limit)
      .map((m) => {
        const me = m.players.find((p) => p.userId === userId)!;
        const room = this.rooms.get(m.roomId);
        return {
          matchId: m.id,
          gameId: m.gameId,
          roomCode: room?.code ?? '',
          startedAt: m.startedAt.toISOString(),
          endedAt: m.endedAt.toISOString(),
          place: me.place,
          playerCount: m.players.length,
          score: me.score,
          summary: m.summary,
          players: m.players.map((p) => ({ userId: p.userId, displayName: p.displayName, place: p.place })),
        };
      });
  }

  async getStats(userId: string) {
    return [...this.stats.entries()].filter(([k]) => k.startsWith(userId + ':')).map(([, v]) => ({ ...v }));
  }
  async bumpStats(userId: string, gameId: GameId, won: boolean, score: number) {
    const key = `${userId}:${gameId}`;
    const s = this.stats.get(key) ?? { gameId, played: 0, wins: 0, bestScore: 0 };
    s.played++;
    if (won) s.wins++;
    s.bestScore = Math.max(s.bestScore, score);
    this.stats.set(key, s);
  }

  async listAchievements(userId: string) {
    return [...(this.achievements.get(userId) ?? [])];
  }
  async unlockAchievement(userId: string, key: string) {
    const list = this.achievements.get(userId) ?? [];
    if (list.some((a) => a.key === key)) return false;
    list.push({ key, unlockedAt: new Date() });
    this.achievements.set(userId, list);
    return true;
  }

  async listCosmetics(userId: string) {
    return [...(this.cosmetics.get(userId) ?? [])];
  }
  async unlockCosmetic(userId: string, kind: string, itemId: string) {
    const list = this.cosmetics.get(userId) ?? [];
    if (!list.some((c) => c.kind === kind && c.itemId === itemId)) list.push({ kind, itemId });
    this.cosmetics.set(userId, list);
  }
}
