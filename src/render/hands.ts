import * as THREE from 'three';
import { Clay } from './clay';
import { PAINT, solid } from './look';
import { SHADOW_LAYER, ease, easeVec } from './sculpt';

type Curl = [number, number];
interface Pose { fingers: [Curl, Curl, Curl, Curl]; thumb: [number, number]; pitch: number; roll: number; tip: 'index' | 'palm' }
export type PoseName = 'rest' | 'point' | 'pinch' | 'grip' | 'flinch' | 'thumbsUp' | 'droop' | 'stroke' | 'offer';

/** Curls in radians: [knuckle, middle joint] for index, middle, ring and little finger. */
const POSES: Record<PoseName, Pose> = {
  rest: { fingers: [[0.22, 0.4], [0.3, 0.5], [0.38, 0.58], [0.44, 0.6]], thumb: [0.25, 0.25], pitch: -0.12, roll: 0.06, tip: 'palm' },
  point: { fingers: [[0.06, 0.16], [1.1, 1.45], [1.25, 1.5], [1.3, 1.5]], thumb: [0.75, 0.6], pitch: -0.4, roll: 0.12, tip: 'index' },
  pinch: { fingers: [[0.72, 0.72], [0.8, 0.85], [0.92, 0.95], [1.0, 1.0]], thumb: [0.72, 0.2], pitch: -0.14, roll: 0.15, tip: 'index' },
  grip: { fingers: [[0.62, 0.75], [0.66, 0.8], [0.72, 0.85], [0.78, 0.9]], thumb: [0.5, 0.35], pitch: -0.15, roll: 0.08, tip: 'palm' },
  flinch: { fingers: [[-0.4, 0.05], [-0.42, 0.05], [-0.4, 0.05], [-0.36, 0.05]], thumb: [-0.3, -0.1], pitch: 0.75, roll: 0, tip: 'palm' },
  thumbsUp: { fingers: [[1.45, 1.6], [1.48, 1.62], [1.5, 1.62], [1.5, 1.6]], thumb: [-0.35, -0.12], pitch: 0.1, roll: -1.45, tip: 'palm' },
  droop: { fingers: [[0.6, 0.5], [0.68, 0.6], [0.74, 0.65], [0.8, 0.7]], thumb: [0.4, 0.3], pitch: -0.8, roll: 0.3, tip: 'palm' },
  stroke: { fingers: [[0.2, 0.32], [0.22, 0.34], [0.26, 0.38], [0.32, 0.42]], thumb: [0.3, 0.2], pitch: -0.32, roll: 0.05, tip: 'palm' },
  offer: { fingers: [[0.62, 0.62], [0.7, 0.75], [0.8, 0.85], [0.88, 0.9]], thumb: [0.7, 0.2], pitch: 0.12, roll: 0.35, tip: 'index' },
};

interface Chain { base: THREE.Vector3; yaw: number; pitch: number; lengths: number[]; radii: number[] }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const CHAINS: Chain[] = [
  { base: v(-0.48, 0.04, -1.08), yaw: 0.1, pitch: 0, lengths: [0.5, 0.32, 0.25], radii: [0.178, 0.162, 0.146, 0.118] },
  { base: v(-0.155, 0.075, -1.17), yaw: 0.02, pitch: 0, lengths: [0.56, 0.36, 0.26], radii: [0.184, 0.166, 0.148, 0.12] },
  { base: v(0.17, 0.05, -1.12), yaw: -0.05, pitch: 0, lengths: [0.52, 0.34, 0.25], radii: [0.174, 0.158, 0.142, 0.116] },
  { base: v(0.47, -0.02, -0.97), yaw: -0.15, pitch: 0, lengths: [0.4, 0.25, 0.21], radii: [0.152, 0.138, 0.124, 0.104] },
  { base: v(-0.33, -0.08, -0.26), yaw: 0.95, pitch: 0, lengths: [0.46, 0.4, 0.3], radii: [0.255, 0.2, 0.182, 0.14] },
];
const THUMB = 4;
/** Bones: forearm, hand, then three per chain. */
const boneOf = (chain: number, joint: number) => 2 + chain * 3 + joint;
const heading = (c: Chain) => v(0, 0, -1).applyEuler(new THREE.Euler(c.pitch, c.yaw, 0));

