import * as THREE from 'three';
import { Sculpt, ease } from './sculpt';

export type Mood = 'idle' | 'tense' | 'cheer' | 'duck';

/** Professor Wattnot, peering over the back of the desk. */
export class Professor {
  readonly group = new THREE.Group();
  private head = new THREE.Group();
  private moustache: THREE.Mesh;
  private brows: THREE.Mesh;
  private pupils: THREE.Mesh[] = [];
  private lids: THREE.Mesh;
  private mood: Mood = 'idle';
  private moodTime = 0;
  private talk = 0;
  private lift = 0;
  private blink = 3;

  constructor() {
    const skin = 0xb9764a, hair = 0xf3eee6, coat = 0xf0f3fa;
    this.group.add(new Sculpt()
      .pill(1.45, 1.6, coat, { p: [0, -1.6, 0], s: [1.15, 1, 0.8] })
      .box(0.5, 0.42, 0.2, 0x37c26a, { p: [-0.3, 0.02, 1.12], r: [0, 0, 0.35] }, 0.1)
      .box(0.5, 0.42, 0.2, 0x37c26a, { p: [0.3, 0.02, 1.12], r: [0, 0, -0.35] }, 0.1)
      .ball(0.15, 0x238a48, { p: [0, 0.02, 1.2] })
      .cyl(0.06, 0.06, 0.8, 0xe8352b, { p: [0.95, -0.55, 1.08], r: [0, 0, 0.15] }, 6)
      .mesh({ shadow: false }));
    this.head.position.y = 0.55;
    this.group.add(this.head);
    this.head.add(new Sculpt()
      .ball(1.08, skin, { p: [0, 0.85, 0], s: [0.95, 1.22, 0.92] })
      .ball(0.3, skin, { p: [-1.02, 0.7, 0], s: [0.6, 1, 0.8] })
      .ball(0.3, skin, { p: [1.02, 0.7, 0], s: [0.6, 1, 0.8] })
      .ball(0.42, hair, { p: [-1.0, 1.15, -0.2], s: [0.8, 1, 1] }).ball(0.3, hair, { p: [-1.28, 0.95, -0.25] }).ball(0.28, hair, { p: [-1.12, 1.52, -0.25] })
      .ball(0.46, hair, { p: [1.02, 1.12, -0.2], s: [0.8, 1, 1] }).ball(0.34, hair, { p: [1.32, 1.3, -0.25] }).ball(0.26, hair, { p: [1.2, 0.8, -0.25] })
      .cyl(0.05, 0.03, 0.62, hair, { p: [0.05, 2.3, 0], r: [0, 0, -0.5] }, 6)
      .ball(0.36, 0xffffff, { p: [-0.4, 0.95, 0.78] }).ball(0.41, 0xffffff, { p: [0.42, 0.98, 0.76] })
      .ring(0.42, 0.06, 0x2a1f3d, { p: [-0.42, 0.95, 0.98], r: [0, -0.12, 0] }).ring(0.47, 0.06, 0x2a1f3d, { p: [0.45, 0.98, 0.97], r: [0, 0.12, 0] })
      .ball(0.3, 0xd98a5c, { p: [0.02, 0.62, 1.05], s: [1, 0.9, 1] })
      .mesh({ shadow: false }));
    this.moustache = new Sculpt()
      .ball(0.34, hair, { p: [-0.32, 0, 0], r: [0, 0, 0.35], s: [1.5, 0.75, 0.7] })
      .ball(0.34, hair, { p: [0.34, 0, 0], r: [0, 0, -0.35], s: [1.5, 0.75, 0.7] })
      .mesh({ shadow: false });
    this.moustache.position.set(0, 0.3, 0.98);
    this.brows = new Sculpt()
      .ball(0.2, hair, { p: [-0.42, 0, 0], r: [0, 0, 0.15], s: [2, 0.7, 0.8] })
      .ball(0.2, hair, { p: [0.46, 0.05, 0], r: [0, 0, -0.2], s: [2, 0.7, 0.8] })
      .mesh({ shadow: false });
    this.brows.position.set(0, 1.5, 0.95);
    this.lids = new Sculpt().ball(0.375, skin, { p: [-0.4, 0.95, 0.785] }).ball(0.425, skin, { p: [0.42, 0.98, 0.765] }).mesh({ shadow: false, outline: false });
    this.lids.visible = false;
    this.head.add(this.moustache, this.brows, this.lids);
    for (const x of [-0.4, 0.42]) {
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0x2a1f3d }));
      pupil.userData.home = new THREE.Vector3(x, 0.96, x < 0 ? 1.1 : 1.14);
      this.head.add(pupil);
      this.pupils.push(pupil);
    }
    this.group.position.set(-5.9, 1.7, -7.0);
    this.group.rotation.y = 0.28;
    this.group.traverse((o) => { o.userData.professor = true; });
  }

  /** Point in the world where a speech bubble should attach. */
  mouth(out: THREE.Vector3) { return this.head.localToWorld(out.set(1.15, 0.9, 0.6)); }

  react(mood: Mood, seconds = 1.6) { this.mood = mood; this.moodTime = seconds; }
  speak(seconds: number) { this.talk = seconds; }

  update(dt: number, time: number, look: THREE.Vector3, calm: boolean) {
    this.moodTime -= dt;
    if (this.moodTime <= 0) this.mood = 'idle';
    this.talk = Math.max(0, this.talk - dt);
    const move = calm ? 0 : 1;
    const want = this.mood === 'duck' ? -2.3 : this.mood === 'cheer' ? Math.abs(Math.sin(time * 9)) * 0.55 * move : this.mood === 'tense' ? 0.12 : 0;
    this.lift = ease(this.lift, want, this.mood === 'duck' ? 16 : 12, dt);
    this.group.position.y = 1.7 + this.lift + Math.sin(time * 1.6) * 0.04 * move;
    this.group.rotation.z = this.mood === 'cheer' ? Math.sin(time * 9) * 0.07 * move : 0;

    const dx = look.x - this.group.position.x, dz = look.z - this.group.position.z;
    const yaw = Math.max(-0.5, Math.min(0.75, Math.atan2(dx, dz) - this.group.rotation.y));
    this.head.rotation.y = ease(this.head.rotation.y, yaw * 0.6, 5, dt);
    this.head.rotation.x = ease(this.head.rotation.x, this.mood === 'cheer' ? -0.1 : this.mood === 'tense' ? 0.3 : 0.2, 6, dt);
    this.head.rotation.z = this.mood === 'tense' ? 0.08 : 0;

    this.moustache.rotation.z = this.talk > 0 ? Math.sin(time * 26) * 0.1 : 0;
    this.moustache.position.y = 0.3 + (this.talk > 0 ? Math.sin(time * 19) * 0.045 : 0);
    this.brows.position.y = ease(this.brows.position.y, this.mood === 'idle' ? 1.5 : 1.72, 14, dt);
    this.blink -= dt;
    if (this.blink < 0) this.blink = 2 + Math.random() * 3.5;
    this.lids.visible = this.blink < 0.11 || this.mood === 'duck';
    const wide = this.mood === 'tense' ? 0.7 : 1;
    for (const p of this.pupils) {
      p.position.copy(p.userData.home as THREE.Vector3);
      p.position.x += Math.max(-0.14, Math.min(0.14, yaw * 0.16));
      p.position.y -= 0.09;
      p.scale.setScalar(wide);
      p.visible = !this.lids.visible;
    }
  }
}
