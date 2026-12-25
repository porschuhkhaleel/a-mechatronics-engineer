import * as THREE from 'three';
import type { PartSpec } from '../sim/parts';
import { CAR_TERMINALS, type CarKind } from './carViews';
import { LAB_TERMINALS, type LabKind } from './labViews';
import { MOTOR_ENDS } from './machineView';
import { PLANT_TERMINALS, type PlantKind } from './plantViews';

/** Things made to stand on a bench are turned to face the room when they hang on a wall: tilt, distance from the wall, and how far down. */
export const HUNG: Partial<Record<PartSpec['kind'], { tilt: number; out: number; down: number }>> = {
  psu: { tilt: -Math.PI / 2, out: 0.7, down: 0.85 }, air: { tilt: -0.85, out: 0.95, down: 0.5 }, motor3: { tilt: -Math.PI / 2, out: 0, down: 0 }, accu: { tilt: -Math.PI / 2, out: 0.95, down: 1.1 },
};
/** Turns something from standing on the ground to hanging on the wall. */
export const hang = (kind: PartSpec['kind'], p: THREE.Vector3) => { const h = HUNG[kind]; return h ? p.applyAxisAngle(new THREE.Vector3(1, 0, 0), h.tilt).add(new THREE.Vector3(0, h.out, h.down)) : p; };
export const motorEnds = () => MOTOR_ENDS.map((p) => new THREE.Vector3(...p));
/** Where the terminals of a part in the factory are. */
export function partEnds(spec: PartSpec, x: number, z: number): THREE.Vector3[] {
  const own = spec.kind === 'motor3' ? motorEnds() : PLANT_TERMINALS[spec.kind as PlantKind] ?? CAR_TERMINALS[spec.kind as CarKind] ?? LAB_TERMINALS[spec.kind as LabKind] ?? [];
  return own.map((p) => hang(spec.kind, p.clone()).add(new THREE.Vector3(x, 0, z)));
}
