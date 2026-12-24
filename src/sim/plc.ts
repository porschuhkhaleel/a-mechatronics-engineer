/** A small PLC. One scan reads the inputs, runs the ladder from top to bottom, and writes the outputs. */
export interface Contact { kind: 'no' | 'nc'; bit: string }
export type Coil = 'coil' | 'set' | 'reset' | 'ton' | 'tof' | 'ctu' | 'ctd';
export interface Output { kind: Coil; bit: string; /** Seconds for a timer, pieces for a counter. */ preset?: number }
/** Blocks are in series. The contacts inside one block are side by side, in parallel. */
export interface Rung { blocks: Contact[][]; out: Output }

export const INPUTS = ['I0', 'I1', 'I2', 'I3', 'I4', 'I5'], OUTPUTS = ['Q0', 'Q1', 'Q2', 'Q3'];
const eight = (letter: string, n: number) => [...Array(n).keys()].map((i) => letter + i);
const MEMORY = eight('M', 8), TIMERS = eight('T', 4), COUNTERS = eight('C', 4);
/** Bits a contact can look at, and bits each kind of output can write. */
export const READABLE = [...INPUTS, ...OUTPUTS, ...MEMORY, ...TIMERS, ...COUNTERS];
export const WRITABLE: Record<Coil, string[]> = {
  coil: [...OUTPUTS, ...MEMORY], set: [...OUTPUTS, ...MEMORY], reset: [...OUTPUTS, ...MEMORY, ...TIMERS, ...COUNTERS], ton: TIMERS, tof: TIMERS, ctu: COUNTERS, ctd: COUNTERS,
};

export interface Memory {
  bits: Record<string, boolean>;
  /** Seconds each timer has been running, and what each counter stands at. */
  times: Record<string, number>; counts: Record<string, number>;
  /** Whether a counter's rung was on in the last scan, by rung number. */
  last: Record<number, boolean>;
}
export const freshMemory = (): Memory => ({ bits: {}, times: {}, counts: {}, last: {} });
/** What conducted in the last scan: each contact, how far power got after each block, and the output. */
export interface Live { blocks: boolean[][]; reach: boolean[]; out: boolean }

export function scan(program: Rung[], before: Memory, inputs: Set<string>, dt: number): { mem: Memory; live: Live[] } {
  const mem: Memory = { bits: { ...before.bits }, times: { ...before.times }, counts: { ...before.counts }, last: { ...before.last } }, { bits, times, counts } = mem;
  for (const i of INPUTS) bits[i] = inputs.has(i);
  const live = program.map((rung, n) => {
    const blocks = rung.blocks.map((b) => b.map((c) => !!bits[c.bit] === (c.kind === 'no')));
    let on = true;
    const reach = blocks.map((b) => (on = on && b.some(Boolean)));
    write(rung.out, on, n);
    return { blocks, reach, out: on };
  });
  return { mem, live };

  function write({ kind, bit, preset = 1 }: Output, on: boolean, n: number) {
    if (!WRITABLE[kind].includes(bit)) return;
    const edge = on && !mem.last[n];
    switch (kind) {
      case 'coil': bits[bit] = on; break;
      case 'set': if (on) bits[bit] = true; break;
      case 'reset': if (on) { bits[bit] = false; if (bit in times) times[bit] = 0; if (bit in counts) counts[bit] = 0; } break;
      case 'ton': times[bit] = on ? Math.min((times[bit] ?? 0) + dt, preset) : 0; bits[bit] = on && times[bit] >= preset - 1e-9; break;
      case 'tof':
        times[bit] = on || !bits[bit] ? 0 : (times[bit] ?? 0) + dt;
        bits[bit] = on || (!!bits[bit] && times[bit] < preset - 1e-9);
        break;
      case 'ctu': case 'ctd': {
        counts[bit] = Math.max(0, (counts[bit] ?? 0) + (edge ? (kind === 'ctu' ? 1 : -1) : 0));
        const full = kind === 'ctu' ? preset : program.find((r) => r.out.kind === 'ctu' && r.out.bit === bit)?.out.preset ?? preset;
        bits[bit] = counts[bit] >= full;
        mem.last[n] = on;
      }
    }
  }
}

/** Two rungs that both drive one coil: legal, and nearly always a mistake. */
export const fighting = (program: Rung[]) => program.map((r) => r.out).filter((o) => o.kind === 'coil').map((o) => o.bit).find((b, i, all) => all.indexOf(b) !== i) ?? null;
