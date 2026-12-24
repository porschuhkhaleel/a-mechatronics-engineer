import type { JobData } from '../content/jobs';
import { WIRE_COLOURS, type WireColour } from '../sim/bench';
import type { Page } from '../content/notebook';
import { SIGNAL } from '../render/look';
import { loadNotes, saveNotes } from '../save/notes';
import type { Stars } from '../save/progress';
import { saveSettings, type Settings } from '../save/settings';
import type { Question } from '../sim/faults';

export type Tool = 'hands' | 'red' | 'black' | 'clamp' | 'gauge';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const node = (tag: string, text: string) => { const n = document.createElement(tag); n.textContent = text; return n; };

const button = (text: string, run?: () => void, close = true) => { const b = node('button', text) as HTMLButtonElement; b.className = 'btn'; if (close) b.dataset.close = ''; if (run) b.onclick = run; return b; };
const euros = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n)} €`;
const row = (...items: HTMLElement[]) => { const r = node('div', ''); r.className = 'row'; r.append(...items); return r; };
/** Our own drawings only, never player text. */
const drawing = (svg: string) => { const d = document.createElement('div'); d.innerHTML = svg; return d; };

export interface JobRow { id: string; title: string; stars: Stars | null; open: boolean; current: boolean }
export interface RankRows { heading: string; note: string; rows: JobRow[]; skip?: { text: string; id: string } }
export interface LessonRow { id: string; title: string; about: string; done: boolean }
export interface GoodsRow { id: string; name: string; text: string; price: number; owned: boolean; using: boolean; afford: boolean }
/** leave: what the way out is called, or null when there is none yet. */
export interface LessonCard { title: string; step: number; steps: number; said: string; text: string; leave: string | null }
export interface TaskRow { text: string; done: boolean; value?: string }
export interface Result { stars: Stars; why: [string, string, string]; learned: string; promotion?: { to: string; words: string }; pay?: { lines: { text: string; euros: number }[]; total: number; money: number }; xp: { gained: number; total: number }; next?: { title: string; go: () => void }; redo: () => void }
export interface Answer { steps: string[]; why: string; diagram: string; title: string }
export interface Tag { x: number; y: number; text: string; colour: string }

export interface HudEvents {
  test(): void; program(): void;  lessons(): void; lesson(id: string): void; leaveLesson(): void; againLesson(): void; shop(): void; buy(id: string): void; use(id: string, on: boolean): void; skipTo(id: string): void; thermal(): void; scope(): void;
  flow(): void; jobs(): void; pickJob(id: string): void; report(): void; saveFile(): void; loadFile(text: string): string | null; replaceProgress(): void;
 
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
    $('btn-flow').onclick = () => on.flow();
    $('btn-jobs').onclick = () => on.jobs();
    $('btn-lessons').onclick = $('btn-learn').onclick = () => on.lessons();
    $('btn-shop').onclick = () => on.shop();
    $('btn-test').onclick = () => on.test();
    $('btn-plc').onclick = () => on.program();
    $('btn-thermal').onclick = () => on.thermal();
    $('btn-scope').onclick = () => on.scope();
    $('new-page').onclick = () => { this.pageTime = 0; $('new-page').hidden = true; this.slipRun(); };
    $('btn-save-file').onclick = () => on.saveFile();
    $('btn-load-file').onclick = () => $<HTMLInputElement>('load-file').click();
    $<HTMLInputElement>('load-file').onchange = async (e) => {
      const input = e.target as HTMLInputElement, file = input.files?.[0];
      if (!file) return;
      const found = file.size < 2e6 ? on.loadFile(await file.text()) : null;
      input.value = '';
      this.progressSaid(found ?? 'That is not a save file from this game. Nothing has changed.');
      $('btn-replace').hidden = !found;
    };
    $('btn-replace').onclick = () => { $('btn-replace').hidden = true; on.replaceProgress(); };
    $('btn-mute').onclick = () => { settings.muted = !settings.muted; this.applySettings(); };
    for (const d of document.querySelectorAll('dialog')) {
      // Close on a click that starts and ends outside the page, so selecting text or missing a button does not.
      const outside = (e: MouseEvent) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
      let began = false;
      d.addEventListener('pointerdown', (e) => { began = outside(e); });
      d.addEventListener('cancel', (e) => { if (d.dataset.must !== undefined) e.preventDefault(); });
      d.addEventListener('close', () => delete d.dataset.must);
      d.addEventListener('click', (e) => { if ((began && outside(e) && d.dataset.must === undefined) || (e.target as HTMLElement).dataset.close !== undefined) d.close(); });
    }
    // Buttons must not keep keyboard focus, or Space would press them again.
    $('hud').addEventListener('click', (e) => (e.target as HTMLElement).closest('button')?.blur());

    const bind = (id: string, read: (el: HTMLInputElement) => void) => { $<HTMLInputElement>(id).oninput = (e) => { read(e.target as HTMLInputElement); this.applySettings(); }; };
    bind('set-volume', (el) => { settings.volume = Number(el.value); });
    bind('set-text', (el) => { settings.textScale = Number(el.value); });
    bind('set-quality', (el) => { settings.quality = el.value as Settings['quality']; });
    bind('set-motion', (el) => { settings.reducedMotion = el.checked; });
    bind('set-relaxed', (el) => { settings.relaxed = el.checked; });
    bind('set-purr', (el) => { settings.purring = el.checked; });
    bind('set-fps', (el) => { settings.showFps = el.checked; });
  }

  applySettings() {
    const s = this.settings;
    $<HTMLInputElement>('set-volume').value = String(s.volume);
    $<HTMLInputElement>('set-text').value = String(s.textScale);
    $<HTMLInputElement>('set-quality').value = s.quality;
    $<HTMLInputElement>('set-motion').checked = s.reducedMotion;
    $<HTMLInputElement>('set-relaxed').checked = s.relaxed;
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

  onStart(nextUp: string, sit: () => void, choose: () => void) {
    $('next-up').textContent = nextUp;
    $('btn-start').onclick = sit;
    $('btn-choose').onclick = choose;
  }
  leaveTitle() { $('title').remove(); $('hud').hidden = false; }
  open(id: string) { const d = $<HTMLDialogElement>(id); if (!d.open) d.showModal(); }
  get modalOpen() { return document.querySelector('dialog[open]') !== null; }

  setTicket(job: JobData, reportDue: boolean) {
    const signed = node('p', job.boss); signed.className = 'signed';
    $('ticket-box').replaceChildren(
      node('h2', job.title), ...job.brief.map((t) => node('p', t)), ...(job.drawing ? [drawing(job.drawing)] : []), signed,
      row(...(reportDue ? [button('Write the report', () => this.on.report())] : []), button('Get to work'), button('Start this job over', () => this.on.restart())),
    );
    $('btn-ticket').textContent = reportDue ? 'Write report' : 'Job ticket';
  }

  /** The report form. filed gets the index chosen for every question. */
  showReport(facts: [string, string][], questions: Question[], filed: (choices: number[]) => void) {
    const table = document.createElement('table');
    for (const [k, v] of facts) { const tr = document.createElement('tr'); tr.append(node('td', k), node('td', v)); table.append(tr); }
    const chosen: number[] = questions.map(() => -1), file = button('File the report', () => filed(chosen), false);
    file.disabled = true;
    const sets = questions.map((q, i) => {
      const set = document.createElement('fieldset');
      set.append(node('legend', q.question), ...q.options.map((o, k) => {
        const label = document.createElement('label'), input = document.createElement('input');
        input.type = 'radio'; input.name = `q${i}`;
        input.onchange = () => { chosen[i] = k; file.disabled = chosen.includes(-1); };
        label.append(input, node('span', o.text));
        return label;
      }));
      return set;
    });
    $('report-box').replaceChildren(node('h2', 'Job report'), ...(facts.length ? [node('h3', 'What your circuit did'), table] : []), ...sets, row(file, button('Not yet, back to the bench')));
    this.open('report-box'); $('report-box').scrollTop = 0;
  }

  showResult(title: string, questions: Question[], chosen: number[], r: Result) {
    const answers = questions.flatMap((q, i) => {
      const o = q.options[chosen[i]], p = node('p', o.text);
      p.className = `answer ${o.right ? 'right' : 'wrong'}`;
      p.append(node('small', o.why));
      return [node('h3', q.question), p];
    });
    const stars = document.createElement('ul'); stars.className = 'stars';
    ['Diagnosis', 'No parts burnt', 'Safe work'].forEach((name, i) => {
      const li = document.createElement('li'), words = document.createElement('div');
      li.classList.toggle('on', r.stars[i]); li.setAttribute('aria-label', `${name}: ${r.stars[i] ? 'star earned' : 'no star'}`);
      words.append(node('b', `${name}. `), node('span', r.why[i])); li.append(words); stars.append(li);
    });
    const extra: HTMLElement[] = [];
    if (r.promotion) { const box = node('div', ''); box.className = 'promotion'; box.append(node('strong', `Promoted to ${r.promotion.to}`), node('em', r.promotion.words));
      if (!r.next) box.append(node('small', 'Your next workplace is not built yet. Until then every job can be played again, with other faults.')); extra.push(box); }
    if (r.pay) {
      const t = document.createElement('table'); t.className = 'pay';
      for (const [k, v] of [...r.pay.lines.map((l) => [l.text, euros(l.euros)]), ['Paid out', euros(r.pay.total)]]) { const tr = document.createElement('tr'); tr.append(node('td', k), node('td', v)); t.append(tr); }
      extra.push(t);
    }
    const sums = node('p', `${r.xp.gained ? `${r.xp.gained} new experience, ${r.xp.total} in all.` : `${r.xp.total} experience in all.`}${r.pay ? ` You now have ${euros(r.pay.money)}.` : ''}`); sums.className = 'sums';
    const go = r.next ? [button(`Next job: ${r.next.title}`, r.next.go)] : [];
    $('report-box').replaceChildren(node('h2', `${title}: done`), ...extra.filter((e) => e.tagName !== 'TABLE'), stars, ...extra.filter((e) => e.tagName === 'TABLE'), sums, node('p', r.learned), ...answers, row(...go, button('Keep tinkering'), button('Do this job again', r.redo)));
    this.open('report-box'); $('report-box').scrollTop = 0;
  }

  showJobs(ranks: RankRows[], stars: number) {
    const total = ranks.reduce((n, r) => n + r.rows.length * 3, 0);
    $('jobs-box').replaceChildren(node('h2', 'All jobs'), node('p', `${stars} of ${total} stars. Finish a job to open the next one; a star once earned is yours to keep.`), ...ranks.flatMap((r) => {
      const list = document.createElement('ol');
      r.rows.forEach((j, i) => {
        const li = document.createElement('li'), marks = node('i', j.stars ? j.stars.map((s) => (s ? '★' : '☆')).join('') : '');
        if (j.stars) marks.setAttribute('aria-label', `${j.stars.filter(Boolean).length} of 3 stars`);
        li.classList.toggle('shut', !j.open); li.classList.toggle('here', j.current);
        li.append(node('b', String(i + 1)), node('span', j.title), marks, j.open ? button(j.stars ? 'Play again' : 'Start', () => this.on.pickJob(j.id)) : node('small', 'Locked'));
        list.append(li);
      });
      const { skip } = r;
      return [node('h3', r.heading), node('p', r.note), list, ...(skip ? [row(button(skip.text, () => this.on.skipTo(skip.id)))] : [])];
    }), row(button('Close')));
    this.open('jobs-box'); $('jobs-box').querySelector('.here')?.scrollIntoView({ block: 'center' });
  }

  // ---- tutorials ----

  showLessons(rows: LessonRow[], started: boolean) {
    const list = document.createElement('ol');
    for (const l of rows) {
      const li = document.createElement('li'), words = document.createElement('div'), mark = node('b', l.done ? '✓' : '');
      if (l.done) mark.setAttribute('aria-label', 'done');
      words.append(node('strong', l.title), node('small', l.about));
      li.append(mark, words, button(l.done ? 'Again' : 'Start', () => this.on.lesson(l.id)));
      list.append(li);
    }
    $('lessons-box').replaceChildren(node('h2', 'Tutorial'), node('p', started ? 'A minute or two each, as often as you like. Your job waits exactly as you left it.' : 'A minute or two each, as often as you like.'), list, row(...(started ? [button('Read the notebook pages', () => this.openNotes('pages'))] : []), button('Close')));
    this.open('lessons-box');
  }
  /** The step to do now, or null when no tutorial is running. */
  lesson(card: LessonCard | null) {
    const box = $('lesson');
    box.hidden = !card;
    for (const id of ['btn-hint', 'btn-ticket']) $(id).hidden = !!card;
    for (const id of ['btn-jobs', 'btn-lessons']) $(id).hidden = !!card && !card.leave;
    if (!card) { this.pointers([]); return; }
    const said = node('p', card.said); said.className = 'said'; said.hidden = !card.said;
    box.replaceChildren(node('h2', card.title), node('small', `Step ${card.step} of ${card.steps}`), said, node('p', card.text), row(button('Start over', () => this.on.againLesson(), false), ...(card.leave ? [button(card.leave, () => this.on.leaveLesson(), false)] : [])));
  }
  lessonDone(title: string, words: string, picture: string, go: { text: string; run: () => void }[]) {
    $('lessons-box').replaceChildren(node('h2', `${title}: done`), drawing(picture), node('p', words), node('p', 'The Tutorial button at the top brings this back whenever you need it.'), row(...go.map((b) => button(b.text, b.run))));
    this.open('lessons-box');
    $('lessons-box').dataset.must = ''; // one of the buttons says where to go next
  }
  /** Bouncing arrows at the things a tutorial talks about. */
  pointers(at: { x: number; y: number }[]) {
    const box = $('pointers');
    while (box.children.length < at.length) box.append(document.createElement('i'));
    [...box.children].forEach((el, i) => { const e = el as HTMLElement, p = at[i]; e.hidden = !p; if (p) { e.style.left = `${Math.round(p.x)}px`; e.style.top = `${Math.round(p.y)}px`; } });
  }

  // ---- control lab ----

  /** Which of the lab's buttons this job needs. */
  lab(test: boolean, plc: boolean, air: boolean) { $('btn-test').hidden = !test; $('btn-plc').hidden = !plc; $('btn-gauge').hidden = !air; }
  programOpen(open: boolean, width: number) { $('btn-plc').setAttribute('aria-pressed', String(open)); $('hud').classList.toggle('side', open); $('hud').style.setProperty('--side', `${open ? width : 0}px`); }
  get ladderBox() { return $('ladder'); }
  /** What the test run is doing, or null when there is none. */
  testing(now: { words: string; step: number; steps: number } | null) {
    const box = $('testing');
    $('btn-test').textContent = now ? 'Stop the test' : 'Test run';
    if (box.hidden !== !now) box.hidden = !now;
    const text = now ? `${now.words}|${now.step}` : '';
    if (!now || box.dataset.now === text) return;
    box.dataset.now = text; const bar = document.createElement('progress'); bar.max = now.steps; bar.value = now.step; bar.setAttribute('aria-hidden', 'true');
    box.replaceChildren(node('b', 'Test run'), node('span', now.words), bar);
  }
  deadline(text: string | null, late = false) { const d = $('deadline'); d.hidden = text === null; if (text !== null && d.textContent !== text) d.textContent = text; d.classList.toggle('late', late); }

  // ---- shop ----

  wallet(money: number, open: boolean) { const b = $('btn-shop'); b.hidden = !open; b.textContent = `Shop, ${euros(money)}`; }
  gear(clamp: boolean, thermal: boolean, scope: boolean) { $('btn-clamp').hidden = !clamp; $('btn-thermal').hidden = !thermal; $('btn-scope').hidden = !scope; }
  lamps(thermal: boolean, scope: boolean) { $('btn-thermal').setAttribute('aria-pressed', String(thermal)); $('btn-scope').setAttribute('aria-pressed', String(scope)); $('scope').hidden = !scope; }
  get scopeCanvas() { return $<HTMLCanvasElement>('scope'); }
  showShop(money: number, shelves: { heading: string; rows: GoodsRow[] }[]) {
    const at = $('shop-box').scrollTop;
    $('shop-box').replaceChildren(node('h2', 'Tool shop'), node('p', `You have ${euros(money)}. No job ever needs anything from here.`), ...shelves.flatMap((s) => {
      const list = document.createElement('ul');
      for (const g of s.rows) {
        const li = document.createElement('li'), words = document.createElement('div');
        words.append(node('strong', g.name), node('small', g.text));
        const b = g.owned ? button(g.using ? 'Put away' : 'Use', () => this.on.use(g.id, !g.using), false) : button(g.afford ? 'Buy' : 'Too dear', () => this.on.buy(g.id), false);
        b.disabled = !g.owned && !g.afford; b.setAttribute('aria-label', `${b.textContent} ${g.name}`);
        li.append(words, node('b', g.owned ? 'yours' : euros(g.price)), b); list.append(li);
      }
      return [node('h3', s.heading), list];
    }), row(button('Close')));
    this.open('shop-box'); $('shop-box').scrollTop = at;
  }

  warn(look: string, cost: string) { $('warn-look').textContent = look; $('warn-cost').textContent = cost; this.open('warn-box'); }

  showSolution(answer: Answer) {
    const list = document.createElement('ol');
    list.append(...answer.steps.map((s) => node('li', s)));
    $('solution-box').replaceChildren(node('h2', answer.title), drawing(answer.diagram), list, node('p', answer.why), row(button('Back to the bench')));
    this.open('solution-box');
    $('solution-box').scrollTop = 0; // focus lands on the button at the bottom
  }

  tasks(rows: TaskRow[]) {
    const box = $('tasks');
    box.hidden = rows.length === 0;
    box.replaceChildren(...rows.map((t) => { const li = node('li', ''); li.className = t.done ? 'done' : ''; li.append(node('span', t.text)); if (t.value) li.append(node('b', t.value)); return li; }));
  }

  scaleTop(volts: number) { $('scale-top').textContent = `${volts} V`; }
  /** The electricity button and its legend. left is how many looks remain, null for as many as you like. */
  flowState(allowed: boolean, on: boolean, left: number | null) {
    const b = $<HTMLButtonElement>('btn-flow');
    b.hidden = !allowed; b.disabled = !on && left === 0;
    b.textContent = left === null ? 'Electricity' : `Electricity (${left} left)`;
    b.setAttribute('aria-pressed', String(on));
    $('scale').hidden = !on;
    if (!on) this.tags([]);
  }
  tags(list: Tag[]) {
    const box = $('tags'), placed: Tag[] = [];
    for (const t of [...list].sort((a, b) => a.x - b.x)) { // neighbours step up instead of covering each other
      for (let hit; (hit = placed.find((q) => Math.abs(q.x - t.x) < 50 && Math.abs(q.y - t.y) < 23)); ) t.y = hit.y - 24;
      placed.push(t);
    }
    while (box.children.length < list.length) box.append(document.createElement('span'));
    [...box.children].forEach((el, i) => {
      const t = list[i], span = el as HTMLElement;
      span.hidden = !t;
      if (!t) return;
      if (span.textContent !== t.text) span.textContent = t.text;
      if (span.style.backgroundColor !== t.colour) span.style.backgroundColor = t.colour;
      span.style.transform = `translate(${Math.round(t.x)}px, ${Math.round(t.y)}px) translate(-50%, -130%)`;
    });
  }

  progressSaid(text: string) { $('save-state').textContent = text; }

  private pageTime = 0;
  private slipRun = () => {};
  newPage(title: string) { this.slip(`New in your notebook: ${title}`, () => this.openNotes('pages')); }
  /** A slip of paper that can be clicked for a few seconds. */
  slip(text: string, run: () => void) { this.slipRun = run; const b = $('new-page'); b.textContent = text; b.hidden = true; void b.offsetWidth; b.hidden = false; this.pageTime = 9; }
  /** Newest page first. */
  setPages(pages: Page[]) {
    $('tab-pages').textContent = `Pages (${pages.length})`;
    $('notes-pages').replaceChildren(...(pages.length ? pages.map((p) => { const a = document.createElement('article'); a.append(node('h3', p.title), drawing(p.picture), node('p', p.text)); return a; }) : [node('p', 'Empty so far. Pages write themselves when you meet a new idea.')]));
  }
  openNotes(tab: 'mine' | 'pages' = 'mine') {
    for (const t of ['mine', 'pages'] as const) { $(`notes-${t}`).hidden = t !== tab; $(`tab-${t}`).setAttribute('aria-selected', String(t === tab)); }
    this.open('notes-box');
    if (tab === 'pages') $('notes-pages').scrollTop = 0;
  }

  private setUpNotes() {
    const box = $<HTMLTextAreaElement>('notes-text'), state = $('notes-state');
    box.value = loadNotes();
    const report = (kept: boolean) => { state.textContent = kept ? 'Saved on this computer as you type.' : 'This browser will not keep your notes. Save a copy as a text file before you leave.'; };
    report(true);
    box.oninput = () => { report(saveNotes(box.value)); this.on.notes(box.value); };
    $('btn-notes').onclick = () => this.openNotes();
    $('tab-mine').onclick = () => this.openNotes('mine');
    $('tab-pages').onclick = () => this.openNotes('pages');
    $('btn-export').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([box.value], { type: 'text/plain;charset=utf-8' })); a.download = 'laboratory-notes.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }
  get notes() { return $<HTMLTextAreaElement>('notes-text').value; }
  set notes(text: string) { const box = $<HTMLTextAreaElement>('notes-text'); box.value = text; box.dispatchEvent(new Event('input')); }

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
  update(dt: number) {
    if (this.bubbleTime > 0 && (this.bubbleTime -= dt) <= 0) this.hush();
    if (this.pageTime > 0 && (this.pageTime -= dt) <= 0) $('new-page').hidden = true;
  }
}
