import { MACHINES, TENSION, type MachineData } from '../content/machines';
import { MOTOR } from '../content/partsData';

/** How a machine is set up. Replaced as a whole on every change, so undo can keep the old one. */
export interface Fit { gears?: [number, number]; tension?: number; kg?: number; bearing?: 'good' | 'worn'; jam?: boolean }
/** Where it is right now. omega and out in rad/s, angles in rad, height 0 to 1. */
export interface Run { omega: number; out: number; angle: number; outAngle: number; height: number; slipping: boolean }

export const newFit = (m: MachineData): Fit => ({ gears: m.gears, tension: m.belt && TENSION.good, kg: m.hoist?.kg, bearing: 'good', jam: false });
export const newRun = (): Run => ({ omega: 0, out: 0, angle: 0, outAngle: 0, height: 0, slipping: false });
/** What setting a spare down on a machine changes, or null if it does not go there. */
export function fitFor(machine: string, fit: Fit, spare: { kind: 'gear'; teeth: number } | { kind: 'weight'; kg: number } | { kind: 'bearing' }): Fit | null {
  const m = MACHINES[machine];
  if (spare.kind === 'gear') return m.gears && fit.gears ? { gears: spare.teeth <= 20 ? [spare.teeth, fit.gears[1]] : [fit.gears[0], spare.teeth] } : null;
  if (spare.kind === 'weight') return m.hoist ? { kg: spare.kg } : null;
  return m.bearing[0] > 0 ? { bearing: 'good' } : null;
}
/** Turns of the motor for one turn of the output. */
export const reduction = (m: MachineData, fit: Fit) => m.ratio * (fit.gears ? fit.gears[1] / fit.gears[0] : 1);
/** N m of friction in the output bearing. */
export const bearingDrag = (m: MachineData, fit: Fit) => m.bearing[fit.bearing === 'worn' ? 1 : 0] + ((fit.tension ?? 0) >= TENSION.tight ? m.tight ?? 0 : 0);
export const atEnd = (m: MachineData, run: Run, way: number) => !!m.hoist && (way > 0 ? run.height >= 1 : run.height <= 0);

const LOCKED = 1e9;
/** One body, one step: push, then friction, which can stop it but never turn it round. */
function move(w: number, inertia: number, push: number, friction: number, damping: number, dt: number) {
  const mass = inertia + dt * damping, free = w + (dt * push) / mass, bite = (dt * friction) / mass;
  return Math.abs(free) <= bite ? 0 : free - Math.sign(free) * bite;
}

/**
 * Moves a machine on by dt. torque is what the current makes in the motor right now, damping how much
 * of it is lost per rad/s gained (back-EMF), powered whether any current flows (a hoist brakes without it).
 * Everything is counted at the motor shaft. Two bodies, motor and load, joined by gears or by a belt that can slip.
 */
export function stepMachine(machine: string, fit: Fit, run: Run, torque: number, damping: number, powered: boolean, dt: number): Run {
  const m = MACHINES[machine], n = reduction(m, fit), rotor = m.rotor ?? MOTOR, a = rotor.inertia, b = m.inertiaOut / n ** 2;
  const frA = rotor.friction + rotor.drag * Math.abs(run.omega);
  const frB = fit.jam || (m.hoist && !powered) ? LOCKED : (bearingDrag(m, fit) + (m.drag ?? 0) + (m.fan ?? 0) * run.out ** 2) / (n * m.efficiency);
  const pull = m.hoist ? ((fit.kg ?? 0) * 9.81 * m.hoist.radius) / (n * m.efficiency) : 0;
  const grip = m.belt ? m.belt[fit.tension ?? TENSION.good] : Infinity;
  let wa = run.omega, wb = run.out * n, slipping = run.slipping;

  if (!slipping) {
    const w = move((a * wa + b * wb) / (a + b), a + b, torque - pull, frA + frB, damping, dt);
    // What the belt has to pass on for both to stay together.
    const needed = w === 0 ? Math.max(0, Math.abs(torque) - frA) : Math.abs((b * (w - wb)) / dt + pull + Math.sign(w) * frB);
    if (needed > grip) slipping = true; else wa = wb = w;
  }
  if (slipping) {
    const way = Math.sign(wa - wb || torque);
    wa = move(wa, a, torque - way * grip, frA, damping, dt);
    wb = move(wb, b, way * grip - pull, frB, 0, dt);
    if ((wa - wb) * way <= 0) { slipping = false; wa = wb = (a * wa + b * wb) / (a + b); }
  }

  let out = wb / n, height = run.height;
  if (m.hoist) {
    height += (out * m.hoist.radius * dt) / m.hoist.travel;
    if (height >= 1 || height <= 0) { height = Math.max(0, Math.min(1, height)); if (out * (height - 0.5) > 0) { out = 0; wa = 0; } }
  }
  return { omega: wa, out, angle: run.angle + wa * dt, outAngle: run.outAngle + out * dt, height, slipping };
}
export const rpm = (radPerSecond: number) => (radPerSecond * 60) / (2 * Math.PI);
