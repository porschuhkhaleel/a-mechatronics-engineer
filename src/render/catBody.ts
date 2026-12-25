import * as THREE from 'three';
import { Clay, type Part, type Repaint, type V3 } from './clay';
import { PAINT } from './look';

const { catCoat: coat, catDark: dark, catWhite: white } = PAINT;
const soft = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
const stripe = new THREE.Color(dark.colour), chalk = new THREE.Color(white.colour);
/** Soft tabby bands, only on the grey parts. */
export const tabby = (colour: THREE.Color, band: number, amount: number) => {
  if (colour.r > 0.25) return; // white fur
  colour.lerp(stripe, soft(Math.sin(band), 0.1, 0.9) * amount);
};

/** Where her neck ends and her head begins, sitting and stretched out. */
export const HEAD = { sit: [0, 2.02, 0.2] as V3, bow: [0, 0.6, 1.16] as V3 };
const between = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** The same three rhythms for everything on her: the paws walk out first, then the rump goes up, and the tail comes last. */
const chest = (u: number) => soft(u, 0.05, 0.8), rump = (u: number) => soft(u, 0.2, 0.95), tail = (u: number) => soft(u, 0.3, 1);
export const headAt = (u: number): V3 => between(HEAD.sit, HEAD.bow, chest(u));

/**
 * Her body as lumps of clay. u = 0 is how she always sits, u = 1 is a cat's long stretch: front legs flat out ahead,
 * chest on the desk, rump and tail high. Every lump exists in both, so any point on her fur can follow it across.
 */
