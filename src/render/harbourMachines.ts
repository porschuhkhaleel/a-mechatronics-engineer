import * as THREE from 'three';
import { FONT, PAINT, PRINT, solid, type Finish } from './look';
import { Sculpt, age, card, dress, paint } from './sculpt';
import { jarShape } from './plantViews';

/** The machines of Works 2. Each stands to the right of the same motor and belt as the ones in the old hall. */
export type HarbourMachine = 'elevator' | 'wrapper' | 'cooler' | 'compressor';
export const isHarbour = (m: string): m is HarbourMachine => ['elevator', 'wrapper', 'cooler', 'compressor'].includes(m);
type V3 = [number, number, number];
export interface Stand {
  /** Everything of it that never moves. */
  fixed: Sculpt; floor: number;
  /** Something else that can only be looked at. */
  add(o: THREE.Object3D): void;
  /** What the machine moves, and the box in which a hand can feel it. */
  load(o: THREE.Object3D, at: V3, box: V3): void;
  /** Every frame, with the speed of the big pulley. */
  move(fn: (dt: number, out: number) => void): void;
}
const f = (colour: number, surface: Finish['surface'] = 'paint'): Finish => ({ colour, surface });
const TEAL = f(0x2f6f78), SAND = f(0xb9b7a4), YELLOW = f(0xc99a28), FRAME = f(0x37474f), FLAT = Math.PI / 2;

function sign(text: string, w: number, h: number, back: string, ink: string): THREE.Mesh {
  const W = Math.round(w * 130), H = Math.round(h * 130);
  return card(w, h, paint(W, H, (g) => { g.fillStyle = back; g.fillRect(0, 0, W, H); g.fillStyle = ink; g.textAlign = 'center'; g.font = `700 ${Math.round(H * 0.6)}px ${FONT}`; g.fillText(text, W / 2, H * 0.72, W - 24); age(g); }).texture);
}
const at = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };

export function buildHarbour(machine: HarbourMachine, s: Stand) {
  ({ elevator, wrapper, cooler, compressor })[machine](s);
}

