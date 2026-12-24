import { CLIP_LEAD, MULTIMETER } from '../content/partsData';
import { measure, newMeter, type Meter, type Reading } from './multimeter';
import { TERMINALS, actualValue, nominalValue, overload, toElement, type Load, type Part, type PartSpec } from './parts';
import { Rng } from './rng';
import type { Element, Solution } from './solver';

export type WireColour = 'red' | 'black' | 'yellow' | 'green' | 'blue' | 'white';
export const WIRE_COLOURS: WireColour[] = ['red', 'black', 'yellow', 'green', 'blue', 'white'];

export interface Wire { id: string; a: string; b: string; colour: WireColour }

/** Something was destroyed. Carries the real numbers so the game can explain why. */
export interface FailureEvent extends Load {
  partId: string;
  what: PartSpec | { kind: 'meterFuse' };
}

interface Layout { parts: Pick<Part, 'id' | 'x' | 'z' | 'rot'>[]; wires: Wire[] }

export const partOf = (terminal: string) => terminal.slice(0, terminal.lastIndexOf('.'));

/** Everything on the desk that has electrical meaning, plus undo history. */
export class Bench {
  wires: Wire[] = [];
  meter: Meter = newMeter();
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
    const p = this.part(partOf(terminal));
    return !!p && TERMINALS[p.spec.kind].some((t) => `${p.id}.${t.pin}` === terminal);
  }

  // ---- edits (undoable) ----

  addPart(spec: PartSpec, x: number, z: number, rot = 0): string {
    this.checkpoint();
    const id = `p${this.nextId++}`;
    const actual = this.opts.ideal ? nominalValue(spec) : actualValue(spec, this.rng);
    this.made.set(id, { id, spec, x, z, rot, actual, closed: false, stress: 0, failed: false });
    this.present.add(id);
    return id;
  }

  movePart(id: string, x: number, z: number, rot: number) {
    const p = this.part(id);
    if (!p || (p.x === x && p.z === z && p.rot === rot)) return;
    this.checkpoint();
    Object.assign(p, { x, z, rot });
  }

  removePart(id: string) {
    if (!this.present.has(id)) return;
    this.checkpoint();
    this.present.delete(id);
    this.wires = this.wires.filter((w) => partOf(w.a) !== id && partOf(w.b) !== id);
    this.dropLostProbes();
  }

  addWire(a: string, b: string, colour: WireColour): string | null {
    if (a === b || !this.hasTerminal(a) || !this.hasTerminal(b)) return null;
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
    return { parts: this.parts.map(({ id, x, z, rot }) => ({ id, x, z, rot })), wires: this.wires };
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
  placeProbe(colour: 'red' | 'black', terminal: string | null) {
    this.meter[colour] = terminal && this.hasTerminal(terminal) ? terminal : null;
  }
  replaceMeterFuse() { this.meter.fuseBlown = false; this.meter.fuseStress = 0; }

  // ---- simulation ----

  private solved() {
    const { mode, red, black, fuseBlown } = this.meter;
    const key = `${this.revision}|${mode}|${red}|${black}|${fuseBlown}`;
    if (this.cache?.key !== key) {
      const elements: Element[] = this.wires.map((w) => ({ kind: 'resistor', id: w.id, a: w.a, b: w.b, ohms: CLIP_LEAD.ohms }));
      for (const p of this.parts) {
        const e = toElement(p);
        if (e) elements.push(e);
      }
      this.cache = { key, ...measure(elements, this.meter) };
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
    const volts = solution.volts(`${id}.${t1.pin}`) - solution.volts(`${id}.${t2.pin}`);
    const amps = solution.amps(id);
    return { amps, volts, watts: Math.abs(volts * amps) };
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
    return copy;
  }
}
