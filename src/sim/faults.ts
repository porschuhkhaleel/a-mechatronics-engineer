import { FAULTS, type FaultData } from '../content/faults';
import { MACHINES, TENSION } from '../content/machines';
import { MOTOR3, OVERLOAD } from '../content/plantData';
import { Bench } from './bench';
import { BOARD, isHole, isRail, strip } from './board';
import { TestRun, judgeLab } from './labJudge';
import { layOut, terminalOf, type Plan, type Tags } from './layout';
import type { AnyGoal } from './judge';
import type { LabGoal } from './labJudge';
import { machineSymptom, theMachine } from './machineJudge';
import { rpm, type Fit } from './mechanics';
import { formatReading, type MeterMode } from './multimeter';
import { TERMINALS } from './parts';
import { mend, type EngineSpare } from './engine';
import { PHASE_PINS, isLab, mainPower } from './plant';
import type { Rng } from './rng';

/** A place on a plan where a fault can be. */
export interface Candidate { fault: FaultData; tag: string; zone: string; name: string; /** Which of three poles, or of the places in an engine. */ pole?: number }
export interface Applied extends Candidate {
  what: string;
  /** Id of the damaged thing on the bench. */
  id: string;
  /** How two crossed leads belong. */
  leads?: string[][];
  /** Where a moved wire ended up. */
  movedTo?: string;
  /** What it had already broken when you came. */
  also?: { tag: string; pole: number };
}
export interface FaultSetup { pool: string[]; count: number; /** Only at these places. */ tags?: string[]; /** One fault from each group instead of count from the pool. */ groups?: string[][]; /** Always this fault, at this place. */ always?: { id: string; tag: string } }

export interface Option { text: string; right?: boolean; why: string }
export interface Question { question: string; options: Option[]; /** Faults behind the false claims, for checking they are false. */ rivals?: Candidate[] }

const nameOf = (x: { tag: string; name?: string }) => x.name ?? x.tag;
const holeEnd = (end: string) => !end.includes('.') && !isRail(`bb.${end}`);

/** What a mechanical fault does to the way a machine is set up. */
const FIT: Partial<Record<string, Fit>> = { slack: { tension: TENSION.slack }, tight: { tension: TENSION.tight }, worn: { bearing: 'worn' }, jam: { jam: true } };
const fits = (machine: string, effect: string) => (effect === 'slack' || effect === 'tight' ? !!MACHINES[machine].belt : true);

/** A leak shows where air stands at rest, a kink where there should be air at rest. So both are looked for in hoses that carry air then. */
const carries = (plan: Plan, w: Plan['wires'][number], effect: string) => {
  const [tag, pin] = w.a.split('.'), kind = plan.parts.find((p) => p.tag === tag)!.spec.kind;
  return effect === 'leak' ? kind === 'air' : /^B/.test(pin) || kind === 'air';
};
export function candidates(plan: Plan, pool: string[]): Candidate[] {
  const kinds = FAULTS.filter((f) => pool.includes(f.id));
  return kinds.flatMap((fault) => (fault.on === 'hose' ? plan.wires.filter((w) => w.hose && carries(plan, w, fault.effect)) : fault.on === 'wire'
    ? plan.wires.filter((w) => !w.hose && !w.noFault && (!fault.zone || w.zone === fault.zone)).filter((w) => fault.effect !== 'moved' || holeEnd(w.a) || holeEnd(w.b))
    : plan.parts.filter((p) => p.spec.kind === fault.on && (!('machine' in p.spec) || fits(p.spec.machine, fault.effect)) && (!fault.atRest || (p.spec.kind === 'button' && !!p.spec.nc)))
  ).filter((x) => fault.effect !== 'chafed' || ('b' in x && plan.parts.some((p) => p.spec.kind === 'motor3' && x.b.startsWith(`${p.tag}.`)))).flatMap((x): Candidate[] => { const c = { fault, tag: x.tag, zone: x.zone ?? 'circuit', name: nameOf(x) }; return fault.effect === 'pole' ? [0, 1, 2].map((pole) => ({ ...c, pole })) : fault.places ? Array.from({ length: fault.places }, (_, pole) => ({ ...c, pole })) : [c]; }));
}

