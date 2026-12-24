import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PAINT, SIGNAL, solid, surfaceId, type Finish, type Surface } from './look';

export const DESK = { minX: -9.8, maxX: 9.8, minZ: -5.6, maxZ: 6.6 };
/** Objects on this camera layer cast a soft shadow onto the desk. */
export const SHADOW_LAYER = 1;

/** A slim light rim, drawn only while something is hovered. Nothing has an outline otherwise. */
const rim = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { tint: { value: new THREE.Color(SIGNAL.highlight) }, width: { value: 0.045 } },
  vertexShader: `attribute vec3 smoothNormal; uniform float width;
    void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + smoothNormal * width, 1.0); }`,
  fragmentShader: `uniform vec3 tint; void main() { gl_FragColor = vec4(tint, 1.0);
    #include <colorspace_fragment>
  }`,
});

export interface Dress { shadow?: boolean; rim?: boolean }

/** Gives a mesh its hover rim and lets it cast a shadow. */
export function dress(mesh: THREE.Mesh, opts: Dress = {}): THREE.Mesh {
  if (opts.rim !== false) {
    const o = new THREE.Mesh(mesh.geometry, rim);
    o.raycast = () => {}; o.name = 'rim'; o.visible = false; o.frustumCulled = mesh.frustumCulled;
    mesh.add(o);
  }
  if (opts.shadow !== false) mesh.layers.enable(SHADOW_LAYER);
  return mesh;
}

export function setHot(root: THREE.Object3D, hot: boolean) {
  root.traverse((o) => { if (o.name === 'rim') o.visible = hot; });
}

export function addSmoothNormals(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    if (!sums.has(k)) sums.set(k, new THREE.Vector3());
    sums.get(k)!.add(n.fromBufferAttribute(nor, i));
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) n.copy(sums.get(key(i))!).normalize().toArray(out, i * 3);
  geo.setAttribute('smoothNormal', new THREE.BufferAttribute(out, 3));
}

/** Projects the detail texture straight onto each face, with grain along the longer side. */
export function boxUv(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, nor: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: THREE.Vector3, shift = 0) {
  const uv = new Float32Array(pos.count * 2), at = new THREE.Vector3(), n = new THREE.Vector3(), g = new THREE.Vector3();
  const tri = pos.count % 3 === 0;
  for (let i = 0; i < pos.count; i++) {
    at.fromBufferAttribute(pos, i);
    // Whole triangles share one projection, otherwise the texture smears.
    if (!tri || i % 3 === 0) { n.fromBufferAttribute(nor, i); if (tri) n.add(g.fromBufferAttribute(nor, i + 1)).add(g.fromBufferAttribute(nor, i + 2)); }
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    const [a, b] = ay >= ax && ay >= az ? (['x', 'z'] as const) : ax >= az ? (['z', 'y'] as const) : (['x', 'y'] as const);
    const [u, v] = size[a] >= size[b] ? [a, b] : [b, a];
    uv[i * 2] = at[u] * 0.42 + shift; uv[i * 2 + 1] = at[v] * 0.42 + shift * 0.7;
  }
  return new THREE.BufferAttribute(uv, 2);
}

export interface Place { p?: [number, number, number]; r?: [number, number, number]; s?: number | [number, number, number] }

