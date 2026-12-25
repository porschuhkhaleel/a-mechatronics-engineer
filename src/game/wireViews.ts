import * as THREE from 'three';
import type { WireColour } from '../sim/bench';
import { isHole } from '../sim/board';
import { AIR_PLATE, PLATE, regionAt } from '../content/viewpoints';
import { solidMaterial } from '../render/look';
import { dress, plainAttributes } from '../render/sculpt';
import { CLIP_TAIL, PIN_TAIL, PLUG_TAIL, Rope, WIRE_HEX, clipModel, pinModel, plugModel } from '../render/ropes';
import { ease, setHot } from '../render/sculpt';

const dir = new THREE.Vector3();
export type End = 'clip' | 'pin' | 'plug';
/** A crocodile clip for a metal loop, a jumper pin for a breadboard hole, a plug for an air port. */
export const endFor = (terminal: string, air = false): End => (air ? 'plug' : isHole(terminal) ? 'pin' : 'clip');
const MODELS = { clip: clipModel, pin: pinModel, plug: plugModel }, TAILS = { clip: CLIP_TAIL, pin: PIN_TAIL, plug: PLUG_TAIL };

/** What the game needs from a lead, however it is laid. */
export interface Lead {
  colour: WireColour;
  /** Every point worth testing against the cursor. */
  readonly points: THREE.Vector3[];
  readonly ends: [End, End];
  bite(end: 0 | 1): void; recolour(colour: WireColour): void; setHot(hot: boolean): void;
  update(dt: number, a: THREE.Vector3, b: THREE.Vector3, fanA?: number, fanB?: number): void;
  dispose(): void;
}

/** Whether a cable goes from the cabinet to a machine, or between machines, and is laid in trunking on the way. */
export const inTrunking = (a: THREE.Vector3, b: THREE.Vector3) => regionAt(a.x) !== regionAt(b.x) || (regionAt(a.x) === 'machine' && Math.abs(a.x - b.x) > 9);

/** Where a cable leaves sight: the trunking at the edge of the plate, or the gland of the machine. */
function gland(at: THREE.Vector3, other: THREE.Vector3, lane: number): THREE.Vector3[] {
  const region = regionAt(at.x), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (region === 'machine') return [v(at.x - 0.25, at.y + 0.1, at.z + 0.34), v(at.x - 0.4, at.y - 0.75, at.z + 0.5)]; // into the terminal box
  const plate = region === 'panel' ? PLATE : AIR_PLATE;
  if (region === 'air' && at.x > plate.maxX) return [v(at.x - 0.55, at.y - 0.1, at.z + 0.05), v(at.x - 0.95, 0.1, at.z + 0.1)]; // the press has its own box
  const edge = other.x > at.x ? plate.maxX - 0.5 : plate.minX + 0.45, y = 0.12 + lane * 0.05, down = at.z + (at.z > plate.maxZ - 2 ? -0.1 : 0.5) + lane * 0.12;
  return [v(at.x + (edge - at.x) * 0.12, y + 0.25, at.z + (down - at.z) * 0.7), v(at.x + (edge - at.x) * 0.3, y, down), v(edge, y, down), v(edge, -0.2, down)];
}
const STUB = 14;

/** A cable to another part of the factory: seen at both ends, and in the trunking between them. */
export class DuctView implements Lead {
  private models: [THREE.Mesh, THREE.Mesh];
  private tubes: [THREE.Mesh, THREE.Mesh];
  private paths: [THREE.Vector3[], THREE.Vector3[]] = [[], []];
  private was = [new THREE.Vector3(Infinity), new THREE.Vector3(Infinity)];
  private squash = [1, 1];
  private hot = false;

