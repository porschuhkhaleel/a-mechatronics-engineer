import * as THREE from 'three';
import type { MeterMode, Reading } from '../sim/multimeter';
import { Rope } from './ropes';
import { FONT, Sculpt, card, ease, easeVec, paint, setHot } from './sculpt';

const FACE_W = 2.36, FACE_H = 3.9, PX = 130;
const DIAL = { x: 1.18, y: 2.42, r: 0.62, labels: 0.93 };
/** Dial positions, clockwise from the top left, in radians from straight up. */
const STOPS: { mode: MeterMode; angle: number; label: string }[] = [
  { mode: 'off', angle: -2.05, label: 'OFF' },
  { mode: 'dcv', angle: -1.15, label: 'V=' },
  { mode: 'acv', angle: -0.4, label: 'V~' },
  { mode: 'ohm', angle: 0.4, label: 'Ω' },
  { mode: 'cont', angle: 1.15, label: '•))' },
  { mode: 'ma', angle: 2.05, label: 'mA=' },
];
export const MODE_NAMES: Record<MeterMode, string> = {
  off: 'Off', dcv: 'Volts, DC (steady)', acv: 'Volts, AC (alternating)', ohm: 'Resistance', cont: 'Continuity: beeps if connected', ma: 'Current, DC (in the loop only)',
};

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

  constructor(scene: THREE.Object3D) {
    this.group.position.set(6.4, 0, 1.2);
    this.group.scale.setScalar(0.88);
    this.group.rotation.y = -0.13;
    this.tilted.rotation.x = 0.42;
    this.tilted.position.set(0, 0.95, 0);
    this.group.add(this.tilted);
    // Tilted space: x right, z towards the player, y out of the face.
    this.tilted.add(new Sculpt()
      .box(2.75, 0.62, 4.3, 0xff7a2f, { p: [0, -0.33, 0] }, 0.26)
      .box(2.55, 0.62, 4.1, 0x3a3352, { p: [0, -0.29, 0] }, 0.2)
      .box(0.5, 0.3, 1.5, 0x3a3352, { p: [0, -0.8, -1.2], r: [-0.7, 0, 0] })
      .cyl(0.17, 0.17, 0.16, 0xe8352b, { p: [0.42, 0.06, 1.77] }).cyl(0.17, 0.17, 0.16, 0x17131f, { p: [0, 0.06, 1.77] })
      .mesh());
    const px = (v: number) => v * PX;
    this.face = card(FACE_W, FACE_H, paint(px(FACE_W), px(FACE_H), (g) => {
      g.fillStyle = '#3a3352'; g.fillRect(0, 0, px(FACE_W), px(FACE_H));
      g.fillStyle = '#4b4369'; g.beginPath(); g.arc(px(DIAL.x), px(DIAL.y), px(0.72), 0, 7); g.fill();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff6df';
      for (const s of STOPS) {
        g.font = `800 ${s.mode === 'off' ? 25 : 31}px ${FONT}`;
        g.fillText(s.label, px(DIAL.x + Math.sin(s.angle) * DIAL.labels), px(DIAL.y - Math.cos(s.angle) * DIAL.labels) + 2);
      }
      g.font = `700 19px ${FONT}`; g.fillText('COM', px(0.86), px(3.72)); g.fillText('V Ω mA', px(2.02), px(3.72));
    }).texture);
    this.face.rotation.x = -Math.PI / 2; this.face.position.y = 0.03;
    this.face.userData.meterFace = true;
    this.tilted.add(this.face);
    const screen = card(2.1, 0.92, this.lcd.texture);
    screen.rotation.x = -Math.PI / 2; screen.position.set(0, 0.045, -FACE_H / 2 + 0.6);
    this.tilted.add(screen);
    this.knob.add(new Sculpt().cyl(0.5, 0.56, 0.26, 0xffc928, { p: [0, 0.13, 0] }, 20).box(0.17, 0.12, 0.78, 0x2a1f3d, { p: [0, 0.3, -0.06] }, 0.04).mesh());
    this.knob.position.set(DIAL.x - FACE_W / 2, 0.05, DIAL.y - FACE_H / 2);
    this.knob.traverse((o) => { o.userData.meterFace = true; });
    this.tilted.add(this.knob);
    this.group.traverse((o) => { o.userData.meter = true; });
    scene.add(this.group);
    this.group.updateMatrixWorld(true);

    const probe = (colour: 'red' | 'black') => {
      const hex = colour === 'red' ? 0xe8352b : 0x4a4458;
      const model = new THREE.Group();
      model.add(new Sculpt()
        .cyl(0.03, 0.055, 0.42, 0xd7dde8, { p: [0, 0.2, 0] }, 8)
        .cyl(0.17, 0.1, 0.3, hex, { p: [0, 0.5, 0] }).cyl(0.14, 0.16, 1.25, hex, { p: [0, 1.25, 0] })
        .ring(0.17, 0.05, hex, { p: [0, 0.7, 0], r: [Math.PI / 2, 0, 0] })
        .mesh());
      model.traverse((o) => { o.userData.probe = colour; });
      const tail = new THREE.Object3D();
      tail.position.y = 1.9;
      model.add(tail);
      model.position.copy(this.parkSpot(colour));
      scene.add(model);
      model.updateMatrixWorld(true);
      const rope = new Rope(this.jackWorld(colour), tail.getWorldPosition(new THREE.Vector3()), 0.055, hex, 1.0, colour === 'red' ? 0.6 : 0.3);
      scene.add(rope.mesh);
      return { model, rope, tail, hot: false, bite: 0 };
    };
    this.probes = { red: probe('red'), black: probe('black') };
    this.drawLcd('off', { value: 0, text: '', unit: '', live: false, beep: false });
  }

  parkSpot(colour: 'red' | 'black') { return new THREE.Vector3(colour === 'red' ? 5.35 : 5.0, 0.16, colour === 'red' ? 4.25 : 4.75); }

  private jackWorld(colour: 'red' | 'black') {
    const j = this.jacks[colour];
    return this.tilted.localToWorld(new THREE.Vector3(j.x - FACE_W / 2, 0.16, j.z - FACE_H / 2));
  }
  get screenCentre() { return this.tilted.localToWorld(new THREE.Vector3(0, 0, -0.3)); }

  /** Which dial position a click on the face means, or null for the display area. */
  modeAt(world: THREE.Vector3): MeterMode | null {
    const p = this.tilted.worldToLocal(world.clone());
    const x = p.x + FACE_W / 2 - DIAL.x, y = p.z + FACE_H / 2 - DIAL.y;
    if (y < -1.25 || y > 1.05) return null;
    const angle = Math.atan2(x, -y);
    return STOPS.reduce((best, s) => (Math.abs(s.angle - angle) < Math.abs(best.angle - angle) ? s : best)).mode;
  }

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
    g.fillStyle = mode === 'off' ? '#8c9a86' : '#c6dba6'; g.fillRect(0, 0, 320, 140);
    g.strokeStyle = '#17131f'; g.lineWidth = 8; g.strokeRect(4, 4, 312, 132);
    if (mode !== 'off') {
      g.fillStyle = '#1d2618';
      const h = 72, w = 38, y = 46;
      let x = 246;
      for (let i = r.text.length - 1; i >= 0; i--) {
        if (r.text[i] === '.') { g.fillRect(x - 7, y + h - 9, 9, 9); continue; }
        x -= w + 11;
        drawDigit(g, r.text[i], x, y, w, h);
      }
      g.font = `800 32px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(r.unit, 252, 116);
      g.font = `800 22px ${FONT}`;
      g.fillText({ dcv: 'DC', acv: 'AC', ohm: 'Ω', cont: r.beep ? '•)))' : '•)', ma: 'DC', off: '' }[mode], 18, 34);
      if (r.live) { g.fillRect(86, 12, 216, 28); g.fillStyle = '#c6dba6'; g.fillText('⚠ CIRCUIT LIVE', 96, 34); }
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
      easeVec(p.model.position, to, tip?.held ? 40 : 18, dt);
      const lean = tip ? [0.45, 0, c === 'red' ? -0.5 : -0.75] : [Math.PI / 2 - 0.06, 0, -1.1];
      p.model.rotation.x = ease(p.model.rotation.x, lean[0], 16, dt);
      p.model.rotation.z = ease(p.model.rotation.z, lean[2], 16, dt);
      p.model.updateMatrixWorld(true);
      p.rope.update(dt, this.jackWorld(c), p.tail.getWorldPosition(new THREE.Vector3()));
    }
  }
}
