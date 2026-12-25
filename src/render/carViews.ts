import * as THREE from 'three';
import type { Part, PartSpec } from '../sim/parts';
import type { Spot } from '../sim/machineJudge';
import { FONT, HAND_FONT, PAINT, PRINT, type Finish } from './look';
import { Sculpt, age, card, ease, paint, setHot } from './sculpt';

/** Under a bonnet. The engines are built standing against the wall: x to the right, z down, y towards you. */
export type CarKind = 'accu' | 'engine4' | 'engine8' | 'distributor' | 'plug' | 'coil' | 'injector' | 'gasket';
const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
/** The middle of each cylinder, seen from the middle of the engine. */
const X4 = [-3.3, -1.1, 1.1, 3.3];
export const cylinderAt = (kind: PartSpec['kind'], n: number): [number, number] => (kind === 'engine8' ? [X4[(n - 1) >> 1], n % 2 ? -2.2 : 2.2] : [X4[n - 1], 0]);
const TOWERS = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return v(Math.sin(a) * 0.86, 2.45, -Math.cos(a) * 0.86); });
/** 15, 31, 30, 50 and P, as in TERMINALS. */
const block = (x: number) => [v(x, 0.9, -2.6), v(x, 0.9, 3.4), v(x, 0.9, 2.1), v(x, 0.9, 0.8), v(x, 0.9, -1.5)];
export const CAR_TERMINALS: Record<CarKind, THREE.Vector3[]> = {
  accu: [v(-0.95, 1.98), v(0.95, 1.98)],
  engine4: [...block(6.1), ...X4.map((x) => v(x + 0.62, 1.0, -2.55)), ...X4.map((x) => v(x, 1.5, 0.55))],
  engine8: [...block(6.1), ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => { const [x, z] = cylinderAt('engine8', n); return v(x, 1.95, z * 1.58); })],
  distributor: [v(0, 2.45, 0), ...TOWERS], plug: [], coil: [], injector: [], gasket: [],
};
const each = <T,>(accu: T, engine: T, distributor: T, small: T): Record<CarKind, T> => ({ accu, engine4: engine, engine8: engine, distributor, plug: small, coil: small, injector: small, gasket: small });
export const CAR_FOOTPRINT = each(1.6, 6, 1.3, 0.5), CAR_GRIP = each(1.9, 1.6, 2.4, 0.7);
export const CAR_GRAB = each<[number, number, number]>([2.9, 1.6, 1.6], [11, 0.2, 6], [2.4, 2.2, 2.4], [0.9, 1.2, 0.9]), CAR_CONTACT = each<[number, number]>([3.8, 2.6], [1, 1], [1, 1], [1.2, 0.8]);
export const CAR_BULK: Partial<Record<CarKind, [number, number, number]>> = { accu: [1.45, 0.8, 1.6] };

const ALU: Finish = { colour: 0x9a9d98, surface: 'metal' }, IRON: Finish = { colour: 0x4a4e4f, surface: 'metal' }, LID: Finish = { colour: 0x7a2f28, surface: 'paint' }, RUST: Finish = { colour: 0x6d4a38, surface: 'metal' };
const PORCELAIN: Finish = { colour: 0xd8d4c6, surface: 'plastic' }, FUEL: Finish = { colour: 0x4d7f68, surface: 'plastic' };
type V3 = [number, number, number];

