import * as THREE from 'three';
import { Clay } from './clay';
import { PAINT } from './look';
import { Sculpt, card, paint } from './sculpt';

/** Where a thing stands, and which way it looks. */
const STANDS: Record<string, { at: [number, number, number]; turn: number }> = {
  supply: { at: [-7.45, 1.87, -3.95], turn: 0.24 }, rack: { at: [3.45, 1.89, -5.0], turn: -0.12 }, lamp: { at: [9.2, 0, -2.8], turn: -0.35 },
};
/** Free wall in every room: the middle of it and the largest picture that fits. */
const WALLS: Record<string, { at: [number, number]; w: number; h: number }> = { student: { at: [-6.45, 2.95], w: 3.7, h: 2.7 }, intern: { at: [-6.45, 2.95], w: 3.7, h: 2.7 }, junior: { at: [-7.75, 3.3], w: 3.3, h: 2.8 } };

const lit = (colour: number, opacity = 1) => new THREE.MeshBasicMaterial({ color: colour, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const glass = () => new THREE.MeshPhongMaterial({ color: 0xbfd4d8, transparent: true, opacity: 0.2, shininess: 90, specular: 0xffffff, depthWrite: false });
const ball = (r: number, m: THREE.Material, x: number, y: number, z = 0) => { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), m); b.position.set(x, y, z); return b; };

