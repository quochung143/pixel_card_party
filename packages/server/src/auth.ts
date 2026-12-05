import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { AvatarSprite, PublicUser } from '@pixel/shared';
import type { UserRecord } from './store/types';

export interface TokenPayload {
  sub: string;
}

export function hashPassword(pw: string) {
  return bcrypt.hash(pw, 10);
}

export function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

export function signToken(userId: string, secret: string) {
  return jwt.sign({ sub: userId } satisfies TokenPayload, secret, { expiresIn: '7d' });
}

export function verifyToken(token: string, secret: string): TokenPayload | null {
  try {
    const p = jwt.verify(token, secret);
    if (typeof p === 'object' && p && typeof p.sub === 'string') return { sub: p.sub };
    return null;
  } catch {
    return null;
  }
}

export function toPublicUser(u: UserRecord): PublicUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.profile.displayName,
    avatar: { sprite: u.profile.avatarSprite as AvatarSprite, color: u.profile.avatarColor },
  };
}

export const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;

export function validateCredentials(username: unknown, password: unknown): string | null {
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    return 'Username must be 3-20 letters, numbers or underscores';
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 100) {
    return 'Password must be 6-100 characters';
  }
  return null;
}
