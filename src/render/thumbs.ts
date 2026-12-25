import * as THREE from 'three';
import type { PartSpec } from '../sim/parts';
import { PartView } from './partViews';
import { Sculpt } from './sculpt';

const W = 176, H = 124, SCALE = 2; // drawn twice as large, so that the edges come out smooth
const drawn = new Map<string, string>();

/** A small picture of a part, for the bag. Drawn once and then kept. */
export function pictureOf(spec: PartSpec, renderer: THREE.WebGLRenderer): string {
  const key = JSON.stringify(spec), had = drawn.get(key);
  if (had) return had;
  const detail = Sculpt.detail; Sculpt.detail = 0.6;
  const view = new PartView(spec); Sculpt.detail = detail;
  const { body } = view, scene = new THREE.Scene(), key1 = new THREE.DirectionalLight(0xffe2ba, 2.6), fill = new THREE.HemisphereLight(0xdfe6f0, 0x6a5a48, 1.9);
  key1.position.set(3, 6, 4); body.removeFromParent();
  body.position.set(0, 0, 0); body.traverse((o) => o.layers.enable(0));
  scene.add(body, key1, fill); scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body), mid = box.getCenter(new THREE.Vector3()), size = box.getBoundingSphere(new THREE.Sphere()).radius;
  const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 200);
  camera.position.copy(mid).add(new THREE.Vector3(0.45, 1.25, 1).normalize().multiplyScalar((size * 0.92) / Math.tan((12 * Math.PI) / 180))); camera.lookAt(mid); camera.updateMatrixWorld();
  const w = W * SCALE, h = H * SCALE, target = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.SRGBColorSpace }), was = renderer.getRenderTarget(), px = new Uint8Array(w * h * 4);
  const back = new THREE.Color(); renderer.getClearColor(back); const alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, px);
  renderer.setRenderTarget(was); renderer.setClearColor(back, alpha); target.dispose();
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!, image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) image.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  g.putImageData(image, 0, 0);
  body.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  const url = canvas.toDataURL(); drawn.set(key, url); return url;
}
