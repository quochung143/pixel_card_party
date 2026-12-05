import type { GameId, GameStatsView, MatchHistoryEntry } from '@pixel/shared';

export interface ProfileRecord {
  displayName: string;
  bio: string;
  avatarSprite: string;
  avatarColor: string;
  cardBack: string;
  sound: boolean;
  music: boolean;
  reducedMotion: boolean;
}

export interface UserRecord {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: Date;
  profile: ProfileRecord;
}

export interface FriendshipRecord {
  id: string;
  fromId: string;
  toId: string;
  status: 'PENDING' | 'ACCEPTED';
}

export interface RoomRecordInput {
  code: string;
  gameId: GameId;
  name: string;
  isPrivate: boolean;
  hostId: string;
  settings: Record<string, unknown>;
}

export interface RoomRecordPatch {
  status?: 'WAITING' | 'READY' | 'STARTING' | 'PLAYING' | 'FINISHED' | 'CLOSED';
  hostId?: string;
  settings?: Record<string, unknown>;
  isPrivate?: boolean;
  name?: string;
  closedAt?: Date;
}

export interface MatchRecordInput {
  id: string;
  roomId: string;
  gameId: GameId;
  startedAt: Date;
  endedAt: Date;
  summary: string;
  players: { userId: string; displayName: string; place: number; score: number; detail: string }[];
}

export interface Store {
  readonly kind: 'prisma' | 'memory';
  init(): Promise<void>;
  close(): Promise<void>;

  createUser(username: string, passwordHash: string, displayName: string): Promise<UserRecord>;
  findUserByUsername(username: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  findUsersByIds(ids: string[]): Promise<UserRecord[]>;
  searchUsers(query: string, limit: number): Promise<UserRecord[]>;
  updateProfile(userId: string, patch: Partial<ProfileRecord>): Promise<UserRecord>;

  listFriendships(userId: string): Promise<FriendshipRecord[]>;
  findFriendship(a: string, b: string): Promise<FriendshipRecord | null>;
  createFriendRequest(fromId: string, toId: string): Promise<FriendshipRecord>;
  acceptFriendship(id: string): Promise<void>;
  deleteFriendship(id: string): Promise<void>;

  createRoomRecord(input: RoomRecordInput): Promise<string>;
  updateRoomRecord(id: string, patch: RoomRecordPatch): Promise<void>;
  addRoomPlayer(roomId: string, userId: string, seat: number): Promise<void>;
  markRoomPlayerLeft(roomId: string, userId: string): Promise<void>;

  recordMatch(input: MatchRecordInput): Promise<void>;
  listMatchesForUser(userId: string, limit: number): Promise<MatchHistoryEntry[]>;

  getStats(userId: string): Promise<GameStatsView[]>;
  bumpStats(userId: string, gameId: GameId, won: boolean, score: number): Promise<void>;

  listAchievements(userId: string): Promise<{ key: string; unlockedAt: Date }[]>;
  /** returns true when newly unlocked */
  unlockAchievement(userId: string, key: string): Promise<boolean>;

  listCosmetics(userId: string): Promise<{ kind: string; itemId: string }[]>;
  unlockCosmetic(userId: string, kind: string, itemId: string): Promise<void>;
}

export const DEFAULT_PROFILE: Omit<ProfileRecord, 'displayName'> = {
  bio: '',
  avatarSprite: 'cat',
  avatarColor: '#e8a87c',
  cardBack: 'classic',
  sound: true,
  music: false,
  reducedMotion: false,
};
