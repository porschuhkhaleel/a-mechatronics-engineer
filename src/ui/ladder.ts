import { INPUTS, OUTPUTS, fighting, isTimer, tick, toSeconds, wrongAddress, type Rung } from '../sim/plc';
import { networksOf, programOf, programText, readText, toText, type Mistake, type Network } from '../sim/instructions';
import { MOST_ROWS, badAddress, below, branch, covered, dropRow, erase, isBox, isContact, kindOf, layOut, newGrid, place, powerIn, readGrid, unfinished, written, type El, type Grid, type Tile } from '../sim/ladderGrid';
import { CELL_H, CELL_W, X, Y, drawGrid, gridSize } from '../content/ladderSvg';
import type { Part } from '../sim/parts';

type Tool = Tile | 'sel' | 'BR' | 'ER';
const PATH = (d: string, w = 2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}"/>`, COIL = PATH('M1 11h5M18 11h5M9 4q-5 7 0 14M15 4q5 7 0 14'), MARK = (t: string) => `<text x="12" y="15" font-size="10" font-weight="800" text-anchor="middle" fill="currentColor">${t}</text>`;
const TOOLS: [Tool, string, string, string?][] = [
  ['sel', 'Select', 'Click an element to change its address', '<path d="M7 3l11 8-5 1 3 6-2 1-3-6-4 3z" fill="currentColor"/>'],
  ['NO', 'NO', 'Normally open contact', PATH('M1 11h7M16 11h7M8 4v14M16 4v14')], ['NC', 'NC', 'Normally closed contact', PATH('M1 11h7M16 11h7M8 4v14M16 4v14M6 17L18 5')],
  ['OUT', 'Coil', 'Output coil', COIL], ['S', 'Set', 'Set coil: stays on', COIL + MARK('S')], ['R', 'Reset', 'Reset coil: switches off again', COIL + MARK('R')],
  ['W', 'Wire', 'Wire through one cell', PATH('M1 11h22', 2.5)], ['BR', 'Branch', 'Line at the left edge of a cell, down to the next row', PATH('M12 2v15M7 13l5 5 5-5M2 3h10', 2.2)],
  ['TON', 'TON', 'On-delay timer'], ['CTU', 'CTU', 'Count up'],
  ['ER', 'Erase', 'Take something away. Right-click does it too', PATH('M5 4l14 14M19 4L5 18', 2.5)],
];
const LONG: Partial<Record<Tile, string>> = Object.fromEntries(TOOLS.filter(([t]) => kindOf(t as Tile) || isContact(t as Tile)).map(([t, , long]) => [t, long.replace(/:.*/, '')]));
const HELP: Record<string, [string, string]> = {
  LD: ['LD I0.0', 'begins a branch with an open contact'], LDN: ['LDN I0.0', 'begins a branch with a closed contact'], A: ['A I0.1', 'and: an open contact in line'], AN: ['AN I0.1', 'and: a closed contact in line'],
  O: ['O I0.1', 'or: an open contact below'], ON: ['ON I0.1', 'or: a closed contact below'], '=': ['= Q0.0', 'the coil'], S: ['S M0.0, 1', 'set: stays on'], R: ['R M0.0, 1', 'reset: switches off again'],
  TON: ['TON T37, +50', 'timer: 50 steps of 100 ms are 5 s'], CTU: ['CTU C0, +9', 'counter to 9: the first LD counts, the second resets'], OLD: ['OLD', 'puts the last two branches side by side'], ALD: ['ALD', 'puts the last two branches in line'],
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const copy = (g: Grid[]): Grid[] => JSON.parse(JSON.stringify(g)) as Grid[];
const empty = (g: Grid) => !Object.keys(g.cells).length;

/** The programming screen: a draft that is drawn or typed, and the live picture of what the PLC is running. */
export class Ladder {
  private grids: Grid[] = [];
  private loaded: Rung[] = [];
  private names: Record<string, string> = {};
  private tool: Tool = 'sel';
  private needs: { tiles: Tile[]; ops: string[] } = { tiles: [], ops: [] };
  private edit: { n: number; r: number; c: number } | null = null;
  private past: string[] = [];
  private mistakes: Mistake[] = [];
  private listing = false;
  private typing = false;
  private busy = false;
  private message = '';
  private timer = 0;
  private dirty = false;
  isOpen = false;

  constructor(private box: HTMLElement, private on: { load(program: Rung[]): void; close(): void; tick(): void; list(): void }) {
    box.innerHTML = `<header><h2>PLC program</h2><button type="button" class="pb" data-do="list" aria-pressed="false">Instruction list</button><button type="button" class="pb" data-do="close">Close</button></header>
      <ul class="io"></ul>
      <div class="tools" role="toolbar" aria-label="Ladder tools">${TOOLS.map(([id, name, long, icon]) => `<button type="button" class="tl" data-pick="${id}" title="${long}">${icon ? `<svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true">${icon}</svg><span>${name}</span>` : `<b>${name}</b><span>box</span>`}</button>`).join('')}</div>
      <div class="work"><div class="nets"></div>
        <section class="il" aria-label="Instruction list" hidden><h3>Instruction list</h3><p>Type here and the ladder redraws itself. Change the ladder and this list follows.</p>
          <div class="sheet"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="characters" autocomplete="off" wrap="off" aria-label="Instruction list" aria-describedby="il-says"></textarea></div>
          <p id="il-says" role="status"></p>
          <details><summary>What can I write?</summary><dl></dl></details></section></div>
      <footer><p class="warn" hidden></p><p class="says" role="status"></p><div class="row"><button type="button" class="pb go" data-do="load">Load into the PLC</button><button type="button" class="pb" data-do="undo">Undo</button><button type="button" class="pb" data-do="drop">Drop my changes</button></div></footer>`;
    box.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { if (this.edit) { this.edit = null; this.nets(); } else this.close(); }
      else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); this.edit = null; this.nets(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); this.undo(); }
    });
    box.addEventListener('click', (e) => this.click(e.target as Element));
    box.addEventListener('contextmenu', (e) => { const at = this.cellAt(e.target as Element); e.preventDefault(); if (at && !this.busy) this.change(() => erase(this.grids[at.n], at.r, at.c) ? '' : null); });
    box.addEventListener('input', (e) => { if (e.target === this.area) this.typed(); else this.filled(e.target as HTMLInputElement); });
    this.area.addEventListener('scroll', () => { this.q('.sheet pre').scrollTop = this.area.scrollTop; });
    this.area.addEventListener('blur', () => { if (this.dirty && !this.mistakes.length && !this.area.value.replace(/^\/\/ loose:.*$/gm, '').includes('//')) this.write(); this.showMistakes(); }); // tidied up, as the real software does
  }
  private q<T extends Element = HTMLElement>(s: string) { return this.box.querySelector<T & HTMLElement>(s)!; }
  private get area() { return this.q<HTMLTextAreaElement>('textarea'); }

  /** Shows only the tools and instructions that this job needs. */
  open(program: Rung[], names: Record<string, string>, needs: { tiles: Tile[]; ops: string[] }) {
    const fresh = !this.isOpen && (programText(program) !== programText(this.loaded) || !this.grids.length);
    this.loaded = program; this.names = names; this.needs = needs; this.edit = null; this.tool = 'sel'; this.message = ''; this.isOpen = true; this.box.hidden = false;
    if (fresh) this.reset(program);
    this.draw();
  }
  close() { if (!this.isOpen) return; this.isOpen = false; this.box.hidden = true; this.on.close(); }
  /** Another program is in the PLC now, for instance after an undo. */
  follow(program: Rung[]) { if (programText(program) === programText(this.loaded)) { this.loaded = program; return; } const untouched = !this.changed; this.loaded = program; if (untouched || !this.isOpen) this.reset(program); if (this.isOpen) this.draw(); }
  /** Shows a program being written, before it is loaded. */
  preview(program: Rung[]) { this.reset(program); this.draw(); const box = this.q('.nets'); box.scrollTop = box.scrollHeight; }
  get width() { return this.isOpen ? this.box.offsetWidth : 0; }
  get changed() { return this.dirty; }

  /** Called every frame with the PLC as it is right now. */
  live(plc: Part | undefined, busy: boolean) {
    if (!this.isOpen || !plc) return;
    if (busy !== this.busy) { this.busy = busy; if (busy) this.edit = null; this.draw(); }
    const m = plc.memory, bits = m?.bits ?? {}, show = !!m && !this.dirty;
    const flip = (e: Element, on: boolean) => { if (e.classList.contains('live') !== on) e.classList.toggle('live', on); };
    this.box.querySelectorAll('.io li').forEach((e) => flip(e, !!bits[(e as HTMLElement).dataset.bit!]));
    this.box.querySelectorAll<HTMLElement>('.net').forEach((net, n) => {
      const g = this.grids[n]; if (!g) return;
      const lit = show ? powerIn(g, bits) : null;
      net.querySelectorAll<SVGGElement>('[data-lit]').forEach((e) => flip(e, !!lit?.has(e.dataset.lit!)));
      net.querySelectorAll<SVGTextElement>('[data-now]').forEach((e) => { const a = e.dataset.now!, text = !show || !a ? '' : a[0] === 'T' ? `${(m!.times[a] ?? 0).toFixed(1)} s` : `= ${m!.counts[a] ?? 0}`; if (e.textContent !== text) e.textContent = text; });
    });
  }

  // ---- changing it ----

  private get logic() { return this.grids.map((g) => readGrid(g).net); }
  private reset(program: Rung[]) { this.grids = networksOf(program).map(layOut); if (!this.grids.length) this.grids = [newGrid()]; this.edit = null; this.past = []; this.mistakes = []; this.dirty = false; this.write(); }
  /** Does something to the draft. What it says is shown; null means that nothing happened. */
  private change(run: () => string | null) {
    const before = JSON.stringify(this.grids), said = run();
    if (said === null) return;
    this.tell(said); if (said) { this.foot(); return; }
    if (this.edit && !this.elementAt(this.edit)) this.edit = null;
    if (JSON.stringify(this.grids) !== before) { this.past.push(before); if (this.past.length > 80) this.past.shift(); this.typing = false; this.mistakes = []; this.write(); }
    this.on.tick(); this.nets(); this.foot();
  }
  private undo() { const was = this.past.pop(); if (!was) return; this.grids = JSON.parse(was) as Grid[]; this.edit = null; this.mistakes = []; this.typing = false; this.write(); this.on.tick(); this.nets(); this.foot(); }
  private tell(text: string) { this.message = text; clearTimeout(this.timer); if (text) this.timer = window.setTimeout(() => { this.message = ''; if (this.isOpen) this.foot(); }, 5000); }
  private elementAt(at: { n: number; r: number; c: number }): El | undefined { return this.grids[at.n]?.cells[`${at.r},${at.c}`]; }
  private cellAt(e: Element) { const cell = e.closest<SVGElement>('.l-cell'), net = e.closest<HTMLElement>('.net'); return cell && net ? { n: Number(net.dataset.n), r: Number(cell.dataset.r), c: Number(cell.dataset.c) } : null; }

  private click(e: Element) {
    const at = this.cellAt(e), b = e.closest<HTMLElement>('[data-do], [data-pick], [data-bit]'), act = b?.dataset.do;
    if (act === 'close') { this.close(); return; }
    if (act === 'list') { this.listing = !this.listing; this.on.tick(); this.draw(); this.on.list(); if (this.listing) this.area.focus({ preventScroll: true }); return; }
    if (this.busy) return;
    if (at) { this.useTool(at.n, at.r, at.c); return; }
    if (!b || (b instanceof HTMLButtonElement && b.disabled)) return;
    if (b.dataset.pick) { this.tool = b.dataset.pick as Tool; this.on.tick(); this.tools(); return; }
    const n = Number(b.closest<HTMLElement>('.net')?.dataset.n ?? -1), g = this.grids[n];
    if (b.dataset.bit && b.closest('.ed') && this.edit) {
      const el = this.elementAt(this.edit)!, next = isBox(el.t) && !el.n; this.change(() => { el.a = b.dataset.bit!; return ''; });
      if (next) this.q<HTMLInputElement>('.ed [data-in="n"]')?.focus({ preventScroll: true }); return;
    }
    switch (act) {
      case 'load': { const p = programOf(this.logic); this.loaded = p; this.dirty = false; this.edit = null; this.tell(''); this.on.load(p); this.draw(); break; }
      case 'undo': this.undo(); break;
      case 'drop': { const now = copy(this.grids); this.reset(this.loaded); this.past = [JSON.stringify(now)]; this.on.tick(); this.draw(); break; }
      case 'addnet': this.change(() => { this.grids.push(newGrid()); return ''; }); this.q('.nets').scrollTop = 1e6; break;
      case 'row': this.change(() => { if (g.rows >= MOST_ROWS) return `A network ends at ${MOST_ROWS} rows.`; g.rows++; return ''; }); break;
      case 'unrow': this.change(() => dropRow(g)); break;
      case 'up': this.change(() => { if (!n) return null; this.grids.splice(n - 1, 0, ...this.grids.splice(n, 1)); this.edit = null; return ''; }); break;
      case 'delnet': this.change(() => { this.grids.splice(n, 1); if (!this.grids.length) this.grids.push(newGrid()); this.edit = null; return ''; }); this.tell(''); break;
      case 'done': this.edit = null; this.on.tick(); this.nets(); break;
      case 'del': this.change(() => { const { r, c } = this.edit!; erase(g, r, c); this.edit = null; return ''; }); break;
    }
  }
  private useTool(n: number, r: number, c: number) {
    const g = this.grids[n], host = covered(g)[`${r},${c}`] ?? `${r},${c}`, el = g.cells[host], { tool } = this;
    if (tool === 'sel') { if (el && el.t !== 'W') { const [a, b] = host.split(',').map(Number); this.edit = { n, r: a, c: b }; this.on.tick(); this.nets(); this.focus(); } else { this.edit = null; this.tell('Pick a tool above, then click a cell.'); this.nets(); this.foot(); } return; }
    if (tool === 'ER') { this.change(() => (erase(g, r, c) ? '' : null)); return; }
    if (tool === 'BR') { this.change(() => branch(g, r, c)); return; }
    this.change(() => { const no = place(g, tool, r, c); if (!no) this.edit = tool === 'W' ? null : { n, r, c }; return no; });
    this.focus();
  }
  private focus() { const i = this.q<HTMLInputElement>('.ed input'); if (i && !i.value && matchMedia('(pointer: fine)').matches) i.focus({ preventScroll: true }); this.q('.ed')?.scrollIntoView({ block: 'nearest' }); }
  /** Something was typed into the address or the preset. */
  private filled(i: HTMLInputElement) {
    const el = this.edit && this.elementAt(this.edit); if (!el || !i.dataset.in) return;
    if (!this.typing) { this.past.push(JSON.stringify(this.grids)); this.typing = true; }
    if (i.dataset.in === 'a') { const v = i.value.trim().toUpperCase(), bad = v ? wrongAddress(kindOf(el.t) ?? 'contact', v) : ''; i.classList.toggle('bad', !!bad); el.a = bad ? '' : v; this.q('.ed .why').textContent = bad; }
    else { const v = Math.round(Number(i.value)); el.n = v > 0 && v <= 32767 ? v : 0; }
    const time = this.q('.ed .time'); if (time) time.textContent = this.seconds(el);
    this.mistakes = []; this.write(); this.picture(this.edit!.n); this.foot();
  }
  private seconds(el: El) { return el.t[0] !== 'T' ? '' : `Steps of ${tick(el.a ?? '') || 100} ms${el.n ? `: PT ${el.n} is ${toSeconds(el.a ?? '', el.n)} s` : ', so PT 50 is 5 s'}.`; }

  // ---- the list ----

  /** Writes the list from the ladder. */
  private write() {
    const done = this.grids.map(written), loose = done.map((w) => w.left), text = done.map((w, i) => toText([w.net]).replace('Network 1', `Network ${i + 1}${w.left.map((l) => `\n// loose: ${l}`).join('')}`)).join('\n\n'), n = loose.findIndex((l) => l.length);
    if (this.area.value !== text) this.area.value = text;
    this.area.readOnly = this.busy; this.sum(); this.margin();
    const says = this.q('#il-says'); says.className = n < 0 ? '' : 'bad'; says.textContent = n < 0 ? '' : `Network ${n + 1}: ${loose[n].join(', ')} hangs loose in the ladder, so the list leaves it out.`;
  }
  /** Reads the list into the ladder, as far as it makes sense. */
  private typed() {
    const { nets, mistakes } = readText(this.area.value), before = JSON.stringify(this.grids);
    this.mistakes = mistakes; clearTimeout(this.timer); this.message = '';
    if (!mistakes.length) {
      const drawn = this.grids.map((g) => ({ g, text: toText([written(g).net]) })); // a network that says the same keeps its own drawing, loose pieces included
      this.grids = (nets.length ? nets : [[] as Network]).map((n) => { const text = toText([n]), i = drawn.findIndex((d) => d.text === text); return i < 0 ? layOut(n) : drawn.splice(i, 1)[0].g; });
      if (JSON.stringify(this.grids) !== before && !this.typing) { this.past.push(before); this.typing = true; }
      this.edit = null; this.nets();
    }
    this.sum(); this.foot(); this.margin();
    if (mistakes.length) this.timer = window.setTimeout(() => this.showMistakes(), 900); else this.showMistakes(); // nobody likes to be corrected in the middle of a word
  }
  private showMistakes() {
    const says = this.q('#il-says'), [m] = this.mistakes; if (this.area.readOnly) return;
    says.className = m ? 'bad' : ''; says.textContent = m ? `Line ${m.line}: ${m.text}${this.mistakes.length > 1 ? ` (${this.mistakes.length - 1} more after that)` : ''} The ladder waits until then.` : ''; this.margin(true);
  }
  private margin(marks = false) { const bad = new Set(marks ? this.mistakes.map((m) => m.line) : []), pre = this.q('.sheet pre'); pre.innerHTML = this.area.value.split('\n').map((_, i) => (bad.has(i + 1) ? `<b>${i + 1} !</b>` : `${i + 1}`)).join('\n') + '\n\n'; pre.scrollTop = this.area.scrollTop; }
  private sum() { this.dirty = this.mistakes.length > 0 || this.grids.some((g) => !empty(g) && !!unfinished(g)) || programText(programOf(this.logic.filter((n) => n.length))) !== programText(this.loaded); }

  // ---- drawing it ----

  private draw() {
    const known = Object.keys(this.names).length > 0;
    this.q('.io').innerHTML = [...INPUTS, ...OUTPUTS].filter((b) => !known || this.names[b]).map((b) => `<li data-bit="${b}"><i></i><b>${b}</b><span>${esc(this.names[b] ?? '')}</span></li>`).join('');
    this.box.classList.toggle('wide', this.listing); this.box.classList.toggle('busy', this.busy); this.q('.il').hidden = !this.listing; this.q('[data-do="list"]').setAttribute('aria-pressed', String(this.listing));
    this.write(); this.tools(); this.nets(); this.foot();
  }
  private tools() { this.box.dataset.pick = this.tool; this.q('.il dl').innerHTML = [...this.needs.ops.map((o) => HELP[o]).filter(Boolean), ['empty line', 'begins the next network']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); this.box.querySelectorAll<HTMLButtonElement>('.tl').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.pick === this.tool)); b.disabled = this.busy; b.hidden = !!(kindOf(b.dataset.pick as Tile) || isContact(b.dataset.pick as Tile)) && !this.needs.tiles.includes(b.dataset.pick as Tile); }); }
  private svg(n: number) {
    const g = this.grids[n], { w, h } = gridSize(g), at = this.edit?.n === n ? this.edit : null, el = at && this.elementAt(at); let cells = '';
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) cells += `<g class="l-spot"><rect class="l-cell" data-r="${r}" data-c="${c}" x="${X(c)}" y="${Y(r) - CELL_H / 2}" width="${CELL_W}" height="${CELL_H}"/>${c ? `<path class="l-ghost" d="M${X(c)} ${Y(r)}v${CELL_H}"/>` : ''}</g>`;
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Network ${n + 1}: ${esc(toText([readGrid(g).net]).replace(/^Network 1/, '').replace(/\s+/g, ' '))}">${drawGrid(g, this.names, true)}${at && el ? `<rect class="l-chosen" x="${X(at.c) + 2}" y="${Y(at.r) - CELL_H / 2 + 2}" width="${CELL_W - 4}" height="${(1 + below(el.t)) * CELL_H - 4}" rx="6"/>` : ''}${cells}</svg>`;
  }
  private picture(n: number) { const lad = this.box.querySelectorAll('.net .lad')[n]; if (lad) lad.innerHTML = this.svg(n); }
  private nets() {
    const box = this.q('.nets'), top = box.scrollTop, off = this.busy ? ' disabled' : '';
    box.innerHTML = this.grids.map((_, n) => `<section class="net" data-n="${n}"><div class="nh"><h3>Network ${n + 1}</h3>${n ? `<button type="button" class="pb" data-do="up"${off}>Move up</button>` : ''}<button type="button" class="pb" data-do="row"${off}>Add row</button><button type="button" class="pb" data-do="unrow"${off}>Remove row</button><button type="button" class="pb" data-do="delnet"${off}>Delete</button></div><div class="lad">${this.svg(n)}</div>${this.panel(n)}</section>`).join('') + `<button type="button" class="pb" data-do="addnet"${off}>Add a network</button>`;
    box.scrollTop = top;
  }
  /** Address and preset of whatever is selected. */
  private panel(n: number): string {
    const el = this.edit?.n === n ? this.elementAt(this.edit) : undefined; if (!el || el.t === 'W') return '';
    const kind = kindOf(el.t), timer = !!kind && isTimer(kind), box = isBox(el.t), known = (all: string[]) => { const some = all.filter((b) => this.names[b]); return some.length ? some : all; }, taken = new Set(this.logic.flat().flatMap((p) => (p.out && (p.out.bit[0] === 'T' || p.out.bit[0] === 'C') ? [p.out.bit] : []))), of = (names: string[], l: string) => [...new Set([...names, ...[...taken].filter((b) => b[0] === l)])];
    const has = (t: Tile) => this.needs.tiles.includes(t), M = Object.keys(this.names).some((b) => b[0] === 'M') ? ['M0.0', 'M0.1'] : [], T = ['T37', 'T38'], C = ['C0', 'C1'];
    const chips = timer ? T : box ? C : kind ? [...known(OUTPUTS), ...M, ...(kind === 'reset' ? of([], 'C').concat(of([], 'T')) : [])] : [...known(INPUTS), ...known(OUTPUTS), ...M, ...of(has('TON') ? T : [], 'T'), ...of(has('CTU') ? ['C0'] : [], 'C')];
    return `<div class="ed"><p><b>${LONG[el.t]}</b></p><div class="edrow"><label>Address<input data-in="a" value="${esc(el.a ?? '')}" placeholder="${timer ? 'T37' : box ? 'C0' : kind ? 'Q0.0' : 'I0.0'}" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>${box ? `<label>${timer ? 'PT, preset time' : 'PV, preset value'}<input data-in="n" type="number" min="1" max="32767" value="${el.n || ''}"></label>` : ''}</div><p class="why">${el.a ? esc(badAddress(el)) : ''}</p>${timer ? `<p class="time">${this.seconds(el)}</p>` : ''}
      <div class="chips">${chips.map((a) => `<button type="button" class="chip" data-bit="${a}" aria-pressed="${el.a === a}">${a}${this.names[a] ? `<small>${esc(this.names[a])}</small>` : ''}</button>`).join('')}</div><div class="row"><button type="button" class="pb go" data-do="done">Done</button><button type="button" class="pb" data-do="del">Delete</button></div></div>`;
  }
  private foot() {
    const double = fighting(this.logic.flat()), warn = this.q('footer .warn'), open = this.grids.map((g, i) => ({ i, t: empty(g) ? null : unfinished(g) })).find((x) => x.t), wrong = this.mistakes[0];
    warn.hidden = !double; warn.textContent = double ? `${double} has two coils. The lower one always wins, so the upper one might as well not be there.` : '';
    const says = this.q('footer .says'); says.classList.toggle('bad', !!this.message);
    says.textContent = this.message || (this.busy ? 'Test run going on. Hands off for a moment.' : wrong ? `Line ${wrong.line} of the list has to make sense first.` : open ? `Network ${open.i + 1}: ${open.t!.text}` : this.dirty ? 'Not loaded yet. The PLC still runs the old program.' : 'This is what the PLC is running. Thick and green means it conducts.');
    const set = (act: string, off: boolean) => { this.q<HTMLButtonElement>(`footer [data-do="${act}"]`).disabled = off || this.busy; };
    set('load', !this.dirty || !!open || !!wrong); set('undo', !this.past.length); set('drop', !this.dirty);
  }
}
