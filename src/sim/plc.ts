/** A small PLC in the manner of a Siemens S7-200. One scan reads the inputs, runs the networks from top to bottom, and writes the outputs. */
export interface Contact { kind: 'no' | 'nc'; bit: string }
/** Blocks are in series. The branches inside one block are side by side, in parallel. */
export interface Series { blocks: Branch[][] }
export type Branch = Contact | Series;
export type Coil = 'coil' | 'set' | 'reset' | 'ton' | 'tof' | 'ctu' | 'ctd' | 'ctud';
export type Pin = 'cd' | 'r' | 'ld';
export interface Output {
  kind: Coil; bit: string; /** Seconds for a timer, pieces for a counter. */ preset?: number;
  /** What reaches the other inputs of a counter box. */
  pins?: Partial<Record<Pin, Branch[][]>>;
}
/** One output and everything in front of it. same: it stands in the same network as the one before. */
export interface Rung extends Series { out: Output; same?: true }

/** The terminals of the PLC, and what the program calls them. */
export const INPUT_PINS = ['I0', 'I1', 'I2', 'I3', 'I4', 'I5'], OUTPUT_PINS = ['Q0', 'Q1', 'Q2', 'Q3'];
export const bitOf = (pin: string) => `${pin[0]}0.${pin[1]}`;
export const INPUTS = INPUT_PINS.map(bitOf), OUTPUTS = OUTPUT_PINS.map(bitOf);
export const PINS: Partial<Record<Coil, Pin[]>> = { ctu: ['r'], ctd: ['ld'], ctud: ['cd', 'r'] };
export const isTimer = (k: Coil) => k === 'ton' || k === 'tof', isCounter = (k: Coil) => k === 'ctu' || k === 'ctd' || k === 'ctud';

/** Milliseconds in one tick of a timer, or 0 where there is no such timer. As in the real one, the number decides. */
export const tick = (bit: string) => { const n = Number(/^T(\d{1,3})$/.exec(bit)?.[1] ?? -1), at = n >= 96 ? n - 96 : n - 32; return n < 32 || n > 255 || (n > 63 && n < 96) ? 0 : at === 0 ? 1 : at <= 4 ? 10 : 100; };
export const toSeconds = (bit: string, pt: number) => Math.round(pt * (tick(bit) || 100)) / 1000;
export const toTicks = (bit: string, seconds: number) => Math.round((seconds * 1000) / (tick(bit) || 100));

/** What is wrong with an address, in words, or nothing. as: a contact reads it, an output writes it. */
export function wrongAddress(as: 'contact' | Coil, bit: string): string {
  if (!bit) return 'An element has no address yet.';
  const timer = /^T\d{1,3}$/.test(bit), counter = /^C\d{1,3}$/.test(bit), m = /^(I|Q|M|SM)(\d{1,2})\.([0-7])$/.exec(bit);
  if (as !== 'contact' && isTimer(as)) return !timer ? 'A timer is called T37, T38 and so on.' : tick(bit) ? '' : `${bit} is another kind of timer. Use T37 or higher.`;
  if (as !== 'contact' && isCounter(as)) return counter && Number(bit.slice(1)) < 256 ? '' : 'A counter is called C0, C1 and so on.';
  if (timer || counter) return as === 'coil' || as === 'set' ? `${bit} belongs to a box, so a coil cannot write it.` : timer && !tick(bit) ? `${bit} is another kind of timer. Use T37 or higher.` : counter && Number(bit.slice(1)) > 255 ? 'Counters end at C255.' : '';
  if (!m) return `"${bit}" is not an address. They look like I0.0, Q0.0, M0.0, T37 or C0.`;
  if (as !== 'contact' && (m[1] === 'I' || m[1] === 'SM')) return m[1] === 'I' ? `${bit} is an input. The program can read it, but not write it.` : `${bit} belongs to the PLC itself.`;
  if (m[1] === 'I') return INPUTS.includes(bit) ? '' : 'This PLC has the inputs I0.0 to I0.5.';
  if (m[1] === 'Q') return OUTPUTS.includes(bit) ? '' : 'This PLC has the outputs Q0.0 to Q0.3.';
  if (m[1] === 'SM') return SPECIAL.includes(bit) ? '' : 'Of the special bits, this PLC has SM0.0, SM0.1 and SM0.5.';
  return Number(m[2]) < 32 ? '' : 'The memory ends at M31.7.';
}
/** Always on, on in the first scan only, and half a second off, half a second on. */
export const SPECIAL = ['SM0.0', 'SM0.1', 'SM0.5'];