/** Chooses faults in different areas. avoid lists fault ids from last time. */
export function pickFaults(plan: Plan, setup: FaultSetup, rng: Rng, avoid: string[] = []): Candidate[] {
  let left = candidates(plan, setup.pool).filter((c) => !setup.tags || setup.tags.includes(c.tag));
  if (setup.always) return left.filter((c) => c.fault.id === setup.always!.id && c.tag === setup.always!.tag);
  if (setup.groups) return setup.groups.flatMap((pool) => pickFaults(plan, { pool, count: 1, tags: setup.tags }, rng, avoid));
  const chosen: Candidate[] = [];
  while (chosen.length < setup.count) {
    const fresh = left.filter((c) => !avoid.includes(c.fault.id));
    // Kind of fault first, then place, so faults with many possible places do not crowd out the rest.
    const ids = [...new Set((fresh.length ? fresh : left).map((c) => c.fault.id))], id = ids[Math.floor(rng.next() * ids.length)];
    const places = left.filter((c) => c.fault.id === id), c = places[Math.floor(rng.next() * places.length)];
    chosen.push(c);
    left = left.filter((x) => x.zone !== c.zone && x.fault.id !== id);
  }
  return chosen;
}

/** Two towers of a distributor that fire one after the other. */
const leadsAt = (tags: Tags, c: Candidate) => [1, 2].map((n) => tags[`H${c.pole! + n}`]);

/** Damages the bench. Nothing here leaves a visible mark that real life would not leave. */
export function applyFault(bench: Bench, tags: Tags, c: Candidate): Applied {
  const id = tags[c.tag], applied: Applied = { ...c, id, what: c.fault.what(c.name, phaseOf(c)) };
  switch (c.fault.effect) {
    case 'broken': bench.tamperWire(id, { broken: true }); break;
    case 'leak': case 'blocked': bench.tamperWire(id, { hose: c.fault.effect }); break;
    case 'chafed': {
      bench.tamperWire(id, { chafed: true });
      // The phase it belongs to: the overload relay has its three ways out at 2, 4 and 6.
      const pole = Number(bench.wires.find((w) => w.id === id)!.a.split('.')[1]) / 2 - 1, tag = Object.keys(tags).find((t) => bench.part(tags[t])?.spec.kind === c.fault.knock!.on)!;
      bench.tamperPart(tags[tag], { blown: [0, 1, 2].map((i) => i === pole || !!bench.part(tags[tag])!.blown?.[i]) }); applied.also = { tag, pole };
      break;
    }
    case 'silent': bench.tamperPart(id, { dead: c.fault.dead }); break;
    case 'pole': bench.tamperPart(id, { blown: [0, 1, 2].map((i) => i === c.pole) }); break;
    case 'low': bench.setKnob(id, OVERLOAD.min); break;
    case 'cylinder': bench.tamperPart(id, { bad: [...(bench.part(id)!.bad ?? []), `${c.fault.worn}${c.pole! + 1}`] }); break;
    case 'timing': bench.setKnob(id, -2); break;
    case 'crossed': { const [x, y] = leadsAt(tags, c).map((w) => bench.wires.find((q) => q.id === w)!); bench.tamperWire(x.id, { b: y.b }); bench.tamperWire(y.id, { b: x.b }); applied.leads = [x, y].map(({ a, b }) => [a, b]); break; }
    case 'program': bench.load(id, c.fault.program!.spoil(bench.part(id)!.program!)); break;
    case 'open': case 'short': case 'flat': case 'stuck': bench.tamperPart(id, { fault: c.fault.effect }); break;
    case 'slack': case 'tight': case 'worn': case 'jam': bench.tamperPart(id, { fit: { ...bench.part(id)!.fit, ...FIT[c.fault.effect] } }); break;
    case 'times100': {
      const p = bench.part(id)!;
      if (p.spec.kind === 'resistor') bench.tamperPart(id, { spec: { kind: 'resistor', ohms: p.spec.ohms * 100 }, actual: p.actual * 100 });
      break;
    }
    case 'swapped': {
      const p = bench.part(id)!;
      if (p.holes) bench.tamperPart(id, { holes: [p.holes[1], p.holes[0]], rot: (p.rot + 4) % 8 });
      else {
        const [t1, t2] = TERMINALS[p.spec.kind].map((t) => `${id}.${t.pin}`), flip = (t: string) => (t === t1 ? t2 : t === t2 ? t1 : t);
        for (const w of bench.wires) bench.tamperWire(w.id, { a: flip(w.a), b: flip(w.b) });
        bench.tamperPart(id, { rot: (p.rot + 4) % 8 });
      }
      break;
    }
    case 'moved': {
      const w = bench.wires.find((x) => x.id === id)!, end = isHole(w.b) && !isRail(w.b) ? 'b' : 'a';
      const [, row, col] = /^bb\.([a-j])(\d+)$/.exec(w[end])!, used = new Set([...bench.takenHoles()].map(strip));
      const to = [Number(col) - 1, Number(col) + 1].filter((n) => n >= 1 && n <= BOARD.cols).map((n) => `bb.${row}${n}`).find((h) => !used.has(strip(h)))!;
      bench.tamperWire(id, { [end]: to });
      applied.movedTo = to;
      break;
    }
  }
  return applied;
}

