import * as THREE from 'three';
import type { AntarMood } from '../game/antarMood';
import { FONT, PAINT, type Finish } from './look';
import { Sculpt, age, card, paint } from './sculpt';

/** On the bench supply, clear of its handle; in the factory at the far end of the cabinet's top. Same directions as the desk. */
export const ANTAR_AT: Record<'desk' | 'cabinet', [number, number, number]> = { desk: [-6.9, 1.885, -3.28], cabinet: [-7.2, 0, -3.6] };
const TURN: Record<'desk' | 'cabinet', number> = { desk: 0.42, cabinet: 0.12 };

/** Where the head sits on the gears, and how tall he is. */
const NECK = 0.93, TALL = 1.725, SIZE = 1.25;
const { antarGear: iron, antarSmall: small, antarSteel: steel, antarBoard: board, antarEdge: edge, antarDark: dark } = PAINT;
/** Print on the boards, and his screen. */
const INK = { board: '#231d1a', haze: '#5a4634', print: '#cfc6b4', copper: '#8a5c34', pad: '#b98a4e', label: '#c9bb98', navy: '#1d2a5c', screen: 0x141a38, eye: 0xf4f4f0 };

/** A gear lying flat, y = 0 in the middle. inner: how far the dish in it reaches. */
function gear(s: Sculpt, r: number, h: number, teeth: number, y: number, finish: Finish, inner = 0.7) {
  const shape = new THREE.Shape(), tall = Math.min(0.027, r * 0.11), n = teeth * 4;
  for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, q = r - tall + (i % 4 < 2 ? tall : -tall); if (i) shape.lineTo(Math.cos(a) * q, Math.sin(a) * q); else shape.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
  if (inner) { const hole = new THREE.Path(); hole.absarc(0, 0, r * inner, 0, Math.PI * 2); shape.holes.push(hole); }
  s.add(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -h / 2), finish, { p: [0, y, 0], r: [-Math.PI / 2, 0, 0] });
  if (inner) s.cyl(r * inner, r * inner, h * 0.5, dark, { p: [0, y, 0] }, 20);
}
/** A circuit board with its corners cut off, w by h around the origin. */
function outline(w: number, h: number, cut = 0.072) {
  const x = w / 2, y = h / 2, s = new THREE.Shape();
  s.moveTo(-x + cut, -y); s.lineTo(x - cut, -y); s.lineTo(x, -y + cut); s.lineTo(x, y - cut); s.lineTo(x - cut, y); s.lineTo(-x + cut, y); s.lineTo(-x, y - cut); s.lineTo(-x, -y + cut); s.closePath();
  return s;
}
function printed(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const geo = new THREE.ShapeGeometry(outline(w, h)), { position: p, uv } = geo.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  const flat = card(w, h, paint(512, 512, draw).texture); flat.geometry.dispose(); flat.geometry = geo;
  return flat;
}
let seed = 23; // his dirt is always in the same places
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function grime(g: CanvasRenderingContext2D) {
  g.fillStyle = INK.board; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 34; i++) { const x = rnd() * 512, y = rnd() * 512, r = 30 + rnd() * 70, c = g.createRadialGradient(x, y, 0, x, y, r); c.addColorStop(0, INK.haze + '66'); c.addColorStop(1, INK.haze + '00'); g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2); }
}
const LEFT = ['3V3', 'EN', 'VP', 'VN', '39', '34', '35', '32', '33', '25', '26', '27', '13', '14', '12'], RIGHT = ['GND', '23', '22', 'TX', 'RX', '21', '19', '18', '5', '17', '16', '4', '2', '15', '13'];
function front(g: CanvasRenderingContext2D) {
  grime(g); g.fillStyle = INK.print; g.font = `700 17px ${FONT}`;
  LEFT.forEach((t, i) => g.fillText(t, 36, 44 + i * 29.4)); g.textAlign = 'right'; RIGHT.forEach((t, i) => g.fillText(t, 478, 34 + i * 29.4)); g.textAlign = 'center';
  g.fillText('BOOT', 122, 436); g.fillText('EN', 353, 433);
  for (const [x, y, w, h] of [[91, 12, 30, 7], [91, 34, 30, 7], [95, 64, 7, 22], [113, 64, 7, 22], [95, 90, 7, 18], [113, 90, 7, 18], [396, 34, 8, 22], [418, 34, 8, 22], [396, 64, 8, 22], [418, 64, 8, 22], [396, 90, 8, 18], [418, 90, 8, 18], [200, 420, 17, 5], [222, 420, 13, 5], [200, 433, 17, 5], [222, 433, 13, 5], [260, 420, 15, 5], [260, 433, 15, 5]]) g.fillRect(x, y, w, h);
  g.fillStyle = '#b5372a'; g.fillRect(268, 423, 5, 11); g.strokeStyle = INK.print; g.lineWidth = 1.5; g.strokeRect(173, 422, 17, 13); g.strokeRect(297, 422, 21, 13);
  for (const x of [95, 319]) { g.fillStyle = '#a79c8c'; g.fillRect(x, 449, 54, 50); g.fillStyle = '#17130f'; g.beginPath(); g.arc(x + 27, 474, 13, 0, 7); g.fill(); }
  g.fillStyle = '#9c8f80'; g.fillRect(182, 448, 94, 60); g.fillStyle = '#4b4038'; g.fillRect(194, 484, 6, 14); g.fillRect(254, 484, 6, 14);
  age(g);
}
function back(g: CanvasRenderingContext2D) {
  grime(g); g.lineWidth = 2.2; g.strokeStyle = INK.copper;
  for (let i = 0; i < 26; i++) { let x = 50 + rnd() * 400, y = 40 + rnd() * 430; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 2; k++) { if ((i + k) % 2) x = Math.min(462, Math.max(46, x + (rnd() - 0.5) * 220)); else y = Math.min(476, Math.max(36, y + (rnd() - 0.5) * 220)); g.lineTo(x, y); } g.stroke(); g.fillStyle = INK.print; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.fillStyle = INK.board; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
  g.fillStyle = INK.print; for (let i = 0; i < 9; i++) { g.fillRect(307, 73 + i * 10.4, 7, 6); g.fillRect(422, 73 + i * 10.4, 7, 6); }
  for (const x of [91, 127, 163, 385, 421]) { g.fillRect(x, 384, 19, 8); g.fillRect(x, 398, 19, 8); }
  for (let i = 0; i < 15; i++) for (const x of [20, 492]) { g.fillStyle = INK.pad; g.beginPath(); g.arc(x, 42 + i * 30.6, 9, 0, 7); g.fill(); g.fillStyle = INK.print; g.beginPath(); g.arc(x, 42 + i * 30.6, 4.5, 0, 7); g.fill(); }
  g.font = `600 13px ${FONT}`; g.fillText('REV 2.1   2019', 58, 490);
  // the sticker with his maker's mark: drawn in the coordinates of the picture it was taken from
  g.save(); g.scale(512 / 784, 512 / 797); g.translate(-408, -137);
  g.fillStyle = INK.label; g.beginPath(); g.moveTo(628, 446); g.lineTo(975, 450); g.lineTo(971, 685); g.lineTo(625, 681); g.fill();
  const leaf = (x: number, y: number, c: number[]) => { g.beginPath(); g.moveTo(x, y); for (let i = 0; i < c.length; i += 6) g.bezierCurveTo(c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5]); g.fill(); };
  g.fillStyle = INK.navy;
  leaf(790, 465, [835, 468, 860, 488, 868, 520, 878, 552, 892, 575, 902, 596, 858, 592, 838, 562, 828, 528, 820, 500, 808, 478, 790, 465]);
  leaf(805, 503, [765, 504, 738, 520, 723, 546, 712, 562, 704, 578, 695, 590, 742, 590, 768, 574, 781, 545, 790, 525, 797, 512, 805, 503]);
  leaf(792, 528, [815, 531, 828, 547, 832, 565, 836, 577, 840, 586, 843, 594, 818, 592, 807, 572, 803, 555, 800, 543, 797, 535, 792, 528]);
  g.fillRect(641, 594, 317, 3); g.font = `700 31px ${FONT}`; g.textAlign = 'center'; g.fillText('ATHAR UNIT-01', 799, 641, 220);
  g.restore(); age(g);
}