export const isSeries = (b: Branch): b is Series => 'blocks' in b;
/** Changes every contact of some logic. */
export const eachContact = (blocks: Branch[][], change: (c: Contact) => Contact): Branch[][] => blocks.map((b) => b.map((x) => (isSeries(x) ? { blocks: eachContact(x.blocks, change) } : change(x))));
export const contactsOf = (blocks: Branch[][]): Contact[] => blocks.flatMap((b) => b.flatMap((x) => (isSeries(x) ? contactsOf(x.blocks) : [x])));

export interface Memory {
  bits: Record<string, boolean>;
  /** Seconds each timer has been running, and what each counter stands at. */
  times: Record<string, number>; counts: Record<string, number>;
  /** Whether each input of a counter was on in the last scan. */
  last: Record<string, boolean>;
  /** Seconds since the PLC started. */
  clock: number;
}
export const freshMemory = (): Memory => ({ bits: {}, times: {}, counts: {}, last: {}, clock: -1 });
const MOST = 32767;

export function scan(program: Rung[], before: Memory, inputs: Set<string>, dt: number): Memory {
  const mem: Memory = { bits: { ...before.bits }, times: { ...before.times }, counts: { ...before.counts }, last: { ...before.last }, clock: before.clock < 0 ? 0 : before.clock + dt }, { bits, times, counts, last } = mem;
  for (const i of INPUTS) bits[i] = inputs.has(i);
  bits['SM0.0'] = true; bits['SM0.1'] = before.clock < 0; bits['SM0.5'] = mem.clock % 1 >= 0.5;
  const flows = (blocks: Branch[][] = [[]]): boolean => blocks.every((b) => b.some((x) => (isSeries(x) ? flows(x.blocks) : !!bits[x.bit] === (x.kind === 'no'))));
  for (let i = 0; i < program.length;) { // the power in a network is worked out before anything in it is written
    let end = i + 1; while (program[end]?.same) end++;
    const group = program.slice(i, end).map(({ blocks, out }) => ({ out, on: flows(blocks), pin: (p: Pin) => !!out.pins?.[p] && flows(out.pins[p]) })).map((g) => ({ ...g, pins: Object.fromEntries((PINS[g.out.kind] ?? []).map((p) => [p, g.pin(p)])) as Partial<Record<Pin, boolean>> }));
    for (const { out, on, pins } of group) write(out, on, pins);
    i = end;
  }
  return mem;

  function write({ kind, bit, preset = 1 }: Output, on: boolean, pins: Partial<Record<Pin, boolean>>) {
    if (wrongAddress(kind, bit)) return;
    const edge = (name: string, now: boolean) => { const key = `${bit} ${name}`, up = now && !last[key]; last[key] = now; return up; };
    switch (kind) {
      case 'coil': bits[bit] = on; break;
      case 'set': if (on) bits[bit] = true; break;
      case 'reset': if (on) { bits[bit] = false; if (bit in times) times[bit] = 0; if (bit in counts) counts[bit] = 0; } break;
      case 'ton': times[bit] = on ? Math.min((times[bit] ?? 0) + dt, preset) : 0; bits[bit] = on && times[bit] >= preset - 1e-9; break;
      case 'tof':
        times[bit] = on || !bits[bit] ? 0 : (times[bit] ?? 0) + dt;
        bits[bit] = on || (!!bits[bit] && times[bit] < preset - 1e-9);
        break;
      default: {
        let n = counts[bit] ?? 0;
        const up = kind !== 'ctd' && edge('up', on), down = kind === 'ctd' ? edge('down', on) : kind === 'ctud' && edge('down', !!pins.cd);
        if (pins.r) n = 0; else if (pins.ld) n = preset; else n = Math.min(MOST, Math.max(0, n + (up ? 1 : 0) - (down ? 1 : 0)));
        counts[bit] = n; bits[bit] = kind === 'ctd' ? n === 0 : n >= preset;
      }
    }
  }
}

/** Two coils on one bit: legal, and nearly always a mistake. */
export const fighting = (program: { out: Output | null }[]) => program.flatMap((r) => (r.out?.kind === 'coil' && r.out.bit ? [r.out.bit] : [])).find((b, i, all) => all.indexOf(b) !== i) ?? null;