function cactus() {
  const g = new THREE.Group(), clay = new Clay().limb([0, 0.45, 0], [0.03, 1.15, 0], 0.24, 0.2, PAINT.cactus).limb([0.18, 0.72, 0], [0.42, 0.76, 0], 0.1, 0.1, PAINT.cactus).limb([0.42, 0.76, 0], [0.45, 1.05, 0.02], 0.1, 0.09, PAINT.cactus).limb([-0.15, 0.6, 0.04], [-0.36, 0.66, 0.06], 0.08, 0.08, PAINT.cactus).limb([-0.36, 0.66, 0.06], [-0.38, 0.86, 0.06], 0.08, 0.07, PAINT.cactus);
  const s = new Sculpt().lathe([[0, 0.42], [0.36, 0.42], [0.4, 0.5], [0.44, 0.5], [0.44, 0.36], [0.38, 0.34], [0.3, 0], [0, 0]], PAINT.clayPot).cyl(0.36, 0.36, 0.03, PAINT.walnutDark, { p: [0, 0.43, 0] });
  for (let i = 0; i < 40; i++) { const a = i * 2.4, y = 0.52 + (i / 40) * 0.72, r = 0.235; s.rod([[Math.cos(a) * (r - 0.03), y, Math.sin(a) * (r - 0.03)], [Math.cos(a) * (r + 0.07), y + 0.02, Math.sin(a) * (r + 0.07)]], 0.008, PAINT.ivory); }
  g.add(clay.mesh(0.05), s.mesh());
  return g;
}
function books() {
  const g = new THREE.Group(), s = new Sculpt();
  const stack: [number, number, number, typeof PAINT.book, number, number][] = [[1.15, 0.26, 0.85, PAINT.oxblood, 0.12, 0], [1.05, 0.2, 0.78, PAINT.book, -0.16, 0.03], [0.92, 0.3, 0.7, PAINT.moss, 0.24, -0.04]];
  let y = 0;
  for (const [w, h, d, colour, turn, x] of stack) {
    for (const e of [0.02, h - 0.02]) s.box(w, 0.04, d, colour, { p: [x, y + e, 0], r: [0, turn, 0] }, 0.012);
    s.box(w - 0.08, h - 0.05, d - 0.07, PAINT.paper, { p: [x, y + h / 2, 0], r: [0, turn, 0] }, 0.01).box(w, h, 0.05, colour, { p: [x + Math.sin(turn) * (d / 2), y + h / 2, Math.cos(turn) * (d / 2)], r: [0, turn, 0] }, 0.015);
    y += h;
  }
  // somebody was here a moment ago
  s.ring(0.16, 0.022, PAINT.brass, { p: [-0.18, y + 0.03, 0.05], r: [1.57, 0, 0] }).ring(0.16, 0.022, PAINT.brass, { p: [0.18, y + 0.03, 0.12], r: [1.57, 0, 0] }).rod([[-0.04, y + 0.04, 0.09], [0, y + 0.07, 0.1], [0.04, y + 0.04, 0.1]], 0.018, PAINT.brass);
  g.add(s.mesh());
  return g;
}
function globe() {
  const g = new THREE.Group();
  g.add(new Sculpt().lathe([[0, 0.3], [0.38, 0.3], [0.42, 0.24], [0.5, 0.06], [0.5, 0], [0, 0]], PAINT.walnutDark).box(0.44, 0.1, 0.02, PAINT.brass, { p: [0, 0.14, 0.45], r: [-0.3, 0, 0] }, 0.005)
    .cyl(0.42, 0.36, 0.12, PAINT.snow, { p: [0, 0.4, 0] }).ball(0.2, PAINT.snow, { p: [0.2, 0.42, -0.12] })
    // a hut with one lit window
    .box(0.3, 0.24, 0.26, PAINT.oxblood, { p: [-0.05, 0.57, 0], r: [0, 0.4, 0] }, 0.01).box(0.24, 0.05, 0.36, PAINT.snow, { p: [-0.14, 0.74, 0.04], r: [0, 0.4, 0.7] }, 0.01).box(0.24, 0.05, 0.36, PAINT.snow, { p: [0.04, 0.74, -0.04], r: [0, 0.4, -0.7] }, 0.01)
    .cyl(0, 0.12, 0.34, PAINT.moss, { p: [0.24, 0.66, 0.04] }, 8).mesh());
  const window = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), lit(0xffc872)); window.position.set(0.0, 0.58, 0.137); window.rotation.y = 0.4;
  const flakes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 4), lit(0xffffff), 34); flakes.name = 'flakes'; flakes.frustumCulled = false;
  g.add(window, flakes, ball(0.52, glass(), 0, 0.74));
  return g;
}
function trophy() {
  const g = new THREE.Group(), s = new Sculpt().box(0.84, 0.3, 0.56, PAINT.walnutDark, { p: [0, 0.15, 0] }, 0.04).box(0.5, 0.14, 0.02, PAINT.brass, { p: [0, 0.16, 0.285] }, 0.005).cyl(0.07, 0.1, 0.2, PAINT.brass, { p: [0, 0.38, 0] });
  const r = 0.42, y = 0.9;
  s.ring(r - 0.09, 0.1, PAINT.gold, { p: [0, y, 0] }, 28).cyl(0.13, 0.13, 0.2, PAINT.gold, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; s.box(0.12, 0.14, 0.17, PAINT.gold, { p: [Math.cos(a) * r, y + Math.sin(a) * r, 0], r: [0, 0, a - Math.PI / 2] }, 0.02); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; s.rod([[Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, 0], [Math.cos(a) * 0.32, y + Math.sin(a) * 0.32, 0]], 0.045, PAINT.gold); }
  g.add(s.mesh());
  return g;
}
function lava() {
  const g = new THREE.Group();
  g.add(new Sculpt().lathe([[0, 0.42], [0.2, 0.42], [0.34, 0.06], [0.36, 0], [0, 0]], PAINT.steel).lathe([[0, 0.28], [0.1, 0.28], [0.15, 0], [0, 0]], PAINT.steel, { p: [0, 1.36, 0] }).mesh());
  const body = new THREE.Mesh(new THREE.LatheGeometry([[0.2, 0.42], [0.3, 0.7], [0.24, 1.1], [0.15, 1.37]].map(([r, y]) => new THREE.Vector2(r, y)), 20), lit(0x8a2f4a, 0.55));
  const blobs = new THREE.Group(); blobs.name = 'blobs';
  for (const [r, y] of [[0.17, 0.52], [0.11, 0.8], [0.08, 1.05], [0.06, 1.2]]) blobs.add(ball(r, lit(0xff9340), 0, y));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4, map: halo('255,110,70') })); glow.position.set(0, 0.85, -0.2);
  g.add(blobs, body, glow);
  return g;
}
const halo = (rgb: string) => paint(64, 64, (g) => { const c = g.createRadialGradient(32, 32, 2, 32, 32, 32); c.addColorStop(0, `rgba(${rgb},0.8)`); c.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = c; g.fillRect(0, 0, 64, 64); }).texture;
function tower() {
  const g = new THREE.Group();
  g.add(new Sculpt().lathe([[0, 0.12], [0.3, 0.12], [0.36, 0.04], [0.36, 0], [0, 0]], PAINT.charcoal).cyl(0.07, 0.07, 0.5, PAINT.steel, { p: [0, 0.35, 0] }).cyl(0.2, 0.2, 0.06, PAINT.black, { p: [0, 0.62, 0] }).cyl(0.2, 0.2, 0.05, PAINT.black, { p: [0, 0.93, 0] }).cyl(0.2, 0.2, 0.05, PAINT.black, { p: [0, 1.22, 0] }).lathe([[0, 0.1], [0.12, 0.09], [0.2, 0.03], [0.2, 0], [0, 0]], PAINT.black, { p: [0, 1.5, 0] }).mesh());
  // green at the bottom is lit: everything is fine
  for (const [colour, y] of [[0x3fdf6a, 0.78], [0x6d5220, 1.08], [0x5f2420, 1.37]] as const) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.26, 18), lit(colour)); m.position.y = y; g.add(m); }
  return g;
}
const MAKERS: Record<string, () => THREE.Group> = { cactus, books, globe, trophy, lava, tower };