let handGeometry: THREE.BufferGeometry | null = null;
let sleeveGeometry: THREE.BufferGeometry | null = null;
const SLEEVE_FROM = 2.75, SLEEVE_LENGTH = 7.4;

function buildHand(): THREE.BufferGeometry {
  const { skin, knuckle, nail } = PAINT, clay = new Clay();
  clay.limb([0, 0, 3.3], [0, 0, 1.5], 0.36, 0.34, skin).limb([0, 0, 1.7], [0, 0, 0.12], 0.38, 0.315, skin, { blend: 0.2 })
    .ball([-0.2, 0.08, 1.75], [0.33, 0.35, 1.1], skin, { rot: [0, 0.05, 0], blend: 0.1 }).ball([0.23, 0.0, 1.9], [0.31, 0.37, 1.0], skin, { rot: [0, -0.07, 0], blend: 0.1 }) // forearm muscle, both sides
    .limb([0.08, 0.39, 1.7], [0.04, 0.33, 0.7], 0.03, 0.022, skin, { blend: 0.05 }) // vein
    .limb([-0.05, 0.31, 0.95], [-0.02, 0.28, 0.05], 0.05, 0.03, skin, { blend: 0.07 }) // tendon over the wrist
    .ball([0.23, 0.14, 0.08], 0.12, skin, { blend: 0.12 }) // wrist bone
    .ball([0, -0.02, -0.55], [0.54, 0.255, 0.62], skin, { blend: 0.14 })
    .ball([0.36, -0.12, -0.42], [0.23, 0.2, 0.44], skin, { blend: 0.12 }) // heel of the hand
    .ball([-0.34, -0.12, -0.42], [0.24, 0.21, 0.36], skin, { rot: [0, 0.5, 0], blend: 0.1 }); // thumb muscle
  CHAINS.forEach((c, i) => {
    const dir = heading(c), at = c.base.clone();
    if (i !== THUMB) {
      clay.limb([c.base.x * 0.45, 0.02, -0.12], [at.x, at.y, at.z], 0.19, c.radii[0] * 1.02, skin, { blend: 0.07 })
        .limb([c.base.x * 0.5, 0.225, -0.3], [at.x, at.y + 0.135, at.z + 0.05], 0.026, 0.042, skin, { blend: 0.05 }); // tendon
    }
    c.lengths.forEach((len, j) => {
      const end = at.clone().addScaledVector(dir, len);
      clay.limb([at.x, at.y, at.z], [end.x, end.y, end.z], c.radii[j], c.radii[j + 1], skin, { blend: j ? 0.03 : 0.05 });
      if (i !== THUMB || j) clay.ball([at.x, at.y + c.radii[j] * 0.5, at.z], [c.radii[j] * 0.86, c.radii[j] * 0.68, c.radii[j] * 0.95], knuckle, { blend: 0.05 });
      at.copy(end);
    });
    const tip = at.clone().addScaledVector(dir, -0.045), r = c.radii[3];
    clay.ball([tip.x, tip.y + r * 0.66, tip.z], [r * 0.66, r * 0.42, r * 0.95], nail, { rot: [0.12, c.yaw, 0], blend: 0.012 });
  });
  const geo = clay.geometry(0.062);

  // Bend smoothly at every joint.
  const pos = geo.attributes.position, index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  const p = v(0, 0, 0), soft = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    let bones: [number, number][] = [[1, 1]], best = 0.44;
    CHAINS.forEach((c, n) => {
      const dir = heading(c), d = p.clone().sub(c.base), s = d.dot(dir), away = d.addScaledVector(dir, -s).length();
      if (s < -0.099 || away > best) return;
      best = away;
      const hold = n === THUMB ? 1 - soft(away, 0.28, 0.44) : 1;
      let from = 1, start = 0;
      bones = [];
      c.lengths.forEach((len, j) => {
        const on = soft(s, start - 0.1, start + 0.1), next = j < 2 ? soft(s, start + len - 0.1, start + len + 0.1) : 0;
        if (on > 0 && next < 1) { if (on < 1) bones.push([from, (1 - on) * hold]); bones.push([boneOf(n, j), on * (1 - next) * hold]); }
        from = boneOf(n, j); start += len;
      });
      if (hold < 1) bones.push([1, 1 - hold]);
    });
    if (p.z > -0.12) { const arm = soft(p.z, -0.12, 0.62); bones = [[0, arm], [1, 1 - arm]]; }
    const total = bones.reduce((a, [, w]) => a + w, 0);
    bones.slice(0, 4).forEach(([b, w], k) => { index[i * 4 + k] = b; weight[i * 4 + k] = w / total; });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  return geo;
}

