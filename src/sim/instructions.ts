import { PINS, isCounter, isSeries, isTimer, tick, toSeconds, toTicks, wrongAddress, type Branch, type Coil, type Contact, type Output, type Rung } from './plc';

/** The instruction list: the same program as the ladder, written down line by line for a stack of ons and offs. */

/** One output with its logic, or logic that does not lead to an output yet. */
export interface Piece { blocks: Branch[][]; out: Output | null; same?: true }
export type Network = Piece[];
export const networksOf = (program: Rung[]): Network[] => { const nets: Network[] = []; for (const r of program) if (r.same && nets.length) nets.at(-1)!.push(r); else nets.push([r]); return nets; };
export const programOf = (nets: Network[]): Rung[] => nets.flatMap((n) => n.filter((p): p is Rung => !!p.out).map(({ blocks, out }, i) => (i ? { blocks, out, same: true as const } : { blocks, out })));

const NAME: Record<Coil, string> = { coil: '=', set: 'S', reset: 'R', ton: 'TON', tof: 'TOF', ctu: 'CTU', ctd: 'CTD', ctud: 'CTUD' };
/** An address that has not been filled in, as Micro/WIN writes it. */
const BLANK = '????';
const say = (op: string, rest = '') => (rest ? `${op.padEnd(5)} ${rest}` : op);
const missing: Branch[][] = [[{ kind: 'no', bit: '' }]];

export const sameLogic = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** How many blocks all of these begin with. */
export const shared = (all: Branch[][][]) => { let n = 0; while (all.length > 1 && all.every((x) => n < x.length && sameLogic(x[n], all[0][n]))) n++; return n; };

function logic(blocks: Branch[][], going = false): string[] {
  const contact = (op: string, c: Contact) => say(op + (c.kind === 'nc' ? 'N' : ''), c.bit || BLANK), out: string[] = [];
  const block = (b: Branch[]) => b.forEach((x, i) => { if (isSeries(x)) { out.push(...logic(x.blocks)); if (i) out.push('OLD'); } else out.push(contact(i ? 'O' : 'LD', x)); });
  if (!blocks.length && !going) return [say('LD', 'SM0.0')];
  blocks.forEach((b, i) => { if (i || going) { if (b.length === 1 && !isSeries(b[0])) { out.push(contact('A', b[0])); return; } block(b); out.push('ALD'); } else block(b); });
  return out;
}
function output(o: Output): string {
  const bit = o.bit || BLANK, preset = o.preset === undefined ? BLANK : `+${isTimer(o.kind) ? toTicks(o.bit, o.preset) : o.preset}`;
  return say(NAME[o.kind], o.kind === 'coil' ? bit : o.kind === 'set' || o.kind === 'reset' ? `${bit}, 1` : `${bit}, ${preset}`);
}
function networkText(net: Network): string[] {
  const boxed = net.some((p) => p.out && isCounter(p.out.kind)), out: string[] = [];
  if (boxed || net.length < 2) {
    for (const p of net) {
      out.push(...logic(p.blocks));
      if (!p.out) continue;
      const need = PINS[p.out.kind] ?? [];
      for (const k of need) out.push(...logic(p.out.pins?.[k] ?? missing));
      out.push(output(p.out));
    }
    return out;
  }
  const n = shared(net.map((p) => p.blocks)), rest = net.map((p) => ({ out: p.out, blocks: p.blocks.slice(n) }));
  if (!n) { for (const p of net) out.push(...logic(p.blocks), ...(p.out ? [output(p.out)] : [])); return out; }
  out.push(...logic(net[0].blocks.slice(0, n)));
  while (rest.length && !rest[0].blocks.length) { const p = rest.shift()!; if (p.out) out.push(output(p.out)); }
  rest.forEach((p, i) => { if (rest.length > 1) out.push(i === 0 ? 'LPS' : i === rest.length - 1 ? 'LPP' : 'LRD'); out.push(...logic(p.blocks, true)); if (p.out) out.push(output(p.out)); });
  return out;
}
export const toText = (nets: Network[]) => nets.map((n, i) => [`Network ${i + 1}`, ...networkText(n)].join('\n')).join('\n\n');
export const programText = (program: Rung[]) => toText(networksOf(program));