export function bodyAt(u: number, tip: boolean): Part[] {
  const out: Part[] = [], c = chest(u), h = rump(u), w = tail(u);
  const ball = (t: number, finish: Part['finish'], sit: [V3, V3, V3?], bow: [V3, V3, V3?], blend: number) =>
    out.push({ kind: 'ball', p: between(sit[0], bow[0], t), r: between(sit[1], bow[1], t), rot: between(sit[2] ?? [0, 0, 0], bow[2] ?? [0, 0, 0], t), finish, blend });
  /** a and b may keep different time: a thigh starts at the hip and ends at a paw that is still on the desk. */
  const limb = (ta: number, tb: number, finish: Part['finish'], sit: [V3, V3, number, number], bow: [V3, V3, number, number], blend: number) =>
    out.push({ kind: 'limb', a: between(sit[0], bow[0], ta), b: between(sit[1], bow[1], tb), ra: mix(sit[2], bow[2], ta), rb: mix(sit[3], bow[3], tb), finish, blend });
  const both = (run: (s: number) => void) => { run(-1); run(1); };

  ball(h, coat, [[0, 0.62, -0.32], [0.72, 0.64, 0.76]], [[0, 1.42, -0.86], [0.46, 0.46, 0.54], [0.35, 0, 0]], 0.08);
  limb(h, c, coat, [[0, 0.85, -0.24], [0, 1.78, 0.1], 0.56, 0.37], [[0, 1.36, -0.7], [0, 0.66, 0.56], 0.38, 0.35], 0.2);
  ball(c, coat, [[0, 1.2, 0], [0.34, 0.34, 0.3]], [[0, 0.6, 0.62], [0.39, 0.4, 0.5], [0.25, 0, 0]], 0.16);
  both((s) => ball(h, coat, [[s * 0.52, 0.48, 0.02], [0.29, 0.46, 0.5], [0, 0, -s * 0.12]], [[s * 0.29, 1.17, -0.9], [0.25, 0.46, 0.36], [-0.12, 0, 0]], 0.1));
  // each hind paw takes its own little step
  both((s) => {
    const t = s < 0 ? soft(u, 0.2, 0.6) : soft(u, 0.5, 0.9), up = Math.sin(t * Math.PI) * 0.16;
    const knee: [V3, V3] = [[s * 0.5, 0.42, 0.12], [s * 0.3, 0.86, -0.72]], hock: [V3, V3] = [[s * 0.5, 0.24, -0.1], [s * 0.3, 0.44, -1.08]], ankle: [V3, V3] = [[s * 0.5, 0.14, 0.28], [s * 0.3, 0.13 + up, -0.92]];
    limb(h, h, coat, [knee[0], hock[0], 0.12, 0.1], [knee[1], hock[1], 0.2, 0.125], 0.1);
    limb(h, t, coat, [hock[0], ankle[0], 0.1, 0.08], [hock[1], ankle[1], 0.12, 0.105], 0.06);
    ball(t, coat, [[s * 0.5, 0.1, 0.42], [0.15, 0.1, 0.26]], [[s * 0.3, 0.095 + up, -0.8], [0.14, 0.095, 0.22]], 0.05);
  });
  limb(c, c, coat, [[0, 1.75, 0.1], [0, 2.15, 0.16], 0.37, 0.33], [[0, 0.72, 0.66], [0, 0.88, 1.1], 0.38, 0.31], 0.12);
  // front legs: the paws go one after the other
  const reach = (s: number) => (s < 0 ? soft(u, 0, 0.42) : soft(u, 0.32, 0.74)), lift = (s: number) => Math.sin(reach(s) * Math.PI) * 0.22;
  both((s) => limb(c, (c + reach(s)) / 2, coat, [[s * 0.24, 1.35, 0.12], [s * 0.25, 0.8, 0.3], 0.24, 0.2], [[s * 0.28, 0.62, 0.72], [s * 0.29, 0.2, 1.06], 0.24, 0.165], 0.1));
  // white bib and stockings
  ball(c, white, [[0, 1.42, 0.32], [0.29, 0.52, 0.22], [-0.16, 0, 0]], [[0, 0.4, 0.86], [0.25, 0.24, 0.34]], 0.07);
  ball(c, white, [[0, 1.83, 0.33], [0.23, 0.26, 0.17]], [[0, 0.62, 1.18], [0.2, 0.22, 0.18]], 0.06);
  both((s) => limb((c + reach(s)) / 2, reach(s), white, [[s * 0.19, 0.98, 0.38], [s * 0.185, 0.16, 0.56], 0.17, 0.12], [[s * 0.285, 0.17, 1.12], [s * 0.25, 0.125 + lift(s), 1.76], 0.15, 0.115], 0.05));
  both((s) => ball(reach(s), white, [[s * 0.19, 0.1, 0.66], [0.145, 0.1, 0.2]], [[s * 0.25, 0.095 + lift(s), 1.88], [0.15, 0.095, 0.21]], 0.04));
  // tail: round her right side, or up in the air with a hook at the end
  const path: [V3, V3, number][] = [
    [[0.1, 0.18, -0.95], [0, 1.6, -1.2], 0.17], [[0.62, 0.16, -0.62], [0, 1.98, -1.42], 0.155], [[0.82, 0.15, 0.1], [0, 2.4, -1.66], 0.145],
    [[0.5, 0.17, 0.72], [0, 2.76, -1.98], 0.135], [[0.2, 0.17, 0.86], [0, 2.84, -2.28], 0.125], [[-0.06, 0.2, 0.84], [0, 2.62, -2.5], 0.07]];
  for (let i = 0; i < (tip ? 5 : 3); i++) {
    const [a, b] = [path[i], path[i + 1]], thin = (r: number) => mix(r, r * 0.86, w);
    out.push({ kind: 'limb', a: between(a[0], a[1], w), b: between(b[0], b[1], w), ra: thin(a[2]), rb: thin(b[2]), finish: i === 4 ? dark : coat, blend: 0.08 });
  }
  for (const [x, y, dx] of [[-0.12, 1.66, -0.05], [0.1, 1.62, 0.05], [-0.02, 1.5, 0.01], [-0.1, 1.32, -0.04], [0.1, 1.28, 0.03], [0, 1.12, 0]]) // chest tufts
    limb(c, c, white, [[x, y, 0.45], [x + dx, y - 0.2, 0.55], 0.075, 0.012], [[x, 0.42, 0.95], [x + dx, 0.3, 1.02], 0.05, 0.012], 0.05);
  return out;
}

