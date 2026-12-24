import * as THREE from 'three';
import { ease, easeVec, shadowMaterial } from './sculpt';

export type Quality = 'low' | 'medium' | 'high';
/** Most pixels to draw per frame. Integrated graphics are limited by pixels, so this decides the frame rate. */
const PIXEL_BUDGET: Record<Quality, number> = { low: 0.8e6, medium: 1.35e6, high: 4e6 };

const OVERVIEW = { eye: new THREE.Vector3(0, 7.3, 11.4), look: new THREE.Vector3(0, 0.75, -0.8) };
const CLOSE_OFFSET = new THREE.Vector3(0, 4.3, 4.6);

/** Renderer, lights and the seated camera: parallax, zoom towards a point, shake. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);
  readonly ledLight = new THREE.PointLight(0xffffff, 0, 12, 1.4);
  /** Where the camera is gliding to. zoom 0 = overview, 1 = nose on the bench. */
  zoom = 0;
  focus = new THREE.Vector3(0, 0, 0.8);
  calm = false;
  private quality: Quality = 'medium';
  private zoomNow = 0;
  private focusNow = new THREE.Vector3(0, 0, 0.8);
  private lean = new THREE.Vector2();
  private shakeAmount = 0;
  private hemi = new THREE.HemisphereLight(0xfff0d8, 0x7a5a9a, 1.7);
  private sun = new THREE.DirectionalLight(0xffe2b0, 2.3);
  private dimTo = 1;
  private dimNow = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.scene.background = new THREE.Color(0x4a4590);
    this.sun.position.set(-4.2, 10, -3 + 6);
    this.ledLight.position.set(0, -5, 0);
    this.scene.add(this.hemi, this.sun, this.ledLight);
  }

  setQuality(q: Quality) {
    this.quality = q;
    shadowMaterial.visible = q !== 'low';
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt(PIXEL_BUDGET[this.quality] / (w * h))));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Keep the whole desk in view on narrow windows.
    const half = Math.tan((22 * Math.PI) / 180) * Math.max(1, 1.72 / this.camera.aspect);
    this.camera.fov = (Math.atan(half) * 360) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  shake(amount: number) { if (!this.calm) this.shakeAmount = Math.max(this.shakeAmount, amount); }
  /** 1 = normal light; lower for suspense. */
  dim(level: number) { this.dimTo = level; }

  update(dt: number, pointer: THREE.Vector2, time: number) {
    this.zoomNow = this.calm ? this.zoom : ease(this.zoomNow, this.zoom, 7, dt);
    if (this.calm) this.focusNow.copy(this.focus); else easeVec(this.focusNow, this.focus, 7, dt);
    const reach = this.calm ? 0 : 1;
    this.lean.x = ease(this.lean.x, pointer.x * reach, 4, dt);
    this.lean.y = ease(this.lean.y, pointer.y * reach, 4, dt);
    const z = this.zoomNow;
    const eye = OVERVIEW.eye.clone().lerp(this.focusNow.clone().add(CLOSE_OFFSET), z);
    const look = OVERVIEW.look.clone().lerp(this.focusNow, z);
    eye.x += this.lean.x * (0.45 + z * 0.5); eye.y += this.lean.y * 0.22;
    look.x += this.lean.x * (0.18 + z * 0.7); look.z -= this.lean.y * z * 0.6;
    this.shakeAmount = ease(this.shakeAmount, 0, 6, dt);
    if (this.shakeAmount > 0.001) {
      eye.x += Math.sin(time * 91) * this.shakeAmount; eye.y += Math.sin(time * 77 + 1) * this.shakeAmount;
    }
    this.camera.position.copy(eye);
    this.camera.lookAt(look);
    this.camera.updateMatrixWorld();

    this.dimNow = ease(this.dimNow, this.dimTo, 9, dt);
    this.hemi.intensity = 1.7 * this.dimNow;
    this.sun.intensity = 2.3 * this.dimNow;
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