/** Work shirt, rolled to the forearm, with creases that bunch up behind the roll. */
function buildSleeve(): THREE.BufferGeometry {
  const { shirt, shirtDark } = PAINT, clay = new Clay();
  clay.limb([0, 0, 0.3], [0, 0, SLEEVE_LENGTH], 0.42, 0.5, shirt)
    .ball([0, 0, 0.16], [0.5, 0.47, 0.17], shirtDark, { rot: [0.08, 0.05, 0], blend: 0.04 })
    .ball([0.01, 0.01, 0.36], [0.515, 0.485, 0.15], shirt, { rot: [-0.06, -0.05, 0], blend: 0.03 });
  for (let i = 0; i < 9; i++) {
    const z = 0.68 + i * 0.36 + (i % 3) * 0.08, r = 0.43 + z * 0.012, lean = ((i * 37) % 11) / 11 - 0.5;
    clay.ball([lean * 0.1, 0.03, z], [r * 1.06, r * 1.05, 0.08 + (i % 2) * 0.05], i % 3 ? shirt : shirtDark, { rot: [lean * 0.9, 0.35 - lean, 0], blend: 0.09 });
  }
  clay.ball([0, 0, -0.1], [0.4, 0.4, 0.2], shirtDark, { cut: true, blend: 0.03 });
  return clay.geometry(0.115);
}

/** One hand on a slim forearm. The right hand is the model; the left is mirrored. */
export class Hand {
  readonly group = new THREE.Group();
  /** World point the fingertip (or palm) should reach. */
  readonly target = new THREE.Vector3();
  pose: PoseName = 'rest';
  private spot = new THREE.Vector3();
  private bones: THREE.Bone[] = [];
  private sleeve: THREE.Mesh;
  private indexTip = new THREE.Object3D();
  private palmTip = new THREE.Object3D();
  private now = { curls: new Array<number>(8).fill(0), thumb: [0, 0], pitch: 0, roll: 0, index: 1 };
  private override: { pose: PoseName; time: number; target: THREE.Vector3 | null } | null = null;
  private time = 0;

  constructor(private side: 1 | -1) {
    this.group.scale.setScalar(0.62);
    this.group.scale.x *= side;
    const [arm, hand] = [new THREE.Bone(), new THREE.Bone()];
    arm.add(hand);
    this.bones.push(arm, hand);
    for (const c of CHAINS) {
      let parent = hand;
      for (let j = 0; j < 3; j++) {
        const bone = new THREE.Bone();
        if (j === 0) { bone.position.copy(c.base); bone.rotation.set(c.pitch, c.yaw, 0); } else bone.position.z = -c.lengths[j - 1];
        parent.add(bone);
        this.bones.push(bone);
        parent = bone;
      }
    }
    this.indexTip.position.z = -CHAINS[0].lengths[2] - 0.1;
    this.bones[boneOf(0, 2)].add(this.indexTip);
    this.palmTip.position.set(0, -0.36, -1.1);
    hand.add(this.palmTip);

    const skin = new THREE.SkinnedMesh((handGeometry ??= buildHand()), solid);
    skin.add(arm);
    skin.updateMatrixWorld(true);
    skin.bind(new THREE.Skeleton(this.bones));
    this.sleeve = new THREE.Mesh((sleeveGeometry ??= buildSleeve()), solid);
    this.sleeve.position.z = SLEEVE_FROM;
    for (const m of [skin, this.sleeve]) { m.frustumCulled = false; m.raycast = () => {}; m.layers.enable(SHADOW_LAYER); }
    this.group.add(skin, this.sleeve);
    this.spot.set(side * 3, 1, 4);
    this.target.copy(this.spot);
  }