/** Fur of the sitting cat. */
export const sitFur: Repaint = (p, colour) => {
  if (p.z > 0.3 && p.y > 0.85 && p.y < 1.95) colour.lerp(chalk, 1 - soft(Math.abs(p.x), 0.17, 0.25)); // one clean bib
  tabby(colour, p.y * 9 + Math.abs(p.x) * 5 - p.z * 3 + Math.sin(p.z * 6) * 0.6, 0.75);
  if (p.y < 0.16 && p.z > 0.74) for (const x of [-0.245, -0.19, -0.135, 0.135, 0.19, 0.245]) colour.multiplyScalar(1 - 0.4 * Math.max(0, 1 - Math.abs(p.x - x) / 0.016)); // toes
};
/** The same fur stretched out: bands across the back, rings on the legs and the tail. */
const bowFur: Repaint = (p, colour) => {
  if (p.z < -1.12 && p.y > 1.45) tabby(colour, (p.y - p.z) * 11, 0.85);
  else if (p.y < 0.95 && p.z < -0.5) tabby(colour, p.y * 15, 0.7);
  else tabby(colour, p.z * 9 + Math.abs(p.x) * 4 + Math.sin(p.y * 6) * 0.7, 0.75);
  if (p.y < 0.17 && p.z > 1.96) for (const x of [-0.31, -0.25, -0.19, 0.19, 0.25, 0.31]) colour.multiplyScalar(1 - 0.4 * Math.max(0, 1 - Math.abs(p.x - x) / 0.018));
};

/** How a point follows a lump from one pose to the next. */
function follow(from: Part, to: Part): (p: THREE.Vector3, out: THREE.Vector3) => void {
  if (from.kind === 'ball' && to.kind === 'ball') {
    const m = new THREE.Matrix4().compose(vec(to.p), quat(to.rot), new THREE.Vector3(to.r[0] / from.r[0], to.r[1] / from.r[1], to.r[2] / from.r[2])).multiply(new THREE.Matrix4().compose(vec(from.p), quat(from.rot), new THREE.Vector3(1, 1, 1)).invert());
    return (p, out) => { out.copy(p).applyMatrix4(m); };
  }
  if (from.kind !== 'limb' || to.kind !== 'limb') return (p, out) => { out.copy(p); };
  const a = vec(from.a), d = vec(from.b).sub(a), a2 = vec(to.a), d2 = vec(to.b).sub(a2), long = d.lengthSq(), turn = new THREE.Quaternion().setFromUnitVectors(d.clone().normalize(), d2.clone().normalize());
  return (p, out) => {
    const t = THREE.MathUtils.clamp(out.copy(p).sub(a).dot(d) / long, 0, 1);
    out.addScaledVector(d, -t).applyQuaternion(turn).multiplyScalar(mix(to.ra, to.rb, t) / mix(from.ra, from.rb, t)).add(a2).addScaledVector(d2, t);
  };
}
const vec = (v: V3) => new THREE.Vector3(...v), quat = (r: V3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));

const FRAMES = 11;
/**
 * The skin of the whole movement. The mesh is made in the stretched pose, where all limbs stand free, and every point is
 * then led back to the sitting pose lump by lump and laid onto the surface again. That takes a while, so it is done a
 * little at a time, long before she first gets up.
 */
export class StretchSkin {
  readonly geometry: THREE.BufferGeometry;
  /** Points and normals, sitting first. */
  readonly places: Float32Array[] = [];
  readonly normals: Float32Array[] = [];
  private furs: [Float32Array, Float32Array];
  private work: Generator<void>;
  done = false;

