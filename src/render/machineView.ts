import * as THREE from 'three';
import { MACHINES } from '../content/machines';
import type { Part } from '../sim/parts';
import type { Spot } from '../sim/machineJudge';
import { FONT, HAND_FONT, PAINT, PRINT, SIGNAL, solid, solidMaterial, surfaceId, type Finish } from './look';
import { Sculpt, age, card, dress, paint, setHot } from './sculpt';

type V3 = [number, number, number];
const unseen = new THREE.MeshBasicMaterial({ visible: false });
const TOOTH = 0.0125; // radius for each tooth
export const gearRadius = (teeth: number) => teeth * TOOTH;

/** A flat spur gear facing the player, centred on the origin. */
export function gearShape(teeth: number, finish: Finish = PAINT.brass): THREE.BufferGeometry {
  const r = gearRadius(teeth), shape = new THREE.Shape(), tall = Math.min(0.05, r * 0.3);
  for (let i = 0; i < teeth * 4; i++) {
    const a = ((i + 0.5) / (teeth * 4)) * Math.PI * 2, q = r + (i % 4 < 2 ? tall : -tall);
    if (i) shape.lineTo(Math.cos(a) * q, Math.sin(a) * q); else shape.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  if (r > 0.35) for (let i = 0; i < 5; i++) { // lightening holes, which also make the turning visible
    const a = (i / 5) * Math.PI * 2, hole = new THREE.Path();
    hole.absarc(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, r * 0.2, 0, Math.PI * 2);
    shape.holes.push(hole);
  }
  const s = new Sculpt().add(new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.08), finish)
    .cyl(Math.min(0.12, r * 0.6), Math.min(0.12, r * 0.6), 0.26, PAINT.darkSteel, { r: [Math.PI / 2, 0, 0] }, 12)
    .box(0.035, r * 0.5, 0.02, PAINT.ivory, { p: [0, r * 0.72, 0.085] }, 0.004); // painted mark
  return s.geometry();
}
/** Ball bearing facing the player. */
export function bearingShape(s: Sculpt, p: V3, size = 1): Sculpt {
  s.ring(0.21 * size, 0.045 * size, PAINT.steel, { p }, 22).ring(0.1 * size, 0.035 * size, PAINT.steel, { p }, 16);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.ball(0.045 * size, PAINT.steel, { p: [p[0] + Math.cos(a) * 0.155 * size, p[1] + Math.sin(a) * 0.155 * size, p[2]] }); }
  return s;
}
/** The two things the hoist can lift. y = 0 is the hook. */
export function loadShape(kg: number): THREE.Group {
  const g = new THREE.Group(), s = new Sculpt();
  if (kg > 10) {
    s.box(0.95, 0.78, 0.8, PAINT.rawWood, { p: [0, -0.72, 0] }, 0.03);
    for (const x of [-0.4, 0.4]) s.box(0.1, 0.84, 0.86, PAINT.walnut, { p: [x, -0.72, 0] }, 0.02);
    for (const y of [-1.04, -0.4]) s.box(1.0, 0.1, 0.86, PAINT.walnut, { p: [0, y, 0] }, 0.02);
  } else {
    s.box(0.84, 0.36, 0.46, PAINT.oxblood, { p: [0, -0.62, 0] }, 0.04).box(0.86, 0.1, 0.48, PAINT.darkSteel, { p: [0, -0.46, 0] }, 0.02).rod([[-0.24, -0.42, 0], [-0.2, -0.27, 0], [0.2, -0.27, 0], [0.24, -0.42, 0]], 0.03, PAINT.black);
  }
  s.rod([[-0.34, kg > 10 ? -0.32 : -0.42, 0], [0, -0.02, 0], [0.34, kg > 10 ? -0.32 : -0.42, 0]], 0.02, PAINT.black);
  g.add(s.mesh());
  const tag = card(0.62, 0.3, paint(124, 60, (c) => { c.fillStyle = PRINT.card; c.fillRect(0, 0, 124, 60); c.fillStyle = PRINT.ink; c.font = `700 40px ${FONT}`; c.textAlign = 'center'; c.fillText(`${kg} kg`, 62, 45); age(c); }).texture);
  tag.position.set(0, kg > 10 ? -0.72 : -0.64, kg > 10 ? 0.44 : 0.25); g.add(tag);
  return g;
}

