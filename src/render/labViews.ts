import * as THREE from 'three';
import { BELT } from '../content/labData';
import type { Go, LampColour, Part, PartSpec } from '../sim/parts';
import { INPUTS, OUTPUTS } from '../sim/plc';
import { FONT, HAND_FONT, PAINT, PRINT, SIGNAL, solidMaterial, type Finish } from './look';
import { site } from './site';
import { Sculpt, age, card, dress, ease, paint, type Drawing } from './sculpt';

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const row = (n: number, at: (i: number) => THREE.Vector3) => Array.from({ length: n }, (_, i) => at(i));
export type LabKind = 'psu' | 'lamp' | 'horn' | 'sensor' | 'pwm' | 'plc' | 'button' | 'mixer' | 'belt' | 'air' | 'valve' | 'cylinder' | 'island' | 'gantry' | 'reed';

/** Where the clips and the hoses go, in the order of TERMINALS. */
export const LAB_TERMINALS: Record<LabKind, THREE.Vector3[]> = {
  psu: [v(-0.36, 0.36, 0.95), v(0.36, 0.36, 0.95)],
  lamp: [v(-0.72, 0.34), v(0.72, 0.34)], horn: [v(-0.3, 0.34, -0.72), v(0.3, 0.34, -0.72)],
  button: [v(-0.3, 0.34, -0.72), v(0.3, 0.34, -0.72)],
  sensor: [v(-1.25, 0.34, -0.52), v(-1.25, 0.34, 0.52), v(-1.25, 0.34, 0)],
  pwm: [v(-1.05, 0.34, -0.36), v(-1.05, 0.34, 0.36), v(1.05, 0.34, -0.36), v(1.05, 0.34, 0.36)],
  plc: [v(-1.72, 0.36, -0.42), v(-1.72, 0.36, 0.3), ...row(INPUTS.length, (i) => v(-1.3 + i * 0.52, 0.36, 1.05)), ...row(OUTPUTS.length, (i) => v(1.72, 0.36, -0.78 + i * 0.5))],
  mixer: [v(-0.4, 0.34, 1.05), v(0.4, 0.34, 1.05)],
  belt: row(5, (i) => v([-1.35, -0.85, 0.1, 0.6, 1.1][i], 0.34, 1.05)),
  air: [v(-0.35, 0.34, -0.98), v(0.2, 0.34, -0.98), v(-1.12, 0.62, 0.42)],
  valve: [v(-1.2, 0.34, -0.3), v(-1.2, 0.34, 0.3), v(0.42, 0.84, -0.3), v(0.12, 0.84, 0.32), v(0.72, 0.84, 0.32)],
  cylinder: [v(-1.78, 0.98, -0.12), v(-0.62, 0.98, -0.12)],
  island: [...row(4, (i) => v(-1.32, 0.34, -0.66 + i * 0.46)), v(1.3, 0.55, 0.2), ...row(5, (i) => v(-0.86 + i * 0.44, 0.88, -0.42))],
  gantry: [...row(7, (i) => v(-1.44 + i * 0.48, 0.34, 1.32)), ...row(5, (i) => v(-1.2 + i * 0.6, 0.78, 0.86))],
  reed: [],
};
export const LAB_FOOTPRINT: Record<LabKind, number> = { psu: 0.95, lamp: 0.75, horn: 0.7, button: 0.7, sensor: 1.25, pwm: 1.1, plc: 1.75, mixer: 1.05, belt: 1.7, air: 1.15, valve: 1.1, cylinder: 1.8, island: 1.3, gantry: 1.75, reed: 0.5 };
export const LAB_GRIP: Record<LabKind, number> = { psu: 1.7, lamp: 1.1, horn: 1.0, button: 0.75, sensor: 0.9, pwm: 0.8, plc: 0.9, mixer: 1.9, belt: 0.9, air: 1.3, valve: 0.95, cylinder: 1.0, island: 0.95, gantry: 2.0, reed: 0.6 };
export const LAB_GRAB: Record<LabKind, [number, number, number]> = {
  psu: [1.6, 1.8, 1.4], lamp: [1.0, 1.25, 0.9], horn: [1.0, 1.1, 1.0], button: [1.0, 0.8, 1.0], sensor: [2.0, 1.1, 1.2], pwm: [1.7, 0.9, 1.3], plc: [3.0, 0.9, 1.7], mixer: [1.7, 2.0, 1.7], belt: [3.4, 0.9, 1.2],
  air: [1.9, 1.4, 1.5], valve: [1.9, 0.7, 1.0], cylinder: [3.8, 0.95, 1.1], island: [2.3, 0.75, 1.1], gantry: [3.4, 0.6, 1.8], reed: [0.9, 0.6, 0.5],
};
export const LAB_CONTACT: Record<LabKind, [number, number]> = { psu: [2.4, 2.2], lamp: [1.8, 1.5], horn: [1.7, 1.6], button: [1.6, 1.6], sensor: [3.2, 1.9], pwm: [2.6, 2.0], plc: [4.3, 2.8], mixer: [2.8, 2.6], belt: [4.6, 2.2], air: [2.8, 2.4], valve: [2.8, 1.7], cylinder: [5.0, 1.7], island: [3.4, 2.0], gantry: [4.8, 3.0], reed: [1.3, 0.7] };
export const LAB_BULK: Partial<Record<LabKind, [number, number, number]>> = { psu: [0.78, 0.68, 1.75], button: [0.46, 0.46, 0.6], plc: [1.52, 0.86, 0.75], pwm: [0.8, 0.6, 0.7], mixer: [0.8, 0.8, 1.2], belt: [1.7, 0.55, 0.7], air: [0.95, 0.7, 1.2], valve: [0.95, 0.42, 0.7], island: [1.1, 0.5, 0.7], gantry: [1.7, 0.7, 0.5] };