/** Whether the damage is still in the circuit. */
export function present(bench: Bench, plan: Plan, a: Applied): boolean {
  const wire = bench.wires.find((w) => w.id === a.id), part = bench.part(a.id);
  if (a.fault.effect === 'chafed') return !!wire?.chafed;
  if (a.fault.effect === 'broken' || a.fault.effect === 'leak' || a.fault.effect === 'blocked') return !!wire;
  if (a.fault.effect === 'moved') return !!wire && (wire.a === a.movedTo || wire.b === a.movedTo);
  if (!part) return false;
  switch (a.fault.effect) {
    case 'slack': return part.fit!.tension! < TENSION.good;
    case 'tight': return part.fit!.tension! >= TENSION.tight;
    case 'worn': return part.fit!.bearing === 'worn';
    case 'jam': return !!part.fit!.jam;
    case 'silent': return part.dead === a.fault.dead;
    case 'pole': return !!part.blown?.[a.pole!];
    case 'low': return part.set! < MOTOR3.ratedAmps;
    case 'cylinder': return !!part.bad?.includes(`${a.fault.worn}${a.pole! + 1}`);
    case 'timing': return !!part.set;
    case 'crossed': return !a.leads!.every(([x, y]) => bench.wires.some((w) => !w.broken && ((w.a === x && w.b === y) || (w.a === y && w.b === x))));
    case 'program': return a.fault.program!.still(part.program ?? []);
  }
  if (a.fault.effect !== 'swapped') return true;
  if (part.holes) return part.holes[0] === `bb.${plan.parts.find((p) => p.tag === a.tag)!.at![1]}`;
  const look = bench.clone();
  mainPower(look, true);
  return look.state(a.id).volts < -0.5;
}

/** Whether what a fault broke on its way is still broken, when the fault itself may be gone. */
const spent = (bench: Bench, a: Applied) => (a.also ? bench.parts.find((p) => p.spec.kind === a.fault.knock!.on && p.blown?.[a.also!.pole]) : undefined); // by kind: a new one may have gone the same way
export const aftermath = (bench: Bench, a: Applied): boolean => !!spent(bench, a);

