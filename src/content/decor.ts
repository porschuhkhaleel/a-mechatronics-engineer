import type { Progress } from '../save/progress';

/** Only for looks. Nothing here helps with a job. */
export interface Decor { /** Place on the desk -> what stands there. */ places: Record<string, string>; mat: string; frame: string; lights: boolean }

/** Jobs with at least one star. Jobs that were solved for the player have none, and do not count. */
export const earned = (p: Progress) => Object.values(p.jobs).filter((j) => j.stars.some(Boolean)).length;

/** From how many earned jobs on: the picture half way through the Student rank, the desk after it. */
export const PICTURE_AT = 4, DESK_AT = 8, LIGHTS_AT = 16;

export const PLACES = [{ id: 'supply', name: 'On the power supply' }, { id: 'rack', name: 'On the parts rack' }, { id: 'lamp', name: 'Beside the lamp' }];

export interface Ornament { id: string; name: string; at: number; /** Bought in the tool shop, and where it likes to stand. */ shop?: true; home?: string }
export const ORNAMENTS: Ornament[] = [
  { id: 'cactus', name: 'Cactus', at: 8 }, { id: 'books', name: 'Stack of old books', at: 8 }, { id: 'globe', name: 'Snow globe', at: 11 },
  { id: 'trophy', name: 'Golden gear', at: 14 }, { id: 'lava', name: 'Lava lamp', at: 18 }, { id: 'tower', name: 'Signal tower', at: 22 },
  { id: 'duck', name: 'Rubber duck', at: 0, shop: true, home: 'rack' }, { id: 'robot', name: 'Tin robot', at: 0, shop: true, home: 'supply' },
];
/** base: the mat itself, worn: where everybody's elbows have been. */
export const MATS = [
  { id: 'green', name: 'Green', at: 0, base: '#2b4437', worn: 'rgba(43,68,55,0.4)' }, { id: 'navy', name: 'Navy blue', at: 8, base: '#27364d', worn: 'rgba(39,54,77,0.4)' },
  { id: 'oxblood', name: 'Dark red', at: 8, base: '#54292a', worn: 'rgba(84,41,42,0.4)' }, { id: 'grey', name: 'Graphite', at: 12, base: '#35363b', worn: 'rgba(53,54,59,0.4)' },
];
export const FRAMES = [{ id: 'wood', name: 'Wooden frame' }, { id: 'black', name: 'Thin black frame' }, { id: 'brass', name: 'Old brass frame' }, { id: 'tape', name: 'Just tape' }];

export const ornament = (id: string) => ORNAMENTS.find((o) => o.id === id);
export const usable = (id: string, jobs: number, owned: string[]) => { const o = ornament(id); return !!o && (o.shop ? owned.includes(id) : jobs >= o.at); };

/** Stands something in a place. Whatever was there goes, and nothing can be in two places. */
export function place(d: Decor, where: string, what: string | null): Decor {
  const places = Object.fromEntries(Object.entries(d.places).filter(([p, o]) => p !== where && o !== what));
  if (what) places[where] = what;
  return { ...d, places };
}
export const onDesk = (d: Decor, what: string) => Object.values(d.places).includes(what);
export const takeAway = (d: Decor, what: string): Decor => { const at = Object.keys(d.places).find((p) => d.places[p] === what); return at ? place(d, at, null) : d; };
/** Finds a place for something: its own, the next free one, or its own after all. */
export function putOut(d: Decor, what: string): Decor {
  if (onDesk(d, what)) return d;
  const home = ornament(what)?.home ?? PLACES[0].id;
  return place(d, [home, ...PLACES.map((p) => p.id)].find((p) => !d.places[p]) ?? home, what);
}
