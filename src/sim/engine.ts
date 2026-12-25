import { CAR, ENGINE, FIRING_ORDER } from '../content/engineData';
import type { Bench } from './bench';
import type { Go, Kind, Part, PartSpec } from './parts';

export type EngineGo = Extract<Go, { kind: 'engine' }>;
/** What can be fitted to one cylinder, and the head gasket that seals them all. */
export type EngineSpare = 'plug' | 'coil' | 'injector' | 'gasket';
export const isEngine = (p: { spec: PartSpec }) => p.spec.kind === 'engine4' || p.spec.kind === 'engine8';
export const cylindersOf = (kind: Kind) => (kind === 'engine8' ? 8 : 4);
export const engineOf = (b: Bench): Part | undefined => b.parts.find(isEngine);
export const newEngine = (kind: Kind): EngineGo => { const n = cylindersOf(kind), all = <T>(x: T) => Array.from({ length: n }, () => x); return { kind: 'engine', rpm: 0, angle: 0, cranking: false, fires: all(false), heat: all(ENGINE.room), bar: all(0), rest: 99 }; };

/** Takes the damage away that a new part cures. Set on the wrong cylinder it cures nothing. */
export const mend = (bad: string[], spare: EngineSpare, cyl = 0) => bad.filter((b) => (spare === 'gasket' ? !b.startsWith('gasket') : b !== `${spare}${cyl}`));
const leaks = (p: Part, cyl: number) => !!p.bad?.some((b) => b === `gasket${cyl}` || b === `gasket${cyl - 1}`);
/** bar a cylinder can squeeze together. gasketN is blown between cylinders N and N + 1. */
export const compression = (p: Part, cyl: number) => (leaks(p, cyl) ? ENGINE.gasketBar + (cyl % 2) * 0.3 : ENGINE.bar + ENGINE.spread[(cyl - 1) % 4]) - Math.abs(p.set ?? 0) * ENGINE.toothBar * (leaks(p, cyl) ? 0.3 : 1);
export const teethText = (set: number) => (set ? `${Math.abs(set)} ${Math.abs(set) === 1 ? 'tooth' : 'teeth'} ${set < 0 ? 'late' : 'early'}` : 'in line');

/** The colour of a plug, which is a short letter from the cylinder. */
export function lookAtPlug(p: Part, cyl: number): string {
  const bad = (what: string) => !!p.bad?.includes(`${what}${cyl}`), n = `Plug ${cyl}`;
  if (bad('injector')) return `${n} is clean and bone dry. No petrol has ever been here.`;
  if (bad('coil') || bad('plug')) return `${n} is black, and wet with petrol. The petrol came, and nobody lit it.`;
  if (leaks(p, cyl)) return `${n} is washed white, as if by steam. Something is getting in there that is not petrol.`;
  if (p.set) return `${n} is a little sooty. So are its neighbours.`;
  return `${n} is dry and light brown, like a good biscuit. That cylinder is happy.`;
}

/** Whether a tower of the distributor reaches the plug that is due when it fires. */
function ledTo(b: Bench, engine: Part): (cyl: number) => boolean {
  const d = b.parts.find((p) => p.spec.kind === 'distributor');
  if (!d || b.between(`${d.id}.15`, `${engine.id}.31`) < CAR.minVolts) return () => false;
  return (cyl) => { const tower = `${d.id}.h${FIRING_ORDER.indexOf(cyl) + 1}`, plug = `${engine.id}.p${cyl}`; return b.wires.some((w) => !w.broken && ((w.a === tower && w.b === plug) || (w.b === tower && w.a === plug))); };
}

/** Turns the engine on by one step. Returns whether anything changed that the circuit has to know about. */
export function stepEngine(b: Bench, dt: number): boolean {
  const p = engineOf(b);
  if (!p || p.go?.kind !== 'engine') return false;
  const go = p.go, n = go.fires.length, volts = (pin: string) => b.between(`${p.id}.${pin}`, `${p.id}.31`), off = p.off ?? [], set = p.set ?? 0;
  const pull = volts('50') > (go.cranking ? CAR.solenoidDrop : CAR.solenoidPull), cranking = pull && go.rpm < ENGINE.lockoutRpm;
  const awake = volts('15') >= CAR.minVolts && volts('P') >= CAR.minVolts, lit = n === 8 ? ledTo(b, p) : () => true;
  const good = (cyl: number) => awake && !off.includes(cyl) && lit(cyl) && !['coil', 'plug', 'injector'].some((x) => p.bad?.includes(x + cyl)) && compression(p, cyl) >= ENGINE.fireBar;
  const fires = go.fires.map((_, i) => go.rpm > ENGINE.catchRpm && good(i + 1)), burning = fires.filter(Boolean).length;
  // The idle valve gives the others more to do, and that only goes so far.
  const idle = ENGINE.idle[n], alone = burning ? idle * (1 - ENGINE.droop * (n / burning - 1)) - Math.abs(set) * ENGINE.toothRpm : 0;
  const own = alone > idle * (ENGINE.stallShare - 0.02) ? alone : 0, turned = cranking ? Math.max(0, volts('30')) * ENGINE.crankPerVolt : 0;
  const want = Math.max(own, turned), rpm = want < 1 && go.rpm < 3 ? 0 : go.rpm + (want - go.rpm) * (1 - Math.exp(-dt / (want === own && own ? 0.4 : turned ? 0.12 : 0.35)));
  const heat = go.heat.map((t, i) => t + ((fires[i] ? ENGINE.hot : rpm > 300 ? ENGINE.idleHeat : ENGINE.room) - t) * (1 - Math.exp(-dt / (rpm > 100 ? ENGINE.heatSeconds : 60))));
  // A compression gauge keeps the highest squeeze it has felt, for half a minute here, and starts again when the starter does.
  const rest = rpm > 60 ? 0 : go.rest + dt, kept = (cranking && !go.cranking && go.rpm < 60) || rest > ENGINE.keepSeconds ? 0 : 1;
  const bar = go.bar.map((v, i) => Math.max(rpm > 60 ? compression(p, i + 1) * Math.min(1, rpm / 170) : 0, v * kept));
  const charging = go.rpm > CAR.generator.fromRpm, changed = cranking !== go.cranking || charging !== rpm > CAR.generator.fromRpm;
  p.go = { ...go, rpm, angle: (go.angle + (rpm * Math.PI * dt) / 30) % (Math.PI * 4), cranking, fires, heat, bar, rest };
  if (n === 4) bar.forEach((v, i) => b.air.set(`${p.id}.z${i + 1}`, v < 0.05 ? 0 : v));
  return changed;
}