/** How far the arm of the station reaches, and how deep the gripper goes. */
const ARM = { home: -1.05, out: 1.05, beam: 1.95, drop: 0.62, part: 0.24 };
const PUSH = { from: -0.1, way: 1.35 };
const LIT: Record<LampColour, number> = { green: SIGNAL.ledGlow.green, red: SIGNAL.ledGlow.red, white: SIGNAL.ledGlow.white } as Record<LampColour, number>;
const cap = (colour: LampColour): Finish => ({ colour: ({ green: 0x2f8a44, red: 0xb23226, white: 0xd8d2c2 } as Record<string, number>)[colour] ?? 0xc49a2c, surface: 'plastic' });
const dark = '#1f2226', ivory = '#e2dac4';

/** The parts of the control lab. Shows what the simulation says and decides nothing itself. */
export class LabView {
  readonly group = new THREE.Group();
  /** Named things that move or light up. */
  private lights: THREE.MeshBasicMaterial[] = [];
  private dome: THREE.MeshPhongMaterial | null = null;
  private domeColour = 0;
  private glow = 0;
  private plunger: THREE.Object3D | null = null;
  private knob: THREE.Object3D | null = null;
  private slide: THREE.Object3D | null = null;
  private spin: THREE.Object3D | null = null;
  private needle: THREE.Object3D | null = null;
  private screen: { d: Drawing; text: string } | null = null;
  private boxes: THREE.Object3D[] = [];
  private jaws: THREE.Object3D[] = [];
  private lift: THREE.Object3D | null = null;
  private piston: THREE.Object3D | null = null;
  private splat: THREE.Object3D | null = null;
  private waves: THREE.Object3D | null = null;
  private seen = { x: 0, z: 0 };

