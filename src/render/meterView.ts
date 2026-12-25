import * as THREE from 'three';
import type { MeterMode, Reading } from '../sim/multimeter';
import { FONT, HAND_FONT, PAINT, PRINT, SIGNAL } from './look';
import { Rope } from './ropes';
import { Sculpt, age, card, ease, easeVec, paint, setHot } from './sculpt';

const FACE_W = 2.36, FACE_H = 3.9, PX = 130;
const SIGNAL_CSS = '#b5553c';
const DIAL = { x: 1.18, y: 2.42, r: 0.62, labels: 0.93 };
/** Dial positions, clockwise from the top left, in radians from straight up. */
const STOPS: { mode: MeterMode; angle: number; label: string }[] = [
  { mode: 'off', angle: -2.05, label: 'OFF' },
  { mode: 'dcv', angle: -1.15, label: 'V=' },
  { mode: 'acv', angle: -0.4, label: 'V~' },
  { mode: 'ohm', angle: 0.4, label: 'Ω' },
  { mode: 'cont', angle: 1.15, label: '•))' },
  { mode: 'ma', angle: 1.76, label: 'mA=' },
  { mode: 'amp', angle: 2.36, label: '10A=' },
];
export const MODE_NAMES: Record<MeterMode, string> = {
  off: 'Off', dcv: 'Volts, DC (steady)', acv: 'Volts, AC (alternating)', ohm: 'Resistance', cont: 'Continuity: beeps if connected', ma: 'Small current, DC (in the loop only, 500 mA at most)', amp: 'Big current, DC (in the loop only, 10 A at most)',
};

/** Clamp meter: jaws that go round one lead. The tip of the jaws is the origin. */
export function clampModel(): THREE.Group {
  const g = new THREE.Group(), s = new Sculpt();
  s.ring(0.3, 0.075, PAINT.charcoal, { p: [0, 0, 0] }, 24).box(0.62, 0.34, 0.2, PAINT.ochre, { p: [0, 0.42, 0] }, 0.06).box(0.56, 1.05, 0.26, PAINT.charcoal, { p: [0, 1.05, 0] }, 0.07).box(0.4, 0.24, 0.02, PAINT.putty, { p: [0, 1.32, 0.135] }, 0.01).box(0.16, 0.3, 0.12, PAINT.ochre, { p: [-0.36, 0.72, 0], r: [0, 0, 0.3] }, 0.03);
  g.add(s.mesh()); g.traverse((o) => { o.raycast = () => {}; }); g.visible = false;
  return g;
}

/** A pressure gauge on a short push-in stem, held to the end of a hose. */
export function gaugeModel() {
  const g = new THREE.Group(), needle = new THREE.Group();
  g.add(new Sculpt().cyl(0.05, 0.07, 0.5, PAINT.brass, { p: [0, 0.25, 0] }, 10).cyl(0.12, 0.12, 0.14, PAINT.brass, { p: [0, 0.5, 0] }, 6).cyl(0.42, 0.42, 0.16, PAINT.black, { p: [0, 0.95, 0], r: [Math.PI / 2, 0, 0] }, 28).mesh());
  const face = card(0.74, 0.74, paint(200, 200, (c) => {
    c.clearRect(0, 0, 200, 200); c.fillStyle = PRINT.card; c.beginPath(); c.arc(100, 100, 99, 0, 7); c.fill(); c.strokeStyle = c.fillStyle = PRINT.ink; c.lineWidth = 4; c.font = `700 26px ${FONT}`; c.textAlign = 'center';
    for (let i = 0; i <= 8; i++) { const a = -2.3 + (i / 8) * 4.6, x = Math.sin(a), y = -Math.cos(a); c.beginPath(); c.moveTo(100 + x * 92, 100 + y * 92); c.lineTo(100 + x * 78, 100 + y * 78); c.stroke(); if (i % 2 === 0) c.fillText(String(i), 100 + x * 60, 109 + y * 60); }
    c.font = `600 21px ${FONT}`; c.fillText('bar', 100, 152);
  }).texture, { transparent: true });
  face.position.set(0, 0.95, 0.085); needle.position.set(0, 0.95, 0.1); needle.add(new Sculpt().box(0.03, 0.3, 0.014, PAINT.oxblood, { p: [0, 0.11, 0] }, 0.003).mesh({ shadow: false }));
  g.add(face, needle); g.traverse((o) => { o.raycast = () => {}; }); g.visible = false; g.scale.setScalar(1.3);
  return { group: g, show: (bar: number, dt: number) => { needle.rotation.z = ease(needle.rotation.z, 2.3 - (Math.min(8, Math.max(0, bar)) / 8) * 4.6, 16, dt); } };
}

const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', O: 'abcdef', L: 'fed',
};

