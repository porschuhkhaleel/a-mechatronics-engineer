import { WRITABLE, INPUTS, OUTPUTS, READABLE, fighting, type Coil, type Contact, type Rung } from '../sim/plc';
import type { Part } from '../sim/parts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const KINDS: Record<Coil, string> = { coil: 'Coil', set: 'Set, stays on', reset: 'Reset', ton: 'On-delay timer', tof: 'Off-delay timer', ctu: 'Count up', ctd: 'Count down' };
const isTimer = (k: Coil) => k === 'ton' || k === 'tof', isCounter = (k: Coil) => k === 'ctu' || k === 'ctd';
/** Which bits an output of this kind can write. */
const bitsFor = (k: Coil) => WRITABLE[k];
const copy = (p: Rung[]): Rung[] => p.map((r) => ({ blocks: r.blocks.map((b) => b.map((c) => ({ ...c }))), out: { ...r.out } }));
const same = (a: Rung[], b: Rung[]) => JSON.stringify(a) === JSON.stringify(b);

const CONTACT = (nc: boolean) => `<svg viewBox="0 0 64 26" aria-hidden="true"><path d="M0 13H25M39 13H64M25 3V23M39 3V23${nc ? 'M21 24L43 2' : ''}"/></svg>`;
const COIL = (mark: string) => `<svg viewBox="0 0 64 26" aria-hidden="true"><path d="M0 13H20M44 13H64"/><circle cx="32" cy="13" r="11.5"/><text x="32" y="18">${mark}</text></svg>`;
const BLOCK = (mark: string) => `<svg viewBox="0 0 64 26" aria-hidden="true"><path d="M0 13H7M57 13H64"/><rect x="7" y="2" width="50" height="22"/><text x="32" y="18">${mark}</text></svg>`;

type Pick = { rung: number; block: number; row: number } | { rung: number; out: true };

/** The programming screen: a draft that is edited by hand, and the live picture of what the PLC is running. */
export class Ladder {
  private draft: Rung[] = [];
  private loaded: Rung[] = [];
  private names: Record<string, string> = {};
  private pick: Pick | null = null;
  /** Everything that lights up: the element, and how to find out whether it does. */
  private lamps: { el: HTMLElement; on: (p: Part) => boolean }[] = [];
  private busy = false;
  isOpen = false;