export interface Mistake { line: number; text: string }
const KINDS: Record<string, Coil> = Object.fromEntries(Object.entries(NAME).map(([k, v]) => [v, k as Coil]));
const HELP = '"What can I write?" shows the ones for this job.';
interface Entry { blocks: Branch[][]; used?: boolean; line: number; /** Where it began. */ from: number }
const either = (blocks: Branch[][]): Branch[] => (blocks.length === 1 ? blocks[0] : [{ blocks }]);

/** Reads an instruction list. Every line that makes no sense is reported, in words. */
export function readText(text: string): { nets: Network[]; mistakes: Mistake[] } {
  const nets: Network[] = [], mistakes: Mistake[] = [];
  let net: Network | null = null, stack: Entry[] = [], held = 0, last = 0, gap = false;
  const wrong = (line: number, words: string) => { mistakes.push({ line, text: words }); };
  const open = () => stack.filter((e) => !e.used);
  const finish = () => {
    if (net) {
      if (held) wrong(last, 'An LPS is still open. The last branch begins with LPP.');
      const left = open();
      const stray = stack.find((e, i) => !e.used && stack.slice(i + 1).some((q) => q.used));
      if (stray) wrong(stray.line, 'This LD leads to nothing. If it belongs to the branch after it, join the two: OLD puts them side by side, ALD puts them in a row.');
      else if (left.length > 1) wrong(left[1].line, 'This LD starts a second branch, and nothing joins the two. OLD puts them side by side, ALD puts them in a row.');
      else if (!held && !left.length && stack.length > 1) wrong(stack[1].from, 'This LD begins a circuit that has nothing to do with the one above, so it needs a network of its own. Leave a line empty in front of it.');
      for (const e of left) net.push(net.length ? { blocks: e.blocks, out: null, same: true } : { blocks: e.blocks, out: null });
    }
    stack = []; held = 0; net = null;
  };
  const begin = () => { if (!net) nets.push(net = []); return net; };

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1, clean = raw.replace(/\/\/.*$/, '').trim();
    if (!clean) { gap ||= !raw.trim(); return; }
    const after = gap; gap = false; last = line;
    if (/^network\b/i.test(clean)) { finish(); begin(); return; }
    const m = /^(=|[A-Za-z]+)\s*(.*)$/.exec(clean), op = m?.[1].toUpperCase() ?? '', words = (m?.[2] ?? '').split(/[\s,]+/).filter(Boolean).map((w) => w.toUpperCase()), at = words[0] === BLANK ? '' : words[0], top = stack.at(-1);
    const single = /^(LD|A|O)(N?)$/.exec(op);
    begin();
    if (single) {
      if (at === undefined) { wrong(line, `${op} of what? Write an address after it, for instance ${op} I0.0.`); return; }
      const bad = at && wrongAddress('contact', at); if (bad) { wrong(line, bad); return; }
      if (words.length > 1) { wrong(line, 'One address to a line.'); return; }
      const c: Contact = { kind: single[2] ? 'nc' : 'no', bit: at };
      if (single[1] === 'LD' && after && !held && net!.some((p) => p.out) && !open().length) { finish(); begin(); }
      if (single[1] === 'LD') { stack.push({ blocks: [[c]], line, from: line }); return; }
      if (!top) { wrong(line, `A network begins with LD. ${op} only adds to what is already there.`); return; }
      top.used = false; top.blocks = single[1] === 'A' ? [...top.blocks, [c]] : [[...either(top.blocks), c]]; return;
    }
    if (['ALD', 'OLD', 'LPS', 'LRD', 'LPP'].includes(op)) {
      if (words.length) { wrong(line, `${op} stands alone, without an address.`); return; }
      if (op === 'ALD' || op === 'OLD') {
        const b = stack.at(-1), a = stack.at(-2);
        if (!a || !b) { wrong(line, `${op} joins two branches, and there is only one here. Each of them begins with LD.`); return; }
        stack.pop(); a.used = false; a.line = b.line; a.blocks = op === 'ALD' ? [...a.blocks, ...b.blocks] : [[...either(a.blocks), ...either(b.blocks)]]; return;
      }
      if (!top) { wrong(line, `${op} needs something before it. Begin with LD.`); return; }
      if (op === 'LPS') { top.used = true; stack.push({ blocks: top.blocks, line, from: top.from, used: true }); held++; return; }
      if (!held) { wrong(line, `${op} goes back to a point that LPS has remembered, and there is none.`); return; }
      if (!top.used) (net as Network).push({ blocks: top.blocks, out: null, ...((net as Network).length ? { same: true as const } : {}) });
      if (op === 'LRD') { top.blocks = stack.at(-2)!.blocks; top.used = true; } else { stack.pop(); held--; }
      return;
    }
    const kind = KINDS[op === 'OUT' ? '=' : op];
    if (!kind) { wrong(line, `"${clean.split(/\s/)[0]}" is not an instruction of this PLC. ${HELP}`); return; }
    if (at === undefined) { wrong(line, `${op} needs an address, for instance ${op} ${isTimer(kind) ? 'T37, +50' : isCounter(kind) ? 'C0, +5' : kind === 'coil' ? 'Q0.0' : 'Q0.0, 1'}.`); return; }
    const bad = at && wrongAddress(kind, at); if (bad) { wrong(line, bad); return; }
    if (!top) { wrong(line, `Nothing leads to this ${op}. Put an LD in front of it.`); return; }
    const o: Output = { kind, bit: at }, value = words[1], put = (blocks: Branch[][], out: Output) => { const n = net as Network; n.push(n.length ? { blocks, out, same: true } : { blocks, out }); };
    if (isTimer(kind) || isCounter(kind)) {
      const n = Number(value?.replace(/^\+/, ''));
      if (value !== undefined && value !== BLANK && !(Number.isInteger(n) && n > 0 && n <= 32767)) { wrong(line, `${value} is not a preset. Write a whole number, for instance +50.`); return; }
      if (value === undefined) { wrong(line, isTimer(kind) ? `How long? Write ${op} ${at || 'T37'}, +50. One step is ${tick(at) || 100} ms, so +50 is ${toSeconds(at, 50)} s.` : `Up to what? Write ${op} ${at || 'C0'}, +5.`); return; }
      if (value !== BLANK) o.preset = isTimer(kind) ? toSeconds(at, n) : n;
    }
    if (isCounter(kind)) {
      const need = PINS[kind]!, free = open();
      {
        if (free.length !== need.length + 1) { wrong(line, `${op} takes ${need.length + 1} branches, each beginning with LD: ${kind === 'ctu' ? 'count up, then reset' : kind === 'ctd' ? 'count down, then load' : 'count up, count down, then reset'}. Here ${free.length === 1 ? 'is only one' : `are ${free.length}`}.`); stack = []; return; }
        o.pins = Object.fromEntries(need.map((k, j) => [k, free[j + 1].blocks]));
        free[0].used = true; stack = stack.filter((e) => e === free[0] || !free.includes(e)); put(free[0].blocks, o); return;
      }
    }
    if (words.length > (kind === 'coil' ? 1 : 2)) { wrong(line, 'There is too much on this line.'); return; }
    top.used = true;
    if ((kind === 'set' || kind === 'reset') && value !== undefined && value !== '1') { // so many bits in a row
      const n = Number(value), b = /^([QM])(\d+)\.(\d)$/.exec(at);
      if (!Number.isInteger(n) || n < 1 || n > 8 || !b) { wrong(line, 'The number says how many bits in a row, from 1 to 8.'); return; }
      for (let j = 0; j < n; j++) { const k = Number(b[2]) * 8 + Number(b[3]) + j, bit = `${b[1]}${Math.floor(k / 8)}.${k % 8}`, no = wrongAddress(kind, bit); if (no) { wrong(line, no); return; } put(top.blocks, { kind, bit }); }
      return;
    }
    put(top.blocks, o);
  });
  finish();
  return { nets, mistakes };
}
