import * as THREE from 'three';
import { AIR_PLATE, FLOOR, PLATE, placeFor, regionAt, viewpoints, type Bounds, type PlaceId, type Viewpoint } from '../content/viewpoints';
import type { Mozi } from '../render/cat';
import { Hall } from '../render/hall';
import type { MeterView } from '../render/meterView';
import type { Room } from '../render/room';
import { ease } from '../render/sculpt';
import { site } from '../render/site';
import type { Stage } from '../render/stage';
import type { PartPlan } from '../sim/layout';

const HALF: [number, number, number] = [-Math.PI / 2, 0, 0], TALL = 1.35;
/** Where the boss stands, by place: to the right, out of the wall, and how far down. */
const BOSS: Partial<Record<PlaceId, [number, number, number]>> = { motor: [20.57, 12.45, 8.4], drive: [20.97, 12.45, 6.4], air: [57.77, 12.45, 1.9] }, AT_CABINET: [number, number, number] = [18.57, 12.45, 1.9];
/** The drawers move over to the left, and Mozi has the right end of the shelf with her jar. */
const RACK = -3.35, CAT = -3.7, JAR = -4.6;
/** Degrees the desk is stood up by. */
const STOOD = 1.05;

/**
 * The factory around the cabinet, and where you stand in it. At a desk all of this is still there but does nothing:
 * the drawers, the meter and Mozi hang on groups that then stay where they are.
 */
export class Floor {
  open = false;
  place: PlaceId = 'hall';
  views: Viewpoint[] = [];
  /** Carries the drawers and Mozi, the meter, and whoever is boss. */
  readonly shelf = new THREE.Group();
  readonly cart = new THREE.Group();
  readonly rig = new THREE.Group();
  readonly seat = new THREE.Group();
  private jar = new THREE.Group();
  private hall: Hall | null = null;

  constructor(private stage: Stage, private room: Room, private meter: MeterView, private mozi: Mozi) {
    this.shelf.matrixAutoUpdate = this.cart.matrixAutoUpdate = false;
    this.seat.add(mozi.group); this.jar.add(mozi.jar);
    this.shelf.add(room.rack, this.seat, this.jar); this.cart.add(meter.group);
    stage.scene.add(this.shelf, this.cart, this.rig);
  }

  get view(): Viewpoint { return this.views.find((v) => v.id === this.place) ?? this.views[0]; }
  /** Looking at the whole hall: nothing is within reach. */
  get far() { return this.open && this.place === 'hall'; }

  enter(parts: PartPlan[]) {
    const placed = parts.map((p) => ({ spec: p.spec, x: p.x ?? NaN, z: p.z ?? NaN }));
    if (!this.hall) { this.hall = new Hall(this.stage.shadow.target.texture); this.stage.scene.add(this.hall.group); this.shelf.add(this.hall.shelf); this.cart.add(this.hall.cart); }
    site.wall = this.open = true;
    this.views = viewpoints(placed);
    this.hall.furnish(placed.some((p) => p.spec.kind === 'press' || p.spec.kind === 'air'), placed.some((p) => p.spec.kind === 'motor3'));
    this.stage.shadeless.splice(0, 99, this.shelf, this.cart, this.rig);
    this.seat.position.x = CAT; this.jar.position.x = JAR; this.room.rack.position.x = RACK;
    this.rig.rotation.set(...HALF); this.rig.scale.setScalar(TALL);
    this.go('hall'); this.rig.position.set(...(BOSS[this.place] ?? AT_CABINET));
    this.show();
  }
  leave() {
    if (!this.open) return;
    site.wall = this.open = false; this.views = []; this.place = 'hall';
    this.stage.stand(null); this.stage.shadeless.length = 0;
    this.seat.position.x = this.jar.position.x = this.room.rack.position.x = 0;
    this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0); this.rig.scale.setScalar(1);
    this.show(); this.follow(0);
  }
  private show() {
    const { hall } = this;
    if (hall) hall.group.visible = hall.shelf.visible = hall.cart.visible = this.open;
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
    shelf.matrix.copy(stage.shelf); cart.matrix.copy(stage.kit); this.meter.frame.copy(stage.kit);
    this.meter.stood = this.open ? STOOD : 0; this.meter.size = stage.size;
    for (const g of [shelf, cart]) { g.matrixWorldNeedsUpdate = true; if (!dt) g.updateMatrixWorld(true); }
    if (!this.open) return;
    const at = BOSS[this.place] ?? AT_CABINET;
    rig.position.set(ease(rig.position.x, at[0], 6, dt), ease(rig.position.y, at[1], 6, dt), ease(rig.position.z, at[2], 6, dt));
    rig.updateMatrixWorld();
  }
  /** Moves a point beside Mozi, given as if she sat at the desk, to where it is. */
  besideMozi(p: THREE.Vector3) { return this.seat.localToWorld(p.add(this.mozi.group.position)); }
  /** The same for a point above a drawer. */
  drawer(index: number, y: number, out = new THREE.Vector3()) { const { position: p } = this.room.bins[index].group; return this.room.rack.localToWorld(out.set(p.x, y, p.z)); }
}
