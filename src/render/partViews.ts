import * as THREE from 'three';
import { LEDS } from '../content/partsData';
import { BOARD } from '../sim/board';
import { TERMINALS, colourBands, type Kind, type Part, type PartSpec } from '../sim/parts';
import type { Spot } from '../sim/machineJudge';
import { FONT, HAND_FONT, PAINT, PRINT, SIGNAL, solid, solidMaterial, type Finish } from './look';
import { LAB_BULK, LAB_CONTACT, LAB_FOOTPRINT, LAB_GRAB, LAB_GRIP, LAB_TERMINALS, LabView } from './labViews';
import { PLANT_BULK, PLANT_CONTACT, PLANT_FOOTPRINT, PLANT_GRAB, PLANT_GRIP, PLANT_TERMINALS, PlantView } from './plantViews';
import { CAR_BULK, CAR_CONTACT, CAR_FOOTPRINT, CAR_GRAB, CAR_GRIP, CAR_TERMINALS, CarView } from './carViews';
import { HUNG, hang, motorEnds } from './plantPlaces';
import { site } from './site';
import { MachineView, bearingShape, gearRadius, gearShape, loadShape, sticker } from './machineView';
import { Sculpt, age, card, dress, ease, paint, setHot } from './sculpt';

/** Where the clips bite, in part space. Same order as TERMINALS. */
const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const TERMINAL_AT: Record<Kind, THREE.Vector3[]> = {
  battery9v: [new THREE.Vector3(-0.46, 2.0, 0), new THREE.Vector3(0.46, 2.0, 0)],
  switch: [new THREE.Vector3(-1.3, 0.36, 0), new THREE.Vector3(1.3, 0.36, 0)],
  resistor: [new THREE.Vector3(-1.2, 0.34, 0), new THREE.Vector3(1.2, 0.34, 0)],
  led: [new THREE.Vector3(-1.15, 0.34, 0), new THREE.Vector3(0.8, 0.34, 0)],
  battery12v: [v(-0.66, 1.62), v(0.66, 1.62)],
  fuse: [v(-1.05, 0.34), v(1.05, 0.34)],
  relay: [v(-1.12, 0.36, -0.5), v(-1.12, 0.36, 0.5), v(1.12, 0.36, -0.66), v(1.12, 0.36, 0), v(1.12, 0.36, 0.66)],
  transistor: [v(0.66, 0.34, -0.58), v(0.66, 0.34, 0.58), v(-0.86, 0.34, 0)],
  diode: [v(-1.0, 0.34), v(1.0, 0.34)],
  hbridge: [v(-1.42, 0.36, -0.55), v(-1.42, 0.36, 0.55), v(1.42, 0.36, -0.55), v(1.42, 0.36, 0.55)],
  motor: [v(-1.15, 0.4, 1.36), v(-0.35, 0.4, 1.36)],
  gear: [], weight: [], bearing: [], ...LAB_TERMINALS, ...PLANT_TERMINALS, ...CAR_TERMINALS, motor3: motorEnds(),
};
/** Footprint radius used to keep parts from overlapping. */
export const FOOTPRINT: Record<Kind, number> = { battery9v: 0.95, switch: 1.25, resistor: 1.05, led: 0.95, battery12v: 1.2, fuse: 0.95, relay: 1.25, transistor: 0.9, diode: 0.95, hbridge: 1.55, motor: 1.75, gear: 0.6, weight: 0.6, bearing: 0.5, ...LAB_FOOTPRINT, ...PLANT_FOOTPRINT, ...CAR_FOOTPRINT, motor3: 3 };
/** Height at which a hand grips the part. */
export const GRIP_HEIGHT: Record<Kind, number> = { battery9v: 1.7, switch: 0.7, resistor: 0.65, led: 1.5, battery12v: 1.75, fuse: 0.95, relay: 1.15, transistor: 1.3, diode: 0.65, hbridge: 0.6, motor: 1.5, gear: 0.6, weight: 0.9, bearing: 0.5, ...LAB_GRIP, ...PLANT_GRIP, ...CAR_GRIP, motor3: 1.5 };

/** Generous invisible box for picking a part up: width, height, depth. */
const GRAB: Record<Kind, [number, number, number]> = {
  battery9v: [1.9, 1.9, 1.2], switch: [2.1, 1.1, 1.4], resistor: [1.7, 0.8, 0.8], led: [1.3, 2.0, 1.1],
  battery12v: [2.1, 1.5, 1.4], fuse: [1.3, 1.1, 0.8], relay: [1.6, 1.2, 1.5], transistor: [1.1, 1.5, 0.9], diode: [1.4, 0.8, 0.8], hbridge: [2.4, 0.3, 1.8], motor: [3, 0.2, 2.2], gear: [1, 1, 0.5], weight: [1, 1, 1], bearing: [0.8, 0.8, 0.4], ...LAB_GRAB, ...PLANT_GRAB, ...CAR_GRAB, motor3: [4, 0.2, 2.2],
};
const unseen = new THREE.MeshBasicMaterial({ visible: false });

const glowTexture = () => paint(128, 128, (g) => {
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
}).texture;
let glow: THREE.Texture | null = null;