/** Puts things right the obvious way: takes out the damaged item and fits a new one as drawn. */
export function repair(bench: Bench, tags: Tags, plan: Plan, a: Applied) {
  const gone = spent(bench, a); if (gone) tags[a.also!.tag] = bench.swapPart(gone.id, gone.spec)!;
  if (FIT[a.fault.effect]) { bench.fit(a.id, { tension: MACHINES[(bench.part(a.id)!.spec as { machine: string }).machine].belt && TENSION.good, bearing: 'good', jam: false }); return; }
  if (a.fault.effect === 'program') { bench.load(a.id, plan.parts.find((p) => p.tag === a.tag)!.program!); return; }
  if (a.fault.effect === 'low') { bench.setKnob(a.id, MOTOR3.ratedAmps); return; }
  if (a.fault.effect === 'cylinder') { bench.tamperPart(a.id, { bad: mend(bench.part(a.id)!.bad ?? [], a.fault.worn as EngineSpare, a.pole! + 1) }); return; }
  if (a.fault.effect === 'timing') { bench.setKnob(a.id, 0); return; }
  if (a.fault.effect === 'crossed') { for (const id of leadsAt(tags, a)) bench.removeWire(id); layOut(bench, { parts: [], wires: plan.wires.filter((w) => [`H${a.pole! + 1}`, `H${a.pole! + 2}`].includes(w.tag)) }, tags); return; }
  if (a.fault.effect === 'pole') { bench.swapPart(a.id, bench.part(a.id)!.spec); return; }
  if (a.fault.effect === 'silent') { if (a.fault.on === 'gantry' || a.fault.on === 'press') bench.tamperPart(a.id, { dead: undefined }); else bench.swapPart(a.id, bench.part(a.id)!.spec); return; }
  if (bench.part(a.id)) bench.removePart(a.id); else bench.removeWire(a.id);
  layOut(bench, { parts: plan.parts.filter((p) => p.tag === a.tag), wires: [] }, tags);
  for (const w of plan.wires) if (!bench.wires.some((x) => x.id === tags[w.tag])) layOut(bench, { parts: [], wires: [w] }, tags);
}

/** Takes the proving measurement for a place on a plan, on a fresh ideal board with the given faults in it. */
function measureAt(plan: Plan, c: Candidate, faults: Candidate[], near = false): number {
  // A report asks for the same few measurements again and again, and the lab takes a while to come to rest.
  const known = remembered.get(plan) ?? new Map<string, number>(), key = [c, ...faults].map((f) => `${f.fault.id}@${f.tag}${f.pole ?? ''}`).join() + (near ? '<' : '');
  remembered.set(plan, known);
  if (!known.has(key)) known.set(key, measureNow(plan, c, faults, near));
  return known.get(key)!;
}
const remembered = new WeakMap<Plan, Map<string, number>>();
function measureNow(plan: Plan, c: Candidate, faults: Candidate[], near: boolean): number {
  const b = new Bench({ seed: 1, ideal: true }), tags = layOut(b, plan);
  // Where the probes go is decided on the good board: "the two ends" as the drawing shows them.
  const wire = plan.wires.find((w) => w.tag === c.tag), part = plan.parts.find((p) => p.tag === c.tag);
  const id = tags[c.tag];
  for (const f of faults) applyFault(b, tags, f);
  let ends: string[];
  if (wire && c.fault.proof.toEarth) ends = [terminalOf(tags, wire.b), `${terminalOf(tags, wire.b).split('.')[0]}.PE`];
  else if (wire) ends = [terminalOf(tags, wire.a), terminalOf(tags, wire.b)];
  else if (c.fault.proof.pinsAt) ends = c.fault.proof.pinsAt(c.pole ?? 0).map((pin) => `${id}.${pin}`);
  else if (c.pole !== undefined && !c.fault.places) ends = PHASE_PINS[part!.spec.kind]![c.pole].map((pin) => `${id}.${pin}`);
  else if (c.fault.proof.pins) ends = c.fault.proof.pins.map((pin) => `${id}.${pin}`);
  else { const p = b.part(id)!; ends = p.holes ? [...p.holes] : TERMINALS[part!.spec.kind].map((t) => `${id}.${t.pin}`); }
  const on = c.fault.proof.on;
  mainPower(b, on);
  if (isLab(plan.parts)) {
    if (c.fault.proof.mode === 'program') return faults.some((f) => f.fault.id === c.fault.id && f.pole === c.pole) ? 1 : 0;
    // A stalled motor is only on for a second before the relay lets go. That is long enough to read a clamp.
    if (c.fault.proof.motor) for (const p of b.parts) if (p.spec.kind === 'overload') b.tamperPart(p.id, { set: 99 });
    if (c.fault.effect === 'low') return b.part(id)!.set!;
    const script = c.fault.proof.after ?? [{ wait: on ? 1.2 : 0.1 }], show = new TestRun(b, script);
    while (!show.done) { b.tick(0.02); show.step(0.02); }
    if (c.fault.proof.at) { const [kind, pin] = c.fault.proof.at; ends = [`${b.parts.find((p) => p.spec.kind === kind)!.id}.${pin}`]; }
    if (c.fault.proof.motor) return Math.abs(b.state(id).amps);
    if (c.fault.proof.to0) ends = [near ? ends[0] : ends.at(-1)!, `${b.parts.find((p) => p.spec.kind === 'psu')!.id}.-`];
    if (!on) mainPower(b, false);
    if (c.fault.proof.push) b.tamperPart(id, { closed: true });
    if (c.fault.proof.mode === 'bar') return b.air.get(ends.at(-1)!) ?? 0;
  }
  if (c.fault.proof.motor) { b.tick(2.5); return Math.abs(b.state(id).amps); }
  if (on && !isLab(plan.parts)) b.tick(0.3); // time for relays to pull in
  b.meter.mode = c.fault.proof.mode as MeterMode;
  b.placeProbe('red', ends[0]); b.placeProbe('black', ends[1]);
  return b.reading().value;
}
export const proofValue = (plan: Plan, c: Candidate, faulty: boolean) => measureAt(plan, c, faulty ? [c] : []);