  /** An invisible, generous thing around a knob to click on. */
  private grip(to: THREE.Object3D, size: number, what: 'knob' | 'can') { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial({ visible: false })); m.name = 'grab'; m.position.y = size * 0.25; m.userData[what] = true; to.add(m); }

  constructor(readonly spec: PartSpec) {
    const s = new Sculpt();
    switch (spec.kind) {
      case 'psu': this.psu(s); break;
      case 'lamp': this.lamp(s, spec.label, spec.colour); break;
      case 'horn': this.horn(s); break;
      case 'button': this.button(s, spec); break;
      case 'sensor': this.sensor(s); break;
      case 'reed': s.box(0.62, 0.26, 0.24, PAINT.charcoal, { p: [0, 0.16, 0] }, 0.05).rod([[0.3, 0.16, 0], [0.55, 0.14, 0.06], [0.72, 0.06, 0.02]], 0.05, PAINT.rubber).box(0.16, 0.05, 0.14, { colour: 0xd9a72c, surface: 'plastic' }, { p: [-0.18, 0.3, 0] }, 0.01); this.group.add(s.mesh()); break;
      case 'pwm': this.pwm(s); break;
      case 'plc': this.plc(s); break;
      case 'mixer': this.mixer(s); break;
      case 'belt': this.belt(s); break;
      case 'air': this.air(s); break;
      case 'valve': this.valve(s); break;
      case 'island': this.island(s); break;
      case 'cylinder': this.cylinder(s); break;
      case 'gantry': this.gantry(s); break;
    }
    if (this.knob) this.grip(this.knob, spec.kind === 'cylinder' ? 0.6 : 0.8, 'knob');
  }

  // ---- small pieces ----
  private posts(s: Sculpt, at: THREE.Vector3[], colour: (i: number) => Finish = () => PAINT.brass) {
    at.forEach((p, i) => s.cyl(0.12, 0.15, 0.22, PAINT.black, { p: [p.x, 0.12, p.z] }, 12).cyl(0.045, 0.045, p.y - 0.14, colour(i), { p: [p.x, p.y / 2 + 0.1, p.z] }, 8).ring(0.1, 0.034, colour(i), { p: [p.x, p.y, p.z], r: [Math.PI / 2, 0, 0] }, 14));
  }
  /** Push-in fittings: a blue collar that takes a hose. */
  private ports(s: Sculpt, at: THREE.Vector3[], deep = 0.3) {
    for (const p of at) s.cyl(0.11, 0.13, deep, PAINT.steel, { p: [p.x, p.y - deep / 2 - 0.05, p.z] }, 6).cyl(0.13, 0.13, 0.09, { colour: 0x2f5a94, surface: 'plastic' }, { p: [p.x, p.y - 0.04, p.z] }, 16).cyl(0.07, 0.07, 0.02, PAINT.black, { p: [p.x, p.y + 0.01, p.z] }, 12);
  }
  /** A printed label lying flat, or standing against the front. */
  private print(text: string, w: number, h: number, x: number, y: number, z: number, o: { stand?: boolean; bg?: string; ink?: string; hand?: boolean } = {}) {
    const m = card(w, h, paint(Math.round(w * 180), Math.round(h * 180), (g) => {
      const { width, height } = g.canvas;
      g.fillStyle = o.bg ?? PRINT.card; g.fillRect(0, 0, width, height); g.fillStyle = o.ink ?? PRINT.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = height * 0.74;
      do g.font = `${o.hand ? 400 : 700} ${size}px ${o.hand ? HAND_FONT : FONT}`; while (g.measureText(text).width > width * 0.92 && (size *= 0.92) > 6);
      g.fillText(text, width / 2, height * 0.54); age(g, 0.5);
    }).texture);
    if (!o.stand) m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z); this.group.add(m); return m;
  }
  private light(x: number, y: number, z: number, to: THREE.Object3D = this.group, size = 0.05) {
    const m = new THREE.MeshBasicMaterial({ color: 0x20261f }), o = new THREE.Mesh(new THREE.CylinderGeometry(size, size, 0.03, 12), m);
    o.position.set(x, y, z); to.add(o); this.lights.push(m);
  }
  private shine(i: number, on: boolean, colour = 0x6dff7a) { this.lights[i]?.color.setHex(on ? colour : 0x20261f); }
  private display(w: number, h: number, x: number, y: number, z: number, tilt = 0) {
    const d = paint(Math.round(w * 200), Math.round(h * 200), () => {}), m = card(w, h, d.texture, { unlit: true });
    m.position.set(x, y, z); m.rotation.x = tilt; this.group.add(m); this.screen = { d, text: '?' };
  }
  private show(text: string) {
    if (!this.screen || this.screen.text === text) return;
    const { g, texture, canvas } = this.screen.d; this.screen.text = text;
    g.fillStyle = PRINT.lcd; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = PRINT.lcdInk; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${canvas.height * 0.66}px ${FONT}`; g.fillText(text, canvas.width / 2, canvas.height * 0.55, canvas.width * 0.92); texture.needsUpdate = true;
  }
  private moving(s: Sculpt, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.group) { const g = new THREE.Group(); g.position.set(x, y, z); g.add(s.mesh()); parent.add(g); return g; }

  // ---- models ----
  private psu(s: Sculpt) {
    s.box(1.5, 1.66, 1.3, PAINT.steel, { p: [0, 0.86, 0], r: [0, 0, 0.01] }, 0.04).box(1.56, 0.1, 1.36, PAINT.darkSteel, { p: [0, 0.06, 0] }, 0.03).box(1.2, 0.3, 0.2, PAINT.black, { p: [0, 0.22, 0.72] }, 0.03);
    for (let i = 0; i < 6; i++) s.box(1.1, 0.03, 0.05, PAINT.black, { p: [0, 1.7, -0.4 + i * 0.16] }, 0.005);
    this.posts(s, LAB_TERMINALS.psu, (i) => (i ? PAINT.darkSteel : { colour: 0xb8402f, surface: 'metal' })); this.group.add(s.mesh());
    this.print('24 V', 0.9, 0.4, 0, 1.36, 0.665, { stand: true, bg: '#33506a', ink: ivory }); this.print('+            0', 1.1, 0.2, 0, 0.46, 0.83, { stand: true, bg: dark, ink: ivory });
    this.print('10 A, no more', 0.9, 0.18, 0, 1.06, 0.665, { stand: true });
    this.light(0.52, 0.8, 0.67); this.group.children.at(-1)!.rotation.x = Math.PI / 2;
    this.print('on', 0.24, 0.16, 0.24, 0.8, 0.668, { stand: true });
  }
  private lamp(s: Sculpt, label: string, colour: LampColour) {
    s.box(0.96, 0.4, 0.86, PAINT.hammertone, { p: [0, 0.23, 0] }, 0.06).cyl(0.36, 0.38, 0.12, PAINT.steel, { p: [0, 0.48, 0] }, 24);
    this.posts(s, LAB_TERMINALS.lamp); this.group.add(s.mesh());
    const c = cap(colour); this.domeColour = c.colour;
    this.dome = solidMaterial({ color: c.colour, emissive: LIT[colour] ?? 0xffc040, emissiveIntensity: 0, transparent: true, opacity: 0.92 });
    this.group.add(dress(new THREE.Mesh(new Sculpt().lathe([[0, 0.54], [0.3, 0.54], [0.31, 0.78], [0.26, 0.98], [0.14, 1.08], [0, 1.1]], c, {}, 24).geometry(), this.dome)));
    if (site.wall) this.print(label, 1.5, 0.32, 0, 0.03, 0.68); else this.print(label, 0.8, 0.22, 0, 0.24, 0.436, { stand: true });
  }
  private horn(s: Sculpt) {
    s.box(0.86, 0.3, 0.86, PAINT.hammertone, { p: [0, 0.18, 0] }, 0.05).cyl(0.12, 0.12, 0.3, PAINT.steel, { p: [0, 0.46, 0] }, 12)
      .lathe([[0.09, -0.3], [0.16, -0.28], [0.17, 0.05], [0.24, 0.26], [0.42, 0.44], [0.44, 0.46], [0.36, 0.42], [0.1, 0.2], [0, 0.2]], { colour: 0xb23226, surface: 'paint' }, { p: [0, 0.74, 0], r: [Math.PI / 2 - 0.2, 0, 0] }, 24);
    this.posts(s, LAB_TERMINALS.horn); this.group.add(s.mesh()); this.print('Horn', 0.6, 0.18, 0, 0.18, 0.436, { stand: true });
    const w = new Sculpt(); for (let i = 0; i < 3; i++) w.ring(0.42 + i * 0.14, 0.018, PAINT.ivory, { p: [0, 0.74 - i * 0.03, 0.62 + i * 0.14], r: [-0.2, 0, 0] }, 26);
    this.waves = this.moving(w); this.waves.visible = false;
  }
  private button(s: Sculpt, spec: Extract<PartSpec, { kind: 'button' }>) {
    s.box(0.92, 0.46, 0.92, { colour: 0xb9a24a, surface: 'paint' }, { p: [0, 0.25, 0] }, 0.05).cyl(0.3, 0.32, 0.08, PAINT.steel, { p: [0, 0.51, -0.04] }, 24);
    this.posts(s, LAB_TERMINALS.button); this.group.add(s.mesh());
    const head = new Sculpt();
    if (spec.stays) head.cyl(0.24, 0.25, 0.1, PAINT.black, { p: [0, 0.06, 0] }, 20).box(0.12, 0.16, 0.46, cap(spec.colour), { p: [0, 0.16, 0] }, 0.03).box(0.05, 0.02, 0.16, PAINT.ivory, { p: [0, 0.245, -0.13] }, 0.005);
    else head.lathe([[0, 0.2], [0.17, 0.2], [0.23, 0.16], [0.24, 0], [0, 0]], cap(spec.colour), {}, 24);
    this.plunger = this.moving(head, 0, 0.55, -0.04);
    if (site.wall) { this.print(spec.label, 1.6, 0.34, 0, 0.03, 0.72); if (spec.nc) this.print('closed at rest', 1.3, 0.22, 0, 0.03, 1.02, { bg: '#c7b259' }); return; }
    this.print(spec.label, 0.84, 0.24, 0, 0.27, 0.468, { stand: true });
    if (spec.nc) this.print('closed at rest', 0.7, 0.12, 0, 0.1, 0.468, { stand: true, bg: '#c7b259' });
  }
  private sensor(s: Sculpt) {
    s.box(2.9, 0.1, 1.0, PAINT.charcoal, { p: [0.3, 0.06, 0] }, 0.03).box(0.12, 0.7, 0.6, PAINT.steel, { p: [-0.35, 0.42, 0] }, 0.02)
      .cyl(0.2, 0.2, 0.9, PAINT.brass, { p: [-0.3, 0.6, 0], r: [0, 0, Math.PI / 2] }, 20).cyl(0.19, 0.19, 0.08, { colour: 0x2f5a94, surface: 'plastic' }, { p: [0.18, 0.6, 0], r: [0, 0, Math.PI / 2] }, 20)
      .cyl(0.27, 0.27, 0.08, PAINT.steel, { p: [-0.2, 0.6, 0], r: [0, 0, Math.PI / 2] }, 6).box(1.5, 0.05, 0.1, PAINT.steel, { p: [1.0, 0.13, 0.26] }, 0.01).box(1.5, 0.05, 0.1, PAINT.steel, { p: [1.0, 0.13, -0.26] }, 0.01);
    LAB_TERMINALS.sensor.forEach((p, i) => s.rod([[-0.74, 0.6, 0], [-0.95, 0.5, p.z * 0.4], [p.x + 0.05, 0.36, p.z]], 0.03, [{ colour: 0x6d3a1c, surface: 'rubber' }, { colour: 0x2f5ec4, surface: 'rubber' }, PAINT.black][i] as Finish));
    this.posts(s, LAB_TERMINALS.sensor); this.group.add(s.mesh());
    this.light(-0.62, 0.79, 0, this.group, 0.06);
    ['brown', 'blue', 'black'].forEach((t, i) => this.print(t, 0.42, 0.15, -0.86, 0.115, LAB_TERMINALS.sensor[i].z + (i === 1 ? -0.17 : 0.17)));
    const can = new Sculpt().lathe([[0, 0], [0.24, 0], [0.28, 0.05], [0.28, 0.66], [0.23, 0.73], [0.22, 0.76], [0, 0.74]], PAINT.tin, {}, 24).cyl(0.284, 0.284, 0.4, { colour: 0x8a3b34, surface: 'paper' }, { p: [0, 0.35, 0] }, 24).cyl(0.287, 0.287, 0.05, PAINT.ivory, { p: [0, 0.35, 0] }, 24);
    this.slide = this.moving(can, 1.45, 0.16, 0);
    this.grip(this.slide, 0.9, 'can');
  }
  private pwm(s: Sculpt) {
    s.box(1.6, 0.42, 1.2, PAINT.charcoal, { p: [0, 0.24, 0] }, 0.05).cyl(0.36, 0.38, 0.04, PAINT.steel, { p: [-0.32, 0.47, 0.08] }, 28);
    for (let i = 0; i < 11; i++) { const a = -2.4 + i * 0.48; s.box(0.03, 0.012, 0.09, PAINT.ivory, { p: [-0.32 + Math.sin(a) * 0.45, 0.458, 0.08 - Math.cos(a) * 0.45], r: [0, -a, 0] }, 0.002); }
    this.posts(s, LAB_TERMINALS.pwm, (i) => (i % 2 ? PAINT.darkSteel : { colour: 0xb8402f, surface: 'metal' })); this.group.add(s.mesh());
    this.knob = this.moving(new Sculpt().lathe([[0, 0.24], [0.22, 0.24], [0.26, 0.2], [0.28, 0], [0, 0]], PAINT.black, {}, 16).box(0.05, 0.02, 0.2, PAINT.ivory, { p: [0, 0.245, -0.14] }, 0.005), -0.32, 0.49, 0.08);
    this.display(0.62, 0.28, 0.4, 0.46, -0.24, -Math.PI / 2);
    this.print('24 V in', 0.6, 0.15, -0.42, 0.24, 0.606, { stand: true, bg: dark, ink: ivory }); this.print('motor', 0.5, 0.15, 0.5, 0.24, 0.606, { stand: true, bg: dark, ink: ivory }); this.print('on time', 0.5, 0.14, 0.4, 0.458, 0.02, { bg: '#34353a', ink: ivory });
  }
  private plc(s: Sculpt) {
    s.box(3.0, 0.5, 1.7, { colour: 0x59666b, surface: 'plastic' }, { p: [0, 0.27, 0] }, 0.05).box(2.4, 0.16, 0.86, PAINT.charcoal, { p: [0, 0.58, -0.22] }, 0.05).box(3.04, 0.08, 1.74, PAINT.darkSteel, { p: [0, 0.04, 0] }, 0.02);
    this.posts(s, LAB_TERMINALS.plc, (i) => (i === 0 ? { colour: 0xb8402f, surface: 'metal' } : i === 1 ? PAINT.darkSteel : PAINT.brass)); this.group.add(s.mesh());
    const board = card(2.96, 1.66, paint(740, 415, (g) => {
      g.fillStyle = '#59666b'; g.fillRect(0, 0, 740, 415); g.fillStyle = ivory; g.font = `700 30px ${FONT}`; g.textAlign = 'center';
      g.font = `700 26px ${FONT}`; INPUTS.forEach((n, i) => g.fillText(n, 370 + (-1.3 + i * 0.52) * 250, 402)); g.textAlign = 'right'; OUTPUTS.forEach((n, i) => g.fillText(n, 734, 207 + (-0.78 + i * 0.5) * 250 - 18));
      g.textAlign = 'left'; g.fillText('24V', 6, 207 - 105 + 11); g.fillText('0V', 6, 207 + 75 + 11);
    }).texture);
    board.rotation.x = -Math.PI / 2; board.position.set(0, 0.523, 0); this.group.add(board);
    this.print('ODRA 6/4', 1.0, 0.2, -0.55, 0.663, -0.5, { bg: '#34353a', ink: ivory }); this.print('it only does what you say', 1.15, 0.22, 0.55, 0.664, -0.48, { bg: PRINT.sticky, hand: true }).rotation.z = 0.05;
    INPUTS.forEach((_, i) => this.light(-1.3 + i * 0.52, 0.53, 0.52, this.group, 0.07)); OUTPUTS.forEach((_, i) => this.light(1.32 - 0.25, 0.67, -0.52 + i * 0.2, this.group, 0.06));
    this.light(-1.05, 0.67, -0.1, this.group, 0.06); this.print('run', 0.3, 0.14, -0.8, 0.664, -0.1, { bg: '#34353a', ink: ivory });
    this.print('outputs', 0.55, 0.14, 0.66, 0.664, -0.12, { bg: '#34353a', ink: ivory });
  }
  private mixer(s: Sculpt) {
    s.box(1.9, 0.1, 1.7, PAINT.charcoal, { p: [0, 0.06, 0] }, 0.03).lathe([[0, 0.1], [0.62, 0.1], [0.72, 1.02], [0.76, 1.06], [0.68, 1.04], [0.6, 0.9], [0, 0.9]], PAINT.tin, { p: [0, 0, 0.02] }, 28).cyl(0.64, 0.64, 0.02, { colour: 0x3f7f86, surface: 'paint' }, { p: [0, 0.92, 0.02] }, 28)
      .cyl(0.07, 0.08, 2.0, PAINT.steel, { p: [-0.82, 1.05, -0.62] }, 12).box(1.1, 0.12, 0.2, PAINT.steel, { p: [-0.42, 1.98, -0.32], r: [0, -0.65, 0] }, 0.03).cyl(0.26, 0.26, 0.55, PAINT.navy, { p: [0, 2.02, 0.02] }, 20).rod([[-0.5, 0.96, 0.55], [-0.6, 0.7, 0.66], [-0.58, 0.45, 0.66]], 0.05, { colour: 0x3f7f86, surface: 'paint' });
    this.posts(s, LAB_TERMINALS.mixer, (i) => (i ? PAINT.darkSteel : { colour: 0xb8402f, surface: 'metal' })); this.group.add(s.mesh());
    this.spin = this.moving(new Sculpt().cyl(0.04, 0.04, 1.0, PAINT.steel, { p: [0, 0.5, 0] }, 8).box(0.85, 0.16, 0.05, PAINT.steel, { p: [0, 0.03, 0] }, 0.01).ring(0.34, 0.02, { colour: 0x7fb4b8, surface: 'paint' }, { p: [0.05, 0.03, 0], r: [Math.PI / 2, 0, 0], s: 1 }, 20), 0, 0.92, 0.02);
    this.print('teal, not blue', 0.8, 0.22, 0.1, 0.56, 0.71, { stand: true, bg: PRINT.sticky, hand: true }).rotation.x = -0.1;
  }
  private belt(s: Sculpt) {
    // The belt runs left to right and ends above the crate.
    s.box(2.5, 0.12, 0.72, PAINT.rubber, { p: [-0.45, 0.72, 0] }, 0.05).cyl(0.12, 0.12, 0.72, PAINT.steel, { p: [-1.68, 0.7, 0], r: [Math.PI / 2, 0, 0] }, 14).cyl(0.12, 0.12, 0.72, PAINT.steel, { p: [0.8, 0.7, 0], r: [Math.PI / 2, 0, 0] }, 14);
    for (const z of [-0.42, 0.42]) s.box(2.6, 0.2, 0.06, PAINT.rackGreen, { p: [-0.45, 0.68, z] }, 0.02); for (const x of [-1.5, 0.6]) for (const z of [-0.4, 0.4]) s.box(0.1, 0.62, 0.1, PAINT.rackGreen, { p: [x, 0.32, z] }, 0.01);
    s.box(0.95, 0.05, 0.86, PAINT.card, { p: [1.34, 0.05, 0] }, 0.01); for (const z of [-0.42, 0.42]) s.box(0.95, 0.42, 0.04, PAINT.card, { p: [1.34, 0.24, z] }, 0.01); for (const x of [0.88, 1.8]) s.box(0.04, 0.42, 0.86, PAINT.card, { p: [x, 0.24, 0] }, 0.01);
    s.box(0.1, 0.9, 0.1, PAINT.steel, { p: [1.0, 0.5, -0.56] }, 0.01).box(0.16, 0.18, 0.2, { colour: 0xd9a72c, surface: 'plastic' }, { p: [1.0, 0.9, -0.52] }, 0.02);
    this.posts(s, LAB_TERMINALS.belt); this.group.add(s.mesh());
    this.light(1.0, 1.01, -0.52, this.group, 0.05);
    this.print('motor', 0.7, 0.15, -1.1, 0.68, 0.455, { stand: true }); this.print('light sensor', 0.9, 0.15, 0.2, 0.68, 0.455, { stand: true });
    const box = () => new Sculpt().box(0.32, 0.3, 0.44, PAINT.card, { p: [0, 0.15, 0] }, 0.02).box(0.07, 0.31, 0.45, { colour: 0xc9ad78, surface: 'paper' }, { p: [0, 0.15, 0] }, 0.005);
    for (let i = 0; i < 14; i++) { const b = this.moving(box()); b.visible = false; this.boxes.push(b); }
    this.display(0.42, 0.24, 1.34, 0.3, 0.446);
  }
  private air(s: Sculpt) {
    s.cyl(0.42, 0.42, 1.7, { colour: 0x8a3b34, surface: 'paint' }, { p: [0.05, 0.52, -0.2], r: [0, 0, Math.PI / 2] }, 26).ball(0.42, { colour: 0x8a3b34, surface: 'paint' }, { p: [-0.8, 0.52, -0.2], s: [0.4, 1, 1] }).ball(0.42, { colour: 0x8a3b34, surface: 'paint' }, { p: [0.9, 0.52, -0.2], s: [0.4, 1, 1] })
      .box(0.7, 0.4, 0.5, PAINT.charcoal, { p: [0.35, 1.08, -0.2] }, 0.05).cyl(0.2, 0.2, 0.3, PAINT.steel, { p: [-0.25, 1.05, -0.2] }, 14).box(1.5, 0.08, 0.9, PAINT.darkSteel, { p: [0.05, 0.05, -0.2] }, 0.02)
      .cyl(0.13, 0.13, 0.5, PAINT.steel, { p: [-0.55, 0.3, 0.5] }, 12).box(0.42, 0.3, 0.36, PAINT.steel, { p: [-0.55, 0.52, 0.45] }, 0.04).cyl(0.07, 0.07, 0.5, PAINT.brass, { p: [-0.9, 0.52, 0.42], r: [0, 0, Math.PI / 2] }, 10)
      .cyl(0.34, 0.34, 0.12, PAINT.black, { p: [0.3, 0.62, 0.55], r: [Math.PI / 2, 0, 0] }, 28).box(0.6, 0.1, 0.1, PAINT.brass, { p: [-0.1, 0.52, 0.45] }, 0.02);
    this.posts(s, LAB_TERMINALS.air.slice(0, 2)); this.ports(s, LAB_TERMINALS.air.slice(2), 0.14); this.group.add(s.mesh());
    this.knob = this.moving(new Sculpt().lathe([[0, 0.24], [0.15, 0.24], [0.19, 0.18], [0.19, 0], [0, 0]], PAINT.black, {}, 12).box(0.04, 0.02, 0.12, PAINT.ivory, { p: [0, 0.245, -0.08] }, 0.004), -0.55, 0.68, 0.45);
    const face = card(0.6, 0.6, paint(200, 200, (g) => {
      g.clearRect(0, 0, 200, 200); g.fillStyle = PRINT.card; g.beginPath(); g.arc(100, 100, 98, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = PRINT.ink; g.lineWidth = 4; g.font = `700 24px ${FONT}`; g.textAlign = 'center';
      for (let i = 0; i <= 8; i++) { const a = -2.3 + (i / 8) * 4.6, [x, y] = [Math.sin(a), -Math.cos(a)]; g.beginPath(); g.moveTo(100 + x * 92, 100 + y * 92); g.lineTo(100 + x * 78, 100 + y * 78); g.stroke(); if (i % 2 === 0) g.fillText(String(i), 100 + x * 60, 108 + y * 60); }
      g.font = `600 20px ${FONT}`; g.fillText('bar', 100, 150);
    }).texture, { transparent: true });
    face.position.set(0.3, 0.62, 0.614); this.group.add(face);
    this.needle = this.moving(new Sculpt().box(0.025, 0.24, 0.012, PAINT.oxblood, { p: [0, 0.09, 0] }, 0.003).cyl(0.03, 0.03, 0.02, PAINT.black, { r: [Math.PI / 2, 0, 0] }, 10), 0.3, 0.62, 0.628);
    this.print('air', 0.36, 0.2, 0.55, 0.52, 0.225, { stand: true, bg: '#8a3b34', ink: ivory });
  }
  private solenoid(s: Sculpt, x: number, y: number, z: number) { s.box(0.34, 0.34, 0.34, PAINT.black, { p: [x, y, z] }, 0.03).cyl(0.06, 0.06, 0.42, PAINT.steel, { p: [x, y + 0.02, z] }, 10); }
  private valve(s: Sculpt) {
    s.box(1.3, 0.44, 0.8, PAINT.steel, { p: [0.42, 0.36, 0] }, 0.04).box(2.1, 0.1, 0.9, PAINT.darkSteel, { p: [0.05, 0.06, 0] }, 0.02).box(0.2, 0.32, 0.42, PAINT.ochre, { p: [1.14, 0.36, 0] }, 0.03); this.solenoid(s, -0.45, 0.36, 0);
    this.posts(s, LAB_TERMINALS.valve.slice(0, 2)); this.ports(s, LAB_TERMINALS.valve.slice(2), 0.22); this.group.add(s.mesh());
    (['P', 'A', 'B'] as const).forEach((t, i) => { const p = LAB_TERMINALS.valve[i + 2]; this.print(t, 0.18, 0.18, p.x - 0.23, 0.587, p.z, { bg: dark, ink: ivory }); });
    this.print('coil', 0.34, 0.13, -0.45, 0.36, 0.176, { stand: true }); this.light(-0.45, 0.6, 0, this.group, 0.06);
  }
  private island(s: Sculpt) {
    s.box(2.3, 0.14, 1.1, PAINT.darkSteel, { p: [0.05, 0.08, 0] }, 0.03).box(2.1, 0.3, 0.42, PAINT.steel, { p: [0.05, 0.3, -0.38] }, 0.03);
    for (let i = 0; i < 3; i++) { const x = -0.65 + i * 0.86; s.box(0.72, 0.4, 0.5, PAINT.steel, { p: [x + 0.02, 0.36, -0.36] }, 0.03); this.solenoid(s, x, 0.33, 0.26); }
    this.posts(s, LAB_TERMINALS.island.slice(0, 4)); this.ports(s, LAB_TERMINALS.island.slice(4), 0.26); this.group.add(s.mesh());
    ['Y0', 'Y1', 'Y2'].forEach((t, i) => { this.print(t, 0.3, 0.16, -0.65 + i * 0.86, 0.33, 0.436, { stand: true }); this.light(-0.65 + i * 0.86, 0.56, 0.26, this.group, 0.06); });
    ['A0', 'B0', 'A1', 'B1', 'A2'].forEach((t, i) => this.print(t, 0.24, 0.14, -0.86 + i * 0.44, 0.567, -0.19, { bg: dark, ink: ivory })); this.print('P', 0.16, 0.16, 1.04, 0.456, 0.2, { bg: dark, ink: ivory });
  }
  private cylinder(s: Sculpt) {
    s.box(3.9, 0.08, 0.9, PAINT.charcoal, { p: [-0.05, 0.05, 0] }, 0.02).cyl(0.26, 0.26, 1.3, PAINT.steel, { p: [-1.2, 0.5, -0.12], r: [0, 0, Math.PI / 2] }, 24).box(0.24, 0.6, 0.6, PAINT.charcoal, { p: [-1.8, 0.46, -0.12] }, 0.04).box(0.24, 0.6, 0.6, PAINT.charcoal, { p: [-0.6, 0.46, -0.12] }, 0.04)
      .box(2.3, 0.04, 0.8, PAINT.steel, { p: [0.72, 0.11, -0.02] }, 0.01).box(0.06, 0.24, 0.8, PAINT.ochre, { p: [1.86, 0.2, -0.02] }, 0.02);
    this.ports(s, LAB_TERMINALS.cylinder, 0.18); this.group.add(s.mesh());
    this.print('A', 0.17, 0.17, -1.8, 0.4, 0.185, { stand: true, bg: dark, ink: ivory }); this.print('B', 0.17, 0.17, -0.6, 0.4, 0.185, { stand: true, bg: dark, ink: ivory });
    this.knob = this.moving(new Sculpt().cyl(0.05, 0.05, 0.16, PAINT.brass, { p: [0, 0.06, 0] }, 10).cyl(0.13, 0.13, 0.09, PAINT.brass, { p: [0, 0.17, 0] }, 12).box(0.03, 0.02, 0.2, PAINT.black, { p: [0, 0.217, 0] }, 0.003), -0.6, 0.76, 0.12);
    this.print('screw', 0.36, 0.13, -0.2, 0.1, 0.36, { bg: '#34353a', ink: ivory });
    const tray = new Sculpt().cyl(0.08, 0.08, 1.4, PAINT.steel, { p: [-0.76, 0.34, -0.12], r: [0, 0, Math.PI / 2] }, 12).box(0.06, 0.34, 0.6, PAINT.steel, { p: [-0.04, 0.24, -0.04] }, 0.01).box(0.78, 0.1, 0.72, PAINT.card, { p: [0.4, 0.09, -0.02] }, 0.03);
    this.slide = this.moving(tray, PUSH.from, 0.13, 0);
    const eggs = new Sculpt(), mess = new Sculpt();
    for (let i = 0; i < 12; i++) { const x = 0.13 + (i % 4) * 0.18, z = -0.22 + Math.floor(i / 4) * 0.2; eggs.ball(0.085, { colour: i % 5 === 1 ? 0xe5d6bd : 0xc99a72, surface: 'plastic' }, { p: [x, 0.22, z], s: [1, 1.28, 1] }); if (i % 2) mess.ball(0.085, { colour: 0xc99a72, surface: 'plastic' }, { p: [x, 0.17, z], s: [1.1, 0.5, 1.05], r: [i, 0, 0.6] }); }
    mess.ball(0.32, { colour: 0xe0a21c, surface: 'plastic' }, { p: [0.4, 0.16, 0.0], s: [1.15, 0.16, 0.9] }).ball(0.2, { colour: 0xe0a21c, surface: 'plastic' }, { p: [0.7, 0.06, 0.3], s: [1.2, 0.14, 0.9] }).ball(0.12, { colour: 0xe9e3cf, surface: 'plastic' }, { p: [0.5, 0.02, 0.44], s: [1.4, 0.14, 1] });
    this.piston = this.moving(eggs, 0, 0, 0, this.slide); this.splat = this.moving(mess, 0, 0, 0, this.slide); this.splat.visible = false;
  }
  private gantry(s: Sculpt) {
    s.box(3.5, 0.1, 2.0, PAINT.charcoal, { p: [0, 0.06, 0] }, 0.03);
    for (const x of [-1.6, 1.6]) s.box(0.16, 1.95, 0.24, PAINT.steel, { p: [x, 1.05, -0.62] }, 0.02);
    s.box(3.36, 0.2, 0.2, PAINT.steel, { p: [0, ARM.beam, -0.62] }, 0.03).box(3.0, 0.05, 0.05, PAINT.darkSteel, { p: [0, ARM.beam + 0.03, -0.49] }, 0.01).box(3.2, 0.5, 0.24, PAINT.hammertone, { p: [0, 0.36, 0.86] }, 0.03);
    s.box(0.7, 0.18, 0.62, PAINT.hammertone, { p: [ARM.home, 0.2, 0] }, 0.03).box(0.8, 0.05, 0.72, PAINT.ochre, { p: [ARM.out, 0.13, 0] }, 0.02); for (const x of [-0.38, 0.38]) s.box(0.04, 0.2, 0.72, PAINT.ochre, { p: [ARM.out + x, 0.21, 0] }, 0.01); s.box(0.8, 0.2, 0.04, PAINT.ochre, { p: [ARM.out, 0.21, -0.35] }, 0.01);
    for (const x of [ARM.home, ARM.out]) s.box(0.22, 0.14, 0.12, PAINT.black, { p: [x, ARM.beam + 0.18, -0.6] }, 0.02);
    this.posts(s, LAB_TERMINALS.gantry.slice(0, 7), (i) => (i === 0 ? { colour: 0xb8402f, surface: 'metal' } : i === 1 ? PAINT.darkSteel : PAINT.brass)); this.ports(s, LAB_TERMINALS.gantry.slice(7), 0.14); this.group.add(s.mesh());
    ['24V', '0V', 'home', 'out', 'up', 'down', 'part'].forEach((t, i) => this.print(t, 0.42, 0.14, -1.44 + i * 0.48, 0.24, 0.986, { stand: true, bg: '#39453f', ink: ivory }));
    ['out', 'home', 'down', 'up', 'grip'].forEach((t, i) => this.print(t, 0.42, 0.14, -1.2 + i * 0.6, 0.46, 0.986, { stand: true, bg: '#2f5a94', ink: ivory }));
    this.light(ARM.home, ARM.beam + 0.27, -0.6); this.light(ARM.out, ARM.beam + 0.27, -0.6);
    this.slide = this.moving(new Sculpt().box(0.5, 0.42, 0.3, PAINT.navy, { p: [0, ARM.beam, -0.38] }, 0.04).box(0.26, 0.9, 0.24, PAINT.darkSteel, { p: [0, ARM.beam - 0.1, -0.14] }, 0.03));
    this.light(-0.18, ARM.beam + 0.225, -0.34, this.slide); this.light(0.18, ARM.beam + 0.225, -0.34, this.slide); this.light(ARM.home + 0.4, 0.3, 0.2);
    this.lift = this.moving(new Sculpt().box(0.14, 0.9, 0.14, PAINT.steel, { p: [0, 1.52, 0] }, 0.02).box(0.5, 0.16, 0.26, PAINT.navy, { p: [0, 1.06, 0] }, 0.03), 0, 0, 0, this.slide);
    for (const side of [-1, 1]) this.jaws.push(this.moving(new Sculpt().box(0.07, 0.34, 0.2, PAINT.steel, { p: [0, 0.86, 0] }, 0.01), side * 0.2, 0, 0, this.lift));
    // Three parts are enough: one waiting or on the move, and those that have arrived or fallen.
    for (let i = 0; i < 6; i++) { const b = this.moving(new Sculpt().box(ARM.part, ARM.part, ARM.part, PAINT.copper, { p: [0, ARM.part / 2, 0] }, 0.03).cyl(0.06, 0.06, 0.02, PAINT.black, { p: [0, ARM.part, 0] }, 10)); b.visible = false; this.boxes.push(b); }
  }

  // ---- every frame ----
  update(dt: number, p: Part, amps: number, time: number, calm: boolean) {
    const go: Go | undefined = p.go;
    switch (this.spec.kind) {
      case 'psu': this.shine(0, !p.tripped && this.powered[0] !== false); break;
      case 'lamp': case 'horn': {
        if (this.dome) { this.glow = ease(this.glow, Math.min(1.1, amps / 0.02), 30, dt); this.dome.emissiveIntensity = this.glow * 0.95; this.dome.color.setHex(this.domeColour).multiplyScalar(0.6 + 0.3 * this.glow); }
        if (this.waves) { this.waves.visible = amps > 0.05; this.waves.scale.setScalar(calm ? 1 : 1 + 0.04 * Math.sin(time * 50)); }
        break;
      }
      case 'button': if (this.spec.stays) this.plunger!.rotation.y = ease(this.plunger!.rotation.y, p.pressed ? -0.8 : 0.8, 30, dt); else this.plunger!.position.y = ease(this.plunger!.position.y, p.pressed ? 0.43 : 0.55, 40, dt); break;
      case 'sensor': this.slide!.position.x = ease(this.slide!.position.x, p.near ? 0.56 : 1.45, 14, dt); this.shine(0, !!p.on?.[0], 0xffc23a); break;
      case 'pwm': this.knob!.rotation.y = ease(this.knob!.rotation.y, 2.4 - (p.set ?? 0) * 4.8, 18, dt); this.show(`${Math.round((p.set ?? 0) * 100)} %`); break;
      case 'plc': {
        INPUTS.forEach((i, n) => this.shine(n, !!p.memory?.bits[i])); OUTPUTS.forEach((_, n) => this.shine(INPUTS.length + n, !!p.on?.[n], 0xffc23a)); this.shine(INPUTS.length + OUTPUTS.length, !!p.memory); break;
      }
      case 'valve': case 'island': p.on?.forEach((_, i) => this.shine(i, amps >= 0 && this.powered[i] === true, 0xffc23a)); break;
    }
    if (go?.kind === 'mixer') { this.spin!.rotation.y += Math.min(go.speed * 14, calm ? 2 : 14) * dt; }
    if (go?.kind === 'air') { this.knob!.rotation.y = ease(this.knob!.rotation.y, 2.4 - ((p.set ?? 0) / 8) * 4.8, 18, dt); this.needle!.rotation.z = ease(this.needle!.rotation.z, 2.3 - (Math.min(8, go.gauge) / 8) * 4.6, 14, dt); }
    if (go?.kind === 'cylinder') {
      this.slide!.position.x = PUSH.from + go.rod.x * PUSH.way; this.piston!.visible = !go.broken; this.splat!.visible = go.broken;
      this.knob!.rotation.y = ease(this.knob!.rotation.y, (p.set ?? 1) * 9, 14, dt); this.knob!.position.y = 0.7 + (p.set ?? 1) * 0.07;
    }
    if (go?.kind === 'belt') {
      this.shine(0, !!p.on?.[0], 0xffc23a); this.show(String(go.crate));
      const at: [number, number, number, number][] = [...go.boxes.map((x) => [-1.6 + (x / BELT.length) * 2.4, 0.78, 0, 0] as [number, number, number, number]),
        ...go.falling.map((t) => { const k = t / BELT.fall; return [0.84 + k * 0.4, 0.78 - 0.7 * k * k, 0, -k * 1.2] as [number, number, number, number]; }),
        ...Array.from({ length: Math.min(go.crate, 7) }, (_, i) => [1.12 + (i % 3) * 0.22, 0.08 + Math.floor(i / 3) * 0.12, i % 2 ? 0.16 : -0.16, 0.1 * (i % 3 - 1)] as [number, number, number, number])];
      this.boxes.forEach((b, i) => { b.visible = i < at.length; if (at[i]) { b.position.set(at[i][0], at[i][1], at[i][2]); b.rotation.z = at[i][3]; } });
    }
    if (go?.kind === 'gantry') {
      this.seen = { x: go.x.x, z: go.z.x };
      const x = ARM.home + this.seen.x * (ARM.out - ARM.home), y = -this.seen.z * ARM.drop;
      this.slide!.position.x = x; this.lift!.position.y = y; this.jaws.forEach((j, i) => { j.position.x = (i ? 1 : -1) * (0.24 - go.grip * 0.085); });
      const at: [number, number, number][] = [];
      if (go.tray) at.push([ARM.home, 0.29, 0]);
      if (go.held) at.push([x, 0.29 + ARM.drop + y, 0]);
      for (let i = 0; i < Math.min(go.placed, 2); i++) at.push([ARM.out + (i ? 0.2 : -0.16), 0.16, 0.12]);
      for (let i = 0; i < Math.min(go.dropped, 2); i++) at.push([-0.2 + i * 0.45, 0.11, 0.3]);
      this.boxes.forEach((b, i) => { b.visible = i < at.length; if (at[i]) b.position.set(...at[i]); });
      // Position sensors: two on the beam, two on the slide, one at the tray.
      [0, 1, 2, 3, 4].forEach((i) => this.shine(i, !!p.on?.[i], 0xffc23a));
    }
  }
  /** Coil lamps show power, not movement: a stuck valve has a lit lamp and no air. */
  powered: boolean[] = [];
  /** Where a finger goes to work it, seen from the part. */
  get handle() { return (this.plunger ?? this.knob ?? (this.spec.kind === 'sensor' ? this.slide : null))?.position ?? this.group.position; }
}