/** A spark plug standing on y = 0, tip down. */
const plugShape = (s: Sculpt, [x, y, z]: V3, r: V3 = [0, 0, 0], k = 1) => { const g = new Sculpt().cyl(0.09, 0.09, 0.3, PAINT.darkSteel, { p: [0, 0.15, 0] }, 10).cyl(0.17, 0.17, 0.16, PAINT.steel, { p: [0, 0.38, 0] }, 6).lathe([[0.12, 0.46], [0.1, 0.7], [0.08, 0.72], [0.08, 0.86], [0, 0.86]], PORCELAIN, {}, 14).cyl(0.045, 0.045, 0.12, PAINT.brass, { p: [0, 0.9, 0] }, 8).geometry(); g.applyMatrix4(new THREE.Matrix4().compose(v(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), v(k, k, k))); return s.merge(g); };
/** A coil that sits on its plug. */
const coilShape = (s: Sculpt, k = 1) => s.box(0.62 * k, 0.42 * k, 0.56 * k, PAINT.black, { p: [0, 0, -0.3 * k] }, 0.06).box(0.3 * k, 0.24 * k, 0.24 * k, PAINT.charcoal, { p: [0.4 * k, 0, -0.32 * k] }, 0.03).cyl(0.15 * k, 0.17 * k, 0.62 * k, PAINT.rubber, { p: [0, 0, 0.26 * k], r: [Math.PI / 2, 0, 0] }, 12).box(0.34 * k, 0.02, 0.14 * k, PAINT.ochre, { p: [0, 0.215 * k, -0.34 * k] }, 0.004);
const injectorShape = (s: Sculpt, k = 1) => s.cyl(0.13 * k, 0.13 * k, 0.5 * k, FUEL, { r: [Math.PI / 2, 0, 0] }, 12).cyl(0.07 * k, 0.07 * k, 0.3 * k, PAINT.brass, { p: [0, 0, -0.38 * k], r: [Math.PI / 2, 0, 0] }, 10).box(0.24 * k, 0.24 * k, 0.2 * k, PAINT.charcoal, { p: [0.14 * k, 0.06 * k, 0.02] }, 0.03);

export class CarView {
  readonly group = new THREE.Group();
  powered: boolean[] = [];
  readonly places = new Map<Spot, THREE.Vector3>();
  private touch = new Map<Spot, THREE.Object3D>();
  private hot: Spot | null = null;
  /** Coils or caps, which lift off when they are unplugged: where they sit and where they go. */
  private caps: { o: THREE.Object3D; on: THREE.Vector3; off: THREE.Vector3 }[] = [];
  private turning: { o: THREE.Object3D; by: number }[] = [];
  private shaking = new THREE.Group();
  private cam: THREE.Object3D | null = null;
  private way = 0;
  private slip = 0;

  constructor(readonly spec: PartSpec) {
    this.group.add(this.shaking);
    switch (spec.kind) {
      case 'accu': this.battery(); break;
      case 'engine4': this.four(); break;
      case 'engine8': this.eight(); break;
      case 'distributor': this.distributor(); break;
      case 'plug': this.shaking.add(plugShape(new Sculpt(), [0, 0.12, 0], [0, 0, 0.35], 1.15).mesh()); break;
      case 'coil': { const m = coilShape(new Sculpt(), 1.3).mesh(); m.rotation.x = Math.PI / 2; m.position.y = 0.72; this.shaking.add(m); break; }
      case 'injector': { const m = injectorShape(new Sculpt(), 1.6).mesh(); m.rotation.x = Math.PI / 2; m.position.y = 0.62; this.shaking.add(m); break; }
      case 'gasket': this.gasket(); break;
    }
  }

