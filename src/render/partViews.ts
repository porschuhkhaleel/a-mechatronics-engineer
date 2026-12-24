import * as THREE from 'three';
import { LEDS } from '../content/partsData';
import { BOARD } from '../sim/board';
import { TERMINALS, colourBands, type Part, type PartSpec } from '../sim/parts';
import { FONT, HAND_FONT, PAINT, PRINT, SIGNAL, solidMaterial, type Finish } from './look';
import { Sculpt, age, card, dress, ease, paint, setHot } from './sculpt';

/** Where the clips bite, in part space. Same order as TERMINALS. */
const TERMINAL_AT: Record<PartSpec['kind'], [THREE.Vector3, THREE.Vector3]> = {
  battery9v: [new THREE.Vector3(-0.46, 2.0, 0), new THREE.Vector3(0.46, 2.0, 0)],
  switch: [new THREE.Vector3(-1.3, 0.36, 0), new THREE.Vector3(1.3, 0.36, 0)],
  resistor: [new THREE.Vector3(-1.2, 0.34, 0), new THREE.Vector3(1.2, 0.34, 0)],
  led: [new THREE.Vector3(-1.15, 0.34, 0), new THREE.Vector3(0.8, 0.34, 0)],
};
/** Footprint radius used to keep parts from overlapping. */
export const FOOTPRINT: Record<PartSpec['kind'], number> = { battery9v: 0.95, switch: 1.25, resistor: 1.05, led: 0.95 };
/** Height at which a hand grips the part. */
export const GRIP_HEIGHT: Record<PartSpec['kind'], number> = { battery9v: 1.7, switch: 0.7, resistor: 0.65, led: 1.5 };

/** Generous invisible box for picking a part up: width, height, depth. */
const GRAB: Record<PartSpec['kind'], [number, number, number]> = {
  battery9v: [1.9, 1.9, 1.2], switch: [2.1, 1.1, 1.4], resistor: [1.7, 0.8, 0.8], led: [1.3, 2.0, 1.1],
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
export const BULK: Partial<Record<PartSpec['kind'], [number, number, number]>> = { battery9v: [0.88, 0.54, 1.75], switch: [0.98, 0.66, 0.5] };

/** Size of the dark smudge where a part meets the desk. */
const CONTACT: Record<PartSpec['kind'], [number, number]> = { battery9v: [2.6, 1.9], switch: [3.0, 2.1], resistor: [2.2, 1.0], led: [1.9, 0.9] };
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
    this.terminals = TERMINALS[spec.kind].map((t, i) => ({ id: `${id}.${t.pin}`, label: t.label, at: span ? new THREE.Vector3((i - 0.5) * span, BOARD.top + 0.05, 0) : TERMINAL_AT[spec.kind][i] }));
    this.build();
    const [w, h, d] = span ? (spec.kind === 'led' ? [0.46, 0.58, 0.42] : [1.0, 0.45, 0.45]) : GRAB[spec.kind];
    const grab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(!span && spec.kind === 'led' ? -0.05 : 0, h / 2 + (span ? BOARD.top : 0), 0), unseen);
    grab.name = 'grab';
    this.body.add(grab);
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
      g.fillStyle = '#ddd6c2'; g.font = `700 38px ${FONT}`; g.textAlign = 'left'; g.fillText('OFF', 20, 44); g.textAlign = 'right'; g.fillText('ON', 304, 44);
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

  setHot(hot: boolean) {
    if (hot !== this.hot) { this.hot = hot; setHot(this.body, hot); }
  }

  private char() {
    this.burnt = true;
    if (this.bulb) { this.bulb.color.set(0x1d1916); this.bulb.opacity = 0.96; }
    else if (this.spec.kind !== 'switch') {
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
    this.contact.visible = !this.span && this.group.position.y < 0.3;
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
