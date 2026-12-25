import { PINS, contactsOf, isCounter, isSeries, isTimer, toSeconds, toTicks, wrongAddress, type Branch, type Coil, type Contact, type Output, type Rung } from './plc';
import { programText, shared, type Network } from './instructions';

/** A network as it is drawn: elements in cells, and links that join a row to the one below at the left edge of a cell. */
export type Tile = 'NO' | 'NC' | 'W' | 'OUT' | 'S' | 'R' | 'TON' | 'TOF' | 'CTU' | 'CTD' | 'CTUD';
export interface El { t: Tile; /** Address. */ a?: string; /** Preset: ticks of a timer, pieces of a counter. */ n?: number }
export interface Grid { rows: number; cols: number; /** By "row,column". */ cells: Record<string, El>; links: string[] }
const FEW_COLS = 5;
export const newGrid = (): Grid => ({ rows: 2, cols: FEW_COLS, cells: {}, links: [] });
export const MOST_ROWS = 16, MOST_COLS = 24;

const COIL: Partial<Record<Tile, Coil>> = { OUT: 'coil', S: 'set', R: 'reset', TON: 'ton', TOF: 'tof', CTU: 'ctu', CTD: 'ctd', CTUD: 'ctud' };
const TILE = Object.fromEntries(Object.entries(COIL).map(([t, k]) => [k, t])) as Record<Coil, Tile>;
export const kindOf = (t: Tile): Coil | null => COIL[t] ?? null;
export const isBox = (t: Tile) => { const k = kindOf(t); return !!k && (isTimer(k) || isCounter(k)); };
export const isContact = (t: Tile) => t === 'NO' || t === 'NC';
export const pinsOf = (t: Tile) => PINS[COIL[t]!] ?? [];
/** Rows a box needs below its first one. */
export const below = (t: Tile) => (isBox(t) ? Math.max(1, pinsOf(t).length) : 0);
/** Cells that a box covers, and which one it stands in. */
export function covered(g: Grid) { const m: Record<string, string> = {}; for (const k in g.cells) { const [r, c] = k.split(',').map(Number); for (let i = 1; i <= below(g.cells[k].t); i++) m[`${r + i},${c}`] = k; } return m; }
/** What it takes to draw and to write these programs: tools for the ladder, instructions for the list. */
export function toolsFor(programs: Rung[][]): { tiles: Tile[]; ops: string[] } {
  const all = programs.flat(), kinds = new Set(all.flatMap((r) => contactsOf([...r.blocks, ...Object.values(r.out.pins ?? {}).flat()]).map((c) => c.kind)));
  const tiles = (['NO', 'NC', ...Object.keys(COIL)] as Tile[]).filter((t) => (isContact(t) ? kinds.has(t === 'NO' ? 'no' : 'nc') : all.some((r) => r.out.kind === COIL[t])));
  const used = new Set(programs.flatMap((p) => programText(p).split('\n')).map((l) => l.split(' ')[0]));
  return { tiles, ops: ['LD', 'LDN', 'A', 'AN', 'O', 'ON', '=', 'S', 'R', 'TON', 'TOF', 'CTU', 'CTD', 'CTUD', 'OLD', 'ALD', 'LPS', 'LRD', 'LPP'].filter((o) => used.has(o)) };
}
export const badAddress = (el: El) => (el.t === 'W' ? '' : wrongAddress(kindOf(el.t) ?? 'contact', el.a ?? ''));

// ---- from logic to a drawing ----

const size = (x: Branch): { w: number; h: number } => (isSeries(x) ? blocksSize(x.blocks) : { w: 1, h: 1 });
function blocksSize(blocks: Branch[][]) {
  let w = 0, h = 1;
  for (const b of blocks) { const s = b.map(size); w += Math.max(...s.map((q) => q.w)); h = Math.max(h, s.reduce((n, q) => n + q.h, 0)); }
  return { w, h };
}
const tileOf = (o: Output): El => ({ t: TILE[o.kind], a: o.bit, ...(isTimer(o.kind) || isCounter(o.kind) ? { n: o.preset === undefined ? 0 : isTimer(o.kind) ? toTicks(o.bit, o.preset) : o.preset } : {}) });

