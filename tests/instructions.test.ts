import { describe, expect, test } from 'vitest';
import { networksOf, programOf, programText, readText, toText, type Network } from '../src/sim/instructions';
import { branch, erase, layOut, newGrid, place, powerIn, readGrid, toolsFor, unfinished, written, type Tile } from '../src/sim/ladderGrid';
import { freshMemory, scan, type Branch, type Coil, type Output, type Rung } from '../src/sim/plc';
import { Rng } from '../src/sim/rng';
import { ALL_JOBS, plcPrograms } from '../src/content/jobs';

const no = (bit: string) => ({ kind: 'no' as const, bit }), nc = (bit: string) => ({ kind: 'nc' as const, bit });
const rung = (kind: Coil, bit: string, blocks: Branch[][], more: Partial<Output> = {}): Rung => ({ blocks, out: { kind, bit, ...more } });
const list = (...lines: string[]) => lines.map((l) => l.replace(/^(\S+)\s+(?=\S)/, (_, op) => `${op.padEnd(5)} `)).join('\n');
const read = (text: string) => { const { nets, mistakes } = readText(text); expect(mistakes).toEqual([]); return nets; };

const CASES: [string, Rung[], string][] = [
  ['start, stop, and a contact that holds itself', [rung('coil', 'Q0.0', [[no('I0.0'), no('Q0.0')], [nc('I0.1')]])], list('Network 1', 'LD I0.0', 'O Q0.0', 'AN I0.1', '= Q0.0')],
  ['two branches of two', [rung('coil', 'Q0.0', [[{ blocks: [[no('I0.0')], [nc('I0.1')]] }, { blocks: [[nc('I0.0')], [no('I0.1')]] }]])], list('Network 1', 'LD I0.0', 'AN I0.1', 'LDN I0.0', 'A I0.1', 'OLD', '= Q0.0')],
  ['side by side, further along', [rung('set', 'M0.0', [[no('I0.0')], [no('I0.1'), no('I0.2')]])], list('Network 1', 'LD I0.0', 'LD I0.1', 'O I0.2', 'ALD', 'S M0.0, 1')],
  ['a timer', [rung('ton', 'T37', [[no('M0.0')]], { preset: 5 })], list('Network 1', 'LD M0.0', 'TON T37, +50')],
  ['a fast timer counts in smaller steps', [rung('tof', 'T33', [[no('M0.0')]], { preset: 0.5 })], list('Network 1', 'LD M0.0', 'TOF T33, +50')],
  ['a counter with its reset', [rung('ctu', 'C0', [[no('I0.2')]], { preset: 5, pins: { r: [[no('I0.1')]] } })], list('Network 1', 'LD I0.2', 'LD I0.1', 'CTU C0, +5')],
  ['up, down and reset', [rung('ctud', 'C1', [[no('I0.0')]], { preset: 9, pins: { cd: [[no('I0.1')]], r: [[no('I0.2'), nc('M0.0')]] } })], list('Network 1', 'LD I0.0', 'LD I0.1', 'LD I0.2', 'ON M0.0', 'CTUD C1, +9')],
  ['two coils on one line', [rung('coil', 'Q0.0', [[no('I0.0')]]), { ...rung('coil', 'Q0.1', [[no('I0.0')]]), same: true }], list('Network 1', 'LD I0.0', '= Q0.0', '= Q0.1')],
  ['three outputs that part ways', [rung('coil', 'Q0.0', [[no('I0.0')], [no('I0.1')]]), { ...rung('coil', 'Q0.1', [[no('I0.0')], [no('I0.2')]]), same: true }, { ...rung('reset', 'M0.0', [[no('I0.0')], [nc('I0.3')]]), same: true }],
    list('Network 1', 'LD I0.0', 'LPS', 'A I0.1', '= Q0.0', 'LRD', 'A I0.2', '= Q0.1', 'LPP', 'AN I0.3', 'R M0.0, 1')],
  ['two networks', [rung('coil', 'M0.0', [[no('I0.0')]]), rung('coil', 'Q0.0', [[no('M0.0')]])], `${list('Network 1', 'LD I0.0', '= M0.0')}\n\n${list('Network 2', 'LD M0.0', '= Q0.0')}`],
];

