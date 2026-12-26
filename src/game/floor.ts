import * as THREE from 'three';
import { AIR_PLATE, FLOOR, PLATE, placeFor, regionAt, viewpoints, type Bounds, type PlaceId, type Viewpoint } from '../content/viewpoints';
import type { Antar } from '../render/antar';
import type { Mozi } from '../render/cat';
import { Hall } from '../render/hall';
import { Harbour } from '../render/harbour';
import type { MeterView } from '../render/meterView';
import type { Room } from '../render/room';
import { ease } from '../render/sculpt';
import { site as where } from '../render/site';
import type { Stage } from '../render/stage';
import type { PartPlan } from '../sim/layout';

const HALF: [number, number, number] = [-Math.PI / 2, 0, 0], TALL = 1.35;
/** Where the boss stands, by place: to the right, out of the wall, and how far down. */
/** Beside an engine you stand further back, so whoever is boss does too. */
const AT_ENGINE: [number, number, number] = [37.6, 12.45, 2.7];
const BOSS: Partial<Record<PlaceId, [number, number, number]>> = { panel: [21.6, 12.45, 1.9], motor: [20.57, 12.45, 8.4], drive: [20.97, 12.45, 6.4], air: [57.77, 12.45, 1.9] }, AT_CABINET: [number, number, number] = [18.57, 12.45, 1.9];
/** Mozi has the warm top of the cabinet to herself, with her jar: how far to move them from where they are at a desk. */
const CAT = -2.9, JAR = -3.2;
const ON_TOP = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)).setPosition(0, 3.7, PLATE.minZ - 0.32);
/** Degrees the desk is stood up by. */
const STOOD = 1.05;

/**
 * The factory around the cabinet, and where you stand in it. At a desk all of this is still there but does nothing:
 * the meter and Mozi hang on groups that then stay where they are.
 */
export class Floor {
  open = false;
  place: PlaceId = 'hall';
  views: Viewpoint[] = [];
  /** A van stands here instead of a machine. */
  garage = false;
  /** Carries Mozi, the meter, and whoever is boss. */
  readonly shelf = new THREE.Group();
  readonly cart = new THREE.Group();
  readonly rig = new THREE.Group();
  readonly seat = new THREE.Group();
  private jar = new THREE.Group();
  private clock = 0;
  private hall: Hall | null = null;
  private halls: Partial<Record<'hall' | 'harbour', Hall>> = {};
  /** The time is up, and whoever was waiting outside has gone. */
  gone = false;

  constructor(private stage: Stage, private room: Room, private meter: MeterView, private mozi: Mozi, private antar: Antar, private inBag: (index: number, out: THREE.Vector3) => THREE.Vector3) {
    this.shelf.matrixAutoUpdate = this.cart.matrixAutoUpdate = false;
    this.seat.add(mozi.group); this.jar.add(mozi.jar);
    this.shelf.add(room.rack, this.seat, this.jar, antar.group); this.cart.add(meter.group);
    stage.scene.add(this.shelf, this.cart, this.rig);
  }

  get view(): Viewpoint { return this.views.find((v) => v.id === this.place) ?? this.views[0]; }
  /** Looking at the whole hall: nothing is within reach. */
  get far() { return this.open && this.place === 'hall'; }

