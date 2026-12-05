/**
 * Tiny i18n layer. English source strings are the keys (gettext style): `t('Create room')`.
 * A missing translation falls back to the English text, so untranslated strings never break the UI.
 * Placeholders use {name}: `t('Waiting for {name}...', { name })`.
 */
import { create } from 'zustand';
import { VI } from './vi';
import { SERVER_PATTERNS } from './server';
import { canvasVi } from './canvas';

export type Lang = 'en' | 'vi';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'vi', label: 'Tiếng Việt' },
];

const KEY = 'pp.lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'vi') return saved;
  } catch {
    /* storage unavailable */
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('vi') ? 'vi' : 'en';
}

function applyToDocument(lang: Lang) {
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

interface LangState {
  lang: Lang;
  setLang(lang: Lang): void;
}

export const useLang = create<LangState>((set) => ({
  lang: initialLang(),
  setLang(lang) {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      /* ignore */
    }
    applyToDocument(lang);
    set({ lang });
  },
}));
applyToDocument(useLang.getState().lang);

export type Vars = Record<string, string | number>;

export function format(str: string, vars?: Vars) {
  if (!vars) return str;
  return str.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** translate with the current language (non-reactive; use useT() inside components) */
export function t(key: string, vars?: Vars): string {
  const lang = useLang.getState().lang;
  const str = lang === 'vi' ? (VI[key] ?? key) : key;
  return format(str, vars);
}

export function currentLang(): Lang {
  return useLang.getState().lang;
}

/** React hook: re-renders the component when the language changes */
export function useT() {
  useLang((s) => s.lang);
  return t;
}

/**
 * Translates text produced by the server (logs, chat, errors, summaries). Exact dictionary
 * entries first, then the pattern rules in ./server.ts; unknown text is shown as is.
 */
export function tx(text: string): string {
  if (!text || useLang.getState().lang !== 'vi') return text;
  if (VI[text]) return VI[text];
  for (const [re, fn] of SERVER_PATTERNS) {
    const m = re.exec(text);
    if (m) return fn(m);
  }
  return text;
}

/** Translates a label drawn on the game table, keeping UPPERCASE labels uppercase. */
export function ct(text: string): string {
  if (!text || useLang.getState().lang !== 'vi') return text;
  const out = canvasVi(text) ?? tx(text);
  return text === text.toUpperCase() && /[A-Z]/.test(text) ? out.toUpperCase() : out;
}

const locale = () => (useLang.getState().lang === 'vi' ? 'vi-VN' : undefined);
export const formatDate = (d: string | number | Date) => new Date(d).toLocaleDateString(locale());
export const formatDateTime = (d: string | number | Date) => new Date(d).toLocaleString(locale());

/** "1 card" / "3 cards" in English, a single form in Vietnamese */
export function plural(n: number, one: string, many: string, vars: Vars = {}) {
  return t(n === 1 ? one : many, { n, ...vars });
}