describe('the instruction list', () => {
  test.each(CASES)('%s: written, read back, drawn, and read off the drawing', (_, program, text) => {
    expect(programText(program)).toBe(text);
    expect(programOf(read(text))).toEqual(program);
    for (const net of networksOf(program)) { const r = readGrid(layOut(net)); expect(r.trouble).toBeNull(); expect(programText(programOf([r.net]))).toBe(programText(programOf([net]))); expect(unfinished(layOut(net))).toBeNull(); }
  });
  test('small letters, loose spacing, comments and missing headings are fine', () => expect(toText(read('ld i0.0 // start\no   q0.0\nan i0.1\n=q0.0'))).toBe(CASES[0][2]));
  test('S with a number sets several bits in a row', () => expect(programOf(read('LD I0.0\nR M0.6, 3')).map((r) => r.out.bit)).toEqual(['M0.6', 'M0.7', 'M1.0']));
  test('an address that is still missing survives', () => { const nets = read('LD ????\n= ????'); expect(nets[0][0].out!.bit).toBe(''); expect(toText(nets)).toBe(list('Network 1', 'LD ????', '= ????')); });
  test('logic without an output is kept', () => { const nets = read('LD I0.0\nO Q0.0'); expect(nets[0]).toEqual([{ blocks: [[no('I0.0'), no('Q0.0')]], out: null }]); expect(unfinished(layOut(nets[0]))!.text).toMatch(/output/); });
  test.each([
    ['A I0.0', 1, /begins with LD/], ['LD I0.9', 1, /not an address/], ['LD I0.7', 1, /I0.0 to I0.5/], ['LD I0.0\n= I0.1', 2, /not write/], ['LD I0.0\n= T37', 2, /coil cannot/], ['LD I0.0\nTON T37', 2, /How long/], ['LD I0.0\nTON T5, +5', 2, /T37 or higher/],
    ['LD I0.0\nLD I0.1\n= Q0.0', 1, /OLD/], ['LD I0.0\nOLD', 2, /only one/], ['LD I0.0\nJMP 3', 2, /not an instruction/], ['LD I0.0\nLD I0.1\nCTUD C0, +5', 3, /3 branches/], ['LD I0.0\nLPS\nA I0.1\n= Q0.0', 4, /LPP/], ['LD', 1, /address/], ['LD I0.0\nTON T37, 2.5', 2, /whole number/],
  ])('%j is explained on line %i', (text, line, words) => { const { mistakes } = readText(text); expect(mistakes[0]?.text).toMatch(words); expect(mistakes[0].line).toBe(line); });

  test('hundreds of random networks mean the same as text, as a drawing, and in the PLC', () => {
    const BITS = ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'M0.0', 'M0.1'];
    for (let seed = 1; seed <= 300; seed++) {
      const r = new Rng(seed), n = (k: number) => Math.floor(r.next() * k), contact = () => ({ kind: n(2) ? 'no' as const : 'nc' as const, bit: BITS[n(6)] });
      const series = (deep: number): Branch[][] => Array.from({ length: 1 + n(3) }, () => { const m = n(3) ? 1 : 2 + n(2); return Array.from({ length: m }, (): Branch => { if (m === 1 || !deep || n(2)) return contact(); const inner = series(deep - 1); return inner.length > 1 ? { blocks: inner } : contact(); }); });
      const common = n(2) ? series(1) : [], net: Network = Array.from({ length: common.length ? 1 + n(3) : 1 }, (_, i) => ({ blocks: [...common, ...(n(4) || !common.length ? series(2) : [])], out: { kind: 'coil' as const, bit: `Q0.${i}` }, ...(i ? { same: true as const } : {}) }));
      if (!n(3)) { net.length = 1; net[0].out = { kind: 'ctud', bit: 'C0', preset: 3, pins: { cd: series(1), r: series(1) } }; }
      const text = toText([net]), again = read(text), drawn = readGrid(layOut(net));
      expect(toText(again), text).toBe(text); expect(drawn.trouble, text).toBeNull();
      const a = programOf([net]), b = programOf([drawn.net]), g = layOut(net);
      for (let k = 0; k < 16; k++) {
        const bits = Object.fromEntries(BITS.map((q) => [q, !!n(2)])), on = new Set(BITS.slice(0, 4).filter((q) => bits[q])), mem = { ...freshMemory(), bits };
        const x = scan(a, mem, on, 0.01), y = scan(b, mem, on, 0.01), z = powerIn(g, x.bits);
        expect(y.bits, text).toEqual(x.bits); expect(y.counts).toEqual(x.counts);
        for (const [cell, el] of Object.entries(g.cells)) if (el.t === 'OUT') expect(z.has(cell), `${text}\n${el.a}`).toBe(!!x.bits[el.a!]);
      }
    }
  });
});

