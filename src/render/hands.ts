import * as THREE from 'three';
import { Clay } from './clay';
import { PAINT, solid } from './look';
import { SHADOW_LAYER, ease, easeVec } from './sculpt';

type Curl = [number, number];
interface Pose { fingers: [Curl, Curl, Curl, Curl]; thumb: [number, number]; pitch: number; roll: number; tip: 'index' | 'palm' }
export type PoseName = 'rest' | 'point' | 'pinch' | 'grip' | 'flinch' | 'thumbsUp' | 'droop' | 'stroke' | 'offer' | 'feed';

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
  feed: { fingers: [[0.12, 0.3], [0.14, 0.32], [0.2, 0.38], [0.28, 0.45]], thumb: [0.1, 0.1], pitch: 0.1, roll: -2.65, tip: 'index' }, // open palm, treat on the fingers
};

interface Chain { base: THREE.Vector3; yaw: number; pitch: number; lengths: number[]; radii: number[] }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const CHAINS: Chain[] = [
  { base: v(-0.66, 0.05, -1.08), yaw: 0.12, pitch: 0, lengths: [0.46, 0.31, 0.24], radii: [0.252, 0.232, 0.212, 0.174] },
  { base: v(-0.215, 0.09, -1.17), yaw: 0.03, pitch: 0, lengths: [0.51, 0.35, 0.25], radii: [0.26, 0.238, 0.216, 0.176] },
  { base: v(0.235, 0.065, -1.12), yaw: -0.06, pitch: 0, lengths: [0.47, 0.33, 0.24], radii: [0.248, 0.227, 0.208, 0.171] },
  { base: v(0.645, -0.02, -0.97), yaw: -0.17, pitch: 0, lengths: [0.37, 0.26, 0.2], radii: [0.218, 0.2, 0.182, 0.152] },
  { base: v(-0.48, -0.1, -0.26), yaw: 0.95, pitch: 0, lengths: [0.47, 0.39, 0.29], radii: [0.345, 0.285, 0.258, 0.2] },
];
const THUMB = 4, scratch = new THREE.Vector3();
/** Bones: forearm, hand, then three per chain. */
const boneOf = (chain: number, joint: number) => 2 + chain * 3 + joint;
const heading = (c: Chain) => v(0, 0, -1).applyEuler(new THREE.Euler(c.pitch, c.yaw, 0));

let handGeometry: THREE.BufferGeometry | null = null;
let sleeveGeometry: THREE.BufferGeometry | null = null;
const SLEEVE_FROM = 2.15, SLEEVE_LENGTH = 7.4;

export type Glove = 'gloveLeather' | 'gloveBlue' | 'gloveGold' | null;
/** How thick the material is, in the hand's own units. */
const PADDING: Record<NonNullable<Glove>, number> = { gloveLeather: 0.085, gloveBlue: 0.06, gloveGold: 0.085 };
const gloves = new Map<NonNullable<Glove>, THREE.BufferGeometry>(), skins = new Set<THREE.SkinnedMesh>();
let padding = 0;
/** Puts gloves on both hands, up to the wrist, or takes them off. */
export function wearGloves(glove: Glove) {
  padding = glove ? PADDING[glove] : 0;
  let geo = glove ? gloves.get(glove) : (handGeometry ??= weigh(buildHand()));
  if (!geo) gloves.set(glove!, (geo = buildGlove(glove!)));
  for (const s of skins) s.geometry = geo;
}

