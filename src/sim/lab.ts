import { AIR, BELT, COIL, CYLINDER, EGGS, GRIPPER, MIXER, PLC, PSU, SENSOR } from '../content/labData';
import { AirNet, hangRod, moveRod, newRod, type RodPorts } from './air';
import type { Bench, FailureEvent } from './bench';
import { newEngine } from './engine';
import { INPUT_PINS, OUTPUTS, bitOf, freshMemory, scan } from './plc';
import { lidForce, newPress, pressLid } from './plant';
import { SWITCHED, type Go, type Part, type PartSpec } from './parts';

const boxesAtStart = () => [0.1, 0.1 + BELT.gap, 0.1 + 2 * BELT.gap].filter((x) => x < BELT.length);
export function newGo(kind: PartSpec['kind']): Go | undefined {
  switch (kind) {
    case 'mixer': return { kind, speed: 0 };
    case 'belt': return { kind, speed: 0, boxes: boxesAtStart(), falling: [], crate: 0, crates: 0 };
    case 'cylinder': return { kind, rod: newRod(), arrived: 0, broken: false };
    case 'gantry': return { kind, x: newRod(), z: newRod(), grip: 0, gripBar: 0, tray: true, next: 0, held: false, slipping: 0, placed: 0, dropped: 0, crashed: false };
    case 'press': return newPress();
    case 'engine4': case 'engine8': return newEngine(kind);
    case 'air': return { kind, tank: AIR.stopBar, pumping: false, gauge: 0, flow: 0 };
  }
}
/** Knobs as they leave the shelf. */
const KNOB: Partial<Record<PartSpec['kind'], number>> = { pwm: 0, air: 2, cylinder: 1, overload: 2.6, engine4: 0 };
export function newLab(spec: PartSpec): Partial<Part> {
  const lab: Partial<Part> = {}, go = newGo(spec.kind), set = KNOB[spec.kind];
  if (go) lab.go = go;
  if (set !== undefined) lab.set = set;
  if (SWITCHED[spec.kind]) lab.on = SWITCHED[spec.kind]!.map(() => false);
  if (spec.kind === 'pwm') lab.drive = { volts: 0, amps: 0 };
  if (spec.kind === 'plc') lab.program = [];
  return lab;
}

