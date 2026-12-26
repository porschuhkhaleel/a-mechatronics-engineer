import * as THREE from 'three';
import { FONT } from './look';
import { card, paint } from './sculpt';

/** How long the money may still be looked at, and when all of it is over. */
export const POOF = { at: 1.15, end: 3.6 };
/** How far in front of the eyes it happens. */
const AWAY = 5;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
interface Flying { o: THREE.Object3D; v: THREE.Vector3; spin: THREE.Vector3; from: number; size: number }

/** A bundle of banknotes that was yours a moment ago. It hangs in front of the camera, trembles, and is gone. */
export class Payoff {
  readonly group = new THREE.Group();
  private bundle = new THREE.Group();
  private notes: Flying[] = [];
  private puffs: Flying[] = [];
  private coin: THREE.Object3D;
  private band = paint(256, 96, () => {});
  private time = Infinity;
  private popped = false;

  constructor() {
    const note = paint(320, 160, (g) => {
      g.fillStyle = '#a9c19a'; g.fillRect(0, 0, 320, 160); g.strokeStyle = '#3f6a4a'; g.lineWidth = 7; g.strokeRect(12, 12, 296, 136); g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(160, 80, 24 + i * 13, 14 + i * 6, 0, 0, 7); g.stroke(); }
      // no kings, no bridges: a gherkin
      g.fillStyle = '#d9e2bd'; g.beginPath(); g.ellipse(160, 80, 52, 54, 0, 0, 7); g.fill(); g.fillStyle = '#4f7a3a'; g.save(); g.translate(160, 80); g.rotate(0.5); g.beginPath(); g.ellipse(0, 0, 18, 42, 0, 0, 7); g.fill(); g.fillStyle = '#7fa557'; for (const [x, y] of [[-6, -20], [7, -8], [-5, 6], [6, 20]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } g.restore();
      g.fillStyle = '#2f5238'; g.font = `700 44px ${FONT}`; g.fillText('5 €', 26, 60); g.textAlign = 'right'; g.fillText('5 €', 294, 136);
    }).texture;
    const face = new THREE.MeshBasicMaterial({ map: note, side: THREE.DoubleSide }), side = new THREE.MeshBasicMaterial({ color: 0xc7d3b4 });
    // the bundle, with a paper band around it that says for what
    const pile = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 0.3), [side, side, side, side, face, face]);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.78, 0.33), new THREE.MeshBasicMaterial({ color: 0xe9e0c4 })), tag = card(0.96, 0.36, this.band.texture, { unlit: true }); tag.position.set(0, 0, 0.18);
    const lines = new THREE.MeshBasicMaterial({ color: 0x8fa582 }); for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.51, 0.012, 0.04), lines); l.position.set(0, 0.375, -0.1 + i * 0.065); this.bundle.add(l); }
    this.bundle.add(pile, strap, tag); this.group.add(this.bundle);
    const sheet = new THREE.PlaneGeometry(0.62, 0.31, 6, 1), p = sheet.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 0.62 + 0.5) * Math.PI) * 0.09);
    for (let i = 0; i < 9; i++) this.notes.push(this.fly(new THREE.Mesh(sheet, face)));
    // round, solid little clouds: they shrink away instead of fading
    const cloud = new THREE.IcosahedronGeometry(0.4, 4), at = cloud.attributes.position, shade = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) shade.fill(0.8 + 0.2 * THREE.MathUtils.smoothstep(at.getY(i) - at.getX(i) * 0.35, -0.22, 0.02), i * 3, i * 3 + 3); cloud.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    for (let i = 0; i < 16; i++) this.puffs.push(this.fly(new THREE.Mesh(cloud, new THREE.MeshBasicMaterial({ color: [0xe6e2d8, 0xd2cec6, 0xf4f0e6][i % 3], vertexColors: true }))));
    const gold = new THREE.MeshBasicMaterial({ color: 0xe3b23c }), rim = new THREE.MeshBasicMaterial({ color: 0xa97a22 }); this.coin = new THREE.Group(); const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 26), [rim, gold, gold]), ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.012, 6, 26), rim); disc.rotation.x = Math.PI / 2; ring.scale.z = 4; this.coin.add(disc, ring); this.group.add(this.coin);
    this.group.visible = false; this.group.traverse((o) => { o.raycast = () => {}; o.frustumCulled = false; });
  }
  private fly(o: THREE.Object3D): Flying { this.group.add(o); return { o, v: new THREE.Vector3(), spin: new THREE.Vector3(), from: 0, size: 1 }; }
  get busy() { return this.time < POOF.end; }

  start(text: string) {
    const { g, canvas, texture } = this.band; g.fillStyle = '#b5402f'; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#f2ead2'; g.textAlign = 'center'; g.font = `700 68px ${FONT}`; g.fillText(text, canvas.width / 2, 72, canvas.width - 20); texture.needsUpdate = true;
    this.time = 0; this.popped = false; this.group.visible = true;
    this.notes.forEach((n, i) => { const a = (i / 9) * Math.PI * 2 + rnd(-0.3, 0.3); n.o.position.set(rnd(-0.3, 0.3), rnd(-0.15, 0.15), 0.1); n.v.set(Math.cos(a) * rnd(1.4, 3), Math.sin(a) * rnd(0.9, 1.6) + 0.9, rnd(-0.2, 0.7)); n.spin.set(rnd(-5, 5), rnd(-5, 5), rnd(-3, 3)); n.o.rotation.set(0, 0, a); n.size = 1; });
    this.puffs.forEach((n, i) => { const a = (i / 16) * Math.PI * 2 * 1.6, far = i < 6 ? 0.25 : 1; n.o.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.18, 0.15); n.v.set(Math.cos(a) * far * rnd(1.7, 2.7), Math.sin(a) * far * rnd(1.1, 1.9), rnd(-0.2, 0.3)); n.size = i < 6 ? rnd(1.3, 1.7) : rnd(0.65, 1.15); n.from = rnd(0, 0.07); });
    this.coin.position.set(0, 0, 0.1); this.coin.rotation.set(0, 0, 0);
  }

  /** True in the frame in which the money goes. */
  update(dt: number, camera: THREE.Camera, calm: boolean): boolean {
    if (!this.busy) return false;
    this.time += dt; const { time: t, group, bundle, coin } = this, gone = t - POOF.at, before = gone < 0, now = !before && !this.popped; if (now) this.popped = true;
    group.position.copy(camera.position); group.quaternion.copy(camera.quaternion); group.translateZ(-AWAY); group.translateX(0.85); group.translateY(0.15); // beside whoever gets it
    if (!this.busy) { group.visible = false; return now; }
    if (calm) { // no flying about: it is there, and then it is smaller, and then it is not there
      bundle.visible = before || gone < 0.5; bundle.scale.setScalar(before ? 1 : Math.max(0.01, 1 - gone * 2)); bundle.rotation.set(0, 0, 0); for (const n of [...this.notes, ...this.puffs]) n.o.visible = false; coin.visible = false; return now;
    }
    bundle.visible = before;
    if (before) {
      const k = Math.min(1, t / 0.32), fear = Math.max(0, (t - 0.55) / 0.6); // it knows
      bundle.scale.setScalar(k < 1 ? 1.15 * Math.sin((k * Math.PI) / 2) : 1 + 0.15 * Math.exp(-(t - 0.32) * 9) + fear * fear * 0.2);
      bundle.rotation.set(0.1, -0.35 + t * 0.4, Math.sin(t * 62) * 0.055 * fear); bundle.position.set(Math.sin(t * 71) * 0.035 * fear, (1 - k) * -1.2, 0);
    }
    for (const n of this.notes) {
      n.o.visible = !before; if (before) continue;
      n.v.multiplyScalar(Math.exp(-1.7 * dt)); n.v.y -= 1.1 * dt; n.o.position.addScaledVector(n.v, dt); n.o.position.x += Math.sin(t * 7 + n.spin.x) * 0.5 * dt;
      n.o.rotation.x += n.spin.x * dt; n.o.rotation.y += n.spin.y * dt; n.o.rotation.z += n.spin.z * dt; n.o.scale.setScalar(Math.max(0.001, 1 - Math.max(0, gone - 1.3) / 0.9));
    }
    for (const n of this.puffs) {
      const a = gone - n.from; n.o.visible = a > 0 && a < 1.15; if (!n.o.visible) continue;
      n.v.multiplyScalar(Math.exp(-3.6 * dt)); n.o.position.addScaledVector(n.v, dt); n.o.position.y += 0.22 * dt; n.o.scale.setScalar(n.size * Math.min(1, a / 0.09) * Math.max(0.001, 1 - (a / 1.15) ** 2.2));
    }
    // one coin is left over. It thinks about it, and goes as well.
    coin.visible = !before && gone < 2.4; const drop = Math.max(0, gone - 1.35); coin.rotation.y = gone * 5; coin.position.set(0, -4.5 * drop * drop, 0.1); return now;
  }
}
