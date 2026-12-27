import type { Decor } from '../content/decor';
import { cleanDecor } from './decor';

/** What the player has done so far. Kept in this browser, and in a file if they ask for one. */
export type Stars = [diagnosis: boolean, parts: boolean, safety: boolean];
export interface JobRecord { stars: Stars; plays: number; /** Fault ids of the last round, so a replay brings something else. */ faults?: string[] }
export interface Progress {
  jobs: Record<string, JobRecord>; pages: string[];
  /** Euros, things bought, and those in use. */
  money: number; owned: string[]; using: string[];
  /** Jobs opened early, by skipping what comes before them. */
  opened: string[];
  /** Finished tutorials. */
  lessons: string[];
  /** Night shifts: how many, how many in a row before the lorry left, and the longest such run. */
  nights: { worked: number; run: number; best: number };
}

const KEY = 'mechatronics.progress', GAME = 'A Mechatronics Engineer';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const freshProgress = (): Progress => ({ jobs: {}, pages: [], money: 0, owned: [], using: [], opened: [], lessons: [], nights: { worked: 0, run: 0, best: 0 } });

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const words = (x: unknown) => (Array.isArray(x) ? x.filter((w): w is string => typeof w === 'string') : []);

/** Takes only what makes sense from data that may be old, damaged or edited by hand. */
function clean(raw: unknown): Progress {
  const p = freshProgress();
  if (!isObject(raw)) return p;
  for (const k of ['pages', 'owned', 'using', 'opened', 'lessons'] as const) p[k] = [...new Set(words(raw[k]))];
  p.using = p.using.filter((id) => p.owned.includes(id));
  if (typeof raw.money === 'number' && raw.money > 0 && Number.isFinite(raw.money)) p.money = Math.floor(raw.money);
  // The tin robot is not for sale any more: Antar moved in, and he costs nothing. Here is what it cost.
  if (p.owned.includes('robot')) { p.owned = p.owned.filter((id) => id !== 'robot'); p.using = p.using.filter((id) => id !== 'robot'); p.money += 35; }
  if (isObject(raw.nights)) for (const k of ['worked', 'run', 'best'] as const) { const n = raw.nights[k]; if (typeof n === 'number' && n > 0 && Number.isFinite(n)) p.nights[k] = Math.floor(n); }
  if (isObject(raw.jobs)) for (const [id, r] of Object.entries(raw.jobs)) {
    if (!isObject(r) || !Array.isArray(r.stars)) continue;
    p.jobs[id] = { stars: [0, 1, 2].map((i) => (r.stars as unknown[])[i] === true) as Stars, plays: typeof r.plays === 'number' && r.plays > 0 ? Math.floor(r.plays) : 1 };
    if (r.faults) p.jobs[id].faults = words(r.faults);
  }
  return p;
}

/** A save that cannot be read is put aside under a name of its own, because the game soon saves over the old one. */
export function loadProgress(store: Store = localStorage): Progress {
  let text: string | null = null;
  try {
    text = store.getItem(KEY);
    if (text === null) return freshProgress();
    const raw: unknown = JSON.parse(text);
    if (isObject(raw)) return clean(raw);
  } catch { /* not readable: put aside below */ }
  if (text !== null) try { store.setItem(`${KEY}.damaged`, text); } catch { /* no room for a copy */ }
  return freshProgress();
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
/** held: everything ran before the lorry left. */
export function recordNight(p: Progress, held: boolean): Progress {
  const run = held ? p.nights.run + 1 : 0;
  return { ...p, nights: { worked: p.nights.worked + 1, run, best: Math.max(p.nights.best, run) } };
}
/** Order is the career order. The first job is always open, the rest open one by one. */
export const isOpen = (p: Progress, order: string[], id: string) => { const i = order.indexOf(id); return i === 0 || !!p.jobs[id] || p.opened.includes(id) || !!p.jobs[order[i - 1]]; };
/** The first unfinished job, counting from the last place that was opened early. */
export const nextJob = (p: Progress, order: string[]) => {
  const from = Math.max(0, ...p.opened.map((id) => order.indexOf(id)));
  return order.slice(from).find((id) => !p.jobs[id]) ?? order.find((id) => !p.jobs[id]) ?? order[order.length - 1];
};
/** The tutorial a new player still has to do before the first job, or null. */
export const dueLesson = (p: Progress) => (Object.keys(p.jobs).length ? null : ['volts', 'amps'].find((id) => !p.lessons.includes(id)) ?? null);
/** Opens a job without finishing the ones before it. */
export const openEarly = (p: Progress, id: string): Progress => (p.opened.includes(id) ? p : { ...p, opened: [...p.opened, id] });

/** Buys something, or leaves everything as it is when it is owned already or too dear. New things are put to use at once. promised: money that belongs to somebody else already. */
export function buy(p: Progress, item: { id: string; price: number; kind: string }, all: { id: string; kind: string }[], promised = 0): Progress {
  if (p.owned.includes(item.id) || p.money - promised < item.price) return p;
  return use({ ...p, money: p.money - item.price, owned: [...p.owned, item.id] }, item, all, true);
}
/** What a used thing still brings. */
export const resale = (price: number) => Math.floor(price / 2);
export function sell(p: Progress, item: { id: string; price: number }): Progress {
  if (!p.owned.includes(item.id)) return p;
  const rest = (list: string[]) => list.filter((id) => id !== item.id);
  return { ...p, money: p.money + resale(item.price), owned: rest(p.owned), using: rest(p.using) };
}
/** Puts something you own to use or away. Only one pair of gloves fits. */
export function use(p: Progress, item: { id: string; kind: string }, all: { id: string; kind: string }[], on: boolean): Progress {
  if (!p.owned.includes(item.id)) return p;
  const rivals = on && item.kind === 'gloves' ? all.filter((g) => g.kind === 'gloves').map((g) => g.id) : [item.id];
  return { ...p, using: [...p.using.filter((id) => !rivals.includes(id)), ...(on ? [item.id] : [])] };
}
export const starCount = (p: Progress) => Object.values(p.jobs).reduce((n, j) => n + j.stars.filter(Boolean).length, 0);

export const exportSave = (progress: Progress, notes: string, decor?: Decor) => JSON.stringify({ game: GAME, version: 1, ...progress, notes, decor }, null, 2);
/** Null when the text is not one of our save files. */
export function importSave(text: string): { progress: Progress; notes: string; decor: Decor | null } | null {
  try {
    const raw: unknown = JSON.parse(text);
    if (!isObject(raw) || raw.game !== GAME) return null;
    return { progress: clean(raw), notes: typeof raw.notes === 'string' ? raw.notes : '', decor: isObject(raw.decor) ? cleanDecor(raw.decor) : null };
  } catch { return null; }
}