/** A real glove: thick all round, padded over the knuckles, with seams, worn palms and a wide cuff. */
function buildGlove(glove: NonNullable<Glove>): THREE.BufferGeometry {
  const { [glove]: cloth, skin } = PAINT, rubber = glove === 'gloveBlue', dark = { ...cloth, colour: new THREE.Color(cloth.colour).multiplyScalar(0.62).getHex() }, clay = new Clay();
  clay.limb([0, 0, 1.2], [0, 0, 0.12], 0.5, 0.42, cloth)
    .ball([0, -0.02, -0.55], [0.76, 0.345, 0.66], cloth, { blend: 0.16 }).ball([0.5, -0.15, -0.42], [0.32, 0.29, 0.48], cloth, { blend: 0.14 }).ball([-0.49, -0.15, -0.42], [0.34, 0.3, 0.42], cloth, { rot: [0, 0.5, 0], blend: 0.12 });
  CHAINS.forEach((c, i) => {
    const dir = heading(c), at = c.base.clone();
    if (i !== THUMB) clay.limb([c.base.x * 0.45, 0.02, -0.12], [at.x, at.y, at.z], 0.28, c.radii[0] * 1.02, cloth, { blend: 0.08 });
    c.lengths.forEach((len, j) => { const end = at.clone().addScaledVector(dir, len); clay.limb([at.x, at.y, at.z], [end.x, end.y, end.z], c.radii[j], c.radii[j + 1] * (j === 2 ? 1.06 : 1), cloth, { blend: j ? 0.03 : 0.06 }); at.copy(end); });
  });
  // over the knuckles, then the wrist strap and a cuff that stands off the arm
  clay.limb([-0.6, 0.27, -0.86], [-0.02, 0.33, -0.95], 0.13, 0.14, dark, { blend: 0.05 }).limb([-0.02, 0.33, -0.95], [0.6, 0.2, -0.8], 0.14, 0.12, dark, { blend: 0.05 })
    .ball([0, 0, 0.2], [0.5, 0.47, 0.13], dark, { blend: 0.03 }).limb([0, 0, 0.44], [0, 0, 1.02], 0.54, 0.68, cloth, { blend: 0.05 })
    .limb([0, 0, 1.0], [0, 0, 1.1], 0.72, 0.72, cloth, { blend: 0.12 }).ball([0, 0, 1.75], [0.72, 0.7, 0.42], dark, { cut: true, blend: 0.1 }).limb([0, 0, 3.3], [0, 0, 1.3], 0.5, 0.45, skin, { blend: 0.02 }).ball([0, 0, 0.72], [0.67, 0.65, 0.09], dark, { blend: 0.06 });
  if (!rubber) for (const x of [-0.44, 0.01, 0.45]) clay.limb([x * 0.5, 0.36, -0.1], [x, 0.3, -0.72], 0.026, 0.026, dark, { blend: 0.02 }); // seams on the back
  const palm = new THREE.Color(dark.colour), stitch = new THREE.Color(0xe0cfa2), geo = weigh(clay.geometry(0.074, (p, colour) => {
    if (p.z > 1.3) return;
    if (p.z < 0.1) colour.lerp(palm, 0.75 * THREE.MathUtils.smoothstep(-p.y, 0.02, 0.16)); // where everything has been held
    for (const c of CHAINS) { // creases where the fingers bend
      const d = p.clone().sub(c.base), along = d.dot(heading(c)); let joint = 0; if (d.addScaledVector(heading(c), -along).length() > 0.36) continue;
      for (const len of c.lengths.slice(0, 2)) { joint += len; colour.multiplyScalar(1 - 0.3 * Math.max(0, 1 - Math.abs(along - joint) / 0.06)); }
    }
    if (!rubber && p.y > 0 && Math.abs(p.z - 0.95) < 0.04) colour.lerp(stitch, 0.7 * (Math.sin(Math.atan2(p.x, p.y) * 34) > 0 ? 1 : 0));
  }));
  // Thickness is added afterwards, along the skin, so that the fingers stay apart.
  const { position, normal } = geo.attributes, pad = PADDING[glove];
  for (let i = 0; i < position.count; i++) { const z = position.getZ(i), k = z > 0.45 ? 0 : pad; position.setXYZ(i, position.getX(i) + normal.getX(i) * k, position.getY(i) + normal.getY(i) * k, z + normal.getZ(i) * k); }
  return geo;
}

