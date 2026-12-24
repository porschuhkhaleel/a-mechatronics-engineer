import type { JobData } from '../content/jobs';
import { WIRE_COLOURS, type WireColour } from '../sim/bench';
import { SIGNAL } from '../render/look';
import { loadNotes, saveNotes } from '../save/notes';
import { saveSettings, type Settings } from '../save/settings';

export type Tool = 'hands' | 'red' | 'black';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const node = (tag: string, text: string) => { const n = document.createElement(tag); n.textContent = text; return n; };

export interface HudEvents {
  tool(t: Tool): void; colour(c: WireColour): void; undo(): void; redo(): void; fuse(): void; restart(): void; hint(): void; solution(): void; notes(text: string): void; settings(s: Settings): void;
}

/** All HTML on top of the 3D view. */
export class Hud {
  private bubbleTime = 0;
  private swatches = new Map<WireColour, HTMLButtonElement>();

  constructor(private on: HudEvents, readonly settings: Settings) {
    for (const b of document.querySelectorAll<HTMLButtonElement>('.tool')) b.onclick = () => on.tool(b.dataset.tool as Tool);
    for (const c of WIRE_COLOURS) {
      const b = document.createElement('button');
      b.style.background = `#${SIGNAL.wire[c].toString(16).padStart(6, '0')}`;
      b.style.color = c === 'black' || c === 'blue' || c === 'red' ? '#fff' : '#1c1a18';
      b.textContent = c === 'black' ? 'K' : c[0].toUpperCase();
      b.title = `${c[0].toUpperCase()}${c.slice(1)} clip lead`;
      b.setAttribute('aria-label', b.title);
      b.onclick = () => on.colour(c);
      $('swatches').append(b);
      this.swatches.set(c, b);
    }
    $('btn-undo').onclick = () => on.undo();
    $('btn-redo').onclick = () => on.redo();
    $('fuse').onclick = () => on.fuse();
    $('bubble').onclick = () => this.hush();
    $('btn-ticket').onclick = () => this.open('ticket-box');
    $('btn-hint').onclick = () => on.hint();
    $('btn-solution').onclick = () => { $<HTMLDialogElement>('warn-box').close(); on.solution(); };
    this.setUpNotes();
    $('btn-settings').onclick = () => this.open('settings-box');
    $('btn-mute').onclick = () => { settings.muted = !settings.muted; this.applySettings(); };
    for (const d of document.querySelectorAll('dialog')) {
      // Close on a click that starts and ends outside the page, so selecting text or missing a button does not.
      const outside = (e: MouseEvent) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
      let began = false;
      d.addEventListener('pointerdown', (e) => { began = outside(e); });
      d.addEventListener('click', (e) => { if ((began && outside(e)) || (e.target as HTMLElement).dataset.close !== undefined) d.close(); });
    }
    // Buttons must not keep keyboard focus, or Space would press them again.
    $('hud').addEventListener('click', (e) => (e.target as HTMLElement).closest('button')?.blur());

    const bind = (id: string, read: (el: HTMLInputElement) => void) => { $<HTMLInputElement>(id).oninput = (e) => { read(e.target as HTMLInputElement); this.applySettings(); }; };
    bind('set-volume', (el) => { settings.volume = Number(el.value); });
    bind('set-text', (el) => { settings.textScale = Number(el.value); });
    bind('set-quality', (el) => { settings.quality = el.value as Settings['quality']; });
    bind('set-motion', (el) => { settings.reducedMotion = el.checked; });
    bind('set-purr', (el) => { settings.purring = el.checked; });
    bind('set-fps', (el) => { settings.showFps = el.checked; });
  }

  applySettings() {
    const s = this.settings;
    $<HTMLInputElement>('set-volume').value = String(s.volume);
    $<HTMLInputElement>('set-text').value = String(s.textScale);
    $<HTMLInputElement>('set-quality').value = s.quality;
    $<HTMLInputElement>('set-motion').checked = s.reducedMotion;
    $<HTMLInputElement>('set-purr').checked = s.purring;
    $<HTMLInputElement>('set-fps').checked = s.showFps;
    $('btn-mute').textContent = s.muted ? 'Unmute' : 'Mute';
    $('btn-mute').setAttribute('aria-pressed', String(s.muted));
    $('fps').hidden = !s.showFps;
    document.documentElement.style.setProperty('--text', String(s.textScale));
    document.body.classList.toggle('calm', s.reducedMotion);
    saveSettings(s);
    this.on.settings(s);
  }

  onStart(fn: () => void) {
    $('btn-start').onclick = () => { $('title').remove(); $('hud').hidden = false; fn(); };
  }
  open(id: string) { const d = $<HTMLDialogElement>(id); if (!d.open) d.showModal(); }
  get modalOpen() { return document.querySelector('dialog[open]') !== null; }