function drawDigit(g: CanvasRenderingContext2D, ch: string, x: number, y: number, w: number, h: number) {
  const t = w * 0.2, m = h / 2;
  const bar: Record<string, [number, number, number, number]> = {
    a: [t * 0.6, 0, w - t * 1.2, t], g: [t * 0.6, m - t / 2, w - t * 1.2, t], d: [t * 0.6, h - t, w - t * 1.2, t],
    f: [0, t * 0.6, t, m - t * 0.9], b: [w - t, t * 0.6, t, m - t * 0.9], e: [0, m + t * 0.3, t, m - t * 0.9], c: [w - t, m + t * 0.3, t, m - t * 0.9],
  };
  for (const s of SEGMENTS[ch] ?? '') { const [bx, by, bw, bh] = bar[s]; g.fillRect(x + bx, y + by, bw, bh); }
}

/** The 3D multimeter, its dial, display and two probes on cables. */
export class MeterView {
  readonly group = new THREE.Group();
  readonly probes: Record<'red' | 'black', { model: THREE.Group; rope: Rope; tail: THREE.Object3D; hot: boolean; bite: number }>;
  private face: THREE.Mesh;
  private knob = new THREE.Group();
  private lcd = paint(320, 140, () => {});
  private shown = '';
  private bodyHot = false;
  private jacks = { red: new THREE.Vector3(1.6, 0.3, 3.72), black: new THREE.Vector3(1.18, 0.3, 3.72) };
  private tilted = new THREE.Group();
  /** Where the meter's corner of the desk is now. */
  readonly frame = new THREE.Matrix4();

  constructor(scene: THREE.Object3D) {
    this.group.position.set(6.4, 0, 1.2);
    this.group.scale.setScalar(0.88);
    this.group.rotation.y = -0.13;
    this.tilted.rotation.x = 0.42;
    this.tilted.position.set(0, 0.95, 0);
    this.group.add(this.tilted);
    // Tilted space: x right, z towards the player, y out of the face.
    const body = new Sculpt()
      .box(2.78, 0.6, 4.34, PAINT.ochre, { p: [0, -0.34, 0] }, 0.13)
      .box(2.52, 0.62, 4.08, PAINT.charcoal, { p: [0, -0.3, 0] }, 0.08)
      .box(2.2, 0.05, 1.02, PAINT.black, { p: [0, 0.03, -FACE_H / 2 + 0.6] }, 0.02) // display bezel
      .box(0.5, 0.12, 2.6, PAINT.charcoal, { p: [0, -0.86, -1.1], r: [-0.62, 0, 0] });
    for (const x of [-1.33, 1.33]) for (let i = 0; i < 6; i++) body.box(0.1, 0.44, 0.1, PAINT.ochre, { p: [x, -0.32, -0.4 + i * 0.22] }, 0.03); // grip ribs
    for (const x of [-1.13, 1.13]) for (const z of [-1.92, 1.92]) body.screw(x, 0.02, z, [0, 0, 0], 0.07, PAINT.darkSteel);
    for (const c of ['red', 'black'] as const) {
      const j = this.jacks[c], x = j.x - FACE_W / 2, z = j.z - FACE_H / 2, plug = { colour: SIGNAL.probe[c], surface: 'rubber' as const };
      body.ring(0.19, 0.035, plug, { p: [x, 0.045, z], r: [Math.PI / 2, 0, 0] })
        .lathe([[0.15, 0], [0.15, 0.16], [0.11, 0.2], [0.09, 0.42], [0.06, 0.44]], plug, { p: [x, 0.03, z], r: [0.55, 0, 0] }, 12);
      for (let i = 0; i < 3; i++) body.ring(0.1 - i * 0.008, 0.016, plug, { p: [x, 0.23 + i * 0.055, z + 0.13 + i * 0.034], r: [Math.PI / 2 + 0.55, 0, 0] }, 10); // strain relief
    }
    this.tilted.add(body.mesh());
    const px = (v: number) => v * PX;
    this.face = card(FACE_W, FACE_H, paint(px(FACE_W), px(FACE_H), (g) => {
      g.fillStyle = PRINT.panel; g.fillRect(0, 0, px(FACE_W), px(FACE_H));
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const spot = (angle: number, r: number) => [px(DIAL.x + Math.sin(angle) * r), px(DIAL.y - Math.cos(angle) * r)] as const;
      g.strokeStyle = '#77736a'; g.lineWidth = 1.6;
      for (const s of STOPS) { g.beginPath(); g.moveTo(...spot(s.angle, 0.63)); g.lineTo(...spot(s.angle, 0.74)); g.stroke(); }
      g.strokeStyle = SIGNAL_CSS; g.lineWidth = 3; g.beginPath(); g.arc(px(DIAL.x), px(DIAL.y), px(0.7), 0.42, 0.72); g.stroke();
      for (const s of STOPS) {
        const [x, y] = spot(s.angle, DIAL.labels);
        g.fillStyle = s.mode === 'ma' || s.mode === 'amp' ? '#e07a5c' : s.mode === 'off' ? '#a8a294' : '#e2dac4';
        g.font = `600 ${s.mode === 'off' ? 25 : s.mode === 'amp' ? 29 : 33}px ${FONT}`; g.fillText(s.label, x, y + 2);
      }
      g.fillStyle = '#a8a294'; g.font = `500 17px ${FONT}`; g.fillText('COM', px(0.84), px(3.72)); g.fillText('V Ω A', px(1.98), px(3.66)); g.fillText('mA: 500 mA fuse', px(1.86), px(3.82) - 1);
      g.fillStyle = PRINT.sticky; g.save(); g.translate(px(0.34), px(3.62)); g.rotate(0.05); g.fillRect(-38, -19, 78, 40); g.fillStyle = PRINT.ink; g.font = `400 25px ${HAND_FONT}`; g.fillText('no. 7', 0, 2); g.restore();
      age(g, 1.2);
    }).texture);
    this.face.rotation.x = -Math.PI / 2; this.face.position.y = 0.03;
    this.face.userData.meterFace = true;
    this.tilted.add(this.face);
    const screen = card(1.98, 0.87, this.lcd.texture, { unlit: true });
    screen.rotation.x = -Math.PI / 2; screen.position.set(0, 0.06, -FACE_H / 2 + 0.6);
    this.tilted.add(screen);
    const knob = new Sculpt()
      .lathe([[0, 0.2], [0.44, 0.2], [0.5, 0.15], [0.53, 0]], PAINT.black, {}, 28)
      .box(0.2, 0.17, 0.94, PAINT.black, { p: [0, 0.25, 0] }, 0.05).box(0.045, 0.02, 0.36, PAINT.ivory, { p: [0, 0.336, -0.27] }, 0.006);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; knob.box(0.05, 0.13, 0.05, PAINT.black, { p: [Math.sin(a) * 0.51, 0.07, Math.cos(a) * 0.51], r: [0, a, 0] }, 0.012); }
    this.knob.add(knob.mesh());
    this.knob.position.set(DIAL.x - FACE_W / 2, 0.05, DIAL.y - FACE_H / 2);
    this.knob.traverse((o) => { o.userData.meterFace = true; });
    this.tilted.add(this.knob);
    this.group.traverse((o) => { o.userData.meter = true; });
    scene.add(this.group);
    this.group.updateMatrixWorld(true);