/** Half width, half depth and height of the parts bulky enough for a lead to drape over. */
export const BULK: Partial<Record<PartSpec['kind'], [number, number, number]>> = { battery9v: [0.88, 0.54, 1.75], switch: [0.98, 0.66, 0.5], battery12v: [1.0, 0.66, 1.4], relay: [0.72, 0.62, 1.0], fuse: [0.6, 0.3, 0.8], hbridge: [1.2, 0.85, 0.42], motor: [1.5, 1.0, 1.5], ...LAB_BULK, ...PLANT_BULK, ...CAR_BULK };

/** Size of the dark smudge where a part meets the desk. */
const CONTACT: Record<Kind, [number, number]> = { battery9v: [2.6, 1.9], switch: [3.0, 2.1], resistor: [2.2, 1.0], led: [1.9, 0.9], battery12v: [3.0, 2.2], fuse: [2.2, 1.1], relay: [2.6, 2.0], transistor: [1.7, 1.5], diode: [2.0, 0.9], hbridge: [3.4, 2.6], motor: [4.3, 3.3], gear: [1.4, 0.8], weight: [1.6, 1.4], bearing: [0.9, 0.6], ...LAB_CONTACT, ...PLANT_CONTACT, ...CAR_CONTACT, motor3: [1, 1] };
let smudge: THREE.MeshBasicMaterial | null = null;
const contactMaterial = () => (smudge ??= new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.75, map: paint(64, 64, (g) => {
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, 'rgba(8,6,5,0.95)'); d.addColorStop(0.55, 'rgba(8,6,5,0.55)'); d.addColorStop(1, 'rgba(8,6,5,0)');
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
}).texture }));

/** The visible model of one part. Knows nothing about circuits beyond the numbers it is shown. */
export class PartView {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly terminals: { id: string; label: string; at: THREE.Vector3 }[];
  /** 0..1.6 LED brightness, read by the scene light */
  brightness = 0;
  /** The moving machine bolted to a motor. */
  machine: MachineView | null = null;
  /** The control lab has its own models. */
  lab: LabView | PlantView | CarView | null = null;
  private hung: (typeof HUNG)[PartSpec['kind']] | null;
  /** Armature of a relay, and the four rockers of an H-bridge. */
  private armature: THREE.Object3D | null = null;
  private rockers: THREE.Object3D[] = [];
  private lever: THREE.Group | null = null;
  private leverAngle = 0;
  private leverSpeed = 0;
  private bulb: THREE.MeshPhongMaterial | null = null;
  private bulbPlastic = 0;
  private halo: THREE.Sprite | null = null;
  private pool: THREE.Mesh | null = null;
  private contact: THREE.Mesh;
  private burnt = false;
  private hop = 0;
  private hopSpeed = 0;
  private swell = 1;
  hot = false;