/** Everything of the control lab that moves on by itself. Runs once per step, after the circuit is solved. */
export function stepLab(bench: Bench, dt: number): { changed: boolean; events: FailureEvent[] } {
  const events: FailureEvent[] = [], { parts } = bench;
  let changed = false;
  const volts = (p: Part, a: string, b: string) => bench.between(`${p.id}.${a}`, `${p.id}.${b}`);
  const turn = (p: Part, on: boolean[]) => { if (on.some((x, i) => x !== !!p.on?.[i])) { p.on = on; changed = true; } };
  const coil = (p: Part, i: number, v: number) => p.dead !== SWITCHED[p.spec.kind]![i] && p.fault !== 'stuck' && Math.abs(v) > (p.on?.[i] ? COIL.dropVolts : COIL.pullVolts);

  for (const p of parts) {
    switch (p.spec.kind) {
      case 'psu': {
        if (p.tripped) break;
        const load = bench.state(p.id), over = (load.amps / PSU.maxAmps) ** 2;
        p.strain = over > 1 ? (p.strain ?? 0) + ((over - 1) * dt) / PSU.tripSeconds : 0;
        if (p.strain >= 1) { p.tripped = true; changed = true; events.push({ partId: p.id, what: p.spec, ...load }); }
        break;
      }
      case 'sensor': turn(p, [!!p.near && !p.fault && volts(p, '+', '-') >= SENSOR.minVolts]); break;
      case 'pwm': {
        const now = { volts: Math.max(0, volts(p, '+', '-')), amps: Math.max(0, bench.pathAmps(`${p.id}:m`)) }, was = p.drive!;
        if (Math.abs(now.volts - was.volts) > 0.02 || Math.abs(now.amps - was.amps) > 0.005) { p.drive = now; changed = true; }
        break;
      }
      case 'plc': {
        if (volts(p, '24V', '0V') < PLC.minVolts) { p.memory = undefined; turn(p, OUTPUTS.map(() => false)); break; }
        const before = p.memory ?? freshMemory();
        const on = new Set(INPUT_PINS.filter((i) => volts(p, i, '0V') > (before.bits[bitOf(i)] ? PLC.inputOff : PLC.inputOn)).map(bitOf));
        const mem = scan(p.program ?? [], before, on, dt);
        p.memory = mem;
        turn(p, OUTPUTS.map((q) => !!mem.bits[q]));
        break;
      }
      case 'valve': turn(p, [coil(p, 0, volts(p, '+', '-'))]); break;
      case 'island': turn(p, SWITCHED.island!.map((y, i) => coil(p, i, volts(p, y, '0V')))); break;
      case 'mixer': { const go = p.go as Extract<Go, { kind: 'mixer' }>, want = Math.abs(volts(p, '+', '-')) / PSU.volts; p.go = { ...go, speed: go.speed + (want - go.speed) * (1 - Math.exp(-dt / MIXER.seconds)) }; break; }
      case 'belt': runBelt(p); break;
    }
  }
  if (parts.some((p) => p.spec.kind === 'air')) { const n = Math.max(1, Math.round(dt / 0.006)); for (let i = 0; i < n; i++) blow(bench, dt / n); }
  for (const p of parts) if (p.go?.kind === 'gantry') {
    const g = p.go, powered = volts(p, '+', '-') >= SENSOR.minVolts;
    turn(p, [g.x.x < 0.03, g.x.x > 0.97, g.z.x < 0.03, g.z.x > 0.97, g.tray].map((there, i) => there && powered && p.dead !== SWITCHED.gantry![i]));
  }
  for (const p of parts) if (p.go?.kind === 'press') { const { x } = p.go.rod, powered = volts(p, '+', '-') >= SENSOR.minVolts; turn(p, [x < 0.03, x > 0.97].map((there, i) => there && powered && p.dead !== SWITCHED.press![i])); }
  return { changed, events };

  function runBelt(p: Part) {
    const go = p.go as Extract<Go, { kind: 'belt' }>, want = Math.max(0, volts(p, '+', '-')) / PSU.volts;
    const speed = go.speed + (want - go.speed) * (1 - Math.exp(-dt / BELT.seconds)), move = speed < 0.01 ? 0 : speed * BELT.speed * dt;
    let boxes = go.boxes.map((x) => x + move), falling = go.falling.map((t) => t + dt), { crate, crates } = go;
    falling = [...falling, ...boxes.filter((x) => x >= BELT.length).map(() => 0)]; boxes = boxes.filter((x) => x < BELT.length);
    if (!boxes.length || Math.min(...boxes) >= BELT.gap) boxes = [...boxes, Math.min(...boxes, BELT.gap) - BELT.gap];
    crate += falling.filter((t) => t >= BELT.fall).length; falling = falling.filter((t) => t < BELT.fall);
    if (parts.some((b) => b.pressed && b.spec.kind === 'button' && b.spec.label === 'New crate') && crate) { crate = 0; crates++; }
    p.go = { ...go, speed, boxes, falling, crate, crates };
    turn(p, [falling.some((t) => t > BELT.fall * 0.25 && t < BELT.fall * 0.85) && !p.fault && volts(p, 'e+', 'e-') >= SENSOR.minVolts]);
  }
}

