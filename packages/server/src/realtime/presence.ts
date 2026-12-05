import { Redis } from 'ioredis';

/** Tracks which users have at least one live socket. */
export interface Presence {
  connect(userId: string): Promise<boolean>; // returns true if user just came online
  disconnect(userId: string): Promise<boolean>; // returns true if user just went offline
  isOnline(userId: string): Promise<boolean>;
  onlineMany(userIds: string[]): Promise<Set<string>>;
  close(): Promise<void>;
}

export class MemoryPresence implements Presence {
  private counts = new Map<string, number>();
  async connect(userId: string) {
    const n = (this.counts.get(userId) ?? 0) + 1;
    this.counts.set(userId, n);
    return n === 1;
  }
  async disconnect(userId: string) {
    const n = (this.counts.get(userId) ?? 1) - 1;
    if (n <= 0) this.counts.delete(userId);
    else this.counts.set(userId, n);
    return n <= 0;
  }
  async isOnline(userId: string) {
    return this.counts.has(userId);
  }
  async onlineMany(userIds: string[]) {
    return new Set(userIds.filter((id) => this.counts.has(id)));
  }
  async close() {}
}

/** Redis-backed presence: lets several server processes share online status. */
export class RedisPresence implements Presence {
  private redis: Redis;
  private key = 'pixelparty:presence';
  constructor(url: string) {
    this.redis = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  }
  async connect(userId: string) {
    return (await this.redis.hincrby(this.key, userId, 1)) === 1;
  }
  async disconnect(userId: string) {
    const n = await this.redis.hincrby(this.key, userId, -1);
    if (n <= 0) await this.redis.hdel(this.key, userId);
    return n <= 0;
  }
  async isOnline(userId: string) {
    return (Number(await this.redis.hget(this.key, userId)) || 0) > 0;
  }
  async onlineMany(userIds: string[]) {
    if (userIds.length === 0) return new Set<string>();
    const vals = await this.redis.hmget(this.key, ...userIds);
    return new Set(userIds.filter((_, i) => (Number(vals[i]) || 0) > 0));
  }
  async close() {
    await this.redis.quit();
  }
}
