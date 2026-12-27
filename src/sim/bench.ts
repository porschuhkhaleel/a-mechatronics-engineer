import { CAR } from '../content/engineData';
import { PSU } from '../content/labData';
import { MACHINES } from '../content/machines';
import { CABLE_AMPS, CHAFED_OHMS, FUSES3, MOTOR3 } from '../content/plantData';
import { CLIP_LEAD, LEAD_LIMIT, MOTOR, MULTIMETER, RELAY, TRANSISTOR } from '../content/partsData';
import { holeAt, isHole, isRail, isRealHole, strip, stripHoles } from './board';
import { newFit, newRun, stepMachine, type Fit } from './mechanics';
import { formatReading, inSeries, measure, meterFuse, meterOhms, newMeter, type Meter, type Reading } from './multimeter';
import { stepEngine } from './engine';
import { newLab, stepLab } from './lab';
import { PHASE_PINS, acElements, isMain, isPower, stepPlant } from './plant';
import { motorTorque, solveAc, type AcSolution } from './threePhase';
import { TERMINALS, actualValue, isBattery, isPort, nominalValue, overload, pathsOf, toElements, type Load, type Part, type PartSpec } from './parts';
import type { Rung } from './plc';
import { Rng } from './rng';
import { solve, type Element, type Solution } from './solver';

export type WireColour = 'red' | 'black' | 'yellow' | 'green' | 'blue' | 'white';
export const WIRE_COLOURS: WireColour[] = ['red', 'black', 'yellow', 'green', 'blue', 'white'];

export interface Wire {
  id: string; a: string; b: string; colour: WireColour;
  /** Snapped inside its insulation: looks perfect, conducts nothing. */
  broken?: boolean;
  /** Runs out of the cabinet to the machine: laid by the fitter, shown only at its ends. */
  cable?: boolean;
  /** Hoses only: a cut that hisses, or a kink nobody sees. */
  hose?: 'leak' | 'blocked';
  /** Rubbed through to bare copper that touches the frame at its far end. */
  chafed?: boolean;
}

/** Something was destroyed. Carries the real numbers so the game can explain why. */
export interface FailureEvent extends Load {
  partId: string;
  /** It went to earth, not to another phase. */
  earth?: boolean;
  what: PartSpec | { kind: 'meterFuse' } | { kind: 'wire'; /** What it was made for, if that is not the usual. */ amps?: number };
}

interface Layout { parts: Pick<Part, 'id' | 'x' | 'z' | 'rot' | 'holes' | 'fit'>[]; wires: Wire[] }

/** Current along a metal strip inside the breadboard, between two neighbouring holes in use. */
export interface StripFlow { from: string; to: string; amps: number }

export const partOf = (terminal: string) => terminal.slice(0, terminal.lastIndexOf('.'));

/** Everything on the desk that has electrical meaning, plus undo history. */
export class Bench {
  wires: Wire[] = [];
  meter: Meter = newMeter();
  /** Whether there is a breadboard on the desk. It does not move, and its holes are terminals. */
  board = false;
  /** Every part ever made. Undo brings back the same physical part, burns included. */
  private made = new Map<string, Part>();
  private present = new Set<string>();
  private past: Layout[] = [];
  private future: Layout[] = [];
  private nextId = 1;
  private revision = 0;
  /** Counts turns of the big motors, which only matter to the 400 V side. */
  private spin = 0;
  private acCache: { revision: number; spin: number; probes: string; solution: AcSolution } | null = null;
  private cache: (Pick<Meter, 'mode' | 'red' | 'black' | 'fuseBlown' | 'fine'> & { revision: number; elements: Element[]; solution: Solution; reading: Reading }) | null = null;
  private rng: Rng;
  /** 0 = cool, 1 = burnt through. Kept by id, so undo cannot mend a lead. */
  private leadStress = new Map<string, number>();
  /** Bar at every air port that has something connected to it. */
  air = new Map<string, number>();
  /** V the last switched-off coil threw back, and how many there have been. */
  kick: { volts: number; count: number; /** What it was between two terminals at that instant. */ between: (a: string, b: string) => number } | null = null;

  constructor(private opts: { seed: number; ideal?: boolean }) {
    this.rng = new Rng(opts.seed);
  }