const GARLAND = [0xffb45c, 0xff7a4a, 0xffd98a, 0x8fd0a0, 0xffb45c, 0x7fb4e0];

/** Everything the player has put on the wall and on the desk to feel at home. None of it can be clicked. */
export class DecorView {
  readonly group = new THREE.Group();
  /** Things that exist already, like the duck, and those made when they are first needed. */
  private things: Record<string, THREE.Object3D>;
  private lights: THREE.Group | null = null;
  /** A little board on top of the rack, only there when something stands on it. */
  private ledge = new Sculpt().box(1.5, 0.08, 0.95, PAINT.walnut, { p: [3.45, 1.85, -5.0], r: [0, 0, 0.008] }, 0.02).mesh({ rim: false, shadow: false });
  private picture = new THREE.Group();
  private image: HTMLImageElement | null = null;
  private frame = 'wood';
  private room = 'student';
  private bulbs: THREE.MeshBasicMaterial[] = [];

  constructor(bought: Record<string, THREE.Object3D>) {
    this.things = bought;
    for (const o of Object.values(bought)) { o.visible = false; this.group.add(o); }
    this.ledge.visible = false; this.ledge.raycast = () => {};
    this.group.add(this.picture, this.ledge);
  }

  /** places: place on the desk -> thing. */
  show(places: Record<string, string>, lights: boolean) {
    for (const o of Object.values(this.things)) o.visible = false;
    for (const [where, what] of Object.entries(places)) {
      const stand = STANDS[where];
      if (!stand || !(what in this.things || what in MAKERS)) continue;
      if (!this.things[what]) { const made = (this.things[what] = MAKERS[what]()); made.traverse((o) => { o.raycast = () => {}; }); this.group.add(made); }
      const o = this.things[what];
      o.visible = true; o.position.set(...stand.at); o.rotation.y = stand.turn + (what === 'duck' ? -0.75 : what === 'robot' ? 0.3 : 0);
    }
    this.ledge.visible = !!places.rack;
    if (lights && !this.lights) this.lights = this.hang();
    if (this.lights) this.lights.visible = lights;
  }
  /** Fairy lights along the top of the parts rack. */
  private hang() {
    const g = new THREE.Group(), points: [number, number, number][] = [], n = 6, half = 5.1;
    for (let i = 0; i <= n * 4; i++) { const u = i / (n * 4), sag = Math.sin(((i % 4) / 4) * Math.PI); points.push([-half + u * half * 2, 1.92 - sag * 0.2, -4.68 + sag * 0.03]); }
    g.add(new Sculpt().rod(points, 0.018, PAINT.black).mesh({ rim: false, shadow: false }));
    points.forEach(([x, y, z], i) => { if (i % 2) { const m = lit(GARLAND[(i >> 1) % GARLAND.length]); this.bulbs.push(m); g.add(ball(0.065, m, x, y - 0.08, z)); } });
    this.group.add(g);
    return g;
  }

