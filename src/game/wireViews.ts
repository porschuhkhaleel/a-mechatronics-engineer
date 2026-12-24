import * as THREE from 'three';
import type { WireColour } from '../sim/bench';
import { CLIP_TAIL, Rope, WIRE_HEX, clipModel } from '../render/ropes';
import { ease, setHot } from '../render/sculpt';

const dir = new THREE.Vector3();

/** A clip lead on screen: a rope with a crocodile clip on each end. */
export class LeadView {
  rope: Rope;
  private clips: [THREE.Mesh, THREE.Mesh];
  private tails = [new THREE.Vector3(), new THREE.Vector3()] as const;
  private squash = [1, 1];
  private hot = false;

  constructor(private scene: THREE.Object3D, public colour: WireColour, a: THREE.Vector3, b: THREE.Vector3, bow: number) {
    this.clips = [clipModel(WIRE_HEX[colour]), clipModel(WIRE_HEX[colour])];
    this.rope = new Rope(a, b, 0.07, WIRE_HEX[colour], 0.55, bow);
    scene.add(...this.clips, this.rope.mesh);
    this.aim(a, b, 0, 0);
  }

  /** Squeezes a clip so it visibly bites when it lands. */
  bite(end: 0 | 1) { this.squash[end] = 1.75; }

  recolour(colour: WireColour) {
    if (colour === this.colour) return;
    this.colour = colour;
    for (const [i, old] of this.clips.entries()) {
      const next = clipModel(WIRE_HEX[colour]);
      next.position.copy(old.position); next.rotation.copy(old.rotation);
      old.removeFromParent();
      this.scene.add(next);
      this.clips[i] = next;
    }
    this.rope.setColour(WIRE_HEX[colour]);
    this.hot = false;
  }
  setHot(hot: boolean) {
    if (hot === this.hot) return;
    this.hot = hot;
    this.rope.setHot(hot);
    for (const c of this.clips) setHot(c, hot);
  }

  private aim(a: THREE.Vector3, b: THREE.Vector3, fanA: number, fanB: number) {
    const flat = Math.atan2(b.x - a.x, b.z - a.z);
    for (const [i, at, yaw] of [[0, a, flat + fanA], [1, b, flat + Math.PI + fanB]] as const) {
      const clip = this.clips[i];
      clip.position.copy(at);
      clip.rotation.set(-0.42, yaw, 0, 'YXZ');
      clip.scale.set(this.squash[i], 2 - this.squash[i], 1);
      dir.set(0, 0, CLIP_TAIL).applyEuler(clip.rotation);
      this.tails[i].copy(at).add(dir);
    }
  }

  update(dt: number, a: THREE.Vector3, b: THREE.Vector3, fanA = 0, fanB = 0) {
    this.squash = this.squash.map((s) => ease(s, 1, 14, dt));
    this.aim(a, b, fanA, fanB);
    this.rope.update(dt, this.tails[0], this.tails[1]);
  }

  /** Every point worth testing against the cursor. */
  get points() { return this.rope.points; }

  dispose() { this.rope.dispose(); for (const c of this.clips) c.removeFromParent(); }
}
