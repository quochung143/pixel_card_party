import { tx } from '../i18n';
import { create } from 'zustand';
import type { GameId, PublicUser } from '@pixel/shared';

export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'error';
  text: string;
}

export interface Invite {
  id: number;
  from: PublicUser;
  code: string;
  gameId: GameId;
}

interface UiState {
  toasts: Toast[];
  invites: Invite[];
  toast(text: string, kind?: Toast['kind']): void;
  dismiss(id: number): void;
  addInvite(i: Omit<Invite, 'id'>): void;
  dismissInvite(id: number): void;
}

let seq = 0;

export const useUi = create<UiState>((set, get) => ({
  toasts: [],
  invites: [],
  toast(raw, kind = 'info') {
    const text = tx(raw);
    const id = ++seq;
    // de-duplicate identical messages already on screen
    if (get().toasts.some((t) => t.text === text)) return;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] }));
    setTimeout(() => get().dismiss(id), kind === 'error' ? 4500 : 3000);
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
  addInvite(i) {
    set((s) => ({ invites: [...s.invites.filter((x) => x.code !== i.code), { ...i, id: ++seq }] }));
  },
  dismissInvite(id) {
    set((s) => ({ invites: s.invites.filter((x) => x.id !== id) }));
  },
}));

export const toast = (text: string, kind?: Toast['kind']) => useUi.getState().toast(text, kind);
