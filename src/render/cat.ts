import * as THREE from 'three';
import type { CatMood, Stretch } from '../game/catMood';
import { TREAT_SECONDS } from '../game/catMood';
import { Clay } from './clay';
import { normalAt, type Hand, type Surface } from './hands';
import { HAND_FONT, PAINT, PRINT, solid } from './look';
import { SHADOW_LAYER, Sculpt, age, card, dress, ease, paint, setHot } from './sculpt';

/** Back corner by the lamp: clear of the shelf, the mat and the meter. */
export const CAT_AT = { x: 6.75, z: -3.6 };
export const JAR_AT = { x: 8.3, z: -3.55 };

const { catCoat: coat, catDark: dark, catWhite: white, catPink: pink } = PAINT;
const soft = THREE.MathUtils.smoothstep;
const stripe = new THREE.Color(dark.colour), chalk = new THREE.Color(white.colour);
/** Soft tabby bands, only on the grey parts. */
const tabby = (colour: THREE.Color, band: number, amount: number) => {
  if (colour.r > 0.25) return; // white fur
  colour.lerp(stripe, soft(Math.sin(band), 0.1, 0.9) * amount);
};

/** Her joints, for the rare occasions on which she uses them: the hips, the back, and both front legs down to the paw. */
const HIPS = new THREE.Vector3(0, 0.75, -0.3), SHOULDER = new THREE.Vector3(0.2, 1.25, 0.15), PAW = new THREE.Vector3(0.19, 0.1, 0.62);
const LEG = PAW.clone().sub(SHOULDER).setX(0).length(), LEAN = Math.atan2(PAW.z - SHOULDER.z, SHOULDER.y - PAW.y);
/** In, hold, out again. */
const swell = (done: number) => soft(done, 0, 0.28) * (1 - soft(done, 0.72, 1));

/** One fish-shaped biscuit. */
export function treatModel(): THREE.Mesh {
  return new Sculpt().ball(0.11, PAINT.biscuit, { s: [1.35, 0.6, 0.85] }).cyl(0.1, 0.02, 0.05, PAINT.biscuit, { p: [0.17, 0, 0], r: [0, 0, -Math.PI / 2], s: [1, 1, 0.9] }, 5).mesh({ rim: false });
}

/** Mozi. She was here before the professor and expects to be here after him. */
export class Mozi {
  readonly group = new THREE.Group();
  readonly jar = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private ears: THREE.Object3D[] = [];
  private lids: THREE.Mesh[] = [];
  private tail = new THREE.Group();
  private tongue: THREE.Mesh;
  /** Open wide, for a yawn. */
  private mouth: THREE.Mesh;
  private hips = new THREE.Bone();
  private back = new THREE.Bone();
  private legs = [new THREE.Bone(), new THREE.Bone()];
  private open = 0.5;
  private blink = 4;
  private twitch = 3;
  private flick = 5;
  private jarHot = false;
  private bodyClay = new Clay();
  private headClay = new Clay();
  /** How far each ear is folded out of the way of a hand. */
  private folded = [0, 0];

  constructor() {
    this.group.add(this.body);
    this.body.add(this.buildBody());
    this.head.position.set(0, 2.02, 0.2);
    const neck = new THREE.Group(); // the head keeps its own coordinates and goes wherever the back goes
    neck.position.copy(HIPS).negate(); neck.add(this.head);
    this.back.add(neck);
    this.head.add(this.buildHead());

    for (const side of [-1, 1]) {
      const ear = new Clay()
        .ball([0, 0, 0], [0.2, 0.12, 0.13], coat).limb([-side * 0.05, 0.05, 0], [side * 0.05, 0.42, -0.01], 0.17, 0.022, coat, { blend: 0.08 })
        .limb([-side * 0.035, 0.08, 0.13], [side * 0.04, 0.33, 0.1], 0.1, 0.02, PAINT.catEar, { cut: true, blend: 0.05 })
        .mesh(0.032, { rim: false });
      ear.scale.z = 0.72;
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.29, 0.68, 0.02);
      pivot.rotation.set(-0.06, side * 0.25, -side * 0.24);
      pivot.add(ear);
      this.ears.push(pivot);
      this.head.add(pivot);

      const [x, y, z] = [side * 0.19, 0.4, 0.375];
      const eye = new Sculpt().ball(0.119, PAINT.catEye, { s: [1.15, 1, 0.9] }).ball(0.05, PAINT.black, { p: [-side * 0.008, -0.004, 0.08], s: [0.6, 1.5, 0.8] }).mesh({ shadow: false, rim: false });
      eye.position.set(x, y, z); eye.rotation.y = side * 0.2;
      const half = new THREE.SphereGeometry(0.127, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.17, 1, 0.94);
      const lid = new Sculpt().add(half, coat).mesh({ shadow: false, rim: false });
      const under = new Sculpt().add(half, coat).mesh({ shadow: false, rim: false });
      for (const l of [lid, under]) l.position.set(x, y, z);
      under.rotation.set(Math.PI + 0.42, 0, 0);
      lid.rotation.order = 'ZXY'; lid.rotation.z = side * 0.14; // outer corners a touch lower: permanently unconvinced
      this.lids.push(lid);
      this.head.add(eye, lid, under);
    }

