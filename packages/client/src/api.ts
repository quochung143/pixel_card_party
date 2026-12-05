import type { FriendView, MatchHistoryEntry, MeResponse, ProfileView, PublicUser, RoomView } from '@pixel/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const TOKEN_KEY = 'pp.token';

export const tokenStore = {
  get(): string | null {
    return sessionStorage.getItem(TOKEN_KEY) ?? localStorage.getItem(TOKEN_KEY);
  },
  set(token: string, remember: boolean) {
    sessionStorage.setItem(TOKEN_KEY, token);
    if (remember) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  },
  clear() {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  },
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  register: (username: string, password: string, displayName: string) =>
    request<{ token: string; me: MeResponse }>('POST', '/auth/register', { username, password, displayName }),
  login: (username: string, password: string) => request<{ token: string; me: MeResponse }>('POST', '/auth/login', { username, password }),
  me: () => request<MeResponse>('GET', '/me'),
  updateMe: (patch: Record<string, unknown>) => request<MeResponse>('PATCH', '/me', patch),
  profile: (id: string) => request<ProfileView>('GET', `/users/${id}/profile`),
  searchUsers: (q: string) => request<PublicUser[]>('GET', `/users/search?q=${encodeURIComponent(q)}`),
  friends: () => request<FriendView[]>('GET', '/friends'),
  addFriend: (username: string) => request<{ status: string }>('POST', '/friends/request', { username }),
  acceptFriend: (id: string) => request<{ status: string }>('POST', `/friends/${id}/accept`),
  removeFriend: (id: string) => request<{ ok: true }>('DELETE', `/friends/${id}`),
  matches: () => request<MatchHistoryEntry[]>('GET', '/matches'),
  rooms: (gameId?: string) => request<RoomView[]>('GET', `/rooms${gameId ? `?gameId=${gameId}` : ''}`),
};
