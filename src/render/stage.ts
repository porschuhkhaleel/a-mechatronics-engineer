import * as THREE from 'three';
import { PLATE, eyeOf, type Viewpoint } from '../content/viewpoints';
import { LIGHT } from './look';
import { DESK, SHADOW_LAYER, ease, easeVec } from './sculpt';

export type Quality = 'low' | 'medium' | 'high';
/** Most pixels to draw per frame. Integrated graphics are limited by pixels, so this decides the frame rate. */
const PIXEL_BUDGET: Record<Quality, number> = { low: 0.8e6, medium: 1.35e6, high: 4e6 };

const OVERVIEW = { eye: new THREE.Vector3(0, 7.3, 11.4), look: new THREE.Vector3(0, 0.75, -0.8) };
const CLOSE_OFFSET = new THREE.Vector3(0, 4.3, 4.6), CLOSER = 0.42;
const UP = new THREE.Vector3(0, 1, 0), UP_WALL = new THREE.Vector3(0, 0, -1), ONE = new THREE.Vector3(1, 1, 1);
interface Gaze { eye: THREE.Vector3; look: THREE.Vector3 }
const facing = (g: Gaze, up: THREE.Vector3, out = new THREE.Matrix4()) => out.compose(g.eye, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(g.eye, g.look, up)), ONE);
const AT_DESK = facing(OVERVIEW, UP).invert();
/** Distance at which the desk's things have their own size, and how far up the picture the shelf hangs. */
/** In front of a wall the shelf above and the buttons below both have to fit, however wide the window is. */
const TALL_VIEW = 1.26;
const FULL = 18.4, SHELF = { x: -0.6, up: 3.85, far: 6.2 };

/**
 * Soft desk shadows without a shadow map: everything is squashed onto the desk as seen from the
 * lamp, into one small picture, which the desk then reads back blurred.
 */
