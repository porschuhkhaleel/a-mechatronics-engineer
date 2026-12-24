import * as THREE from 'three';
import { Sculpt, ease, easeVec } from './sculpt';

type Curl = [number, number];
interface Pose { fingers: [Curl, Curl, Curl]; thumb: [number, number]; pitch: number; roll: number; tip: 'index' | 'palm' }
export type PoseName = 'rest' | 'point' | 'pinch' | 'grip' | 'flinch' | 'thumbsUp' | 'droop';

const POSES: Record<PoseName, Pose> = {
  rest: { fingers: [[0.3, 0.4], [0.4, 0.5], [0.5, 0.6]], thumb: [0.2, 0.25], pitch: -0.25, roll: 0, tip: 'palm' },
  point: { fingers: [[0.1, 0.12], [1.35, 1.5], [1.45, 1.55]], thumb: [0.75, 0.5], pitch: -0.42, roll: 0.1, tip: 'index' },
  pinch: { fingers: [[0.5, 0.65], [0.85, 0.9], [1.0, 1.1]], thumb: [0.55, 0.35], pitch: -0.3, roll: 0.15, tip: 'index' },
  grip: { fingers: [[0.75, 0.9], [0.8, 0.95], [0.85, 1.0]], thumb: [0.6, 0.5], pitch: -0.2, roll: 0.05, tip: 'palm' },
  flinch: { fingers: [[-0.45, -0.1], [-0.5, -0.1], [-0.45, -0.1]], thumb: [-0.5, -0.2], pitch: 0.75, roll: 0, tip: 'palm' },
  thumbsUp: { fingers: [[1.55, 1.6], [1.55, 1.6], [1.55, 1.6]], thumb: [-0.15, -0.1], pitch: 0.1, roll: -1.45, tip: 'palm' },
  droop: { fingers: [[0.8, 0.6], [0.9, 0.7], [0.9, 0.8]], thumb: [0.4, 0.3], pitch: -0.8, roll: 0.3, tip: 'palm' },
};

const GLOVE = 0xffc53d, CUFF = 0xe8482f, SLEEVE = 0xf0f3fa;

/** One gloved cartoon hand floating on a short sleeve, so it never hides the bench. The right hand is the model; the left is mirrored. */
export class Hand {
  readonly group = new THREE.Group();
  /** World point the fingertip (or palm) should reach. */
  readonly target = new THREE.Vector3();
  pose: PoseName = 'rest';
  private spot = new THREE.Vector3();
  private wrist = new THREE.Group();
  private fingers: [THREE.Object3D, THREE.Object3D][] = [];
  private thumb: [THREE.Object3D, THREE.Object3D];
  private indexTip = new THREE.Object3D();
  private palmTip = new THREE.Object3D();
  private now = { curls: [0, 0, 0, 0, 0, 0], thumb: [0, 0], pitch: 0, roll: 0, index: 1 };
  private override: { pose: PoseName; time: number; target: THREE.Vector3 | null } | null = null;
  private time = 0;