/** Crates ride up one side of a tower on little shelves. The shelves come back down empty. */
function elevator({ fixed, floor, add, load, move }: Stand) {
  const left = 3.5, right = 7.1, mid = (left + right) / 2, r = (right - left) / 2, low = floor + 1.9, high = 3.1, z = -0.35;
  // the tower: four posts, braces, a hood at the top and rails for the chain
  for (const x of [left - 1.55, right + 1.55]) for (const d of [-1.7, 0.95]) fixed.box(0.32, high + r + 0.9 - floor, 0.32, TEAL, { p: [x, (high + r + 0.9 + floor) / 2, d] }, 0.03);
  for (const y of [floor + 0.2, high + r + 0.8]) fixed.box(right - left + 3.4, 0.34, 0.34, TEAL, { p: [mid, y, 0.95] }, 0.03).box(right - left + 3.4, 0.34, 0.34, TEAL, { p: [mid, y, -1.7] }, 0.03);
  for (let i = 0; i < 3; i++) fixed.box(0.16, 4.3, 0.1, TEAL, { p: [right + 1.55, floor + 2.2 + i * 2.75, -0.4], r: [i % 2 ? 0.65 : -0.65, 0, 0] }, 0.02);
  fixed.box(right - left + 3.6, 0.9, 2.9, FRAME, { p: [mid, high + r + 1.2, -0.4] }, 0.1).box(1.7, 1.3, 1.5, FRAME, { p: [0.55, 0.6, -0.65] }, 0.08).box(right - left + 3, 9.4, 0.12, f(0x26343c), { p: [mid, 0.4, -1.86] }, 0.02)
    .box(0.24, high - low, 0.2, PAINT.darkSteel, { p: [left, (low + high) / 2, -1.4] }, 0.02).box(0.24, high - low, 0.2, PAINT.darkSteel, { p: [right, (low + high) / 2, -1.4] }, 0.02);
  // crates wait on rollers at the bottom, and leave on rollers at the top
  for (let i = 0; i < 7; i++) fixed.cyl(0.13, 0.13, 1.9, PAINT.steel, { p: [9.2 + i * 0.36, high + 0.2 - i * 0.06, z], r: [FLAT, 0, 0] }, 12);
  for (const d of [-1.05, 1.05]) fixed.box(2.8, 0.3, 0.1, YELLOW, { p: [10.3, high + 0.1, z + d], r: [0, 0, -0.16] }, 0.02);
  fixed.box(0.22, high - floor, 0.22, TEAL, { p: [11.3, (high + floor) / 2 - 0.2, z] }, 0.03);
  add(at(sign('Up to the ship', 3.4, 0.62, '#c99a28', PRINT.ink), mid, high + r + 1.2, 1.08));

  const sprocket = () => { const w = new Sculpt().cyl(r - 0.12, r - 0.12, 0.2, PAINT.darkSteel, { r: [FLAT, 0, 0] }, 36).cyl(0.42, 0.42, 0.4, YELLOW, { r: [FLAT, 0, 0] }, 20); for (let i = 0; i < 6; i++) { const t = (i * Math.PI) / 3; w.cyl(0.32, 0.32, 0.22, f(0x26343c), { p: [Math.cos(t) * 1.02, Math.sin(t) * 1.02, 0], r: [FLAT, 0, 0] }, 14).box(0.2, 0.26, 0.18, PAINT.darkSteel, { p: [Math.cos(t + 0.4) * (r - 0.08), Math.sin(t + 0.4) * (r - 0.08), 0], r: [0, 0, t + 0.4] }, 0.02); } return w.box(0.14, 0.7, 0.02, PAINT.ivory, { p: [0, 1.1, 0.12] }, 0.004).mesh(); };
  const moving = new THREE.Group(), wheels = [low, high].map((y) => { const w = sprocket(); w.position.set(mid, y, -1.2); moving.add(w); return w; });
  const chain = new Sculpt(); for (const x of [left, right]) chain.box(0.12, high - low, 0.14, PAINT.steel, { p: [x, (low + high) / 2, -1.12] }, 0.02); moving.add(chain.mesh());
  const shelf = new Sculpt().box(2.0, 0.12, 1.5, YELLOW, { p: [0, 0, 0.1] }, 0.02).box(0.16, 1.0, 0.12, YELLOW, { p: [0, 0.45, -0.66] }, 0.02).cyl(0.14, 0.14, 0.3, PAINT.steel, { p: [0, 0.85, -0.72], r: [FLAT, 0, 0] }, 12).geometry();
  const c = new Sculpt(); for (const side of [-0.55, 0.55]) for (const h of [0.2, 0.56]) c.box(1.6, 0.27, 0.08, PAINT.rawWood, { p: [0, h, side] }, 0.015); for (const side of [-0.78, 0.78]) c.box(0.09, 0.7, 1.14, PAINT.walnut, { p: [side, 0.38, 0] }, 0.02);
  c.box(1.5, 0.08, 1.1, PAINT.rawWood, { p: [0, 0.08, 0] }, 0.01); for (const x of [-0.46, 0, 0.46]) for (const d of [-0.26, 0.26]) jarShape(c, [x, 0.13, d], 0.68, true); const crate = c.geometry();
  const straight = high - low, round = Math.PI * r, long = 2 * straight + 2 * round, N = 6;
  const cars = Array.from({ length: N }, () => { const g = new THREE.Group(), full = dress(new THREE.Mesh(crate, solid)); full.position.set(0, 0.07, 0.1); g.add(dress(new THREE.Mesh(shelf, solid)), full); moving.add(g); return { g, full }; });
  load(moving, [left + 0.4, -0.4, z], [2.8, 6.2, 1.9]);
  // one crate rolls away for every shelf that gets to the top
  const off = new THREE.Mesh(crate, solid); add(off);
  let way = 0;
  move((dt, out) => {
    way += out * dt * 0.42; wheels.forEach((w) => { w.rotation.z = -way / r; });
    cars.forEach(({ g, full }, i) => {
      const q = (((way + (i * long) / N) % long) + long) % long, top = q - straight, down = top - round, bottom = down - straight;
      let x = left, y = low + q;
      if (bottom > 0) { const t = bottom / r; x = mid + Math.cos(t) * r; y = low - Math.sin(t) * r; } else if (down > 0) { x = right; y = high - down; } else if (top > 0) { const t = top / r; x = mid - Math.cos(t) * r; y = high + Math.sin(t) * r; }
      g.position.set(x, y - 0.6, z); full.visible = down < 0.7 || bottom > round * 0.72;
    });
    const each = long / N, k = ((((way - straight - round - 0.7) % each) + each) % each) / each;
    off.position.set(right + 0.4 + k * 3.8, high - 0.95 + Math.min(1, k * 5) * 1.35 - k * 0.55, z); off.rotation.z = -0.16 * Math.min(1, k * 4); off.visible = k < 0.92;
  });
}