/** Antar: the head of a circuit board on a neck of gears. He keeps you company and does nothing else. */
export class Antar {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private neck = new THREE.Group();
  private head = new THREE.Group();
  private rings: THREE.Mesh[] = [];
  private wheels: THREE.Mesh[] = [];
  private eyes: THREE.Mesh[] = [];
  private roll = 0;

  constructor() {
    this.group.add(this.body); this.group.scale.setScalar(SIZE); this.body.add(this.neck, this.head);
    const ring = (y: number, build: (s: Sculpt) => void) => { const s = new Sculpt(); build(s); const m = s.mesh({ rim: false }); m.position.y = y; this.rings.push(m); this.neck.add(m); };
    ring(0, (s) => { gear(s, 0.218, 0.07, 26, 0.035, small, 0); gear(s, 0.307, 0.13, 22, 0.137, iron); s.cyl(0.14, 0.14, 0.08, small, { p: [0, 0.2, 0] }); });
    ring(0.2, (s) => { gear(s, 0.219, 0.06, 24, 0.035, small); gear(s, 0.29, 0.12, 21, 0.127, iron); s.cyl(0.14, 0.14, 0.09, small, { p: [0, 0.18, 0] }); });
    ring(0.4, (s) => { gear(s, 0.195, 0.06, 22, 0.037, small); gear(s, 0.271, 0.13, 19, 0.137, iron); s.cyl(0.13, 0.13, 0.1, small, { p: [0, 0.2, 0] }); });
    ring(0.6, (s) => { s.ring(0.15, 0.014, iron, { p: [0, 0.012, 0], r: [Math.PI / 2, 0, 0] }, 20); gear(s, 0.15, 0.09, 14, 0.05, small, 0); gear(s, 0.211, 0.1, 16, 0.14, iron); s.cyl(0.128, 0.128, 0.16, iron, { p: [0, 0.25, 0] }, 20).cyl(0.155, 0.155, 0.02, steel, { p: [0, 0.3, 0] }, 20); });

    // ---- head: y = 0 is the top of the neck, the face looks along z ----
    const s = new Sculpt(), mid = 0.355, zFront = 0.35, zBack = -0.21, plate = (w: number, h: number, y: number, z: number) => {
      s.add(new THREE.ExtrudeGeometry(outline(w, h), { depth: 0.042, bevelEnabled: false }).translate(0, 0, -0.021), board, { p: [0, y, z] });
      for (const x of [-1, 1]) s.box(0.006, h - 0.15, 0.042, edge, { p: [x * (w / 2 + 0.001), y, z] }, 0.001);
    };
    plate(0.838, 0.881, mid, zFront - 0.021); plate(0.784, 0.797, 0.39, zBack + 0.021);
    s.box(0.66, 0.74, 0.5, dark, { p: [0, 0.38, 0.07] }, 0.01);
    s.box(0.32, 0.205, 0.03, dark, { p: [-0.024, 0.687, zFront + 0.012] }, 0.006); // the radio module over his forehead
    for (const [w, h, x, y] of [[0.63, 0.03, 0, 0.243], [0.63, 0.03, 0, -0.243], [0.03, 0.487, 0.3, 0], [0.03, 0.487, -0.3, 0]]) s.box(w, h, 0.036, iron, { p: [x - 0.009, mid - 0.025 + y, zFront + 0.016] }, 0.006);
    for (let i = 0; i < 15; i++) for (const x of [-0.396, 0.391]) s.ball(0.0155, edge, { p: [x, 0.748 - i * 0.0527, zFront], s: [1, 1, 0.7] });
    for (const x of [-0.31, 0.31]) for (const y of [0.704, 0.077]) s.cyl(0.018, 0.018, 0.03, steel, { p: [x, y, zBack - 0.012], r: [Math.PI / 2, 0, 0] }, 8);
    for (const x of [-1, 1]) for (let i = 0; i < 11; i++) { // rollers along both sides, each with little teeth at its ends
      const y = 0.735 - i * 0.0672, long = [0.34, 0.36, 0.44, 0.46, 0.46, 0.46, 0.45, 0.45, 0.44, 0.4, 0.32][i], z = zFront - 0.05 - long / 2;
      s.cyl(0.029, 0.029, long, steel, { p: [x * 0.355, y, z], r: [Math.PI / 2, 0, 0] }, 9);
      for (const e of [-1, 1]) s.cyl(0.036, 0.036, 0.034, iron, { p: [x * 0.355, y, z + e * (long / 2 - 0.03)], r: [Math.PI / 2, 0.3 * i, 0] }, 6);
    }
    this.head.add(s.mesh({ rim: false }));
    const face = printed(0.838, 0.881, front), rear = printed(0.784, 0.797, back);
    face.position.set(0, mid, zFront + 0.002); rear.position.set(0, 0.39, zBack - 0.002); rear.rotation.y = Math.PI;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.572, 0.43), new THREE.MeshBasicMaterial({ color: INK.screen })); screen.position.set(-0.009, mid - 0.025, zFront + 0.008);
    this.head.add(face, rear, screen);
    const white = new THREE.MeshBasicMaterial({ color: INK.eye }), oval = new THREE.CircleGeometry(0.073, 28);
    for (let i = 0; i < 2; i++) { const e = new THREE.Mesh(oval, white); this.eyes.push(e); this.head.add(e); }
    for (const x of [-1, 1]) for (const [r, h, teeth, y, z, out] of [[0.216, 0.075, 20, 0.415, 0.187, 0.44], [0.088, 0.04, 12, 0.665, -0.1, 0.415]]) {
      const w = new Sculpt(); gear(w, r, h, teeth, 0, steel, 0);
      if (r > 0.1) w.cyl(0.092, 0.092, 0.02, iron, { p: [0, h / 2 + 0.006, 0] }, 18).cyl(0.06, 0.066, 0.03, steel, { p: [0, h / 2 + 0.025, 0] }, 16).cyl(0.024, 0.03, 0.03, steel, { p: [0, h / 2 + 0.05, 0] }, 12); else w.cyl(0.022, 0.022, 0.03, iron, { p: [0, h / 2 + 0.012, 0] }, 6);
      const m = w.mesh({ rim: false }), hub = new THREE.Group(); hub.position.set(x * out, y, z); hub.rotation.z = -x * Math.PI / 2; hub.add(m); this.wheels.push(m); this.head.add(hub);
    }
    this.group.traverse((o) => { o.raycast = () => {}; }); // the cursor goes right through him
    this.stand('desk');
  }

  stand(where: 'desk' | 'cabinet') { this.group.position.set(...ANTAR_AT[where]); this.group.rotation.y = TURN[where]; }

  update(dt: number, time: number, { pose: p }: AntarMood, calm: boolean) {
    const { body, neck, head } = this, idle = calm ? 0 : Math.sin(time * 1.7), tall = 1 - 0.2 * p.squash + idle * 0.006;
    body.position.set(p.slide, p.hop, 0); body.rotation.set(0, p.spin, 0); body.rotateZ(-p.sway);
    neck.scale.set(1 + 0.06 * p.squash, tall, 1 + 0.06 * p.squash);
    head.position.y = NECK * tall; head.rotation.set(p.nod, p.turn, -p.tilt + idle * 0.008);
    this.rings.forEach((r, i) => { r.rotation.y = i * 0.4 + p.wind * [0.5, -1, 1.3, -0.4][i]; });
    // the wheels on his ears turn with whatever he does
    this.roll += dt * (calm ? 0 : 0.25 + 7 * Math.abs(p.wind) + 9 * p.hop);
    this.wheels.forEach((w, i) => { w.rotation.y = (i % 2 ? -2.4 : 1) * this.roll; });
    this.eyes.forEach((e, i) => { e.position.set(-0.009 + (i ? 1 : -1) * 0.122 + p.eyesX * 0.07, 0.31 + p.eyesY * 0.06, 0.3605); e.scale.set(1, Math.max(0.07, 0.92 * p.open), 1); });
  }
  /** Just above his head, wherever he is: the place for his name. */
  above(out: THREE.Vector3) { return this.group.localToWorld(out.set(this.body.position.x, this.body.position.y + TALL + 0.08 - (NECK - this.head.position.y), 0)); }
}
