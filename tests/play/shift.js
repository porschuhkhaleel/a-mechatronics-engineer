// Development helper for shifts: goes to tickets, repairs behind the scenes, and files reports through the real papers.
import { repair } from '/src/sim/faults.ts';
const g = window.game;
export const boxes = () => [...document.querySelectorAll('dialog[open]')].map((x) => `${x.id}: ${x.innerText.slice(0, 2600)}`);
export const act = (t) => { const b = [...document.querySelectorAll('dialog[open] button')].find((x) => x.textContent.startsWith(t)); b?.click(); return b ? t : `no ${t}`; };
export const board = () => { document.getElementById('btn-board').click(); };
/** Walks over to ticket i through the board, and puts its paper away. */
export const go = (i, step) => { if (!document.getElementById('board-box').open) board(); document.querySelectorAll('#board-box li')[i].querySelector('button')?.click(); step(0.5); act('Get to work'); step(1); return g.job.id; };
export const fix = () => { for (const f of g.faults) repair(g.bench, g.tags, g.job.start, f); g.sync(); };
/** Test run, celebration, papers. */
export const finish = (step) => {
  fix(); const main = g.bench.parts.find((p) => ['isolator', 'switch'].includes(p.spec.kind) && !p.closed); if (main) g.bench.setSwitch(main.id, true);
  if (g.job.goal.lab) g.testRun(); else step(6);
  for (let i = 0; i < 120 && !g.celebrated; i++) step(0.5); for (let i = 0; i < 20 && !document.getElementById('report-box').open; i++) step(0.5); return g.celebrated; };
export const file = (step, good = true) => {
  const { questions } = g.report;
  [...document.querySelectorAll('#report-box fieldset')].forEach((f, i) => f.querySelectorAll('input')[questions[i].options.findIndex((o) => !!o.right === good)].click());
  act('File the report'); step(1.5); return boxes();
};