/** A pallet goes round, and a roll of film climbs up and down beside it. */
function wrapper({ fixed, floor, add, load, move }: Stand) {
  const c: V3 = [4.7, floor + 0.95, -0.2], mast = 9.3, tall = 4.9;
  fixed.cyl(2.95, 3.05, 0.5, TEAL, { p: [c[0], floor + 0.3, c[2]] }, 48).box(4.4, 0.5, 2.2, TEAL, { p: [8.1, floor + 0.3, c[2]] }, 0.05).box(1.7, 8.9, 0.5, FRAME, { p: [mast, floor + 4.6, -1.0] }, 0.06);
  for (const d of [-0.6, 0.6]) fixed.box(0.2, 8.7, 0.5, SAND, { p: [mast + d, floor + 4.6, -0.6] }, 0.03);
  fixed.box(2.0, 0.6, 1.3, FRAME, { p: [mast, floor + 9.2, -0.8] }, 0.08).box(3.4, 1.5, 1.4, TEAL, { p: [0.9, floor + 0.95, -0.7] }, 0.08).box(1.6, 3.2, 1.2, TEAL, { p: [-0.1, -0.9, -0.8] }, 0.08);
  for (let i = 0; i < 9; i++) fixed.box(0.5, 0.42, 0.03, i % 2 ? PAINT.black : YELLOW, { p: [6.2 + i * 0.5, floor + 0.3, c[2] + 1.11] }, 0.004);
  add(at(sign('Pallet wrapper', 2.9, 0.56, '#2f4a56', '#e4e2d2'), 1.1, floor + 1.1, 0.02));

  // the pallet, stacked by the nephew
  const disc = new THREE.Group(), p = new Sculpt().cyl(2.75, 2.75, 0.18, PAINT.darkSteel, { p: [0, -0.32, 0] }, 48);
  for (const d of [-1.45, 0, 1.45]) p.box(3.6, 0.26, 0.4, PAINT.rawWood, { p: [0, -0.1, d] }, 0.02); for (let i = 0; i < 6; i++) p.box(0.5, 0.1, 3.4, PAINT.rawWood, { p: [-1.5 + i * 0.6, 0.08, 0] }, 0.01);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = -0.82 + i * 1.64, z = -0.82 + j * 1.64, y = 0.74 + k * 1.18; p.box(1.58, 1.14, 1.58, k === 2 && i ? f(0x8c6f45, 'paper') : PAINT.card, { p: [x, y, z], r: [0, (((i + j * 2 + k * 3) % 5) - 2) * 0.018, 0] }, 0.03).box(1.6, 0.05, 0.2, PAINT.paper, { p: [x, y + 0.57, z] }, 0.005); }
  p.box(0.9, 0.5, 0.02, PAINT.paper, { p: [0.8, 3.2, 1.63] }, 0.004).box(0.9, 0.5, 0.02, PAINT.paper, { p: [-0.8, 0.8, -1.63] }, 0.004);
  disc.add(p.mesh());
  const film = new THREE.MeshLambertMaterial({ color: 0xbfe2ea, transparent: true, opacity: 0.34, depthWrite: false }), skin = new THREE.Mesh(new THREE.CylinderGeometry(2.36, 2.36, 1, 4, 1, true, Math.PI / 4), film); film.side = THREE.DoubleSide; disc.add(skin);
  // the carriage with its roll, and the strip on its way to the pallet
  const cart = new THREE.Group(); cart.add(new Sculpt().box(1.7, 1.5, 0.4, YELLOW, { p: [0, 0, 0] }, 0.05).cyl(0.42, 0.42, 1.3, f(0xc9e6ea, 'plastic'), { p: [-0.75, 0, 0.75] }, 24).cyl(0.12, 0.12, 1.7, PAINT.steel, { p: [-0.75, 0, 0.75] }, 12).box(1.0, 0.12, 0.9, YELLOW, { p: [-0.5, -0.82, 0.55] }, 0.03).mesh());
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.0), film), all = new THREE.Group(); disc.position.set(c[0], c[1], c[2]); all.add(disc, cart, strip);
  load(all, [c[0], c[1] + 2.4, 0.6], [4.6, 4.8, 3.4]);
  let way = 0;
  move((dt, out) => {
    way += out * dt * 0.28; disc.rotation.y = -way;
    // up and down once in ten turns, and then a new pallet
    const f = (((way / (Math.PI * 20)) % 1) + 1) % 1, up = f < 0.5 ? f * 2 : 2 - f * 2, y = 0.6 + up * (tall - 1.1), done = f < 0.5 ? y + 0.5 : tall + 0.15;
    cart.position.set(mast - 0.2, c[1] + y, -0.25); skin.scale.y = done; skin.position.y = 0.12 + done / 2;
    // the film leaves the roll and touches the corner that is nearest to it
    const a = ((((-way % FLAT) + FLAT) % FLAT)) - Math.PI / 4, cx = c[0] + Math.cos(a) * 2.36, cz = c[2] + Math.abs(Math.sin(a)) * 2.0 + 0.4, x = mast - 1.15, z = 0.5;
    strip.position.set((cx + x) / 2, c[1] + y, (cz + z) / 2); strip.scale.x = Math.hypot(x - cx, z - cz); strip.rotation.y = -Math.atan2(z - cz, x - cx);
  });
}

