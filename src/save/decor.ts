import { FRAMES, MATS, PLACES, ornament, place, putOut, type Decor } from '../content/decor';

const KEY = 'mechatronics.decor', PICTURE = 'mechatronics.picture';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const freshDecor = (): Decor => ({ places: {}, mat: MATS[0].id, frame: FRAMES[0].id, lights: false });

/** Takes only what makes sense from data that may be old or damaged. */
export function cleanDecor(raw: unknown): Decor {
  let d = freshDecor();
  if (typeof raw !== 'object' || raw === null) return d;
  const r = raw as Record<string, unknown>;
  if (typeof r.places === 'object' && r.places) for (const [where, what] of Object.entries(r.places)) if (typeof what === 'string' && ornament(what) && PLACES.some((p) => p.id === where)) d = place(d, where, what);
  if (MATS.some((m) => m.id === r.mat)) d.mat = r.mat as string;
  if (FRAMES.some((f) => f.id === r.frame)) d.frame = r.frame as string;
  d.lights = r.lights === true;
  return d;
}
/** using: things from the shop that stood on the desk before there were places to choose from. */
export function loadDecor(using: string[], store: Store = localStorage): Decor {
  try {
    const text = store.getItem(KEY);
    return text === null ? using.filter((id) => ornament(id)).reduce(putOut, freshDecor()) : cleanDecor(JSON.parse(text));
  } catch { return freshDecor(); }
}
export function saveDecor(d: Decor, store: Store = localStorage): boolean {
  try { store.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; }
}

/** The picture on the wall stays in this browser. It is never sent anywhere, and it is not part of the save file. */
export function loadPicture(store: Store = localStorage): string | null {
  try { const p = store.getItem(PICTURE); return p?.startsWith('data:image/') ? p : null; } catch { return null; }
}
/** False when it does not fit into this browser's storage. */
export function savePicture(picture: string | null, store: Store = localStorage): boolean {
  try { if (picture) store.setItem(PICTURE, picture); else store.removeItem(PICTURE); return true; } catch { return false; }
}