export function layOut(net: Network): Grid {
  const cells: Record<string, El> = {}, links = new Set<string>();
  const set = (r: number, c: number, el: El) => { cells[`${r},${c}`] = el; }, wire = (r: number, from: number, to: number) => { for (let c = from; c < to; c++) set(r, c, { t: 'W' }); };
  const join = (from: number, to: number, c: number) => { if (c) for (let r = from; r < to; r++) links.add(`${r},${c}`); };
  /** Draws logic into so many columns; what is left over becomes wire. */
  const draw = (blocks: Branch[][], r: number, c: number, wide: number) => {
    let x = c;
    if (!blocks.length) { wire(r, c, c + wide); return; }
    blocks.forEach((b, i) => {
      const w = i === blocks.length - 1 ? c + wide - x : Math.max(...b.map((q) => size(q).w)); let y = r, end = r;
      for (const q of b) { if (isSeries(q)) draw(q.blocks, y, x, w); else { set(y, x, { t: q.kind === 'no' ? 'NO' : 'NC', a: q.bit }); wire(y, x + 1, x + w); } end = y; y += size(q).h; }
      join(r, end, x); join(r, end, x + w); x += w;
    });
  };
  let rows = 0, cols = 0;
  const n = net.some((p) => p.out?.pins) ? 0 : shared(net.map((p) => p.blocks)), front = n ? net[0].blocks.slice(0, n) : [], common = blocksSize(front), tails = net.map((p) => p.blocks.slice(n)), wide = Math.max(0, ...tails.map((t) => blocksSize(t).w));
  if (n) draw(front, 0, 0, common.w);
  let y = 0, before = 0;
  net.forEach((p, i) => {
    const s = blocksSize(tails[i]), pins = p.out ? PINS[p.out.kind] ?? [] : [], logic = pins.map((k) => p.out!.pins?.[k] ?? null), x = n ? common.w : 0;
    let full = p.out ? Math.max(wide, ...logic.map((l) => (l ? blocksSize(l).w : 0))) : s.w, down = s.h;
    draw(tails[i], y, x, full);
    if (n && i) join(before, y, x); before = y;
    // Each further input of a box has its own row. Logic that starts lower down is led up to it.
    const routes: { from: number; to: number; at: number }[] = [];
    logic.forEach((l, k) => { if (!l) return; const at = y + Math.max(1 + k, down); draw(l, at, x, full); if (at !== y + 1 + k) routes.push({ from: at, to: y + 1 + k, at: full + 1 + routes.length }); else routes.push({ from: at, to: at, at: 0 }); down = at - y + blocksSize(l).h; });
    const turns = routes.filter((q) => q.at).length, end = full + (turns ? turns + 1 : 0);
    if (turns) { wire(y, full, end); for (const q of routes) if (q.at) { wire(q.from, full, q.at); join(q.to, q.from, q.at); wire(q.to, q.at, end); } else wire(q.from, full, end); }
    full = end;
    if (p.out) { const el = tileOf(p.out); set(y, x + full, el); down = Math.max(down, 1 + below(el.t)); }
    cols = Math.max(cols, x + full + 1); y += down; rows = Math.max(rows, y);
  });
  return { rows: Math.max(2, rows, common.h), cols: Math.max(FEW_COLS, cols), cells, links: [...links] };
}

// ---- from a drawing to logic ----

/** Something that cannot be read as logic yet, and where. */
export interface Trouble { cell: string; text: string }
interface Edge { from: string; to: string; blocks: Branch[][]; row: number }
const RAIL = 'rail';

