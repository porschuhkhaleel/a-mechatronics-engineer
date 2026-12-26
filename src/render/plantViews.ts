import * as THREE from 'three';
import { OVERLOAD } from '../content/plantData';
import type { Part, PartSpec } from '../sim/parts';
import { FONT, HAND_FONT, PAINT, PRINT, SIGNAL, type Finish } from './look';
import { Sculpt, age, card, ease, easeVec, paint } from './sculpt';

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
export type PlantKind = 'grid' | 'isolator' | 'fuses' | 'contactor' | 'overload' | 'press';
const X3 = [-0.72, 0, 0.72], EDGE = 1.18, OUT = 0.62;
const above = X3.map((x) => v(x, OUT, -EDGE)), below = X3.map((x) => v(x, OUT, EDGE));

/** Where the clips go, in the order of TERMINALS. Everything here hangs on a wall: y comes out of it, z runs down. */
export const PLANT_TERMINALS: Record<PlantKind, THREE.Vector3[]> = {
  grid: [-1.04, -0.52, 0, 0.52, 1.04].map((x) => v(x, 0.5, 0.62)),
  isolator: [...above, ...below], fuses: [...above, ...below],
  contactor: [v(-1.34, OUT, -EDGE), v(-1.34, OUT, EDGE), ...above, ...below, v(1.34, OUT, -EDGE), v(1.34, OUT, EDGE), v(1.86, OUT, -EDGE), v(1.86, OUT, EDGE)],
  overload: [...above, ...below, v(1.4, OUT, -0.84), v(1.4, OUT, -0.28), v(1.4, OUT, 0.28), v(1.4, OUT, 0.84)],
  press: [v(-2.95, 0.9, -1.5), v(-2.95, 0.9, -0.95), v(-2.95, 0.9, -0.4), v(-2.95, 0.9, 0.15), v(1.05, 1.0, -4.5), v(1.05, 1.0, -2.5)],
};
export const PLANT_FOOTPRINT: Record<PlantKind, number> = { grid: 1.35, isolator: 1.3, fuses: 1.3, contactor: 1.75, overload: 1.5, press: 3 };
export const PLANT_GRIP: Record<PlantKind, number> = { grid: 0.7, isolator: 1.3, fuses: 1.1, contactor: 1.2, overload: 1, press: 2 };
export const PLANT_GRAB: Record<PlantKind, [number, number, number]> = { grid: [2.6, 0.5, 1.1], isolator: [2.2, 1.3, 1.9], fuses: [2.2, 1.0, 1.9], contactor: [2.9, 1.1, 1.9], overload: [2.2, 0.8, 1.9], press: [4.2, 1.2, 8.2] };
export const PLANT_CONTACT: Record<PlantKind, [number, number]> = { grid: [3.4, 1.9], isolator: [3.1, 3.3], fuses: [3.1, 3.3], contactor: [4.6, 3.4], overload: [3.7, 3.3], press: [6, 11] };
export const PLANT_BULK: Partial<Record<PlantKind, [number, number, number]>> = { grid: [1.3, 0.42, 0.5], isolator: [1.02, 0.86, 0.9], fuses: [1.02, 0.86, 0.9], contactor: [1.2, 0.86, 1.0], overload: [1.08, 0.86, 0.75], press: [2.2, 5, 0.8] };

const cream = '#dcd3b8', dark = '#1f2226';
const BODY: Finish = { colour: 0x3b4147, surface: 'plastic' }, LIGHT: Finish = { colour: 0xb9b6a8, surface: 'plastic' }, YELLOW: Finish = { colour: 0xd9a72c, surface: 'plastic' }, RED: Finish = { colour: 0xb23226, surface: 'plastic' };
const PICKLE: Finish = { colour: 0x6f8338, surface: 'rubber' };