class DeskShadow {
  readonly target = new THREE.WebGLRenderTarget(512, 324, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private camera = new THREE.OrthographicCamera(-40, 40, 40, -40, 0, 100);
  /** Lamp and edges of what the shadows fall on, in world directions. */
  readonly lamp = LIGHT.lamp.clone();
  readonly ground = new THREE.Vector4(DESK.minX, DESK.maxX, DESK.minZ, DESK.maxZ);
  private flatten = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, depthTest: false,
    uniforms: { lamp: { value: this.lamp }, desk: { value: this.ground } },
    vertexShader: `#include <common>
      #include <skinning_pars_vertex>
      uniform vec3 lamp; uniform vec4 desk;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 w = modelMatrix * vec4(transformed, 1.0);
        float h = clamp(w.y, 0.0, lamp.y * 0.7);
        vec2 spot = lamp.xz + (w.xz - lamp.xz) * lamp.y / (lamp.y - h);
        gl_Position = vec4((spot.x - desk.x) / (desk.y - desk.x) * 2.0 - 1.0, 1.0 - (spot.y - desk.z) / (desk.w - desk.z) * 2.0, 0.0, 1.0);
      }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }',
  });

  constructor() {
    this.camera.position.y = 50; this.camera.lookAt(0, 0, 0); this.camera.updateMatrixWorld();
    this.camera.layers.set(SHADOW_LAYER);
  }
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, on: boolean, without: THREE.Object3D[]) {
    const { background } = scene, hidden = without.filter((o) => o.visible);
    for (const o of hidden) o.visible = false;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0xffffff, 1);
    if (on) {
      scene.background = null; scene.overrideMaterial = this.flatten;
      renderer.render(scene, this.camera);
      scene.background = background; scene.overrideMaterial = null;
    } else renderer.clear();
    for (const o of hidden) o.visible = true;
    renderer.setRenderTarget(null);
  }
}

/** Renderer, lights and the seated camera: parallax, zoom towards a point, shake. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);
  readonly ledLight = new THREE.PointLight(0xffffff, 0, 11, 1.3);
  readonly shadow = new DeskShadow();
  /** Where the camera is gliding to. zoom 0 = overview, 1 = nose on the bench. */
  zoom = 0;
  focus = new THREE.Vector3(0, 0, 0.8);
  calm = false;
  /** In the factory you stand in front of a wall: where you are, or null at a desk. */
  private standing: Viewpoint | null = null;
  private panel: Viewpoint | null = null;
  private gaze: Gaze = { eye: new THREE.Vector3(), look: new THREE.Vector3() };
  private near: Gaze = { eye: new THREE.Vector3(), look: new THREE.Vector3() };
  /** Moves things laid out around a desk along with whoever stands in front of the wall. */
  readonly kit = new THREE.Matrix4();
  /** The same for the drawers, which hang above the work instead of standing behind it. */
  readonly shelf = new THREE.Matrix4();
  /** How large things in the hand are drawn: smaller close to the wall, so that they still look the same. */
  size = 1;
  private rise = SHELF.up;
  /** Things that cast no shadow on the wall. */
  readonly shadeless: THREE.Object3D[] = [];
  private quality: Quality = 'medium';
  /** Share of the pixel budget in use; drops when the computer cannot keep up. */
  private share = 1;
  private slowFor = 0;
  private zoomNow = 0;
  private focusNow = new THREE.Vector3(0, 0, 0.8);
  private lean = new THREE.Vector2();
  private shakeAmount = 0;
  private fill = new THREE.HemisphereLight(LIGHT.sky, LIGHT.floor, LIGHT.fillLevel);
  private lamp = new THREE.SpotLight(LIGHT.lampColour, LIGHT.lampLevel, 0, 1.08, 1, 0);
  private dimTo = 1;
  private dimNow = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false;
    this.scene.matrixWorldAutoUpdate = false; // done once in render(), for both passes
    this.scene.background = new THREE.Color(0x14161a);
    this.lamp.position.copy(LIGHT.lamp);
    this.lamp.target.position.copy(LIGHT.lampAim);
    this.ledLight.position.set(0, -5, 0);
    this.scene.add(this.fill, this.lamp, this.lamp.target, this.ledLight);
  }

  get atWall() { return this.standing !== null; }
  /** Walks to a place in front of the wall, or sits down at the desk. panel: where the tools wait while you look at the whole hall. */
  stand(view: Viewpoint | null, panel: Viewpoint | null = null) {
    const jump = !this.standing !== !view;
    this.standing = view; this.panel = panel; this.zoom = 0;
    this.camera.up.copy(view ? UP_WALL : UP);
    if (view) this.shadow.ground.set(PLATE.minX, PLATE.maxX, PLATE.minZ, PLATE.maxZ); else this.shadow.ground.set(DESK.minX, DESK.maxX, DESK.minZ, DESK.maxZ);
    this.fill.position.copy(view ? new THREE.Vector3(0, 0.5, -1) : UP);
    if (!view) { this.kit.identity(); this.shelf.identity(); this.size = 1; this.shadow.lamp.copy(LIGHT.lamp); this.lamp.position.copy(LIGHT.lamp); this.lamp.target.position.copy(LIGHT.lampAim); }
    this.frame();
    if (jump) { this.zoomNow = 0; this.walk(Infinity); }
  }
  private walk(dt: number) {
    const { standing: v } = this; if (!v) return;
    const own = v.id === 'hall' && this.panel ? this.panel : v;
    for (const [g, at] of [[this.gaze, v], [this.near, own]] as const) {
      const eye = new THREE.Vector3(...eyeOf(at)), look = new THREE.Vector3(...at.at);
      if (this.calm || dt === Infinity) { g.eye.copy(eye); g.look.copy(look); } else { easeVec(g.eye, eye, 5, dt); easeVec(g.look, look, 5, dt); }
    }
    this.size = this.near.eye.distanceTo(this.near.look) / FULL;
    facing(this.near, UP_WALL, this.kit).multiply(new THREE.Matrix4().makeScale(this.size, this.size, this.size));
    const up = own === v ? SHELF.up : SHELF.far; this.rise = this.calm || dt === Infinity ? up : ease(this.rise, up, 5, dt); // seen from far away it would hang in front of the cabinet
    this.shelf.copy(this.kit).multiply(new THREE.Matrix4().makeTranslation(SHELF.x, this.rise, 0)).multiply(AT_DESK); this.kit.multiply(AT_DESK);
    // the light comes along: a work lamp above you, a little to the right
    const { eye, look } = this.gaze, d = eye.y - look.y;
    this.lamp.position.set(look.x + d * 0.22, look.y + d * 0.85, look.z - d * 0.5); this.lamp.target.position.copy(look);
    this.shadow.lamp.set(look.x + 5, 17, look.z - 11);
  }

  setQuality(q: Quality) { if (q !== this.quality) this.share = 1; this.quality = q; this.resize(); }

  /** Feed with real frame times. Two seconds below 50 fps costs a little sharpness, never less than half the pixels. */
  watchSpeed(seconds: number) {
    if (seconds > 0.2) return; // hidden tab or a one-off pause, not a slow computer
    this.slowFor = Math.max(0, this.slowFor + (seconds > 0.02 ? seconds : -seconds * 2));
    if (this.slowFor < 2 || this.share <= 0.5) return;
    this.slowFor = 0;
    this.share = Math.max(0.5, this.share * 0.8);
    this.resize();
  }

  /** Pixels at the right edge that something covers. The bench moves over so that all of it stays in view. */
  aside = 0;
  private asideNow = 0;
  private frame() {
    const w = window.innerWidth, h = window.innerHeight, half = Math.tan((22 * Math.PI) / 180) * Math.max(this.standing ? TALL_VIEW : 1, 1.72 / ((w - this.asideNow) / h));
    this.camera.aspect = w / h;
    this.camera.fov = (Math.atan(half) * 360) / Math.PI;
    if (this.asideNow > 0.5) this.camera.setViewOffset(w, h, this.asideNow / 2, 0, w, h); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt((PIXEL_BUDGET[this.quality] * this.share) / (w * h))));
    this.renderer.setSize(w, h, false);
    this.frame(); // keeps the whole desk in view on narrow windows
  }

  shake(amount: number) { if (!this.calm) this.shakeAmount = Math.max(this.shakeAmount, amount); }
  /** 1 = normal light; lower for suspense. */
  dim(level: number) { this.dimTo = level; }

  update(dt: number, pointer: THREE.Vector2, time: number) {
    this.zoomNow = this.calm ? this.zoom : ease(this.zoomNow, this.zoom, 7, dt);
    if (this.calm) this.focusNow.copy(this.focus); else easeVec(this.focusNow, this.focus, 7, dt);
    if (Math.abs(this.asideNow - this.aside) > 0.5) { this.asideNow = this.calm ? this.aside : ease(this.asideNow, this.aside, 9, dt); if (Math.abs(this.asideNow - this.aside) <= 0.5) this.asideNow = this.aside; this.frame(); }
    const reach = this.calm ? 0 : 1;
    this.lean.x = ease(this.lean.x, pointer.x * reach, 4, dt);
    this.lean.y = ease(this.lean.y, pointer.y * reach, 4, dt);
    const z = this.zoomNow;
    this.walk(dt);
    const wall = this.standing !== null, base = wall ? this.gaze : OVERVIEW;
    const eye = base.eye.clone().lerp(wall ? base.eye.clone().sub(this.focusNow).multiplyScalar(CLOSER).add(this.focusNow) : this.focusNow.clone().add(CLOSE_OFFSET), z);
    const look = base.look.clone().lerp(this.focusNow, z);
    if (wall) { const d = (eye.y - look.y) / 18; eye.x += this.lean.x * 0.9 * d; eye.z -= this.lean.y * 0.5 * d; look.x += this.lean.x * (0.2 * d + z * 1.6); look.z -= this.lean.y * (0.1 * d + z * 1.1); } else {
      eye.x += this.lean.x * (0.45 + z * 0.5); eye.y += this.lean.y * 0.22;
      look.x += this.lean.x * (0.18 + z * 0.7); look.z -= this.lean.y * z * 0.6;
    }
    this.shakeAmount = ease(this.shakeAmount, 0, 6, dt);
    if (this.shakeAmount > 0.001) {
      eye.x += Math.sin(time * 91) * this.shakeAmount; eye[wall ? 'z' : 'y'] += Math.sin(time * 77 + 1) * this.shakeAmount;
    }
    this.camera.position.copy(eye);
    this.camera.lookAt(look);
    this.camera.updateMatrixWorld();

    this.dimNow = ease(this.dimNow, this.dimTo, 9, dt);
    this.fill.intensity = LIGHT.fillLevel * (0.4 + 0.6 * this.dimNow);
    this.lamp.intensity = LIGHT.lampLevel * this.dimNow;
  }

  /** Builds the shaders for both light set-ups now, so the first lit LED does not stutter. */
  warmUp() {
    for (const lit of [true, false]) { this.ledLight.visible = lit; this.renderer.compile(this.scene, this.camera); }
  }

  render() {
    this.renderer.info.reset();
    this.scene.updateMatrixWorld();
    this.shadow.render(this.renderer, this.scene, this.quality !== 'low', this.atWall ? this.shadeless : []);
    this.renderer.render(this.scene, this.camera);
  }
}