  constructor(private scene: THREE.Object3D, public colour: WireColour, a: THREE.Vector3, b: THREE.Vector3, private lane: number, readonly ends: [End, End], private thick = 1) {
    this.models = [this.model(0), this.model(1)];
    const tube = () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), solidMaterial({ vertexColors: false, color: WIRE_HEX[colour] })); m.frustumCulled = false; dress(m); return m; };
    this.tubes = [tube(), tube()];
    scene.add(...this.models, ...this.tubes);
    this.update(0, a, b);
  }
  private model(end: 0 | 1) { return MODELS[this.ends[end]](WIRE_HEX[this.colour]); }
  get points() { return [...this.paths[0], ...this.paths[1]]; }
  bite(end: 0 | 1) { this.squash[end] = 1.75; }
  recolour(colour: WireColour) {
    if (colour === this.colour) return;
    this.colour = colour;
    for (const end of [0, 1] as const) {
      const old = this.models[end], next = this.model(end);
      next.position.copy(old.position); next.rotation.copy(old.rotation); old.removeFromParent(); this.scene.add(next); this.models[end] = next;
      (this.tubes[end].material as THREE.MeshPhongMaterial).color.set(WIRE_HEX[colour]);
    }
    this.hot = false;
  }
  setHot(hot: boolean) { if (hot !== this.hot) { this.hot = hot; for (const m of [...this.models, ...this.tubes]) setHot(m, hot); } }

  update(dt: number, a: THREE.Vector3, b: THREE.Vector3) {
    for (const i of [0, 1] as const) {
      const at = i ? b : a, m = this.models[i];
      this.squash[i] = ease(this.squash[i], 1, 14, dt); m.scale.set(this.squash[i], 2 - this.squash[i], 1);
      if (this.was[i].equals(at)) continue;
      this.was[i].copy(at);
      const way = gland(at, i ? a : b, this.lane), pin = this.ends[i] !== 'clip';
      m.position.copy(at); m.rotation.set(pin ? 0.16 : -0.42, Math.atan2(way[0].x - at.x, way[0].z - at.z), 0, 'YXZ');
      const from = new THREE.Vector3(0, pin ? TAILS[this.ends[i]] : 0, pin ? 0 : CLIP_TAIL).applyEuler(m.rotation).add(at);
      const curve = new THREE.CatmullRomCurve3([from, ...way], false, 'centripetal'), geo = new THREE.TubeGeometry(curve, STUB * 2, (this.ends[i] === 'plug' ? 0.085 : 0.07) * this.thick, 6);
      geo.setAttribute('smoothNormal', geo.attributes.normal); plainAttributes(geo, 'rubber');
      this.tubes[i].geometry.dispose(); this.tubes[i].geometry = geo; for (const c of this.tubes[i].children) (c as THREE.Mesh).geometry = geo; // its outline
      this.paths[i] = curve.getPoints(STUB - 1).filter((p) => p.y > 0);
      if (i) this.paths[1].reverse();
    }
  }
  dispose() { for (const m of this.tubes) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } for (const m of this.models) m.removeFromParent(); }
}

/** A lead on screen: a rope with a clip or a pin on each end. */
export class LeadView implements Lead {
  rope: Rope;
  private models: [THREE.Mesh, THREE.Mesh];
  private tails = [new THREE.Vector3(), new THREE.Vector3()] as const;
  private squash = [1, 1];
  private hot = false;

  constructor(private scene: THREE.Object3D, public colour: WireColour, a: THREE.Vector3, b: THREE.Vector3, bow: number, readonly ends: [End, End] = ['clip', 'clip'], thick = 1) {
    this.models = [this.model(0), this.model(1)];
    // Jumper wires are thinner and stiffer than clip leads, and must not bury the board.
    const jumper = ends[0] === 'pin' && ends[1] === 'pin';
    this.rope = new Rope(a, b, jumper ? 0.05 : (ends[0] === 'plug' ? 0.085 : 0.07) * thick, WIRE_HEX[colour], jumper ? 0.12 : 0.45, jumper ? bow * 0.3 : bow);
    scene.add(...this.models, this.rope.mesh);
    this.aim(a, b, 0, 0);
  }
  private model(end: 0 | 1) { return MODELS[this.ends[end]](WIRE_HEX[this.colour]); }

  /** Squeezes an end so it visibly bites when it lands. */
  bite(end: 0 | 1) { this.squash[end] = 1.75; }

  recolour(colour: WireColour) {
    if (colour === this.colour) return;
    this.colour = colour;
    for (const end of [0, 1] as const) {
      const old = this.models[end], next = this.model(end);
      next.position.copy(old.position); next.rotation.copy(old.rotation);
      old.removeFromParent();
      this.scene.add(next);
      this.models[end] = next;
    }
    this.rope.setColour(WIRE_HEX[colour]);
    this.hot = false;
  }
  setHot(hot: boolean) {
    if (hot === this.hot) return;
    this.hot = hot;
    this.rope.setHot(hot);
    for (const c of this.models) setHot(c, hot);
  }

  private aim(a: THREE.Vector3, b: THREE.Vector3, fanA: number, fanB: number) {
    const flat = Math.atan2(b.x - a.x, b.z - a.z);
    for (const [i, at, yaw] of [[0, a, flat + fanA], [1, b, flat + Math.PI + fanB]] as const) {
      const m = this.models[i], pin = this.ends[i] !== 'clip';
      m.position.copy(at);
      // A pin stands up and leans a little towards where its wire is going.
      m.rotation.set(pin ? 0.16 : -0.42, yaw, 0, 'YXZ');
      m.scale.set(this.squash[i], 2 - this.squash[i], pin ? this.squash[i] : 1);
      dir.set(0, pin ? TAILS[this.ends[i]] : 0, pin ? 0 : CLIP_TAIL).applyEuler(m.rotation);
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

  dispose() { this.rope.dispose(); for (const c of this.models) c.removeFromParent(); }
}