/** Whether the evidence for a candidate fault would also be seen on a board that really has these faults. */
export function claimHolds(plan: Plan, actual: Candidate[], c: Candidate): boolean {
  if (c.fault.proof.motor || c.fault.proof.mode === 'program' || c.fault.effect === 'low') return actual.some((a) => a.fault.id === c.fault.id && a.tag === c.tag && a.pole === c.pole); // trying it by hand settles it
  // "24 V arrive and nothing comes out" needs both halves to be true.
  if (c.fault.proof.to0 && measureAt(plan, c, actual, true) < 20) return false;
  const claim = proofValue(plan, c, true), seen = measureAt(plan, c, actual);
  if (!Number.isFinite(claim) || !Number.isFinite(seen)) return Number.isFinite(claim) === Number.isFinite(seen);
  return Math.abs(claim - seen) < 0.35 * Math.max(Math.abs(claim), Math.abs(seen), 0.05);
}

const PHASES = ['L1', 'L2', 'L3'];
const phaseOf = (c: Candidate) => (c.pole === undefined ? '' : c.fault.places ? String(c.pole + 1) : PHASES[c.pole]);
const readText = (value: number, c: Candidate) => {
  if (c.fault.proof.motor || c.fault.effect === 'low') return `${value.toFixed(1)} A`;
  if (c.fault.proof.mode === 'program') return '';
  if (c.fault.proof.mode === 'bar') return `${value.toFixed(1)} bar`;
  if (c.fault.proof.mode === 'dcv' && ['wire', 'switch', 'relay'].includes(c.fault.on) && Math.abs(value) < 0.35) return 'about 0 V';
  const { text, unit } = formatReading(Math.abs(value) < 1e-4 && c.fault.proof.mode === 'dcv' ? 0 : value, c.fault.proof.mode as MeterMode);
  return text === 'OL' ? 'OL (no path at all)' : /^-?0\.0*\d?$/.test(text) && unit === 'mV' ? 'about 0 V' : c.fault.on === 'wire' && Math.abs(value) < 0.05 ? 'about 0 V' : `${text} ${unit}`.replace('-', '−');
};
export function proofText(plan: Plan, c: Candidate): string {
  return c.fault.proof.text(c.name, readText(proofValue(plan, c, true), c), readText(proofValue(plan, c, false), c), phaseOf(c));
}