/** A jar of gherkins, standing on y = 0. The lid comes separately. */
export function jarShape(s: Sculpt, p: [number, number, number], size = 1, lid = false): Sculpt {
  const [x, y, z] = p;
  for (let i = 0; i < 5; i++) { const a = i * 1.26; s.ball(0.13 * size, i % 2 ? PICKLE : { colour: 0x5a6f2e, surface: 'rubber' }, { p: [x + Math.cos(a) * 0.17 * size, y + 0.4 * size, z + Math.sin(a) * 0.17 * size], s: [0.85, 2.4, 0.85], r: [0.1 * (i - 2), 0, 0.08 * (i % 3 - 1)] }); }
  s.cyl(0.36 * size, 0.36 * size, 0.06 * size, { colour: 0x8a9a6a, surface: 'plastic' }, { p: [x, y + 0.03 * size, z] }, 18).cyl(0.3 * size, 0.36 * size, 0.12 * size, { colour: 0x9fae84, surface: 'plastic' }, { p: [x, y + 0.82 * size, z] }, 18)
    .cyl(0.375 * size, 0.375 * size, 0.3 * size, { colour: 0xd8ceb4, surface: 'paper' }, { p: [x, y + 0.36 * size, z] }, 18);
  if (lid) s.cyl(0.33 * size, 0.33 * size, 0.13 * size, { colour: 0xb5402f, surface: 'metal' }, { p: [x, y + 0.93 * size, z] }, 18);
  return s;
}

/** What hangs in the cabinet of the factory, and the press. Shows what the simulation says and decides nothing itself. */
/** The padlock hangs on its hook below the isolator, or through the knob. */
const HOOK = new THREE.Vector3(-0.55, 0.42, 2.15), SHACKLED = new THREE.Vector3(0, 1.24, 0.5);

export class PlantView {
  readonly group = new THREE.Group();
  powered: boolean[] = [];
  private turn: THREE.Object3D | null = null;
  private slide: THREE.Object3D | null = null;
  private knob: THREE.Object3D | null = null;
  private lock: THREE.Object3D | null = null;
  private lid: THREE.Object3D | null = null;
  private jar: THREE.Object3D | null = null;
  private lights: THREE.MeshBasicMaterial[] = [];
  private window: { texture: THREE.CanvasTexture; g: CanvasRenderingContext2D; text: string } | null = null;
  private lidded = -1;
  private fresh = 1;

  constructor(readonly spec: PartSpec) {
    const s = new Sculpt();
    switch (spec.kind) {
      case 'grid': this.grid(s); break;
      case 'isolator': this.isolator(s); break;
      case 'fuses': this.fuses(s, spec.amps); break;
      case 'contactor': this.contactor(s); break;
      case 'overload': this.overload(s); break;
      case 'press': this.press(s, spec.as === 'stamp'); break;
    }
  }