/** The fan that keeps sixty thousand jars cold. It is as tall as you are, and it blows at you. */
function cooler({ fixed, floor, add, load, move }: Stand) {
  const c: V3 = [5.2, 0.2, 0], r = 3.05, ice = f(0xcfe2e8, 'matte');
  fixed.box(8.4, 9.0, 0.3, SAND, { p: [c[0], c[1] - 0.1, -1.7] }, 0.05).ring(r + 0.24, 0.26, TEAL, { p: [c[0], c[1], 0.35] }, 60).ring(r + 0.24, 0.2, TEAL, { p: [c[0], c[1], -1.3] }, 60).cyl(r + 0.1, r + 0.1, 0.1, f(0x16222a), { p: [c[0], c[1], -1.5], r: [FLAT, 0, 0] }, 48);
  for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) fixed.box(1.9, 1.9, 1.9, SAND, { p: [c[0] + x * 3.35, c[1] + y * 3.55, -0.75] }, 0.1);
  for (let i = 0; i < 20; i++) { const t = (i / 20) * Math.PI * 2; fixed.box(0.12, 0.9, 1.7, TEAL, { p: [c[0] + Math.cos(t) * (r + 0.25), c[1] + Math.sin(t) * (r + 0.25), -0.5], r: [0, 0, t] }, 0.02); }
  for (const x of [-2.9, 2.9]) fixed.box(0.7, 1.4, 1.9, FRAME, { p: [c[0] + x, floor + 0.7, -0.7] }, 0.05);
  // the shaft comes in through a box beside it
  fixed.box(2.0, 1.5, 1.3, TEAL, { p: [0.6, 0.6, -0.7] }, 0.08);
  // a grid in front: three thin rings on four arms, wide enough to see everything and to stop a hand
  for (const q of [1.0, 1.9, 2.75]) fixed.ring(q, 0.035, PAINT.steel, { p: [c[0], c[1], 0.62] }, 48); for (let i = 0; i < 4; i++) fixed.box(0.07, r * 2 + 0.5, 0.07, PAINT.steel, { p: [c[0], c[1], 0.6], r: [0, 0, (i * Math.PI) / 4] }, 0.01);
  // ice where the damp air comes past
  for (let i = 0; i < 26; i++) { const x = -3.9 + i * 0.31, h = 0.35 + ((i * 7) % 5) * 0.16; fixed.cyl(0.09, 0.01, h, ice, { p: [c[0] + x, c[1] + 4.35 - h / 2, 0.16] }, 7); if (i % 3 === 0) fixed.ball(0.3, ice, { p: [c[0] + x, c[1] + 4.45, 0.0], s: [1.5, 0.45, 0.8] }); }
  // a cold pipe that grows white
  fixed.rod([[9.7, floor + 0.4, -0.5], [9.8, 1.5, -0.5], [9.75, 4.1, -0.6], [8.4, 4.6, -0.8]], 0.2, ice).rod([[10.4, floor + 0.4, -0.5], [10.5, 1.5, -0.5], [10.45, 4.6, -0.6], [8.4, 5.1, -0.9]], 0.15, PAINT.copper);
  add(at(sign('Cold store. Two degrees.', 4.2, 0.6, '#1f4d5a', '#e4eef0'), c[0], floor + 0.55, 0.4));

  const rotor = new THREE.Group(), w = new Sculpt().cyl(0.62, 0.7, 0.9, YELLOW, { r: [FLAT, 0, 0] }, 28).ball(0.6, YELLOW, { p: [0, 0, 0.42], s: [1, 1, 0.5] });
  for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2; w.box(1.35, 2.25, 0.09, i ? PAINT.binGrey : PAINT.ivory, { p: [Math.sin(t) * 1.72, Math.cos(t) * 1.72, 0], r: [0, 0.55, -t] }, 0.04); }
  rotor.add(w.mesh()); rotor.position.set(c[0], c[1], -0.45);
  // ribbons on the grid: the quickest way to see from far away whether it blows
  const strips = [-2.0, -0.7, 0.8, 2.1].map((x, i) => { const g = new THREE.Group(), m = new Sculpt().box(0.16, 1.5, 0.02, i % 2 ? f(0xc4452f, 'cloth') : f(0xe0ddd0, 'cloth'), { p: [0, -0.75, 0] }, 0.004).mesh({ rim: false }); g.add(m); g.position.set(c[0] + x, c[1] + 0.4 - (i % 2) * 1.2, 0.7); add(g); return g; });
  load(rotor, c, [5.2, 5.2, 1.0]);
  let way = 0, wind = 0;
  move((dt, out) => { way += out * dt * 0.5; rotor.rotation.z = -way; wind += (Math.min(1, Math.abs(out) / 6) - wind) * Math.min(1, dt * 3); strips.forEach((g, i) => { g.rotation.x = -wind * (1.25 + Math.sin(way * 1.7 + i * 2) * 0.16); g.rotation.z = wind * Math.sin(way * 2.1 + i) * 0.1; }); });
}