const shuffled = <T>(list: T[], rng: Rng) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** What the LEDs looked like before the repair: those in one area, or all of them if that area has none. */
function looked(plan: Plan, applied: Applied[], zone: string, goal?: AnyGoal): string {
  const b = new Bench({ seed: 1, ideal: true }), tags = layOut(b, plan);
  if (isLab(plan.parts)) { for (const f of applied) applyFault(b, tags, f); return judgeLab(b, goal as LabGoal).text; }
  if (theMachine(b)) {
    const speed = () => { mainPower(b, true); b.tick(2.5); return rpm(theMachine(b)!.run!.out); };
    const good = speed();
    for (const f of applied) applyFault(b, tags, f);
    b.tick(2.5);
    return machineSymptom(b, good);
  }
  const light = () => plan.parts.flatMap((p) => (p.spec.kind === 'led' ? [{ zone: p.zone, colour: p.spec.colour, amps: b.light(tags[p.tag]) }] : []));
  mainPower(b, true);
  const good = light();
  for (const f of applied) applyFault(b, tags, f);
  const bad = light().filter((l, i) => l.amps < 0.7 * good[i].amps).map((l) => ({ ...l, dark: l.amps < 5e-6 })), here = bad.filter((l) => l.zone === zone), leds = here.length ? here : bad;
  const alike = leds.filter((l) => l.dark === leds[0].dark), who = alike.length > 1 ? 'Both LEDs' : `The ${leds[0].colour} LED`;
  return leds[0].dark ? `${who} stayed dark with the switch on.` : `${who} glowed far too dimly.`;
}

/** The report to file after a repair: for each fault, what failed and which evidence proves it. */
export function reportFor(plan: Plan, pool: string[], applied: Applied[], rng: Rng, goal?: AnyGoal): Question[] {
  return applied.flatMap((a) => {
    const others = shuffled(candidates(plan, pool), rng).filter((c) => !applied.some((x) => x.tag === c.tag && x.fault.id === c.fault.id && (!c.fault.places || x.pole === c.pole)) && !claimHolds(plan, applied, c));
    const near = others.filter((c) => c.zone === a.zone);
    const rivals: Candidate[] = [];
    const add = (list: Candidate[], sameKind: boolean) => { for (const c of list) if (rivals.length < 3 && !rivals.includes(c) && (sameKind || !rivals.some((r) => r.fault.id === c.fault.id))) rivals.push(c); };
    add(near, false); // different kinds of fault first, then the same kind in another place, then further away
    if (applied.length > 1) add(near, true);
    if (rivals.length < 2) add(others, false);
    if (applied.length === 1) add(others, false);
    if (rivals.length < 2) add(others, true);
    const where = applied.length > 1 ? ` in the ${a.zone}` : '';
    const supplyIsFine: Option = plan.parts.some((p) => p.spec.kind === 'psu') ? { text: 'The power supply measures 24.0 V.', why: 'True, and worth checking first. But it only clears the supply, it does not say what is broken.' } : { text: `The battery measures ${plan.parts.some((p) => p.spec.kind === 'accu') ? '12.7' : plan.parts.some((p) => p.spec.kind === 'battery12v') ? '12.0' : '9.0'} V.`, why: 'True, and worth checking first. But it only clears the battery, it does not say what is broken.' };
    return [
      {
        question: a.fault.knock ? `What was behind it all${where}?` : `What had failed${where}?`,
        options: shuffled([
          { text: a.what, right: true, why: 'That is what it was.' },
          ...(a.also ? [{ text: a.fault.knock!.what(PHASES[a.also.pole]), why: a.fault.knock!.why }] : []),
          ...rivals.slice(0, a.also ? 2 : 3).map((r) => ({ text: r.fault.what(r.name, phaseOf(r)), why: `The meter disagrees. This is what it was: ${a.what[0].toLowerCase()}${a.what.slice(1)}.` })),
        ], rng),
      },
      {
        question: 'Which evidence proves it?',
        rivals: rivals.slice(0, 1),
        options: shuffled([
          { text: proofText(plan, a), right: true, why: 'That measurement leaves only one explanation.' },
          { text: looked(plan, applied, a.zone, goal), why: 'True, but that is the symptom. Half a dozen different faults look exactly like it.' },
          ...(applied.some((x) => x.fault.effect === 'flat') ? [] : [supplyIsFine]),
          ...rivals.slice(0, 1).map((r) => ({ text: proofText(plan, r), why: 'You would not have measured that on this board. That is what a different fault looks like.' })),
        ], rng),
      },
    ];
  });
}
