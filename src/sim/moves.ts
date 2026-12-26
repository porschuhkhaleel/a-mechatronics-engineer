import type { JobData, Move } from '../content/jobs';
import { TENSION } from '../content/machines';
import { MOTOR3 } from '../content/plantData';
import type { Bench, WireColour } from './bench';
import { proofText, type Applied } from './faults';
import { forLab, forMachine, type MeasureTask } from './judge';
import { layOut, terminalOf, type Plan, type Tags } from './layout';
import { fitFor, type Fit } from './mechanics';
import { formatMode, type MeterMode } from './multimeter';
import { TERMINALS, partName, type Kind, type PartSpec } from './parts';
import { isEngine, mend, type EngineSpare } from './engine';
import { PHASE_PINS, mainPower } from './plant';

/** Everything a pair of hands does while solving a job, on top of the moves a solution is written in. */
export type Act = Move
  | { wire: [string, string]; tag?: string; colour?: WireColour }
  | { power: boolean } | { test: true }
  /** Probes on two ends to show something, probes put back, the can slid in front of a sensor. */
  | { probe: MeterMode; red: string; black: string } | { lift: true } | { can: string }
  /** Tension screw, a bolt that does not belong there, and a part that is only pointed at. */
  | { lock: boolean } | { push: string; in: boolean }
  | { tension: string; to: number } | { jam: string } | { look: string; cyl?: number };
export interface Step { act: Act; words: string }

const GOOD: Record<string, Fit> = { slack: { tension: TENSION.good }, tight: { tension: TENSION.good } };

/** Puts one fault right, in moves that can be watched. */
export function repairActs(plan: Plan, f: Applied): Act[] {
  const { effect } = f.fault, part = plan.parts.find((p) => p.tag === f.tag), wire = plan.wires.find((w) => w.tag === f.tag);
  if (wire) return [{ remove: f.tag }, { wire: [wire.a, wire.b], tag: f.tag, colour: wire.colour }, ...(f.also ? [{ swap: f.also.tag, part: plan.parts.find((p) => p.tag === f.also!.tag)!.spec }] : [])];
  if (GOOD[effect]) return [{ tension: f.tag, to: GOOD[effect].tension! }];
  if (effect === 'worn') return [{ fit: f.tag, spare: { kind: 'bearing' } }];
  if (effect === 'jam') return [{ jam: f.tag }];
  if (effect === 'program') return [{ load: f.tag, program: part!.program! }];
  if (effect === 'cylinder') return [{ fit: f.tag, spare: { kind: f.fault.worn! }, cyl: f.pole! + 1 }];
  if (effect === 'timing') return [{ knob: f.tag, to: 0 }];
  if (effect === 'crossed') { const own = plan.wires.filter((w) => [`H${f.pole! + 1}`, `H${f.pole! + 2}`].includes(w.tag)); return [...own.map((w) => ({ remove: w.tag })), ...own.map((w): Act => ({ wire: [w.a, w.b], tag: w.tag, colour: w.colour }))]; }
  if (effect === 'low') return [{ knob: f.tag, to: MOTOR3.ratedAmps }];
  if (part!.at) return [{ remove: f.tag }, { part: part!.spec, tag: f.tag, at: part!.at }];
  if (effect === 'swapped') {
    const own = plan.wires.filter((w) => [w.a, w.b].some((e) => e.startsWith(`${f.tag}.`)));
    return [...own.map((w) => ({ remove: w.tag })), ...own.map((w): Act => ({ wire: [w.a, w.b], tag: w.tag, colour: w.colour }))];
  }
  if (effect === 'silent' && (part!.spec.kind === 'gantry' || part!.spec.kind === 'press')) return [{ fit: f.tag, spare: { kind: 'reed' } }];
  return [{ swap: f.tag, part: part!.spec }];
}

