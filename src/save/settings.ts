import type { Quality } from '../render/stage';
import { cleanKeys, type Keys } from '../ui/keys';

export interface Settings { volume: number; muted: boolean; quality: Quality; reducedMotion: boolean; textScale: number; showFps: boolean; /** How loud Mozi purrs, 0 to 1. */ purring: number; /** No deadlines, and no extra pay for keeping them. */ relaxed: boolean; /** The player's own keys, or null while they have not chosen any. */ keys: Keys | null }

const KEY = 'mechatronics.settings';

export function loadSettings(): Settings {
  const base: Settings = {
    volume: 0.7, muted: false, quality: 'medium', textScale: 1, showFps: false, purring: 0.5, relaxed: false, keys: null,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
  try {
    const s = { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    if (typeof s.purring !== 'number') s.purring = s.purring ? base.purring : 0; // it used to be on or off
    s.keys = cleanKeys(s.keys);
    return s;
  } catch { return base; }
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private browsing: settings last for this visit */ }
}