function buildHand(): THREE.BufferGeometry {
  const { skin, knuckle, nail } = PAINT, clay = new Clay();
  clay.limb([0, 0, 3.3], [0, 0, 1.5], 0.5, 0.46, skin).limb([0, 0, 1.7], [0, 0, 0.12], 0.5, 0.42, skin, { blend: 0.2 })
    .ball([-0.29, 0.09, 1.75], [0.45, 0.44, 1.1], skin, { rot: [0, 0.05, 0], blend: 0.1 }).ball([0.32, 0.0, 1.9], [0.43, 0.46, 1.0], skin, { rot: [0, -0.07, 0], blend: 0.1 }) // forearm muscle, both sides
    .limb([0.08, 0.51, 1.7], [0.04, 0.44, 0.7], 0.03, 0.022, skin, { blend: 0.05 }) // vein
    .limb([-0.05, 0.43, 0.95], [-0.02, 0.375, 0.05], 0.05, 0.03, skin, { blend: 0.07 }) // tendon over the wrist
    .ball([0.34, 0.19, 0.08], 0.14, skin, { blend: 0.12 }) // wrist bone
    .ball([0, -0.02, -0.55], [0.76, 0.335, 0.66], skin, { blend: 0.14 })
    .ball([0.5, -0.15, -0.42], [0.32, 0.28, 0.48], skin, { blend: 0.12 }) // heel of the hand
    .ball([-0.49, -0.15, -0.42], [0.34, 0.29, 0.42], skin, { rot: [0, 0.5, 0], blend: 0.1 }); // thumb muscle
  CHAINS.forEach((c, i) => {
    const dir = heading(c), at = c.base.clone();
    if (i !== THUMB) {
      clay.limb([c.base.x * 0.45, 0.02, -0.12], [at.x, at.y, at.z], 0.27, c.radii[0] * 1.02, skin, { blend: 0.07 })
        .limb([c.base.x * 0.5, 0.31, -0.3], [at.x, at.y + 0.205, at.z + 0.05], 0.028, 0.048, skin, { blend: 0.05 }); // tendon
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
  return clay.geometry(0.074);
}

/** Ties the skin to the bones, so that it bends smoothly at every joint. */
function weigh(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.attributes.position, index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  const p = v(0, 0, 0), soft = THREE.MathUtils.smoothstep;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    let bones: [number, number][] = [[1, 1]], best = 0.6;
    CHAINS.forEach((c, n) => {
      const dir = heading(c), d = p.clone().sub(c.base), s = d.dot(dir), away = d.addScaledVector(dir, -s).length();
      if (s < -0.099 || away > best) return;
      best = away;
      const hold = n === THUMB ? 1 - soft(away, 0.4, 0.6) : 1;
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
  clay.limb([0, 0, 0.3], [0, 0, SLEEVE_LENGTH], 0.58, 0.95, shirt)
    .ball([0, 0, 0.16], [0.69, 0.64, 0.2], shirtDark, { rot: [0.08, 0.05, 0], blend: 0.04 })
    .ball([0.01, 0.01, 0.36], [0.705, 0.655, 0.18], shirt, { rot: [-0.06, -0.05, 0], blend: 0.03 });
  for (let i = 0; i < 9; i++) {
    const z = 0.68 + i * 0.36 + (i % 3) * 0.08, r = 0.575 + z * 0.052, lean = ((i * 37) % 11) / 11 - 0.5;
    clay.ball([lean * 0.1, 0.03, z], [r * 1.06, r * 1.05, 0.08 + (i % 2) * 0.05], i % 3 ? shirt : shirtDark, { rot: [lean * 0.9, 0.35 - lean, 0], blend: 0.09 });
  }
  clay.ball([0, 0, -0.1], [0.58, 0.55, 0.2], shirtDark, { cut: true, blend: 0.03 });
  return clay.geometry(0.115);
}

/** Something a hand can feel. */
export interface Surface {
  /** Signed distance in world units, negative inside. */
  distance(p: THREE.Vector3): number;
}
/** The volume of the hand as balls: [bone, x, y, z, radius]. */
const FLESH: [number, number, number, number, number][] = [
  [0, 0, 0, 0.5, 0.43], [0, -0.16, 0, 1.1, 0.46], [0, 0.18, 0, 1.1, 0.46], [0, -0.2, 0, 1.8, 0.5], [0, 0.22, 0, 1.8, 0.5], [1, 0, 0, 0, 0.42],
  ...[-0.44, 0, 0.47].flatMap((x): [number, number, number, number, number][] => [[1, x, -0.05, -0.35, 0.33], [1, x, -0.01, -0.72, 0.31]]),
  ...CHAINS.flatMap((c, i) => [0, 1, 2].map((j): [number, number, number, number, number] => [boneOf(i, j), 0, 0, 0, c.radii[j]])),
  ...CHAINS.map((c, i): [number, number, number, number, number] => [boneOf(i, 2), 0, 0, -c.lengths[2], c.radii[3]]),
];
const TIPS = FLESH.length - CHAINS.length;

/** Outward direction of a surface at a point. */
export function normalAt(s: Surface, p: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.03, q = p.clone(), d = (axis: 'x' | 'y' | 'z') => { q[axis] = p[axis] + e; const a = s.distance(q); q[axis] = p[axis] - e; const b = s.distance(q); q[axis] = p[axis]; return a - b; };
  return out.set(d('x'), d('y'), d('z')).normalize();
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
  /** What the hand is near. It never goes inside; with `rest` it also lies flat on it. */
  touch: { surface: Surface; rest: boolean } | null = null;
  /** How far the palm has turned to face what it touches, 0 to 1, and which way. */
  private lay = 0;
  private flat = new THREE.Quaternion();
  /** Extra curl that wraps each finger around the surface. */
  private wrap = [0, 0, 0, 0];

  constructor(private side: 1 | -1) {
    this.group.scale.setScalar(0.72);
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
    this.indexTip.position.z = -CHAINS[0].lengths[2] - 0.15;
    this.bones[boneOf(0, 2)].add(this.indexTip);
    this.palmTip.position.set(0, -0.38, -0.95);
    hand.add(this.palmTip);

    const skin = new THREE.SkinnedMesh((handGeometry ??= weigh(buildHand())), solid); skins.add(skin);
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
  palm(out: THREE.Vector3) { return this.palmTip.getWorldPosition(out); }
  fingertip(out: THREE.Vector3) { return this.indexTip.getWorldPosition(out); }
  /** Distance from the hand's skin to a point. */
  reach(p: THREE.Vector3) { return Math.min(...FLESH.map((f, i) => this.flesh(i, scratch).distanceTo(p) - (f[4] + padding) * this.group.scale.y)); }
  /** Smallest gap between hand and surface; negative when the hand is inside. */
  gap(s: Surface) { return this.closest(s).gap; }

  private flesh(i: number, out: THREE.Vector3) { const [bone, x, y, z] = FLESH[i]; return out.set(x, y, z).applyMatrix4(this.bones[bone].matrixWorld); }
  private closest(s: Surface) {
    let gap = Infinity, index = 0;
    for (let i = 0; i < FLESH.length; i++) {
      const d = s.distance(this.flesh(i, scratch)) - (FLESH[i][4] + padding) * this.group.scale.y;
      if (d < gap) { gap = d; index = i; }
    }
    return { gap, index };
  }

  /** Turns the palm to face the surface, fingers pointing on along the arm and a little upwards. */
  private lieFlat(dt: number) {
    const rest = this.touch?.rest ? this.touch.surface : null;
    if (rest) {
      const up = normalAt(rest, this.spot), along = new THREE.Vector3(0, 0, -1).applyQuaternion(this.group.quaternion).multiplyScalar(0.7);
      along.y += 0.5; along.addScaledVector(up, -along.dot(up)).normalize();
      const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(up), up, along.clone().negate()));
      want.premultiply(this.group.quaternion.clone().invert());
      if (this.lay < 0.02) this.flat.copy(want); else this.flat.slerp(want, 1 - Math.exp(-9 * dt));
    }
    this.lay = ease(this.lay, rest ? 1 : 0, 10, dt);
    if (this.lay > 0.001) this.bones[1].quaternion.slerp(this.flat, this.lay);
  }

  /** Moves the whole hand out of the surface, or down onto it, and lets the fingers follow the shape. */
  private settle(dt: number) {
    if (this.touch) {
      const { surface, rest } = this.touch, n = new THREE.Vector3();
      const back = new THREE.Vector3(0, 0, 1).applyQuaternion(this.group.quaternion);
      for (let step = 0; step < 24; step++) {
        const { gap, index } = this.closest(surface);
        const wedged = step > 7; // caught in a hollow: stop reaching in, and back out along the arm
        if (gap > -0.012 && (!rest || wedged || gap < 0.012)) break;
        if (wedged) n.copy(back).multiplyScalar(1.5); else normalAt(surface, this.flesh(index, scratch), n);
        this.group.position.addScaledVector(n, -gap);
        this.group.updateMatrixWorld(true);
      }
    }
    for (let i = 0; i < 4; i++) {
      const gap = this.touch?.rest ? this.touch.surface.distance(this.flesh(TIPS + i, scratch)) - (CHAINS[i].radii[3] + padding) * this.group.scale.y : null;
      this.wrap[i] = gap === null ? ease(this.wrap[i], 0, 10, dt) : THREE.MathUtils.clamp(this.wrap[i] + THREE.MathUtils.clamp(gap, -0.2, 0.2) * 14 * dt, -0.5, 0.7);
    }
  }
  get reacting() { return this.override !== null; }

  /** frame: moves the desk to where the hand is, and is given while the hand works in that direction. wall: standing in front of one, arms come from below. */
  update(dt: number, camera: THREE.Camera, calm: boolean, rate = 26, wall = false, frame: THREE.Matrix4 | null = null, size = 1) {
    this.group.scale.set(0.72 * size * this.side, 0.72 * size, 0.72 * size);
    this.time += dt;
    if (this.override && (this.override.time -= dt) <= 0) this.override = null;
    const name = this.override?.pose ?? this.pose;
    const pose = POSES[name];
    const goal = (this.override?.target ?? this.target).clone();
    // Each arm comes in from its own bottom corner of the view, behind the work.
    const eye = camera.position;
    const shoulder = new THREE.Vector3((goal.x + eye.x) * 0.5 + this.side * eye.y * 0.8, Math.max(1.1, eye.y - 6.2), eye.z - 1.1);
    this.group.up.set(0, 1, 0);
    if (frame) { // as if everything still lay on the desk
      const back = goal.clone().applyMatrix4(frame.clone().invert());
      shoulder.set(back.x * 0.5 + this.side * 6.9, 1.1, 10.3).applyMatrix4(frame);
      this.group.up.transformDirection(frame);
    } else if (wall) {
      const far = Math.max(4, eye.y - goal.y);
      shoulder.set((goal.x + eye.x) * 0.5 + this.side * far * 0.3, goal.y + far * 0.6, Math.max(goal.z + 3, eye.z + far * 0.62));
    }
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
      this.bones[boneOf(i, 0)].rotation.x = -n.curls[i * 2] - this.wrap[i] * 0.7;
      this.bones[boneOf(i, 1)].rotation.x = -n.curls[i * 2 + 1] - this.wrap[i] * 0.6;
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
    this.lieFlat(dt);
    this.group.updateMatrixWorld(true);
    const tip = this.indexTip.getWorldPosition(new THREE.Vector3()).lerp(this.palmTip.getWorldPosition(new THREE.Vector3()), 1 - n.index);
    this.group.position.add(this.spot).sub(tip);
    this.group.updateMatrixWorld(true);
    this.settle(dt);
    this.sleeve.scale.z = Math.max(0.6, (this.spot.distanceTo(shoulder) / this.group.scale.y - SLEEVE_FROM) / SLEEVE_LENGTH);
    this.group.updateMatrixWorld(true);
  }
}