  constructor(cell = 0.06) {
    const clay = Clay.of(bodyAt(1, true));
    this.geometry = clay.geometry(cell, bowFur);
    const { position, normal, color } = this.geometry.attributes;
    for (let f = 0; f <= FRAMES; f++) { this.places.push(new Float32Array(position.array)); this.normals.push(new Float32Array(normal.array)); }
    this.furs = [new Float32Array(color.array), new Float32Array(color.array)];
    this.work = this.bake(cell);
  }

  /** Works for about this many milliseconds. */
  prepare(ms = Infinity) {
    const end = performance.now() + ms;
    while (!this.done && performance.now() < end) this.done = !!this.work.next().done;
  }

  private *bake(cell: number): Generator<void> {
    // Seams share a place, so each place is worked out once.
    const first = this.places[FRAMES], count = first.length / 3, same = new Map<string, number>(), twin = new Int32Array(count);
    for (let i = 0; i < count; i++) { const k = `${first[i * 3].toFixed(4)},${first[i * 3 + 1].toFixed(4)},${first[i * 3 + 2].toFixed(4)}`; const s = same.get(k); twin[i] = s ?? i; if (s === undefined) same.set(k, i); }
    const p = new THREE.Vector3(), q = new THREE.Vector3(), sum = new THREE.Vector3(), n = new THREE.Vector3(), colour = new THREE.Color(), e = cell * 0.35;
    const slope = (c: Clay, at: THREE.Vector3) => n.set(c.distance(at.x + e, at.y, at.z) - c.distance(at.x - e, at.y, at.z), c.distance(at.x, at.y + e, at.z) - c.distance(at.x, at.y - e, at.z), c.distance(at.x, at.y, at.z + e) - c.distance(at.x, at.y, at.z - e)).normalize();
    for (let f = FRAMES - 1; f >= 0; f--) {
      const from = bodyAt((f + 1) / FRAMES, true), to = bodyAt(f / FRAMES, true), was = from.map((x) => Clay.of([x])), moves = from.map((x, k) => follow(x, to[k])), clay = Clay.of(to), old = this.places[f + 1], now = this.places[f], normals = this.normals[f];
      for (let i = 0; i < count; i++) {
        const o = twin[i] * 3;
        if (twin[i] === i) {
          p.fromArray(old, o); sum.set(0, 0, 0); let total = 0;
          for (let k = 0; k < was.length; k++) { const w = Math.exp(-Math.max(0, was[k].distance(p.x, p.y, p.z)) / 0.05); if (w > 0.01) { moves[k](p, q); sum.addScaledVector(q, w); total += w; } }
          if (total > 0) p.copy(sum).divideScalar(total);
          for (let k = 0; k < 2; k++) p.addScaledVector(slope(clay, p), -THREE.MathUtils.clamp(clay.distance(p.x, p.y, p.z), -0.1, 0.1));
          slope(clay, p);
        } else { p.fromArray(now, o); n.fromArray(normals, o); }
        p.toArray(now, i * 3); n.toArray(normals, i * 3);
        if (f === 0) { colour.set(0); clay.tint(p, colour); sitFur(p, colour); colour.toArray(this.furs[0], i * 3); }
        if (i % 24 === 0) yield;
      }
    }
  }

  /** u from 0, sitting, to 1, stretched out. */
  show(u: number) {
    const at = THREE.MathUtils.clamp(u, 0, 1) * FRAMES, f = Math.min(FRAMES - 1, Math.floor(at)), t = at - f, { position, normal, smoothNormal, color } = this.geometry.attributes;
    const blend = (a: Float32Array, b: Float32Array, s: number, out: ArrayLike<number>) => { const o = out as Float32Array; for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * s; };
    blend(this.places[f], this.places[f + 1], t, position.array); blend(this.normals[f], this.normals[f + 1], t, normal.array); blend(this.furs[0], this.furs[1], soft(u, 0.1, 0.9), color.array);
    if (smoothNormal !== normal) (smoothNormal.array as Float32Array).set(normal.array as Float32Array);
    for (const a of [position, normal, smoothNormal, color]) a.needsUpdate = true;
  }
}