  /** span: distance between its two holes when it is plugged into the breadboard, 0 while it lies loose. */
  constructor(readonly spec: PartSpec, readonly id = 'ghost', readonly span = 0) {
    this.group.add(this.body);
    this.hung = site.wall ? HUNG[spec.kind] ?? null : null;
    this.terminals = TERMINALS[spec.kind].map((t, i) => ({ id: `${id}.${t.pin}`, label: t.label, at: span ? new THREE.Vector3((i - 0.5) * span, BOARD.top + 0.05, 0) : this.hung ? hang(spec.kind, TERMINAL_AT[spec.kind][i].clone()) : TERMINAL_AT[spec.kind][i] }));
    this.build();
    const [w, h, d] = span ? (spec.kind === 'led' ? [0.46, 0.58, 0.42] : [1.0, 0.45, 0.45]) : GRAB[spec.kind];
    const grab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(!span && spec.kind === 'led' ? -0.05 : 0, h / 2 + (span ? BOARD.top : 0), 0), unseen);
    grab.name = 'grab';
    const stood = this.machine?.group ?? this.lab?.group;
    if (this.hung && stood) { stood.rotation.x = this.hung.tilt; stood.position.set(0, this.hung.out, this.hung.down); stood.add(grab); } else this.body.add(grab);
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), contactMaterial());
    const [cw, cd] = CONTACT[spec.kind];
    contact.scale.set(cw, cd, 1); contact.rotation.x = -Math.PI / 2; contact.position.y = 0.015; contact.raycast = () => {};
    this.group.add(contact);
    this.contact = contact;
    this.body.traverse((o) => { o.userData.partId = id; });
  }

  get glow() { return this.spec.kind === 'led' ? SIGNAL.ledGlow[this.spec.colour] : 0xffffff; }

  terminalWorld(index: number, out = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, false);
    return out.copy(this.terminals[index].at).applyMatrix4(this.group.matrixWorld);
  }

  private build() {
    switch (this.spec.kind) {
      case 'battery9v': this.buildBattery(); break;
      case 'switch': this.buildSwitch(); break;
      case 'resistor': this.buildResistor(this.spec.ohms); break;
      case 'led': this.buildLed(SIGNAL.ledPlastic[this.spec.colour]); break;
      case 'battery12v': this.buildBigBattery(); break;
      case 'fuse': this.buildFuse(this.spec.amps); break;
      case 'relay': this.buildRelay(); break;
      case 'transistor': this.buildTransistor(); break;
      case 'diode': this.buildDiode(); break;
      case 'hbridge': this.buildBridge(); break;
      case 'motor': case 'motor3': this.machine = new MachineView(this.spec.machine); this.body.add(this.machine.group); break;
      case 'gear': { const m = dress(new THREE.Mesh(gearShape(this.spec.teeth, this.spec.teeth > 20 ? PAINT.brass : PAINT.steel), solid)); m.position.y = gearRadius(this.spec.teeth) + 0.08; m.rotation.x = -0.35; this.body.add(m); break; }
      case 'weight': { const g = loadShape(this.spec.kg); g.position.y = this.spec.kg > 10 ? 1.18 : 0.86; this.body.add(g); break; }
      case 'bearing': { const m = bearingShape(new Sculpt(), [0, 0, 0], 1.5).mesh(); m.position.y = 0.42; m.rotation.x = -0.4; this.body.add(m); break; }
      case 'grid': case 'isolator': case 'fuses': case 'contactor': case 'overload': case 'press': this.lab = new PlantView(this.spec); this.body.add(this.lab.group); break;
      case 'accu': case 'engine4': case 'engine8': case 'distributor': case 'plug': case 'coil': case 'injector': case 'gasket': this.lab = new CarView(this.spec); this.body.add(this.lab.group); break;
      default: this.lab = new LabView(this.spec); this.body.add(this.lab.group);
    }
  }

  /** Leg that goes from the part down into its hole. */
  private static pin(s: Sculpt, from: number, y: number, to: number) { s.rod([[from, y, 0], [to, y - 0.02, 0], [to, BOARD.top - 0.05, 0]], 0.028, PAINT.steel); }

  /** Bent wire leg ending in the little eye that a clip bites. */
  private static leg(s: Sculpt, points: [number, number, number][]) {
    const [x, y, z] = points[points.length - 1];
    s.rod(points, 0.034, PAINT.steel).ring(0.1, 0.032, PAINT.steel, { p: [x, y, z], r: [Math.PI / 2, 0, 0] }, 14);
  }

  private buildBattery() {
    this.body.add(new Sculpt()
      .box(1.72, 1.66, 1.02, PAINT.navy, { p: [0, 0.86, 0], r: [0, 0, 0.006] }, 0.09)
      .box(1.77, 0.1, 1.07, PAINT.darkSteel, { p: [0, 0.07, 0] }, 0.04).box(1.77, 0.1, 1.07, PAINT.darkSteel, { p: [0, 1.67, 0] }, 0.04)
      .box(0.03, 1.5, 0.05, PAINT.darkSteel, { p: [0.865, 0.86, -0.2] }, 0.01) // jacket seam
      .box(1.6, 0.06, 0.9, PAINT.black, { p: [0, 1.73, 0] }, 0.02)
      .cyl(0.2, 0.2, 0.05, PAINT.steel, { p: [-0.46, 1.78, 0] }).lathe([[0, 0.24], [0.1, 0.24], [0.17, 0.21], [0.185, 0.16], [0.15, 0.1], [0.15, 0]], PAINT.steel, { p: [-0.46, 1.78, 0] })
      .cyl(0.25, 0.25, 0.05, PAINT.steel, { p: [0.46, 1.78, 0] }).lathe([[0.15, 0.08], [0.17, 0.24], [0.24, 0.22], [0.27, 0.1], [0.21, 0]], PAINT.steel, { p: [0.46, 1.78, 0] }, 6)
      .mesh());
    const face = card(1.62, 1.48, paint(324, 296, (g) => {
      g.fillStyle = '#29323f'; g.fillRect(0, 0, 324, 296);
      g.fillStyle = '#9a6b3e'; g.fillRect(0, 0, 324, 74);
      g.fillStyle = PRINT.ink; g.font = `700 64px ${FONT}`; g.textAlign = 'center'; g.fillText('+', 70, 58); g.fillText('−', 254, 58);
      g.fillStyle = PRINT.paper; g.font = `700 104px ${FONT}`; g.textAlign = 'left'; g.fillText('9 V', 22, 176);
      g.font = `600 27px ${FONT}`; g.fillText('KELDA alkaline', 24, 214); g.font = `500 19px ${FONT}`; g.fillStyle = '#9da4a8'; g.fillText('6LR61   Do not short', 24, 242);
      g.save(); g.translate(236, 252); g.rotate(-0.07); g.fillStyle = PRINT.sticky; g.fillRect(-74, -20, 150, 46);
      g.fillStyle = PRINT.ink; g.font = `400 34px ${HAND_FONT}`; g.textAlign = 'center'; g.fillText('bench 4, not yours', 0, 13, 140); g.restore();
      age(g, 1.6);
      g.strokeStyle = 'rgba(210,205,190,0.25)'; g.lineWidth = 1.5;
      for (let i = 0; i < 9; i++) { const x = Math.random() * 324, y = Math.random() * 296; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 - Math.random() * 80, y + 12); g.stroke(); }
    }).texture);
    face.position.set(0, 0.87, 0.515); face.rotation.z = 0.006;
    this.body.add(face);
    this.body.rotation.z = 0.03;
  }

  /** Brass post with the loop a clip bites, on a black foot. */
  private static post(s: Sculpt, at: THREE.Vector3, colour: Finish = PAINT.brass) {
    s.cyl(0.13, 0.16, 0.24, PAINT.black, { p: [at.x * 0.93, 0.13, at.z] }, 12).cyl(0.045, 0.045, 0.2, colour, { p: [at.x * 0.93, 0.3, at.z] }, 8).ring(0.1, 0.034, colour, { p: [at.x, at.y, at.z], r: [Math.PI / 2, 0, 0] }, 14);
  }
  /** Printed label lying flat on a board. */
  private flat(w: number, h: number, x: number, y: number, z: number, px: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
    const m = card(w, h, paint(Math.round(w * px), Math.round(h * px), (g) => draw(g, w * px, h * px)).texture);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); this.body.add(m);
  }

  private buildBigBattery() {
    const s = new Sculpt()
      .box(2.0, 1.3, 1.24, PAINT.black, { p: [0, 0.68, 0] }, 0.07).box(2.06, 0.2, 1.3, PAINT.charcoal, { p: [0, 1.32, 0] }, 0.05)
      .rod([[-0.72, 1.4, -0.45], [-0.66, 1.62, -0.45], [0.66, 1.62, -0.45], [0.72, 1.4, -0.45]], 0.05, PAINT.rubber);
    for (const [x, c] of [[-0.66, 0x9c2c20], [0.66, 0x2c2c30]] as const) s.cyl(0.2, 0.22, 0.08, { colour: c, surface: 'plastic' }, { p: [x, 1.45, 0] }).cyl(0.11, 0.13, 0.16, PAINT.steel, { p: [x, 1.53, 0] }, 14).ring(0.1, 0.034, PAINT.steel, { p: [x, 1.63, 0], r: [Math.PI / 2, 0, 0] }, 14);
    for (let i = 0; i < 6; i++) s.cyl(0.09, 0.09, 0.05, PAINT.oxblood, { p: [-0.35 + i * 0.14, 1.44, 0.4], s: 0.7 }, 10);
    this.body.add(s.mesh());
    const face = card(1.86, 1.02, paint(372, 204, (g) => {
      g.fillStyle = '#c9b45a'; g.fillRect(0, 0, 372, 204); g.fillStyle = '#24211f'; g.fillRect(0, 134, 372, 70);
      g.font = `700 92px ${FONT}`; g.fillText('12 V', 22, 100); g.textAlign = 'right'; g.font = `600 27px ${FONT}`; g.fillText('MULE', 350, 52); g.font = `500 20px ${FONT}`; g.fillText('lead acid, 40 Ah', 350, 82);
      g.fillStyle = '#d8ceb4'; g.font = `600 25px ${FONT}`; g.textAlign = 'left'; g.fillText('Hundreds of amps if shorted', 22, 178); age(g, 1.8);
    }).texture);
    face.position.set(0, 0.64, 0.632); this.body.add(face);
    const [p, n] = [sticker('+', 0.26, 0.26), sticker('−', 0.26, 0.26)];
    p.position.set(-0.96, 1.36, 0.655); n.position.set(0.96, 1.36, 0.655); p.scale.setScalar(0.75); n.scale.setScalar(0.75); this.body.add(p, n);
  }

  private buildFuse(amps: number) {
    // Blade fuses are colour coded by value; the number is printed as well.
    const colour = ({ 1: 0x55555c, 2: 0x9a9aa0, 3: 0x8a5cc0, 5: 0xc49a62, 10: 0xc23a2c, 15: 0x3c78c8 } as Record<number, number>)[amps] ?? 0x9a9aa0, s = new Sculpt();
    s.box(1.15, 0.24, 0.42, PAINT.black, { p: [0, 0.15, 0] }, 0.04).box(1.0, 0.16, 0.34, PAINT.charcoal, { p: [0, 0.31, 0] }, 0.03);
    for (const x of [-1, 1]) s.box(0.16, 0.34, 0.05, PAINT.steel, { p: [x * 0.27, 0.46, 0] }, 0.01).rod([[x * 0.56, 0.2, 0], [x * 0.8, 0.26, 0], [x * 0.95, 0.34, 0]], 0.045, PAINT.steel).ring(0.1, 0.034, PAINT.steel, { p: [x * 1.05, 0.34, 0], r: [Math.PI / 2, 0, 0] }, 14);
    s.rod([[-0.27, 0.62, 0], [-0.12, 0.78, 0], [0, 0.6, 0], [0.12, 0.78, 0], [0.27, 0.62, 0]], 0.022, PAINT.steel);
    this.body.add(s.mesh());
    this.bulb = solidMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
    this.body.add(dress(new THREE.Mesh(new Sculpt().box(0.92, 0.3, 0.24, { colour, surface: 'plastic' }, { p: [0, 0.87, 0] }, 0.05).box(0.8, 0.34, 0.16, { colour, surface: 'plastic' }, { p: [0, 0.6, 0] }, 0.03).geometry(), this.bulb)));
    const value = sticker(`${amps} A`, 0.62, 0.23); value.position.set(0, 0.88, 0.125); this.body.add(value);
  }

  private buildRelay() {
    const s = new Sculpt(), at = TERMINAL_AT.relay;
    s.box(1.7, 0.12, 1.75, PAINT.charcoal, { p: [0, 0.07, 0] }, 0.03);
    at.forEach((p) => PartView.post(s, p));
    s.box(0.1, 0.72, 0.62, PAINT.steel, { p: [-0.52, 0.5, 0] }, 0.02).cyl(0.06, 0.06, 0.78, PAINT.steel, { p: [-0.2, 0.42, 0], r: [0, 0, Math.PI / 2] }, 10);
    s.cyl(0.24, 0.24, 0.56, PAINT.copper, { p: [-0.18, 0.42, 0], r: [0, 0, Math.PI / 2] }, 20).cyl(0.29, 0.29, 0.05, PAINT.ivory, { p: [-0.47, 0.42, 0], r: [0, 0, Math.PI / 2] }, 20).cyl(0.29, 0.29, 0.05, PAINT.ivory, { p: [0.11, 0.42, 0], r: [0, 0, Math.PI / 2] }, 20);
    for (let i = 0; i < 7; i++) s.ring(0.243, 0.012, PAINT.brass, { p: [-0.4 + i * 0.075, 0.42, 0], r: [0, Math.PI / 2, 0] }, 20);
    s.box(0.07, 0.5, 0.18, PAINT.brass, { p: [0.62, 0.36, 0] }, 0.01).ball(0.055, PAINT.brass, { p: [0.57, 0.58, 0] }).box(0.07, 0.62, 0.18, PAINT.brass, { p: [0.62, 0.4, 0.42] }, 0.01);
    this.body.add(s.mesh());
    // The armature hinges on the frame and pulls the contact over with a click.
    this.armature = new THREE.Group(); this.armature.position.set(-0.52, 0.86, 0);
    this.armature.add(new Sculpt().box(0.92, 0.055, 0.5, PAINT.steel, { p: [0.46, 0, 0] }, 0.01).box(0.36, 0.05, 0.2, PAINT.brass, { p: [1.0, -0.04, 0] }, 0.01).ball(0.055, PAINT.brass, { p: [1.09, -0.09, 0] }).mesh());
    this.body.add(this.armature);
    this.flat(0.4, 0.34, -0.72, 0.135, -0.18, 200, (g, w, h) => { g.fillStyle = '#34353a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2dac4'; g.font = `700 34px ${FONT}`; g.textAlign = 'center'; g.fillText('A1', w / 2, 32); g.fillText('A2', w / 2, 64); });
    const face = sticker('12 V coil', 0.8, 0.17); face.position.set(-0.1, 0.16, 0.89); face.rotation.x = -0.5; this.body.add(face);
    this.flat(0.36, 1.56, 0.76, 0.135, 0, 130, (g, w, h) => { g.fillStyle = '#34353a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e2dac4'; g.font = `700 21px ${FONT}`; g.textAlign = 'center'; g.fillText('COM', w / 2, h * 0.5 - 0.66 * 130 + 7); g.fillText('NO', w / 2, h * 0.5 + 24); g.fillText('NC', w / 2, h * 0.5 + 0.66 * 130 + 7); });
  }

  private buildTransistor() {
    const s = new Sculpt(), [c, e, b] = TERMINAL_AT.transistor;
    PartView.leg(s, [[0.06, 0.78, 0.0], [0.08, 0.5, -0.2], [0.34, 0.35, -0.5], [c.x, c.y, c.z]]);
    PartView.leg(s, [[0.2, 0.78, 0.02], [0.2, 0.5, 0.2], [0.36, 0.35, 0.48], [e.x, e.y, e.z]]);
    PartView.leg(s, [[-0.14, 0.78, 0.02], [-0.2, 0.45, 0.05], [-0.5, 0.35, 0.02], [b.x, b.y, b.z]]);
    s.add(new THREE.CylinderGeometry(0.42, 0.42, 0.74, 20, 1, false, Math.PI / 2, Math.PI), PAINT.black, { p: [0.02, 1.1, 0.0] }).box(0.84, 0.74, 0.12, PAINT.black, { p: [0.02, 1.1, 0.05] }, 0.03);
    this.body.add(s.mesh());
    const face = sticker('BC337', 0.6, 0.2); face.position.set(0.02, 1.2, 0.115); this.body.add(face);
    for (const [t, p, dx] of [['C', c, 0.0], ['E', e, 0.0], ['B', b, 0]] as const) { const m = sticker(t, 0.2, 0.2); m.rotation.x = -Math.PI / 2; m.position.set(p.x + dx, 0.03, p.z + (t === 'C' ? -0.27 : 0.27)); this.body.add(m); }
  }

  private buildDiode() {
    const s = new Sculpt(), across: [number, number, number] = [0, 0, -Math.PI / 2];
    PartView.leg(s, [[-0.4, 0.34, 0], [-0.7, 0.35, 0.01], [-1.0, 0.34, 0]]); PartView.leg(s, [[0.4, 0.34, 0], [0.7, 0.35, -0.01], [1.0, 0.34, 0]]);
    s.lathe([[0, -0.46], [0.2, -0.46], [0.23, -0.42], [0.23, 0.42], [0.2, 0.46], [0, 0.46]], PAINT.black, { p: [0, 0.34, 0], r: across }, 20).cyl(0.236, 0.236, 0.13, PAINT.ivory, { p: [0.27, 0.34, 0], r: across }, 20);
    this.body.add(s.mesh());
  }

  private buildBridge() {
    const s = new Sculpt(), at = TERMINAL_AT.hbridge;
    s.box(2.5, 0.09, 1.9, { colour: 0x2c5a44, surface: 'plastic' }, { p: [0, 0.14, 0] }, 0.02);
    for (const x of [-1.12, 1.12]) for (const z of [-0.84, 0.84]) s.cyl(0.08, 0.08, 0.12, PAINT.brass, { p: [x, 0.06, z] }, 6);
    at.forEach((p, i) => PartView.post(s, p, i === 0 ? { colour: 0xb8402f, surface: 'metal' } : i === 1 ? PAINT.darkSteel : PAINT.brass));
    this.body.add(s.mesh());
    this.flat(2.3, 1.74, 0, 0.187, 0, 170, (g, w, h) => {
      g.fillStyle = '#2c5a44'; g.fillRect(0, 0, w, h);
      const X = (x: number) => w / 2 + x * 170, Z = (z: number) => h / 2 + z * 170;
      g.strokeStyle = '#b3a26a'; g.lineWidth = 7; const line = (...p: number[]) => { g.beginPath(); g.moveTo(X(p[0]), Z(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i]), Z(p[i + 1])); g.stroke(); };
      line(-1.15, -0.76, 0.42, -0.76); line(-1.15, 0.76, 0.42, 0.76); line(-0.42, -0.76, -0.42, 0.76); line(0.42, -0.76, 0.42, 0.76);
      line(-0.42, 0.06, 0.1, 0.06, 0.1, -0.12, 0.78, -0.12, 0.78, -0.55, 1.15, -0.55); line(0.42, 0.06, 0.78, 0.06, 0.78, 0.55, 1.15, 0.55);
      g.fillStyle = '#e2dac4'; g.font = `700 32px ${FONT}`; g.textAlign = 'center';
      ['1', '2', '3', '4'].forEach((n, i) => g.fillText(n, X(i < 2 ? -0.76 : 0.08), Z(i % 2 ? 0.42 : -0.38) + 10));
      g.font = `700 26px ${FONT}`; g.fillText('+', X(-1.02), Z(-0.55)); g.fillText('−', X(-1.02), Z(0.62)); g.fillText('M1', X(0.99), Z(-0.32)); g.fillText('M2', X(0.99), Z(0.36));
    });
    [[-0.42, -0.38], [-0.42, 0.42], [0.42, -0.38], [0.42, 0.42]].forEach(([x, z], i) => {
      const g = new THREE.Group(); g.position.set(x, 0.26, z);
      const rocker = new THREE.Group(); rocker.position.y = 0.09;
      rocker.add(new Sculpt().box(0.3, 0.12, 0.42, PAINT.black, {}, 0.03).box(0.2, 0.02, 0.1, { colour: 0xd9a72c, surface: 'plastic' }, { p: [0, 0.062, -0.12] }, 0.005).mesh());
      g.add(new Sculpt().box(0.42, 0.18, 0.54, PAINT.charcoal, {}, 0.03).mesh(), rocker);
      const area = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.7), unseen); area.name = 'grab'; area.position.y = 0.1; g.add(area);
      g.traverse((o) => { o.userData.gate = i; });
      this.rockers.push(rocker); this.body.add(g);
    });
  }

  private buildSwitch() {
    const s = new Sculpt()
      .box(1.9, 0.46, 1.25, PAINT.hammertone, { p: [0, 0.26, 0], r: [0, 0.02, 0] }, 0.07)
      .box(1.96, 0.06, 1.31, PAINT.darkSteel, { p: [0, 0.04, 0], r: [0, 0.02, 0] }, 0.02)
      .box(1.5, 0.03, 0.92, PAINT.steel, { p: [0, 0.5, 0], r: [0, 0.02, 0] }, 0.01)
      .cyl(0.31, 0.31, 0.07, PAINT.steel, { p: [0, 0.55, 0] }, 6)
      .lathe([[0.24, 0], [0.24, 0.05], [0.19, 0.08], [0.19, 0.2], [0.15, 0.22], [0.11, 0.16]], PAINT.darkSteel, { p: [0, 0.57, 0] });
    for (const x of [-0.65, 0.65]) for (const z of [-0.36, 0.36]) s.screw(x, 0.52, z);
    for (const side of [-1, 1]) {
      s.cyl(0.15, 0.17, 0.2, PAINT.black, { p: [side * 1.02, 0.36, 0], r: [0, 0, Math.PI / 2] })
        .cyl(0.055, 0.055, 0.34, PAINT.brass, { p: [side * 1.2, 0.36, 0], r: [0, 0, Math.PI / 2] }, 10)
        .cyl(0.11, 0.11, 0.07, PAINT.brass, { p: [side * 1.15, 0.36, 0], r: [0, 0, Math.PI / 2] }, 6)
        .ring(0.1, 0.034, PAINT.brass, { p: [side * 1.3, 0.36, 0], r: [Math.PI / 2, 0, 0] }, 14);
    }
    this.body.add(s.mesh());
    const plate = card(1.62, 0.3, paint(324, 60, (g) => {
      g.fillStyle = '#1f2022'; g.fillRect(0, 0, 324, 60);
      g.strokeStyle = '#8f8a7c'; g.lineWidth = 2; g.strokeRect(4, 4, 316, 52);
      g.fillStyle = '#ddd6c2'; g.font = `700 38px ${FONT}`; g.textAlign = 'left'; g.fillText('OFF', 20, 44); g.textAlign = 'right'; g.fillText('ON', 304, 44); if (this.spec.kind === 'switch' && this.spec.label) { g.textAlign = 'center'; g.font = `600 26px ${FONT}`; g.fillText(this.spec.label, 166, 41); } else if (this.spec.kind === 'switch' && this.spec.amps) { g.textAlign = 'center'; g.fillStyle = '#e0b34a'; g.fillText('0.5 A', 162, 44); }
      age(g);
    }).texture);
    plate.position.set(0, 0.27, 0.633); plate.rotation.y = 0.02;
    this.body.add(plate);
    this.lever = new THREE.Group();
    this.lever.position.y = 0.66;
    this.lever.add(new Sculpt()
      .lathe([[0.075, 0], [0.085, 0.25], [0.14, 0.62], [0.165, 0.8], [0.13, 0.93], [0, 0.97]], PAINT.steel)
      .lathe([[0.137, 0.5], [0.155, 0.52], [0.185, 0.78], [0.15, 0.96], [0, 1.02]], { colour: 0x7c2a22, surface: 'plastic' })
      .mesh());
    this.body.add(this.lever);
    this.leverAngle = 0.55;
  }

  private buildResistor(ohms: number) {
    const s = new Sculpt(), k = this.span ? 0.78 : 1, y = this.span ? BOARD.top + 0.21 : 0.36;
    if (this.span) for (const side of [-1, 1]) PartView.pin(s, side * 0.42, y, (side * this.span) / 2);
    else {
      PartView.leg(s, [[-0.5, 0.36, 0], [-0.78, 0.36, 0.01], [-0.98, 0.34, 0], [-1.2, 0.34, 0]]);
      PartView.leg(s, [[0.5, 0.36, 0], [0.8, 0.355, -0.015], [1.0, 0.34, 0], [1.2, 0.34, 0]]);
    }
    const across: [number, number, number] = [0, 0, -Math.PI / 2];
    s.lathe([[0, -0.6], [0.1, -0.6], [0.2, -0.56], [0.25, -0.47], [0.25, -0.36], [0.205, -0.27], [0.195, 0], [0.205, 0.27], [0.25, 0.36], [0.25, 0.47], [0.2, 0.56], [0.1, 0.6], [0, 0.6]], SIGNAL.resistor, { p: [0, y, 0], r: across, s: k }, 20);
    colourBands(ohms).forEach((name, i) => {
      const x = [-0.42, -0.17, 0.05, 0.42][i], r = i === 0 || i === 3 ? 0.258 : 0.205;
      s.cyl(r, r, 0.1, { colour: SIGNAL.band[name], surface: name === 'gold' ? 'metal' : 'plastic' }, { p: [x * k, y, 0], r: across, s: k }, 20);
    });
    this.body.add(s.mesh());
  }

  private buildLed(plastic: number) {
    // The long leg (anode) reaches further out; the rim is flat on the cathode side.
    // Plugged in, everything is smaller and sits lower: base of the dome just above the board.
    const s = new Sculpt(), k = this.span ? 0.5 : 1, up = (y: number) => (this.span ? BOARD.top + 0.13 + (y - 0.92) * k : y);
    if (this.span) for (const side of [-1, 1]) s.rod([[side * 0.13, up(1.15), 0], [side * 0.13, BOARD.top + 0.11, 0], [(side * this.span) / 2, BOARD.top + 0.05, 0], [(side * this.span) / 2, BOARD.top - 0.05, 0]], 0.028, PAINT.steel);
    else {
      PartView.leg(s, [[-0.17, 1.15, 0], [-0.17, 0.62, 0], [-0.24, 0.38, 0], [-0.55, 0.34, 0.01], [-1.15, 0.34, 0]]);
      PartView.leg(s, [[0.17, 1.15, 0], [0.17, 0.6, 0], [0.24, 0.38, 0], [0.45, 0.34, 0], [0.8, 0.34, 0]]);
    }
    s.box(0.22, 0.2, 0.07, PAINT.steel, { p: [-0.13 * k, up(1.2), 0], s: k }, 0.01).lathe([[0.03, 0], [0.12, 0.05], [0.16, 0.2], [0.13, 0.2], [0.06, 0.1]], PAINT.steel, { p: [0.12 * k, up(1.14), 0], s: k }, 12);
    this.body.add(s.mesh());
    const epoxy: Finish = { colour: 0xffffff, surface: 'plastic' };
    const dome = new Sculpt()
      .lathe([[0, 0.92], [0.4, 0.92], [0.42, 0.95], [0.415, 1.38], [0.385, 1.56], [0.3, 1.72], [0.16, 1.82], [0, 1.85]], epoxy, { p: [0, up(0), 0], s: k }, 24)
      .add(new THREE.CylinderGeometry(0.5, 0.51, 0.11, 24, 1, false, 0.42 + Math.PI / 2, Math.PI * 2 - 0.84), epoxy, { p: [0, up(0.94), 0], s: k })
      .geometry();
    this.bulb = solidMaterial({ color: plastic, emissive: this.glow, emissiveIntensity: 0, transparent: true, opacity: 0.88 });
    this.bulbPlastic = plastic;
    this.body.add(dress(new THREE.Mesh(dome, this.bulb)));
    glow ??= glowTexture();
    const light = { map: glow, color: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 };
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...light, depthTest: false }));
    this.halo.position.y = up(1.4);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial(light));
    this.pool.rotation.x = -Math.PI / 2; this.pool.position.y = this.span ? BOARD.top + 0.03 : 0.03; this.pool.scale.setScalar(this.span ? 0.55 : 1);
    this.halo.raycast = this.pool.raycast = () => {};
    this.group.add(this.halo, this.pool);
  }

  /** Little bounce, for landing and connecting. */
  bounce(strength = 1) { this.hopSpeed = 3.2 * strength; }

  /** One piece of a machine, or null for all of it. */
  setSpot(spot: Spot | null) { this.pieces?.setSpot(spot); }
  private get pieces() { return this.machine ?? (this.lab instanceof CarView ? this.lab : null); }
  /** One of the four switches of an H-bridge. */
  gateAt(gate: number, out = new THREE.Vector3()) { const r = this.rockers[gate]; return r ? r.getWorldPosition(out) : out.copy(this.group.position); }
  spotAt(spot: Spot, out = new THREE.Vector3()) {
    const at = this.pieces?.places.get(spot), from = at ? this.pieces!.group : this.group;
    from.updateWorldMatrix(true, false);
    return out.copy(at ?? new THREE.Vector3(0, GRIP_HEIGHT[this.spec.kind] * 0.8, 0)).applyMatrix4(from.matrixWorld);
  }
  /** Where a finger goes to work a knob or a button. */
  handleAt(out = new THREE.Vector3()) {
    if (!this.lab) return out.copy(this.group.position).setY(GRIP_HEIGHT[this.spec.kind]);
    this.lab.group.updateWorldMatrix(true, false);
    return this.lab.handle === this.lab.group.position ? out.copy(this.group.position) : out.copy(this.lab.handle).applyMatrix4(this.lab.group.matrixWorld);
  }
  lockAt(out = new THREE.Vector3()) { return this.lab instanceof PlantView ? this.lab.group.localToWorld(out.copy(this.lab.lockSpot)) : out.copy(this.group.position); }
  setHot(hot: boolean) {
    if (hot !== this.hot) { this.hot = hot; setHot(this.body, hot); }
  }

  private char() {
    this.burnt = true;
    if (this.machine) return;
    if (this.bulb) { this.bulb.color.set(0x1d1916); this.bulb.opacity = 0.96; }
    else {
      this.body.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m.name === 'rim' || m.name === 'grab') return;
        const printed = m.material as THREE.MeshLambertMaterial;
        m.material = printed.map ? new THREE.MeshLambertMaterial({ map: printed.map, color: 0x4a4038 }) : solidMaterial({ color: 0x4a4038 });
      });
    }
  }

  /** Mirrors the simulated part. time drives small wobbles. */
  update(dt: number, part: Part, light: number, time: number, calm: boolean) {
    this.hopSpeed -= 26 * dt;
    this.hop += this.hopSpeed * dt;
    if (this.hop < 0) { this.hop = 0; this.hopSpeed = this.hopSpeed < -1.2 ? -this.hopSpeed * 0.35 : 0; }
    this.swell = ease(this.swell, this.hot ? 1.06 : 1, 18, dt);
    this.body.position.y = calm ? 0 : this.hop;
    this.body.scale.setScalar(this.swell);
    this.contact.position.y = 0.015 - this.group.position.y;
    this.contact.visible = !this.span && this.spec.kind !== 'motor3' && this.spec.kind !== 'press' && !this.spec.kind.startsWith('engine') && this.spec.kind !== 'distributor' && this.group.position.y < 0.3;
    if (part.stress > 0.15 && !part.failed && !calm) this.body.position.x = Math.sin(time * 70) * 0.03 * part.stress;
    else this.body.position.x = 0;

    if (this.lever) {
      // Underdamped spring, so the lever slams over and shivers.
      const target = part.closed ? -0.55 : 0.55;
      const h = Math.min(dt, 1 / 60);
      this.leverSpeed += ((target - this.leverAngle) * 900 - this.leverSpeed * 26) * h;
      this.leverAngle += this.leverSpeed * h;
      this.lever.rotation.z = this.leverAngle;
    }
    if (part.failed && !this.burnt) this.char();
    this.machine?.update(dt, part, time, calm); this.lab?.update(dt, part, light, time, calm);
    if (this.armature) this.armature.rotation.z = ease(this.armature.rotation.z, part.closed ? -0.19 : -0.02, 45, dt);
    this.rockers.forEach((r, i) => { r.rotation.x = ease(r.rotation.x, part.gates?.[i] ? -0.28 : 0.28, 30, dt); });

    if (this.bulb && this.halo && this.pool && this.spec.kind === 'led') {
      const spec = LEDS[this.spec.colour];
      const amps = light;
      let b = amps < 1e-5 ? 0 : Math.min((amps / spec.normalAmps) ** 0.55, 1.7);
      if (amps > spec.maxAmps && !calm) b *= 0.85 + 0.15 * Math.sin(time * 55);
      this.brightness = ease(this.brightness, b, 30, dt);
      this.bulb.emissiveIntensity = this.brightness * 0.9;
      if (!part.failed) this.bulb.color.set(this.bulbPlastic).multiplyScalar(1 - 0.4 * Math.min(this.brightness, 1));
      (this.halo.material as THREE.SpriteMaterial).opacity = Math.min(this.brightness, 1) * 0.6;
      this.halo.scale.setScalar(1.8 + this.brightness * 3.4);
      (this.pool.material as THREE.MeshBasicMaterial).opacity = Math.min(this.brightness, 1.3) * 0.6;
    }
  }

  setLeverPull(amount: number) { if (this.lever) this.lever.rotation.z = this.leverAngle + amount; }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.name === 'rim') return;
      m.geometry.dispose();
      const { map } = m.material as THREE.MeshLambertMaterial; // printed labels are painted for each part
      if (map && map !== glow && map !== smudge?.map) map.dispose();
    });
  }
}

/** Rings marking the terminals a lead or probe can go to. */
export const targetRing = () => new THREE.InstancedMesh(
  new THREE.TorusGeometry(0.25, 0.032, 6, 28).rotateX(Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: SIGNAL.highlight, depthTest: false, transparent: true, opacity: 0.92 }), 64,
);
