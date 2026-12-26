import { CONTACTOR, FUSES3, GRID, ISOLATOR, MOTOR3, OVERLOAD, PRESS, TOO_MUCH } from '../content/plantData';
import { SENSOR } from '../content/labData';
import type { Rod } from './air';
import type { Bench, FailureEvent } from './bench';
import type { Go, Kind, Part, PartSpec } from './parts';
import { feeds, type AcElement } from './threePhase';

/** What carries the 400 V. Their numbers are AC, and their hidden damage works pole by pole. */
export const POWER: Kind[] = ['grid', 'isolator', 'fuses', 'contactor', 'overload', 'motor3'];
export const isPower = (p: { spec: PartSpec }) => POWER.includes(p.spec.kind);
/** Jobs with a supply of their own and a test run: the control lab, the factory, and the engines. */
export const isLab = (parts: readonly { spec: PartSpec }[]) => parts.some((p) => p.spec.kind === 'psu' || p.spec.kind === 'accu');
/** The switch that makes the whole job dead: a toggle on the desk, the isolator in the factory. */
export const isMain = (p: { spec: PartSpec }) => p.spec.kind === 'switch' || p.spec.kind === 'isolator';
export const mainOn = (b: Bench) => b.parts.some((p) => isMain(p) && p.closed);
/** Turns every main switch, padlock or not. For looking ahead; a hand has to take the lock off first. */
export function mainPower(b: Bench, on: boolean) { for (const p of b.parts) if (isMain(p)) { if (on && p.locked) b.setLock(p.id, false); b.setSwitch(p.id, on); } }

export interface Link { id: string; a: string; b: string; ohms: number }
const POLES: [string, string][] = [['1', '2'], ['3', '4'], ['5', '6']];
export const PHASE_PINS: Partial<Record<Kind, [string, string][]>> = { isolator: [['L1', 'T1'], ['L2', 'T2'], ['L3', 'T3']], fuses: POLES, contactor: POLES, overload: POLES };

/** Every closed piece of metal inside a part of the cabinet, by pin. The same for a beeper and for 400 V. */
export function contacts(p: Part): Link[] {
  const { id } = p, link = (name: string, a: string, b: string, ohms: number): Link => ({ id: `${id}:${name}`, a, b, ohms });
  const poles = (ohms: number) => PHASE_PINS[p.spec.kind]!.flatMap(([a, b], i) => (p.blown?.[i] ? [] : [link(String(i), a, b, ohms)]));
  switch (p.spec.kind) {
    case 'grid': return [link('pe', 'N', 'PE', 0.02)];
    case 'isolator': return p.closed ? poles(ISOLATOR.ohms) : [];
    case 'fuses': return poles(FUSES3.ohms);
    case 'contactor': return [...(p.closed ? [...poles(CONTACTOR.poleOhms), link('no', '13', '14', CONTACTOR.auxOhms)] : [link('nc', '21', '22', CONTACTOR.auxOhms)])];
    case 'overload': return [...poles(OVERLOAD.ohms), p.tripped ? link('no', '97', '98', CONTACTOR.auxOhms) : p.dead === '95' ? null : link('nc', '95', '96', CONTACTOR.auxOhms)].filter((l) => l !== null);
    case 'button': return p.fault !== 'open' && !!p.pressed !== !!p.spec.nc ? [link('', '1', '2', CONTACTOR.auxOhms)] : [];
    default: return [];
  }
}
/** What a coil, a winding or a sensor adds to the 24 V side. */
export function loads(p: Part): Link[] {
  if (p.failed) return [];
  const { id } = p;
  switch (p.spec.kind) {
    case 'contactor': return p.fault === 'open' ? [] : [{ id, a: 'A1', b: 'A2', ohms: CONTACTOR.coilOhms }];
    case 'motor3': return ['U', 'V', 'W'].map((a, i) => ({ id: `${id}:${i}`, a, b: 'star', ohms: MOTOR3.stator }));
    case 'press': return [{ id, a: '+', b: '-', ohms: SENSOR.supplyOhms }, ...['up', 'down'].flatMap((s, i) => (p.on?.[i] ? [{ id: `${id}:${s}`, a: '+', b: s, ohms: SENSOR.outOhms }] : []))];
    default: return [];
  }
}
/** The same part as the grid sees it. */
export function acElements(p: Part, node: (terminal: string) => string): AcElement[] {
  const at = (pin: string) => node(`${p.id}.${pin}`), out: AcElement[] = contacts(p).map((l) => ({ kind: 'link', id: l.id, a: at(l.a), b: at(l.b), ohms: l.ohms }));
  if (p.spec.kind === 'grid') out.push(...feeds(at('L1'), at('L2'), at('L3')).filter((_, i) => !p.blown?.[i])); // blown: nothing arrives on that phase
  if (p.spec.kind === 'motor3' && !p.failed) out.push({ kind: 'motor', id: p.id, u: at('U'), v: at('V'), w: at('W'), slip: 1 - (p.run?.omega ?? 0) / MOTOR3.syncRad });
  return out;
}