  setImage(image: HTMLImageElement | null) { this.image = image; this.hangPicture(); }
  setFrame(frame: string) { if (frame !== this.frame) { this.frame = frame; this.hangPicture(); } }
  setRoom(room: string) { if (room !== this.room) { this.room = room; this.hangPicture(); } }
  private hangPicture() {
    for (const o of [...this.picture.children]) { const m = o as THREE.Mesh; m.removeFromParent(); m.geometry.dispose(); if (m.name === 'own') { const own = m.material as THREE.MeshBasicMaterial; own.map?.dispose(); own.dispose(); } }
    const { image } = this, wall = WALLS[this.room] ?? WALLS.student;
    this.picture.visible = !!image;
    if (!image?.width) return;
    const fit = Math.min(wall.w / image.width, wall.h / image.height), w = Math.max(0.5, image.width * fit), h = Math.max(0.5, image.height * fit);
    const map = new THREE.Texture(image); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
    // A little darker than on the screen it came from: this is a room in the evening.
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: 0xc9c4ba })); photo.name = 'own';
    const behind = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.55, h + 0.55), new THREE.MeshBasicMaterial({ map: paint(64, 64, (g) => { g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 9; g.fillStyle = '#000'; g.fillRect(9, 9, 46, 46); }).texture, transparent: true, depthWrite: false })); behind.name = 'own';
    behind.position.set(0.08, -0.1, -0.05);
    this.picture.add(behind, photo);
    if (this.frame === 'tape') {
      for (const [x, y, r] of [[-1, 1, 0.7], [1, 1, -0.7]]) { const t = card(0.62, 0.2, paint(62, 20, (g) => { g.fillStyle = 'rgba(214,200,150,0.8)'; g.fillRect(0, 0, 62, 20); }).texture, { transparent: true }); t.name = 'own'; t.position.set((x * w) / 2, (y * h) / 2, 0.03); t.rotation.z = r; this.picture.add(t); }
    } else {
      const wide = this.frame === 'black' ? 0.08 : 0.17, finish = this.frame === 'black' ? PAINT.black : this.frame === 'brass' ? PAINT.brass : PAINT.walnut, s = new Sculpt();
      for (const side of [-1, 1]) s.box(w + wide * 2, wide, 0.14, finish, { p: [0, side * (h / 2 + wide / 2), 0.02] }, 0.03).box(wide, h, 0.14, finish, { p: [side * (w / 2 + wide / 2), 0, 0.02] }, 0.03);
      this.picture.add(s.mesh({ shadow: false, rim: false }));
    }
    this.picture.position.set(wall.at[0], wall.at[1], -10.86);
    this.picture.rotation.z = -0.018; // nobody here owns a spirit level that works
  }

  private flakeAt = new THREE.Matrix4();
  update(time: number, calm: boolean) {
    const t = calm ? 3 : time;
    if (this.things.lava?.visible) this.things.lava.getObjectByName('blobs')!.children.forEach((b, i) => { if (i) { b.position.y = 0.88 + Math.sin(t * (0.21 + i * 0.05) + i * 2.1) * 0.34; b.scale.y = 1 + Math.sin(t * 0.4 + i) * 0.25; } });
    if (this.things.globe?.visible) {
      const flakes = this.things.globe.getObjectByName('flakes') as THREE.InstancedMesh;
      for (let i = 0; i < flakes.count; i++) { const y = 1.16 - ((t * 0.05 + i * 0.377) % 0.7), room = Math.sqrt(Math.max(0.01, 0.23 - (y - 0.74) ** 2)) * ((i * 0.618) % 1), a = i * 2.4 + t * 0.1; flakes.setMatrixAt(i, this.flakeAt.makeTranslation(Math.cos(a) * room, y, Math.sin(a) * room)); }
      flakes.instanceMatrix.needsUpdate = true;
    }
    if (this.lights?.visible) this.bulbs.forEach((m, i) => m.color.setHex(GARLAND[i % GARLAND.length]).multiplyScalar(0.86 + Math.sin(t * 0.9 + i * 1.7) * 0.14));
  }
}
