// Browser play-through helper for development: drives the real game with real pointer events.
// Load it from the dev server with: await import('/tests/play/drive.js')
const g = window.game, canvas = document.getElementById('view');
const fire = (type, p, button = 0) => (type === 'pointerdown' ? canvas : window).dispatchEvent(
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
export const bin = (i) => { const p = g.room.bins[i].group.position; return at(p.x, 0.75, p.z); };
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
  for (let i = 1; i < n; i++) g.progress.jobs[`student-${i}`] ??= { stars: [false, false, false], plays: 1 };
  if (!g.started) g.begin(`student-${n}`); else g.startJob(`student-${n}`);
  document.querySelector('dialog[open]')?.close();
  step(4);
};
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
  [...box.querySelectorAll('button')].find((b) => b.textContent === 'File the report').click(); step(0.2);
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
/** Strokes Mozi by moving over her at height y without pressing anything; returns the deepest and widest gap seen. */
export const pet = (seconds, y = 2.2, dx = 0, settle = 0.8) => {
  const p = g.mozi.group.position, c = at(p.x + dx, y, p.z + 0.35), gaps = [];
  for (let t = 0; t < seconds; t += 1 / 60) { fire('pointermove', { x: c.x + Math.sin(t * 4) * 16, y: c.y + Math.cos(t * 4) * 10 }); step(1 / 60); if (t > settle) gaps.push(g.right.gap(g.mozi.feel())); }
  return { min: Math.min(...gaps).toFixed(3), max: Math.max(...gaps).toFixed(3) };
};
/** Right-clicks a wire that ends at this terminal. Returns whether it came out. */
export const pull = (end) => {
  const w = g.bench.wires.find((x) => x.a === end || x.b === end), n = g.bench.wires.length, pts = w && g.leads.get(w.id).points;
  if (!w) return 'no such wire';
  for (const k of [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9, 0.42, 0.58]) {
    const q = g.project(pts[Math.floor(k * (pts.length - 1))].clone()); move(q);
    if (g.hover.kind !== 'wire' || g.hover.id !== w.id) continue;
    click(q, 2); if (g.bench.wires.length < n) return true; }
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
export const withFault = (n, id) => { g.progress.jobs[`student-${n}`] = undefined; for (let i = 0; i < 80; i++) { g.layJob(`student-${n}`); if (g.faults.some((f) => f.fault.id === id)) break; } step(1); return g.faults.map((f) => f.what); };
