import * as THREE from 'three';
import { Clay } from './clay';
import type { Finish } from './look';
import { ease } from './sculpt';

type V3 = [number, number, number];
export interface ArmPlan {
  /** Left and right shoulder, and where the hands are when nothing happens. */
  shoulders: [V3, V3]; rest: [V3, V3];
  upper: number; fore: number;
  /** Thickness at the shoulder, the elbow and the wrist. */
  thick: V3;
  sleeve: Finish; skin: Finish;
  /** How much of the forearm the sleeve covers, 0 to 1. */
  covered: number;
  /** How far below the shoulders the hands meet. */
  clap: number;
  /** Things in the hands, put away while they clap. Placed as on the body. */
  props?: THREE.Object3D[];
  /** Repaints the sleeve, for checks and stripes. */
  paint?: (p: THREE.Vector3, colour: THREE.Color) => void;
}
/** Claps a second, and how far the hands part in between. */
const RATE = 3.4, APART = 0.42;

/** Two arms with shoulders and elbows, so that a boss can clap. The body itself stays one piece. */
export class Arms {
  readonly group = new THREE.Group();
  private sides: { upper: THREE.Group; fore: THREE.Group; hand: THREE.Vector3; side: 1 | -1 }[] = [];
  private share = 0;
  private beat = 0;
  /** True in the frame in which the hands meet. */
  struck = false;

  constructor(private plan: ArmPlan) {
    const { upper, fore, thick: [a, b, c], sleeve, skin, covered, paint } = plan, quiet = { shadow: false };
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, up = new THREE.Group(), low = new THREE.Group();
      up.add(new Clay().ball([0, 0, 0], a * 1.04, sleeve).limb([0, 0, 0], [0, -upper, 0], a, b, sleeve, { blend: 0.08 }).mesh(0.085, quiet, paint));
      const f = new Clay(), to = -fore * covered;
      f.limb([0, 0, 0], [0, -fore, 0], b * 0.86, c, skin);
      if (covered) f.limb([0, 0, 0], [0, to, 0], b, b + (c * 1.12 - b) * covered, sleeve, { blend: 0.02 }).ball([0, to, 0], [c * 1.24, 0.08, c * 1.24], sleeve, { blend: 0.02 }); else f.ball([0, 0, 0], b * 0.98, sleeve, { blend: 0.03 });
      // palm towards the middle, four fingers and a thumb in front
      f.ball([0, -fore - 0.16, 0], [0.11, 0.24, 0.2], skin, { blend: 0.08 });
      for (let k = 0; k < 4; k++) { const z = 0.14 - k * 0.095; f.limb([0, -fore - 0.3, z], [-side * 0.03, -fore - 0.56 + Math.abs(k - 1.3) * 0.035, z * 1.12], 0.062, 0.05, skin, { blend: 0.025 }); }
      f.limb([-side * 0.03, -fore - 0.08, 0.14], [-side * 0.08, -fore - 0.32, 0.32], 0.07, 0.055, skin, { blend: 0.04 });
      low.add(f.mesh(0.062, quiet, paint));
      this.sides.push({ upper: up, fore: low, hand: new THREE.Vector3(...plan.rest[i]), side }); this.group.add(up, low);
    }
    if (plan.props) this.group.add(...plan.props);
    this.pose(0);
  }

  /** clap: whether to. still: no movement at all, for people who asked for that. */
  update(dt: number, clap: boolean, still: boolean) {
    this.share = still ? (clap ? 1 : 0) : ease(this.share, clap ? 1 : 0, 9, dt);
    const before = this.beat; this.beat = clap && !still ? this.beat + dt * RATE : 0;
    this.struck = clap && this.share > 0.6 && Math.floor(this.beat) !== Math.floor(before);
    this.pose(this.share);
  }

  private pose(share: number) {
    const { plan } = this, gap = APART * Math.abs(Math.sin(this.beat * Math.PI)) * share;
    for (const o of plan.props ?? []) o.visible = share < 0.4;
    this.sides.forEach((s, i) => {
      const from = new THREE.Vector3(...plan.shoulders[i]), mid = (plan.shoulders[0][1] + plan.shoulders[1][1]) / 2;
      // Hands meet in front of the chest, one a little higher than the other.
      const goal = new THREE.Vector3(s.side * (0.12 + gap), mid - plan.clap - s.side * 0.05, plan.shoulders[i][2] + 1.32);
      s.hand.set(...plan.rest[i]).lerp(goal, share);
      const reach = s.hand.clone().sub(from), far = Math.min(reach.length(), (plan.upper + plan.fore) * 0.995); reach.setLength(far); s.hand.copy(from).add(reach);
      const dir = reach.clone().normalize(), along = (plan.upper ** 2 - plan.fore ** 2 + far * far) / (2 * far), out = Math.sqrt(Math.max(0, plan.upper ** 2 - along * along));
      const bend = new THREE.Vector3(s.side * 0.8, -1, -0.25); bend.addScaledVector(dir, -bend.dot(dir)).normalize();
      const elbow = from.clone().addScaledVector(dir, along).addScaledVector(bend, out);
      aim(s.upper, from, elbow, s.side); aim(s.fore, elbow, s.hand, s.side);
    });
  }
}
/** Points the down side of a limb from a to b, with its inner side towards the middle of the body. */
function aim(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, side: number) {
  const y = a.clone().sub(b).normalize(), x = new THREE.Vector3(1, 0, side * 0.12); x.addScaledVector(y, -x.dot(y)); if (x.lengthSq() < 0.05) x.set(0, 0, 1).addScaledVector(y, -y.z); x.normalize();
  o.position.copy(a); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