  // ---- small pieces ----
  /** Screw terminals with the loop a clip bites, standing out of the wall. */
  private posts(s: Sculpt, at: THREE.Vector3[]) {
    for (const p of at) s.cyl(0.13, 0.15, p.y - 0.12, PAINT.black, { p: [p.x, (p.y - 0.12) / 2, p.z] }, 12).cyl(0.045, 0.045, 0.2, PAINT.brass, { p: [p.x, p.y - 0.06, p.z] }, 8).ring(0.1, 0.034, PAINT.brass, { p: [p.x, p.y, p.z], r: [Math.PI / 2, 0, 0] }, 14);
  }
  /** A printed label facing whoever stands in front. */
  private print(text: string, w: number, h: number, x: number, y: number, z: number, o: { bg?: string; ink?: string; hand?: boolean; to?: THREE.Object3D } = {}) {
    const m = card(w, h, paint(Math.round(w * 180), Math.round(h * 180), (g) => {
      const { width, height } = g.canvas;
      g.fillStyle = o.bg ?? PRINT.card; g.fillRect(0, 0, width, height); g.fillStyle = o.ink ?? PRINT.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = height * 0.78;
      do g.font = `${o.hand ? 400 : 700} ${size}px ${o.hand ? HAND_FONT : FONT}`; while (g.measureText(text).width > width * 0.92 && (size *= 0.92) > 6);
      g.fillText(text, width / 2, height * 0.54); age(g, 0.5);
    }).texture);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); (o.to ?? this.group).add(m); return m;
  }
  private names(names: string[], at: THREE.Vector3[], dz: (i: number) => number, y: number, w = 0.36) { names.forEach((n, i) => this.print(n, w, 0.21, at[i].x, y, at[i].z + dz(i), { bg: dark, ink: cream })); }
  private light(x: number, y: number, z: number, r = 0.08) {
    const m = new THREE.MeshBasicMaterial({ color: 0x20261f }), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 14), m);
    o.position.set(x, y, z); this.group.add(o); this.lights.push(m);
  }
  private shine(i: number, on: boolean, colour = 0xffc23a) { this.lights[i]?.color.setHex(on ? colour : 0x20261f); }
  private moving(s: Sculpt, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.group) { const g = new THREE.Group(); g.position.set(x, y, z); g.add(s.mesh()); parent.add(g); return g; }
  /** A little window whose words change. */
  private words(w: number, h: number, x: number, y: number, z: number) {
    const d = paint(Math.round(w * 180), Math.round(h * 180), () => {}), m = card(w, h, d.texture);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); this.group.add(m); this.window = { ...d, text: '?' };
  }
  private say(text: string, bg = cream, ink = PRINT.ink) {
    const d = this.window; if (!d || d.text === text) return;
    d.text = text; const { g, texture } = d, { width, height } = g.canvas;
    g.fillStyle = bg; g.fillRect(0, 0, width, height); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${height * 0.72}px ${FONT}`; g.fillText(text, width / 2, height * 0.54, width * 0.92); texture.needsUpdate = true;
  }

  // ---- models ----
  private grid(s: Sculpt) {
    const at = PLANT_TERMINALS.grid;
    s.box(2.7, 0.3, 1.3, PAINT.black, { p: [0, 0.16, 0] }, 0.05);
    [0x6b4326, 0x2a2a2e, 0x8b8b8e, 0x2f5a94, 0x4c8a3a].forEach((colour, i) => {
      s.box(0.46, 0.34, 0.62, { colour, surface: 'plastic' }, { p: [at[i].x, 0.36, -0.12] }, 0.04).screw(at[i].x, 0.55, -0.26, [0, 0, 0], 0.09)
        .rod([[at[i].x, 0.4, -0.35], [at[i].x, 0.42, -0.7], [at[i].x * 0.6, 0.3, -1.2], [at[i].x * 0.5, 0.05, -1.7]], 0.075, { colour, surface: 'rubber' });
    });
    s.box(0.12, 0.35, 0.05, YELLOW, { p: [at[4].x - 0.12, 0.361, -0.12] }, 0.01);
    this.posts(s, at); this.group.add(s.mesh());
    this.names(['L1', 'L2', 'L3', 'N', 'PE'], at, () => -0.62, 0.552, 0.4);
    this.print('Incoming 400 V. Always live.', 2.5, 0.25, 0, 0.03, 1.0, { bg: '#c9a32e' });
  }
  private isolator(s: Sculpt) {
    s.box(2.1, 0.72, 1.8, LIGHT, { p: [0, 0.37, 0] }, 0.08).cyl(0.66, 0.7, 0.1, YELLOW, { p: [0, 0.77, 0] }, 28).cyl(0.52, 0.52, 0.04, YELLOW, { p: [0, 0.84, 0] }, 28);
    this.posts(s, PLANT_TERMINALS.isolator); this.group.add(s.mesh());
    this.names(['L1', 'L2', 'L3', 'T1', 'T2', 'T3'], PLANT_TERMINALS.isolator, (i) => (i < 3 ? 0.42 : -0.42), 0.735);
    this.print('ON', 0.3, 0.2, 0, 0.735, -0.79, { bg: '#b9b6a8' }); this.print('OFF', 0.36, 0.2, 0.86, 0.735, 0.02, { bg: '#b9b6a8' });
    // The knob: upright is on, across is off.
    this.turn = this.moving(new Sculpt().cyl(0.44, 0.47, 0.14, RED, { p: [0, 0.07, 0] }, 26).box(0.26, 0.26, 1.04, RED, { p: [0, 0.24, 0] }, 0.07).box(0.07, 0.02, 0.34, PAINT.ivory, { p: [0, 0.375, -0.3] }, 0.005), 0, 0.86, 0);
    const lock = new Sculpt().rod([[-0.16, 0, 0.1], [-0.16, 0.02, -0.18], [0, 0.02, -0.32], [0.16, 0.02, -0.18], [0.16, 0, 0.1]], 0.045, PAINT.steel).box(0.52, 0.2, 0.44, { colour: 0xa8322a, surface: 'paint' }, { p: [0, 0, 0.28] }, 0.05).cyl(0.055, 0.055, 0.02, PAINT.black, { p: [0, 0.105, 0.3] }, 10);
    this.lock = this.moving(lock, 0, 1.24, 0.5);
    const tag = card(0.92, 1.24, paint(166, 224, (g) => {
      g.fillStyle = '#d8ceb4'; g.fillRect(0, 0, 166, 224); g.fillStyle = '#a8322a'; g.fillRect(0, 0, 166, 62); g.fillStyle = '#efe6cf'; g.textAlign = 'center'; g.font = `700 36px ${FONT}`; g.fillText('Do not', 83, 28, 150); g.fillText('switch on', 83, 56, 150);
      g.fillStyle = '#27324a'; g.font = `400 38px ${HAND_FONT}`; g.fillText('My hands', 83, 108); g.fillText('are in here.', 83, 144, 150); g.font = `400 30px ${HAND_FONT}`; g.fillText('The new one', 83, 194); age(g, 1.2);
    }).texture);
    tag.rotation.set(-Math.PI / 2, 0, 0.12); tag.position.set(0.1, 0.03, 1.12); this.lock.add(tag);
    const area = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 1.9).translate(0.05, 0.1, 0.7), new THREE.MeshBasicMaterial({ visible: false })); area.name = 'grab'; this.lock.add(area);
    this.lock.traverse((o) => { o.userData.lock = true; }); this.lock.position.copy(HOOK);
    this.group.add(new Sculpt().rod([[HOOK.x, 0, HOOK.z - 0.3], [HOOK.x, 0.42, HOOK.z - 0.3], [HOOK.x, 0.5, HOOK.z - 0.4]], 0.04, PAINT.steel).mesh());
  }
  private fuses(s: Sculpt, amps: number) {
    s.box(2.1, 0.5, 1.8, PAINT.charcoal, { p: [0, 0.26, 0] }, 0.06);
    for (const x of X3) s.box(0.56, 0.24, 0.98, LIGHT, { p: [x, 0.6, 0] }, 0.05).cyl(0.17, 0.19, 0.12, { colour: 0x3d5f86, surface: 'plastic' }, { p: [x, 0.76, 0.18] }, 16).screw(x, 0.83, 0.18, [0, 0, 0], 0.07);
    this.posts(s, PLANT_TERMINALS.fuses); this.group.add(s.mesh());
    this.names(['1', '3', '5', '2', '4', '6'], PLANT_TERMINALS.fuses, (i) => (i < 3 ? 0.42 : -0.42), 0.515, 0.24);
    X3.forEach((x) => { this.print(`${amps} A`, 0.44, 0.22, x, 0.725, -0.24); });
  }
  private contactor(s: Sculpt) {
    const at = PLANT_TERMINALS.contactor;
    s.box(3.75, 0.36, 1.9, BODY, { p: [0.26, 0.19, 0] }, 0.05).box(2.2, 0.34, 1.6, BODY, { p: [0, 0.5, 0] }, 0.05).box(1.7, 0.24, 1.0, LIGHT, { p: [0, 0.76, 0] }, 0.05).box(0.9, 0.2, 1.3, { colour: 0x5a636a, surface: 'plastic' }, { p: [1.6, 0.46, 0] }, 0.04);
    this.posts(s, at); this.group.add(s.mesh());
    this.names(['A1', 'A2', '1', '3', '5', '2', '4', '6', '13', '14', '21', '22'], at, (i) => (at[i].z < 0 ? 0.31 : -0.31), 0.385, 0.32);
    // the armature: a grey bridge that sinks in when the coil pulls
    this.slide = this.moving(new Sculpt().box(0.9, 0.2, 0.42, PAINT.ochre, {}, 0.04).box(0.7, 0.02, 0.05, PAINT.black, { p: [0, 0.105, 0] }, 0.005), 0, 0.98, 0.1);
    this.words(0.52, 0.24, 0, 0.885, -0.33); this.print('9 A   coil 24 V DC', 1.5, 0.17, 0, 0.885, 0.42, { bg: '#b9b6a8' });
  }
  private overload(s: Sculpt) {
    const at = PLANT_TERMINALS.overload;
    s.box(3.0, 0.3, 1.9, BODY, { p: [0.3, 0.16, 0] }, 0.05).box(2.1, 0.44, 1.5, LIGHT, { p: [0, 0.48, 0] }, 0.05).cyl(0.4, 0.42, 0.05, PAINT.charcoal, { p: [-0.5, 0.72, 0.02] }, 28);
    this.posts(s, at); this.group.add(s.mesh());
    this.names(['1', '3', '5', '2', '4', '6', '95', '96', '97', '98'], at, (i) => (i > 5 ? 0 : i < 3 ? 0.3 : -0.3), 0.325, 0.26);
    for (const m of this.group.children.slice(-4)) { m.position.x = 0.92; m.position.y = 0.712; } // the numbers of the trip contacts stand beside them
    for (let i = 0; i <= 7; i++) { const a = dial(OVERLOAD.min + i * 0.4), r = 0.54; this.print((OVERLOAD.min + i * 0.4).toFixed(1), 0.2, 0.12, -0.5 + Math.sin(a) * r, 0.706, 0.02 - Math.cos(a) * r, { bg: '#b9b6a8' }); }
    this.knob = this.moving(new Sculpt().cyl(0.26, 0.29, 0.14, { colour: 0x2f5a94, surface: 'plastic' }, { p: [0, 0.07, 0] }, 20).box(0.05, 0.02, 0.24, PAINT.ivory, { p: [0, 0.145, -0.12] }, 0.004), -0.5, 0.74, 0.02);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.95), new THREE.MeshBasicMaterial({ visible: false })); grip.name = 'grab'; grip.userData.knob = true; this.knob.add(grip); this.knob.children[0].traverse((o) => { o.userData.knob = true; });
    this.print('A', 0.14, 0.16, -0.5, 0.706, 0.44, { bg: '#b9b6a8' });
    this.words(0.72, 0.26, 0.42, 0.706, -0.1); this.light(0.42, 0.72, 0.22, 0.1);
  }
  private press(s: Sculpt, stamp: boolean) {
    const frame: Finish = stamp ? { colour: 0x2f5f78, surface: 'paint' } : PAINT.rackGreen, head: Finish = stamp ? { colour: 0x2f5f78, surface: 'paint' } : PAINT.hammertone;
    // table, two columns and a head: z runs down, so the table is at +z
    s.box(4.4, 1.7, 0.4, frame, { p: [0, 0.2, 2.6] }, 0.06).box(0.5, 1.3, 5.6, frame, { p: [-1.5, 0.1, 5.5] }, 0.05).box(0.5, 1.3, 5.6, frame, { p: [1.5, 0.1, 5.5] }, 0.05).box(3.0, 0.6, 0.3, frame, { p: [0, 0.1, 6.8] }, 0.04)
      .cyl(0.17, 0.17, 6.4, PAINT.steel, { p: [-1.6, 0.4, -0.7], r: [Math.PI / 2, 0, 0] }, 16).cyl(0.17, 0.17, 6.4, PAINT.steel, { p: [1.6, 0.4, -0.7], r: [Math.PI / 2, 0, 0] }, 16)
      .box(4.4, 1.5, 0.7, head, { p: [0, 0.3, -2.0] }, 0.07).cyl(0.62, 0.62, 2.6, PAINT.steel, { p: [0, 0.5, -3.5], r: [Math.PI / 2, 0, 0] }, 26).box(1.5, 1.5, 0.3, PAINT.charcoal, { p: [0, 0.5, -4.8] }, 0.05).box(1.5, 1.5, 0.3, PAINT.charcoal, { p: [0, 0.5, -2.45] }, 0.05)
      .box(4.7, 0.1, 0.12, YELLOW, { p: [0, 1.08, 2.42] }, 0.02).cyl(0.5, 0.54, 0.16, PAINT.steel, { p: [0, 0.3, 2.34], r: [Math.PI / 2, 0, 0] }, 24);
    // little box with the terminals of the two position sensors
    s.box(0.9, 0.7, 2.5, PAINT.charcoal, { p: [-2.95, 0.36, -0.68] }, 0.05).box(0.5, 0.2, 0.3, PAINT.steel, { p: [-2.4, 0.3, -1.7] }, 0.02);
    const t = PLANT_TERMINALS.press; this.posts(s, t.slice(0, 4));
    for (const p of t.slice(4)) s.cyl(0.14, 0.16, 0.42, PAINT.steel, { p: [p.x, p.y - 0.24, p.z] }, 6).cyl(0.15, 0.15, 0.1, { colour: 0x2f5a94, surface: 'plastic' }, { p: [p.x, p.y - 0.03, p.z] }, 16).cyl(0.08, 0.08, 0.02, PAINT.black, { p: [p.x, p.y + 0.02, p.z] }, 12).box(0.7, 0.24, 0.24, PAINT.steel, { p: [p.x - 0.35, p.y - 0.4, p.z] }, 0.03);
    this.group.add(s.mesh());
    ['24 V', '0 V', 'up', 'down'].forEach((n, i) => this.print(n, 0.5, 0.2, t[i].x, 0.72, t[i].z + 0.255, { bg: '#39453f', ink: cream }));
    ['A', 'B'].forEach((n, i) => this.print(n, 0.24, 0.24, t[4 + i].x + 0.34, 0.92, t[4 + i].z, { bg: '#2f5a94', ink: cream }));
    this.print(stamp ? 'Crate stamp' : 'Lid press', stamp ? 2.2 : 1.8, 0.4, 0, 1.06, -2.0, { bg: stamp ? '#c79a2c' : '#c9b88a' }); this.print(stamp ? 'fingers: still 10' : 'fingers: 10 / 10', 1.7, 0.24, 0, 1.06, 2.66, { hand: true });
    this.light(-2.62, 0.74, -1.72, 0.07); this.light(-2.62, 0.74, 0.42, 0.07);
    if (stamp) {
      // a wide foot, and crates that wait for their lid
      this.slide = this.moving(new Sculpt().cyl(0.17, 0.17, 2.4, PAINT.steel, { p: [0, 0, -1.2], r: [Math.PI / 2, 0, 0] }, 14).box(3.7, 0.9, 0.34, YELLOW, { p: [0, -0.1, 0.1] }, 0.05).box(2.3, 1.5, 0.24, PAINT.darkSteel, { p: [0, 0, 0.38] }, 0.04).box(0.9, 0.7, 0.06, PAINT.rubber, { p: [0, 0, 0.52] }, 0.02), 0, 0.5, -0.9);
      const c = new Sculpt(), wood = PAINT.rawWood; for (const d of [-0.62, 0.62]) for (const h of [0.24, 0.68, 1.12]) c.box(2.3, 0.36, 0.09, wood, { p: [0, h, d] }, 0.015); for (const d of [-1.1, 1.1]) c.box(0.1, 1.3, 1.24, PAINT.walnut, { p: [d, 0.67, 0] }, 0.02);
      c.box(2.2, 0.08, 1.2, wood, { p: [0, 0.06, 0] }, 0.01); for (const x of [-0.66, 0, 0.66]) for (const d of [-0.3, 0.3]) jarShape(c, [x, 0.12, d], 0.95, true);
      this.jar = new THREE.Group(); this.jar.rotation.x = -Math.PI / 2; this.jar.position.set(0, 0.6, 2.4); this.jar.add(c.mesh()); this.group.add(this.jar);
      const l = new Sculpt(); for (const d of [-0.44, 0, 0.44]) l.box(2.36, 0.1, 0.4, wood, { p: [0, 0, d] }, 0.015); for (const x of [-0.8, 0.8]) l.box(0.24, 0.08, 1.3, PAINT.walnut, { p: [x, 0.08, 0] }, 0.01);
      this.lid = new THREE.Group(); this.lid.add(l.mesh()); this.jar.add(this.lid);
      return;
    }
    this.slide = this.moving(new Sculpt().cyl(0.17, 0.17, 2.4, PAINT.steel, { p: [0, 0, -1.2], r: [Math.PI / 2, 0, 0] }, 14).box(3.7, 0.9, 0.34, PAINT.ochre, { p: [0, -0.1, 0.1] }, 0.05).cyl(0.62, 0.62, 0.3, PAINT.rubber, { p: [0, 0, 0.4], r: [Math.PI / 2, 0, 0] }, 24), 0, 0.5, -0.9);
    this.jar = new THREE.Group(); this.jar.rotation.x = -Math.PI / 2; this.jar.position.set(0, 0.4, 2.24);
    this.jar.add(jarShape(new Sculpt(), [0, 0, 0], 1.5).mesh()); this.group.add(this.jar);
    this.lid = new THREE.Group(); this.lid.add(new Sculpt().cyl(0.52, 0.52, 0.2, { colour: 0xb5402f, surface: 'metal' }, {}, 24).ring(0.52, 0.03, PAINT.steel, { p: [0, -0.1, 0], r: [Math.PI / 2, 0, 0] }, 24).mesh()); this.jar.add(this.lid);
  }

  // ---- every frame ----
  update(dt: number, p: Part, _amps: number, time: number, calm: boolean) {
    const kind = this.spec.kind, step = Math.min(dt, 0.1);
    if (kind === 'isolator') {
      this.turn!.rotation.y = ease(this.turn!.rotation.y, p.closed ? 0 : -Math.PI / 2, 26, step);
      const { lock } = this; if (lock) easeVec(lock.position, p.locked ? SHACKLED : HOOK, calm ? 1e3 : 13, step);
    }
    if (kind === 'contactor') { this.slide!.position.y = ease(this.slide!.position.y, p.closed ? 0.85 : 0.98, 60, step); this.say(p.closed ? 'in' : 'out', p.closed ? '#c9b45a' : cream); }
    if (kind === 'overload') {
      this.knob!.rotation.y = ease(this.knob!.rotation.y, -dial(p.set ?? 2.6), 18, step);
      this.say(p.tripped ? 'tripped' : 'ready', p.tripped ? '#b5402f' : cream, p.tripped ? '#efe6cf' : PRINT.ink); this.shine(0, !!p.tripped, SIGNAL.warning);
    }
    const { go } = p;
    if (kind === 'press' && go?.kind === 'press') {
      const x = go.rod.x, way = 1.1;
      this.slide!.position.z = -0.9 + x * way; this.shine(0, !!p.on?.[0]); this.shine(1, !!p.on?.[1]);
      if (this.lidded !== go.lidded) { if (this.lidded >= 0) this.fresh = 0; this.lidded = go.lidded; }
      // The finished jar slides away once the press is up, and an open one takes its place.
      if (this.fresh < 1 && x < 0.3) this.fresh = Math.min(1, this.fresh + (calm ? 1 : dt * 0.9));
      const f = this.fresh, leaving = f < 0.5;
      this.jar!.position.x = f >= 1 ? 0 : leaving ? f * 2 * 4.2 : -(1 - (f - 0.5) * 2) * 4.2;
      this.jar!.visible = f >= 1 || Math.abs(this.jar!.position.x) < 3.4;
      const gap = Math.max(0, 1.09 - x * way), on = leaving && f < 1; // the lid lies loose until the pad pushes it down
      this.lid!.position.set(on ? 0 : 0.03, on ? 1.4 : 1.4 + Math.min(0.12, gap), 0); this.lid!.rotation.z = on ? 0 : Math.min(0.12, gap) * (1 + (calm ? 0 : Math.sin(time * 40) * 0.1 * Math.min(1, Math.abs(go.rod.v))));
    }
  }
  /** Where the padlock is, seen from the part. */
  get lockSpot() { return this.lock?.position ?? this.group.position; }
  /** Where a finger goes to work it, seen from the part. */
  get handle() { return (this.knob ?? this.turn)?.position ?? this.group.position; }
}
/** The dial of the overload relay, in radians from straight up. */
const dial = (amps: number) => -2.1 + ((amps - OVERLOAD.min) / (OVERLOAD.max - OVERLOAD.min)) * 4.2;