describe('drawing by hand', () => {
  const put = (g: ReturnType<typeof newGrid>, t: Tile, r: number, c: number, a: string, n?: number) => { expect(place(g, t, r, c)).toBe(''); g.cells[`${r},${c}`].a = a; if (n) g.cells[`${r},${c}`].n = n; };
  test('start and stop, the way the trainer does it', () => {
    const g = newGrid(); put(g, 'NO', 0, 0, 'I0.0'); put(g, 'NC', 0, 1, 'I0.1'); put(g, 'OUT', 0, 4, 'Q0.0'); put(g, 'NO', 1, 0, 'Q0.0');
    expect(unfinished(g)!.text).toMatch(/leads nowhere/);
    expect(branch(g, 0, 1)).toBe(''); expect(unfinished(g)).toBeNull(); expect(toText([readGrid(g).net])).toBe(CASES[0][2]);
  });
  test('a coil joins the contacts on its left, a contact too', () => { const g = newGrid(); put(g, 'NO', 0, 0, 'I0.0'); put(g, 'NO', 0, 3, 'I0.1'); put(g, 'OUT', 0, 4, 'Q0.0'); expect(readGrid(g).net[0].blocks).toEqual([[no('I0.0')], [no('I0.1')]]); });
  test('a box makes room for itself and will not sit on anything', () => { const g = newGrid(); put(g, 'NO', 0, 0, 'I0.0'); put(g, 'CTUD', 0, 1, 'C0', 3); expect(g.rows).toBe(3); expect(place(g, 'NO', 1, 1)).toMatch(/box/); put(g, 'NO', 1, 0, 'I0.1'); expect(place(g, 'TON', 0, 0)).toMatch(/empty/); });
  test('a contact put on a coil or a box moves it over instead of replacing it', () => {
    const g = layOut(read('LD I0.0\nO Q0.0\n= Q0.0')[0]); put(g, 'NC', 0, 1, 'I0.1'); expect(toText([readGrid(g).net])).toBe(CASES[0][2]);
    const b = layOut(read('LD I0.0\nLD I0.1\nCTU C0, +5')[0]); put(b, 'NO', 0, 1, 'M0.0'); expect(toText([readGrid(b).net])).toBe(list('Network 1', 'LD I0.0', 'A M0.0', 'LD I0.1', 'CTU C0, +5'));
  });
  test('an empty line after an output starts the next network, an empty line in the middle does not', () => {
    const nets = read('LD I0.0\n\nA I0.1\n= M0.0\n\n// the lamp\nLD M0.0\n= Q0.0\n\n= Q0.1\n\nNetwork 3\nLD I0.2\nLD I0.3\n\nCTU C0, +5');
    expect(nets.map((n) => n.length)).toEqual([1, 2, 1]);
  });
  test('crossed branches are refused in words', () => {
    const g = { rows: 2, cols: 7, links: ['0,1', '0,2'], cells: {} as Record<string, { t: Tile; a?: string }> };
    // A bridge: power could go up or down in the middle.
    g.links = ['0,3']; g.cells = { '0,0': { t: 'NO', a: 'I0.0' }, '0,1': { t: 'NO', a: 'I0.1' }, '0,2': { t: 'NO', a: 'I0.2' }, '1,0': { t: 'NO', a: 'I0.3' }, '1,1': { t: 'NO', a: 'M0.0' }, '1,2': { t: 'NO', a: 'M0.1' }, '2,1': { t: 'NO', a: 'M0.2' }, '0,3': { t: 'OUT', a: 'Q0.0' } };
    g.rows = 3; g.links = ['0,3', '1,1', '0,2', '1,2'].filter((l) => l !== '0,2');
    expect(readGrid(g).trouble).toBeNull();
    g.cells['2,0'] = { t: 'NO', a: 'M0.3' }; g.links = ['0,3', '1,3', '0,1', '1,2']; g.cells['2,2'] = { t: 'NO', a: 'M0.4' };
    expect(readGrid(g).trouble?.text).toMatch(/cross/);
  });
  test('a contact with nothing in front of it is pointed out', () => { const g = newGrid(); put(g, 'NO', 1, 3, 'I0.0'); expect(readGrid(g).trouble).toMatchObject({ cell: '1,3' }); });
  test('erasing takes the element, then the line', () => { const g = newGrid(); put(g, 'NO', 0, 1, 'I0.0'); branch(g, 0, 1); expect(erase(g, 0, 1)).toBe(true); expect(g.cells).toEqual({}); expect(erase(g, 0, 1)).toBe(true); expect(g.links).toEqual([]); expect(erase(g, 0, 1)).toBe(false); });
});