/** The measurement that gives a fault away, where two probes can show it. */
function proofAct(plan: Plan, f: Applied): { act: Act; on: boolean } {
  const { proof } = f.fault, wire = plan.wires.find((w) => w.tag === f.tag), part = plan.parts.find((p) => p.tag === f.tag);
  if (proof.mode === 'bar' || proof.mode === 'program' || proof.motor || proof.after || proof.at || f.fault.effect === 'low') return { act: { look: f.tag, ...(f.fault.places ? { cyl: f.pole! + 1 } : {}) }, on: false };
  if (proof.toEarth) return { act: { probe: proof.mode as MeterMode, red: wire!.b, black: `${wire!.b.split('.')[0]}.PE` }, on: false };
  if (proof.to0) return { act: { probe: 'dcv', red: wire ? wire.b : `${f.tag}.${proof.pins?.[1] ?? '2'}`, black: `${plan.parts.find((p) => p.spec.kind === 'psu')!.tag}.-` }, on: true };
  if (f.pole !== undefined && !f.fault.places) { const [a, b] = PHASE_PINS[part!.spec.kind]![f.pole]; return { act: { probe: proof.mode, red: `${f.tag}.${a}`, black: `${f.tag}.${b}` }, on: false }; }
  const [red, black] = wire ? [wire.a, wire.b] : part!.at ?? (proof.pinsAt?.(f.pole ?? 0) ?? proof.pins ?? TERMINALS[part!.spec.kind].map((t) => t.pin)).map((pin) => `${f.tag}.${pin}`);
  return { act: { probe: proof.mode, red, black }, on: proof.on };
}

const isMeasuring = (a: Act): a is Extract<Act, { task: string }> => 'task' in a;
/** Moves that want the power off first. */
const isWork = (a: Act) => 'wire' in a || 'part' in a || 'remove' in a || 'swap' in a || 'fit' in a || 'tension' in a || 'jam' in a || ('knob' in a && a.to === 0);

/** A lead that sits in the wrong place is called by where it is now, not by where it belongs. */
function asFound(plan: Plan, f: Applied, leads: Map<string, { a: string; b: string }>) {
  const { effect } = f.fault, set = (tag: string, to: { a?: string; b?: string }) => leads.set(tag, { ...leads.get(tag)!, ...to });
  if (effect === 'moved') { const w = leads.get(f.tag)!; set(f.tag, { [/^[a-j]\d+$/.test(w.b) ? 'b' : 'a']: f.movedTo!.slice(3) }); }
  if (effect === 'crossed') { const [x, y] = [`H${f.pole! + 1}`, `H${f.pole! + 2}`], [bx, by] = [leads.get(x)!.b, leads.get(y)!.b]; set(x, { b: by }); set(y, { b: bx }); }
  const part = plan.parts.find((p) => p.tag === f.tag);
  if (effect === 'swapped' && !part!.at) {
    const [one, two] = TERMINALS[part!.spec.kind].map((t) => `${f.tag}.${t.pin}`), flip = (e: string) => (e === one ? two : e === two ? one : e);
    for (const w of plan.wires) set(w.tag, { a: flip(w.a), b: flip(w.b) });
  }
}

