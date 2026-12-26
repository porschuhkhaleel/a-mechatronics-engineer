import { programText } from '/src/sim/instructions.ts';
// Browser play-through helper for development: drives the real game with real pointer events.
// Load it from the dev server with: await import('/tests/play/drive.js')
const g = window.game, canvas = document.getElementById('view');
g.hud.settings.keys = { ...(await import('/src/ui/keys.ts')).SUGGESTED_KEYS }; g.hud.applySettings(); // the helper likes keys, players choose their own
const fire = (type, p, button = 0) => (type === 'pointerdown' ? (p.tile === undefined ? canvas : document.querySelectorAll('#bag-parts button')[p.tile]) : window).dispatchEvent(
  new PointerEvent(type, { clientX: p.x, clientY: p.y, button, bubbles: true }));
export const step = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) { g.update(1 / 60); g.stage.scene.updateMatrixWorld(); } };
export const move = (p) => { fire('pointermove', p); step(0.15); };
export const click = (p, button = 0) => { move(p); fire('pointerdown', p, button); fire('pointerup', p, button); step(0.2); };
export const drag = (a, b) => { move(a); fire('pointerdown', a); move({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); move(b); fire('pointerup', b); step(0.3); };
export const key = (k, extra = {}) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, ...extra })); step(0.1); };
const at = (x, y, z) => g.project(new g.onBench.constructor(x, y, z));
export const mat = (x, z) => at(x, 0.35, z);
export const terminal = (id) => g.project(g.terminalAt(id));
export const part = (kind) => g.bench.parts.filter((p) => p.spec.kind === kind).at(-1);
export const body = (p) => at(p.x, 0.5, p.z);
const tile = (i) => document.querySelectorAll('#bag-parts button')[i];
export const bin = (i) => { if (!g.floor.open) return g.project(g.floor.drawer(i, 0.75)); const r = tile(i).getBoundingClientRect(); return { x: r.right - 10, y: r.top + 20, tile: i }; };
export const take = (i, x, z) => { click(bin(i)); click(mat(x, z)); step(0.3); return g.bench.parts.at(-1).id; };
export const join = (a, b) => { click(terminal(a)); click(terminal(b)); };
export const state = () => ({
  parts: g.bench.parts.map((p) => `${p.id}:${p.spec.kind}${p.failed ? ' FAILED' : ''}@${p.x.toFixed(1)},${p.z.toFixed(1)}`),
  wires: g.bench.wires.map((w) => `${w.a}>${w.b} ${w.colour}`),
  bubble: document.getElementById('bubble').hidden ? null : document.getElementById('bubble').textContent,
  tip: document.getElementById('tip').textContent, hover: g.hover, tool: g.tool,
});
export const said = () => document.getElementById('bubble').textContent;
export const reset = () => { document.querySelector('dialog[open]')?.close(); g.setUpBench(); step(1); };
/** Opens all jobs in this page only (nothing is saved until a report is filed) and starts one. variant 0 is what a new player gets. */
export const job = (n) => {
  document.querySelector('dialog[open]')?.close();
  const id = typeof n === 'string' ? n : `student-${n}`, all = [...Array(8)].map((_, i) => `student-${i + 1}`).concat([...Array(8)].map((_, i) => `intern-${i + 1}`), [...Array(8)].map((_, i) => `junior-${i + 1}`), [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 8].map((i) => `engineer-${i}`), [...Array(8)].map((_, i) => `lead-${i + 1}`));
  for (const x of all.slice(0, all.indexOf(id))) g.progress.jobs[x] ??= { stars: [false, false, false], plays: 1 };
  if (!g.started) g.begin(id); else g.startJob(id);
  document.querySelector('dialog[open]')?.close();
  step(4);
};
const drawerOf = (want) => g.room.bins.findIndex((b) => Object.entries(want).every(([k, v]) => b.spec[k] === v));
/** Tags of the job on the bench: tag -> part id. */
const tagsNow = () => { const parts = g.bench.parts; return Object.fromEntries(g.job.start.parts.map((p, i) => [p.tag, g.startIds[i] ?? parts[i]?.id])); };
const pointOf = (p) => { const v = g.views.get(p.id), at = v.group.position.clone(); at.y = 0.5; return g.project(at); };
export const spotPoint = (id, spot) => g.project(g.views.get(id).spotAt(spot));
/** Finds a pixel near a point where hovering gives what is wanted. */
export const aim = (p, want, reach = 60) => {
  for (let r = 0; r <= reach; r += 8) for (let a = 0; a < (r ? 12 : 1); a++) { const q = { x: p.x + Math.cos(a / 12 * 6.283) * r, y: p.y + Math.sin(a / 12 * 6.283) * r }; fire('pointermove', q); step(1 / 60); if (want(g.hover)) return q; }
  return null;
};
const press = (q, button = 0) => { fire('pointerdown', q, button); fire('pointerup', q, button); step(0.25); };
export const spot = (id, name, button = 0) => { const q = aim(spotPoint(id, name), (h) => h.kind === 'spot' && h.spot === name); if (!q) return `cannot reach ${name}`; press(q, button); return said(); };
export const gate = (id, i) => { let q = null; g.views.get(id).group.traverse((o) => { if (!q && o.userData.gate === i) { const at = o.getWorldPosition(new g.onBench.constructor()); q = aim(g.project(at), (h) => h.kind === 'gate' && h.gate === i, 40); } }); if (!q) return 'cannot reach'; press(q); return g.bench.part(id).gates.join(); };
export const onto = (want, id) => { click(bin(drawerOf(want))); const at = pointOf(g.bench.part(id)), q = aim(at, (h) => h.kind === 'onto', 90); if (!q) { key('Escape'); return 'cannot drop'; } press(q); return 'ok'; };
export const mainSwitch = (on, wait = 2.4) => { const p = g.bench.parts.find((x) => x.spec.kind === 'switch' || x.spec.kind === 'isolator'); if (p.closed !== on) { const q = aim(body(p), (h) => h.kind === 'part' && h.id === p.id); press(q); step(wait); } };
/** Dial by clicking it. */
export const dial = (mode) => { click(g.project(g.meter.dialSpot(mode))); step(0.9); if (g.bench.meter.mode !== mode) { click(g.project(g.meter.dialSpot(mode))); step(0.6); } if (!g.floor.open || g.flipping) key('Escape'); g.stage.zoom = 0; step(0.8); return g.bench.meter.mode; };
/** Carries out the written solution of the job with real clicks. Returns what went wrong and what the meter said. */
export const solve = () => {
  const tags = tagsNow(), leads = {}, log = [];
  g.job.start.wires.forEach((w, i) => { leads[w.tag] = g.bench.wires[i]?.id; });
  const end = (t) => { const [n, pin] = t.split('.'); return `${tags[n]}.${pin}`; };
  let x = -1.6;
  for (const m of g.job.solution.do) {
    if (m.remove) { const w = g.bench.wires.find((q) => q.id === leads[m.remove]); if (!w || pull(w.a) !== true) if (g.bench.wires.some((q) => q.id === leads[m.remove])) log.push(`could not pull ${m.remove}`); }
    else if (m.wire) { const n = g.bench.wires.length; join(end(m.wire[0]), end(m.wire[1])); if (g.bench.wires.length !== n + 1) log.push(`no wire ${m.wire}`); if (m.tag) leads[m.tag] = g.bench.wires.at(-1).id; }
    else if (m.swap) { const how = onto(m.part, tags[m.swap]); if (how !== 'ok') log.push(`${how} ${m.swap}`); tags[m.swap] = g.bench.parts.at(-1).id; }
    else if (m.part) { const n = g.bench.parts.length; const free = [[-1.4, -1.3], [0.4, -1.6], [-0.2, 1.0], [0.4, 3.0], [1.3, 1.4]].find(([a, b]) => g.bench.parts.every((p) => Math.hypot(p.x - a, p.z - b) > 1.5)) ?? [x, 1]; click(bin(drawerOf(m.part))); click(mat(...free)); step(0.4); if (g.bench.parts.length !== n + 1) log.push(`no part ${JSON.stringify(m.part)}`); tags[m.tag] = g.bench.parts.at(-1).id; }
    else if (m.fit) { mainSwitch(false); const how = onto(m.spare, tags[m.fit]); if (how !== 'ok') log.push(`${how} ${JSON.stringify(m.spare)}`); }
    else if (m.knob) { const r = knob(tags[m.knob], m.to); if (r !== 'ok') log.push(`${m.knob} ${r}`); }
    else if (m.load) { const r = program(m.program); if (r !== 'ok') log.push(r); }
    else if (m.gates) { m.on.forEach((v, i) => { if (!!g.bench.part(tags[m.gates]).gates[i] !== v) { const r = gate(tags[m.gates], i); if (r === 'cannot reach') log.push(`gate ${i} ${r}`); } }); }
    else if (m.task) {
      const t = g.job.tasks.find((q) => q.id === m.task);
      if (m.red) { mainSwitch(false); if (dial(t.mode) !== t.mode) log.push(`dial ${t.mode}`); key('2'); click(terminal(end(m.red))); key('3'); click(terminal(end(m.black))); key('1'); }
      if (part('sensor') && !part('sensor').near) { const r = can(); if (r !== 'ok') log.push(r); }
      mainSwitch(true); for (let i = 0; i < 40 && !g.readings.has(m.task); i++) step(0.25);
      log.push(`${m.task}: ${g.readings.get(m.task) ?? 'NOT TAKEN, meter ' + JSON.stringify(g.bench.reading())}`);
      if (m.red && m !== g.job.solution.do.at(-1)) mainSwitch(false);
    }
  }
  if (g.job.goal.lab) return { log, ...test() };
  mainSwitch(true); step(16);
  return { log, works: g.works, done: g.celebrated, dialog: dialog(), failed: g.bench.parts.filter((p) => p.failed).map((p) => p.spec.kind), lost: g.attempt.partsLost, said: said(), tip: document.getElementById('tip').textContent };
};
/** Does the steps of the tutorial that is running, following only its arrows. */
export const lesson = () => {
  const seen = [], T = () => document.querySelector('#lesson')?.textContent ?? '';
  for (let i = 0; g.lesson && g.lesson.step < g.lesson.data.steps.length && i < 30; i++) {
    const l = g.lesson, n = l.step, st = l.data.steps[n], text = st.text, at = (a) => { const [k, w] = a.split(':'); if (k === 'dial' || k === 'wire') return a; const [t, pin] = a.split('.'); return pin ? `${l.tags[t]}.${pin}` : l.tags[t]; };
    seen.push(`${n + 1} arrows ${[...document.querySelectorAll('#pointers i')].filter((e) => !e.hidden).length}`);
    for (const a of st.aim.filter((q) => q.startsWith('dial:'))) dial(a.slice(5));
    for (const a of st.aim.filter((q) => q.startsWith('wire:'))) { const w = g.bench.wires.find((q) => q.id === l.tags[a.slice(5)]); if (w) pull(w.a); }
    if (st.aim[0] === 'SW') { const p = g.bench.parts.find((q) => q.spec.kind === 'switch'); mainSwitch(!p.closed, 1); }
    const ends = st.aim.filter((q) => q.includes('.')).map(at);
    if (/lift both/.test(text)) { for (const c of ['red', 'black']) { const t = g.bench.meter[c]; if (t) { key(c === 'red' ? '2' : '3'); step(0.1); if (g.bench.meter[c]) click(terminal(t), 2); key('Escape'); key('1'); } } }
    else if (/^(Put a lead|Clip)/.test(text)) join(...ends);
    else if (/other way round/.test(text)) { key('2'); click(terminal(ends[1])); key('3'); click(terminal(ends[0])); key('1'); }
    else if (ends.length === 2) { key('2'); click(terminal(ends[0])); key('3'); click(terminal(ends[1])); key('1'); }
    else if (ends.length === 1) { key(/black/i.test(text) ? '3' : '2'); click(terminal(ends[0])); key('1'); }
    step(1.2);
    if (g.lesson?.step === n) { seen.push(`STUCK at ${n + 1}: ${text}`); break; }
    seen.push(T().slice(0, 170));
  }
  step(4);
  return { seen, dialog: dialog(), box: document.querySelector('dialog[open]')?.textContent.slice(0, 260) };
};
/** Lets "Solve it for me" do the job and reports how it went. Stops at a step if asked to. */
export const watch = (n, until = Infinity) => {
  if (n) job(n);
  g.solveForMe();
  const words = [], lost = [];
  let t = 0, shown = -2;
  while (g.demo && !g.demo.done && t < 400 && g.demo.index < until) {
    step(0.25); t += 0.25;
    if (g.demo && g.demo.index !== shown) { shown = g.demo.index; words.push(`${Math.round(t)}s ${g.demo.step?.words.slice(0, 60) ?? 'end'}`); }
  }
  for (const p of g.bench.parts) if (p.failed) lost.push(p.spec.kind);
  return { job: g.job.id, seconds: Math.round(t), done: !!g.demo?.done, works: g.works, celebrated: g.celebrated, lost, readings: [...g.readings.keys()].length, tasks: g.job.tasks?.length ?? 0, words };
};
// ---- control lab ----
const handle = (id) => { const v = g.views.get(id); return g.project(v.handleAt()); };
export const knob = (id, to) => { const q = aim(handle(id), (h) => h.kind === 'knob' && h.id === id, 70); if (!q) return 'cannot reach the knob'; for (let i = 0; i < 40 && Math.abs(g.bench.part(id).set - to) > 0.001; i++) press(q, g.bench.part(id).set < to ? 0 : 2); return Math.abs(g.bench.part(id).set - to) < 0.001 ? 'ok' : `stuck at ${g.bench.part(id).set}`; };
export const can = () => { const p = part('sensor'), was = !!p.near, q = aim(handle(p.id), (h) => h.kind === 'can', 60); if (!q) return 'cannot reach the can'; press(q); step(0.5); return !!g.bench.part(p.id).near !== was ? 'ok' : 'the can did not move'; };
export const hold = (label, seconds = 0.3) => { const p = g.bench.parts.find((x) => x.spec.label === label), q = aim(handle(p.id), (h) => h.kind === 'part' && h.id === p.id, 60); if (!q) return `cannot reach ${label}`; fire('pointerdown', q); step(seconds); fire('pointerup', q); step(0.1); return 'ok'; };
/** Presses Test run and waits for the verdict. */
export const test = () => { document.getElementById('btn-test').click(); let n = 0; const seen = []; while (g.testing && n++ < 240) { step(0.25); const t = document.querySelector('#testing span')?.textContent; if (t && seen.at(-1) !== t) seen.push(t); } step(1.5); const text = said(); step(8); return { seconds: n / 4, seen, works: g.works, done: g.celebrated, dialog: dialog(), said: text, list: list(), failed: g.bench.parts.filter((p) => p.failed).map((p) => p.spec.kind) }; };
/** Opens the PLC with a click on it. */
export const openPlc = () => { const box = document.getElementById('ladder'); if (box.hidden) { const p = part('plc'), q = aim(body(p), (h) => h.kind === 'part' && h.id === p.id, 80); if (!q) return 'cannot reach the PLC'; press(q); } return box.hidden ? 'the program did not open' : ''; };
/** Types text into the instruction list, letter by letter, as a person would. */
export const typeList = (text) => {
  const box = document.getElementById('ladder'); if (box.querySelector('.il').hidden) box.querySelector('[data-do="list"]').click();
  const area = box.querySelector('textarea'); if (area.readOnly) return 'the list is locked';
  area.focus(); area.value = ''; area.dispatchEvent(new Event('input', { bubbles: true }));
  for (const c of text) { area.value += c; area.dispatchEvent(new Event('input', { bubbles: true })); }
  return '';
};
/** Writes a program as an instruction list, loads it and closes the screen. */
export const program = (want) => {
  const no = openPlc() || typeList(programText(want)); if (no) return no;
  const box = document.getElementById('ladder'), load = box.querySelector('[data-do="load"]'), drawn = box.querySelectorAll('.net').length;
  if (load.disabled && programText(part('plc').program) !== programText(want)) return `cannot load: ${box.querySelector('footer .says').textContent}`;
  if (!load.disabled) load.click(); step(0.5);
  const same = programText(part('plc').program) === programText(want);
  box.querySelector('[data-do="close"]').click(); step(0.6);
  return same ? `ok, ${drawn} networks` : `other program: ${programText(part('plc').program)}`;
};
/** Draws in the ladder with the mouse: ['NO', network, row, column, address, preset]. */
export const draw = (...moves) => {
  const no = openPlc(); if (no) return no; const box = document.getElementById('ladder'), says = [];
  for (const [tool, n, r, c, a, count] of moves) {
    box.querySelector(`[data-pick="${tool}"]`).click();
    const cell = box.querySelector(`.net[data-n="${n}"] .l-cell[data-r="${r}"][data-c="${c}"]`); if (!cell) { says.push(`no cell ${n}/${r}/${c}`); continue; }
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const fill = (k, v) => { const i = box.querySelector(`.ed [data-in="${k}"]`); if (!i) { says.push(`no field ${k}`); return; } i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
    if (a) fill('a', a); if (count) fill('n', count);
  }
  return [...says, box.querySelector('footer .says').textContent, box.querySelector('textarea').value].join('\n');
};
/** Repairs the faults of the station by hand. */
export const mendLab = () => {
  mainSwitch(false);
  return g.faults.map((f) => {
    const tags = tagsNow(), end = (t) => { const [n, pin] = t.split('.'); return `${tags[n] && g.bench.part(tags[n]) ? tags[n] : part('island').id}.${pin}`; }, plan = g.job.start.wires.find((w) => w.tag === f.tag);
    let how;
    if (f.fault.on === 'wire' || f.fault.on === 'hose') { const w = g.bench.wires.find((x) => x.id === f.id), out = pull(w.a), n = g.bench.wires.length; join(end(plan.a), end(plan.b)); how = `${out}, ${g.bench.wires.length - n} new`; }
    else if (f.fault.id === 'deadReed') how = onto({ kind: 'reed' }, part('gantry').id);
    else if (f.fault.id === 'stuckValve') how = onto({ kind: 'island' }, part('island').id);
    else how = program(g.job.start.parts.find((p) => p.program).program);
    return `${f.what}: ${how}`;
  });
};
/** Lays the final job out until it has this fault. */
export const labFault = (id) => { for (let i = 0; i < 150; i++) { delete g.progress.jobs['junior-8']; g.layJob('junior-8'); if (g.faults.some((f) => f.fault.id === id)) break; } step(1); return g.faults.map((f) => f.what); };
export const press2 = (text) => { const b = [...document.querySelectorAll('button')].find((q) => q.offsetParent && q.textContent.startsWith(text)); b?.click(); step(1); return !!b; };
const between = (a, b) => { const p = g.terminalAt(`bb.${a}`), q = g.terminalAt(`bb.${b}`); return mat((p.x + q.x) / 2, (p.z + q.z) / 2); };
/** Takes a part from a drawer and plugs it into two holes, first leg first. */
export const plug = (i, a, b) => {
  click(bin(i));
  if (g.terminalAt(`bb.${a}`).x > g.terminalAt(`bb.${b}`).x) for (let k = 0; k < 4; k++) key('r');
  click(between(a, b)); step(0.4);
  return g.bench.parts.at(-1).holes?.join() ?? 'loose';
};
/** Joins two board holes, e.g. wire('T+3', 'j3'). */
export const wire = (a, b) => join(`bb.${a}`, `bb.${b}`);
export const probe = (red, black, mode) => { g.bench.meter.mode = mode; key('2'); click(terminal(red)); key('3'); click(terminal(black)); key('1'); step(1.2); };
/** Plays job 3 up to the report. */
export const board = () => {
  plug(3, 'g3', 'g7'); plug(0, 'f7', 'f8'); wire('T+3', 'j3'); wire('j8', 'T-9'); flip(3);
  probe('bb.T+12', 'bb.T-12', 'dcv'); probe('bb.h3', 'bb.h7', 'dcv'); probe('bb.h7', 'bb.h8', 'dcv');
};
export const dialog = () => document.querySelector('dialog[open]')?.id ?? null;
export const list = () => [...document.querySelectorAll('#tasks li')].map((l) => (l.className ? '✓ ' : '') + l.textContent);
/** Files the report, right or wrong. */
export const file = (right = true) => {
  const box = document.getElementById('report-box');
  g.report.questions.forEach((q, i) => { const k = q.options.findIndex((o) => !!o.right === right); box.querySelectorAll('fieldset')[i].querySelectorAll('input')[k].click(); });
  [...box.querySelectorAll('button')].find((b) => b.textContent.endsWith('File the report')).click(); step(0.2);
};
/** Wires battery, switch, optional resistor (bin number) and LED into a loop, by clicking. */
export const build = (resistorBin, ledBin = 0, reversed = false) => {
  const led = take(ledBin, 2.6, 1.2), res = resistorBin === null ? null : take(resistorBin, 0.6, -0.6);
  const bat = part('battery9v').id, sw = part('switch').id, [near, far] = reversed ? ['k', 'a'] : ['a', 'k'];
  join(`${bat}.+`, `${sw}.a`);
  if (res) { join(`${sw}.b`, `${res}.1`); join(`${res}.2`, `${led}.${near}`); } else join(`${sw}.b`, `${led}.${near}`);
  join(`${led}.${far}`, `${bat}.-`);
  return { led, res, bat, sw };
};
export const flip = (wait = 2.4) => { move(body(part('switch'))); step(0.5); click(body(part('switch'))); step(wait); };
step(0.1); // the page may not have drawn its first frame yet
/** Interleaved render timing: median milliseconds per variant. Each variant is { on(), off() }. */
export const compare = (variants, rounds = 30) => {
  const gl = g.stage.renderer.getContext(), px = new Uint8Array(4), times = {};
  const one = () => { const s = performance.now(); g.stage.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - s; };
  for (let i = 0; i < rounds; i++) for (const [name, v] of Object.entries({ base: { on() {}, off() {} }, ...variants })) { v.on(); if (i === 0) one(); one(); (times[name] ??= []).push(one()); v.off(); }
  return Object.fromEntries(Object.entries(times).map(([k, a]) => [k, +a.sort((x, y) => x - y)[a.length >> 1].toFixed(1)]));
};
export const cat = (y = 2.2) => { const p = g.mozi.group.position; return at(p.x, y, p.z + 0.35); };
export const jar = () => { const p = g.mozi.jar.position; return at(p.x, 0.45, p.z); };
/** Holds the button on Mozi and strokes her for a while. */
export const stroke = (seconds, release = true) => {
  const c = cat(); move(c); fire('pointerdown', c);
  for (let t = 0; t < seconds; t += 1 / 60) { fire('pointermove', { x: c.x + Math.sin(t * 5) * 20, y: c.y + Math.cos(t * 5) * 12 }); step(1 / 60); }
  if (release) fire('pointerup', c);
};
/** Pets Mozi the way a player does: with a click. Returns how close the hand kept to the fur. */
export const petKey = (seconds = 5) => {
  move(cat()); const offer = document.getElementById('pet').textContent; click(cat()); const gaps = [];
  for (let t = 0; t < seconds && g.petting; t += 1 / 60) { step(1 / 60); if (g.petting?.on) gaps.push(g.right.gap(g.mozi.feel())); }
  return { offer, min: Math.min(...gaps).toFixed(3), max: Math.max(...gaps).toFixed(3) };
};
/** Right-clicks a wire that ends at this terminal. Returns whether it came out. */
export const pull = (end) => {
  const w = g.bench.wires.find((x) => x.a === end || x.b === end), n = g.bench.wires.length, pts = w && g.leads.get(w.id).points;
  if (!w) return 'no such wire';
  for (const k of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9, 0.42, 0.58]) {
    const q = g.project(pts[Math.floor(k * (pts.length - 1))].clone()); move(q);
    if (g.hover.kind !== 'wire' || g.hover.id !== w.id) continue;
    click(q, 2); if (g.bench.wires.length < n) return true; }
  // On a crowded bench: at one of its ends, where a right-click takes the newest lead off.
  for (const end2 of [w.a, w.b]) { if (g.clipped(end2)?.id !== w.id) continue; click(terminal(end2), 2); if (g.bench.wires.length < n) return true; }
  return false;
};
/** Repairs the faults with the mouse and keyboard, the way a player would. Returns what it did. */
export const mend = () => g.faults.map((f) => {
  const e = f.fault.effect, drawer = (want) => g.room.bins.findIndex((b) => Object.entries(want).every(([k, v]) => b.spec[k] === v));
  if (e === 'broken' || e === 'moved') {
    const plan = g.job.start.wires.find((w) => w.tag === f.tag), tag = (t) => { const [n, pin] = t.split('.'); return pin ? `${part(n === 'BAT' ? 'battery9v' : 'switch').id}.${pin}` : `bb.${t}`; };
    const out = pull(g.bench.wires.find((w) => w.id === f.id).a); join(tag(plan.a), tag(plan.b));
    return `${f.fault.id} ${f.tag}: ${out}, ${g.bench.wires.length} of ${g.job.start.wires.length} wires`;
  }
  const p = { ...g.bench.part(f.id) }, spec = g.job.start.parts.find((x) => x.tag === f.tag).spec;
  const spot = at(p.x, p.holes ? 0.65 : 0.5, p.z);
  if (e === 'swapped' && !p.holes) {
    const legs = ['a', 'k'].map((pin) => { const w = g.bench.wires.find((x) => x.a === `${p.id}.${pin}` || x.b === `${p.id}.${pin}`), t = `${p.id}.${pin}`; const other = w.a === t ? w.b : w.a; pull(t); return other; });
    join(`${p.id}.k`, legs[0]); join(`${p.id}.a`, legs[1]);
    return `${f.fault.id} ${f.tag}: leads swapped, ${g.bench.wires.length} wires`;
  }
  if (e === 'swapped') { move(spot); key('r'); return `${f.fault.id} ${f.tag}: ${g.bench.part(f.id).holes ?? 'loose'}`; }
  const ends = g.bench.wires.filter((w) => w.a.startsWith(p.id + '.') || w.b.startsWith(p.id + '.')).map((w) => (w.a.startsWith(p.id) ? [w.a, w.b] : [w.b, w.a]));
  const n = g.bench.parts.length; click(spot, 2);
  const gone = g.bench.parts.length < n, i = drawer(spec);
  let now;
  if (p.holes) now = plug(i, p.holes[0].slice(3), p.holes[1].slice(3));
  else { const id = take(i, p.x, p.z); for (const [mine, other] of ends) join(`${id}.${mine.split('.')[1]}`, other); now = `${ends.length} leads back on`; }
  return `${f.fault.id} ${f.tag}: out ${gone}, drawer ${i}, ${now}`;
});
/** Restarts the job until it has this fault. */
export const withFault = (n, id) => { delete g.progress.jobs[`student-${n}`]; for (let i = 0; i < 80; i++) { g.layJob(`student-${n}`); if (g.faults.some((f) => f.fault.id === id)) break; } step(1); return g.faults.map((f) => f.what); };
/** Mozi from close by, at several moments of a stretch, side by side on top of the page. */
export const catSheet = async (moments = [0, 0.08, 0.15, 0.22, 0.3, 0.5, 0.76, 0.86, 0.95], from = [3.4, 5.2, 4.2]) => {
  const r = g.stage.renderer, main = g.stage.camera, cam = main.clone();
  document.getElementById('sheet')?.remove();
  const box = document.createElement('div'); box.id = 'sheet'; box.style.cssText = 'position:fixed;inset:0;z-index:99;background:#000;display:grid;grid-template-columns:repeat(3,1fr);gap:4px'; box.onclick = () => box.remove();
  for (const m of moments) {
    g.mood.stretching = { time: m * 7.5, rate: 0 }; step(0.6);
    cam.position.set(...from); cam.fov = 26; cam.lookAt(7.2, 1.1, -3.3); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    r.render(g.stage.scene, cam);
    const c = document.createElement('canvas'); c.width = 480; c.height = 270; c.getContext('2d').drawImage(r.domElement, 0, 0, 480, 270); c.style.cssText = 'width:100%;height:100%;object-fit:contain'; box.append(c);
  }
  g.mood.stretching = null; document.body.append(box);
};
// ---- factory ----
const { stepsFor } = await import('/src/sim/moves.ts');
/** Walks to a place with the buttons a player has: back to the hall, then the sign. */
export const walk = (place) => {
  if (g.floor.place === place) return 'ok';
  if (!g.floor.far) { document.getElementById('btn-back').click(); step(1.2); }
  if (place !== 'hall') { const b = document.querySelector(`#spots [data-place="${place}"]`); if (!b || b.hidden) return `no sign for ${place}`; b.click(); step(1.4); }
  return g.floor.place === place ? 'ok' : `still at ${g.floor.place}`;
};
const walkTo = (x) => { const v = g.floor.view, want = g.floor.placeOf(x, 'any'); return g.floor.far || want !== g.floor.place ? walk(want) : 'ok'; };
const lockAt = () => { const p = part('isolator'); return aim(g.project(g.views.get(p.id).lockAt()), (h) => h.kind === 'lock', 60); };
/** Solves the job on the bench, or a fresh one, with real clicks and nothing else. Says what could not be done. */
export const byHand = (n, stopAt = Infinity) => {
  if (n) job(n);
  g.hud.hush(); step(1);
  const tags = tagsNow(), leads = {}, log = [], bad = (s) => { if (s !== 'ok' && s !== true) log.push(`${s} <- ${now}`); };
  g.job.start.wires.forEach((w) => { leads[w.tag] = g.bench.wires.find((q) => q.a === end(w.a) && q.b === end(w.b))?.id; });
  function end(t) { const [k, pin] = t.split('.'); return `${tags[k]}.${pin}`; }
  let now = '', i = 0;
  const dud = new Set(g.bench.parts.filter((p) => p.failed).map((p) => p.id));
  for (const { act: m, words } of stepsFor(g.job, g.faults)) {
    if (i++ >= stopAt) break;
    now = `${i} ${words.slice(0, 50)}`;
    const reach = (t) => bad(walkTo(g.terminalAt(end(t)).x));
    const touch = (t) => { reach(t); const q = aim(terminal(end(t)), (h) => h.kind === 'terminal' && h.id === end(t), 24); if (!q) { log.push(`cannot point at ${t} <- ${now}`); return; } press(q); };
    const main = part('isolator') ?? part('switch');
    if ('power' in m) { bad(walkTo(main.x)); mainSwitch(m.power, 1); if (!m.power) step(3); if (g.bench.part(main.id).closed !== m.power) log.push(`isolator would not turn <- ${now}`); }
    else if ('lock' in m) { bad(walk('panel')); const q = lockAt(); if (!q) log.push(`cannot reach the lock <- ${now}`); else press(q); step(0.6); if (!!part('isolator').locked !== m.lock) log.push(`lock did not move <- ${now}`); }
    else if ('push' in m) { bad(walk('panel')); const id = tags[m.push], q = aim(handle(id), (h) => h.kind === 'part' && h.id === id, 70); if (!q) log.push(`cannot push <- ${now}`); else if (m.in) { fire('pointerdown', q); step(0.5); if (!g.bench.part(id).pressed) log.push(`not pushed in <- ${now}`); fire('pointerup', q); step(0.2); } }
    else if ('probe' in m || 'task' in m) {
      const t = 'task' in m ? g.job.tasks.find((q) => q.id === m.task) : null, mode = t ? t.mode : m.probe;
      if (m.red) { reach(m.red); if (g.bench.meter.mode !== mode && dial(mode) !== mode) log.push(`dial <- ${now}`); key('2'); touch(m.red); key('3'); touch(m.black); key('1'); step(1.2); log.push(`${mode} ${m.red} ${m.black}: ${g.bench.reading().text} ${g.bench.reading().unit}`); }
      if (t && !g.readings.has(t.id)) log.push(`task ${t.id} not taken`);
    }
    else if ('lift' in m) { for (const c of ['red', 'black']) { const t = g.bench.meter[c]; if (t) { bad(walkTo(g.terminalAt(t).x)); key(c === 'red' ? '2' : '3'); step(0.1); if (g.bench.meter[c]) click(terminal(t), 2); key('1'); } } if (g.bench.meter.red || g.bench.meter.black) log.push(`probes still on <- ${now}`); }
    else if ('remove' in m) { const w = g.bench.wires.find((q) => q.id === leads[m.remove]); if (w) { bad(walkTo(Math.min(g.terminalAt(w.a).x, g.terminalAt(w.b).x))); if (pull(w.a) !== true && g.bench.wires.some((q) => q.id === w.id)) log.push(`could not pull ${m.remove}`); } }
    else if ('wire' in m) { const n0 = g.bench.wires.length; touch(m.wire[0]); touch(m.wire[1]); if (g.bench.wires.length !== n0 + 1) log.push(`no wire ${m.wire}: ${said()}`); else if (m.tag) leads[m.tag] = g.bench.wires.at(-1).id; }
    else if ('swap' in m) { bad(walkTo(g.bench.part(tags[m.swap]).x)); const old = tags[m.swap], how = onto(m.part, old); if (how !== 'ok') log.push(`${how} ${m.swap}`); tags[m.swap] = g.bench.parts.at(-1).id; if (g.bench.part(old)) log.push(`old ${m.swap} is still there: ${said()}`); }
    else if ('fit' in m && m.spare.kind !== 'bearing' && !part('motor3')) { bad(walk('motor')); const id = tags[m.fit], at = spotPoint(id, m.cyl ? `${m.spare.kind}${m.cyl}` : 'plug2'); click(bin(drawerOf(m.spare))); const q = aim(at, (h) => h.kind === 'onto' && (!m.cyl || h.cyl === m.cyl), 90); if (!q) { log.push(`cannot fit ${JSON.stringify(m)}`); key('Escape'); } else press(q); }
    else if ('fit' in m) { bad(walkTo(m.spare.kind === 'bearing' ? 26 : g.bench.part(tags[m.fit]).x)); const how = onto(m.spare, tags[m.fit]); if (how !== 'ok') log.push(`${how} ${JSON.stringify(m.spare)}`); }
    else if ('knob' in m && part('engine4')) { bad(walk('motor')); const p = () => g.bench.part(tags[m.knob]); for (let k = 0; k < 6 && p().set !== m.to; k++) spot(p().id, 'cam', p().set < m.to ? 0 : 2); if (p().set !== m.to) log.push(`cam ${p().set}: ${said()}`); }
    else if ('knob' in m) { bad(walkTo(g.bench.part(tags[m.knob]).x)); bad(knob(tags[m.knob], m.to)); }
    else if ('load' in m) { bad(walk('plc')); bad(program(m.program)); }
    else if ('jam' in m) { bad(walk('drive')); log.push(spot(tags[m.jam], 'jam')); }
    else if ('tension' in m) { bad(walk('motor')); const p = () => g.bench.part(tags[m.tension]); for (let k = 0; k < 12 && Math.abs((p().fit?.tension ?? 0) - m.to) > 0.001; k++) spot(p().id, 'screw', (p().fit?.tension ?? 0) < m.to ? 0 : 2); if (Math.abs((p().fit?.tension ?? 0) - m.to) > 0.001) log.push(`tension ${p().fit?.tension}`); }
    else if ('test' in m) { log.push(JSON.stringify(test())); }
    if (g.bench.parts.some((p) => p.failed && !dud.has(p.id))) { log.push(`something failed <- ${now}`); break; }
  }
  return { job: g.job.id, faults: g.faults.map((f) => f.fault.id), log, stars: g.attempt.stars?.(), clock: Math.round(g.clock) };
};
/** Starts a job again and again until it has the faults that are asked for, or as near as it gets. */
export const jobWith = (name, ...ids) => { for (let i = 0; i < 80; i++) { delete g.progress.jobs[name]; job(name); if (ids.every((id) => g.faults.some((f) => f.fault.id === id))) break; } return g.faults.map((f) => f.fault.id); };