    this.tongue = new Sculpt().ball(0.06, PAINT.tongue, { s: [0.85, 1.1, 0.4] }).mesh({ shadow: false, rim: false });
    this.tongue.visible = false;
    this.mouth = new Sculpt().ball(0.1, PAINT.catMouth, { s: [0.95, 1, 0.55] }).ball(0.055, PAINT.tongue, { p: [0, -0.045, 0.03], s: [0.95, 0.7, 0.6] }).mesh({ shadow: false, rim: false });
    this.mouth.visible = false;
    this.head.add(this.tongue, this.mouth, this.buildWhiskers());

    this.tail.position.set(0.5, 0.17, 0.72);
    this.tail.add(new Clay().limb([0, 0, 0], [-0.3, 0.0, 0.14], 0.135, 0.125, coat).limb([-0.3, 0, 0.14], [-0.56, 0.03, 0.12], 0.125, 0.07, dark, { blend: 0.08 }).mesh(0.045, { rim: false }));
    this.body.add(this.tail);

    this.group.position.set(CAT_AT.x, 0, CAT_AT.z);
    this.group.rotation.y = -0.34;
    this.group.scale.setScalar(0.98);
    this.group.traverse((o) => { o.userData.cat = true; });
    this.buildJar();
  }

  private buildBody() {
    const c = this.bodyClay
      .ball([0, 0.62, -0.32], [0.72, 0.64, 0.76], coat)
      .limb([0, 0.85, -0.24], [0, 1.78, 0.1], 0.56, 0.37, coat, { blend: 0.2 })
      .ball([-0.52, 0.48, 0.02], [0.29, 0.46, 0.5], coat, { rot: [0, 0, 0.12], blend: 0.08 }).ball([0.52, 0.48, 0.02], [0.29, 0.46, 0.5], coat, { rot: [0, 0, -0.12], blend: 0.08 })
      .ball([-0.5, 0.1, 0.42], [0.15, 0.1, 0.26], coat, { blend: 0.05 }).ball([0.5, 0.1, 0.42], [0.15, 0.1, 0.26], coat, { blend: 0.05 })
      .limb([0, 1.75, 0.1], [0, 2.15, 0.16], 0.37, 0.33, coat, { blend: 0.12 })
      .limb([-0.24, 1.35, 0.12], [-0.25, 0.8, 0.3], 0.24, 0.2, coat, { blend: 0.1 }).limb([0.24, 1.35, 0.12], [0.25, 0.8, 0.3], 0.24, 0.2, coat, { blend: 0.1 })
      // white bib and stockings
      .ball([0, 1.42, 0.32], [0.29, 0.52, 0.22], white, { rot: [-0.16, 0, 0], blend: 0.07 }).ball([0, 1.83, 0.33], [0.23, 0.26, 0.17], white, { blend: 0.06 })
      .limb([-0.19, 0.98, 0.38], [-0.185, 0.16, 0.56], 0.17, 0.12, white, { blend: 0.05 }).limb([0.19, 0.98, 0.38], [0.185, 0.16, 0.56], 0.17, 0.12, white, { blend: 0.05 })
      .ball([-0.19, 0.1, 0.66], [0.145, 0.1, 0.2], white, { blend: 0.04 }).ball([0.19, 0.1, 0.66], [0.145, 0.1, 0.2], white, { blend: 0.04 })
      // tail, coming round her right side
      .limb([0.1, 0.18, -0.95], [0.62, 0.16, -0.62], 0.17, 0.155, coat, { blend: 0.08 }).limb([0.62, 0.16, -0.62], [0.82, 0.15, 0.1], 0.155, 0.145, coat, { blend: 0.08 }).limb([0.82, 0.15, 0.1], [0.5, 0.17, 0.72], 0.145, 0.135, coat, { blend: 0.08 });
    for (const [x, y, dx] of [[-0.12, 1.66, -0.05], [0.1, 1.62, 0.05], [-0.02, 1.5, 0.01], [-0.1, 1.32, -0.04], [0.1, 1.28, 0.03], [0, 1.12, 0]]) c.limb([x, y, 0.45], [x + dx, y - 0.2, 0.55], 0.075, 0.012, white, { blend: 0.05 }); // chest tufts
    return this.rig(c.geometry(0.062, (p, colour) => {
      if (p.z > 0.3 && p.y > 0.85 && p.y < 1.95) colour.lerp(chalk, 1 - soft(Math.abs(p.x), 0.17, 0.25)); // one clean bib
      tabby(colour, p.y * 9 + Math.abs(p.x) * 5 - p.z * 3 + Math.sin(p.z * 6) * 0.6, 0.75);
      // toes
      if (p.y < 0.16 && p.z > 0.74) for (const x of [-0.245, -0.19, -0.135, 0.135, 0.19, 0.245]) colour.multiplyScalar(1 - 0.4 * Math.max(0, 1 - Math.abs(p.x - x) / 0.016));
    }));
  }

  /** Puts the joints into her body: feet and tail stay, everything else follows its nearest bone. */
  private rig(geo: THREE.BufferGeometry) {
    const pos = geo.attributes.position, index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4), p = new THREE.Vector3();
    const line = new THREE.Line3(), near = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const side = p.x < 0 ? 0 : 1, s = side ? 1 : -1;
      line.start.set(s * SHOULDER.x, SHOULDER.y, SHOULDER.z); line.end.set(s * PAW.x, PAW.y, PAW.z);
      const leg = (1 - soft(line.closestPointToPoint(p, true, near).distanceTo(p), 0.2, 0.34)) * (1 - soft(p.y, 0.8, 1.3));
      const back = soft(p.y, 0.5, 1.25) * (1 - leg), hips = soft(p.y, 0.12, 0.6) * (1 - leg - back);
      index.set([0, 1, 2, 3 + side], i * 4);
      weight.set([1 - leg - back - hips, hips, back, leg], i * 4);
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    const root = new THREE.Bone(), skin = new THREE.SkinnedMesh(geo, solid);
    this.hips.position.copy(HIPS);
    this.legs.forEach((l, i) => l.position.set(i ? SHOULDER.x : -SHOULDER.x, SHOULDER.y, SHOULDER.z).sub(HIPS));
    root.add(this.hips); this.hips.add(this.back); this.back.add(...this.legs);
    skin.add(root); skin.updateMatrixWorld(true);
    skin.bind(new THREE.Skeleton([root, this.hips, this.back, ...this.legs]));
    skin.frustumCulled = false; skin.layers.enable(SHADOW_LAYER);
    // The pointer feels her sitting shape, which is much cheaper than the bent one.
    skin.raycast = () => {};
    const shape = new THREE.Mesh(geo, solid); shape.visible = false;
    const both = new THREE.Group(); both.add(skin, shape);
    return both;
  }

  /** Bends her for a stretch. Her front paws stay on the desk, except the one she reaches out with. */
  private pose(stretch: { kind: Stretch; done: number } | null, time: number, calm: boolean) {
    const s = stretch ? swell(stretch.done) * (calm ? 0.45 : 1) : 0, bow = stretch?.kind === 'bow' ? s : 0, reach = stretch?.kind === 'reach' ? s : 0;
    const shiver = calm ? 0 : Math.max(0, s - 0.9) * 10 * Math.sin(time * 34) * 0.008;
    this.hips.position.set(0, HIPS.y + bow * 0.42, HIPS.z - bow * 0.16);
    this.back.rotation.x = bow * 1.22 - reach * 0.2 + shiver;
    const shoulder = SHOULDER.clone().sub(HIPS).applyAxisAngle(new THREE.Vector3(1, 0, 0), this.back.rotation.x).y + this.hips.position.y;
    const down = LEAN - Math.acos(THREE.MathUtils.clamp((shoulder - PAW.y) / LEG, 0, 1)) - this.back.rotation.x;
    this.legs.forEach((l, i) => { l.rotation.x = down - (i ? 0 : reach * 0.95); l.rotation.z = i ? 0 : reach * 0.1; });
    return { bow, reach };
  }

  private buildHead() {
    const c = this.headClay
      .ball([0, 0.38, 0.04], [0.485, 0.41, 0.42], coat)
      .ball([-0.25, 0.25, 0.17], [0.25, 0.21, 0.23], coat, { blend: 0.1 }).ball([0.25, 0.25, 0.17], [0.25, 0.21, 0.23], coat, { blend: 0.1 })
      .limb([0, 0.52, 0.36], [0, 0.3, 0.5], 0.1, 0.07, coat, { blend: 0.08 })
      .ball([-0.195, 0.395, 0.52], [0.12, 0.085, 0.1], dark, { cut: true, blend: 0.05 }).ball([0.195, 0.395, 0.52], [0.12, 0.085, 0.1], dark, { cut: true, blend: 0.05 })
      .ball([-0.095, 0.185, 0.43], [0.135, 0.1, 0.12], white, { blend: 0.035 }).ball([0.095, 0.185, 0.43], [0.135, 0.1, 0.12], white, { blend: 0.035 })
      .ball([0, 0.09, 0.4], [0.105, 0.07, 0.1], white, { blend: 0.03 })
      .ball([0, 0.265, 0.55], [0.052, 0.034, 0.03], pink, { blend: 0.012 });
    for (const s of [-1, 1]) for (const [y, len] of [[0.3, 0.13], [0.2, 0.16], [0.1, 0.13]]) c.limb([s * 0.38, y, 0.1], [s * (0.42 + len * 0.6), y - len, 0.06], 0.085, 0.012, coat, { blend: 0.05 }); // cheek fluff
    return c.mesh(0.034, { rim: false }, (p, colour) => {
      const front = soft(p.z, 0.12, 0.3), x = Math.abs(p.x);
      if (p.y > 0.42) { // the tabby M, then bands over the crown
        tabby(colour, 30 * x + Math.sin(p.y * 14) * 0.5 + 1.2, 0.7 * front * soft(p.y, 0.5, 0.58));
        tabby(colour, p.z * 15 + 1, 0.6 * (1 - front));
      }
      if (x > 0.26) tabby(colour, p.y * 26 + x * 9, 0.65);
      // white blaze: narrow on the forehead, widening into the muzzle
      if (p.y > 0.27 && front > 0 && colour.g > 0.02) {
        const width = p.y > 0.42 ? 0.055 - (p.y - 0.42) * 0.1 : 0.055 + (0.42 - p.y) * 0.5;
        const pinkNose = p.z > 0.545 && p.y < 0.3 && x < 0.06;
        if (!pinkNose) colour.lerp(chalk, front * (1 - soft(x, width - 0.012, width + 0.014)) * (1 - soft(p.y, 0.68, 0.76)));
      }
      // the line from nose to mouth, and the mouth
      if (p.z > 0.44) colour.multiplyScalar(1 - 0.6 * Math.max(0, 1 - x / 0.014) * (p.y > 0.13 && p.y < 0.235 ? 1 : 0) - 0.5 * Math.max(0, 1 - Math.abs(p.y - 0.125 - x * 0.12) / 0.014) * (x < 0.12 ? 1 : 0));
    });
  }

  private buildWhiskers() {
    const s = new Sculpt(), hair = { colour: 0xefece4, surface: 'matte' as const };
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const y = 0.215 - i * 0.022, lift = 0.14 - i * 0.095;
      s.rod([[side * 0.14, y, 0.5], [side * 0.44, y + lift * 0.55 + 0.03, 0.5], [side * 0.8, y + lift - 0.03, 0.36]], 0.0062, hair);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 2; i++) s.rod([[side * 0.2, 0.52, 0.42], [side * (0.27 + i * 0.05), 0.68, 0.46], [side * (0.36 + i * 0.1), 0.8 - i * 0.06, 0.42]], 0.0048, hair);
    return s.mesh({ shadow: false, rim: false });
  }

  private buildJar() {
    const s = new Sculpt()
      .lathe([[0, 0.03], [0.36, 0.03], [0.4, 0], [0.42, 0.05]], PAINT.jarRim).lathe([[0.36, 0.86], [0.4, 0.86], [0.41, 0.92], [0.37, 0.95]], PAINT.jarRim);
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.08 + (i % 5) * 0.052; s.ball(0.1, PAINT.biscuit, { p: [Math.cos(a) * r, 0.11 + Math.floor(i / 6) * 0.105, Math.sin(a) * r], r: [i, a, 0], s: [1.35, 0.6, 0.85] }); }
    const lid = new Sculpt().lathe([[0, 0.17], [0.07, 0.16], [0.09, 0.1], [0.05, 0.07], [0.3, 0.05], [0.4, 0.0], [0, 0]], PAINT.oxblood).mesh();
    lid.position.set(0.52, 0.12, 0.42); lid.rotation.set(0.9, 0.2, 0.35); // left off, leaning on the jar
    const glass = dress(new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.4, 0.84, 24, 1, true), new THREE.MeshPhongMaterial({ color: 0xa9bdb8, transparent: true, opacity: 0.22, shininess: 90, specular: 0xffe2b8, side: THREE.DoubleSide, depthWrite: false })), { shadow: false, rim: false });
    glass.position.y = 0.46;
    const label = card(0.56, 0.3, paint(168, 90, (g) => {
      g.fillStyle = PRINT.card; g.fillRect(0, 0, 168, 90); g.fillStyle = PRINT.ink; g.textAlign = 'center';
      g.font = `400 47px ${HAND_FONT}`; g.fillText('Mozi', 84, 42, 150); g.font = `400 27px ${HAND_FONT}`; g.fillText('not for staff', 84, 74, 150); age(g);
    }).texture);
    label.position.set(-0.08, 0.5, 0.42); label.rotation.y = -0.2;
    this.jar.add(s.mesh(), lid, glass, label);
    this.jar.position.set(JAR_AT.x, 0, JAR_AT.z);
    this.jar.rotation.y = -0.25;
    this.jar.traverse((o) => { o.userData.treats = true; });
  }

  /** Where fingers holding a treat go: just below her nose. */
  nose(out: THREE.Vector3) { return this.head.localToWorld(out.set(0.02, -0.1, 0.72)); }
  /** Her body and head as one solid, posed as she sits this frame. */
  feel(): Surface {
    const parts = [[this.body, this.bodyClay], [this.head, this.headClay]].map(([o, clay]) => {
      (o as THREE.Group).updateWorldMatrix(true, false);
      return { inverse: (o as THREE.Group).matrixWorld.clone().invert(), clay: clay as Clay };
    });
    const q = new THREE.Vector3(), scale = this.group.scale.y;
    return { distance: (p) => Math.min(...parts.map(({ inverse, clay }) => { q.copy(p).applyMatrix4(inverse); return clay.distance(q.x, q.y, q.z); })) * scale };
  }

  /** Where on her fur a hand goes for this point: over the crown, or down the shoulder and flank. Never across the face. */
  strokeSpot(p: THREE.Vector3, surface: Surface) {
    this.group.worldToLocal(p);
    const head = soft(p.y, 1.55, 2.25);
    p.set(
      THREE.MathUtils.lerp(0.75 + p.x * 0.35, 0.16 + p.x * 0.45, head),
      THREE.MathUtils.lerp(THREE.MathUtils.clamp(p.y, 0.6, 1.6), 3.1, head),
      THREE.MathUtils.lerp(0.12 + p.x * -0.3, 0.42 - p.y * 0.17, head),
    );
    this.group.localToWorld(p);
    const n = new THREE.Vector3();
    for (let i = 0; i < 6; i++) { const d = surface.distance(p); if (Math.abs(d) < 0.01) break; p.addScaledVector(normalAt(surface, p, n), -d); }
    return p;
  }
  /** Where the hand is during a stroke that starts on her crown and ends low on her side. True while it touches her. */
  petSpot(along: number, lift: number, surface: Surface, out: THREE.Vector3) {
    this.group.localToWorld(out.set(THREE.MathUtils.lerp(-0.05, 0.3, along), THREE.MathUtils.lerp(2.75, 0.75, along), 0));
    this.strokeSpot(out, surface);
    out.y += lift * 0.75; out.x += lift * 0.35; out.z += lift * 0.3;
    return lift < 0.03;
  }
  above(out: THREE.Vector3) { return this.head.localToWorld(out.set(0, 1.25, 0)); }
  hoverJar(hot: boolean) { if (hot !== this.jarHot) { this.jarHot = hot; setHot(this.jar, hot); } }

  /** @param hand the hand touching her, or null */
  update(dt: number, time: number, mood: CatMood, touching: Hand | null, look: THREE.Vector3, calm: boolean) {
    const { comfort, phase, stretch } = mood, move = calm ? 0 : 1, { bow, reach: out } = this.pose(stretch, time, calm), yawn = stretch ? soft(stretch.done, 0.3, 0.45) * (1 - soft(stretch.done, 0.6, 0.74)) : 0;
    const breath = Math.sin(time * (1.5 - comfort * 0.4));
    this.body.scale.set(1 + breath * 0.006 * move, 1 + breath * 0.004 * move, 1 + breath * 0.009 * move);

    // Lean into the hand; otherwise follow the work with mild, slow interest.
    const hand = touching?.palm(new THREE.Vector3()) ?? null, to = (hand ?? look).clone();
    const at = this.group.worldToLocal(to);
    const reach = hand ? THREE.MathUtils.clamp(at.x * 0.8, -1, 1) : 0;
    const yaw = hand ? reach * 0.22 : THREE.MathUtils.clamp(Math.atan2(at.x, Math.max(at.z, 1)), -0.55, 0.45) * 0.55;
    let pitch = -0.06 - comfort * 0.16, forward = 0;
    const done = phase === 'calm' ? 0 : 1 - mood.left / TREAT_SECONDS[phase];
    if (phase === 'sniff') { forward = 0.1; pitch = 0.05 + Math.sin(time * 24) * 0.022 * move; }
    if (phase === 'eat') { forward = 0.04; pitch = 0.16 + Math.sin(time * 15) * 0.05 * (move || 0.3); }
    if (phase === 'lick') pitch = -0.1;
    pitch += -bow * 1.45 - out * 0.3;
    const slow = phase === 'calm' ? 3 : 9;
    this.head.rotation.y = ease(this.head.rotation.y, phase === 'calm' && !stretch ? yaw : 0, slow, dt);
    this.head.rotation.x = ease(this.head.rotation.x, pitch, slow + 5, dt);
    this.head.rotation.z = ease(this.head.rotation.z, hand ? -reach * 0.2 : comfort * 0.06, 4, dt);
    this.head.position.z = ease(this.head.position.z, 0.2 + forward, 8, dt);
    this.body.rotation.z = ease(this.body.rotation.z, -reach * 0.055, 4, dt);

    this.blink -= dt; this.twitch -= dt; this.flick -= dt;
    if (this.blink < 0) this.blink = 3.5 + Math.random() * 5;
    if (this.twitch < 0) this.twitch = 2.5 + Math.random() * 6;
    if (this.flick < 0) this.flick = 4 + Math.random() * 5;
    const want = this.blink < 0.5 || bow + out > 0.3 ? 0 : phase === 'sniff' ? 0.75 : phase === 'eat' ? 0.25 : mood.eyes; // a slow blink, because she trusts you
    this.open = ease(this.open, want, 8, dt);
    for (const l of this.lids) l.rotation.x = 0.5 - this.open * 1.14;
    this.ears.forEach((e, i) => {
      const side = i ? 1 : -1, tw = !calm && i === Math.floor(this.twitch * 10) % 2 && this.twitch < 0.35 ? Math.sin(this.twitch * 36) * 0.2 : 0;
      // An ear under a hand folds down and out, measured from where it would stand.
      const near = touching ? touching.reach(this.head.localToWorld(new THREE.Vector3(side * 0.36, 0.95, 0.02))) : 1;
      const fold = this.folded[i] = ease(this.folded[i], 1 - soft(near, 0.02, 0.3), 12, dt);
      e.rotation.x = -0.06 - fold * 0.35 - (bow + out) * 0.5;
      e.rotation.y = side * (0.25 + comfort * 0.35) + tw;
      e.rotation.z = -side * (0.24 + comfort * 0.16 + fold * 0.95);
    });
    this.tail.rotation.y = calm ? 0 : Math.sin(Math.min(Math.max(1.4 - this.flick, 0), 1.4) / 1.4 * Math.PI * 2) * -0.22;

    this.mouth.visible = yawn > 0.02;
    this.mouth.position.set(0, 0.105 - yawn * 0.03, 0.47); this.mouth.scale.set(0.6 + yawn * 0.4, Math.max(0.05, yawn), 1);
    this.tongue.visible = phase === 'lick';
    if (phase === 'lick') {
      const lap = Math.abs(Math.sin(done * Math.PI * 2)); // two laps, up over the nose
      this.tongue.position.set(0, 0.13 + lap * 0.13, 0.51 + Math.sin(lap * 1.9) * 0.07);
      this.tongue.scale.y = 0.5 + lap * 0.9;
    }
  }
}