/** The whole job from the untouched bench to the finished thing, one watchable step at a time. */
export function stepsFor(job: JobData, faults: Applied[]): Step[] {
  const plan = job.start, steps: Step[] = [], parts = new Map(plan.parts.map((p) => [p.tag, p.spec])), leads = new Map(plan.wires.map((w) => [w.tag, w as { a: string; b: string; hose?: true }]));
  for (const f of faults) asFound(plan, f, leads);
  const say = wordsFor(job, parts, leads);
  // In the factory the isolator gets a padlock, and nobody believes it until the meter agrees.
  const cabinet = plan.parts.some((p) => p.spec.kind === 'isolator'), proves = job.tasks?.some((t) => t.dead), engine = plan.parts.some(isEngine);
  let on = plan.parts.some((p) => p.closed), probes = false;
  const add = (act: Act, words = say(act)) => {
    if ('part' in act && 'tag' in act) parts.set(act.tag, act.part);
    if ('wire' in act && act.tag) leads.set(act.tag, { a: act.wire[0], b: act.wire[1] });
    steps.push({ act, words });
  };
  const power = (want: boolean) => {
    if (on === want) return;
    on = want;
    if (cabinet && want) add({ lock: false });
    add({ power: want });
    if (!cabinet || want) { if (!want && probes && engine) { probes = false; add({ lift: true }); } return; }
    add({ lock: true });
    if (proves) return;
    if (probes) { probes = false; add({ lift: true }); }
    add({ probe: 'acv', red: 'F.1', black: 'F.3' }, 'Meter on V~, from phase to phase below the isolator: nothing. Now it is safe to touch.'); add({ lift: true });
  };
  const work = (act: Act, words?: string) => {
    if (isWork(act)) { power(false); if (probes) { probes = false; add({ lift: true }); } }
    if (isMeasuring(act)) {
      const task = job.tasks!.find((t) => t.id === act.task)!;
      if (cabinet) { if (probes) add({ lift: true }); probes = true; power(!task.dead); add(act); return; }
      if (act.red) probes = true;
      const sensor = plan.parts.find((p) => p.spec.kind === 'sensor');
      if (sensor) add({ can: sensor.tag });
      if (act.red && on) power(false);
      // The probes go on first and the switch comes last, the way one should work.
      add(act); on = true;
      return;
    }
    add(act, words);
  };
  for (const f of faults) {
    const proof = proofAct(plan, f);
    if ('probe' in proof.act) { if (probes) add({ lift: true }); probes = false; power(proof.on); probes = true; }
    if (f.fault.proof.push) add({ push: f.tag, in: true });
    add(proof.act, proofText(plan, f));
    if (f.fault.proof.push) add({ push: f.tag, in: false });
    repairActs(plan, f).forEach((a, i) => {
      if (cabinet && !i && isWork(a)) { if (probes) { probes = false; add({ lift: true }); } power(false); }
      work(a, i ? undefined : `${f.what[0].toUpperCase()}${f.what.slice(1)}. ${'load' in a ? f.fault.fix(f.name, !!plan.board) : say(a)}`);
    });
  }
  // Only waiting for another machine: say so, and show that what was missing is back.
  if (job.check && job.hints === 'three') {
    const air = plan.parts.find((p) => p.spec.kind === 'air');
    if (air) add({ look: air.tag }, 'Nothing in here is broken. It only waited for air, and the gauge shows 5 bar again, because the compressor runs.');
    else { add({ probe: 'acv', red: 'G.L1', black: 'G.L2' }, 'Nothing in here is broken. It only waited for its third phase, and that one is back: 400 V from L1 to L2.'); add({ probe: 'acv', red: 'G.L2', black: 'G.L3' }, 'And 400 V from L2 to L3. The cabinet at the compressor has been mended.'); add({ lift: true }); }
  }
  for (const m of job.solution?.do ?? []) work(m);
  if (faults.length && probes) add({ lift: true });
  if (forLab(job.goal)) { if (probes) add({ lift: true }); power(true); add({ test: true }); } else if (!on) power(true);
  return steps;
}

// ---- words ----