export const newPress = (): Extract<Go, { kind: 'press' }> => ({ kind: 'press', rod: { x: 0, v: 0, a: 0, b: 0 }, held: 0, lidded: 0, loose: 0 });
/** N against the piston, by where it is. */
export const lidForce = (x: number) => (x > PRESS.from ? (PRESS.newtons * Math.min(1, (x - PRESS.from) / 0.1)) : 0);
/** Counts what one more moment means for the lid. */
export function pressLid(go: Extract<Go, { kind: 'press' }>, rod: Rod, dt: number): Go {
  const next = { ...go, rod, held: rod.x > 0.985 ? go.held + dt : go.held };
  if (rod.x < 0.6 && go.held > 0) { if (go.held >= PRESS.hold) next.lidded++; else next.loose++; next.held = 0; }
  return next;
}

/** Contactors, overload relays and stray mains on 24 V parts. Runs once per step, after both circuits are solved. */
export function stepPlant(bench: Bench, dt: number): { changed: boolean; events: FailureEvent[] } {
  const events: FailureEvent[] = [], { parts } = bench;
  let changed = false;
  const grid = parts.find((p) => p.spec.kind === 'grid');
  for (const p of parts) {
    if (p.spec.kind === 'contactor') {
      const volts = p.failed || p.fault === 'open' ? 0 : Math.abs(bench.between(`${p.id}.A1`, `${p.id}.A2`));
      const closed = !!p.pressed || (p.fault === 'stuck' && p.closed) || volts > (p.closed ? CONTACTOR.dropVolts : CONTACTOR.pullVolts);
      if (closed !== p.closed) { p.closed = closed; changed = true; }
    }
    if (p.spec.kind === 'overload') {
      const amps = bench.state(p.id).amps, over = amps / (p.set ?? 2.6) - OVERLOAD.holds;
      p.strain = over > 0 && !p.tripped ? (p.strain ?? 0) + (over * dt) / OVERLOAD.seconds : (p.strain ?? 0) * Math.exp(-dt / OVERLOAD.coolSeconds);
      if (!p.tripped && p.strain >= 1) { p.tripped = true; p.strain = 1; changed = true; } else if (p.tripped && p.strain < OVERLOAD.resetAt) { p.tripped = false; changed = true; }
    }
    if (!grid || p.failed || !STRAY[p.spec.kind]) continue;
    const volts = Math.max(...STRAY[p.spec.kind]!.map((pin) => bench.acBetween(`${p.id}.${pin}`, `${grid.id}.PE`)));
    if (volts > TOO_MUCH) { p.failed = true; p.stress = 1; changed = true; events.push({ partId: p.id, what: p.spec, amps: 0, volts, watts: 0 }); }
  }
  return { changed, events };
}
/** Pins that are only made for 24 V. */
const STRAY: Partial<Record<Kind, string[]>> = {
  psu: ['+', '-'], contactor: ['A1', 'A2'], lamp: ['1', '2'], horn: ['+', '-'], valve: ['+', '-'], air: ['+', '-'], press: ['+', '-', 'up', 'down'], sensor: ['+', '-', 's'],
  plc: ['24V', '0V', 'I0', 'I1', 'I2', 'I3', 'I4', 'I5', 'Q0', 'Q1', 'Q2', 'Q3'],
};
export const PHASE_VOLTS = GRID.volts;
