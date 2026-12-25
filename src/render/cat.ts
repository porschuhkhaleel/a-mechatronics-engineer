import * as THREE from 'three';
import { TREAT_SECONDS, type CatMood } from '../game/catMood';
import { StretchSkin, bodyAt, headAt, sitFur, tabby } from './catBody';
import { Clay } from './clay';
import { normalAt, type Hand, type Surface } from './hands';
import { HAND_FONT, PAINT, PRINT, solid } from './look';
import { Sculpt, age, card, dress, ease, paint, setHot } from './sculpt';

/** Back corner by the lamp: clear of the shelf, the mat and the meter. */
export const CAT_AT = { x: 6.75, z: -3.6 };
export const JAR_AT = { x: 9.35, z: -2.8 };

const { catCoat: coat, catDark: dark, catWhite: white, catPink: pink } = PAINT;
const soft = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
const chalk = new THREE.Color(white.colour);
/** For the long stretch she turns side-on, along the back of the desk where the meter does not hide her. */
const STRETCH_AT = { x: 6.98, z: -4.4, turn: 1.25 }, TURN = -0.34;
/** Up and out, a good long hold in which she leans in a little more, and back again. */
const stretched = (done: number) => (soft(done, 0, 0.3) * 0.94 + soft(done, 0.32, 0.55) * 0.06) * (1 - soft(done, 0.68, 1));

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
  private sitting: THREE.Mesh;
  /** Her body on the way to a stretch and back; it takes the place of the sitting one meanwhile. */
  private skin = new StretchSkin();
  private moving = dress(new THREE.Mesh(this.skin.geometry, solid), { rim: false });
  private forward = 0;
  private open = 0.5;
  private blink = 4;
  private twitch = 3;
  private flick = 5;
  private jarHot = false;
  private bodyClay = Clay.of(bodyAt(0, false));
  private headClay = new Clay();
  /** How far each ear is folded out of the way of a hand. */
  private folded = [0, 0];

  constructor() {
    this.group.add(this.body);
    this.sitting = dress(new THREE.Mesh(this.bodyClay.geometry(0.062, sitFur), solid), { rim: false });
    this.moving.visible = false; this.moving.frustumCulled = false;
    this.moving.raycast = () => {}; // the pointer feels her sitting shape, which stays where it is
    this.body.add(this.sitting, this.moving, this.head);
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
    this.group.rotation.y = TURN;
    this.group.scale.setScalar(0.98);
    this.group.traverse((o) => { o.userData.cat = true; });
    this.buildJar();
  }

  /** Moves her into the long stretch and back. Returns how far she is in it. */
  private pose(done: number | null, time: number, calm: boolean) {
    const u = done === null ? 0 : stretched(done), away = u > 0.001, turn = soft(u, 0, 0.7);
    if (!this.skin.done) this.skin.prepare(away ? Infinity : 2);
    if (away) this.skin.show(u - (u > 0.97 && !calm ? 0.012 * (1 + Math.sin(time * 26)) : 0)); // the little shiver at the end
    this.moving.visible = away; this.sitting.visible = this.tail.visible = !away;
    this.group.position.set(mix(CAT_AT.x, STRETCH_AT.x, turn), 0, mix(CAT_AT.z, STRETCH_AT.z, turn));
    this.group.rotation.y = mix(TURN, STRETCH_AT.turn, turn);
    return u;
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
    lid.position.set(-0.5, 0.12, 0.36); lid.rotation.set(0.9, -0.2, -0.35); // left off, leaning on the jar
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
    const q = new THREE.Vector3(), scale = this.group.getWorldScale(new THREE.Vector3()).y;
    return { distance: (p) => Math.min(...parts.map(({ inverse, clay }) => { q.copy(p).applyMatrix4(inverse); return clay.distance(q.x, q.y, q.z); })) * scale };
  }

  /** Where a hand lies on top of her head, a little to one side or the other. It rides along when she moves her head. */
  crown(side: number, surface: Surface, out: THREE.Vector3) {
    this.head.localToWorld(out.set(side * 0.16, 1.0, -0.04));
    const n = new THREE.Vector3();
    for (let i = 0; i < 6; i++) { const d = surface.distance(out); if (Math.abs(d) < 0.01) break; out.addScaledVector(normalAt(surface, out, n), -d); }
    return out;
  }
  above(out: THREE.Vector3) { return this.head.localToWorld(out.set(0, 1.25, 0)); }
  hoverJar(hot: boolean) { if (hot !== this.jarHot) { this.jarHot = hot; setHot(this.jar, hot); } }

  /** @param hand the hand touching her, or null */
  update(dt: number, time: number, mood: CatMood, touching: Hand | null, look: THREE.Vector3, calm: boolean) {
    const { comfort, phase, stretch } = mood, move = calm ? 0 : 1, bow = this.pose(stretch?.done ?? null, time, calm), yawn = stretch ? soft(stretch.done, 0.34, 0.46) * (1 - soft(stretch.done, 0.56, 0.68)) : 0;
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
    pitch = mix(pitch, -0.2, bow); // chin forward, over her paws
    const slow = phase === 'calm' ? 3 : 9;
    this.head.rotation.y = ease(this.head.rotation.y, stretch ? bow * -0.55 : phase === 'calm' ? yaw : 0, slow, dt);
    this.head.rotation.x = ease(this.head.rotation.x, pitch, slow + 5, dt);
    this.head.rotation.z = ease(this.head.rotation.z, hand ? -reach * 0.2 : comfort * 0.06, 4, dt);
    this.forward = ease(this.forward, forward, 8, dt);
    this.head.position.set(...headAt(bow)); this.head.position.z += this.forward;
    this.body.rotation.z = ease(this.body.rotation.z, -reach * 0.055, 4, dt);

    this.blink -= dt; this.twitch -= dt; this.flick -= dt;
    if (this.blink < 0) this.blink = 3.5 + Math.random() * 5;
    if (this.twitch < 0) this.twitch = 2.5 + Math.random() * 6;
    if (this.flick < 0) this.flick = 4 + Math.random() * 5;
    const want = this.blink < 0.5 || bow > 0.3 ? 0 : phase === 'sniff' ? 0.75 : phase === 'eat' ? 0.25 : mood.eyes; // a slow blink, because she trusts you
    this.open = ease(this.open, want, 8, dt);
    for (const l of this.lids) l.rotation.x = 0.5 - this.open * 1.14;
    this.ears.forEach((e, i) => {
      const side = i ? 1 : -1, tw = !calm && i === Math.floor(this.twitch * 10) % 2 && this.twitch < 0.35 ? Math.sin(this.twitch * 36) * 0.2 : 0;
      // An ear under a hand folds down and out, measured from where it would stand.
      const near = touching ? touching.reach(this.head.localToWorld(new THREE.Vector3(side * 0.36, 0.95, 0.02))) : 1;
      const fold = this.folded[i] = ease(this.folded[i], 1 - soft(near, 0.02, 0.3), 12, dt);
      e.rotation.x = -0.06 - fold * 0.35 - bow * 0.45;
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