/** One small step of everything that runs on air. */
function blow(bench: Bench, dt: number) {
  const net = new AirNet(dt), { parts } = bench, at = (p: Part, pin: string) => `${p.id}.${pin}`;
  const rods: { p: Part; key: 'rod' | 'x' | 'z'; ports: RodPorts }[] = [];
  for (const p of parts) {
    const go = p.go;
    if (go?.kind === 'air') {
      // Without its 24 V the safety valve closes and lets the air out, so nothing can move.
      if (Math.abs(bench.between(at(p, '+'), at(p, '-'))) > COIL.pullVolts) net.supply(at(p, 'out'), Math.min(p.set ?? 0, go.tank)); else net.vent(at(p, 'out'), AIR.exhaust);
    }
    if (p.spec.kind === 'valve') net.valve52(at(p, 'P'), at(p, 'A'), at(p, 'B'), !!p.on?.[0]);
    if (p.spec.kind === 'island') {
      net.valve52(at(p, 'P'), at(p, 'A0'), at(p, 'B0'), !!p.on?.[0]); net.valve52(at(p, 'P'), at(p, 'A1'), at(p, 'B1'), !!p.on?.[1]);
      net.valve32(at(p, 'P'), at(p, 'A2'), !!p.on?.[2]);
    }
    if (go?.kind === 'cylinder') rods.push({ p, key: 'rod', ports: { a: at(p, 'A'), b: at(p, 'B'), open: p.set ?? 1, load: () => EGGS.newtons } });
    if (go?.kind === 'press') rods.push({ p, key: 'rod', ports: { a: at(p, 'A'), b: at(p, 'B'), open: 0.75, load: lidForce } });
    if (go?.kind === 'gantry') {
      rods.push({ p, key: 'x', ports: { a: at(p, 'XA'), b: at(p, 'XB'), open: 0.72, load: () => 0 } }, { p, key: 'z', ports: { a: at(p, 'ZA'), b: at(p, 'ZB'), open: 0.72, load: () => 0 } });
      net.chamber(`${p.id}:g`, go.gripBar, 0.006); net.join(`${p.id}:g`, at(p, 'G'), AIR.cylinder);
    }
  }
  for (const w of bench.wires) if (bench.isAir(w.a)) {
    net.join(w.a, w.b, w.hose === 'blocked' ? AIR.blocked : AIR.hose);
    if (w.hose === 'leak') net.vent(w.b, AIR.leak);
  }
  const joined = new Set(bench.wires.filter((w) => bench.isAir(w.a)).flatMap((w) => [w.a, w.b]));
  // A port with no hose on it is open to the room.
  const loose = (t: string) => { if (!joined.has(t)) net.vent(t, AIR.exhaust); };
  for (const p of parts) for (const pin of { cylinder: ['A', 'B'], press: ['A', 'B'], gantry: ['XA', 'XB', 'ZA', 'ZB', 'G'], valve: ['A', 'B', 'P'], island: ['A0', 'B0', 'A1', 'B1', 'A2', 'P'], air: ['out'] }[p.spec.kind as string] ?? []) if (p.spec.kind !== 'air') loose(at(p, pin));
  const rod = (r: (typeof rods)[number]) => (r.p.go as unknown as Record<string, ReturnType<typeof newRod>>)[r.key];
  rods.forEach((r, i) => hangRod(net, rod(r), r.ports, `rod${i}`));
  net.solve();
  bench.air = new Map([...joined].map((t) => [t, Math.max(0, net.bar(t))]));

  for (const p of parts) if (p.go?.kind === 'air') {
    if (p.starved) { p.go = { ...p.go, tank: 0, flow: 0, gauge: Math.max(0, net.bar(at(p, 'out'))), pumping: false }; continue; }
    const go = p.go, flow = Math.max(0, net.flow(at(p, 'out'))), tank = Math.min(AIR.stopBar, go.tank + (((go.pumping ? AIR.pump : 0) - flow) * dt) / AIR.tankLitres);
    p.go = { ...go, tank, flow, gauge: Math.max(0, net.bar(at(p, 'out'))), pumping: go.pumping ? tank < AIR.stopBar - 1e-6 : tank < AIR.startBar };
  }
  const grip = new Map(parts.filter((p) => p.go?.kind === 'gantry').map((p) => [p.id, net.bar(`${p.id}:g`)]));
  rods.forEach((r, i) => {
    const before = rod(r), after = moveRod(net, before, r.ports, dt, `rod${i}`);
    if (r.p.go?.kind === 'press') { r.p.go = pressLid(r.p.go, after, dt); return; }
    r.p.go = { ...r.p.go, [r.key]: after } as Go;
    if (r.p.go.kind === 'cylinder' && after.x >= 1 && before.x < 1) r.p.go = { ...r.p.go, arrived: before.v, broken: r.p.go.broken || before.v > EGGS.maxSpeed };
  });
  for (const p of parts) if (p.go?.kind === 'gantry') p.go = carry(p.go, grip.get(p.id)!, dt);
}

/** The gripper, and what becomes of the parts. */
function carry(was: Extract<Go, { kind: 'gantry' }>, bar: number, dt: number): Go {
  const g = { ...was, gripBar: bar }, { x } = g.x, down = g.z.x > 0.92;
  // A spring opens it. Air has to beat the spring first.
  g.grip = Math.min(1, Math.max(0, g.grip + (bar > 1.5 ? dt : -dt) / GRIPPER.seconds));
  if (!g.tray && !(g.held && x < 0.5)) { g.next += dt; if (g.next > 1.2 && x > 0.1) { g.tray = true; g.next = 0; } }
  if (!g.held && g.grip >= 1 && was.grip < 1 && g.tray && down && x < 0.05) { g.held = true; g.tray = false; g.next = 0; g.slipping = 0; }
  if (g.held) {
    // Too little pressure, and it slides out on the way.
    if (bar < GRIPPER.holdBar && !down) g.slipping += dt;
    if (g.grip < 0.6 || g.slipping > 0.25) {
      g.held = false;
      if (x > 0.95 && down) g.placed++;
      else if (x < 0.05 && down) g.tray = true;
      else g.dropped++;
    }
  }
  if (g.z.x > 0.35 && x > 0.08 && x < 0.92 && Math.abs(g.x.v) > 0.05) g.crashed = true;
  return g;
}
export const STROKE = CYLINDER.stroke;