  /** Asked for many times in every step, so the list is only made again when something comes or goes. */
  get parts(): readonly Part[] { return (this.listed ??= [...this.present].map((id) => this.made.get(id)!)); }
  private listed: Part[] | null = null;
  private get grid() { return this.parts.find((p) => p.spec.kind === 'grid'); }
  part(id: string): Part | undefined { return this.present.has(id) ? this.made.get(id) : undefined; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  hasTerminal(terminal: string): boolean {
    if (isHole(terminal)) return this.board && isRealHole(terminal);
    const p = this.part(partOf(terminal));
    return !!p && TERMINALS[p.spec.kind].some((t) => `${p.id}.${t.pin}` === terminal);
  }

  /** Whether a terminal is a port for a hose. */
  isAir(terminal: string): boolean {
    let port = this.ports.get(terminal);
    if (port === undefined) {
      const p = isHole(terminal) ? undefined : this.part(partOf(terminal));
      port = !!p && isPort(p.spec.kind, terminal.slice(p.id.length + 1));
      if (p) this.ports.set(terminal, port); // ids are never used twice, so this stays true
    }
    return port;
  }
  private ports = new Map<string, boolean>();

  /** The piece of metal a terminal belongs to. Everything in one breadboard strip is one node. */
  private node(terminal: string): string {
    if (!this.board) return terminal;
    if (isHole(terminal)) return strip(terminal);
    const p = this.part(partOf(terminal));
    if (!p?.holes) return terminal;
    return strip(p.holes[TERMINALS[p.spec.kind].findIndex((t) => `${p.id}.${t.pin}` === terminal)]);
  }
  /** Whether two terminals are the same metal, without counting wires. */
  sameMetal(a: string, b: string) { return this.node(a) === this.node(b); }

  /** Holes with a leg or a wire in them. */
  takenHoles(except?: string): Set<string> {
    const taken = new Set(this.wires.flatMap((w) => [w.a, w.b]).filter(isHole));
    for (const p of this.parts) if (p.holes && p.id !== except) for (const h of p.holes) taken.add(h);
    return taken;
  }
  /** Where a wire aimed at this terminal would really go: a hole only takes one thing. Null when the strip is full. */
  freeEnd(terminal: string): string | null {
    if (!isHole(terminal)) return terminal;
    const taken = this.takenHoles();
    if (!taken.has(terminal)) return terminal;
    const at = holeAt(terminal), far = (h: string) => Math.hypot(holeAt(h).x - at.x, holeAt(h).z - at.z);
    return stripHoles(terminal).filter((h) => !taken.has(h)).sort((p, q) => far(p) - far(q))[0] ?? null;
  }

  // ---- edits (undoable) ----

  addPart(spec: PartSpec, x: number, z: number, rot = 0, holes?: [string, string]): string {
    this.checkpoint();
    const id = `p${this.nextId++}`;
    const actual = this.opts.ideal ? nominalValue(spec) : actualValue(spec, this.rng);
    const part: Part = { id, spec, x, z, rot, holes, actual, closed: false, stress: 0, failed: false };
    if (spec.kind === 'motor' || spec.kind === 'motor3') { part.fit = newFit(MACHINES[spec.machine]); part.run = newRun(); }
    if (spec.kind === 'hbridge') part.gates = [false, false, false, false];
    Object.assign(part, newLab(spec));
    this.made.set(id, part);
    this.present.add(id); this.listed = null;
    return id;
  }

  /** sameStep joins this to the edit before it, so one undo takes back both. */
  movePart(id: string, x: number, z: number, rot: number, holes?: [string, string], sameStep = false) {
    const p = this.part(id);
    if (!p || (p.x === x && p.z === z && p.rot === rot && p.holes?.join() === holes?.join())) return;
    if (sameStep) this.revision++; else this.checkpoint();
    Object.assign(p, { x, z, rot, holes });
  }

  removePart(id: string) {
    if (!this.present.has(id)) return;
    this.checkpoint();
    this.present.delete(id); this.listed = null;
    this.wires = this.wires.filter((w) => partOf(w.a) !== id && partOf(w.b) !== id);
    this.dropLostProbes();
  }

  /** Puts a new part where an old one of the same kind is, leads and all. */
  swapPart(id: string, spec: PartSpec): string | null {
    const old = this.part(id);
    if (!old || old.spec.kind !== spec.kind) return null;
    const wires = this.wires, next = this.addPart(spec, old.x, old.z, old.rot, old.holes); // this is the one checkpoint
    const move = (t: string) => (partOf(t) === id ? next + t.slice(id.length) : t);
    if (old.program) this.part(next)!.program = old.program; // a new PLC gets the same program
    if (old.set !== undefined) this.part(next)!.set = old.set;
    if (old.fit) this.part(next)!.fit = old.fit; // a new motor in the same machine, whatever else is wrong with it
    this.present.delete(id); this.listed = null;
    this.wires = wires.map((w) => ({ ...w, a: move(w.a), b: move(w.b) }));
    for (const c of ['red', 'black'] as const) if (this.meter[c]) this.meter[c] = move(this.meter[c]!);
    return next;
  }

  /** Changes how a machine is set up: gears, belt tension, load. */
  fit(id: string, change: Fit) {
    const p = this.part(id);
    if (!p?.fit) return;
    this.checkpoint();
    p.fit = { ...p.fit, ...change };
  }

  addWire(from: string, to: string, colour: WireColour): string | null {
    if (from === to || !this.hasTerminal(from) || !this.hasTerminal(to) || this.isAir(from) !== this.isAir(to)) return null;
    const a = this.freeEnd(from), b = this.freeEnd(to);
    if (!a || !b || a === b) return null;
    if (this.wires.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return null;
    this.checkpoint();
    const id = `w${this.nextId++}`;
    this.wires = [...this.wires, { id, a, b, colour }];
    return id;
  }

  removeWire(id: string) {
    if (!this.wires.some((w) => w.id === id)) return;
    this.checkpoint();
    this.wires = this.wires.filter((w) => w.id !== id);
  }

  recolourWire(id: string, colour: WireColour) {
    const wire = this.wires.find((w) => w.id === id);
    if (!wire || wire.colour === colour) return;
    this.checkpoint();
    this.wires = this.wires.map((w) => (w.id === id ? { ...w, colour } : w));
  }

  undo(): boolean { return this.step(this.past, this.future); }
  redo(): boolean { return this.step(this.future, this.past); }
  /** Makes the current layout the starting point, so undo cannot empty the desk. */
  clearHistory() { this.past = []; this.future = []; }

  private layout(): Layout {
    return { parts: this.parts.map(({ id, x, z, rot, holes, fit }) => ({ id, x, z, rot, holes, fit })), wires: this.wires };
  }
  private checkpoint() {
    this.past.push(this.layout());
    if (this.past.length > 200) this.past.shift();
    this.future = [];
    this.wakeSupply();
    this.revision++;
  }
  /** A supply that shut down tries again once somebody has changed something. */
  private wakeSupply() { for (const p of this.parts) if (p.tripped && p.spec.kind === 'psu') { p.tripped = false; p.strain = 0; } }
  private step(from: Layout[], to: Layout[]): boolean {
    const target = from.pop();
    if (!target) return false;
    to.push(this.layout());
    this.present = new Set(target.parts.map((p) => p.id)); this.listed = null;
    for (const p of target.parts) Object.assign(this.made.get(p.id)!, p);
    this.wires = target.wires;
    this.dropLostProbes();
    this.revision++;
    return true;
  }
  private dropLostProbes() {
    for (const colour of ['red', 'black'] as const) {
      const at = this.meter[colour];
      if (at && !this.hasTerminal(at)) this.meter[colour] = null;
    }
  }

  // ---- operation (not undoable, like real life) ----

  setSwitch(id: string, closed: boolean) {
    const p = this.part(id);
    if (!p || (closed && p.locked)) return;
    p.closed = closed;
    if (!closed) this.wakeSupply();
    this.revision++;
  }
  /** A padlock on the isolator. It only fits while that is off. */
  setLock(id: string, locked: boolean) { const p = this.part(id); if (p?.spec.kind === 'isolator' && !(locked && p.closed)) p.locked = locked; }
  /** A finger on a button, or a turn of a selector. */
  press(id: string, down: boolean) { this.tamperPart(id, { pressed: down }); }
  setKnob(id: string, set: number) { this.tamperPart(id, { set }); }
  /** Loads a program. The PLC starts again from nothing. */
  load(id: string, program: Rung[]) { this.tamperPart(id, { program, memory: undefined, on: undefined }); }
  setGate(id: string, gate: number, closed: boolean) {
    const p = this.part(id);
    if (p?.gates) { p.gates = p.gates.map((g, i) => (i === gate ? closed : g)); this.revision++; }
  }
  /** Opens every switch. Returns whether any of them was on. */
  powerOff(): boolean {
    const on = this.parts.filter((p) => isMain(p) && p.closed);
    for (const p of on) this.setSwitch(p.id, false);
    return on.length > 0;
  }
  placeProbe(colour: 'red' | 'black', terminal: string | null) {
    this.meter[colour] = terminal && this.hasTerminal(terminal) ? terminal : null;
  }
  /** Hidden damage, for setting up a fault. Not undoable. */
  tamperPart(id: string, change: Partial<Part>) { const p = this.made.get(id); if (p) { Object.assign(p, change); this.revision++; } }
  tamperWire(id: string, change: Partial<Wire>) { this.wires = this.wires.map((w) => (w.id === id ? { ...w, ...change } : w)); this.revision++; }
  burnt(wireId: string) { return (this.leadStress.get(wireId) ?? 0) >= 1; }
  replaceMeterFuse() { this.meter.fuseBlown = false; this.meter.fuseStress = 0; }

  // ---- simulation ----

  private solved() {
    const { mode, red, black, fuseBlown, fine } = this.meter;
    // Asked thousands of times a second, so the fields are compared one by one instead of glued into a key.
    const c = this.cache;
    if (!c || c.revision !== this.revision || c.mode !== mode || c.red !== red || c.black !== black || c.fuseBlown !== fuseBlown || c.fine !== fine) {
      const node = (t: string) => this.node(t), meter = { ...this.meter, red: red && this.node(red), black: black && this.node(black) };
      const transistors = this.parts.filter((p) => p.spec.kind === 'transistor' && !p.failed), on = new Set<string>();
      let elements: Element[], result: ReturnType<typeof measure>;
      // Each transistor that gets base current is switched on, which may feed the next one.
      for (;;) {
        elements = [...this.leads(), ...this.parts.flatMap((p) => (p.spec.kind === 'psu' && !this.fed ? [] : toElements(p, node, on)))];
        result = measure(elements, meter);
        const next = transistors.find((p) => !on.has(p.id) && result.solution.amps(`${p.id}:base`) > TRANSISTOR.onAmps);
        if (!next) break;
        on.add(next.id);
      }
      return (this.cache = { revision: this.revision, mode, red, black, fuseBlown, fine, elements, ...result });
    }
    return c;
  }
  /** The 24 V supply of a cabinet hangs behind its isolator. On a desk it has its own plug. */
  /** Whether the isolator lets the mains through to the 24 V supply. Always so where there is none. */
  get fed() { const q = this.parts.filter((p) => p.spec.kind === 'isolator'); return !q.length || q.some((p) => p.closed); }
  /** The 400 V side of the same metal, or null where there is no grid. */
  private ac(): AcSolution | null {
    const grid = this.grid;
    if (!grid) return null;
    const { mode, red, black, fuseBlown } = this.meter, inLine = inSeries(mode) && red && black && !fuseBlown;
    const probes = inLine ? `${mode}${red}${black}` : '', c = this.acCache;
    if (!c || c.revision !== this.revision || c.spin !== this.spin || c.probes !== probes) {
      const node = (t: string) => this.node(t);
      const solution = solveAc([
        ...this.whole().map((w) => ({ kind: 'link' as const, id: w.id, a: node(w.a), b: node(w.b), ohms: CLIP_LEAD.ohms })), ...this.bare().map((l) => ({ kind: 'link' as const, ...l })),
        ...this.parts.flatMap((p) => acElements(p, node)), ...(inLine ? [{ kind: 'link' as const, id: 'meter', a: node(red), b: node(black), ohms: meterOhms(mode) }] : []),
      ], node(`${grid.id}.N`));
      this.acCache = { revision: this.revision, spin: this.spin, probes, solution };
      return solution;
    }
    return c.solution;
  }
  /** V rms between two terminals on the 400 V side, 0 where one of them is not tied to the grid. */
  acBetween(a: string, b: string): number { return this.ac()?.between(this.node(a), this.node(b)) ?? 0; }
  /** A rms through a wire or one path inside a part. */
  acAmps(id: string): number { return this.ac()?.amps(id) ?? 0; }

  /** Whether a lead is one of the fat ones: it goes from bolt to bolt. */
  thick(w: Pick<Wire, 'a' | 'b'>) { return this.stud(w.a) && this.stud(w.b); }
  private stud(terminal: string) { const p = isHole(terminal) ? undefined : this.part(partOf(terminal)); return !!p && !!TERMINALS[p.spec.kind].find((t) => `${p.id}.${t.pin}` === terminal)?.stud; }
  private ohms(w: Wire) { return this.car && this.thick(w) ? CAR.thickOhms : CLIP_LEAD.ohms; }
  private get car() { return this.parts.some((p) => p.spec.kind === 'accu'); }

  private whole() { return this.wires.filter((w) => !w.broken && !this.burnt(w.id) && !this.isAir(w.a)); }
  /** Where bare copper touches the frame, and with it the earth. */
  private bare() { const { grid } = this; return grid ? this.whole().filter((w) => w.chafed).map((w) => ({ id: `${w.id}:earth`, a: this.node(w.b), b: this.node(`${grid.id}.PE`), ohms: CHAFED_OHMS })) : []; }
  private leads(): Element[] {
    return [...this.whole().map((w): Element => ({ kind: 'resistor', id: w.id, a: this.node(w.a), b: this.node(w.b), ohms: this.ohms(w) })), ...this.bare().map((l): Element => ({ kind: 'resistor', ...l }))];
  }

  reading(): Reading {
    const { reading } = this.solved(), { mode, red, black, fine } = this.meter;
    if (mode === 'off' || !red || !black || !this.ac()) return reading;
    const volts = this.acBetween(red, black);
    if (mode === 'acv') return { ...reading, value: volts, ...formatReading(volts, mode, 0, fine) };
    // A good meter refuses to measure ohms on a live phase.
    return (mode === 'ohm' || mode === 'cont') && volts > 1 ? { ...reading, value: Infinity, text: 'OL', live: true, beep: false } : reading;
  }

  /** Current through one path inside a part. */
  pathAmps(id: string): number { return this.solved().solution.amps(id); }

  /** Current through a wire, from its a end to its b end. */
  wireAmps(id: string): number { return this.solved().solution.amps(id) || this.acAmps(id); }

  state(id: string): Load {
    const p = this.part(id);
    if (!p) return { amps: 0, volts: 0, watts: 0 };
    if (isPower(p) && p.spec.kind !== 'contactor') return this.heavy(p);
    const { solution } = this.solved();
    const [t1, t2] = TERMINALS[p.spec.kind];
    if (!t1) return { amps: 0, volts: 0, watts: 0 };
    const volts = solution.volts(this.node(`${id}.${t1.pin}`)) - solution.volts(this.node(`${id}.${t2.pin}`));
    const amps = p.spec.kind === 'motor' ? -solution.amps(id) || 0 : solution.amps(id); // a motor counts as a source inside
    return { amps, volts, watts: Math.abs(volts * amps) };
  }

  /** The biggest of three phase currents, and the voltage between the first two. */
  private heavy(p: Part): Load {
    const poles = PHASE_PINS[p.spec.kind], ids = poles ? poles.map((_, i) => `${p.id}:${i}`) : p.spec.kind === 'grid' ? ['L1', 'L2', 'L3'].map((l) => `feed:${this.node(`${p.id}.${l}`)}`) : [p.id];
    const amps = Math.max(...ids.map((id) => this.acAmps(id))), [t1, t2] = TERMINALS[p.spec.kind], volts = this.acBetween(`${p.id}.${t1.pin}`, `${p.id}.${t2.pin}`);
    return { amps, volts, watts: Math.sqrt(3) * amps * volts };
  }

  /** Current along each path through a part, for drawing. */
  paths(id: string): { id: string; from: string; to: string; amps: number }[] {
    const p = this.part(id), { solution } = this.solved();
    return p ? pathsOf(p).map((x) => ({ id: x.id, from: `${id}.${x.from}`, to: `${id}.${x.to}`, amps: (p.spec.kind === 'motor' ? -1 : 1) * solution.amps(x.id) })) : [];
  }
  /** V between two terminals, or 0 where nothing ties them together. */
  between(a: string, b: string): number {
    const { solution } = this.solved(), p = this.node(a), q = this.node(b);
    return solution.connected(p, q) ? solution.volts(p) - solution.volts(q) : 0;
  }
  /** V of a fresh battery like the one on the desk. */
  get supply(): number { const b = this.parts.find(isBattery); return b ? nominalValue(b.spec) : 9; }

  /** A. The part of an LED's current that makes light: none in one that is burnt or shorted inside. */
  light(id: string): number {
    const p = this.part(id);
    return !p || p.spec.kind !== 'led' || p.failed || p.fault ? 0 : Math.max(this.state(id).amps, 0);
  }

  /** Voltage against battery minus, or null where nothing ties the terminal to the battery. */
  voltsAt(terminal: string): number | null {
    const battery = this.parts.find(isBattery);
    if (!battery || !this.hasTerminal(terminal)) return null;
    const { solution } = this.solved(), ground = this.node(`${battery.id}.-`), at = this.node(terminal);
    return solution.connected(at, ground) ? solution.volts(at) - solution.volts(ground) : null;
  }

  /** Every stretch of joined metal in use, wires included, with its voltage against battery minus. */
  nets(): { terminals: string[]; volts: number | null }[] {
    const root = new Map<string, string>(), find = (n: string): string => (root.get(n) === n ? n : find(root.get(n)!));
    const used = new Map<string, string>(); // terminal to node
    const add = (t: string) => { const n = this.node(t); used.set(t, n); if (!root.has(n)) root.set(n, n); return n; };
    for (const w of this.wires) { const a = add(w.a), b = add(w.b); if (!w.broken && !this.burnt(w.id)) root.set(find(a), find(b)); }
    for (const p of this.parts) if (p.holes) p.holes.forEach(add);
    const nets = new Map<string, string[]>();
    for (const [t, n] of used) nets.set(find(n), [...(nets.get(find(n)) ?? []), t]);
    return [...nets.values()].map((terminals) => ({ terminals, volts: this.voltsAt(terminals[0]) }));
  }

  /** Current along the breadboard's own metal, worked out from what goes in and out at each hole. */
  stripFlows(): StripFlow[] {
    const into = new Map<string, number>();
    const put = (hole: string | null, amps: number) => { if (hole && isHole(hole)) into.set(hole, (into.get(hole) ?? 0) + amps); };
    for (const w of this.wires) { const i = this.wireAmps(w.id); put(w.a, -i); put(w.b, i); }
    for (const p of this.parts) if (p.holes) { const i = this.state(p.id).amps * (isBattery(p) ? -1 : 1); put(p.holes[0], -i); put(p.holes[1], i); }
    if (inSeries(this.meter.mode)) { const i = this.reading().value; put(this.meter.red, -i); put(this.meter.black, i); }
    const strips = new Map<string, string[]>();
    for (const h of into.keys()) strips.set(strip(h), [...(strips.get(strip(h)) ?? []), h]);
    const flows: StripFlow[] = [];
    for (const holes of strips.values()) {
      const along = (h: string) => (isRail(h) ? holeAt(h).x : holeAt(h).z);
      holes.sort((a, b) => along(a) - along(b));
      let sum = 0;
      for (let i = 1; i < holes.length; i++) { sum += into.get(holes[i - 1])!; flows.push({ from: holes[i - 1], to: holes[i], amps: sum }); }
    }
    return flows;
  }

  /** Moves everything on: machines, relays, heating. Returns whatever was destroyed meanwhile. */
  tick(dt: number): FailureEvent[] {
    const moving = this.parts.some((p) => p.run || p.spec.kind === 'relay' || p.on || p.go || p.drive || isPower(p)), steps = moving ? Math.max(1, Math.ceil(dt / 0.021)) : 1;
    const events: FailureEvent[] = [];
    for (let i = 0; i < steps; i++) events.push(...this.step1(dt / steps));
    return events;
  }

  private step1(dt: number): FailureEvent[] {
    const events: FailureEvent[] = [];
    const heat = (stress: number, ratio: number, seconds: number) =>
      ratio > 1 ? stress + ((ratio - 1) * dt) / seconds : stress * Math.exp((-2 * dt) / seconds);

    // A short makes the supply shut down before anything else has time to burn.
    const cut = this.parts.filter((p) => p.spec.kind === 'psu' && !p.tripped && Math.abs(this.state(p.id).amps) > PSU.maxAmps * 3);
    if (cut.length) return cut.map((p) => { const load = this.state(p.id); p.tripped = true; this.revision++; return { partId: p.id, what: p.spec, ...load }; });

    const loads = this.parts.map((p) => [p, this.state(p.id)] as const);
    const leads = this.wires.map((w) => [w.id, this.wireAmps(w.id)] as const);
    const meterAmps = inSeries(this.meter.mode) ? this.reading().value || this.acAmps('meter') : 0;

    for (const [p, load] of loads) {
      if (p.failed) continue;
      const { ratio, heatSeconds } = overload(p.spec, load);
      p.stress = heat(p.stress, ratio, heatSeconds);
      if (p.stress >= 1) {
        p.stress = 1;
        p.failed = true;
        const earth = p.spec.kind === 'fuses' && this.wires.some((w) => w.chafed && this.acAmps(`${w.id}:earth`) > 100);
        if (p.spec.kind === 'fuses') { const { amps } = p.spec; p.blown = [0, 1, 2].map((i) => !!p.blown?.[i] || this.acAmps(`${p.id}:${i}`) > amps * FUSES3.holds); }
        this.revision++;
        events.push({ partId: p.id, what: p.spec, ...load, ...(earth ? { earth } : {}) });
      }
    }
    const { car } = this, usual = this.ac() ? CABLE_AMPS : car ? CAR.leadAmps : LEAD_LIMIT.maxAmps;
    for (const [id, amps] of leads) {
      const limit = car && Math.abs(amps) > usual && this.thick(this.wires.find((w) => w.id === id)!) ? CAR.thickAmps : usual;
      const before = this.leadStress.get(id) ?? 0;
      if (before >= 1 || (before === 0 && Math.abs(amps) <= limit)) continue;
      const now = heat(before, (amps / limit) ** 2, LEAD_LIMIT.heatSeconds);
      // Whatever broke the circuit first in this step has already saved the lead.
      if (now >= 1 && events.length) { this.leadStress.set(id, 0.9); continue; }
      this.leadStress.set(id, Math.min(now, 1));
      if (now >= 1) { this.revision++; events.push({ partId: id, what: { kind: 'wire', ...(car ? { amps: limit } : {}) }, amps: Math.abs(amps), volts: Math.abs(amps) * CLIP_LEAD.ohms, watts: amps * amps * CLIP_LEAD.ohms }); }
    }
    const m = this.meter;
    if (!m.fuseBlown) {
      m.fuseStress = heat(m.fuseStress, (meterAmps / meterFuse(m.mode)) ** 2, MULTIMETER.fuseHeatSeconds);
      if (m.fuseStress >= 1) {
        m.fuseBlown = true;
        const volts = meterAmps * meterOhms(m.mode);
        events.push({ partId: 'meter', what: { kind: 'meterFuse' }, amps: Math.abs(meterAmps), volts, watts: Math.abs(volts * meterAmps) });
      }
    }
    for (const [p, load] of loads) if (p.run) this.turn(p, load.amps, dt);
    const plant = stepPlant(this, dt);
    if (plant.changed) this.revision++;
    events.push(...plant.events);
    if (stepEngine(this, dt)) this.revision++;
    const lab = stepLab(this, dt);
    if (lab.changed) this.revision++;
    events.push(...lab.events);
    events.push(...this.relays());
    return events;
  }

  private turn(p: Part, amps: number, dt: number) {
    if (p.spec.kind === 'motor3') { this.turn3(p, dt); return; }
    if (p.spec.kind !== 'motor' || !p.fit || !p.run) return;
    const powered = Math.abs(amps) > 0.01 && !p.failed, before = p.run;
    if (!powered && before.omega === 0 && before.out === 0) return;
    p.run = stepMachine(p.spec.machine, p.fit, before, powered ? MOTOR.k * amps : 0, powered ? MOTOR.k ** 2 / p.actual : 0, powered, dt);
    if (Math.abs(p.run.omega - before.omega) > 1e-4 || p.run.height !== before.height) this.revision++;
  }

  /** A cage motor follows the turning field. Its push changes quickly with its speed, so it moves in small steps. */
  private turn3(p: Part, dt: number) {
    if (p.spec.kind !== 'motor3' || !p.fit || !p.run) return;
    const { v1, v2 } = this.ac()?.sequence(p.id) ?? { v1: 0, v2: 0 }, before = p.run, powered = !p.failed && v1 + v2 > 1;
    if (!powered && before.omega === 0 && before.out === 0) return;
    const push = (omega: number) => (powered ? motorTorque(v1, v2, 1 - omega / MOTOR3.syncRad) : 0);
    for (let i = 0; i < 4; i++) {
      const w = p.run.omega, torque = push(w), damping = Math.max(0, torque - push(w + 0.5)) * 2;
      p.run = stepMachine(p.spec.machine, p.fit, p.run, torque, damping, powered, dt / 4);
    }
    if (Math.abs(p.run.omega - before.omega) > 1e-3) this.spin++;
  }

  /** Lets the armatures follow their coils, and works out what a coil does when its current is cut. */
  private relays(): FailureEvent[] {
    const events: FailureEvent[] = [];
    for (const p of this.parts) {
      if (p.spec.kind !== 'relay' || p.failed) continue;
      const { amps, volts } = this.state(p.id), before = p.coil ?? 0;
      if (Math.abs(before) > 0.005 && Math.abs(amps) < Math.abs(before) * 0.3) events.push(...this.kickBack(p, before));
      p.coil = amps;
      const closed = Math.abs(volts) > (p.closed ? RELAY.dropVolts : RELAY.pullVolts);
      if (closed !== p.closed) { p.closed = closed; this.revision++; }
    }
    return events;
  }
  /** A coil keeps its current going for a moment, whatever is in the way. Only stray capacitance limits the voltage that takes. */
  private kickBack(relay: Part, amps: number): FailureEvent[] {
    const pushes = Math.sqrt(RELAY.coilHenry / RELAY.strayFarad), [a1, a2] = ['a1', 'a2'].map((pin) => this.node(`${relay.id}.${pin}`));
    const now = solve([...this.solved().elements.filter((e) => e.id !== relay.id), { kind: 'source', id: relay.id, plus: a2, minus: a1, volts: amps * pushes, ohms: pushes }]);
    this.kick = { volts: Math.abs(now.volts(a2) - now.volts(a1)), count: (this.kick?.count ?? 0) + 1, between: (a, b) => (now.connected(this.node(a), this.node(b)) ? now.volts(this.node(a)) - now.volts(this.node(b)) : 0) };
    return this.parts.flatMap((q) => {
      if (q.spec.kind !== 'transistor' || q.failed) return [];
      const c = this.node(`${q.id}.c`), e = this.node(`${q.id}.e`), volts = now.connected(c, e) ? now.volts(c) - now.volts(e) : 0;
      if (volts < TRANSISTOR.maxVolts) return [];
      q.failed = true; q.stress = 1; this.revision++;
      return [{ partId: q.id, what: q.spec, amps, volts, watts: amps * volts }];
    });
  }

  /** An independent copy, for looking ahead without touching the real bench. */
  clone(): Bench {
    const copy = new Bench(this.opts);
    copy.wires = this.wires;
    copy.meter = { ...this.meter };
    for (const p of this.parts) copy.made.set(p.id, { ...p });
    copy.present = new Set(this.present);
    copy.nextId = this.nextId;
    copy.board = this.board;
    copy.leadStress = new Map(this.leadStress); copy.air = new Map(this.air);
    return copy;
  }
}