    const probe = (colour: 'red' | 'black') => {
      const hex = SIGNAL.probe[colour], grip = { colour: hex, surface: 'rubber' as const };
      const model = new THREE.Group();
      const s = new Sculpt()
        .lathe([[0, 0], [0.018, 0.03], [0.036, 0.12], [0.036, 0.42]], PAINT.steel, {}, 10)
        .lathe([[0.04, 0.36], [0.075, 0.4], [0.1, 0.56], [0.19, 0.6], [0.2, 0.65], [0.13, 0.69], [0.125, 0.8], [0.145, 1.1], [0.14, 1.55], [0.1, 1.68], [0.065, 1.9], [0, 1.92]], grip, {}, 16);
      for (let i = 0; i < 7; i++) s.ring(0.138, 0.013, grip, { p: [0, 0.86 + i * 0.075, 0], r: [Math.PI / 2, 0, 0] }, 14);
      for (let i = 0; i < 4; i++) s.ring(0.088 - i * 0.006, 0.012, grip, { p: [0, 1.7 + i * 0.05, 0], r: [Math.PI / 2, 0, 0] }, 10);
      model.add(s.mesh());
      model.traverse((o) => { o.userData.probe = colour; });
      const tail = new THREE.Object3D();
      tail.position.y = 1.9;
      model.add(tail);
      model.position.copy(this.parkSpot(colour));
      scene.add(model);
      model.updateMatrixWorld(true);
      const rope = new Rope(this.jackWorld(colour), tail.getWorldPosition(new THREE.Vector3()), 0.045, hex, 1.0, colour === 'red' ? 0.6 : 0.3);
      scene.add(rope.mesh);
      return { model, rope, tail, hot: false, bite: 0 };
    };
    this.probes = { red: probe('red'), black: probe('black') };
    this.drawLcd('off', { value: 0, text: '', unit: '', live: false, beep: false });
  }

  parkSpot(colour: 'red' | 'black') { return new THREE.Vector3(colour === 'red' ? 5.35 : 5.0, 0.16, colour === 'red' ? 4.25 : 4.75).applyMatrix4(this.frame); }

  private jackWorld(colour: 'red' | 'black') {
    const j = this.jacks[colour];
    return this.world().localToWorld(new THREE.Vector3(j.x - FACE_W / 2, 0.16, j.z - FACE_H / 2));
  }
  private world() { this.tilted.updateWorldMatrix(true, false); return this.tilted; }
  get screenCentre() { return this.world().localToWorld(new THREE.Vector3(0, 0, -0.3)); }

  /** Where a dial position is, for pointing at it. */
  dialSpot(mode: MeterMode) { const { angle } = STOPS.find((s) => s.mode === mode)!; return this.tilted.localToWorld(new THREE.Vector3(DIAL.x - FACE_W / 2 + Math.sin(angle) * DIAL.labels, 0.12, DIAL.y - FACE_H / 2 - Math.cos(angle) * DIAL.labels)); }

  /** Which dial position a click on the face means, or null for the display area. */
  modeAt(world: THREE.Vector3): MeterMode | null {
    const p = this.tilted.worldToLocal(world.clone());
    const x = p.x + FACE_W / 2 - DIAL.x, y = p.z + FACE_H / 2 - DIAL.y;
    if (y < -1.25 || y > 1.05) return null;
    const angle = Math.atan2(x, -y);
    return STOPS.reduce((best, s) => (Math.abs(s.angle - angle) < Math.abs(best.angle - angle) ? s : best)).mode;
  }

  /** Angle by which the desk is stood up against the wall. */
  stood = 0;
  /** How large the probes are drawn. */
  size = 1;
  set shown3d(on: boolean) { this.group.visible = on; for (const p of [this.probes.red, this.probes.black]) p.model.visible = p.rope.mesh.visible = on; }

  hover(body: boolean, probe: 'red' | 'black' | null) {
    if (body !== this.bodyHot) { this.bodyHot = body; setHot(this.tilted, body); }
    for (const c of ['red', 'black'] as const) {
      const p = this.probes[c];
      if (p.hot !== (probe === c)) { p.hot = probe === c; setHot(p.model, p.hot); }
    }
  }

  drawLcd(mode: MeterMode, r: Reading) {
    const key = `${mode}|${r.text}|${r.unit}|${r.live}|${r.beep}`;
    if (key === this.shown) return;
    this.shown = key;
    const { g, texture } = this.lcd;
    g.fillStyle = mode === 'off' ? PRINT.lcdOff : PRINT.lcd; g.fillRect(0, 0, 320, 140);
    const inner = g.createLinearGradient(0, 0, 0, 40); inner.addColorStop(0, 'rgba(10,14,10,0.5)'); inner.addColorStop(1, 'rgba(10,14,10,0)'); g.fillStyle = inner; g.fillRect(0, 0, 320, 40);
    if (mode !== 'off') {
      g.fillStyle = PRINT.lcdInk;
      const digits = r.text.replace('.', '').length, h = 72, w = digits > 4 ? 236 / digits - 11 : 38, y = 46; // the better meter has more to show
      let x = 246;
      for (let i = r.text.length - 1; i >= 0; i--) {
        if (r.text[i] === '.') { g.fillRect(x - 7, y + h - 9, 9, 9); continue; }
        x -= w + 11;
        drawDigit(g, r.text[i], x, y, w, h);
      }
      g.font = `600 34px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(r.unit, 252, 116);
      g.font = `600 23px ${FONT}`;
      g.fillText({ dcv: 'DC', acv: 'AC', ohm: 'Ω', cont: r.beep ? '•)))' : '•)', ma: 'DC', amp: 'DC', off: '' }[mode], 18, 34);
      if (r.live) { g.fillRect(86, 12, 216, 28); g.fillStyle = PRINT.lcd; g.fillText('⚠ CIRCUIT LIVE', 96, 34); }
    }
    texture.needsUpdate = true;
  }

  /** tips: where each probe tip should be, or null when parked. */
  update(dt: number, mode: MeterMode, tips: Record<'red' | 'black', { at: THREE.Vector3; held: boolean } | null>) {
    const stop = STOPS.find((s) => s.mode === mode)!;
    this.knob.rotation.y = ease(this.knob.rotation.y, -stop.angle, 22, dt);
    for (const c of ['red', 'black'] as const) {
      const p = this.probes[c], tip = tips[c];
      const to = tip?.at ?? this.parkSpot(c);
      easeVec(p.model.position, to, tip?.held ? 40 : 18, dt); p.model.scale.setScalar(this.size);
      const lean = tip ? [0.45, 0, c === 'red' ? -0.5 : -0.75] : [Math.PI / 2 - 0.06 - this.stood, 0, -1.1];
      p.model.rotation.x = ease(p.model.rotation.x, lean[0], 16, dt);
      p.model.rotation.z = ease(p.model.rotation.z, lean[2], 16, dt);
      p.model.updateMatrixWorld(true);
      p.rope.pull = this.stood ? 0.8 : 0;
      p.rope.update(dt, this.jackWorld(c), p.tail.getWorldPosition(new THREE.Vector3()));
    }
  }
}
