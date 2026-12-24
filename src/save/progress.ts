/** What the player has done so far. Kept in this browser, and in a file if they ask for one. */
export type Stars = [diagnosis: boolean, parts: boolean, safety: boolean];
export interface JobRecord { stars: Stars; plays: number; /** Fault ids of the last round, so a replay brings something else. */ faults?: string[] }
export interface Progress { jobs: Record<string, JobRecord>; pages: string[] }

const KEY = 'mechatronics.progress', GAME = 'A Mechatronics Engineer';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const freshProgress = (): Progress => ({ jobs: {}, pages: [] });

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const words = (x: unknown) => (Array.isArray(x) ? x.filter((w): w is string => typeof w === 'string') : []);

/** Takes only what makes sense from data that may be old, damaged or edited by hand. */
function clean(raw: unknown): Progress {
  const p = freshProgress();
  if (!isObject(raw)) return p;
  p.pages = [...new Set(words(raw.pages))];
  if (isObject(raw.jobs)) for (const [id, r] of Object.entries(raw.jobs)) {
    if (!isObject(r) || !Array.isArray(r.stars)) continue;
    p.jobs[id] = { stars: [0, 1, 2].map((i) => (r.stars as unknown[])[i] === true) as Stars, plays: typeof r.plays === 'number' && r.plays > 0 ? Math.floor(r.plays) : 1 };
    if (r.faults) p.jobs[id].faults = words(r.faults);
  }
  return p;
}

export function loadProgress(store: Store = localStorage): Progress {
  try { return clean(JSON.parse(store.getItem(KEY) ?? 'null')); } catch { return freshProgress(); }
}
/** False when the browser will not keep it. */
export function saveProgress(p: Progress, store: Store = localStorage): boolean {
  try { store.setItem(KEY, JSON.stringify(p)); return true; } catch { return false; }
}

export function recordJob(p: Progress, id: string, stars: Stars, faults?: string[]): Progress {
  const old = p.jobs[id];
  const record: JobRecord = { stars: stars.map((s, i) => s || !!old?.stars[i]) as Stars, plays: (old?.plays ?? 0) + 1 };
  if (faults) record.faults = faults;
  return { ...p, jobs: { ...p.jobs, [id]: record } };
}
/** Order is the career order. The first job is always open, the rest open one by one. */
export const isOpen = (p: Progress, order: string[], id: string) => { const i = order.indexOf(id); return i === 0 || !!p.jobs[id] || !!p.jobs[order[i - 1]]; };
export const nextJob = (p: Progress, order: string[]) => order.find((id) => !p.jobs[id]) ?? order[order.length - 1];
export const starCount = (p: Progress) => Object.values(p.jobs).reduce((n, j) => n + j.stars.filter(Boolean).length, 0);

export const exportSave = (progress: Progress, notes: string) => JSON.stringify({ game: GAME, version: 1, ...progress, notes }, null, 2);
/** Null when the text is not one of our save files. */
export function importSave(text: string): { progress: Progress; notes: string } | null {
  try {
    const raw: unknown = JSON.parse(text);
    if (!isObject(raw) || raw.game !== GAME) return null;
    return { progress: clean(raw), notes: typeof raw.notes === 'string' ? raw.notes : '' };
  } catch { return null; }
}
