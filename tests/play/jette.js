// Development helper: hiring Jette in every way that could go wrong. Each check says what it saw.
const g = window.game, step = d.step, sends = () => [...document.querySelectorAll('#board-box button')].filter((b) => b.textContent.startsWith('Send'));
const begin = (id, money = 500, owned = []) => { document.querySelectorAll('dialog[open]').forEach((x) => x.close()); g.progress = { ...g.progress, money, owned, using: owned }; g.useGoods(); d.job(id); step(0.5); };
const send = (title) => { s.board(); const b = sends().find((x) => x.getAttribute('aria-label').includes(title)); b?.click(); step(0.2); return !!b; };
const close = () => s.act('Close');
const wait = (sec) => step(sec);
export const cases = {
  /** The machine in front of you: you walk on to the next one, and she is paid once. */
  here: () => { begin('lead-2'); s.go(0, step); const was = g.job.title; send('Forklift 5'); const now = g.job.title; s.act('Get to work'); wait(2); wait(66); const r = [was, now, g.shift.tickets[0].helped, g.progress.money]; wait(70); return [...r, g.progress.money, g.professor === g.bosses.jette]; },
  /** You finish everything else first: the rest of her minute passes at once. */
  last: () => { begin('lead-1'); send('Pallet wrapper'); close(); s.go(1, step); s.finish(step); s.file(step); const at = g.shift.clock; for (let i = 0; i < 40 && !document.getElementById('report-box').open; i++) step(0.5); return [g.shift.over, Math.round(at), g.progress.money, s.boxes()[0]?.slice(0, 40)]; },
  /** The money cannot be spent twice. */
  promise: () => { begin('lead-2', 100); send('Crate stamp'); close(); g.selling = false; g.showShop(); const t = document.getElementById('shop-box').innerText.slice(0, 90), buy = [...document.querySelectorAll('#shop-box button')].filter((b) => b.textContent === 'Buy').map((b) => b.getAttribute('aria-label')); close(); return [t, buy]; },
  /** A machine that only waits for air cannot be mended by her. */
  waits: () => { begin('lead-3'); s.board(); return sends().map((b) => b.getAttribute('aria-label')); },
  /** Too little money and nothing to sell. */
  poor: () => { begin('lead-3', 5); s.board(); return [sends().every((b) => b.disabled), document.getElementById('board-box').innerText.match(/In a hurry.*/)[0], [...document.querySelectorAll('#board-box button')].some((b) => b.textContent === 'Sell something')]; },
  /** A tutorial in between: she waits, and nobody is paid for it. */
  lesson: () => { begin('lead-2'); send('Crate stamp'); close(); wait(10); const a = g.shift.helpLeft; g.startLesson('volts', null); wait(5); const b = g.shift.helpLeft; g.leaveLesson(); wait(1); return [a, b, g.shift.helpLeft, g.progress.money, g.floor.open]; },
  /** Without a clock she still needs her minute. */
  relaxed: () => { const h = g.hud.settings; h.relaxed = true; begin('lead-2'); send('Crate stamp'); close(); wait(5); const t = document.getElementById('deadline').textContent; wait(60); h.relaxed = false; return [t, g.shift.tickets[2].helped, g.progress.money]; },
  /** Starting again sends her home unpaid. */
  again: () => { begin('lead-2'); send('Crate stamp'); close(); wait(20); g.startShift(g.shift.job); wait(1); close(); wait(60); return [g.shift.helping, g.progress.money]; },
  /** After her the boss is the boss again. */
  boss: () => { begin('lead-2'); send('Crate stamp'); close(); s.go(1, step); wait(66); const a = g.professor === g.bosses.jette; wait(12); s.finish(step); return [a, g.professor === g.bosses.engineer, t.said()]; },
  /** A night: random tickets, same rules. */
  night: () => { begin('lead-2'); g.trick('night'); step(1); s.board(); const b = sends(); const n = b.length; b[0]?.click(); step(0.6); close(); s.act('Get to work'); wait(70); return [n, g.shift.helpPrice, g.shift.tickets.filter((x) => x.helped).length, g.job.site]; },
};
export const run = (...names) => names.map((n) => { try { return [n, cases[n]()]; } catch (e) { return [n, `ERROR ${e.message}`]; } });