export function readGrid(g: Grid): { net: Network; trouble: Trouble | null; /** An element of a second circuit that touches the first one nowhere but at the rail. */ apart: string | null } {
  const up: Record<string, string> = {};
  const find = (n: string): string => (up[n] && up[n] !== n ? find(up[n]) : n), node = (r: number, c: number) => (c === 0 ? RAIL : find(`${r},${c}`));
  for (const l of g.links) { const [r, c] = l.split(',').map(Number), a = find(`${r},${c}`), b = find(`${r + 1},${c}`); if (a !== b) up[b] = a; }
  const edges: (Edge & { cell: string })[] = [], outs: { cell: string; el: El; r: number; c: number }[] = [];
  const order = Object.keys(g.cells).map((k) => ({ k, r: Number(k.split(',')[0]), c: Number(k.split(',')[1]) })).sort((a, b) => a.r - b.r || a.c - b.c);
  for (const { k, r, c } of order) {
    const el = g.cells[k];
    if (kindOf(el.t)) outs.push({ cell: k, el, r, c });
    else edges.push({ from: node(r, c), to: node(r, c + 1), blocks: el.t === 'W' ? [] : [[{ kind: el.t === 'NO' ? 'no' : 'nc', bit: el.a ?? '' } as Contact]], row: r, cell: k });
  }
  const reach = (from: string, back = false) => { const seen = new Set([from]), todo = [from]; while (todo.length) { const n = todo.pop()!; for (const e of edges) { const [a, b] = back ? [e.to, e.from] : [e.from, e.to]; if (a === n && !seen.has(b)) { seen.add(b); todo.push(b); } } } return seen; };
  const fed = reach(RAIL);
  let trouble: Trouble | null = null;
  const stop = (cell: string, text: string) => { trouble ??= { cell, text }; };
  for (const e of edges) if (e.blocks.length && !fed.has(e.from)) stop(e.cell, 'Nothing reaches this contact from the left. Put a wire or a branch in front of it.');

  /** Everything between the rail and one point, taken together until a single piece is left. */
  const upTo = (goal: string, cell: string): Branch[][] => {
    if (goal === RAIL) return [];
    if (!fed.has(goal)) { stop(cell, 'Nothing reaches this from the left. Put a contact, a wire or a branch in front of it.'); return []; }
    const back = reach(goal, true); let list: Edge[] = edges.filter((e) => fed.has(e.from) && back.has(e.to)).map((e) => ({ ...e }));
    for (let again = true; again && list.length > 1;) {
      again = false;
      for (const e of list) {
        const beside = list.filter((q) => q.from === e.from && q.to === e.to);
        if (beside.length > 1) {
          const bare = beside.some((q) => !q.blocks.length), one: Edge = { from: e.from, to: e.to, row: Math.min(...beside.map((q) => q.row)), blocks: bare ? [] : [beside.sort((a, b) => a.row - b.row).flatMap((q) => (q.blocks.length === 1 ? q.blocks[0] : [{ blocks: q.blocks }]))] };
          list = [...list.filter((q) => !beside.includes(q)), one]; again = true; break;
        }
        const next = list.filter((q) => q.from === e.to);
        if (e.to !== goal && next.length === 1 && list.filter((q) => q.to === e.to).length === 1) { list = [...list.filter((q) => q !== e && q !== next[0]), { from: e.from, to: next[0].to, row: e.row, blocks: [...e.blocks, ...next[0].blocks] }]; again = true; break; }
      }
    }
    if (list.length !== 1) { stop(cell, 'The branches cross each other here. Put them side by side or in a row, not both.'); return []; }
    return list[0].blocks;
  };

  const net: Network = [], used = new Set<string>();
  const put = (blocks: Branch[][], out: Output | null) => { net.push(net.length ? { blocks, out, same: true } : { blocks, out }); };
  for (const { cell, el, r, c } of outs) {
    const kind = kindOf(el.t)!, out: Output = { kind, bit: el.a ?? '' }, at = node(r, c); used.add(at);
    if (isBox(el.t) && el.n) out.preset = isTimer(kind) ? toSeconds(out.bit, el.n) : el.n;
    const pins = pinsOf(el.t).map((p, i) => [p, node(r + 1 + i, c)] as const).filter(([, n]) => edges.some((e) => e.to === n));
    if (pins.length) out.pins = Object.fromEntries(pins.map(([p, n]) => { used.add(n); return [p, upTo(n, cell)]; }));
    put(upTo(at, cell), out);
  }
  // Contacts that lead nowhere yet are still logic, only without an output.
  const ends = new Set(edges.filter((e) => e.blocks.length && fed.has(e.from)).flatMap((e) => { const on = reach(e.to); return [...used].some((u) => on.has(u)) ? [] : [...on].filter((n) => !edges.some((q) => q.from === n)); }));
  for (const n of ends) put(upTo(n, edges.find((e) => e.to === n)!.cell), null);
  const side: Record<string, string> = {}, root = (n: string): string => (side[n] && side[n] !== n ? root(side[n]) : n), tie = (a: string, b: string) => { if (a !== RAIL && b !== RAIL && root(a) !== root(b)) side[root(b)] = root(a); };
  for (const e of edges) tie(e.from, e.to);
  for (const { el, r, c } of outs) pinsOf(el.t).forEach((_, i) => tie(node(r, c), node(r + 1 + i, c)));
  const ones = [...outs.map(({ cell, r, c }) => ({ cell, at: node(r, c) })), ...edges.filter((e) => e.blocks.length).map((e) => ({ cell: e.cell, at: e.to }))].filter((q) => q.at !== RAIL);
  return { net, trouble, apart: ones.find((q) => root(q.at) !== root(ones[0].at))?.cell ?? null };
}