  enter(parts: PartPlan[], site: 'hall' | 'harbour' = 'hall') {
    const placed = parts.map((p) => ({ spec: p.spec, x: p.x ?? NaN, z: p.z ?? NaN }));
    let next = this.halls[site];
    if (!next) { next = this.halls[site] = new (site === 'harbour' ? Harbour : Hall)(this.stage.shadow.target.texture); this.stage.scene.add(next.group); this.cart.add(next.cart); }
    if (this.hall && this.hall !== next) this.hall.group.visible = this.hall.cart.visible = false;
    this.hall = next; this.stage.mood(site === 'harbour' ? 'night' : 'warm');
    where.wall = this.open = true;
    this.views = viewpoints(placed);
    const engine = placed.find((p) => p.spec.kind === 'engine4' || p.spec.kind === 'engine8');
    this.hall.furnish(placed.some((p) => p.spec.kind === 'press' || p.spec.kind === 'air'), placed.some((p) => p.spec.kind === 'motor3'), engine ? { lorry: engine.spec.kind === 'engine8', beside: regionAt(placed.find((p) => p.spec.kind === 'switch')?.x ?? 0) === 'machine' } : null);
    this.garage = !!engine;
    this.stage.shadeless.splice(0, 99, this.shelf, this.cart, this.rig);
    this.seat.position.x = CAT; this.jar.position.x = JAR; this.antar.stand('cabinet'); this.room.rack.visible = false; // the parts are in your bag
    this.rig.rotation.set(...HALF); this.rig.scale.setScalar(TALL);
    this.go('hall'); this.rig.position.set(...(BOSS[this.place] ?? AT_CABINET));
    this.show();
  }
  leave() {
    if (!this.open) return;
    where.wall = this.open = false; this.stage.mood('warm'); this.views = []; this.place = 'hall';
    this.stage.stand(null); this.stage.shadeless.length = 0;
    this.seat.position.x = this.jar.position.x = 0; this.antar.stand('desk'); this.room.rack.visible = true;
    this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0); this.rig.scale.setScalar(1);
    this.show(); this.follow(0);
  }
  private show() {
    const { hall } = this;
    if (hall) hall.group.visible = hall.cart.visible = this.open;
    this.meter.shown3d = !this.far;
    this.cart.visible = !this.far;
  }
  go(id: PlaceId) {
    if (!this.open || !this.views.some((v) => v.id === id)) return;
    this.place = id;
    this.stage.stand(this.view, this.views.find((v) => v.id === 'panel')!);
    this.show();
  }
  /** Where to stand to reach something. */
  placeOf(x: number, kind: string): PlaceId { const id = placeFor(x, kind, this.place); return this.views.some((v) => v.id === id) ? id : 'hall'; }

  /** What can be reached from here, for the cursor and for putting things down. */
  get reach(): Bounds {
    const region = this.far ? null : regionAt(this.view.at[0]);
    return region === 'panel' ? { ...PLATE, minZ: -8.5 } : region === 'air' ? { minX: AIR_PLATE.minX, maxX: 49, minZ: -8, maxZ: FLOOR } : region ? { minX: 9.6, maxX: 33.4, minZ: -6, maxZ: FLOOR } : { minX: -14, maxX: 52, minZ: -8, maxZ: FLOOR };
  }
  /** Where a part may be screwed on. */
  get plate(): Bounds { return regionAt(this.view.at[0]) === 'air' ? AIR_PLATE : PLATE; }

  /** Brings everything along that travels with you. After the camera has moved. */
  follow(dt: number) {
    const { stage, shelf, cart, rig } = this;
    if (this.open) shelf.matrix.copy(ON_TOP); else shelf.matrix.identity(); cart.matrix.copy(stage.kit); this.meter.frame.copy(stage.kit);
    this.meter.stood = this.open ? STOOD : 0; this.meter.size = stage.size;
    for (const g of [shelf, cart]) { g.matrixWorldNeedsUpdate = true; if (!dt) g.updateMatrixWorld(true); }
    if (!this.open) return;
    this.hall!.update(dt, this.clock += dt, this.gone, stage.calm);
    const at = this.garage && this.place === 'motor' ? AT_ENGINE : BOSS[this.place] ?? AT_CABINET;
    rig.position.set(ease(rig.position.x, at[0], 6, dt), ease(rig.position.y, at[1], 6, dt), ease(rig.position.z, at[2], 6, dt));
    rig.updateMatrixWorld();
  }
  /** Moves a point beside Mozi, given as if she sat at the desk, to where it is. */
  besideMozi(p: THREE.Vector3) { return this.seat.localToWorld(p.add(this.mozi.group.position)); }
  /** Above a drawer; in the factory the parts are in your bag, so there it is wherever the bag shows it. */
  drawer(index: number, y: number, out = new THREE.Vector3()) {
    if (this.open) return this.inBag(index, out);
    const { position: p } = this.room.bins[index].group; return this.room.rack.localToWorld(out.set(p.x, y, p.z));
  }
}