  constructor(private box: HTMLElement, private on: { load(program: Rung[]): void; close(): void; tick(): void }) {
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.close(); });
  }

  open(program: Rung[], names: Record<string, string>) {
    if (!this.isOpen || !same(program, this.loaded)) this.draft = copy(program);
    this.loaded = program; this.names = names; this.pick = null; this.isOpen = true; this.box.hidden = false;
    this.draw();
  }
  close() { if (!this.isOpen) return; this.isOpen = false; this.box.hidden = true; this.on.close(); }
  /** Another program is in the PLC now, for instance after an undo. */
  follow(program: Rung[]) { if (!this.isOpen || same(program, this.loaded)) return; const untouched = !this.changed; this.loaded = program; if (untouched) this.draft = copy(program); this.draw(); }
  /** Shows a program being written, before it is loaded. */
  preview(program: Rung[]) { this.draft = copy(program); this.pick = null; this.draw(); const list = this.box.querySelector('.rungs'); if (list) list.scrollTop = list.scrollHeight; }
  get width() { return this.isOpen ? this.box.offsetWidth : 0; }
  get changed() { return !same(this.draft, this.loaded); }

  /** Called every frame with the PLC as it is right now. */
  live(plc: Part | undefined, busy: boolean) {
    if (!this.isOpen || !plc) return;
    if (busy !== this.busy) { this.busy = busy; this.draw(); }
    const show = !this.changed;
    for (const l of this.lamps) { const lit = (show || l.el.dataset.lamp !== undefined) && l.on(plc); if (l.el.classList.contains('live') !== lit) l.el.classList.toggle('live', lit); }
  }

  private name(bit: string) { return this.names[bit] ?? ''; }
  private act(change: () => void) { change(); this.on.tick(); this.draw(); }
  private button(text: string, run: () => void, cls = 'btn', off = false) { const b = el('button', cls, text); b.type = 'button'; b.disabled = off || this.busy; b.onclick = () => this.act(run); return b; }
  private select(label: string, options: [string, string][], value: string, set: (v: string) => void) {
    const l = el('label', '', label), s = el('select');
    for (const [v, t] of options) { const o = el('option', '', t); o.value = v; s.append(o); }
    s.value = value; s.disabled = this.busy; s.onchange = () => this.act(() => set(s.value)); l.append(s); return l;
  }
  private lit(e: HTMLElement, on: (p: Part) => boolean) { this.lamps.push({ el: e, on }); return e; }

  private draw() {
    const at = this.box.querySelector('.rungs')?.scrollTop ?? 0;
    this.lamps = [];
    const head = el('header'), title = el('h2', '', 'Program');
    head.append(title, this.button('Close', () => this.close()));

    const lights = el('ul', 'io');
    for (const bit of [...INPUTS, ...OUTPUTS]) {
      if (!this.names[bit] && Object.keys(this.names).length) continue;
      const li = el('li'); li.dataset.lamp = ''; li.append(el('i'), el('b', '', bit), el('span', '', this.name(bit)));
      lights.append(this.lit(li, (p) => !!p.memory?.bits[bit]));
    }

    const list = el('ol', 'rungs');
    this.draft.forEach((r, n) => list.append(this.rung(r, n)));
    if (!this.draft.length) list.append(el('p', '', 'The PLC is empty. Add a rung to start.'));
    list.append(this.button('Add a rung', () => { const used = this.draft.map((r) => r.out.bit); this.draft.push({ blocks: [[{ kind: 'no', bit: 'I0' }]], out: { kind: 'coil', bit: WRITABLE.coil.find((b) => !used.includes(b)) ?? 'Q0' } }); this.pick = { rung: this.draft.length - 1, block: 0, row: 0 }; }));

    const double = fighting(this.draft), foot = el('footer');
    if (double) foot.append(el('p', 'warn', `${double} has two coils. The lower rung always wins, so the upper one might as well not be there.`));
    foot.append(el('p', '', this.busy ? 'Test run going on. Hands off for a moment.' : this.changed ? 'Not loaded yet. The PLC still runs the old program.' : 'This is what the PLC is running. Thick and bright means it conducts.'));
    const row = el('div', 'row');
    row.append(this.button('Load into the PLC', () => { this.loaded = copy(this.draft); this.on.load(this.loaded); }, 'btn go', !this.changed), this.button('Drop my changes', () => { this.draft = copy(this.loaded); this.pick = null; }, 'btn', !this.changed));
    foot.append(row);
    this.box.replaceChildren(head, lights, list, this.editor(), foot);
    list.scrollTop = at;
  }

  private rung(r: Rung, n: number) {
    const li = el('li'), line = el('div', 'line');
    line.append(this.lit(el('span', 'rail'), (p) => !!p.live?.[n]));
    r.blocks.forEach((b, i) => {
      const col = el('div', b.length > 1 ? 'block beside' : 'block');
      b.forEach((c, k) => {
        const chosen = this.pick?.rung === n && 'block' in this.pick && this.pick.block === i && this.pick.row === k, e = el('button', `contact${chosen ? ' chosen' : ''}`);
        e.type = 'button'; e.setAttribute('aria-pressed', String(chosen)); e.setAttribute('aria-label', `${c.kind === 'no' ? 'Normally open' : 'Normally closed'} contact ${c.bit} ${this.name(c.bit)}`);
        e.innerHTML = CONTACT(c.kind === 'nc'); e.prepend(el('b', '', c.bit)); e.append(el('small', '', this.name(c.bit) || '\u00a0'));
        e.onclick = () => this.act(() => { this.pick = { rung: n, block: i, row: k }; });
        // It conducts when power has arrived here and its own condition is met.
        col.append(this.lit(e, (p) => !!p.live?.[n]?.blocks[i]?.[k] && (i === 0 || !!p.live[n].reach[i - 1])));
      });
      line.append(col);
    });
    if (!r.blocks.length) line.append(this.button('Add a contact', () => { r.blocks.push([{ kind: 'no', bit: 'I0' }]); this.pick = { rung: n, block: 0, row: 0 }; }));
    const wire = this.lit(el('span', 'wire'), (p) => !!p.live?.[n]?.out), { kind, bit, preset } = r.out, chosen = this.pick?.rung === n && 'out' in this.pick, o = el('button', `contact out${chosen ? ' chosen' : ''}`);
    o.type = 'button'; o.setAttribute('aria-pressed', String(chosen)); o.setAttribute('aria-label', `Output ${KINDS[kind]} ${bit} ${this.name(bit)}`);
    o.innerHTML = isTimer(kind) || isCounter(kind) ? BLOCK({ ton: 'TON', tof: 'TOF', ctu: 'CTU', ctd: 'CTD' }[kind as 'ton']) : COIL(kind === 'set' ? 'S' : kind === 'reset' ? 'R' : '');
    o.prepend(el('b', '', bit));
    const small = el('small', '', isTimer(kind) ? `${preset} s` : isCounter(kind) ? `at ${preset}` : this.name(bit) || '\u00a0'); o.append(small);
    if (isTimer(kind) || isCounter(kind)) this.lamps.push({ el: small, on: (p) => { // the number that is running right now
      const m = p.memory, text = isTimer(kind) ? `${Math.min(m?.times[bit] ?? 0, preset ?? 0).toFixed(1)} of ${preset} s` : `${m?.counts[bit] ?? 0} of ${preset}`;
      if (!this.changed && small.textContent !== text) small.textContent = text;
      return !!m?.bits[bit];
    } });
    o.onclick = () => this.act(() => { this.pick = { rung: n, out: true }; });
    line.append(wire, this.lit(o, (p) => !!p.live?.[n]?.out), el('span', 'rail end'));
    li.append(line);
    return li;
  }

  /** What can be done with whatever is selected. */
  private editor() {
    const box = el('section', 'edit'), { pick } = this, r = pick && this.draft[pick.rung];
    if (!pick || !r) { box.append(el('p', '', 'Click a contact or a coil to change it.')); return box; }
    const named = (bits: string[]): [string, string][] => bits.map((b) => [b, this.name(b) ? `${b}  ${this.name(b)}` : b]);
    const tools = el('div', 'row tight');
    if ('out' in pick) {
      const { out } = r, n = pick.rung;
      box.append(this.select('Output', Object.entries(KINDS), out.kind, (k) => {
        const kind = k as Coil; out.kind = kind;
        if (!bitsFor(kind).includes(out.bit)) out.bit = bitsFor(kind)[0];
        if (isTimer(kind) || isCounter(kind)) out.preset = isTimer(kind) ? 1 : 3; else delete out.preset;
      }), this.select('Writes to', named(bitsFor(out.kind)), out.bit, (b) => { out.bit = b; }));
      if (isTimer(out.kind) || isCounter(out.kind)) {
        const l = el('label', '', isTimer(out.kind) ? 'Seconds' : 'Counts to'), i = el('input'); i.type = 'number'; i.min = isTimer(out.kind) ? '0.1' : '1'; i.max = isTimer(out.kind) ? '60' : '99'; i.step = isTimer(out.kind) ? '0.1' : '1'; i.value = String(out.preset); i.disabled = this.busy;
        i.onchange = () => this.act(() => { const v = Number(i.value), [lo, hi] = [Number(i.min), Number(i.max)]; out.preset = Number.isFinite(v) && v > 0 ? Math.min(hi, Math.max(lo, isTimer(out.kind) ? Math.round(v * 100) / 100 : Math.round(v))) : lo; });
        l.append(i); box.append(l);
      }
      const move = (by: number) => { const [x] = this.draft.splice(n, 1); this.draft.splice(n + by, 0, x); this.pick = { rung: n + by, out: true }; };
      tools.append(this.button('Rung up', () => move(-1), 'btn', n === 0), this.button('Rung down', () => move(1), 'btn', n === this.draft.length - 1), this.button('Delete rung', () => { this.draft.splice(n, 1); this.pick = null; }, 'btn danger'));
    } else {
      const { block, row } = pick, c = r.blocks[block][row], fresh = (): Contact => ({ kind: 'no', bit: 'I1' });
      const kinds = el('div', 'row tight');
      for (const [k, t] of [['no', 'Normally open'], ['nc', 'Normally closed']] as const) { const b = this.button(t, () => { c.kind = k; }); b.setAttribute('aria-pressed', String(c.kind === k)); kinds.append(b); }
      box.append(kinds, this.select('Listens to', named(READABLE), c.bit, (b) => { c.bit = b; }));
      tools.append(
        this.button('Add one in line', () => { r.blocks.splice(block + 1, 0, [fresh()]); this.pick = { rung: pick.rung, block: block + 1, row: 0 }; }, 'btn', r.blocks.length >= 5),
        this.button('Add one below', () => { r.blocks[block].splice(row + 1, 0, fresh()); this.pick = { ...pick, row: row + 1 }; }, 'btn', r.blocks[block].length >= 3),
        this.button('Remove', () => { r.blocks[block].splice(row, 1); if (!r.blocks[block].length) r.blocks.splice(block, 1); this.pick = null; }, 'btn danger'));
    }
    box.append(tools);
    return box;
  }
}
