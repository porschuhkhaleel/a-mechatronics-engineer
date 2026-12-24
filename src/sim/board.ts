import type { PartSpec } from './parts';

/**
 * The breadboard: where its holes are and which ones are joined inside. Pure geometry and names.
 * Holes are terminals called "bb.c5" (row c, column 5) or "bb.T+5" (top plus rail, column 5).
 */
export const BOARD = {
  /** Centre on the desk, height of its top, and hole spacing, in desk units. */
  x: 1.55, z: 0.95, top: 0.35, dx: 0.34, dz: 0.31,
  cols: 17,
  halfW: 3.12, halfD: 2.62,
};
/** Rows from the back of the desk to the front, and their distance in rows from the first. */
export const ROWS = ['T+', 'T-', 'j', 'i', 'h', 'g', 'f', 'e', 'd', 'c', 'b', 'a', 'B+', 'B-'];
const ROW_AT = [0, 1, 2.6, 3.6, 4.6, 5.6, 6.6, 8.4, 9.4, 10.4, 11.4, 12.4, 14, 15];

export const isHole = (terminal: string) => terminal.startsWith('bb.');

function parse(hole: string): { row: string; col: number } | null {
  const m = /^bb\.([TB][+-]|[a-j])(\d+)$/.exec(hole);
  const col = m ? Number(m[2]) : 0;
  return m && col >= 1 && col <= BOARD.cols ? { row: m[1], col } : null;
}
export const isRealHole = (terminal: string) => parse(terminal) !== null;
export const isRail = (hole: string) => /^bb\.[TB]/.test(hole);

export function holeAt(hole: string): { x: number; z: number } {
  const { row, col } = parse(hole)!;
  return { x: BOARD.x + (col - (BOARD.cols + 1) / 2) * BOARD.dx, z: BOARD.z + (ROW_AT[ROWS.indexOf(row)] - 7.5) * BOARD.dz };
}

/** Name of the metal strip under a hole. Holes with the same strip are one piece of metal. */
export function strip(hole: string): string {
  const { row, col } = parse(hole)!;
  return row.length === 2 ? `bb:${row}` : `bb:${col}${row >= 'f' ? 'fj' : 'ae'}`;
}
const byStrip = new Map<string, string[]>();
for (const row of ROWS) for (let col = 1; col <= BOARD.cols; col++) {
  const h = `bb.${row}${col}`;
  byStrip.set(strip(h), [...(byStrip.get(strip(h)) ?? []), h]);
}
/** Every hole joined to this one, itself included. */
export const stripHoles = (hole: string): string[] => byStrip.get(strip(hole))!;
export const ALL_HOLES = [...byStrip.values()].flat();

const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const overBoard = (x: number, z: number, margin = 0) => Math.abs(x - BOARD.x) < BOARD.halfW + margin && Math.abs(z - BOARD.z) < BOARD.halfD + margin;

export function nearestHole(x: number, z: number): string | null {
  if (!overBoard(x, z)) return null;
  const col = Math.max(1, Math.min(BOARD.cols, Math.round((x - BOARD.x) / BOARD.dx + (BOARD.cols + 1) / 2)));
  const at = (z - BOARD.z) / BOARD.dz + 7.5;
  const row = ROWS.reduce((best, r, i) => (Math.abs(ROW_AT[i] - at) < Math.abs(ROW_AT[ROWS.indexOf(best)] - at) ? r : best));
  return `bb.${row}${col}`;
}

export function holeName(hole: string): string {
  const { row, col } = parse(hole)!;
  if (row.length === 2) return `${row[0] === 'T' ? 'Top' : 'Bottom'} ${row[1] === '+' ? 'plus' : 'minus'} rail, joined all the way along`;
  return `Hole ${row}${col}, joined to ${row >= 'f' ? `f${col} to j${col}` : `a${col} to e${col}`}`;
}

/** How far apart the legs of a part can be bent, in desk units. */
const LEGS: Partial<Record<PartSpec['kind'], { usual: number; min: number; max: number }>> = {
  resistor: { usual: 4 * BOARD.dx, min: 1.0, max: 2.1 },
  led: { usual: BOARD.dx, min: 0.3, max: 0.62 },
};
/** Eighth turns to the direction from the first leg to the second, for the four ways a part can sit on the board. */
const WAY = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export interface Seat { holes: [string, string]; x: number; z: number; rot: number }

export function seatFrom(holes: [string, string]): Seat {
  const a = holeAt(holes[0]), b = holeAt(holes[1]);
  const way = Math.abs(b.x - a.x) > Math.abs(b.z - a.z) ? (b.x > a.x ? 0 : 2) : b.z > a.z ? 1 : 3;
  return { holes, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rot: way * 2 };
}

/** The two free holes a part dropped here would go into, or null if there is no room or it does not plug in. */
export function seatOn(kind: PartSpec['kind'], x: number, z: number, rot: number, taken: Set<string>): Seat | null {
  const legs = LEGS[kind];
  if (!legs || !overBoard(x, z, 0.1)) return null;
  const [ux, uz] = WAY[((Math.round(rot / 2) % 4) + 4) % 4];
  const want1 = { x: x - (ux * legs.usual) / 2, z: z - (uz * legs.usual) / 2 }, want2 = { x: x + (ux * legs.usual) / 2, z: z + (uz * legs.usual) / 2 };
  const free = ALL_HOLES.filter((h) => !taken.has(h)).map((h) => ({ h, ...holeAt(h) }));
  let best: Seat | null = null, bestScore = Infinity;
  for (const p of free) {
    const d1 = apart(p, want1);
    if (d1 > 1.1) continue;
    for (const q of free) {
      if (Math.abs(uz ? q.x - p.x : q.z - p.z) > 1e-6) continue;
      const span = (q.x - p.x) * ux + (q.z - p.z) * uz;
      const score = d1 ** 2 + apart(q, want2) ** 2;
      if (span < legs.min || span > legs.max || score >= bestScore) continue;
      bestScore = score;
      best = seatFrom([p.h, q.h]);
    }
  }
  return best;
}