  constructor(private side: 1 | -1) {
    this.group.scale.setScalar(0.6);
    this.group.scale.x *= side;
    this.group.add(new Sculpt()
      .cyl(0.6, 0.66, 0.9, SLEEVE, { p: [0, 0, 1.05], r: [Math.PI / 2, 0, 0] }, 14)
      .cyl(0.74, 0.74, 0.36, 0xcfd6e6, { p: [0, 0, 0.62], r: [Math.PI / 2, 0, 0] }, 14)
      .ball(0.6, SLEEVE, { p: [0, 0, 1.5], s: [1, 1, 0.75] })
      .mesh());
    this.group.add(this.wrist);
    this.wrist.add(new Sculpt()
      .cyl(0.52, 0.6, 0.55, CUFF, { p: [0, 0, 0.25], r: [Math.PI / 2, 0, 0] })
      .ring(0.55, 0.1, CUFF, { p: [0, 0, 0.02] })
      .ball(0.66, GLOVE, { p: [0, 0, -0.62], s: [1.02, 0.6, 1.05] })
      .mesh());
    const bone = (parent: THREE.Object3D, at: THREE.Vector3, r: number, len: number) => {
      const joint = new THREE.Group();
      joint.position.copy(at);
      joint.add(new Sculpt().pill(r, len, GLOVE, { p: [0, 0, -len / 2], r: [Math.PI / 2, 0, 0] }).mesh());
      parent.add(joint);
      return joint;
    };
    for (const [i, x] of [-0.42, 0, 0.42].entries()) {
      const len = [0.44, 0.5, 0.42][i];
      const a = bone(this.wrist, new THREE.Vector3(x, 0.02, -1.08 + Math.abs(x) * 0.25), 0.205, len);
      a.rotation.y = -x * 0.22;
      const b = bone(a, new THREE.Vector3(0, 0, -len), 0.195, 0.4);
      this.fingers.push([a, b]);
      if (i === 0) { this.indexTip.position.z = -0.6; b.add(this.indexTip); }
    }
    const t1 = bone(this.wrist, new THREE.Vector3(-0.5, -0.05, -0.42), 0.215, 0.42);
    const t2 = bone(t1, new THREE.Vector3(0, 0, -0.42), 0.2, 0.32);
    this.thumb = [t1, t2];
    this.palmTip.position.set(0, -0.35, -1.25);
    this.wrist.add(this.palmTip);
    this.spot.set(side * 3, 1, 4);
    this.target.copy(this.spot);
  }

  /** Plays a reaction on top of whatever the hand was doing. */
  react(pose: PoseName, seconds: number, target: THREE.Vector3 | null = null) { this.override = { pose, time: seconds, target }; }
  get reacting() { return this.override !== null; }

  update(dt: number, camera: THREE.Camera, calm: boolean, rate = 26) {
    this.time += dt;
    if (this.override && (this.override.time -= dt) <= 0) this.override = null;
    const name = this.override?.pose ?? this.pose;
    const pose = POSES[name];
    const goal = (this.override?.target ?? this.target).clone();
    // Each hand reaches in from its own lower corner, so it covers as little of the work as possible.
    const shoulder = new THREE.Vector3(this.side * 4.2, 0, 6).add(goal).setY(camera.position.y - 6.2);
    if (name === 'flinch') {
      goal.lerp(shoulder, 0.3); goal.y += 1.4;
      if (!calm) goal.x += Math.sin(this.time * 60) * 0.06;
    }
    if (name === 'thumbsUp' && !calm) goal.y += Math.sin(this.time * 12) * 0.1;
    easeVec(this.spot, goal, this.override ? 14 : rate, dt);

    const k = name === 'flinch' ? 40 : 18, n = this.now;
    pose.fingers.forEach(([a, b], i) => { n.curls[i * 2] = ease(n.curls[i * 2], a, k, dt); n.curls[i * 2 + 1] = ease(n.curls[i * 2 + 1], b, k, dt); });
    n.thumb[0] = ease(n.thumb[0], pose.thumb[0], k, dt); n.thumb[1] = ease(n.thumb[1], pose.thumb[1], k, dt);
    n.pitch = ease(n.pitch, pose.pitch, k, dt); n.roll = ease(n.roll, pose.roll, k, dt);
    n.index = ease(n.index, pose.tip === 'index' ? 1 : 0, k, dt);
    this.fingers.forEach(([a, b], i) => { a.rotation.x = -n.curls[i * 2]; b.rotation.x = -n.curls[i * 2 + 1]; });
    this.thumb[0].rotation.set(-n.thumb[0] * 0.5, 0.95 - n.thumb[0], 0);
    this.thumb[1].rotation.set(-n.thumb[1] * 0.4, -n.thumb[1], 0);
    this.wrist.rotation.set(n.pitch, 0, n.roll);

    // Aim the sleeve at the shoulder, then slide the hand so its tip lands on the target.
    this.group.position.copy(this.spot);
    this.group.lookAt(shoulder);
    this.group.updateMatrixWorld(true);
    const tip = this.indexTip.getWorldPosition(new THREE.Vector3()).lerp(this.palmTip.getWorldPosition(new THREE.Vector3()), 1 - n.index);
    this.group.position.add(this.spot).sub(tip);
    this.group.updateMatrixWorld(true);
  }
}