describe('what each job offers', () => {
  const tools = (id: string) => toolsFor(plcPrograms(ALL_JOBS.find((j) => j.id === id)!));
  test('only what its program is made of', () => {
    expect(tools('junior-3').tiles).toEqual(['NO', 'NC', 'OUT']); expect(tools('junior-3').ops).toEqual(['LD', 'AN', 'O', '=']);
    expect(tools('junior-4').tiles).toEqual(['NO', 'OUT']);
    expect(tools('junior-5').tiles).toEqual(['NO', 'NC', 'OUT', 'TON']);
    expect(tools('junior-6').tiles).toEqual(['NO', 'NC', 'OUT', 'CTU']);
    expect(tools('engineer-7').tiles).toEqual(['NO', 'NC', 'OUT', 'S', 'R', 'TON']);
  });
});

describe('as strict as the real software', () => {
  const says = (text: string) => { const { mistakes } = readText(text); expect(mistakes.length, text).toBe(1); return `${mistakes[0].line} ${mistakes[0].text}`; };
  const why = (g: ReturnType<typeof newGrid>) => unfinished(g)?.text ?? '';
  const draw = (...els: [Tile, number, number, string, number?][]) => { const g = newGrid(); for (const [t, r, c, a, n] of els) { expect(place(g, t, r, c)).toBe(''); g.cells[`${r},${c}`].a = a; if (n) g.cells[`${r},${c}`].n = n; } return g; };
  test('every input of a counter needs something on it', () => {
    expect(says('LD I0.2\nCTU C0, +5')).toMatch(/^2 CTU takes 2 branches/);
    const g = draw(['NO', 0, 0, 'I0.2'], ['CTU', 0, 1, 'C0', 5]); expect(why(g)).toMatch(/input R/);
    expect(toText([readGrid(g).net])).toBe(list('Network 1', 'LD I0.2', 'LD ????', 'CTU C0, +5'));
    place(g, 'NO', 1, 0); g.cells['1,0'].a = 'I0.1'; expect(why(g)).toBe('');
  });
  test('two circuits that have nothing to do with each other need two networks', () => {
    expect(says('LD I0.0\n= Q0.0\nLD I0.1\n= Q0.1')).toMatch(/^3 .*network of its own/);
    expect(readText('LD I0.0\n= Q0.0\nLD I0.1\nO I0.2\nALD\n= Q0.1').mistakes).toEqual([]);
    expect(why(draw(['NO', 0, 0, 'I0.0'], ['OUT', 0, 1, 'Q0.0'], ['NO', 1, 0, 'I0.1'], ['OUT', 1, 1, 'Q0.1']))).toMatch(/network of its own/);
    const g = draw(['NO', 0, 0, 'I0.0'], ['OUT', 0, 1, 'Q0.0'], ['OUT', 1, 1, 'Q0.1']); branch(g, 0, 1); expect(why(g)).toBe('');
  });
  test('a coil may not hang on the rail', () => { expect(why(draw(['OUT', 0, 0, 'Q0.0']))).toMatch(/contact in front/); expect(why(draw(['W', 0, 0, ''], ['OUT', 0, 1, 'Q0.0']))).toMatch(/contact in front/); });
  test('a counter shares its network with nobody', () => { const g = draw(['NO', 0, 0, 'I0.2'], ['CTU', 0, 1, 'C0', 5], ['NO', 1, 0, 'I0.1'], ['OUT', 2, 1, 'Q0.0']); branch(g, 1, 1); g.links = ['1,1']; expect(why(g)).not.toBe(''); });
  test('a loose piece is left out of the list, the rest is written', () => {
    const g = draw(['NO', 0, 0, 'I0.0'], ['OUT', 0, 1, 'Q0.0'], ['NC', 1, 2, 'I0.2']), w = written(g);
    expect(toText([w.net])).toBe(list('Network 1', 'LD I0.0', '= Q0.0')); expect(w.left).toEqual(['I0.2 in row 2']); expect(Object.keys(g.cells).length).toBe(3);
  });
});
