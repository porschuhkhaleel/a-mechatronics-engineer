import * as THREE from 'three';
import { solid, surfaceId, type Finish } from './look';
import { boxUv, dress, type Dress } from './sculpt';

export type V3 = [number, number, number];
interface Lump { dist: (x: number, y: number, z: number) => number; colour: THREE.Color; surface: number; blend: number; cut: boolean; min: V3; max: V3 }

/** A lump written down, for anything that has to be built in more than one pose. */
export type Part = { finish: Finish; blend: number } & ({ kind: 'ball'; p: V3; r: V3; rot: V3 } | { kind: 'limb'; a: V3; b: V3; ra: number; rb: number });

/** Optional repaint of a surface point: return a finish to replace the modelled one, or null to keep it. */
export type Repaint = (p: THREE.Vector3, colour: THREE.Color) => void;

/**
 * Organic modelling: ellipsoids and tapered limbs that melt into each other, turned into one
 * skin. Used for anything alive or made of cloth, where stuck-together balls would look like a toy.
 */
export class Clay {
  private lumps: Lump[] = [];
  static of(parts: Part[]): Clay {
    const c = new Clay();
    for (const p of parts) if (p.kind === 'ball') c.ball(p.p, p.r, p.finish, { rot: p.rot, blend: p.blend }); else c.limb(p.a, p.b, p.ra, p.rb, p.finish, { blend: p.blend });
    return c;
  }

  private push(dist: Lump['dist'], finish: Finish, blend: number, cut: boolean, min: V3, max: V3) {
    this.lumps.push({ dist, colour: new THREE.Color(finish.colour), surface: surfaceId(finish.surface), blend, cut, min, max });
    return this;
  }

