import { CLIP_LEAD, MULTIMETER } from '../content/partsData';
import { holeAt, isHole, isRail, isRealHole, strip, stripHoles } from './board';
import { measure, newMeter, type Meter, type Reading } from './multimeter';
import { TERMINALS, actualValue, nominalValue, overload, toElement, type Load, type Part, type PartSpec } from './parts';
import { Rng } from './rng';
import type { Element, Solution } from './solver';

export type WireColour = 'red' | 'black' | 'yellow' | 'green' | 'blue' | 'white';
export const WIRE_COLOURS: WireColour[] = ['red', 'black', 'yellow', 'green', 'blue', 'white'];

export interface Wire {
  id: string; a: string; b: string; colour: WireColour;
  /** Snapped inside its insulation: looks perfect, conducts nothing. */
  broken?: boolean;
}

/** Something was destroyed. Carries the real numbers so the game can explain why. */
export interface FailureEvent extends Load {
  partId: string;
  what: PartSpec | { kind: 'meterFuse' };
}

interface Layout { parts: Pick<Part, 'id' | 'x' | 'z' | 'rot' | 'holes'>[]; wires: Wire[] }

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
  private cache: { key: string; solution: Solution; reading: Reading } | null = null;
  private rng: Rng;

  constructor(private opts: { seed: number; ideal?: boolean }) {
    this.rng = new Rng(opts.seed);
  }

  get parts(): Part[] { return [...this.present].map((id) => this.made.get(id)!); }
  part(id: string): Part | undefined { return this.present.has(id) ? this.made.get(id) : undefined; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }

  hasTerminal(terminal: string): boolean {
    if (isHole(terminal)) return this.board && isRealHole(terminal);
    const p = this.part(partOf(terminal));
    return !!p && TERMINALS[p.spec.kind].some((t) => `${p.id}.${t.pin}` === terminal);
  }

  /** The piece of metal a terminal belongs to. Everything in one breadboard strip is one node. */
  private node(terminal: string): string {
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
    this.made.set(id, { id, spec, x, z, rot, holes, actual, closed: false, stress: 0, failed: false });
    this.present.add(id);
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
    this.present.delete(id);
    this.wires = this.wires.filter((w) => partOf(w.a) !== id && partOf(w.b) !== id);
    this.dropLostProbes();
  }

  addWire(from: string, to: string, colour: WireColour): string | null {
    if (from === to || !this.hasTerminal(from) || !this.hasTerminal(to)) return null;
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
    return { parts: this.parts.map(({ id, x, z, rot, holes }) => ({ id, x, z, rot, holes })), wires: this.wires };
  }
  private checkpoint() {
    this.past.push(this.layout());
    if (this.past.length > 200) this.past.shift();
    this.future = [];
    this.revision++;
  }
  private step(from: Layout[], to: Layout[]): boolean {
    const target = from.pop();
    if (!target) return false;
    to.push(this.layout());
    this.present = new Set(target.parts.map((p) => p.id));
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
    if (p) { p.closed = closed; this.revision++; }
  }
  /** Opens every switch. Returns whether any of them was on. */
  powerOff(): boolean {
    const on = this.parts.filter((p) => p.spec.kind === 'switch' && p.closed);
    for (const p of on) this.setSwitch(p.id, false);
    return on.length > 0;
  }
  placeProbe(colour: 'red' | 'black', terminal: string | null) {
    this.meter[colour] = terminal && this.hasTerminal(terminal) ? terminal : null;
  }
  /** Hidden damage, for setting up a fault. Not undoable. */
  tamperPart(id: string, change: Partial<Part>) { const p = this.made.get(id); if (p) { Object.assign(p, change); this.revision++; } }
  tamperWire(id: string, change: Partial<Wire>) { this.wires = this.wires.map((w) => (w.id === id ? { ...w, ...change } : w)); this.revision++; }
  replaceMeterFuse() { this.meter.fuseBlown = false; this.meter.fuseStress = 0; }

  // ---- simulation ----

  private solved() {
    const { mode, red, black, fuseBlown } = this.meter;
    const key = `${this.revision}|${mode}|${red}|${black}|${fuseBlown}`;
    if (this.cache?.key !== key) {
      const elements: Element[] = this.wires.filter((w) => !w.broken).map((w) => ({ kind: 'resistor', id: w.id, a: this.node(w.a), b: this.node(w.b), ohms: CLIP_LEAD.ohms }));
      for (const p of this.parts) {
        const e = toElement(p, (t) => this.node(t));
        if (e) elements.push(e);
      }
      this.cache = { key, ...measure(elements, { ...this.meter, red: red && this.node(red), black: black && this.node(black) }) };
    }
    return this.cache;
  }

  reading(): Reading { return this.solved().reading; }

  /** Current through a wire, from its a end to its b end. */
  wireAmps(id: string): number { return this.solved().solution.amps(id); }

  state(id: string): Load {
    const p = this.part(id);
    if (!p) return { amps: 0, volts: 0, watts: 0 };
    const { solution } = this.solved();
    const [t1, t2] = TERMINALS[p.spec.kind];
    const volts = solution.volts(this.node(`${id}.${t1.pin}`)) - solution.volts(this.node(`${id}.${t2.pin}`));
    const amps = solution.amps(id);
    return { amps, volts, watts: Math.abs(volts * amps) };
  }

  /** A. The part of an LED's current that makes light: none in one that is burnt or shorted inside. */
  light(id: string): number {
    const p = this.part(id);
    return !p || p.spec.kind !== 'led' || p.failed || p.fault ? 0 : Math.max(this.state(id).amps, 0);
  }

  /** Voltage against battery minus, or null where nothing ties the terminal to the battery. */
  voltsAt(terminal: string): number | null {
    const battery = this.parts.find((p) => p.spec.kind === 'battery9v');
    if (!battery || !this.hasTerminal(terminal)) return null;
    const { solution } = this.solved(), ground = this.node(`${battery.id}.-`), at = this.node(terminal);
    return solution.connected(at, ground) ? solution.volts(at) - solution.volts(ground) : null;
  }

  /** Every stretch of joined metal in use, wires included, with its voltage against battery minus. */
  nets(): { terminals: string[]; volts: number | null }[] {
    const root = new Map<string, string>(), find = (n: string): string => (root.get(n) === n ? n : find(root.get(n)!));
    const used = new Map<string, string>(); // terminal to node
    const add = (t: string) => { const n = this.node(t); used.set(t, n); if (!root.has(n)) root.set(n, n); return n; };
    for (const w of this.wires) { const a = add(w.a), b = add(w.b); if (!w.broken) root.set(find(a), find(b)); }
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
    for (const p of this.parts) if (p.holes) { const i = this.state(p.id).amps * (p.spec.kind === 'battery9v' ? -1 : 1); put(p.holes[0], -i); put(p.holes[1], i); }
    if (this.meter.mode === 'ma') { const i = this.reading().value; put(this.meter.red, -i); put(this.meter.black, i); }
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

  /** Advances heating. Returns whatever was destroyed during this step. */
  tick(dt: number): FailureEvent[] {
    const events: FailureEvent[] = [];
    const heat = (stress: number, ratio: number, seconds: number) =>
      ratio > 1 ? stress + ((ratio - 1) * dt) / seconds : stress * Math.exp((-2 * dt) / seconds);

    const loads = this.parts.map((p) => [p, this.state(p.id)] as const);
    const meterAmps = this.meter.mode === 'ma' ? this.reading().value : 0;

    for (const [p, load] of loads) {
      if (p.failed) continue;
      const { ratio, heatSeconds } = overload(p.spec, load);
      p.stress = heat(p.stress, ratio, heatSeconds);
      if (p.stress >= 1) {
        p.stress = 1;
        p.failed = true;
        this.revision++;
        events.push({ partId: p.id, what: p.spec, ...load });
      }
    }
    const m = this.meter;
    if (!m.fuseBlown) {
      m.fuseStress = heat(m.fuseStress, (meterAmps / MULTIMETER.fuseAmps) ** 2, MULTIMETER.fuseHeatSeconds);
      if (m.fuseStress >= 1) {
        m.fuseBlown = true;
        const volts = meterAmps * (MULTIMETER.shuntOhms + MULTIMETER.leadOhms);
        events.push({ partId: 'meter', what: { kind: 'meterFuse' }, amps: Math.abs(meterAmps), volts, watts: Math.abs(volts * meterAmps) });
      }
    }
    return events;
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
    return copy;
  }
}