/** A closed belt round two pulleys, redrawn when its tension changes. */
class Belt {
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), solid);
  private mark = new Sculpt().box(0.1, 0.03, 0.17, PAINT.ivory, {}, 0.01).mesh({ shadow: false, rim: false });
  private curve = new THREE.CatmullRomCurve3([], true);
  private tension = -1;
  private length = 1;
  private at = 0;
  constructor(private a: { x: number; y: number; r: number }, private b: { x: number; y: number; r: number }, private z: number, parent: THREE.Object3D) {
    this.mesh.scale.z = 1.9; this.mesh.position.z = z;
    parent.add(dress(this.mesh), this.mark);
  }
  set(tension: number) {
    if (tension === this.tension) return;
    this.tension = tension;
    const { a, b } = this, d = Math.hypot(b.x - a.x, b.y - a.y), base = Math.atan2(b.y - a.y, b.x - a.x), phi = Math.acos((a.r - b.r) / d), sag = [0.3, 0.13, 0.02, 0, 0][tension];
    const on = (c: typeof a, angle: number) => new THREE.Vector3(c.x + Math.cos(angle) * (c.r + 0.03), c.y + Math.sin(angle) * (c.r + 0.03), 0);
    const points: THREE.Vector3[] = [], span = (p: THREE.Vector3, q: THREE.Vector3) => { for (let i = 1; i < 9; i++) { const f = i / 9, v = p.clone().lerp(q, f); v.y -= sag * 4 * f * (1 - f); points.push(v); } };
    const arc = (c: typeof a, from: number, to: number) => { for (let i = 0; i <= 8; i++) points.push(on(c, from + ((to - from) * i) / 8)); };
    arc(a, base - phi + Math.PI * 2, base + phi); span(on(a, base + phi), on(b, base + phi));
    arc(b, base + phi, base - phi); span(on(b, base - phi), on(a, base - phi));
    this.curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
    this.length = this.curve.getLength();
    const geo = new THREE.TubeGeometry(this.curve, 90, 0.042, 5, true), n = geo.attributes.position.count, c = new THREE.Color(PAINT.rubber.colour);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => c.toArray()[i % 3]), 3));
    geo.setAttribute('surface', new THREE.BufferAttribute(new Float32Array(n).fill(surfaceId('rubber')), 1));
    geo.setAttribute('smoothNormal', geo.attributes.normal);
    this.mesh.geometry.dispose(); this.mesh.geometry = geo;
    for (const o of this.mesh.children) (o as THREE.Mesh).geometry = geo; // its hover rim
  }
  /** way: along the curve is clockwise, like the pulleys turn. */
  run(distance: number, shiver: number) {
    this.at = (((this.at + distance / this.length) % 1) + 1) % 1;
    const p = this.curve.getPointAt(this.at), t = this.curve.getTangentAt(this.at);
    this.mark.position.set(p.x, p.y, this.z); this.mark.rotation.z = Math.atan2(t.y, t.x);
    this.mesh.position.y = shiver; this.mark.position.y += shiver;
  }
}

/** What turns, slides and hangs on the motor of a job. Shows only what the simulation says. */
export class MachineView {
  readonly group = new THREE.Group();
  /** Where a thermal camera or a hand would aim, in part space. */
  readonly places = new Map<Spot, THREE.Vector3>();
  private touch = new Map<Spot, THREE.Object3D>();
  private hot: Spot | null = null;
  private turning: { o: THREE.Object3D; by: (motor: number, out: number) => number }[] = [];
  private extra: (dt: number, part: Part, out: number, time: number, calm: boolean) => void = () => {};
  private can: THREE.Mesh | null = null;
  private jam: THREE.Object3D | null = null;
  private blur: THREE.MeshBasicMaterial | null = null;
  private burnt = false;