/** Collects finished primitives and merges them into one mesh, so a whole model is one draw call. */
export class Sculpt {
  /** 1 = close-up quality. Lower it while building things that are only ever seen small. */
  static detail = 1;
  private static sides(n: number) { return Math.max(5, Math.round(n * Sculpt.detail)); }
  private pieces: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, finish: Finish, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place = {}): this {
    const geo = source.index ? source.toNonIndexed() : source.clone();
    const scale = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    geo.scale(scale.x, scale.y, scale.z);
    geo.computeBoundingBox();
    geo.setAttribute('uv', boxUv(geo.attributes.position, geo.attributes.normal, geo.boundingBox!.getSize(new THREE.Vector3()), this.pieces.length * 0.37));
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1)));
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    const count = geo.attributes.position.count, c = new THREE.Color(finish.colour);
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.setAttribute('surface', new THREE.BufferAttribute(new Float32Array(count).fill(surfaceId(finish.surface)), 1));
    addSmoothNormals(geo);
    this.pieces.push(geo);
    return this;
  }
  /** Bevelled box. */
  box(w: number, h: number, d: number, finish: Finish, place?: Place, bevel = 0.035) {
    return this.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(bevel, w / 2.1, h / 2.1, d / 2.1)), finish, place);
  }
  cyl(rTop: number, rBottom: number, h: number, finish: Finish, place?: Place, sides = 18) {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, Sculpt.sides(sides)), finish, place);
  }
  /** Turned part from a [radius, height] profile: chamfered knobs, posts and collars. */
  lathe(profile: [number, number][], finish: Finish, place?: Place, sides = 22) {
    return this.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), Sculpt.sides(sides)), finish, place);
  }
  ball(radius: number, finish: Finish, place?: Place) {
    return this.add(new THREE.SphereGeometry(radius, radius < 0.2 ? 10 : 18, radius < 0.2 ? 7 : 12), finish, place);
  }
  ring(radius: number, tube: number, finish: Finish, place?: Place, sides = 18) {
    return this.add(new THREE.TorusGeometry(radius, tube, Sculpt.sides(6), Sculpt.sides(sides)), finish, place);
  }
  /** Bent rod through points: legs, wires, lamp springs. */
  rod(points: [number, number, number][], radius: number, finish: Finish, place?: Place) {
    const curve = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.15);
    return this.add(new THREE.TubeGeometry(curve, Sculpt.sides(points.length * 4), radius, Sculpt.sides(7)), finish, place);
  }
  /** Slotted screw head lying in the xz plane before rotation. */
  screw(x: number, y: number, z: number, r: [number, number, number] = [0, 0, 0], size = 0.075, finish: Finish = PAINT.steel) {
    const turn = (x * 7 + z * 5) % 3;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r));
    const slot = new THREE.Vector3(0, size * 0.42, 0).applyMatrix4(m);
    const e = new THREE.Euler().setFromRotationMatrix(m.clone().multiply(new THREE.Matrix4().makeRotationY(turn)));
    return this.cyl(size * 0.86, size, size * 0.8, finish, { p: [x, y, z], r }, 12)
      .box(size * 1.5, size * 0.14, size * 0.26, PAINT.black, { p: [x + slot.x, y + slot.y, z + slot.z], r: [e.x, e.y, e.z] }, 0.002);
  }
  merge(geo: THREE.BufferGeometry) { this.pieces.push(geo.index ? geo.toNonIndexed() : geo); return this; }
  /** Shared vertices matter: integrated graphics spend most of a frame on them. */
  geometry(): THREE.BufferGeometry { return mergeVertices(mergeGeometries(this.pieces)!, 1e-3); }
  mesh(opts?: Dress): THREE.Mesh { return dress(new THREE.Mesh(this.geometry(), solid), opts); }
}

export interface Drawing { texture: THREE.CanvasTexture; g: CanvasRenderingContext2D; canvas: HTMLCanvasElement }

/** A small texture drawn with 2D canvas. */
export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Drawing {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!;
  draw(g);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, g, canvas };
}

/** Speckles, smudges and yellowing over a finished drawing, so print looks handled. */
export function age(g: CanvasRenderingContext2D, amount = 1) {
  const { width: w, height: h } = g.canvas;
  g.save();
  g.globalCompositeOperation = 'source-atop'; // stays off transparent areas
  for (let i = 0; i < 90 * amount; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? '40,28,14' : '235,225,200'},${Math.random() * 0.13})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  for (let i = 0; i < 4 * amount; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = (0.1 + Math.random() * 0.25) * w;
    const blot = g.createRadialGradient(x, y, 0, x, y, r);
    blot.addColorStop(0, `rgba(70,46,20,${0.05 + Math.random() * 0.07})`); blot.addColorStop(1, 'rgba(70,46,20,0)');
    g.fillStyle = blot; g.fillRect(0, 0, w, h);
  }
  g.restore();
}

/** A flat printed thing that is lit like everything else. */
export function card(w: number, h: number, texture: THREE.Texture, opts: { transparent?: boolean; unlit?: boolean } = {}): THREE.Mesh {
  const base = { map: texture, transparent: opts.transparent ?? false };
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), opts.unlit ? new THREE.MeshBasicMaterial(base) : new THREE.MeshLambertMaterial(base));
}

/** One-colour variant of the shared material, for things that are recoloured in play. */
export function plainAttributes(geo: THREE.BufferGeometry, surface: Surface) {
  const n = geo.attributes.position.count;
  geo.setAttribute('surface', new THREE.BufferAttribute(new Float32Array(n).fill(surfaceId(surface)), 1));
}

/** Frame-rate independent smoothing towards a target. */
export const ease = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
export const easeVec = (v: THREE.Vector3, to: THREE.Vector3, rate: number, dt: number) => v.lerp(to, 1 - Math.exp(-rate * dt));
