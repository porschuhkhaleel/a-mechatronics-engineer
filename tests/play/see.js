// Development helper for pictures: opens a ticket of a shift, repairs it, and lets it run.
const g = window.game;
export const see = (job, ticket, place, step, run = true) => {
  if (g.job.id !== job && !g.job.id.startsWith(`${job}/`)) { d.job(job); step(0.6); s.act('Get to work'); step(0.4); }
  s.go(ticket, step); s.fix(); const main = g.bench.parts.find((p) => ['isolator', 'switch'].includes(p.spec.kind) && !p.closed); if (run && main) g.bench.setSwitch(main.id, true);
  const start = g.bench.parts.find((p) => p.spec.kind === 'button' && /start/i.test(p.name ?? p.spec.label ?? '')) ?? g.bench.part(g.tags.START ?? g.tags.S2 ?? '');
  if (run && start) { g.bench.press(start.id, true); step(0.4); g.bench.press(start.id, false); }
  g.floor.go(place); return [g.job.id, g.floor.place, g.bench.parts.find((p) => p.spec.machine)?.spec.machine];
};