const nameOf = (g: Grid, cell: string) => `${g.cells[cell].a || 'an element without an address'} in row ${Number(cell.split(',')[0]) + 1}`;
/** As much of a network as can be written down, and what has to be left out because it hangs loose. */
export function written(g: Grid): { net: Network; left: string[] } {
  const rest: Grid = { ...g, cells: { ...g.cells } }, left: string[] = []; let now = readGrid(rest);
  while (now.trouble && rest.cells[now.trouble.cell]) { left.push(nameOf(g, now.trouble.cell)); delete rest.cells[now.trouble.cell]; now = readGrid(rest); }
  return { net: now.net, left };
}

/** What is still missing before the PLC can take it, or nothing. */
export function unfinished(g: Grid): Trouble | null {
  const { net, trouble, apart } = readGrid(g);
  if (trouble) return trouble;
  for (const [cell, el] of Object.entries(g.cells)) {
    const bad = badAddress(el); if (bad) return { cell, text: bad };
    if (isBox(el.t) && !el.n) return { cell, text: el.t[0] === 'T' ? 'The timer has no preset time, PT.' : 'The counter has no preset value, PV.' };
  }
  const at = (o: Output) => Object.keys(g.cells).find((k) => kindOf(g.cells[k].t) === o.kind && (g.cells[k].a ?? '') === o.bit)!;
  for (const { out, blocks } of net) if (out) {
    if (!blocks.length) return { cell: at(out), text: `${out.bit} hangs straight on the rail. Put a contact in front of it.` };
    const bare = (PINS[out.kind] ?? []).find((p) => !out.pins?.[p]?.length); if (bare) return { cell: at(out), text: `Nothing leads to input ${bare.toUpperCase()} of ${out.bit}. Put a contact in front of it.` };
    if (isCounter(out.kind) && net.length > 1) return { cell: at(out), text: `The counter ${out.bit} needs a network of its own.` };
  }
  const cell = Object.keys(g.cells).find((k) => isContact(g.cells[k].t));
  if (apart && net.every((p) => p.out)) return { cell: apart, text: `${nameOf(g, apart)} has nothing to do with the rest. It needs a network of its own.` };
  return cell && net.some((p) => !p.out) ? { cell, text: net.length > 1 ? 'A contact leads nowhere. Join it with a branch, or erase it.' : 'It has no output yet. Put a coil or a box at the end.' } : null;
}

/** Where power gets to right now: a name for every element and link that conducts. */
export function powerIn(g: Grid, bits: Record<string, boolean>): Set<string> {
  const lit = new Set<string>(), links = new Set(g.links);
  let p: boolean[] = Array(g.rows).fill(true);
  for (let c = 0; c < g.cols; c++) {
    if (c) for (let r = 0; r < g.rows;) {
      let e = r; while (e < g.rows - 1 && links.has(`${e},${c}`)) e++;
      if (e > r) { const on = p.slice(r, e + 1).some(Boolean); for (let k = r; k <= e; k++) { p[k] = on; if (on && k < e) lit.add(`l${k},${c}`); } }
      r = e + 1;
    }
    p = p.map((on, r) => { const el = g.cells[`${r},${c}`]; if (!el || !on) return false; const go = el.t === 'W' || !!kindOf(el.t) || !!bits[el.a ?? ''] === (el.t === 'NO'); if (go) lit.add(`${r},${c}`); return go && !kindOf(el.t); });
  }
  return lit;
}

// ---- drawing by hand ----

