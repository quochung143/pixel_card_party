import { create } from 'zustand';
import type { MeResponse } from '@pixel/shared';
import { api, ApiError, tokenStore } from '../api';
import { configureAudio } from '../audio';
import { connectSocket, disconnectSocket } from '../net/socket';

interface AuthState {
  status: 'loading' | 'anon' | 'authed';
  me: MeResponse | null;
  init(): Promise<void>;
  login(username: string, password: string, remember: boolean): Promise<void>;
  register(username: string, password: string, displayName: string, remember: boolean): Promise<void>;
  logout(): void;
  setMe(me: MeResponse): void;
}

function applyPrefs(me: MeResponse) {
  configureAudio({ sound: me.settings.sound, music: me.settings.music });
  document.documentElement.classList.toggle('reduced-motion', me.settings.reducedMotion);
}

export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  me: null,
  async init() {
    const token = tokenStore.get();
    if (!token) return set({ status: 'anon' });
    try {
      const me = await api.me();
      applyPrefs(me);
      set({ status: 'authed', me });
      connectSocket(token);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) tokenStore.clear();
      set({ status: 'anon', me: null });
    }
  },
  async login(username, password, remember) {
    const { token, me } = await api.login(username, password);
    tokenStore.set(token, remember);
    applyPrefs(me);
    set({ status: 'authed', me });
    connectSocket(token);
  },
  async register(username, password, displayName, remember) {
    const { token, me } = await api.register(username, password, displayName);
    tokenStore.set(token, remember);
    applyPrefs(me);
    set({ status: 'authed', me });
    connectSocket(token);
  },
  logout() {
    tokenStore.clear();
    disconnectSocket();
    sessionStorage.removeItem('pp.seat');
    set({ status: 'anon', me: null });
  },
  setMe(me) {
    applyPrefs(me);
    set({ me });
  },
}));