  private print(text: string, w: number, h: number, at: V3, o: { bg?: string; ink?: string; hand?: boolean; turn?: number; stand?: boolean } = {}) {
    const m = card(w, h, paint(Math.round(w * 170), Math.round(h * 170), (g) => {
      const { width, height } = g.canvas; g.fillStyle = o.bg ?? PRINT.card; g.fillRect(0, 0, width, height); g.fillStyle = o.ink ?? PRINT.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = height * 0.8; do g.font = `${o.hand ? 400 : 700} ${size}px ${o.hand ? HAND_FONT : FONT}`; while (g.measureText(text).width > width * 0.9 && (size *= 0.92) > 6);
      g.fillText(text, width / 2, height * 0.54); age(g, 0.6);
    }).texture);
    if (!o.stand) m.rotation.set(-Math.PI / 2, 0, o.turn ?? 0); m.position.set(...at); this.shaking.add(m); return m;
  }
  private posts(s: Sculpt, at: THREE.Vector3[], thick: number[] = []) {
    at.forEach((p, i) => { const k = thick.includes(i) ? 1.6 : 1; s.cyl(0.13 * k, 0.15 * k, 0.5, PAINT.black, { p: [p.x, p.y - 0.35, p.z] }, 12).cyl(0.05 * k, 0.05 * k, 0.24, PAINT.brass, { p: [p.x, p.y - 0.08, p.z] }, 8).ring(0.1 * k, 0.034 * k, PAINT.brass, { p: [p.x, p.y, p.z], r: [Math.PI / 2, 0, 0] }, 14); });
  }
  /** Something on the engine that can be pointed at. */
  private spot(name: Spot, o: THREE.Object3D, at: V3, box: V3) {
    const area = new THREE.Mesh(new THREE.BoxGeometry(...box), new THREE.MeshBasicMaterial({ visible: false })), holder = new THREE.Group();
    area.position.set(...at); area.name = 'grab'; holder.add(o, area); holder.traverse((c) => { c.userData.spot = name; });
    this.shaking.add(holder); this.touch.set(name, holder); this.places.set(name, v(...at));
  }
  private wheel(r: number, teeth: number, finish: Finish, at: V3, by: number, mark = false) {
    const s = new Sculpt().cyl(r, r, 0.3, finish, {}, 34).cyl(r * 0.34, r * 0.34, 0.4, PAINT.darkSteel, {}, 6);
    for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2; s.box(0.1, 0.3, 0.12, finish, { p: [Math.sin(a) * r, 0, -Math.cos(a) * r], r: [0, -a, 0] }, 0.01); }
    for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * Math.PI * 2; s.cyl(r * 0.15, r * 0.15, 0.31, PAINT.black, { p: [Math.sin(a) * r * 0.64, 0.005, -Math.cos(a) * r * 0.64] }, 12); }
    if (mark) s.box(0.09, 0.05, r * 0.5, PAINT.ivory, { p: [0, 0.16, -r * 0.72] }, 0.005);
    const g = new THREE.Group(); g.add(s.mesh()); g.position.set(...at); this.turning.push({ o: g, by }); return g;
  }

  private battery() {
    const s = new Sculpt().box(2.9, 1.45, 1.6, PAINT.black, { p: [0, 0.75, 0] }, 0.08).box(2.96, 0.22, 1.66, PAINT.charcoal, { p: [0, 1.5, 0] }, 0.05).box(3.1, 0.16, 1.8, PAINT.darkSteel, { p: [0, 0.06, 0] }, 0.03).rod([[-1.1, 1.6, -0.6], [-1, 1.86, -0.6], [1, 1.86, -0.6], [1.1, 1.6, -0.6]], 0.06, PAINT.rubber);
    for (let i = 0; i < 6; i++) s.cyl(0.12, 0.12, 0.06, PAINT.oxblood, { p: [-0.62 + i * 0.25, 1.63, 0.35] }, 12);
    for (const [x, colour] of [[-0.95, 0x9c2c20], [0.95, 0x2c2c30]] as const) s.cyl(0.26, 0.3, 0.12, { colour, surface: 'plastic' }, { p: [x, 1.66, 0] }).cyl(0.15, 0.18, 0.22, PAINT.steel, { p: [x, 1.8, 0] }, 14).ring(0.15, 0.05, PAINT.brass, { p: [x, 1.98, 0], r: [Math.PI / 2, 0, 0] }, 16);
    this.shaking.add(s.mesh());
    const face = card(2.7, 1.16, paint(460, 198, (g) => {
      g.fillStyle = '#c3b184'; g.fillRect(0, 0, 460, 198); g.fillStyle = '#5a2a24'; g.fillRect(0, 132, 460, 66); g.fillStyle = PRINT.ink; g.textAlign = 'left'; g.font = `700 88px ${FONT}`; g.fillText('12 V', 20, 100); g.textAlign = 'right'; g.font = `700 34px ${FONT}`; g.fillText('OX', 440, 52); g.font = `500 23px ${FONT}`; g.fillText('70 Ah, starts at 540 A', 440, 88);
      g.fillStyle = '#e2d6b4'; g.textAlign = 'left'; g.font = `400 34px ${HAND_FONT}`; g.fillText('van 3. Lights OFF, Herbert.', 20, 176, 420); age(g, 1.8);
    }).texture); face.position.set(0, 0.74, 0.812); this.shaking.add(face);
    this.print('+', 0.3, 0.3, [-1.24, 1.36, 0.842], { stand: true }); this.print('−', 0.3, 0.3, [1.24, 1.36, 0.842], { stand: true });
  }

  /** What both engines have on their right: starter, earth, start signal, ignition and pump. */
  private connections(s: Sculpt) {
    const at = CAR_TERMINALS.engine4.slice(0, 5);
    s.box(1.0, 0.9, 7.2, PAINT.charcoal, { p: [6.1, 0.0, 0.4] }, 0.06).cyl(0.62, 0.62, 2.4, PAINT.steel, { p: [5.0, -0.6, 3.2], r: [Math.PI / 2, 0, 0] }, 22).cyl(0.4, 0.4, 1.6, PAINT.darkSteel, { p: [5.0, 0.2, 2.9], r: [Math.PI / 2, 0, 0] }, 18);
    this.posts(s, at, [1, 2]);
    ['15', '31', '30', '50', 'pump'].forEach((n, i) => this.print(n, i === 4 ? 0.56 : 0.4, 0.24, [at[i].x, 0.465, at[i].z + 0.46], { bg: '#1f2226', ink: '#dcd3b8' }));
    this.print('starter', 0.86, 0.24, [6.12, 0.466, 2.78 + 1.42], { hand: true });
  }
  /** Belt pulleys and the wheel that times the valves, at the left end. */
  private frontEnd(top: number, bottom: number, x: number) {
    const belt = new Sculpt(), r1 = 0.9, r2 = 0.56, y = 0.4; belt.rod([[x - r1, y, top], [x - r2, y, bottom]], 0.07, PAINT.rubber).rod([[x + r1, y, top], [x + r2, y, bottom]], 0.07, PAINT.rubber);
    belt.ring(r1 + 0.05, 0.08, PAINT.rubber, { p: [x, y, top], r: [Math.PI / 2, 0, 0] }, 34).ring(r2 + 0.05, 0.08, PAINT.rubber, { p: [x, y, bottom], r: [Math.PI / 2, 0, 0] }, 26);
    belt.box(2.5, 1.5, bottom - top + 2.4, IRON, { p: [x, -0.6, (top + bottom) / 2] }, 0.1).box(0.26, 0.1, 0.34, PAINT.ivory, { p: [x, 0.42, top - r1 - 0.38] }, 0.01);
    this.shaking.add(belt.mesh());
    const cam = this.wheel(r1, 30, PAINT.steel, [x, y, top], 0.5, true), crank = this.wheel(r2, 15, PAINT.darkSteel, [x, y, bottom], 1); this.shaking.add(crank);
    return cam;
  }

  private four() {
    const s = new Sculpt();
    // sump, block with its ribs, head, and the red lid
    s.box(8.6, 2.2, 1.5, IRON, { p: [0, -0.4, 4.3] }, 0.2).box(9.2, 2.6, 2.5, IRON, { p: [0, -0.5, 2.4] }, 0.1).box(9.3, 2.7, 1.9, ALU, { p: [0, -0.3, -0.1] }, 0.08).box(9.0, 2.5, 1.1, LID, { p: [0, -0.4, -1.6] }, 0.14);
    for (let i = 0; i < 9; i++) s.box(0.16, 0.14, 2.1, IRON, { p: [-4 + i, 0.84, 2.45] }, 0.03);
    for (let i = 0; i < 6; i++) s.screw(-4.3 + i * 1.72, 0.86, -1.24, [0, 0, 0], 0.09);
    // exhaust pipes, all bent into one
    for (const [i, x] of X4.entries()) s.rod([[x, 0.9, 1.5], [x, 1.5, 1.8], [x * 0.82, 1.6, 2.7], [x * 0.35, 1.5, 3.8 + (i % 2) * 0.1]], 0.27, RUST).box(0.9, 0.16, 0.7, RUST, { p: [x, 0.94, 1.5] }, 0.03);
    s.rod([[-1.3, 1.45, 3.85], [0, 1.5, 4.0], [1.3, 1.45, 3.85]], 0.36, RUST).rod([[0, 1.4, 4], [0.1, 1.1, 5], [0.5, 0.2, 5.8], [0.8, -1, 6]], 0.34, RUST);
    // petrol rail
    s.rod([[-4.2, 1.42, -0.12], [4.5, 1.42, -0.12]], 0.1, PAINT.steel).rod([[4.5, 1.42, -0.12], [5, 1.3, -0.4], [5.3, 0.6, -1.4]], 0.08, PAINT.rubber);
    const t = CAR_TERMINALS.engine4;
    for (const p of t.slice(9)) s.cyl(0.22, 0.24, 0.5, PAINT.steel, { p: [p.x, p.y - 0.3, p.z] }, 6).cyl(0.19, 0.19, 0.06, PAINT.copper, { p: [p.x, p.y - 0.03, p.z] }, 18).cyl(0.11, 0.11, 0.02, PAINT.black, { p: [p.x, p.y + 0.02, p.z] }, 12);
    this.posts(s, t.slice(5, 9)); this.connections(s); this.shaking.add(s.mesh());
    for (const [i, x] of X4.entries()) {
      const n = i + 1;
      this.print(String(n), 0.44, 0.44, [x, 0.862, -1.6], { bg: '#7a2f28', ink: '#e2d6b4' });
      const coil = new THREE.Group(); coil.add(coilShape(new Sculpt()).mesh()); coil.position.set(x, 1.12, -2.25); this.caps.push({ o: coil, on: coil.position.clone(), off: v(x, 1.7, -3.15) });
      this.spot(`coil${n}`, coil, [x, 1.2, -2.5], [0.95, 0.8, 0.95]);
      this.spot(`plug${n}`, plugShape(new Sculpt(), [x, 0.95, -0.78], [0.5, 0, 0], 0.95).mesh(), [x, 1.25, -0.86], [0.75, 0.9, 0.62]);
      const inj = injectorShape(new Sculpt(), 0.85).mesh(); inj.position.set(x - 0.62, 1.42, 0.12); this.spot(`injector${n}`, inj, [x - 0.62, 1.42, 0.12], [0.52, 0.6, 0.85]);
      this.places.set(`exhaust${n}`, v(x, 1.7, 1.9));
    }
    this.cam = this.frontEnd(-1.2, 3.4, -6.1);
    this.spot('cam', this.cam, [-6.1, 0.6, -1.2], [2.1, 0.8, 2.1]);
    this.print('timing', 0.8, 0.24, [-6.1, 0.18, 0.86], { hand: true });
  }

  private eight() {
    const s = new Sculpt().box(9.6, 2.0, 7.2, IRON, { p: [0, -1.1, 0] }, 0.2).box(8.8, 1.2, 2.4, ALU, { p: [0, 0.1, 0] }, 0.2);
    for (const side of [-1, 1]) {
      s.box(9.4, 1.5, 2.2, ALU, { p: [0, -0.1, side * 2.4] }, 0.08).box(9.0, 0.7, 1.3, LID, { p: [0, 0.9, side * 2.2] }, 0.22);
      for (let i = 0; i < 5; i++) s.box(0.12, 0.08, 1.0, PAINT.steel, { p: [-4 + i * 2, 1.28, side * 2.2] }, 0.03);
      for (const x of X4) s.rod([[x, -0.2, side * 4.0], [x, -0.1, side * 4.4], [x * 0.96 + 0.4, -0.6, side * 4.75]], 0.24, RUST);
      s.rod([[-3.6, -0.7, side * 4.8], [4.2, -0.7, side * 4.8]], 0.32, RUST);
    }
    this.connections(s); this.shaking.add(s.mesh());
    for (let n = 1; n <= 8; n++) {
      const [x, z] = cylinderAt('engine8', n), side = n % 2 ? -1 : 1, t = CAR_TERMINALS.engine8[4 + n];
      this.print(String(n), 0.46, 0.46, [x, 1.262, z], { bg: '#7a2f28', ink: '#e2d6b4' });
      const cap = new THREE.Group(); cap.add(new Sculpt().cyl(0.17, 0.24, 1.3, PAINT.rubber, { p: [0, -0.4, 0] }, 14).ring(0.1, 0.034, PAINT.brass, { p: [0, 0.3, 0], r: [Math.PI / 2, 0, 0] }, 14).mesh()); cap.position.set(t.x, t.y - 0.3, t.z);
      this.caps.push({ o: cap, on: cap.position.clone(), off: v(t.x + 0.12, t.y + 0.35, t.z + side * 0.45) });
      this.spot(`coil${n}`, cap, [t.x, t.y - 0.4, t.z + side * 0.2], [0.72, 1.2, 0.72]);
      this.spot(`plug${n}`, plugShape(new Sculpt(), [x, 0.2, z * 1.38], [side * 0.9, 0, 0], 0.95).mesh(), [x, 0.75, z * 1.36], [0.72, 0.8, 0.42]);
      this.places.set(`exhaust${n}`, v(x, 0.1, side * 4.4));
    }
    this.cam = this.frontEnd(-1.1, 2.2, -6.0); this.shaking.add(this.cam);
    this.print('Order: 1 8 4 3 6 5 7 2', 3.2, 0.34, [3.0, 0.715, 0.62], { bg: '#c9b88a' }); this.print('do NOT touch. H.', 2, 0.28, [-3, 0.715, 0.6], { hand: true, turn: 0.04 });
  }

  private distributor() {
    const s = new Sculpt().cyl(0.72, 0.9, 1.5, ALU, { p: [0, 1.0, 0] }, 24).lathe([[1.16, 0], [1.16, 0.3], [0.95, 0.42], [0, 0.42]], PAINT.oxblood, { p: [0, 1.7, 0] }, 28);
    TOWERS.forEach((p) => s.cyl(0.15, 0.19, 0.34, PAINT.oxblood, { p: [p.x, 2.22, p.z] }, 14).ring(0.1, 0.034, PAINT.brass, { p: [p.x, p.y, p.z], r: [Math.PI / 2, 0, 0] }, 14));
    s.cyl(0.14, 0.18, 0.3, PAINT.black, { p: [0, 2.22, 0] }, 12).ring(0.1, 0.034, PAINT.brass, { p: [0, 2.45, 0], r: [Math.PI / 2, 0, 0] }, 14); this.shaking.add(s.mesh());
    TOWERS.forEach((p, i) => { const k = 0.52 / 0.86; this.print(String(i + 1), 0.21, 0.23, [p.x * k, 2.125, p.z * k], { bg: '#6d2f29', ink: '#e2d6b4' }); });
  }

  private gasket() {
    const shape = new THREE.Shape().moveTo(-1.1, -0.36).lineTo(1.1, -0.36).lineTo(1.1, 0.36).lineTo(-1.1, 0.36).closePath();
    for (let i = 0; i < 4; i++) shape.holes.push(new THREE.Path().absarc(-0.78 + i * 0.52, 0, 0.21, 0, Math.PI * 2, true));
    const m = new Sculpt().add(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }), PAINT.copper).mesh(); m.position.y = 0.5; m.rotation.x = -0.4; this.shaking.add(m);
  }

  setSpot(spot: Spot | null) {
    if (spot === this.hot) return;
    if (this.hot && this.touch.has(this.hot)) setHot(this.touch.get(this.hot)!, false);
    if (spot && this.touch.has(spot)) setHot(this.touch.get(spot)!, true);
    this.hot = spot;
  }
  get handle() { return this.places.get('cam') ?? this.group.position; }

  update(dt: number, p: Part, _amps: number, time: number, calm: boolean) {
    const step = Math.min(dt, 0.1), { go } = p;
    this.caps.forEach((c, i) => { const off = p.off?.includes(i + 1), to = off ? c.off : c.on; c.o.position.lerp(to, calm ? 1 : 1 - Math.exp(-16 * step)); });
    if (go?.kind !== 'engine') return;
    // Shown slower than it turns, or the wheels would seem to stand still.
    const seen = go.rpm / 60 / (1 + go.rpm / 240); this.way += seen * Math.PI * 2 * step;
    this.slip = ease(this.slip, ((p.set ?? 0) * Math.PI * 2) / 20, calm ? 1e3 : 14, step);
    // Standing still it comes to rest with the marks in line, so that they can be compared.
    if (go.rpm < 5) this.way = ease(this.way, Math.round(this.way / (Math.PI * 4)) * Math.PI * 4, 3, step);
    for (const w of this.turning) w.o.rotation.y = -(this.way * w.by + (w.o === this.cam ? this.slip : 0));
    const dead = go.rpm > 100 ? 1 - go.fires.filter(Boolean).length / go.fires.length : 0, k = calm ? 0 : Math.min(1, go.rpm / 500) * (0.008 + dead * 0.2);
    this.shaking.position.set(Math.sin(time * 41) * k * 0.6, 0, Math.sin(time * 33 + 1) * k * 0.5); this.shaking.rotation.y = Math.sin(time * 27) * k * 0.05;
  }
}