/** Fills the gap between a new element and whatever stands to its left in the same row. */
function wireUp(g: Grid, r: number, c: number) {
  const over = covered(g), linked = (x: number) => g.links.includes(`${r},${x}`) || g.links.includes(`${r - 1},${x}`);
  let k = c - 1; while (k >= 0 && !g.cells[`${r},${k}`] && !over[`${r},${k}`] && !linked(k + 1)) k--;
  if (k >= 0) for (let x = k + 1; x < c; x++) g.cells[`${r},${x}`] = { t: 'W' };
}
const family = (t: Tile) => (isContact(t) ? 'contact' : isBox(t) ? t[0] : t === 'W' ? 'wire' : 'coil');
/** Moves a coil or a box one cell to the right, to make room for a contact in front of it. */
function shove(g: Grid, r: number, c: number): boolean {
  const el = g.cells[`${r},${c}`], over = covered(g), rows = [...Array(1 + below(el.t)).keys()].map((i) => r + i);
  if (c + 1 >= MOST_COLS || rows.some((q) => g.cells[`${q},${c + 1}`] || over[`${q},${c + 1}`])) return false;
  delete g.cells[`${r},${c}`]; g.cells[`${r},${c + 1}`] = el; g.cols = Math.max(g.cols, c + 2);
  pinsOf(el.t).forEach((_, i) => { if (g.cells[`${r + 1 + i},${c - 1}`] || g.links.includes(`${r + 1 + i},${c}`) || g.links.includes(`${r + i},${c}`)) g.cells[`${r + 1 + i},${c}`] = { t: 'W' }; });
  return true;
}
/** Puts an element into a cell. Says why not, if it cannot be done. */
export function place(g: Grid, t: Tile, r: number, c: number): string {
  const k = `${r},${c}`, over = covered(g), was = g.cells[k];
  if (over[k]) return 'A timer or counter box is using this cell.';
  if (t === 'W') { if (was?.t === 'W') delete g.cells[k]; else g.cells[k] = { t }; return ''; }
  for (let i = 1; i <= below(t); i++) { const q = `${r + i},${c}`; if ((g.cells[q] && g.cells[q].t !== 'W') || (over[q] && over[q] !== k)) return 'A box needs the cells below it to be empty.'; }
  if (r + below(t) >= MOST_ROWS) return 'There is no room below for this box.';
  g.rows = Math.max(g.rows, r + 1 + below(t)); for (let i = 1; i <= below(t); i++) delete g.cells[`${r + i},${c}`];
  if (was && isContact(t) && kindOf(was.t) && shove(g, r, c)) { g.cells[k] = { t, a: '' }; wireUp(g, r, c); return ''; }
  const same = was && family(was.t) === family(t);
  g.cells[k] = { t, a: same ? was.a ?? '' : '', ...(isBox(t) ? { n: same ? was.n ?? 0 : 0 } : {}) };
  wireUp(g, r, c); for (let i = 1; i <= pinsOf(t).length; i++) wireUp(g, r + i, c);
  if (c === g.cols - 1 && isContact(t) && g.cols < MOST_COLS) g.cols++;
  return '';
}
/** Draws or takes away the vertical line at the left edge of a cell, down to the next row. */
export function branch(g: Grid, r: number, c: number): string {
  const k = `${r},${c}`, at = g.links.indexOf(k);
  if (!c) return 'The left rail already joins every row. Draw the branch further right, where the rows meet again.';
  if (at >= 0) { g.links.splice(at, 1); return ''; }
  if (r >= g.rows - 1) { if (g.rows >= MOST_ROWS) return `A network ends at ${MOST_ROWS} rows.`; g.rows++; }
  g.links.push(k); return '';
}
/** Takes away what is in a cell, or the line at its edge. */
export function erase(g: Grid, r: number, c: number): boolean {
  const k = `${r},${c}`, over = covered(g)[k];
  if (g.cells[k] || over) { delete g.cells[g.cells[k] ? k : over]; return true; }
  const i = g.links.findIndex((l) => l === k || l === `${r - 1},${c}`); if (i < 0) return false;
  g.links.splice(i, 1); return true;
}
export function dropRow(g: Grid): string {
  const r = g.rows - 1, there = (m: Record<string, unknown>) => Object.keys(m).some((k) => k.startsWith(`${r},`));
  if (g.rows <= 1 || there(g.cells) || there(covered(g))) return 'Clear the bottom row first.';
  g.links = g.links.filter((l) => Number(l.split(',')[0]) < r - 1); g.rows--; return '';
}
