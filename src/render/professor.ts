import * as THREE from 'three';
import { Arms, type ArmPlan } from './arms';
import { Clay } from './clay';
import { PAINT } from './look';
import { Sculpt, ease } from './sculpt';

export type Mood = 'idle' | 'tense' | 'cheer' | 'duck';
type V3 = [number, number, number];

const HOME = { x: -5.9, turn: 0.28 };
const EYES: V3[] = [[-0.27, 0.93, 0.6], [0.29, 0.99, 0.585]];

/** What a face does when nothing happens. open: how awake, brows: height of each, slant: their angle, rise: how far they get up from behind the bench to clap, brow and eye: sizes. */
export interface Looks { open: number; nod: number; tilt: number; brows: [number, number]; slant: [number, number]; brow: number; eye: number; pupil: number; neck: number; head: number; rise: number }

/** Professor Wattnot: overworked, underpaid, still curious. Watches from behind the bench. */
export class Professor {
  readonly group = new THREE.Group();
  protected head = new THREE.Group();
  private brows: THREE.Mesh[] = [];
  private lids: THREE.Mesh[] = [];
  private pupils: THREE.Mesh[] = [];
  /** The part of the face that moves with the words. */
  private moustache: THREE.Object3D;
  protected mouthHole: THREE.Mesh;
  private mood: Mood = 'idle';
  private moodTime = 0;
  private talk = 0;
  private lift = 0;
  private blink = 3;
  private openness = 0.5;
  /** 0 = out of the room, 1 = behind the bench. */
  private presence = 1;
  private wanted = true;

  /** How high this boss mumbles. */
  readonly voice: number = 1;

  private both: Arms;
  /** True in the frame in which clapping hands meet. */
  get clapped() { return this.both.struck && this.presence > 0.5; }

  constructor() {
    this.group.add(this.buildBody(), (this.both = new Arms(this.arms())).group);
    this.head.position.set(0.04, this.looks().neck, 0.08);
    this.head.scale.setScalar(this.looks().head);
    this.group.add(this.head);
    this.head.add(this.buildHead(), this.buildHair());

    const quiet = { shadow: false, rim: false }, paints = this.paints(), looks = this.looks();
    EYES.forEach(([x, y, z], i) => {
      const r = (i ? 0.135 : 0.125) * looks.eye;
      this.head.add(new Sculpt().ball(r, { colour: 0xcfc6b2, surface: 'plastic' }, { p: [x, y, z] }).mesh(quiet));
      const pupil = new Sculpt().ball(0.062, { colour: 0x4b3a26, surface: 'plastic' }, { s: [1, 1, 0.4] }).ball(0.036, PAINT.black, { p: [0, 0, 0.016], s: [1, 1, 0.4] }).mesh(quiet);
      pupil.scale.setScalar(looks.eye * looks.pupil);
      pupil.userData.home = new THREE.Vector3(x, y, z + r - 0.012);
      this.pupils.push(pupil);
      const lid = new Sculpt().add(new THREE.SphereGeometry(r + 0.02, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), paints.lid).mesh(quiet);
      lid.position.set(x, y, z);
      this.lids.push(lid);
      const side = i ? 1 : -1, brow = new Clay();
      for (let k = 0; k < 6; k++) { const bx = side * (-0.17 + k * 0.066); brow.limb([bx, -0.02 + Math.sin(k * 0.55) * 0.035, 0], [bx + side * 0.1, 0.045 + (k % 2) * 0.045, 0.05], 0.044, 0.014, k % 2 ? paints.browLight : paints.brow, { blend: 0.03 }); }
      const mesh = brow.mesh(0.034, quiet);
      mesh.position.set(x + side * 0.02, 0, 0.72); mesh.scale.set(1, looks.brow, looks.brow);
      this.brows.push(mesh);
      this.head.add(pupil, lid, mesh);
    });

    this.mouthHole = new Sculpt().ball(0.12, { colour: 0x2a1512, surface: 'matte' }, { s: [1.25, 0.6, 0.5] }).mesh(quiet);
    this.head.add(this.mouthHole);
    this.moustache = this.buildFace(quiet);

    this.group.position.set(HOME.x, 1.7, -7.0);
    this.group.rotation.y = HOME.turn;
    this.group.traverse((o) => { o.userData.professor = true; });
  }

