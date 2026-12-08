export const GAME_IDS = ['color-clash', 'fuse-frenzy', 'mask-and-bluff', 'lucky-dig', 'night-thief', 'punchline', 'hells-drink'] as const;
export type GameId = (typeof GAME_IDS)[number];

export function isGameId(v: unknown): v is GameId {
  return typeof v === 'string' && (GAME_IDS as readonly string[]).includes(v);
}

/** Room lifecycle. Every transition is validated by the server. */
export type RoomStatus = 'WAITING' | 'READY' | 'STARTING' | 'PLAYING' | 'FINISHED';

export const AVATAR_SPRITES = ['cat', 'frog', 'robot', 'ghost', 'knight', 'slime', 'owl', 'mushroom'] as const;
export type AvatarSprite = (typeof AVATAR_SPRITES)[number];

export const AVATAR_COLORS = ['#e8a87c', '#8fb573', '#7fb2d9', '#d98f8f', '#c9a2d6', '#e6c86e'] as const;

export const CARD_BACKS = ['classic', 'checker', 'stars', 'leaf', 'flame', 'gems', 'moon'] as const;
export type CardBack = (typeof CARD_BACKS)[number];

export interface AvatarSpec {
  sprite: AvatarSprite;
  color: string;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatar: AvatarSpec;
}

export interface UserSettings {
  sound: boolean;
  music: boolean;
  reducedMotion: boolean;
  cardBack: CardBack;
}

export interface MeResponse {
  user: PublicUser;
  bio: string;
  settings: UserSettings;
  cosmetics: { kind: 'avatar' | 'cardBack'; itemId: string }[];
  createdAt: string;
}

export interface RoomPlayerView {
  userId: string;
  username: string;
  displayName: string;
  avatar: AvatarSpec;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  seat: number;
}

export type SettingValue = number | boolean | string;

export interface RoomView {
  code: string;
  gameId: GameId;
  name: string;
  isPrivate: boolean;
  hostId: string;
  status: RoomStatus;
  minPlayers: number;
  maxPlayers: number;
  players: RoomPlayerView[];
  settings: Record<string, SettingValue>;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  displayName: string;
  text: string;
  at: number;
  system?: boolean;
}

export interface LogEntry {
  id: number;
  text: string;
  at: number;
}

/**
 * Animation-friendly description of something that just happened.
 * Never contains hidden card identities unless they are public.
 */
export interface GameEventView {
  type: string;
  playerId?: string;
  targetId?: string;
  data?: Record<string, unknown>;
}

/** What a single client receives for a running match. */
export interface GameSnapshot<Pub = unknown, Priv = unknown> {
  gameId: GameId;
  roomCode: string;
  version: number;
  public: Pub;
  private: Priv;
  activePlayerIds: string[];
  /** epoch ms at which the server will auto-act for the active player(s) */
  deadline: number | null;
  /** server clock when the snapshot was produced (for clock-skew-free countdowns) */
  serverTime: number;
  log: LogEntry[];
  events: GameEventView[];
}

export interface Placement {
  userId: string;
  displayName: string;
  place: number;
  score: number;
  detail: string;
}

export interface MatchResults {
  matchId: string;
  gameId: GameId;
  roomCode: string;
  placements: Placement[];
  summary: string;
  startedAt: number;
  endedAt: number;
}

export interface GameStatsView {
  gameId: GameId;
  played: number;
  wins: number;
  bestScore: number;
}

export interface AchievementView {
  key: string;
  name: string;
  description: string;
  unlockedAt: string | null;
}

export interface ProfileView {
  user: PublicUser;
  bio: string;
  createdAt: string;
  stats: GameStatsView[];
  achievements: AchievementView[];
  totals: { played: number; wins: number };
}

export interface MatchHistoryEntry {
  matchId: string;
  gameId: GameId;
  roomCode: string;
  startedAt: string;
  endedAt: string;
  place: number;
  playerCount: number;
  score: number;
  summary: string;
  players: { userId: string; displayName: string; place: number }[];
}

export interface FriendView {
  user: PublicUser;
  status: 'accepted' | 'incoming' | 'outgoing';
  online: boolean;
}