/** What the ends of parts are called in a sentence, where the label on the bench would not fit into one. */
const PIN: Partial<Record<Kind, Record<string, string>>> = {
  battery9v: { '+': 'battery plus', '-': 'battery minus' }, battery12v: { '+': 'battery plus', '-': 'battery minus' }, psu: { '+': '24 V of the supply', '-': '0 V of the supply' },
  switch: { a: 'one side of the switch', b: 'the other side of the switch' }, led: { a: 'the long leg of the LED', k: 'the short leg of the LED' }, diode: { a: 'the plain end of the diode', k: 'the ringed end of the diode' },
  motor: { '+': 'the red terminal of the motor', '-': 'the black terminal of the motor' }, relay: { a1: 'A1 of the relay', a2: 'A2 of the relay', com: 'COM of the relay', no: 'NO of the relay', nc: 'NC of the relay' },
  hbridge: { '+': 'plus of the bridge', '-': 'minus of the bridge', m1: 'M1 of the bridge', m2: 'M2 of the bridge' }, sensor: { '+': 'the brown terminal of the sensor', '-': 'the blue terminal of the sensor', s: 'the black terminal of the sensor' },
  pwm: { '+': 'the plus input of the controller', '-': 'the minus input of the controller', 'm+': 'the plus motor output', 'm-': 'the minus motor output' }, air: { out: 'the air outlet of the compressor' },
  press: { A: 'the upper port of the press', B: 'the lower port of the press' }, grid: { N: 'the neutral N', PE: 'the earth PE' },
  accu: { '+': 'battery plus', '-': 'battery minus' }, engine4: { '15': 'the 12 V bolt of the engine', '31': 'the engine block', '30': 'the thick bolt of the starter', '50': 'the start signal of the starter', P: 'the petrol pump' },
  engine8: { '15': 'the 12 V bolt of the engine', '31': 'the engine block', '30': 'the thick bolt of the starter', '50': 'the start signal of the starter', P: 'the petrol pump' },
  cylinder: { A: 'the back port of the cylinder', B: 'the front port of the cylinder' }, transistor: { c: 'the collector', e: 'the emitter', b: 'the base' }, plc: { '24V': '24 V of the PLC', '0V': '0 V of the PLC' },
};
const WHOLE: Kind[] = ['resistor', 'lamp', 'button', 'fuse'];
/** In the cabinet every terminal carries its number, so that is what it is called. */
const NUMBERED: Kind[] = ['grid', 'isolator', 'fuses', 'contactor', 'overload', 'motor3'];
const lower = (s: string) => (/^[A-Z][a-z ]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
export const plainName = (s: PartSpec) => (s.kind === 'gear' ? `${s.teeth}-tooth gear` : lower(partName(s)));
const a = (name: string) => `${/^([aeiou]|8)/i.test(name) || /^(LED|H-)/.test(name) ? 'an' : 'a'} ${name}`;

const cabinet = (job: JobData) => job.start.parts.some((p) => p.spec.kind === 'isolator');
/** On the road there is no shelf: spares come out of the bag. */
const away = (job: JobData) => cabinet(job) || job.start.parts.some((p) => isEngine(p));
/** Any single move of a job, in words. */
export const wordsOf = (job: JobData, act: Act) => wordsFor(job, new Map(job.start.parts.map((p) => [p.tag, p.spec])), new Map())(act);
function wordsFor(job: JobData, parts: Map<string, PartSpec>, leads: Map<string, { a: string; b: string }>) {
  const named = (tag: string) => job.start.parts.find((p) => p.tag === tag)?.name ?? `the ${plainName(parts.get(tag)!)}`;
  const end = (e: string): string => {
    const rail = /^([TB])([+-])/.exec(e);
    if (rail) return `the ${rail[1] === 'T' ? 'top' : 'bottom'} ${rail[2] === '+' ? 'plus' : 'minus'} rail`;
    if (!e.includes('.')) return `column ${e.slice(1)}${e[0] < 'f' ? ' below the gap' : ''}`;
    const [tag, pin] = e.split('.'), spec = parts.get(tag)!, known = PIN[spec.kind]?.[pin];
    if (known) return known;
    if (NUMBERED.includes(spec.kind)) return `terminal ${pin} of ${named(tag).replace(/,.*/, '')}`;
    if (spec.kind === 'button' && away(job)) return named(tag);
    if (WHOLE.includes(spec.kind)) return `the ${plainName(spec).replace(/^(button|selector): (.*)/, (_, k, n) => `${n} ${k}`)}`;
    const label = lower(TERMINALS[spec.kind].find((t) => t.pin === pin)!.label.replace(/ \([+−]\)/, '').replace(/^Distributor (?=tower)/, '').split(':')[0]);
    if (label.startsWith('spark plug')) return `the ${label}`;
    return `${label} of ${named(tag).replace(/,.*/, '')}`;
  };
  const air = (e: string) => e.includes('.') && !!TERMINALS[parts.get(e.split('.')[0])!.kind].find((t) => t.pin === e.split('.')[1])?.air;
  const GATES = ['plus to M1', 'minus to M1', 'plus to M2', 'minus to M2'];
  return (act: Act): string => {
    if ('wire' in act) return `${air(act.wire[0]) ? 'Push a hose' : job.start.board ? 'Run a wire' : 'Clip a lead'} from ${end(act.wire[0])} to ${end(act.wire[1])}.`;
    if ('swap' in act && act.part.kind === 'fuses') return 'Take new fuses from your bag and set them down on the old ones. They take over the leads.';
    if ('swap' in act && act.part.kind === 'button') return `Take ${a(named(act.swap).replace(/^the /, 'new '))} from your bag and set it down on the old one. It takes over the leads.`;
    if ('swap' in act) return away(job) ? `Take ${a(`new ${plainName(act.part)}`)} from your bag and set it down on the old one. It takes over the leads.` : `Set a new ${plainName(act.part)} down on the old one. It takes over the leads.`;
    if ('part' in act) {
      const name = plainName(act.part), col = act.at?.map((h) => h.slice(1));
      return `Take ${a(name)} from the shelf${!col ? ' and put it on the mat' : act.part.kind === 'led' ? `. Long leg into column ${col[0]}, short leg into column ${col[1]}` : ` and plug it in from column ${col[0]} to column ${col[1]}`}.`;
    }
    if ('fit' in act && isEngine({ spec: parts.get(act.fit)! })) return `Take ${a(plainName(act.spare))} from your bag and set it on ${act.spare.kind === 'gasket' ? 'the engine' : `cylinder ${act.cyl}`}.`;
    if ('fit' in act) return `Take ${a(plainName(act.spare)).replace(/^a new/, 'the new')} from ${away(job) ? 'your bag' : 'the shelf'} and set it on ${named(act.fit)}.`;
    if ('gates' in act) { const shut = GATES.filter((_, i) => act.on[i]); return shut.length ? `On the bridge, close ${shut.join(' and ')}.` : 'Open all four switches of the bridge again.'; }
    if ('remove' in act) { const w = leads.get(act.remove); return w ? `Take out the ${air(w.a) ? 'hose' : job.start.board ? 'wire' : 'lead'} from ${end(w.a)} to ${end(w.b)}.` : `Take out ${named(act.remove)}.`; }
    if ('knob' in act) { const k = parts.get(act.knob)!.kind; return k === 'engine4' ? 'Turn the cam wheel until its mark is in line with the one on the block.' : k === 'overload' ? `Turn the dial of the overload relay to ${act.to} A, as the motor plate says.` : k === 'air' ? `Turn the regulator up to ${act.to} bar.` : k === 'pwm' ? `Turn the speed knob to ${Math.round(act.to * 100)} %.` : `Set the flow screw to ${Math.round(act.to * 100)} % open.`; }
    if ('load' in act) return job.solution ? job.solution.steps.join(' ') : 'Open the PLC, put the network right and load the program.';
    if ('task' in act) { const t = job.tasks!.find((x) => x.id === act.task)!; return t.dead ? `${t.text}. Meter on V~, red probe on ${end(act.red!)}, black probe on ${end(act.black!)}: nothing, so now it is safe to touch.` : cabinet(job) && act.red ? `${t.text}. Meter on ${formatMode(t.mode as MeterMode)}, red probe on ${end(act.red)}, black probe on ${end(act.black!)}.` : act.red ? `${t.text}. Meter on ${formatMode(t.mode as MeterMode)}, red probe on ${end(act.red)}, black probe on ${end(act.black!)}, then switch on.` : `Switch on and watch. ${t.text}.`; }
    if ('power' in act) return cabinet(job) ? (act.power ? 'Turn the isolator back to ON.' : 'Turn the isolator to OFF.') : act.power ? (parts.get('SW')?.kind === 'switch' && 'label' in parts.get('SW')! ? 'Turn the ignition on.' : 'Flip the switch.') : parts.get('SW')?.kind === 'switch' && 'label' in parts.get('SW')! ? 'Turn the ignition off, and let it come to a stop.' : 'Switch off before changing anything.';
    if ('lock' in act) return act.lock ? 'Hang your padlock and tag on it, so nobody else can switch it on.' : 'All hands away? Then take your padlock off again.';
    if ('push' in act) return act.in ? 'Push the contactor in by hand, so its contacts close without power.' : 'Let the contactor go again.';
    if ('test' in act) return 'Press Test run and watch it work.';
    if ('lift' in act) return 'Put the two probes back.';
    if ('can' in act) return 'Slide the can in front of the sensor.';
    if ('tension' in act) return 'Turn the tension screw until the belt is just right.';
    if ('jam' in act) return 'Pull out the bolt that is stuck in there.';
    if ('probe' in act) return `Meter on ${formatMode(act.probe)}, ${end(act.red) === end(act.black) ? `one probe on each side of ${end(act.red)}` : `red probe on ${end(act.red)}, black probe on ${end(act.black)}`}.`;
    return '';
  };
}

// ---- hands ----

/** Carries out one step on a bench, without any pictures. New parts and leads are entered in tags. */
export function carryOut(b: Bench, tags: Tags, act: Act, job: JobData): void {
  const at = (e: string) => terminalOf(tags, e), power = (on: boolean) => mainPower(b, on);
  if ('wire' in act) { const id = b.addWire(at(act.wire[0]), at(act.wire[1]), 'red'); if (!id) throw new Error(`no lead from ${act.wire.join(' to ')}`); if (act.tag) tags[act.tag] = id; }
  else if ('swap' in act) tags[act.swap] = b.swapPart(tags[act.swap], act.part)!;
  else if ('part' in act) layOut(b, { parts: [{ tag: act.tag, spec: act.part, at: act.at, x: 0, z: 0 }], wires: [] }, tags);
  else if ('fit' in act) {
    const p = b.part(tags[act.fit])!;
    if (isEngine(p)) b.tamperPart(p.id, { bad: mend(p.bad ?? [], act.spare.kind as EngineSpare, act.cyl) });
    else if (p.spec.kind === 'motor' || p.spec.kind === 'motor3') b.fit(p.id, fitFor(p.spec.machine, p.fit!, act.spare as { kind: 'bearing' })!); else b.tamperPart(p.id, { dead: undefined });
  } else if ('gates' in act) act.on.forEach((on, i) => b.setGate(tags[act.gates], i, on));
  else if ('remove' in act) { const id = tags[act.remove]; if (b.part(id)) b.removePart(id); else b.removeWire(id); }
  else if ('knob' in act) b.setKnob(tags[act.knob], act.to);
  else if ('load' in act) b.load(tags[act.load], act.program);
  else if ('power' in act) power(act.power);
  else if ('lock' in act) { for (const p of b.parts) if (p.spec.kind === 'isolator') b.setLock(p.id, act.lock); }
  else if ('push' in act) b.tamperPart(tags[act.push], { pressed: act.in, closed: act.in });
  else if ('lift' in act) { b.placeProbe('red', null); b.placeProbe('black', null); }
  else if ('can' in act) b.tamperPart(tags[act.can], { near: true });
  else if ('tension' in act) b.fit(tags[act.tension], { tension: act.to });
  else if ('jam' in act) b.fit(tags[act.jam], { jam: false });
  else if ('probe' in act) { b.meter.mode = act.probe; b.placeProbe('red', at(act.red)); b.placeProbe('black', at(act.black)); }
  else if ('task' in act) {
    const task: MeasureTask = job.tasks!.find((t) => t.id === act.task)!;
    if (act.red) { b.meter.mode = task.mode as MeterMode; b.placeProbe('red', at(act.red)); b.placeProbe('black', at(act.black!)); }
    if (task.dead) return;
    power(true);
    const seconds = forLab(job.goal) ? 5 : forMachine(job.goal) ? (task.way === -1 ? 0.8 : 1.5) : 0;
    for (let t = 0; t < seconds; t += 0.02) b.tick(0.02);
  }
}

/** An LED straight across nine volts, for looking at the bang on purpose. */
export const burnSteps = (): Step[] => [
  { act: { part: { kind: 'led', colour: 'red' }, tag: 'D' }, words: 'Take a red LED, and no resistor at all.' },
  { act: { wire: ['BAT.+', 'SW.a'] }, words: 'Battery plus to the switch.' },
  { act: { wire: ['SW.b', 'D.a'] }, words: 'The switch straight to the LED.' },
  { act: { wire: ['D.k', 'BAT.-'] }, words: 'And back to battery minus.' },
  { act: { power: true }, words: 'Flip the switch, and look away if you are easily startled.' },
];
