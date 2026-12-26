import type { JobData } from '../content/jobs';
import type { Check } from '../sim/selfCheck';
import { WIRE_COLOURS, type WireColour } from '../sim/bench';
import type { Page } from '../content/notebook';
import { SIGNAL } from '../render/look';
import { loadNotes, saveNotes } from '../save/notes';
import type { Stars } from '../save/progress';
import { saveSettings, type Settings } from '../save/settings';
import { ACTION_GROUPS, BASIC_KEYS, SUGGESTED_KEYS, actionName, allowed, dropKey, giveKey, keyName, keyOf, type Keys } from './keys';
import type { Question } from '../sim/faults';

export type Tool = 'hands' | 'red' | 'black' | 'clamp' | 'gauge';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const node = (tag: string, text: string) => { const n = document.createElement(tag); n.textContent = text; return n; };

/** Writes on a button without rubbing out the key it shows. */
const write = (id: string, text: string) => { const e = $(id), s = e.querySelector('span') ?? e; if (s.textContent !== text) s.textContent = text; };
const button = (text: string, run?: () => void, close = true) => { const b = node('button', text) as HTMLButtonElement; b.className = 'btn'; if (close) b.dataset.close = ''; if (run) b.onclick = run; return b; };
const euros = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n)}\u00a0€`;
const row = (...items: HTMLElement[]) => { const r = node('div', ''); r.className = 'row'; r.append(...items); return r; };
/** Our own drawings only, never player text. */
const drawing = (svg: string) => { const d = document.createElement('div'); d.innerHTML = svg; return d; };

export interface JobRow { id: string; title: string; stars: Stars | null; open: boolean; current: boolean }
export interface RankRows { heading: string; note: string; rows: JobRow[]; skip?: { text: string; id: string } }
export interface LessonRow { id: string; title: string; about: string; done: boolean }
export interface GoodsRow { id: string; name: string; text: string; price: number; /** What you get for it when you sell it. */ back: number; owned: boolean; using: boolean; afford: boolean }
/** leave: what the way out is called, or null when there is none yet. */
export interface LessonCard { title: string; step: number; steps: number; said: string; text: string; leave: string | null }
/** A step of a job that is being solved for the player. end: it is finished, or it was only something to see. */
export interface WatchCard { title: string; step: number; steps: number; words: string; paused: boolean; end?: true | 'seen' }
/** One ticket on the board of a shift. */
export interface BoardRow { /** Whether Jette can go there, is there or was there. */ jette?: 'can' | 'busy' | 'did'; title: string; place: string; who: string; says: string; perMinute: number; lost: number; state: 'open' | 'begun' | 'here' | 'paperwork' | 'done'; /** Whose machine it hangs on, and whether that is still the trouble. */ needs: string }
export interface Board { /** Jette: what she costs, what you have, and whether she was here already. */ help: { price: number; money: number; used?: 'busy' | 'done'; sells: boolean }; title: string; brief: string[]; rows: BoardRow[]; clock: string; relaxed: boolean }
/** The last page of the career. */
export interface Ending { onTime: boolean; lines: { who: string; says: string }[]; facts: [string, string][]; night(): void }
export interface TaskRow { text: string; done: boolean; value?: string }
export interface Result { stars: Stars; why: [string, string, string]; learned: string; promotion?: { to: string; words: string }; pay?: { lines: { text: string; euros: number }[]; total: number; money: number }; xp: { gained: number; total: number }; /** What the order of a shift has cost. */ order?: string; next?: { title: string; /** What the button says, when it is not the next job. */ name?: string; go: () => void }; redo: () => void }
export interface Answer { steps: string[]; why: string; diagram: string; title: string }
export interface Tag { x: number; y: number; text: string; colour: string }

/** What a choice is called, and what still has to be done for it. */
export interface Choice { id: string; name: string; needs?: string }
export interface DecorCard {
  jobs: number; pictureAt: number; deskAt: number; picture: string | null; frame: string; frames: Choice[];
  places: { id: string; name: string; what: string; choices: Choice[] }[]; mat: string; mats: Choice[]; lights: boolean; lightsNeed?: string; said: string;
}

/** Fills the whole screen, or goes back to the window. */
async function fullScreen() {
  if (document.fullscreenElement) { await document.exitFullscreen(); return; }
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Esc goes back a step in the game, so where the browser allows it, it has to be held down to leave the full screen.
    await (navigator as Navigator & { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard?.lock?.(['Escape']);
  } catch { /* the browser said no; F11 still works */ }
}
function showsFull() {
  const on = !!document.fullscreenElement, name = on ? 'Leave full screen' : 'Full screen';
  document.documentElement.classList.toggle('filled', on);
  for (const id of ['btn-full', 'btn-full-title']) { $(id).setAttribute('aria-label', name); $(id).title = name; }
  write('btn-full-title', name);
}

/** One thing to try from the test page. */
export interface Trick { id: string; name: string }

export interface HudEvents {
  check(): void; checkAll(): void; watchAll(rank?: string): void; trick(id: string): void; testJob(id: string, solve: boolean): void; untest(): void;
  decorate(): void; hangPicture(file: Blob): void; takePictureDown(): void; put(place: string, what: string | null): void; dress(change: { mat?: string; frame?: string; lights?: boolean }): void;
  test(): void; program(): void;  lessons(): void; lesson(id: string): void; leaveLesson(): void; againLesson(): void; shop(): void; buy(id: string): void; use(id: string, on: boolean): void; skipTo(id: string): void; thermal(): void; scope(): void; stepBack(): void; visit(place: string): void; aim(place: string | null): void; take(index: number, at: { x: number; y: number }): void;
  pet(): void; flow(): void; jobs(): void; pickJob(id: string): void; report(): void; saveFile(): void; loadFile(text: string): string | null; replaceProgress(): void;
 
  board(): void; goTo(i: number): void; hire(i: number): void; sellFor(): void; toBoard(): void; sell(id: string): void; night(): void; pickColour(): void; tool(t: Tool): void; undo(): void; redo(): void; fuse(): void; restart(): void; hint(): void; solution(): void; askSolve(): void; solve(): void; pause(): void; nextStep(): void; stopDemo(): void; keepDemo(): void; notes(text: string): void; settings(s: Settings): void;
}

/** All HTML on top of the 3D view. */
export class Hud {
  private bubbleTime = 0;
  private swatches = new Map<WireColour, HTMLElement>();

  constructor(private on: HudEvents, readonly settings: Settings) {
    for (const b of document.querySelectorAll<HTMLButtonElement>('.tool')) b.onclick = () => on.tool(b.dataset.tool as Tool);
    for (const c of WIRE_COLOURS) {
      const b = document.createElement('i');
      b.style.background = `#${SIGNAL.wire[c].toString(16).padStart(6, '0')}`;
      b.style.color = c === 'black' || c === 'blue' || c === 'red' ? '#fff' : '#1c1a18';
      b.textContent = c === 'black' ? 'K' : c[0].toUpperCase();
      b.title = `${c[0].toUpperCase()}${c.slice(1)} lead`;
      b.dataset.colour = c;
      this.swatches.set(c, b);
    }
    $('colours').append(...this.swatches.values(), node('b', ''), node('small', 'Scroll to choose, click to take it. Right-click keeps the old one.'));
    new ResizeObserver(() => document.documentElement.style.setProperty('--bar', `${$('corner').offsetHeight}px`)).observe($('corner'));
    new ResizeObserver(() => document.documentElement.style.setProperty('--tools', `${$('tools').offsetHeight}px`)).observe($('tools'));
    $('btn-menu').onclick = () => this.menu(!!$('menu').hidden);
    // Choosing something from the menu folds it up again, and so does a click anywhere else.
    addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest?.('#btn-menu')) this.menu(false); });
    addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest?.('#btn-menu, #menu')) this.menu(false); }, true);
    $('btn-keys').onclick = () => { this.close('settings-box'); this.showKeys('Back to settings', () => this.open('settings-box')); };
    this.listenForPictures();
    $('btn-check').onclick = () => on.check(); $('btn-untest').onclick = () => on.untest();
    $('btn-decorate').onclick = () => on.decorate();
    $('btn-colour').onclick = () => on.pickColour();
    $('btn-undo').onclick = () => on.undo();
    $('btn-redo').onclick = () => on.redo();
    $('fuse').onclick = () => on.fuse();
    $('pet').onclick = () => on.pet();
    $('bubble').onclick = () => this.hush();
    $('btn-ticket').onclick = () => this.open('ticket-box');
    $('btn-board').onclick = () => on.board();
    $('btn-solve').onclick = () => on.askSolve();
    for (const b of document.querySelectorAll<HTMLElement>('[data-solve]')) b.addEventListener('click', () => { b.closest('dialog')!.close(); on.solve(); });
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
    $('btn-back').onclick = () => on.stepBack(); $('spots').onclick = (e) => { const b = (e.target as Element).closest('button'); if (b) on.visit(b.dataset.place!); };
    $('spots').onpointerover = $('spots').onpointerout = (e) => on.aim(e.type === 'pointerover' ? (e.target as Element).closest<HTMLElement>('button')?.dataset.place ?? null : null);
    // A part can be dragged out of the bag, or clicked and then clicked where it goes.
    const pick = (e: MouseEvent) => { const b = (e.target as Element).closest<HTMLElement>('[data-bag]'); if (!b) return; const r = b.getBoundingClientRect(); on.take(Number(b.dataset.bag), e.detail || e.type === 'pointerdown' ? { x: e.clientX, y: e.clientY } : { x: r.right, y: r.top + r.height / 2 }); };
    $('bag').onpointerdown = (e) => { if (e.button === 0) pick(e); }; $('bag').onclick = (e) => { if (!e.detail) pick(e); }; // detail 0: from the keyboard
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
    for (const b of ['btn-full', 'btn-full-title']) $(b).onclick = () => fullScreen();
    document.addEventListener('fullscreenchange', () => showsFull());
    if (!document.fullscreenEnabled) for (const b of ['btn-full', 'btn-full-title']) $(b).hidden = true;
    $('btn-mute').onclick = () => { settings.muted = !settings.muted; this.applySettings(); };
    for (const d of document.querySelectorAll('dialog')) {
      // Close on a click that starts and ends outside the page, so selecting text or missing a button does not.
      const outside = (e: MouseEvent) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
      let began = false;
      d.addEventListener('pointerdown', (e) => { began = outside(e); });
      d.addEventListener('cancel', (e) => { if (d.dataset.must === undefined) return; e.preventDefault(); d.querySelector<HTMLButtonElement>('.row button')?.click(); }); // Esc takes the first way on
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
    bind('set-purr', (el) => { settings.purring = Number(el.value); });
    bind('set-fps', (el) => { settings.showFps = el.checked; });
  }

  applySettings() {
    const s = this.settings;
    $<HTMLInputElement>('set-volume').value = String(s.volume);
    $<HTMLInputElement>('set-text').value = String(s.textScale);
    $<HTMLInputElement>('set-quality').value = s.quality;
    $<HTMLInputElement>('set-motion').checked = s.reducedMotion;
    $<HTMLInputElement>('set-relaxed').checked = s.relaxed;
    $<HTMLInputElement>('set-purr').value = String(s.purring);
    $<HTMLInputElement>('set-fps').checked = s.showFps;
    write('btn-mute', s.muted ? 'Unmute' : 'Mute');
    $('btn-mute').setAttribute('aria-pressed', String(s.muted));
    $('fps').hidden = !s.showFps;
    document.documentElement.style.setProperty('--text', String(s.textScale));
    document.body.classList.toggle('calm', s.reducedMotion);
    this.keycaps();
    saveSettings(s);
    this.on.settings(s);
  }

  onStart(nextUp: string, sit: () => void, choose: () => void) {
    $('next-up').textContent = nextUp;
    $('btn-start').onclick = sit;
    $('btn-choose').onclick = choose;
  }
  leaveTitle() { $('title').remove(); $('hud').hidden = false; }
  close(id: string) { const d = $<HTMLDialogElement>(id); if (d.open) d.close(); }
  open(id: string) { const d = $<HTMLDialogElement>(id); if (!d.open) d.showModal(); }
  /** Does what the button of this action does, if it can be pressed right now. One that is folded away in the menu can. */
  press(id: string): boolean {
    const b = document.querySelector<HTMLButtonElement>(`#hud [data-act="${CSS.escape(id)}"]`);
    if (!b || b.disabled || b.hidden) return false;
    b.click();
    return true;
  }
  get menuOpen() { return !$('menu').hidden; }
  get speaking() { return !$('bubble').hidden; }
  menu(open: boolean) { $('menu').hidden = !open; $('btn-menu').setAttribute('aria-expanded', String(open)); }
  /** Every button that has a key shows it. */
  private keycaps() {
    for (const b of document.querySelectorAll<HTMLElement>('#hud [data-act]')) {
      const key = this.keys[b.dataset.act!], cap = b.querySelector('kbd');
      if (!key) cap?.remove(); else if (cap) cap.textContent = keyName(key); else b.prepend(node('kbd', keyName(key)));
    }
  }
  get keys(): Keys { return this.settings.keys ?? BASIC_KEYS; }
  /** " or press Q", for a hint on how to do something, or nothing if that has no key. */
  orKey(id: string) { const key = this.keys[id]; return key ? ` or press ${keyName(key)}` : ''; }

  /** The page on which the player gives keys to things. then: what follows when it is closed. */
  showKeys(go = 'Done', then?: () => void) {
    const { settings } = this, box = $<HTMLDialogElement>('keys-box');
    settings.keys ??= { ...BASIC_KEYS };
    let waiting: string | null = null, said = '';
    const set = (keys: Keys, words = '') => { settings.keys = keys; said = words; waiting = null; this.applySettings(); draw(); };
    const draw = () => {
      const at = box.scrollTop, keys = this.keys;
      const mouse = document.createElement('ul'); mouse.className = 'mouse';
      for (const [how, what] of [['Click', 'Connect a wire, pick up a part, flip a switch, press a button.'], ['Right-click', 'Remove something, or let go of what you hold.'], ['Scroll', 'Look closer. With a part in your hand, turn it.'], ['Esc', 'Go back one step, from anything. With nothing open, it opens the menu.']]) { const li = node('li', ''); li.append(node('b', how), node('span', what)); mouse.append(li); }
      const foot = document.createElement('footer'), state = node('p', said); state.id = 'keys-state'; state.setAttribute('role', 'status');
      box.replaceChildren(node('h2', 'Mouse and keys'), node('p', 'The mouse does everything. If you want a key for something too, click its box and press the key.'), mouse,
        ...ACTION_GROUPS.flatMap((g) => {
          const list = document.createElement('ul'); list.className = 'keys';
          for (const a of g.actions) {
            const li = node('li', ''), key = keys[a.id], b = button(waiting === a.id ? 'Press a key' : key ? keyName(key) : 'No key', () => { waiting = waiting === a.id ? null : a.id; said = ''; draw(); }, false);
            b.classList.toggle('waiting', waiting === a.id); b.classList.toggle('none', !key && waiting !== a.id); b.setAttribute('aria-label', `${a.name}: ${b.textContent}`);
            li.append(node('span', a.name), b);
            if (key && waiting !== a.id) { const x = button('×', () => set(dropKey(keys, a.id)), false); x.className = 'btn clear'; x.setAttribute('aria-label', `Take the key from ${a.name}`); b.before(x); }
            list.append(li);
          }
          return [node('h3', g.heading), list];
        }), foot);
      foot.append(state, row(button(go), button('Give everything a key', () => set({ ...SUGGESTED_KEYS }, 'Everything has a key now. Change any of them.'), false), button('Only the first four', () => set({ ...BASIC_KEYS }, 'Back to the hands, the two probes and the lead colour.'), false)));
      box.scrollTop = at;
    };
    const listen = (e: KeyboardEvent) => {
      if (!waiting) return;
      e.preventDefault(); e.stopPropagation();
      const key = keyOf(e), id = waiting;
      if (key === 'escape') { waiting = null; said = ''; draw(); return; }
      if (/^(shift|control|alt|altgraph|meta)$/.test(key)) return; // perhaps on the way to another key
      if (!allowed(key)) { said = 'That key is taken by the browser. Try another one.'; draw(); return; }
      const { keys, from } = giveKey(this.keys, id, key);
      set(keys, from ? `${keyName(key)} was the key for ${actionName(from)}, which has none now.` : `${keyName(key)}: ${actionName(id)}.`);
    };
    draw(); this.applySettings();
    window.addEventListener('keydown', listen, true);
    box.addEventListener('close', () => { window.removeEventListener('keydown', listen, true); then?.(); }, { once: true });
    this.open('keys-box'); box.scrollTop = 0;
  }
  /** The six colours beside the pointer, while the wheel chooses one. */
  colours(now: WireColour | null, x = 0, y = 0, what = '') {
    const box = $('colours');
    box.hidden = !now;
    if (!now) return;
    for (const [c, i] of this.swatches) i.classList.toggle('on', c === now);
    const name = `${what}: ${now}`, b = box.querySelector('b')!;
    if (b.textContent !== name) b.textContent = name;
    this.place('colours', x, y, 0.5, 1);
  }
  get modalOpen() { return document.querySelector('dialog[open]') !== null; }

  setTicket(job: JobData, reportDue: boolean, onShift = false) {
    const signed = node('p', job.boss); signed.className = 'signed';
    $('ticket-box').replaceChildren(
      node('h2', job.title), ...job.brief.map((t) => node('p', t)), ...(job.drawing ? [drawing(job.drawing)] : []), signed,
      row(...(reportDue ? [button('Write the report', () => this.on.report(), true)] : []), button('Get to work', undefined, true), button(onShift ? 'Start the whole shift over' : 'Start this job over', () => this.on.restart(), true)),
    );
    write('btn-ticket', reportDue ? 'Write report' : 'Job ticket');
    this.solvable = job.hints !== 'three'; $('btn-solve').hidden = !this.solvable;
  }
  /** Not in the last rank: there, hints are all there is. */
  private solvable = true;

  /** The button in the corner that leads to the board. Null: there is no shift. */
  tickets(left: number | null) { $('btn-board').hidden = left === null; if (left !== null) write('btn-board', left ? `All tickets, ${left} open` : 'All tickets'); }
  /** Every ticket of a shift, what it costs, and the way there. */
  showBoard(b: Board) {
    const { help } = b, short = help.price - help.money, list = document.createElement('ol');
    b.rows.forEach((r, i) => {
      const li = document.createElement('li'), words = document.createElement('div'), price = document.createElement('div'), runs = r.state === 'paperwork' || r.state === 'done';
      li.className = r.state; words.className = 'said'; price.className = 'price';
      words.append(node('strong', r.title), node('small', r.place)); if (r.state !== 'done') words.append(node('q', r.says), node('small', r.who)); if (r.needs && !runs) { const n = node('em', r.needs); words.append(n); }
      price.append(node('b', runs ? 'Runs' : `${euros(r.perMinute)} a minute`), node('small', b.relaxed ? '' : `${euros(r.lost)} so far`));
      const go = document.createElement('div'); go.className = 'ways';
      go.append(r.jette === 'did' ? node('small', 'Mended by Jette') : r.jette === 'busy' ? node('small', 'Jette is on it') : r.state === 'done' ? node('small', 'Done and signed') : button(r.state === 'here' ? 'Stay here' : r.state === 'paperwork' ? 'Write report' : r.state === 'begun' ? 'Go back there' : 'Go there', () => this.on.goTo(i)));
      if (r.jette === 'can') { const send = button(`Send Jette, ${euros(help.price)}`, () => this.on.hire(i), false); send.disabled = short > 0; send.setAttribute('aria-label', `Send Jette to this one, ${r.title}, for ${euros(help.price)}`); go.append(send); }
      li.append(words, price, go); list.append(li);
    });
    $('board-box').replaceChildren(node('h2', b.title), ...b.brief.map((t) => node('p', t)), node('p', help.used === 'busy' ? `Jette is at work. You pay her ${euros(help.price)} when the machine runs.` : help.used === 'done' ? 'Jette helps with one machine a shift, and that was it.' : `In a hurry? Jette mends one machine a shift, in about a minute, for ${euros(help.price)}. You have ${euros(help.money)}${short <= 0 ? '' : help.sells ? `, so ${euros(short)} are missing.` : `, so ${euros(short)} are missing, and you own nothing you could sell.`}${short <= 0 ? '.' : ''}`),
      ...(!help.used && short > 0 && help.sells ? [row(button('Sell something', () => this.on.sellFor()))] : []), list, node('p', b.clock),
      row(button('Close the board', undefined, true)));
    this.open('board-box'); $('board-box').scrollTop = 0;
  }
  showEnding(e: Ending) {
    const said = document.createElement('dl'), table = document.createElement('table');
    for (const l of e.lines) said.append(node('dt', l.who), node('dd', l.says));
    for (const [k, v] of e.facts) { const tr = document.createElement('tr'); tr.append(node('td', k), node('td', v)); table.append(tr); }
    $('ending-box').replaceChildren(node('h2', e.onTime ? 'The ship leaves on time' : 'The ship leaves'), node('p', 'Sixty thousand jars sail out of the harbour. For a moment nobody says anything. Then everybody does.'), said, table,
      node('p', 'That was the last job somebody had written down for you. From now on there is the night shift: whatever breaks, breaks by itself, and every night is another one.'),
      row(button('Take the night shift', e.night, true), button('Look around a little', undefined, true)));
    this.open('ending-box'); $('ending-box').scrollTop = 0;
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
    $('report-box').replaceChildren(node('h2', 'Job report'), ...(facts.length ? [node('h3', 'What your circuit did'), table] : []), ...sets, row(file, button('Not yet, back to work')));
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
      extra.push(box); }
    if (r.pay) {
      const t = document.createElement('table'); t.className = 'pay';
      for (const [k, v] of [...r.pay.lines.map((l) => [l.text, euros(l.euros)]), ['Paid out', euros(r.pay.total)]]) { const tr = document.createElement('tr'); tr.append(node('td', k), node('td', v)); t.append(tr); }
      extra.push(t);
    }
    if (r.order) { const p = node('p', r.order); p.className = 'order'; extra.push(p); }
    const sums = node('p', `${r.xp.gained ? `${r.xp.gained} new experience, ${r.xp.total} in all.` : `${r.xp.total} experience in all.`}${r.pay ? ` You now have ${euros(r.pay.money)}.` : ''}`); sums.className = 'sums';
    const go = r.next ? [button(r.next.name ?? `Next job: ${r.next.title}`, r.next.go, true)] : [];
    $('report-box').replaceChildren(node('h2', `${title}: done`), ...extra.filter((e) => e.tagName === 'DIV'), stars, ...extra.filter((e) => e.tagName !== 'DIV'), sums, node('p', r.learned), ...answers, row(...go, button('Keep tinkering', undefined, true), button('Do this job again', r.redo, true)));
    this.open('report-box'); $('report-box').scrollTop = 0;
  }

  /** nights: null while they are still locked. */
  showJobs(ranks: RankRows[], stars: number, nights: { said: string; here: boolean } | null) {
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
    }), node('h3', 'Night shift'), ...(nights ? [node('p', nights.said), row(button(nights.here ? 'Start another night' : 'Take the night shift', () => this.on.night()))] : [node('p', 'Random faults on random machines, every night. It opens when the biggest order of the year is on the lorry.')]), row(button('Close', undefined, true)));
    this.open('jobs-box'); $('jobs-box').querySelector('.here')?.scrollIntoView({ block: 'center' });
  }

  // ---- tutorials ----

  showLessons(rows: LessonRow[], started: boolean) {
    const list = document.createElement('ol');
    for (const l of rows) {
      const li = document.createElement('li'), words = document.createElement('div'), mark = node('b', l.done ? '✓' : '');
      if (l.done) mark.setAttribute('aria-label', 'done');
      words.append(node('strong', l.title), node('small', l.about));
      li.append(mark, words, button(l.done ? 'Again' : 'Start', () => this.on.lesson(l.id), true));
      list.append(li);
    }
    const li = document.createElement('li'), words = document.createElement('div');
    words.append(node('strong', 'Mouse and keys'), node('small', 'How your hands work, and a key for whatever you like.'));
    li.append(node('b', this.settings.keys ? '✓' : ''), words, button(this.settings.keys ? 'Again' : 'Start', () => this.showKeys('Back to the tutorials', () => this.on.lessons()))); list.prepend(li);
    $('lessons-box').replaceChildren(node('h2', 'Tutorial'), node('p', started ? 'A minute or two each, as often as you like. Your job waits exactly as you left it.' : 'A minute or two each, as often as you like.'), list, row(...(started ? [button('Read the notebook pages', () => this.openNotes('pages'), true)] : []), button('Close', undefined, true)));
    this.open('lessons-box');
  }
  /** The step to do now, or null when no tutorial is running. */
  lesson(card: LessonCard | null) {
    const box = $('lesson');
    box.hidden = !card;
    for (const id of ['btn-hint', 'btn-ticket']) $(id).hidden = !!card;
    $('btn-solve').hidden = !!card || !this.solvable;
    for (const id of ['btn-jobs', 'btn-lessons']) $(id).hidden = !!card && !card.leave;
    if (!card) { this.pointers([]); return; }
    const said = node('p', card.said); said.className = 'said'; said.hidden = !card.said;
    box.replaceChildren(node('h2', card.title), node('small', `Step ${card.step} of ${card.steps}`), said, node('p', card.text), row(button('Start over', () => this.on.againLesson(), false), ...(card.leave ? [button(card.leave, () => this.on.leaveLesson(), false)] : [])));
  }
  lessonDone(title: string, words: string, picture: string, go: { text: string; run: () => void }[]) {
    $('lessons-box').replaceChildren(node('h2', `${title}: done`), drawing(picture), node('p', words), node('p', 'The Tutorial button at the top brings this back whenever you need it.'), row(...go.map((b) => button(b.text, b.run, true))));
    this.open('lessons-box');
    $('lessons-box').dataset.must = ''; // one of the buttons says where to go next
  }
  /** at: the point just above Antar's head. Out of the picture he has no name tag, and it never leaves the picture while he is in it. */
  nameTag(at: { x: number; y: number } | null) {
    const tag = $('antar'), out = !at || at.x < -20 || at.x > innerWidth + 20 || at.y < -60 || at.y > innerHeight; if (tag.hidden !== out) tag.hidden = out; if (!at || out) return;
    // In a small window the list of what to do reaches over his head: then his name hangs right under the list.
    const list = $('tasks').getBoundingClientRect(), under = list.height && at.x - tag.offsetWidth / 2 < list.right + 4 ? list.bottom + tag.offsetHeight + 4 : 0;
    tag.style.transform = `translate(-50%, -100%) translate(${at.x.toFixed(1)}px, ${Math.max(28, under, at.y - 5).toFixed(1)}px)`;
  }
  /** Bouncing arrows at the things a tutorial talks about. */
  /** Factory or desk: what the buttons are for. */
  atFactory(on: boolean) { $('hud').classList.toggle('factory', on); $('btn-decorate').hidden = on; if (!on) this.spots([], false); }
  /** Signs over the places one can walk to. near: standing at one of them, so there is a way back. */
  spots(list: { id: string; name: string; x: number; y: number }[], near: boolean) {
    const box = $('spots'); box.hidden = !list.length; $('btn-back').hidden = !near;
    while (box.children.length > list.length) box.lastChild!.remove();
    list.forEach((s, i) => {
      const b = (box.children[i] ?? box.appendChild(document.createElement('button'))) as HTMLButtonElement;
      if (b.dataset.place !== s.id) { b.className = 'btn'; b.dataset.place = s.id; b.textContent = s.name; }
      // What lies outside the picture, or under the panels, has no sign.
      b.hidden = s.x < 40 || s.x > innerWidth - 40 || s.y < 56 || s.y > innerHeight - 110;
      b.style.transform = `translate(-50%, -50%) translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`;
    });
  }
  /** A frame around the place a click would take you to. */
  frame(box: { x: number; y: number }[] | null) {
    const f = $('zone'); if (f.hidden === !!box) f.hidden = !box; if (!box) return;
    const [a, b] = box; f.style.transform = `translate(${Math.round(a.x)}px, ${Math.round(a.y)}px)`; f.style.width = `${Math.round(b.x - a.x)}px`; f.style.height = `${Math.round(b.y - a.y)}px`;
  }
  /** Spare parts you carry along in the factory, or null where they are in drawers. */
  bag(items: { name: string; full: string; picture: string }[] | null) {
    this.packed = !!items; $('bag').hidden = true;
    $('bag-parts').replaceChildren(...(items ?? []).map((it, i) => {
      const b = document.createElement('button'), img = document.createElement('img'), name = document.createElement('span');
      b.className = 'btn'; b.dataset.bag = String(i); b.title = it.full; img.src = it.picture; img.alt = ''; img.draggable = false; name.textContent = it.name; b.append(img, name); return b;
    }));
  }
  private packed = false;
  bagOpen(show: boolean, held: number) {
    const bag = $('bag'), hide = !show || !this.packed; if (bag.hidden !== hide) bag.hidden = hide; if (hide) return;
    write('bag-tip', held < 0 ? 'Spares for this job. Click one to take it.' : 'Now click the old one it replaces.');
    for (const [i, b] of [...$('bag-parts').children].entries()) b.setAttribute('aria-pressed', String(i === held));
  }
  bagSpot(index: number) { const b = $('bag-parts').children[index]; if (!b || !this.packed) return null; const r = b.getBoundingClientRect(); return { x: r.right - 12, y: r.top + r.height / 2 }; }
  pointers(at: { x: number; y: number }[]) {
    const box = $('pointers');
    while (box.children.length < at.length) box.append(document.createElement('i'));
    [...box.children].forEach((el, i) => { const e = el as HTMLElement, p = at[i]; e.hidden = !p; if (p) { e.style.left = `${Math.round(p.x)}px`; e.style.top = `${Math.round(p.y)}px`; } });
  }

  /** The job being solved step by step, or null when nobody is watching. */
  watch(card: WatchCard | null) {
    const box = $('watch');
    box.hidden = !card; $('hud').classList.toggle('watching', !!card);
    if (!card) return;
    const bar = document.createElement('progress'); bar.max = card.steps; bar.value = card.step; bar.setAttribute('aria-hidden', 'true');
    const { on } = this;
    box.replaceChildren(node('h2', card.end === true ? `${card.title}: solved` : card.title), node('small', card.end === 'seen' ? 'What happened' : card.end ? 'Why it works' : `Step ${card.step} of ${card.steps}${card.paused ? ', paused' : ''}`), bar, node('p', card.words), row(...(card.end === 'seen' ? [button('Back to the bench', () => on.stopDemo(), false)] : card.end
      ? [button('Now let me try', () => on.stopDemo(), false), button('Keep it and report', () => on.keepDemo(), false)]
      : [button(card.paused ? 'Go on' : 'Pause', () => on.pause(), false), button('Next step', () => on.nextStep(), false), button('Stop', () => on.stopDemo(), false)])));
  }

  // ---- control lab ----

  /** Which of the lab's buttons this job needs. */
  lab(test: boolean, plc: boolean, air: boolean) { $('btn-test').hidden = !test; $('btn-plc').hidden = !plc; $('btn-gauge').hidden = !air; }
  programOpen(open: boolean, width: number) { this.side = open ? width : 0; $('btn-plc').setAttribute('aria-pressed', String(open)); $('hud').classList.toggle('side', open); $('hud').style.setProperty('--side', `${open ? width : 0}px`); }
  get ladderBox() { return $('ladder'); }
  /** What the test run is doing, or null when there is none. */
  testing(now: { words: string; step: number; steps: number } | null) {
    const box = $('testing');
    write('btn-test', now ? 'Stop the test' : 'Test run');
    if (box.hidden !== !now) box.hidden = !now;
    const text = now ? `${now.words}|${now.step}` : '';
    if (!now || box.dataset.now === text) return;
    box.dataset.now = text; const bar = document.createElement('progress'); bar.max = now.steps; bar.value = now.step; bar.setAttribute('aria-hidden', 'true');
    box.replaceChildren(node('b', 'Test run'), node('span', now.words), bar);
  }
  deadline(text: string | null, late = false) { const d = $('deadline'); d.hidden = text === null; if (text !== null && d.textContent !== text) d.textContent = text; d.classList.toggle('late', late); }

  // ---- shop ----

  wallet(money: number, open: boolean) { const b = $('btn-shop'); b.hidden = !open; write('btn-shop', `Shop, ${euros(money)}`); }
  gear(clamp: boolean, thermal: boolean, scope: boolean) { $('btn-clamp').hidden = !clamp; $('btn-thermal').hidden = !thermal; $('btn-scope').hidden = !scope; }
  lamps(thermal: boolean, scope: boolean) { $('btn-thermal').setAttribute('aria-pressed', String(thermal)); $('btn-scope').setAttribute('aria-pressed', String(scope)); $('scope').hidden = !scope; }
  get scopeCanvas() { return $<HTMLCanvasElement>('scope'); }
  /** Money that has just gone, in figures. */
  spent(text: string, wait: number) { const s = node('div', text); s.className = 'spent'; s.setAttribute('role', 'status'); s.style.animationDelay = `${wait}s`; document.body.append(s); window.setTimeout(() => s.remove(), (wait + 2.4) * 1000); }
  /** selling: opened from the board, to get this many euros together. */
  showShop({ money, promised, selling }: { money: number; promised: number; selling: number | null }, shelves: { heading: string; rows: GoodsRow[] }[]) {
    const at = $('shop-box').scrollTop;
    $('shop-box').replaceChildren(node('h2', selling === null ? 'Tool shop' : 'Sell something'), node('p', selling !== null ? `You have ${euros(money)}, and Jette costs ${euros(selling)}. The shop pays half of what a thing costs new.` : `You have ${euros(money)}${promised ? `, and ${euros(promised)} of it are for Jette` : ''}. No job ever needs anything from here.`), ...shelves.flatMap((s) => {
      const list = document.createElement('ul');
      for (const g of s.rows) {
        const li = document.createElement('li'), words = document.createElement('div');
        words.append(node('strong', g.name), node('small', g.text));
        const b = g.owned ? button(g.using ? 'Put away' : 'Use', () => this.on.use(g.id, !g.using), false) : button(g.afford ? 'Buy' : 'Too dear', () => this.on.buy(g.id), false);
        b.disabled = !g.owned && !g.afford; b.setAttribute('aria-label', `${b.textContent} ${g.name}`);
        const ways = document.createElement('div'); ways.className = 'ways'; if (selling === null || !g.owned) ways.append(b);
        if (g.owned) { // two clicks, because it is gone afterwards
          const s = button(`Sell, ${euros(g.back)}`, () => { if (s.dataset.sure) this.on.sell(g.id); else { s.dataset.sure = '1'; s.textContent = 'Really sell it?'; s.setAttribute('aria-label', `Really sell ${g.name} for ${euros(g.back)}?`); } }, false);
          s.setAttribute('aria-label', `Sell ${g.name} for ${euros(g.back)}`); s.addEventListener('blur', () => { delete s.dataset.sure; s.textContent = `Sell, ${euros(g.back)}`; }); ways.append(s);
        }
        li.append(words, node('b', g.owned ? 'yours' : euros(g.price)), ways); list.append(li);
      }
      return [node('h3', s.heading), list];
    }), ...(selling !== null && !shelves.length ? [node('p', 'There is nothing left to sell.')] : []), row(selling === null ? button('Close', undefined, true) : button('Back to the board', () => this.on.toBoard(), true)));
    this.open('shop-box'); $('shop-box').scrollTop = at;
  }

  /** The test page: check everything, go anywhere, try anything. */
  showChecks(jobs: { id: string; heading: string; minutes: number; rows: { id: string; title: string }[] }[], now: string, tricks: { heading: string; rows: Trick[] }[], results: Check[], summary: string) {
    const { on } = this, choose = document.createElement('select'), label = node('label', 'Job'), watch = document.createElement('select'), which = node('label', 'Jobs'), list = document.createElement('ul'), close = (run: () => void) => () => { $<HTMLDialogElement>('check-box').close(); run(); };
    for (const r of jobs) { const g = document.createElement('optgroup'); g.label = r.heading; g.append(...r.rows.map((j) => { const o = document.createElement('option'); o.value = j.id; o.textContent = j.title; return o; })); choose.append(g); }
    choose.value = now; label.append(choose);
    for (const [id, text, minutes] of [['', 'Every job', jobs.reduce((n, r) => n + r.minutes, 0)], ...jobs.map((r) => [r.id, r.heading, r.minutes])] as [string, string, number][]) { const o = document.createElement('option'); o.value = id; o.textContent = `${text}, about ${minutes} minutes`; watch.append(o); }
    which.append(watch);
    list.id = 'check-list'; const state = node('p', summary); state.id = 'check-state'; state.setAttribute('role', 'status');
    $('check-box').replaceChildren(node('h2', 'Test the game'), node('p', 'Try anything here. From the first button you press, the game is in test mode: nothing is saved, and when you leave it you get your own bench, stars and money back.'),
      node('h3', 'Does everything work?'), row(button('Check everything', () => on.checkAll(), false)), state, list,
      node('h3', 'Watch every job being solved'), row(which, button('Watch', close(() => on.watchAll(watch.value || undefined)), false)),
      node('h3', 'Go to any job'), row(label, button('Open it', close(() => on.testJob(choose.value, false)), false), button('Solve it for me', close(() => on.testJob(choose.value, true)), false)),
      ...tricks.flatMap((t) => [node('h3', t.heading), row(...t.rows.map((x) => button(x.name, close(() => on.trick(x.id)), false)))]),
      row(button('Close', undefined, true)));
    results.forEach((c) => this.addCheck(c));
    this.open('check-box'); $('check-box').scrollTop = 0;
  }
  addCheck(c: Check) { const list = document.getElementById('check-list'); if (!list) return; const li = node('li', ''); li.className = c.ok ? '' : 'bad'; li.append(node('span', c.name), node('small', c.note)); list.append(li); list.scrollTop = list.scrollHeight; }
  checkState(text: string) { const s = document.getElementById('check-state'); if (s) s.textContent = text; }
  testMode(on: boolean) { $('trial').hidden = !on; }

  /** A picture can be chosen, dropped on the page or pasted. */
  private listenForPictures() {
    const box = $<HTMLDialogElement>('decor-box'), file = $<HTMLInputElement>('picture-file'), take = (f?: Blob | null) => { if (f && this.pictureOpen) this.on.hangPicture(f); };
    file.onchange = () => { take(file.files?.[0]); file.value = ''; };
    box.addEventListener('dragover', (e) => { if (this.pictureOpen) { e.preventDefault(); box.classList.add('over'); } });
    for (const over of ['dragleave', 'drop']) box.addEventListener(over, () => box.classList.remove('over'));
    box.addEventListener('drop', (e) => { e.preventDefault(); take(e.dataTransfer?.files[0]); });
    window.addEventListener('paste', (e) => { if (box.open) take([...(e.clipboardData?.files ?? [])][0]); });
  }
  private pictureOpen = false;
  showDecor(c: DecorCard) {
    const { on } = this, open = c.jobs >= c.pictureAt; this.pictureOpen = open;
    const locked = (at: number, text: string) => { const bar = document.createElement('progress'); bar.max = at; bar.value = Math.min(c.jobs, at); return [node('p', `${text} You have finished ${c.jobs} of ${at}.`), bar]; };
    const list = (name: string, choices: Choice[], now: string, change: (id: string) => void) => {
      const l = node('label', name), s = document.createElement('select');
      for (const o of choices) { const e = document.createElement('option'); e.value = o.id; e.textContent = o.needs ? `${o.name} (${o.needs})` : o.name; e.disabled = !!o.needs; s.append(e); }
      s.value = now; s.onchange = () => change(s.value); l.append(s); return l;
    };
    const wall: HTMLElement[] = [node('h3', 'A picture on the wall')];
    if (!open) wall.push(...locked(c.pictureAt, `Any picture you like can hang here once you have earned a star in ${c.pictureAt} jobs.`));
    else {
      if (c.picture) { const i = document.createElement('img'); i.src = c.picture; i.alt = 'The picture on your wall'; wall.push(i); } else { const d = node('p', 'Drop a picture here, paste one, or choose a file.'); d.className = 'drop'; wall.push(d); }
      wall.push(row(button(c.picture ? 'Choose another picture' : 'Choose a picture', () => $('picture-file').click(), false), ...(c.picture ? [button('Take it down', () => on.takePictureDown(), false)] : [])));
      if (c.picture) wall.push(list('Frame', c.frames, c.frame, (frame) => on.dress({ frame })));
      wall.push(node('small', c.said || 'It stays on this computer and is not part of your progress file.'));
    }
    const desk: HTMLElement[] = [node('h3', 'On the desk')];
    if (c.jobs < c.deskAt) desk.push(...locked(c.deskAt, `The desk is yours to decorate once you have earned a star in ${c.deskAt} jobs.`));
    else {
      for (const p of c.places) desk.push(list(p.name, [{ id: '', name: 'Nothing' }, ...p.choices], p.what, (what) => on.put(p.id, what || null)));
      desk.push(list('Bench mat', c.mats, c.mat, (mat) => on.dress({ mat })));
      const l = document.createElement('label'), box = document.createElement('input'); box.type = 'checkbox'; box.checked = c.lights; box.disabled = !!c.lightsNeed; box.onchange = () => on.dress({ lights: box.checked });
      l.append(box, node('span', `Fairy lights on the parts rack${c.lightsNeed ? ` (${c.lightsNeed})` : ''}`)); desk.push(l);
    }
    const at = $('decor-box').scrollTop;
    $('decor-box').replaceChildren(node('h2', 'Decorate'), ...wall, ...desk, row(button('Close', undefined, true)));
    this.open('decor-box'); $('decor-box').scrollTop = at;
  }

  /** The three hints of the last rank: the ones so far, and a button for the next. */
  showHints(h: { title: string; given: string[]; left: number }, more: () => void) {
    const list = document.createElement('ol'); list.append(...h.given.map((t) => node('li', t)));
    $('hints-box').replaceChildren(node('h2', `Hints: ${h.title}`), list, node('p', h.left ? 'Every problem has three hints, and they cost nothing.' : 'That was the third and last one. The rest is yours.'), row(button('Back to work', undefined, true), ...(h.left ? [button(`Next hint, ${h.left} left`, more, false)] : [])));
    this.open('hints-box'); $('hints-box').querySelector<HTMLElement>('button:last-of-type')!.focus();
  }
  askSolve(cost: string) { $('solve-cost').textContent = cost; this.open('solve-box'); }
  warn(look: string, cost: string) { $('warn-look').textContent = look; $('warn-cost').textContent = cost; this.open('warn-box'); }

  showSolution(answer: Answer) {
    const list = document.createElement('ol');
    list.append(...answer.steps.map((s) => node('li', s)));
    $('solution-box').replaceChildren(node('h2', answer.title), drawing(answer.diagram), list, node('p', answer.why), row(button('Back to the bench', undefined, true), button('Solve it for me', () => this.on.solve(), true)));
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
    write('btn-flow', left === null ? 'Electricity' : `Electricity (${left} left)`);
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
  get slipShown() { return this.pageTime > 0; }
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

  private side = 0; // taken by the PLC program
  private place(id: string, x: number, y: number, anchorX: number, anchorY: number) {
    const el = $(id), w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - this.side - w - 8, x - w * anchorX));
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
    if (b.classList.contains('note')) this.place('bubble', (window.innerWidth - this.side) / 2, $('corner').offsetHeight + 24, 0.5, 0);
    else this.place('bubble', x + 24, Math.max(y - 44, $('corner').offsetHeight + 24), 0, 0); // never under the buttons
  }
  /** The button over Mozi. */
  pet(text: string | null, x = 0, y = 0) { const b = $('pet'); if (b.hidden !== !text) b.hidden = !text; if (!text) return; write('pet', text); this.place('pet', x, y, 0.5, 1); }
  get overPet() { const b = $('pet'); return !b.hidden && b.matches(':hover'); }
  fuse(show: boolean, x = 0, y = 0) { $('fuse').hidden = !show; if (show) this.place('fuse', x, y, 0.5, 0.5); }

  tools(tool: Tool, colour: WireColour, undo: boolean, redo: boolean) {
    for (const b of document.querySelectorAll<HTMLButtonElement>('.tool')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
    const chip = $('swatch'), now = this.swatches.get(colour)!;
    if (chip.title !== now.title) { chip.style.cssText = now.style.cssText; chip.textContent = now.textContent; chip.title = now.title; }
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