  // ---- what makes this boss this boss; other bosses replace these ----

  protected looks(): Looks { return { open: 0.52, nod: 0.16, tilt: 0.07, brows: [1.1, 1.27], slant: [-0.14, 0.2], brow: 1, eye: 1, pupil: 1, neck: 0.5, head: 1.06, rise: 0.75 }; }
  protected arms(): ArmPlan { return { shoulders: [[-1.24, -0.86, -0.1], [1.26, -0.78, -0.1]], rest: [[-1.5, -2.95, 0.35], [1.5, -2.9, 0.35]], upper: 1.18, fore: 1.12, thick: [0.36, 0.32, 0.22], sleeve: PAINT.coat, skin: PAINT.profSkin, covered: 0.86, clap: -0.12 }; }
  protected paints() { return { lid: PAINT.profShade, brow: PAINT.hair, browLight: PAINT.hairLight }; }
  /** Glasses, and whatever moves when they talk, which is returned. */
  protected buildFace(quiet: { shadow: boolean; rim: boolean }): THREE.Object3D {
    // thin wire glasses, sat on once and bent back by hand
    this.head.add(new Sculpt()
      .ring(0.2, 0.014, PAINT.brass, { p: [-0.29, 0.86, 0.8], r: [-0.12, -0.12, 0.05], s: [1.08, 0.86, 1] }, 28).ring(0.2, 0.014, PAINT.brass, { p: [0.31, 0.89, 0.785], r: [-0.12, 0.14, 0.05], s: [1.08, 0.86, 1] }, 28)
      .rod([[-0.08, 0.89, 0.82], [0.01, 0.93, 0.86], [0.1, 0.91, 0.82]], 0.014, PAINT.brass)
      .rod([[-0.5, 0.9, 0.77], [-0.72, 0.92, 0.35], [-0.8, 0.88, -0.02]], 0.013, PAINT.brass).rod([[0.52, 0.93, 0.75], [0.74, 0.96, 0.35], [0.8, 0.92, -0.02]], 0.013, PAINT.brass)
      .box(0.07, 0.05, 0.05, PAINT.ivory, { p: [0.53, 0.93, 0.74] }, 0.01) // tape on the hinge
      .mesh(quiet));

    this.mouthHole.position.set(0.09, 0.27, 0.625);
    const tache = new Clay();
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) {
      const x = s * (0.025 + k * 0.045);
      tache.limb([x, 0.02 - k * 0.006, 0.02 - k * 0.016], [x + s * (0.05 + k * 0.012), -0.12 - k * 0.013 + (k % 2) * 0.03, 0.02 - k * 0.025], 0.05, 0.016, (k + (s > 0 ? 1 : 0)) % 3 ? PAINT.hair : PAINT.hairLight, { blend: 0.03 });
    }
    const moustache = tache.mesh(0.042, quiet);
    moustache.position.set(0.06, 0.46, 0.76);
    this.head.add(moustache);
    return moustache;
  }

  protected buildHead() {
    const { profSkin: skin, profShade: shade, profLip: lip } = PAINT, c = new Clay();
    c.ball([0, 1.22, -0.08], [0.76, 0.78, 0.78], skin)
      .ball([0.02, 0.72, 0.1], [0.6, 0.72, 0.58], skin, { blend: 0.18 })
      .ball([0.09, 0.12, 0.22], [0.36, 0.3, 0.38], skin, { blend: 0.2 }) // long jaw, off to one side
      .ball([0.12, 0.04, 0.52], [0.17, 0.14, 0.13], skin, { blend: 0.1 })
      .ball([-0.43, 0.7, 0.4], [0.2, 0.13, 0.2], skin, { blend: 0.12 }).ball([0.47, 0.77, 0.38], [0.2, 0.13, 0.2], skin, { blend: 0.12 })
      .limb([-0.45, 1.09, 0.55], [0.47, 1.16, 0.53], 0.12, 0.12, skin, { blend: 0.12 })
      .ball([-0.63, 0.4, 0.42], [0.2, 0.26, 0.22], shade, { cut: true, blend: 0.16 }).ball([0.69, 0.44, 0.4], [0.2, 0.26, 0.22], shade, { cut: true, blend: 0.16 })
      .ball([-0.27, 0.93, 0.78], [0.19, 0.13, 0.18], shade, { cut: true, blend: 0.08 }).ball([0.29, 0.99, 0.76], [0.2, 0.14, 0.18], shade, { cut: true, blend: 0.08 })
      .ball([-0.28, 0.76, 0.6], [0.17, 0.055, 0.1], shade, { rot: [0, 0, 0.1], blend: 0.035 }).ball([0.3, 0.8, 0.59], [0.18, 0.06, 0.1], shade, { rot: [0, 0, -0.1], blend: 0.035 }) // bags
      .limb([0, 1.02, 0.66], [0.05, 0.64, 0.82], 0.07, 0.085, skin, { blend: 0.06 }).ball([0.055, 0.6, 0.83], [0.105, 0.085, 0.09], skin, { blend: 0.04 })
      .ball([-0.03, 0.58, 0.77], [0.05, 0.045, 0.06], skin, { blend: 0.03 }).ball([0.14, 0.58, 0.765], [0.05, 0.045, 0.06], skin, { blend: 0.03 })
      .limb([-0.08, 0.25, 0.62], [0.26, 0.3, 0.6], 0.045, 0.034, lip, { blend: 0.04 })
      .ball([-0.79, 0.8, -0.04], [0.09, 0.23, 0.15], skin, { rot: [0, -0.35, 0.1], blend: 0.05 }).ball([0.8, 0.86, -0.04], [0.09, 0.24, 0.15], skin, { rot: [0, 0.35, -0.16], blend: 0.05 })
      .ball([-0.86, 0.82, 0.02], [0.04, 0.13, 0.08], shade, { cut: true, blend: 0.04 }).ball([0.87, 0.88, 0.02], [0.04, 0.14, 0.08], shade, { cut: true, blend: 0.04 })
      .limb([0, 0.15, -0.1], [-0.04, -0.75, -0.12], 0.33, 0.36, skin, { blend: 0.12 });
    const stubble = new THREE.Color(0x5f554c), red = new THREE.Color(0xa05a48);
    return c.mesh(0.07, { shadow: false }, (p, colour) => {
      const soft = THREE.MathUtils.smoothstep;
      colour.lerp(stubble, 0.5 * (1 - soft(p.y, 0.25, 0.62)) * soft(p.y, -0.25, 0) * soft(p.z, -0.2, 0.2));
      colour.lerp(red, 0.4 * Math.max(0, 1 - Math.hypot(p.x - 0.05, p.y - 0.62, p.z - 0.86) / 0.24));
      // three tired forehead lines
      if (p.z > 0.3) for (const y of [1.36, 1.47, 1.58]) colour.multiplyScalar(1 - 0.2 * Math.max(0, 1 - Math.abs(p.y - y - Math.sin(p.x * 5) * 0.025) / 0.03) * Math.max(0, 1 - Math.abs(p.x) / 0.45));
    });
  }

  protected buildHair() {
    const c = new Clay();
    c.ball([0, 1.36, -0.26], [0.8, 0.72, 0.72], PAINT.hair).ball([-0.66, 1.0, -0.22], [0.2, 0.42, 0.36], PAINT.hair, { blend: 0.1 }).ball([0.68, 1.05, -0.22], [0.2, 0.42, 0.36], PAINT.hair, { blend: 0.1 });
    // clumps swept across by a hand that has other things to do
    const clumps: [V3, V3, number][] = [
      [[-0.45, 1.78, 0.36], [0.1, 2.02, 0.5], 0.17], [[-0.1, 1.92, 0.34], [0.52, 2.06, 0.38], 0.19], [[0.3, 1.88, 0.2], [0.88, 1.84, 0.26], 0.17], [[-0.4, 1.92, 0.05], [0.2, 2.22, 0.1], 0.19],
      [[0.1, 1.98, -0.05], [0.7, 2.14, -0.08], 0.19], [[-0.55, 1.7, -0.05], [-0.82, 1.98, -0.1], 0.17], [[0.5, 1.75, -0.1], [1.0, 1.68, -0.12], 0.17], [[-0.66, 1.4, 0.05], [-1.0, 1.5, -0.02], 0.17],
      [[-0.7, 1.15, 0.02], [-1.02, 1.08, 0.02], 0.15], [[0.72, 1.35, 0.02], [1.04, 1.32, 0], 0.17], [[0.74, 1.1, 0], [1.02, 0.96, 0.02], 0.14], [[-0.2, 1.9, -0.3], [-0.42, 2.26, -0.34], 0.16],
      [[-0.4, 1.78, 0.36], [-0.62, 1.42, 0.52], 0.1], [[-0.05, 1.86, 0.42], [-0.24, 1.58, 0.66], 0.08], [[-0.72, 0.85, 0.04], [-0.7, 0.5, 0.14], 0.085], [[0.74, 0.9, 0.04], [0.73, 0.54, 0.14], 0.085],
    ];
    clumps.forEach(([a, b, r], i) => c.limb(a, b, r, r * 0.3, i % 3 === 1 ? PAINT.hairLight : PAINT.hair, { blend: 0.05 }));
    return c.mesh(0.085, { shadow: false });
  }

  protected buildBody() {
    const { coat, coatShade } = PAINT, c = new Clay();
    c.ball([0, -1.75, -0.05], [1.12, 1.6, 0.66], coat)
      .limb([-0.35, -0.42, -0.1], [-1.2, -0.86, -0.12], 0.32, 0.36, coat, { blend: 0.2 }).limb([0.35, -0.42, -0.1], [1.22, -0.78, -0.12], 0.32, 0.36, coat, { blend: 0.2 });
    const body = new THREE.Group();
    body.add(c.mesh(0.14, { shadow: false }), new Sculpt()
      // shirt front, collar and a tie loosened some time last week
      .box(0.72, 1.5, 0.12, PAINT.collar, { p: [0, -1.0, 0.56], r: [-0.12, 0, 0] })
      .box(0.42, 0.17, 0.09, PAINT.collar, { p: [-0.24, -0.3, 0.42], r: [0.3, 0.35, -0.62] }, 0.03).box(0.42, 0.17, 0.09, PAINT.collar, { p: [0.25, -0.28, 0.42], r: [0.3, -0.35, 0.5] }, 0.03)
      .box(0.2, 0.17, 0.12, PAINT.tie, { p: [0.05, -0.55, 0.62], r: [0, 0, 0.2] }, 0.04).box(0.25, 1.15, 0.05, PAINT.tie, { p: [0.09, -1.17, 0.68], r: [-0.1, 0, 0.05] }, 0.02)
      // lapels
      .box(0.36, 1.35, 0.1, coat, { p: [-0.43, -0.98, 0.6], r: [-0.12, -0.25, 0.2] }, 0.04).box(0.36, 1.35, 0.1, coat, { p: [0.47, -0.96, 0.59], r: [-0.12, 0.25, -0.22] }, 0.04)
      // breast pocket with a leaky pen, a screwdriver and a repair
      .box(0.44, 0.42, 0.05, coatShade, { p: [0.79, -1.28, 0.5], r: [-0.1, 0.55, 0] }, 0.02)
      .box(0.1, 0.11, 0.02, { colour: 0x26305a, surface: 'cloth' }, { p: [0.72, -1.36, 0.555], r: [-0.1, 0.55, 0] }, 0.01)
      .cyl(0.03, 0.03, 0.42, PAINT.navy, { p: [0.7, -1.02, 0.57], r: [-0.1, 0, 0.06] }, 8).cyl(0.045, 0.045, 0.24, PAINT.oxblood, { p: [0.83, -0.98, 0.5], r: [-0.1, 0, -0.08] }, 8)
      .mesh({ shadow: false }));
    return body;
  }

  /** Point in the world where a speech bubble should attach. */
  mouth(out: THREE.Vector3) { return this.head.localToWorld(out.set(0.95, 0.7, 0.6)); }

  /** In the room and meant to stay. */
  get here() { return this.wanted; }
  come() { this.wanted = true; }
  go() { this.wanted = false; }

  react(mood: Mood, seconds = 1.6) { this.mood = mood; this.moodTime = seconds; }
  speak(seconds: number) { this.talk = seconds; }

  update(dt: number, time: number, look: THREE.Vector3, calm: boolean) {
    this.moodTime -= dt;
    if (this.moodTime <= 0) this.mood = 'idle';
    this.talk = Math.max(0, this.talk - dt);
    const move = calm ? 0 : 1, { mood } = this, looks = this.looks();
    this.both.update(dt, mood === 'cheer', calm);
    const want = mood === 'duck' ? -2.6 : mood === 'cheer' ? this.looks().rise + Math.abs(Math.sin(time * 5)) * 0.14 * move : mood === 'tense' ? 0.12 : 0;
    this.lift = ease(this.lift, want, mood === 'duck' ? 16 : 12, dt);
    this.group.position.y = 1.7 + this.lift + Math.sin(time * 1.3) * 0.025 * move;
    // He hurries in and strolls out.
    const towards = this.wanted ? 1 : 0, before = this.presence;
    this.presence = calm ? towards : THREE.MathUtils.clamp(before + (this.wanted ? dt / 1.0 : -dt / 2.8), 0, 1);
    const walking = this.presence !== before && !calm;
    this.group.visible = this.presence > 0;
    this.group.position.x = HOME.x - 14 * (this.wanted ? (1 - this.presence) ** 2 : 1 - this.presence);
    if (walking) this.group.position.y += Math.abs(Math.sin(time * (this.wanted ? 11 : 6.5))) * 0.13;
    this.group.rotation.y = ease(this.group.rotation.y, walking ? (this.wanted ? 0.95 : -1.15) : HOME.turn, 7, dt);
    this.group.rotation.z = mood === 'cheer' ? Math.sin(time * 7) * 0.04 * move : 0;

    const dx = look.x - this.group.position.x, dz = look.z - this.group.position.z;
    const yaw = Math.max(-0.5, Math.min(0.75, Math.atan2(dx, dz) - this.group.rotation.y));
    this.head.rotation.y = ease(this.head.rotation.y, yaw * 0.6, 5, dt);
    this.head.rotation.x = ease(this.head.rotation.x, mood === 'cheer' ? -0.08 : mood === 'tense' ? 0.26 : looks.nod, 6, dt);
    this.head.rotation.z = ease(this.head.rotation.z, mood === 'tense' ? 0.02 : looks.tilt, 6, dt);

    const speaking = this.talk > 0 ? 0.5 + 0.5 * Math.sin(time * 21) * Math.sin(time * 13 + 1) : 0;
    this.mouthHole.scale.set(1, ease(this.mouthHole.scale.y, mood === 'cheer' ? 1.1 : Math.max(0.05, speaking), 26, dt), 1);
    this.moustache.position.y = 0.46 + speaking * 0.028 + (mood === 'cheer' ? 0.03 : 0);
    this.moustache.rotation.z = 0.05 + (speaking - 0.4) * 0.05;
    // One eyebrow permanently unconvinced.
    const raise = mood === 'idle' ? 0 : mood === 'tense' ? 0.09 : 0.13;
    this.brows.forEach((b, i) => {
      b.position.y = ease(b.position.y, looks.brows[i] + raise + (this.talk > 0 && i ? 0.04 : 0), 14, dt);
      b.rotation.z = ease(b.rotation.z, looks.slant[i] * (mood === 'cheer' ? 0.2 : 1), 14, dt);
    });

    this.blink -= dt;
    if (this.blink < 0) this.blink = 2.4 + Math.random() * 4;
    const open = this.blink < 0.13 || mood === 'duck' ? 0 : mood === 'tense' ? 0.95 : mood === 'cheer' ? Math.max(0.7, looks.open - 0.1) : looks.open;
    this.openness = ease(this.openness, open, 30, dt);
    // Tilting the half dome forward pulls the lid down over the eye.
    this.lids.forEach((l, i) => { l.rotation.x = 1.5 - this.openness * (i ? 1.75 : 1.55); });
    for (const p of this.pupils) {
      p.position.copy(p.userData.home as THREE.Vector3);
      p.position.x += Math.max(-0.05, Math.min(0.05, yaw * 0.07));
      p.position.y -= 0.035;
      p.visible = this.openness > 0.2;
    }
  }
}
