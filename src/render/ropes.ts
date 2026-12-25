import * as THREE from 'three';
import { PAINT, SIGNAL, solid, solidMaterial, type Surface } from './look';
import { Sculpt, dress, plainAttributes, setHot } from './sculpt';

const POINTS = 13;
const SMOOTH = 2; // curve samples between simulated points
const RINGS = (POINTS - 1) * SMOOTH + 1;
const SIDES = 6;
const STEP = 1 / 60;

const tmp = { a: new THREE.Vector3(), t: new THREE.Vector3(), n: new THREE.Vector3(), b: new THREE.Vector3() };

/** Solid things cables drape over instead of passing through: centre, turn, half sizes, height. */
export interface Block { x: number; z: number; turn: number; hx: number; hz: number; h: number }
export const blocks: Block[] = [];

/** Moves a point to the nearest outside face of any block it is in. */
export function pushOut(p: THREE.Vector3, pad: number) {
  for (const b of blocks) {
    if (p.y > b.h + pad) continue;
    const c = Math.cos(b.turn), s = Math.sin(b.turn), dx = p.x - b.x, dz = p.z - b.z;
    let u = dx * c - dz * s, w = dx * s + dz * c;
    const du = b.hx + pad - Math.abs(u), dw = b.hz + pad - Math.abs(w), dy = b.h + pad - p.y;
    if (du <= 0 || dw <= 0) continue;
    if (dy <= du && dy <= dw) { p.y += dy; continue; }
    if (dw <= du) w += dw * (w < 0 ? -1 : 1); else u += du * (u < 0 ? -1 : 1);
    p.x = b.x + u * c + w * s; p.z = b.z - u * s + w * c;
  }
}

/** A hanging cable: a short chain of points under gravity, pinned at both ends, that can lie on the desk. */
export class Rope {
  readonly mesh: THREE.Mesh;
  readonly points: THREE.Vector3[] = [];
  private old: THREE.Vector3[] = [];
  private centres = Array.from({ length: RINGS }, () => new THREE.Vector3());
  private still = 0;
  /** How much of its weight pulls it down along a wall instead of onto the desk. */
  pull = 0;
  private clock = 0;
  private lastA = new THREE.Vector3(Infinity);
  private lastB = new THREE.Vector3(Infinity);

  constructor(a: THREE.Vector3, b: THREE.Vector3, private radius: number, colour: number, private slack = 0.5, bow = 0, surface: Surface = 'rubber') {
    const side = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(bow);
    for (let i = 0; i < POINTS; i++) {
      const f = i / (POINTS - 1), arch = Math.sin(f * Math.PI);
      const p = a.clone().lerp(b, f).addScaledVector(side, arch);
      p.y += arch * 0.4;
      this.points.push(p);
      this.old.push(p.clone());
    }
    const geo = new THREE.BufferGeometry();
    const normals = new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', normals);
    geo.setAttribute('smoothNormal', normals);
    const uv = new Float32Array(RINGS * SIDES * 2);
    for (let i = 0; i < RINGS * SIDES; i++) { uv[i * 2] = Math.floor(i / SIDES) / 9; uv[i * 2 + 1] = (i % SIDES) / SIDES / 3; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    plainAttributes(geo, surface);
    const index: number[] = [];
    for (let r = 0; r < RINGS - 1; r++) for (let s = 0; s < SIDES; s++) {
      const p = r * SIDES + s, q = r * SIDES + ((s + 1) % SIDES);
      index.push(p, q, p + SIDES, q, q + SIDES, p + SIDES);
    }
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, solidMaterial({ vertexColors: false, color: colour }));
    this.mesh.frustumCulled = false;
    dress(this.mesh);
    this.rebuild();
  }

  setColour(hex: number) { (this.mesh.material as THREE.MeshPhongMaterial).color.set(hex); }
  setHot(hot: boolean) { setHot(this.mesh, hot); }
  wake() { this.still = 0; }

  update(dt: number, a: THREE.Vector3, b: THREE.Vector3) {
    if (a.distanceToSquared(this.lastA) + b.distanceToSquared(this.lastB) > 1e-7) this.still = 0;
    this.lastA.copy(a); this.lastB.copy(b);
    if (this.still > 30) return;
    this.clock = Math.min(this.clock + dt, STEP * 3);
    let moved = 0, stepped = false;
    while (this.clock >= STEP) { moved = Math.max(moved, this.step(a, b)); this.clock -= STEP; stepped = true; }
    if (stepped) this.still = moved < 0.0012 ? this.still + 1 : 0;
    this.points[0].copy(a); this.points[POINTS - 1].copy(b);
    this.rebuild();
  }

  private step(a: THREE.Vector3, b: THREE.Vector3): number {
    const last = POINTS - 1;
    const link = (a.distanceTo(b) * 1.08 + this.slack) / last;
    let moved = 0;
    for (let i = 1; i < last; i++) {
      const p = this.points[i], o = this.old[i];
      const grounded = p.y <= this.radius + 0.01;
      const keep = grounded ? 0.55 : 0.93;
      tmp.a.subVectors(p, o).multiplyScalar(keep);
      o.copy(p);
      p.add(tmp.a);
      p.y -= 22 * STEP * STEP * (1 - this.pull * 0.75); p.z += 22 * STEP * STEP * this.pull;
    }
    this.points[0].copy(a); this.points[last].copy(b);
    for (let pass = 0; pass < 14; pass++) {
      for (let i = 0; i < last; i++) {
        const p = this.points[i], q = this.points[i + 1];
        tmp.a.subVectors(q, p);
        const len = tmp.a.length() || 1e-6;
        tmp.a.multiplyScalar((len - link) / len);
        const wp = i === 0 ? 0 : i === last - 1 ? 1 : 0.5;
        p.addScaledVector(tmp.a, wp);
        q.addScaledVector(tmp.a, i === last - 1 ? 0 : i === 0 ? -1 : -0.5);
      }
      for (let i = 1; i < last; i++) { pushOut(this.points[i], this.radius + 0.06); if (this.points[i].y < this.radius) this.points[i].y = this.radius; }
    }
    for (let i = 1; i < last; i++) moved = Math.max(moved, this.points[i].distanceTo(this.old[i]));
    return moved;
  }

