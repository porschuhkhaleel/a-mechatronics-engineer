import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Shared look: three-step toon shading, ink outlines, and flat shadows projected on the desk. */

export const INK = 0x2a1f3d;
export const DESK = { minX: -9.6, maxX: 9.6, minZ: -5.4, maxZ: 6.4 };
const LIGHT_DIR = new THREE.Vector3(0.42, -1, 0.3);

const steps = new THREE.DataTexture(new Uint8Array([120, 200, 255]), 3, 1, THREE.RedFormat);
steps.minFilter = steps.magFilter = THREE.NearestFilter;
steps.needsUpdate = true;
export const gradientMap = steps;

export const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap });
export const toonColour = (color: THREE.ColorRepresentation) => new THREE.MeshToonMaterial({ color, gradientMap });

const outlineMaterial = (color: number, width: number) => new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { ink: { value: new THREE.Color(color) }, width: { value: width } },
  vertexShader: `attribute vec3 smoothNormal; uniform float width;
    void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + smoothNormal * width, 1.0); }`,
  fragmentShader: `uniform vec3 ink; void main() { gl_FragColor = vec4(ink, 1.0);
    #include <colorspace_fragment>
  }`,
});
export const outline = outlineMaterial(INK, 0.035);
export const outlineHot = outlineMaterial(0xffd23e, 0.085);

/** Squashes any mesh onto the desk along the light direction. The stencil stops overlaps darkening. */
export const shadowMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  uniforms: { dir: { value: LIGHT_DIR }, edge: { value: new THREE.Vector4(DESK.minX, DESK.maxX, DESK.minZ, DESK.maxZ) } },
  vertexShader: `uniform vec3 dir; varying vec3 w;
    void main() { vec4 p = modelMatrix * vec4(position, 1.0); float k = max(p.y, 0.0) / -dir.y; w = vec3(p.x + dir.x * k, p.y, p.z + dir.z * k);
      gl_Position = projectionMatrix * viewMatrix * vec4(w.x, 0.012, w.z, 1.0); }`,
  fragmentShader: `uniform vec4 edge; varying vec3 w;
    void main() { if (w.y < 0.0 || w.x < edge.x || w.x > edge.y || w.z < edge.z || w.z > edge.w) discard; gl_FragColor = vec4(0.09, 0.03, 0.14, 0.36); }`,
});

const noRaycast = () => {};

/** Adds the outline and shadow twins that every solid object gets. */
export function dress(mesh: THREE.Mesh, opts: { shadow?: boolean; outline?: boolean } = {}): THREE.Mesh {
  if (opts.outline !== false) {
    const o = new THREE.Mesh(mesh.geometry, outline);
    o.raycast = noRaycast; o.name = 'outline'; o.frustumCulled = mesh.frustumCulled;
    mesh.add(o);
  }
  if (opts.shadow !== false) {
    const s = new THREE.Mesh(mesh.geometry, shadowMaterial);
    s.raycast = noRaycast; s.name = 'shadow'; s.frustumCulled = false; s.renderOrder = 1;
    mesh.add(s);
  }
  return mesh;
}

/** Swaps ink outlines for bright, thicker ones: a highlight that does not rely on colour alone. */
export function setHot(root: THREE.Object3D, hot: boolean) {
  root.traverse((o) => { if (o.name === 'outline') (o as THREE.Mesh).material = hot ? outlineHot : outline; });
}

function addSmoothNormals(geo: THREE.BufferGeometry) {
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

export interface Place { p?: [number, number, number]; r?: [number, number, number]; s?: number | [number, number, number] }

/** Collects coloured primitives and merges them into one mesh, so a whole model is one draw call. */
export class Sculpt {
  private pieces: THREE.BufferGeometry[] = [];

  add(source: THREE.BufferGeometry, colour: THREE.ColorRepresentation, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place = {}): this {
    const geo = source.index ? source.toNonIndexed() : source.clone();
    const scale = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    geo.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), scale,
    ));
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    const c = new THREE.Color(colour);
    const colours = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    addSmoothNormals(geo);
    this.pieces.push(geo);
    return this;
  }
  box(w: number, h: number, d: number, colour: THREE.ColorRepresentation, place?: Place, radius = 0.08) {
    return this.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), colour, place);
  }
  cyl(rTop: number, rBottom: number, h: number, colour: THREE.ColorRepresentation, place?: Place, sides = 14) {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, sides), colour, place);
  }
  ball(radius: number, colour: THREE.ColorRepresentation, place?: Place) {
    return this.add(new THREE.SphereGeometry(radius, radius < 0.35 ? 10 : 16, radius < 0.35 ? 7 : 11), colour, place);
  }
  pill(radius: number, length: number, colour: THREE.ColorRepresentation, place?: Place) {
    return this.add(new THREE.CapsuleGeometry(radius, length, 3, 10), colour, place);
  }
  ring(radius: number, tube: number, colour: THREE.ColorRepresentation, place?: Place) {
    return this.add(new THREE.TorusGeometry(radius, tube, 5, 14), colour, place);
  }
  geometry(): THREE.BufferGeometry { return mergeGeometries(this.pieces)!; }
  mesh(opts?: { shadow?: boolean; outline?: boolean }): THREE.Mesh {
    return dress(new THREE.Mesh(this.geometry(), toon), opts);
  }
}

export const FONT = '"Grandstander Variable", sans-serif';

/** A small texture drawn with 2D canvas. */
export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!;
  draw(g);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, g, canvas };
}

export function card(w: number, h: number, texture: THREE.Texture, transparent = false): THREE.Mesh {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent }));
}

/** Frame-rate independent smoothing towards a target. */
export const ease = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
export const easeVec = (v: THREE.Vector3, to: THREE.Vector3, rate: number, dt: number) => v.lerp(to, 1 - Math.exp(-rate * dt));
