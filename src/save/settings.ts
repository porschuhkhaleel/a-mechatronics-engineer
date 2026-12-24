import type { Quality } from '../render/stage';

export interface Settings { volume: number; muted: boolean; quality: Quality; reducedMotion: boolean; textScale: number; showFps: boolean; purring: boolean; /** No deadlines, and no extra pay for keeping them. */ relaxed: boolean }

const KEY = 'mechatronics.settings';

export function loadSettings(): Settings {
  const base: Settings = {
    volume: 0.7, muted: false, quality: 'medium', textScale: 1, showFps: false, purring: true, relaxed: false,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  try { return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return base; }
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private browsing: settings last for this visit */ }
}