  private rebuild() {
    const pts = this.points;
    for (let i = 0; i < RINGS; i++) {
      const seg = Math.min(Math.floor(i / SMOOTH), POINTS - 2), t = i / SMOOTH - seg;
      const p0 = pts[Math.max(seg - 1, 0)], p1 = pts[seg], p2 = pts[seg + 1], p3 = pts[Math.min(seg + 2, POINTS - 1)];
      for (const k of ['x', 'y', 'z'] as const) {
        const c = p1[k], m = (p2[k] - p0[k]) / 2, n = (p3[k] - p1[k]) / 2, d = p2[k];
        this.centres[i][k] = c + t * (m + t * (3 * (d - c) - 2 * m - n + t * (2 * (c - d) + m + n)));
      }
    }
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const nor = this.mesh.geometry.attributes.normal as THREE.BufferAttribute;
    tmp.n.set(0, 1, 0);
    for (let i = 0; i < RINGS; i++) {
      tmp.t.subVectors(this.centres[Math.min(i + 1, RINGS - 1)], this.centres[Math.max(i - 1, 0)]).normalize();
      tmp.n.addScaledVector(tmp.t, -tmp.n.dot(tmp.t));
      if (tmp.n.lengthSq() < 1e-4) tmp.n.set(tmp.t.y, -tmp.t.x, 0.01);
      tmp.n.normalize();
      tmp.b.crossVectors(tmp.t, tmp.n);
      for (let s = 0; s < SIDES; s++) {
        const ang = (s / SIDES) * Math.PI * 2, c = Math.cos(ang), d = Math.sin(ang), at = i * SIDES + s;
        const nx = tmp.n.x * c + tmp.b.x * d, ny = tmp.n.y * c + tmp.b.y * d, nz = tmp.n.z * c + tmp.b.z * d;
        const ctr = this.centres[i];
        pos.setXYZ(at, ctr.x + nx * this.radius, ctr.y + ny * this.radius, ctr.z + nz * this.radius);
        nor.setXYZ(at, nx, ny, nz);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const clipGeometry = new Map<number, THREE.BufferGeometry>();

/** A crocodile clip: toothed steel jaws, a hinge, and a ribbed rubber boot. Bites at the origin, cable leaves along +Z. */
export function clipModel(colour: number): THREE.Mesh {
  if (!clipGeometry.has(colour)) {
    const boot = { colour, surface: 'rubber' as const };
    const s = new Sculpt();
    for (const up of [1, -1]) {
      s.box(0.15, 0.035, 0.5, PAINT.steel, { p: [0, 0.075 * up, 0.13], r: [0.2 * up, 0, 0] }, 0.012);
      for (let i = 0; i < 4; i++) s.box(0.13, 0.04, 0.028, PAINT.darkSteel, { p: [0, (0.03 + i * 0.013) * up, -0.06 + i * 0.075] }, 0.004);
    }
    s.cyl(0.05, 0.05, 0.2, PAINT.darkSteel, { p: [0, 0, 0.27], r: [0, 0, Math.PI / 2] }, 10)
      .lathe([[0.02, 0], [0.15, 0], [0.165, 0.04], [0.15, 0.1], [0.125, 0.3], [0.09, 0.4], [0.075, 0.44], [0.02, 0.44]], boot, { p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.8] }, 14);
    for (let i = 0; i < 3; i++) s.ring(0.128 - i * 0.012, 0.014, boot, { p: [0, 0, 0.45 + i * 0.07], s: [1, 0.8, 1] }, 12);
    clipGeometry.set(colour, s.geometry());
  }
  return dress(new THREE.Mesh(clipGeometry.get(colour)!, solid));
}
export const CLIP_TAIL = 0.72;

const pinGeometry = new Map<number, THREE.BufferGeometry>();
/** The moulded end of a jumper wire. Its pin is in the hole at the origin, the wire leaves at the top. */
export function pinModel(colour: number): THREE.Mesh {
  if (!pinGeometry.has(colour)) {
    pinGeometry.set(colour, new Sculpt().cyl(0.022, 0.022, 0.14, PAINT.steel, { p: [0, 0.02, 0] }, 6)
      .box(0.15, 0.36, 0.15, { colour, surface: 'rubber' }, { p: [0, 0.24, 0] }, 0.03).cyl(0.05, 0.066, 0.1, { colour, surface: 'rubber' }, { p: [0, 0.45, 0] }, 8).geometry());
  }
  return dress(new THREE.Mesh(pinGeometry.get(colour)!, solid));
}
export const PIN_TAIL = 0.48;
const plugs = new Map<number, THREE.BufferGeometry>();
/** The end of an air hose: a push-in plug, no metal to touch. */
export function plugModel(colour: number): THREE.Mesh {
  let geo = plugs.get(colour);
  if (!geo) plugs.set(colour, (geo = new Sculpt().cyl(0.075, 0.075, 0.34, { colour, surface: 'rubber' }, { p: [0, 0.17, 0] }, 10).cyl(0.105, 0.105, 0.07, PAINT.black, { p: [0, 0.05, 0] }, 12).geometry()));
  return dress(new THREE.Mesh(geo, solid));
}
export const PLUG_TAIL = 0.32;
export const WIRE_HEX = SIGNAL.wire;