  /** Plays a reaction on top of whatever the hand was doing. */
  react(pose: PoseName, seconds: number, target: THREE.Vector3 | null = null) { this.override = { pose, time: seconds, target }; }
  fingertip(out: THREE.Vector3) { return this.indexTip.getWorldPosition(out); }
  get reacting() { return this.override !== null; }

  update(dt: number, camera: THREE.Camera, calm: boolean, rate = 26) {
    this.time += dt;
    if (this.override && (this.override.time -= dt) <= 0) this.override = null;
    const name = this.override?.pose ?? this.pose;
    const pose = POSES[name];
    const goal = (this.override?.target ?? this.target).clone();
    // Each arm comes in from its own bottom corner of the view, behind the work.
    const eye = camera.position;
    const shoulder = new THREE.Vector3((goal.x + eye.x) * 0.5 + this.side * eye.y * 0.95, Math.max(1.1, eye.y - 6.2), eye.z - 1.1);
    if (name === 'flinch') {
      goal.lerp(shoulder, 0.24); goal.y += 1.4;
      if (!calm) goal.x += Math.sin(this.time * 60) * 0.06;
    }
    if (name === 'thumbsUp' && !calm) goal.y += Math.sin(this.time * 12) * 0.1;
    easeVec(this.spot, goal, this.override ? 14 : rate, dt);

    const k = name === 'flinch' ? 40 : 18, n = this.now;
    pose.fingers.forEach(([a, b], i) => { n.curls[i * 2] = ease(n.curls[i * 2], a, k, dt); n.curls[i * 2 + 1] = ease(n.curls[i * 2 + 1], b, k, dt); });
    n.thumb[0] = ease(n.thumb[0], pose.thumb[0], k, dt); n.thumb[1] = ease(n.thumb[1], pose.thumb[1], k, dt);
    n.pitch = ease(n.pitch, pose.pitch, k, dt); n.roll = ease(n.roll, pose.roll, k, dt);
    n.index = ease(n.index, pose.tip === 'index' ? 1 : 0, k, dt);
    for (let i = 0; i < 4; i++) {
      this.bones[boneOf(i, 0)].rotation.x = -n.curls[i * 2];
      this.bones[boneOf(i, 1)].rotation.x = -n.curls[i * 2 + 1];
      this.bones[boneOf(i, 2)].rotation.x = -n.curls[i * 2 + 1] * 0.55;
    }
    const [a, b] = n.thumb;
    this.bones[boneOf(THUMB, 0)].rotation.set(-a * 0.75, 0.95 - a * 0.8, 0);
    this.bones[boneOf(THUMB, 1)].rotation.set(-b * 0.3, -b * 0.8, 0);
    this.bones[boneOf(THUMB, 2)].rotation.set(0, -b * 0.8, 0);
    this.bones[1].rotation.set(n.pitch, 0, n.roll);

    // Aim the arm at the shoulder, then slide the hand so its tip lands on the target.
    this.group.position.copy(this.spot);
    this.group.lookAt(shoulder);
    this.group.updateMatrixWorld(true);
    const tip = this.indexTip.getWorldPosition(new THREE.Vector3()).lerp(this.palmTip.getWorldPosition(new THREE.Vector3()), 1 - n.index);
    this.group.position.add(this.spot).sub(tip);
    this.sleeve.scale.z = Math.max(0.6, (this.spot.distanceTo(shoulder) / this.group.scale.y - SLEEVE_FROM) / SLEEVE_LENGTH);
    this.group.updateMatrixWorld(true);
  }
}
