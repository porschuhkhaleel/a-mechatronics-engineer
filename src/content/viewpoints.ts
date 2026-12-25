/**
 * Where you can stand in the factory. The cabinet's plate is the ground of the simulation, stood up:
 * x runs to the right, z runs down the wall, and y comes out of the wall towards you.
 */
export type PlaceId = 'hall' | 'panel' | 'plc' | 'motor' | 'drive' | 'air';
export interface Viewpoint {
  id: PlaceId; name: string;
  /** What you look at: x, height out of the wall, z. */
  at: [number, number, number];
  /** How far you stand away from it, and how much lower than it your eyes are. */
  distance: number; below: number;
  /** Where its sign hangs when you stand further back. */
  sign: [number, number, number];
}
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }
/** The mounting plate in the cabinet, and the small one for the air. */
export const PLATE: Bounds = { minX: -9.4, maxX: 6.8, minZ: -5.7, maxZ: 5.7 };
export const AIR_PLATE: Bounds = { minX: 34.2, maxX: 40.2, minZ: -4.2, maxZ: 6.4 };
/** Height of the floor and of the wall behind everything, in the same directions. */
export const FLOOR = 9.6, WALL = -3.4;

export type Region = 'panel' | 'machine' | 'air';
export const regionAt = (x: number): Region => (x < 9 ? 'panel' : x < 33.8 ? 'machine' : 'air');

interface Placed { x: number; z: number; spec: { kind: string } }
/** Every place worth standing at for these parts, the whole hall first. */
export function viewpoints(parts: Placed[]): Viewpoint[] {
  const has = (kind: string) => parts.find((p) => p.spec.kind === kind), far = !!has('press') || !!has('air');
  const right = far ? 48 : 33.5, left = -11.5, middle = (left + right) / 2;
  const all: Viewpoint[] = [
    { id: 'hall', name: 'The whole machine', at: [middle, 0, far ? -2.6 : 0.4], distance: Math.max(31, (right - left) / 1.42), below: -1.5, sign: [middle, 0, 0] },
    { id: 'panel', name: 'Control panel', at: [1.9, 0, -1.75], distance: 18.4, below: 0.6, sign: [-1.4, 1, -6.6] },
  ];
  const plc = has('plc'); if (plc) all.push({ id: 'plc', name: 'PLC', at: [plc.x + 1.3, 0.3, plc.z - 0.3], distance: 9.6, below: 0.6, sign: [plc.x, 1.2, plc.z + 2.6] });
  const motor = has('motor3');
  if (motor) all.push({ id: 'motor', name: 'Motor', at: [motor.x - 3.1, 0.6, motor.z + 1.1], distance: 9.4, below: -0.6, sign: [motor.x - 4.3, 1.5, motor.z - 0.6] },
    { id: 'drive', name: 'Belt and bearing', at: [motor.x + 1.1, 0.6, motor.z + 0.5], distance: 13.6, below: -1.2, sign: [motor.x + 0.8, 2, motor.z - 1.9] });
  if (far) all.push({ id: 'air', name: 'Air and press', at: [43.2, 0.3, 1.6], distance: 19, below: 0, sign: [40.6, 1.5, -5.4] });
  return all;
}

/** The place from which you can work on something at x, z. near: where you stand now, kept if it will do. */
export function placeFor(x: number, kind: string, near: PlaceId): PlaceId {
  const region = regionAt(x);
  if (region === 'air') return 'air';
  if (region === 'machine') return near === 'drive' ? 'drive' : 'motor';
  return near === 'plc' && kind === 'plc' ? 'plc' : 'panel';
}

type V3 = [number, number, number];
/** Eye position for a place. */
export const eyeOf = (v: Viewpoint): V3 => [v.at[0], v.at[1] + v.distance, v.at[2] + v.below];
/** Where a point is on the screen, -1 to 1 both ways, for a picture as wide as tall times aspect. */
export function onScreen(v: Viewpoint, p: V3, aspect = 16 / 9): [number, number] {
  const e = eyeOf(v), len = Math.hypot(v.distance, v.below), f = [0, -v.distance / len, -v.below / len], up = [0, v.below / len, -v.distance / len];
  const d = p.map((q, i) => q - e[i]), depth = d[1] * f[1] + d[2] * f[2], tan = Math.tan((22 * Math.PI) / 180) * Math.max(1, 1.72 / aspect);
  return [d[0] / depth / tan / aspect, (d[1] * up[1] + d[2] * up[2]) / depth / tan];
}
