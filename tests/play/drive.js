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