/** A rotor with a thread on it, like a very fat screw that lies on its side. */
function screwRotor(long: number, core: number, turns: number, way: 1 | -1, finish: Finish): Sculpt {
  const s = new Sculpt().cyl(core, core, long, finish, { r: [0, 0, FLAT] }, 26);
  for (let k = 0; k < 3; k++) {
    const pts = Array.from({ length: 46 }, (_, i) => { const u = i / 45, t = way * u * turns * Math.PI * 2 + (k * Math.PI * 2) / 3; return new THREE.Vector3((u - 0.5) * long, Math.cos(t) * (core + 0.12), Math.sin(t) * (core + 0.12)); });
    s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.21, 7), k ? finish : PAINT.brass);
  }
  return s;
}
/** Two screws that turn into each other and push the air along, into a tank as tall as the wall. */
function compressor({ fixed, floor, add, load, move }: Stand) {
  const hull = f(0x3f7a85), tank = f(0x4f6470), tx = 9.7, y = 0.55, z = -0.35, long = 4.6, x = 3.9;
  // the tall tank, with a ladder nobody is allowed to use
  fixed.cyl(1.45, 1.45, 7.6, tank, { p: [tx, 0.1, -0.7] }, 40).ball(1.45, tank, { p: [tx, 3.9, -0.7], s: [1, 0.5, 1] }).ball(1.45, tank, { p: [tx, -3.7, -0.7], s: [1, 0.35, 1] });
  for (const d of [-2.6, 0, 2.6]) fixed.cyl(1.49, 1.49, 0.13, PAINT.darkSteel, { p: [tx, d, -0.7] }, 40); for (const d of [-0.95, 0.95]) fixed.box(0.3, 1.1, 0.4, PAINT.darkSteel, { p: [tx + d, floor + 0.5, -0.2] }, 0.04);
  for (const d of [-0.3, 0.3]) fixed.cyl(0.04, 0.04, 6.6, YELLOW, { p: [tx + 0.75 + d, 0.6, 0.62] }, 8); for (let i = 0; i < 11; i++) fixed.cyl(0.035, 0.035, 0.6, YELLOW, { p: [tx + 0.75, -2.4 + i * 0.6, 0.62], r: [0, 0, FLAT] }, 8);
  fixed.cyl(0.52, 0.52, 0.16, PAINT.brass, { p: [tx - 0.55, 1.5, 0.78], r: [FLAT, 0, 0] }, 28).cyl(0.44, 0.44, 0.02, PAINT.paper, { p: [tx - 0.55, 1.5, 0.87], r: [FLAT, 0, 0] }, 28).box(0.05, 0.38, 0.02, PAINT.black, { p: [tx - 0.46, 1.6, 0.89], r: [0, 0, -0.6] }, 0.004);
  // the machine: a base, a housing with its front cut open, and pipes
  fixed.box(7.0, 1.0, 2.4, FRAME, { p: [x, floor + 0.55, -0.5] }, 0.06).box(5.9, 2.0, 2.0, hull, { p: [x, -2.55, -0.6] }, 0.12).box(long + 1.3, 3.9, 0.3, hull, { p: [x, y - 0.05, -1.6] }, 0.08);
  for (const d of [-1, 1]) fixed.box(0.5, 3.9, 2.0, hull, { p: [x + d * (long / 2 + 0.45), y - 0.05, -0.6] }, 0.1); for (const d of [-1, 1]) fixed.box(long + 1.4, 0.34, 2.0, hull, { p: [x, y - 0.05 + d * 1.95, -0.6] }, 0.08);
  for (let i = 0; i < 9; i++) fixed.box(0.1, 0.36, 1.9, FRAME, { p: [x - 2 + i * 0.5, y + 2.25, -0.6] }, 0.01);
  fixed.cyl(0.85, 0.85, 1.4, SAND, { p: [x - 1.3, y + 3.1, -0.6] }, 28).cyl(0.95, 0.95, 0.2, PAINT.black, { p: [x - 1.3, y + 3.85, -0.6] }, 28);
  fixed.rod([[x + 1.7, y + 2, -0.6], [x + 1.7, y + 3.5, -0.6], [x + 2.4, y + 4.1, -0.6], [tx - 0.9, y + 4.1, -0.7], [tx, y + 3.9, -0.7]], 0.2, PAINT.copper).cyl(0.3, 0.3, 0.3, PAINT.brass, { p: [x + 1.7, y + 2.5, -0.6] }, 8);
  fixed.cyl(0.15, 0.15, 1.6, PAINT.steel, { p: [0.55, y, -0.6], r: [0, 0, FLAT] }, 12);
  add(at(sign('Air. Still not a seat.', 3.6, 0.6, '#dccfa6', '#25414a'), x, -2.4, 0.43));
  const moving = new THREE.Group(), a = new THREE.Group(), b = new THREE.Group(); a.add(screwRotor(long, 0.6, 1.5, 1, PAINT.steel).mesh()); b.add(screwRotor(long, 0.6, 1.5, -1, PAINT.darkSteel).mesh());
  a.position.set(x, y + 0.82, z - 0.1); b.position.set(x, y - 0.82, z - 0.1); moving.add(a, b);
  load(moving, [x, y, 0.1], [long, 3.6, 1.8]);
  // a green lamp would lie. A pointer on the shaft does not.
  let way = 0;
  move((dt, out) => { way += out * dt * 0.4; a.rotation.x = way; b.rotation.x = -way; });
}