  constructor(readonly machine: string) {
    const base = new Sculpt()
      .box(3.05, 0.14, 2.3, PAINT.walnut, { p: [0, 0.09, 0], r: [0, 0.01, 0] }, 0.03);
    for (const x of [-1.38, 1.38]) for (const z of [-1.0, 0.95]) base.screw(x, 0.17, z, [0, 0, 0], 0.08, PAINT.brass);
    [[-1.15, 0x9c2c20], [-0.35, 0x222225]].forEach(([x, colour]) => {
      base.box(0.42, 0.22, 0.34, PAINT.black, { p: [x, 0.26, 1.0] }, 0.03).cyl(0.075, 0.075, 0.16, { colour, surface: 'plastic' }, { p: [x, 0.43, 1.0] }, 10)
        .cyl(0.05, 0.05, 0.3, PAINT.brass, { p: [x, 0.36, 1.18], r: [Math.PI / 2, 0, 0] }, 8).ring(0.1, 0.034, { colour, surface: 'metal' }, { p: [x, 0.38, 1.36], r: [Math.PI / 2, 0, 0] }, 14);
    });
    this.group.add(base.mesh());
    const plate = card(1.5, 0.22, paint(300, 44, (g) => { g.fillStyle = '#d8ceb4'; g.fillRect(0, 0, 300, 44); g.font = `700 40px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#9c2c20'; g.fillText('+', 70, 36); g.fillStyle = '#1e1d1f'; g.fillText('−', 230, 36); age(g); }).texture);
    plate.position.set(-0.75, 0.095, 1.165); this.group.add(plate);
    if (machine === 'fan') this.buildFan();
    else if (machine === 'hoist') this.buildHoist();
    else if (machine === 'blower') this.buildBlower();
    else if (machine === 'conveyor') this.buildConveyor();
    else this.motor([0.2, 0.7, 0.1]);
  }

  /** The motor itself, shaft towards the player, with its two wires to the terminals. */
  private motor([x, y, z]: V3, size = 1): THREE.Mesh {
    const s = new Sculpt()
      .lathe([[0, -0.46], [0.3, -0.46], [0.36, -0.4], [0.36, 0.34], [0.3, 0.4], [0.12, 0.42], [0.12, 0.5], [0, 0.5]], PAINT.steel, { r: [Math.PI / 2, 0, 0], s: size }, 24)
      .cyl(0.37, 0.37, 0.14, PAINT.black, { p: [0, 0, -0.33 * size], r: [Math.PI / 2, 0, 0], s: size }, 24).cyl(0.05, 0.05, 0.4, PAINT.steel, { p: [0, 0, 0.6 * size], r: [Math.PI / 2, 0, 0], s: size }, 10)
      .box(0.5, 0.3, 0.4, PAINT.darkSteel, { p: [0, -0.38 * size, 0], s: size }, 0.03);
    this.can = s.mesh();
    this.can.position.set(x, y, z);
    this.spot('motor', this.can, [x, y, z], [0.8 * size, 0.8 * size, 0.9 * size]);
    const w = new Sculpt();
    w.rod([[x - 0.12, y - 0.1, z - 0.42 * size], [x - 0.5, 0.35, z - 0.4], [-1.3, 0.22, 0.4], [-1.15, 0.25, 0.86]], 0.035, { colour: SIGNAL.wire.red, surface: 'rubber' })
      .rod([[x + 0.12, y - 0.1, z - 0.42 * size], [x - 0.3, 0.3, z - 0.3], [-0.5, 0.22, 0.4], [-0.35, 0.25, 0.86]], 0.035, { colour: 0x2a2a2e, surface: 'rubber' });
    this.group.add(w.mesh({ rim: false }));
    return this.can;
  }

  /** Makes a piece something the hand can try. The box around it is a little generous. */
  private spot(name: Spot, o: THREE.Object3D, at: V3, box: V3, parent: THREE.Object3D = this.group) {
    const area = new THREE.Mesh(new THREE.BoxGeometry(...box), unseen), holder = new THREE.Group();
    area.position.set(...at); area.name = 'grab';
    holder.add(o, area);
    holder.traverse((c) => { c.userData.spot = name; });
    parent.add(holder);
    this.touch.set(name, holder);
    this.places.set(name, new THREE.Vector3(...at));
  }
  private wheel(o: THREE.Object3D, p: V3, by: (motor: number, out: number) => number, parent: THREE.Object3D = this.group) { o.position.set(...p); parent.add(o); this.turning.push({ o, by }); return o; }
  private bolt(p: V3, r: V3) {
    const m = new Sculpt().cyl(0.17, 0.17, 0.13, PAINT.steel, { p: [0, 0.3, 0] }, 6).cyl(0.085, 0.085, 0.6, PAINT.brass, {}, 10).mesh();
    for (let i = 0; i < 5; i++) m.add(new Sculpt().ring(0.09, 0.014, PAINT.darkSteel, { p: [0, -0.24 + i * 0.08, 0], r: [Math.PI / 2, 0, 0] }, 10).mesh({ rim: false }));
    m.position.set(...p); m.rotation.set(...r); m.visible = false;
    this.spot('jam', m, p, [0.75, 0.75, 0.6]);
    this.jam = this.touch.get('jam')!;
    m.visible = true; this.jam.visible = false;
  }
  private pulley(r: number, z = 0.14) {
    const s = new Sculpt().lathe([[0, -z], [r + 0.06, -z], [r + 0.06, -z * 0.55], [r, -z * 0.4], [r, z * 0.4], [r + 0.06, z * 0.55], [r + 0.06, z], [0, z]], PAINT.darkSteel, { r: [Math.PI / 2, 0, 0] }, 24)
      .cyl(0.07, 0.07, z * 2 + 0.08, PAINT.steel, { r: [Math.PI / 2, 0, 0] }, 10).box(0.05, r * 0.62, 0.02, PAINT.ivory, { p: [0, r * 0.55, z + 0.005] }, 0.004);
    return s.mesh();
  }
  /** Slide with a screw at its end, for tensioning a belt. */
  private tensioner(x: number, y: number, z: number) {
    const s = new Sculpt().cyl(0.045, 0.045, 0.5, PAINT.steel, { p: [x + 0.2, y, z], r: [0, 0, Math.PI / 2] }, 8).cyl(0.15, 0.15, 0.12, PAINT.brass, { p: [x, y, z], r: [0, 0, Math.PI / 2] }, 6);
    for (let i = 0; i < 6; i++) s.ring(0.05, 0.012, PAINT.darkSteel, { p: [x + 0.12 + i * 0.05, y, z], r: [0, Math.PI / 2, 0] }, 8);
    this.spot('screw', s.mesh(), [x + 0.05, y, z], [0.5, 0.42, 0.42]);
    this.group.add(new Sculpt().box(0.12, 0.4, 0.3, PAINT.darkSteel, { p: [x + 0.42, y - 0.05, z] }, 0.02).mesh({ rim: false }));
  }

  private buildFan() {
    const c: V3 = [0.25, 1.5, 0.1], s = new Sculpt();
    s.ring(1.16, 0.075, PAINT.black, { p: c }, 40).ring(1.16, 0.05, PAINT.black, { p: [c[0], c[1], c[2] + 0.36] }, 40);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; s.cyl(0.03, 0.03, 0.36, PAINT.black, { p: [c[0] + Math.cos(a) * 1.16, c[1] + Math.sin(a) * 1.16, c[2] + 0.18], r: [Math.PI / 2, 0, 0] }, 6); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; s.rod([[c[0] + Math.cos(a) * 1.14, c[1] + Math.sin(a) * 1.14, c[2]], [c[0] + Math.cos(a) * 0.3, c[1] + Math.sin(a) * 0.3, c[2] - 0.25]], 0.045, PAINT.black); }
    for (const x of [-0.62, 1.12]) s.box(0.14, 0.75, 0.5, PAINT.darkSteel, { p: [x, 0.45, c[2]], r: [0, 0, x < 0 ? -0.2 : 0.2] }, 0.03);
    this.group.add(s.mesh());
    this.motor([c[0], c[1], c[2] - 0.45], 0.92);
    const blades = new Sculpt().cyl(0.2, 0.24, 0.24, PAINT.black, { r: [Math.PI / 2, 0, 0] }, 16);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; blades.box(0.44, 0.86, 0.045, i ? PAINT.putty : PAINT.ochre, { p: [Math.sin(a) * 0.62, Math.cos(a) * 0.62, 0], r: [0.0, 0.42, -a] }, 0.02); }
    const holder = new THREE.Group(); holder.add(blades.mesh()); holder.position.set(c[0], c[1], c[2] + 0.18);
    this.spot('load', holder, [c[0], c[1], c[2] + 0.18], [2.0, 2.0, 0.4]);
    this.turning.push({ o: holder, by: (m) => m });
    this.disc(c[0], c[1], c[2] + 0.22, 1.05);
    // the arrow on the frame: which way it is meant to turn
    const arrow = card(2.75, 2.75, paint(440, 440, (g) => {
      g.translate(220, 220); g.strokeStyle = g.fillStyle = '#d9a72c'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, 186, -2.1, -1.15); g.stroke();
      g.save(); g.rotate(-1.15 + Math.PI / 2); g.beginPath(); g.moveTo(44, -186); g.lineTo(-6, -216); g.lineTo(-6, -156); g.fill(); g.restore();
    }).texture, { transparent: true });
    arrow.position.set(c[0], c[1], c[2] + 0.43); arrow.raycast = () => {}; this.group.add(arrow);
    this.bolt([c[0] + 0.8, c[1] - 0.72, c[2] + 0.2], [0.3, 0, 0.8]);
  }
  /** Something spinning too fast to follow turns into a faint disc. */
  private disc(x: number, y: number, z: number, r: number, parent: THREE.Object3D = this.group) {
    this.blur = new THREE.MeshBasicMaterial({ color: 0xb9ae90, transparent: true, opacity: 0, depthWrite: false });
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 40), this.blur);
    d.position.set(x, y, z); d.raycast = () => {}; parent.add(d);
  }

  private buildHoist() {
    const drum: V3 = [0.12, 1.26, 0.1], s = new Sculpt(), mast = 1.16;
    s.box(0.2, 3.2, 0.26, PAINT.rackGreen, { p: [0.62, 1.72, -0.55], r: [0, 0, 0.008] }, 0.03).box(1.05, 0.18, 0.24, PAINT.rackGreen, { p: [1.02, 3.22, -0.4] }, 0.03).box(0.12, 1.1, 0.12, PAINT.rackGreen, { p: [0.92, 2.86, -0.5], r: [0, 0, -0.75] }, 0.02)
      .box(0.2, 0.2, 0.7, PAINT.rackGreen, { p: [mast, 3.2, -0.05] }, 0.03).cyl(0.08, 0.08, 0.5, PAINT.steel, { p: [drum[0], drum[1], -0.3], r: [Math.PI / 2, 0, 0] })
      .box(1.7, 0.1, 0.5, PAINT.darkSteel, { p: [-0.4, 0.62, -0.42] }, 0.02).box(0.14, 0.5, 0.4, PAINT.darkSteel, { p: [-1.1, 0.4, -0.42] }, 0.02).box(0.14, 0.9, 0.3, PAINT.darkSteel, { p: [drum[0] + 0.22, 0.75, -0.5] }, 0.02);
    // limit switch that stops it at the top
    s.box(0.22, 0.3, 0.2, PAINT.black, { p: [mast + 0.3, 2.95, 0.05] }, 0.02).rod([[mast + 0.2, 2.86, 0.1], [mast - 0.05, 2.76, 0.12]], 0.022, PAINT.steel);
    this.group.add(s.mesh());
    this.wheel(new Sculpt().cyl(0.21, 0.21, 0.42, PAINT.steel, { r: [Math.PI / 2, 0, 0] }, 20).ring(0.215, 0.022, PAINT.rubber, { p: [0, 0, 0.08] }, 20).ring(0.215, 0.022, PAINT.rubber, { p: [0, 0, 0] }, 20).ring(0.215, 0.022, PAINT.rubber, { p: [0, 0, -0.08] }, 20).mesh(), [drum[0], drum[1], -0.18], (_, o) => o);
    this.wheel(new Sculpt().ring(0.19, 0.05, PAINT.brass, {}, 20).box(0.34, 0.06, 0.04, PAINT.brass, {}, 0.01).cyl(0.05, 0.05, 0.3, PAINT.steel, { r: [Math.PI / 2, 0, 0] }, 8).mesh(), [mast, 3.0, 0.05], (_, o) => o);
    this.motor([0, 0, 0], 0.88);
    const housing = this.touch.get('motor')!; // slides along to suit the gears
    // gears, rebuilt when they are changed
    const pair = new THREE.Group(); let teeth = '', small: THREE.Mesh | null = null, big: THREE.Mesh | null = null, turn = 0, wheel = 0;
    this.spot('gears', pair, [-0.35, drum[1], 0.26], [1.5, 1.3, 0.36]);
    // load and rope
    const line = new Sculpt().cyl(0.022, 0.022, 1, PAINT.black, { p: [0, -0.5, 0] }, 6).mesh({ rim: false }), feed = new Sculpt().rod([[drum[0] + 0.2, drum[1] + 0.05, -0.12], [mast - 0.19, 3.02, 0.05]], 0.022, PAINT.black).mesh({ rim: false });
    line.position.set(mast, 2.98, 0.05); this.group.add(line, feed);
    const hang = new THREE.Group(); hang.position.set(mast, 1, 0.05);
    this.spot('load', hang, [mast, 0.9, 0.1], [1.0, 1.0, 0.9]);
    const loadBox = this.touch.get('load')!.children[1];
    let kg = -1, sway = 0;
    this.extra = (dt, part, out, time, calm) => {
      const [a, b] = part.fit?.gears ?? [20, 40], x = drum[0] - gearRadius(a) - gearRadius(b);
      if (`${a},${b}` !== teeth) {
        teeth = `${a},${b}`;
        for (const g of [small, big]) if (g) { g.removeFromParent(); g.geometry.dispose(); }
        small = dress(new THREE.Mesh(gearShape(a, PAINT.steel), solid)); big = dress(new THREE.Mesh(gearShape(b), solid));
        small.position.set(x, drum[1], 0.26); big.position.set(...drum); big.position.z = 0.26;
        pair.add(small, big); pair.traverse((o) => { o.userData.spot = 'gears'; o.userData.partId = part.id; });
      }
      housing.position.set(x, drum[1], -0.4);
      this.places.get('motor')!.set(x, drum[1], -0.4);
      wheel -= out * dt; turn = -wheel * (b / a) + Math.PI / a;
      big!.rotation.z = wheel; small!.rotation.z = turn;
      if (part.fit?.kg !== kg) {
        kg = part.fit?.kg ?? 0;
        hang.clear(); hang.add(loadShape(kg)); hang.traverse((o) => { o.userData.spot = 'load'; o.userData.partId = part.id; });
      }
      const low = kg > 10 ? 1.32 : 1.0, y = low + (part.run?.height ?? 0) * (2.42 - low);
      sway = calm ? 0 : Math.sin(time * 2.3) * 0.02 * Math.min(1, Math.abs(out));
      hang.position.y = y; hang.rotation.z = sway; loadBox.position.y = y - 0.55; this.places.get('load')!.y = y - 0.5;
      line.scale.y = 2.98 - y;
    };
  }

  private buildBlower() {
    const m: V3 = [-0.95, 0.72, 0], f: V3 = [0.62, 1.2, 0], s = new Sculpt(), rFan = 1.0;
    // snail housing, open at the front so the wheel can be seen
    s.ring(rFan, 0.09, PAINT.hammertone, { p: [f[0], f[1], 0.05] }, 40).add(new THREE.CylinderGeometry(rFan, rFan, 0.85, 36, 1, true), PAINT.hammertone, { p: [f[0], f[1], -0.38], r: [Math.PI / 2, 0, 0] })
      .cyl(rFan, rFan, 0.05, PAINT.rackGreen, { p: [f[0], f[1], -0.8], r: [Math.PI / 2, 0, 0] }, 36).box(0.72, 0.62, 0.8, PAINT.hammertone, { p: [f[0] + 0.62, f[1] + 1.0, -0.38] }, 0.03).box(0.8, 0.08, 0.88, PAINT.hammertone, { p: [f[0] + 0.62, f[1] + 1.33, -0.38] }, 0.02);
    for (const x of [-0.6, 0.6]) s.box(0.14, 0.42, 0.7, PAINT.darkSteel, { p: [f[0] + x, 0.3, -0.38], r: [0, 0, x * 0.3] }, 0.02);
    // bearing block in front, on its bracket
    s.box(0.2, 0.86, 0.12, PAINT.darkSteel, { p: [f[0], 0.6, 0.86] }, 0.03).box(0.2, 0.1, 0.9, PAINT.darkSteel, { p: [f[0], 0.2, 0.5] }, 0.02).cyl(0.06, 0.06, 1.4, PAINT.steel, { p: [f[0], f[1], 0.2], r: [Math.PI / 2, 0, 0] }, 10);
    this.group.add(s.mesh());
    const wheel = new Sculpt().ring(0.86, 0.03, PAINT.steel, {}, 36).cyl(0.2, 0.2, 0.1, PAINT.steel, { r: [Math.PI / 2, 0, 0] }, 16);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; wheel.box(0.05, 0.46, 0.55, i ? PAINT.steel : PAINT.ochre, { p: [Math.sin(a) * 0.62, Math.cos(a) * 0.62, -0.25], r: [0, 0, -a + 0.5] }, 0.01); }
    const holder = new THREE.Group(); holder.add(wheel.mesh()); holder.position.set(f[0], f[1], -0.05);
    this.spot('load', holder, [f[0], f[1], -0.2], [1.8, 1.8, 0.5]);
    this.turning.push({ o: holder, by: (_, o) => o });
    this.disc(f[0], f[1], 0.0, 0.88);
    this.motor([m[0], m[1], -0.2], 0.95);
    const beltZ = 0.45, a = { x: m[0], y: m[1], r: 0.18 }, b = { x: f[0], y: f[1], r: 0.36 };
    this.wheel(this.pulley(a.r), [a.x, a.y, beltZ], (w) => w); this.wheel(this.pulley(b.r), [b.x, b.y, beltZ], (_, o) => o);
    this.bearing([f[0], f[1], 0.88], beltZ, a, b);
    this.tensioner(-1.42, 0.42, 0.42);
    this.bolt([f[0] - 0.62, f[1] + 0.66, -0.02], [0.5, 0, 0.75]);
  }
  /** Belt, bearing block and how they show their condition: shared by the two belt machines. */
  private bearing(p: V3, beltZ: number, a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }) {
    const holder = new THREE.Group(), belt = new Belt(a, b, beltZ, holder);
    belt.set(2);
    this.spot('belt', holder, [(a.x + b.x) / 2, (a.y + b.y) / 2, beltZ], [Math.abs(b.x - a.x) - b.r, 0.5, 0.3]);
    this.touch.get('belt')!.children[1].rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    const block = new Sculpt().ring(0.27, 0.05, PAINT.ochre, { p }, 24); bearingShape(block, [p[0], p[1], p[2] + 0.02]).cyl(0.065, 0.065, 0.2, PAINT.steel, { p: [p[0], p[1], p[2] + 0.05], r: [Math.PI / 2, 0, 0] }, 10);
    const mesh = block.mesh(), rust = new Sculpt().ring(0.155, 0.075, { colour: 0x6b3f22, surface: 'matte' }, { p: [p[0], p[1], p[2] + 0.03] }, 20).mesh({ rim: false }), both = new THREE.Group();
    for (const [x, y, r] of [[-0.12, -0.33, 0.05], [0.04, -0.42, 0.035], [0.02, -0.3, 0.06]]) rust.add(new Sculpt().ball(r, { colour: 0x4a2c18, surface: 'matte' }, { p: [p[0] + x, p[1] + y, p[2] + 0.05], s: [1, 1.6, 0.4] }).mesh({ rim: false }));
    both.add(mesh, rust);
    this.spot('bearing', both, p, [0.72, 0.72, 0.4]);
    this.extra = (dt, part, out, time, calm) => {
      const slip = !!part.run?.slipping, worn = part.fit?.bearing === 'worn';
      belt.set(part.fit?.tension ?? 2);
      belt.run((slip ? out * b.r * 0.6 + 2 : out * b.r) * dt, slip && !calm ? Math.sin(time * 47) * 0.02 : 0);
      rust.visible = worn;
      both.position.x = worn && !calm && Math.abs(out) > 1 ? Math.sin(time * 60) * 0.014 : 0;
    };
  }

  private buildConveyor() {
    const y = 1.24, front = 0.36, s = new Sculpt(), top = 0.2, end = 1.2;
    for (const z of [-0.68, front]) s.box(2.75, 0.2, 0.08, PAINT.binGrey, { p: [0, y, z] }, 0.02);
    for (const x of [-1.1, 1.1]) for (const z of [-0.68, front]) s.box(0.12, y - 0.1, 0.1, PAINT.binGrey, { p: [x, y / 2 + 0.05, z] }, 0.02);
    s.box(2.4, 0.05, 0.94, PAINT.darkSteel, { p: [0, y + 0.05, -0.16] }, 0.01);
    this.group.add(s.mesh());
    const loop = new Sculpt().box(end * 2, 0.045, 0.94, PAINT.rubber, { p: [0, y + top, -0.16] }, 0.01).box(end * 2, 0.045, 0.94, PAINT.rubber, { p: [0, y - top, -0.16] }, 0.01);
    for (const x of [-end, end]) loop.add(new THREE.CylinderGeometry(top + 0.02, top + 0.02, 0.94, 20, 1, false, x > 0 ? 0 : Math.PI, Math.PI), PAINT.rubber, { p: [x, y, -0.16], r: [Math.PI / 2, 0, 0] });
    const riding = new THREE.Group();
    this.spot('load', riding, [-0.1, y + 0.4, -0.16], [2.3, 0.6, 0.9]);
    riding.add(loop.mesh());
    const seams = [0, 1, 2, 3, 4].map(() => { const m = new Sculpt().box(0.045, 0.012, 0.9, PAINT.putty, {}, 0.004).mesh({ shadow: false, rim: false }); riding.add(m); return m; });
    const parcels = [0, 1].map((i) => {
      const g = new THREE.Group(), k = i ? 0.46 : 0.58;
      g.add(new Sculpt().box(k, k * 0.7, k * 0.86, PAINT.card, { p: [0, k * 0.35, 0], r: [0, i ? 0.2 : -0.1, 0] }, 0.02).box(0.09, k * 0.71, k * 0.88, PAINT.paper, { p: [0, k * 0.355, 0], r: [0, i ? 0.2 : -0.1, 0] }, 0.01).mesh());
      riding.add(g); return g;
    });
    riding.traverse((o) => { o.userData.spot = 'load'; });
    const beltZ = 0.6, a = { x: -0.02, y: 0.55, r: 0.15 }, b = { x: 1.2, y, r: 0.27 };
    this.motor([a.x, a.y, 0.02], 0.84);
    this.group.add(new Sculpt().cyl(0.055, 0.055, 0.5, PAINT.steel, { p: [a.x, a.y, 0.45], r: [Math.PI / 2, 0, 0] }, 8).cyl(0.055, 0.055, 0.7, PAINT.steel, { p: [b.x, b.y, 0.6], r: [Math.PI / 2, 0, 0] }, 8).mesh({ rim: false }));
    this.wheel(this.pulley(a.r, 0.11), [a.x, a.y, beltZ], (w) => w); this.wheel(this.pulley(b.r, 0.11), [b.x, b.y, beltZ], (_, o) => o);
    this.group.add(new Sculpt().box(0.14, 1.1, 0.08, PAINT.darkSteel, { p: [b.x, 0.68, 0.9] }, 0.02).box(0.14, 0.08, 0.6, PAINT.darkSteel, { p: [b.x, 0.2, 0.7] }, 0.02).mesh({ rim: false }));
    this.bearing([b.x, b.y, 0.92], beltZ, a, b);
    this.tensioner(-0.66, 0.52, 0.55);
    this.bolt([-0.95, y + 0.02, front + 0.12], [1.1, 0, 0.6]);
    const inner = this.extra; let way = 0;
    this.extra = (dt, part, out, time, calm) => {
      inner(dt, part, out, time, calm);
      way += out * top * dt;
      const at = (offset: number) => (((way + offset) % (end * 2)) + end * 2) % (end * 2) - end;
      seams.forEach((m, i) => m.position.set(at((i * end * 2) / 5), y + top + 0.026, -0.16));
      parcels.forEach((g, i) => { const x = at(0.7 + i * end); g.position.set(x, y + top + 0.02, -0.16); g.scale.setScalar(Math.max(0.01, Math.min(1, (end - Math.abs(x)) * 6))); });
    };
  }

  setSpot(spot: Spot | null) {
    if (spot === this.hot) return;
    if (this.hot) setHot(this.touch.get(this.hot)!, false);
    if (spot && this.touch.has(spot)) setHot(this.touch.get(spot)!, true);
    this.hot = spot;
  }

  update(dt: number, part: Part, time: number, calm: boolean) {
    const run = part.run;
    if (!run) return;
    // Fast shafts are shown slower than they are, or they would seem to stand still or run backwards on a screen.
    const motor = MACHINES[this.machine].hoist ? run.out * (part.fit?.gears ? part.fit.gears[1] / part.fit.gears[0] : 1) : MACHINES[this.machine].ratio > 4 ? run.omega / 4 : run.omega;
    const slow = 24 / (24 + Math.max(Math.abs(motor), Math.abs(run.out)));
    for (const t of this.turning) t.o.rotation.z -= t.by(motor, run.out) * slow * dt;
    this.extra(dt, part, run.out * (MACHINES[this.machine].hoist ? 1 : slow), time, calm);
    if (this.jam) this.jam.visible = !!part.fit?.jam;
    if (this.blur) this.blur.opacity = Math.min(0.32, Math.max(0, Math.abs(run.out) - 12) / 160);
    if (part.failed !== this.burnt && this.can) { this.burnt = part.failed; this.can.material = part.failed ? solidMaterial({ color: 0x3a322c }) : solid; }
  }
}

/** A scrap of paper with a value on it, for spares and small parts. */
export function sticker(text: string, w: number, h: number, hand = false): THREE.Mesh {
  return card(w, h, paint(Math.round(w * 180), Math.round(h * 180), (g) => { const { width, height } = g.canvas; g.fillStyle = PRINT.card; g.fillRect(0, 0, width, height); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(height * 0.72)}px ${hand ? HAND_FONT : FONT}`; g.fillText(text, width / 2, height * 0.54, width - 8); age(g, 0.5); }).texture);
}