  /** Ellipsoid. Rotation in radians, blend = how softly it melts into what is already there. */
  ball(p: V3, r: V3 | number, finish: Finish, { rot = [0, 0, 0] as V3, blend = 0.08, cut = false } = {}) {
    const [rx, ry, rz] = typeof r === 'number' ? [r, r, r] : r;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).transpose().elements;
    const reach = Math.max(rx, ry, rz);
    return this.push((x, y, z) => {
      const a = x - p[0], b = y - p[1], c = z - p[2];
      const u = m[0] * a + m[4] * b + m[8] * c, v = m[1] * a + m[5] * b + m[9] * c, w = m[2] * a + m[6] * b + m[10] * c;
      const k0 = Math.hypot(u / rx, v / ry, w / rz), k1 = Math.hypot(u / (rx * rx), v / (ry * ry), w / (rz * rz));
      return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    }, finish, blend, cut, [p[0] - reach, p[1] - reach, p[2] - reach], [p[0] + reach, p[1] + reach, p[2] + reach]);
  }

  /** Tapered limb from a to b. */
  limb(a: V3, b: V3, ra: number, rb: number, finish: Finish, { blend = 0.06, cut = false } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9, r = Math.max(ra, rb);
    return this.push((x, y, z) => {
      const u = x - a[0], v = y - a[1], w = z - a[2];
      const t = Math.max(0, Math.min(1, (u * d[0] + v * d[1] + w * d[2]) / len));
      return Math.hypot(u - d[0] * t, v - d[1] * t, w - d[2] * t) - (ra + (rb - ra) * t);
    }, finish, blend, cut, [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]);
  }

  /** Signed distance to the skin: negative inside. */
  distance(x: number, y: number, z: number): number {
    let d = 1e3;
    for (const l of this.lumps) {
      const e = l.dist(x, y, z), k = l.blend;
      if (l.cut) { const h = Math.max(0, Math.min(1, 0.5 - (0.5 * (d + e)) / k)); d = d * (1 - h) - e * h + k * h * (1 - h); }
      else if (e < d + k) { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (d - e)) / k)); d = d * (1 - h) + e * h - k * h * (1 - h); }
    }
    return d;
  }

  /** Mixes the colours of the lumps around this point into out, and returns the surface. */
  tint(p: THREE.Vector3, out: THREE.Color): number {
    let d = 1e3, surface = 0;
    for (const l of this.lumps) {
      const e = l.dist(p.x, p.y, p.z), k = l.blend;
      if (l.cut) { out.lerp(l.colour, Math.max(0, Math.min(1, 1 - Math.abs(e) / k)) * 0.75); continue; }
      const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (d - e)) / k));
      if (h > 0) out.lerp(l.colour, h);
      if (h > 0.5) surface = l.surface;
      d = d * (1 - h) + e * h - k * h * (1 - h);
    }
    return surface;
  }

  /** Surface nets: one vertex in every cell the skin passes through. */
  geometry(cell: number, repaint?: Repaint): THREE.BufferGeometry {
    const min = [0, 1, 2].map((i) => Math.min(...this.lumps.filter((l) => !l.cut).map((l) => l.min[i])) - cell * 2);
    const max = [0, 1, 2].map((i) => Math.max(...this.lumps.filter((l) => !l.cut).map((l) => l.max[i])) + cell * 2);
    const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
    const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
    const f = new Float32Array(n[0] * n[1] * n[2]);
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[at(i, j, k)] = this.distance(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);

    const id = new Int32Array(f.length).fill(-1), points: number[] = [], faces: number[] = [];
    for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
      let inside = 0;
      for (let c = 0; c < 8; c++) if (f[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside++;
      if (inside === 0 || inside === 8) continue;
      let sx = 0, sy = 0, sz = 0, hits = 0;
      for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) {
        if (c & bit) continue;
        const e = c | bit;
        const fa = f[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))], fb = f[at(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))];
        if (fa < 0 === fb < 0) continue;
        const t = fa / (fa - fb);
        sx += (c & 1) + (bit === 1 ? t : 0); sy += ((c >> 1) & 1) + (bit === 2 ? t : 0); sz += (c >> 2) + (bit === 4 ? t : 0); hits++;
      }
      id[at(i, j, k)] = points.length / 3;
      points.push(min[0] + (i + sx / hits) * cell, min[1] + (j + sy / hits) * cell, min[2] + (k + sz / hits) * cell);
    }
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => (flip ? faces.push(a, c, b, a, d, c) : faces.push(a, b, c, a, c, d));
    for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
      const here = f[at(i, j, k)] < 0;
      if (here !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !here);
      if (here !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !here);
      if (here !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !here);
    }

    const count = points.length / 3, normals = new Float32Array(points.length), colours = new Float32Array(points.length), surfaces = new Float32Array(count);
    const p = new THREE.Vector3(), c = new THREE.Color(), g = new THREE.Vector3(), e = cell * 0.35;
    for (let i = 0; i < count; i++) {
      p.fromArray(points, i * 3);
      g.set(this.distance(p.x + e, p.y, p.z) - this.distance(p.x - e, p.y, p.z), this.distance(p.x, p.y + e, p.z) - this.distance(p.x, p.y - e, p.z), this.distance(p.x, p.y, p.z + e) - this.distance(p.x, p.y, p.z - e)).normalize().toArray(normals, i * 3);
      c.set(0);
      surfaces[i] = this.tint(p, c);
      repaint?.(p, c);
      c.toArray(colours, i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('smoothNormal', geo.attributes.normal);
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.setAttribute('surface', new THREE.BufferAttribute(surfaces, 1));
    geo.setIndex(faces);
    return this.unwrap(geo, faces);
  }

  /** Gives every triangle one flat texture projection, splitting a vertex only where neighbours disagree. */
  private unwrap(geo: THREE.BufferGeometry, faces: number[]): THREE.BufferGeometry {
    const flat = geo.toNonIndexed();
    flat.computeBoundingBox();
    const uv = boxUv(flat.attributes.position, flat.attributes.normal, flat.boundingBox!.getSize(new THREE.Vector3()));
    const seen = new Map<string, number>(), index: number[] = [], keep: number[] = [];
    faces.forEach((vertex, corner) => {
      const key = `${vertex},${uv.getX(corner).toFixed(4)},${uv.getY(corner).toFixed(4)}`;
      let at = seen.get(key);
      if (at === undefined) { at = keep.length; seen.set(key, at); keep.push(corner); }
      index.push(at);
    });
    flat.setAttribute('uv', uv);
    const out = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(flat.attributes)) {
      const size = a.itemSize, data = new Float32Array(keep.length * size);
      keep.forEach((corner, i) => { for (let k = 0; k < size; k++) data[i * size + k] = a.array[corner * size + k]; });
      out.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    return out.setIndex(index);
  }

  mesh(cell: number, opts?: Dress, repaint?: Repaint): THREE.Mesh { return dress(new THREE.Mesh(this.geometry(cell, repaint), solid), opts); }
}