  setTicket(job: JobData) {
    const box = $('ticket-box');
    const close = node('button', 'Get to work');
    close.className = 'btn'; close.dataset.close = '';
    const row = node('div', ''); row.className = 'row'; row.append(close);
    const signed = node('p', job.boss); signed.className = 'signed';
    box.replaceChildren(node('h2', job.title), ...job.brief.map((t) => node('p', t)), signed, row);
  }

  showDone(job: JobData, facts: [string, string][]) {
    const table = document.createElement('table');
    for (const [k, v] of facts) { const tr = document.createElement('tr'); tr.append(node('td', k), node('td', v)); table.append(tr); }
    const keep = node('button', 'Keep tinkering'), again = node('button', 'Clear the bench and redo it');
    keep.className = again.className = 'btn'; keep.dataset.close = ''; again.dataset.close = '';
    again.onclick = () => this.on.restart();
    const row = node('div', ''); row.className = 'row'; row.append(keep, again);
    $('done-box').replaceChildren(node('h2', 'Job done'), node('p', job.learned), node('h3', 'What your circuit did'), table, node('p', 'That is the only job so far. The other seven come in the next version.'), row);
    this.open('done-box');
  }

  showSolution(job: JobData) {
    const { solution } = job, list = document.createElement('ol'), picture = document.createElement('div');
    picture.innerHTML = solution.diagram; // our own drawing, never player text
    list.append(...solution.steps.map((s) => node('li', s)));
    const close = node('button', 'Back to the bench'); close.className = 'btn'; close.dataset.close = '';
    const row = node('div', ''); row.className = 'row'; row.append(close);
    $('solution-box').replaceChildren(node('h2', `One way to do it: ${job.title}`), picture, list, node('p', solution.why), row);
    this.open('solution-box');
    $('solution-box').scrollTop = 0; // focus lands on the button at the bottom
  }

  private setUpNotes() {
    const box = $<HTMLTextAreaElement>('notes-text'), state = $('notes-state');
    box.value = loadNotes();
    const report = (kept: boolean) => { state.textContent = kept ? 'Saved on this computer as you type.' : 'This browser will not keep your notes. Save a copy as a text file before you leave.'; };
    report(true);
    box.oninput = () => { report(saveNotes(box.value)); this.on.notes(box.value); };
    $('btn-notes').onclick = () => this.open('notes-box');
    $('btn-export').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([box.value], { type: 'text/plain;charset=utf-8' })); a.download = 'laboratory-notes.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }
  get notes() { return $<HTMLTextAreaElement>('notes-text').value; }

  /** Whether the words on screen belong to the professor. */
  get professorTalking() { return this.bubbleTime > 0 && !$('bubble').classList.contains('note'); }

  say(text: string, by: 'professor' | 'note' = 'professor', foot = '') {
    const b = $('bubble');
    b.textContent = text; b.hidden = false;
    if (foot) b.append(node('small', foot));
    b.classList.toggle('note', by === 'note');
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    this.bubbleTime = 4 + text.length / 13;
  }
  hush() { $('bubble').hidden = true; this.bubbleTime = 0; }

  tip(text: string) { const t = $('tip'); if (t.textContent !== text) t.textContent = text; }

  private place(id: string, x: number, y: number, anchorX: number, anchorY: number) {
    const el = $(id), w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, x - w * anchorX));
    const top = Math.max(8, Math.min(window.innerHeight - h - 8, y - h * anchorY));
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }
  label(text: string | null, x = 0, y = 0) {
    const l = $('label');
    l.hidden = !text;
    if (text) { if (l.textContent !== text) l.textContent = text; this.place('label', x, y, 0.5, 1); }
  }
  placeBubble(x: number, y: number) {
    const b = $('bubble');
    if (b.hidden) return;
    b.style.transform = '';
    if (b.classList.contains('note')) this.place('bubble', window.innerWidth / 2, $('corner').offsetHeight + 24, 0.5, 0);
    else this.place('bubble', x + 24, y - 44, 0, 0);
  }
  fuse(show: boolean, x = 0, y = 0) { $('fuse').hidden = !show; if (show) this.place('fuse', x, y, 0.5, 0.5); }

  tools(tool: Tool, colour: WireColour, undo: boolean, redo: boolean) {
    for (const b of document.querySelectorAll<HTMLButtonElement>('.tool')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    for (const [c, b] of this.swatches) b.setAttribute('aria-pressed', String(c === colour));
    $<HTMLButtonElement>('btn-undo').disabled = !undo;
    $<HTMLButtonElement>('btn-redo').disabled = !redo;
  }
  suspense(on: boolean) { $('suspense').classList.toggle('on', on); }
  flash() { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  fps(text: string) { $('fps').textContent = text; }
  update(dt: number) { if (this.bubbleTime > 0 && (this.bubbleTime -= dt) <= 0) this.hush(); }
}
