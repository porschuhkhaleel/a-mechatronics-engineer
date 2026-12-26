import type { JobData, Ticket } from '../content/jobs';
import type { Progress, Stars } from '../save/progress';
import { pickFaults, type Applied, type Candidate, type Question } from '../sim/faults';
import { phaseLost, type Need } from '../sim/links';
import { Rng } from '../sim/rng';
import type { Attempt } from './attempt';
import { payslip, type PayLine, type Payslip } from './wallet';

export interface Desk {
  readonly ticket: Ticket;
  /** What is broken here. Drawn when the shift starts, because other machines may already feel it. */
  readonly faults: Candidate[];
  /** What was really wrong, for the board, once it has been laid out. */
  applied?: Applied[];
  attempt?: Attempt;
  /** € it has cost so far, and seconds somebody has worked on it. */
  lost: number; spent: number;
  runs: boolean; filed: boolean;
  questions: Question[]; chosen: number[];
  /** What was used up here. */
  costs: PayLine[];
}
/** Losses never eat more than this share of the fee. */
const MOST = 0.6;
export const nameOf = (t: Ticket) => t.job.id.split('/').at(-1)!;

/** Several tickets and one clock: who is waiting, what it costs, and in which order it should have been done. */
export class Shift {
  readonly tickets: Desk[];
  /** Where the player stands. */
  at = 0;
  clock = 0;
  constructor(readonly job: JobData, seed: number, avoid: string[] = []) {
    const rng = new Rng(seed);
    this.tickets = job.tickets!.map((ticket) => ({ ticket, faults: ticket.job.faults ? pickFaults(ticket.job.start, ticket.job.faults, rng, avoid) : [], lost: 0, spent: 0, runs: false, filed: false, questions: [], chosen: [], costs: [] }));
  }
  get here() { return this.tickets[this.at]; }
  go(i: number) { this.at = i; }
  tick(dt: number) {
    this.clock += dt;
    for (const t of this.tickets) if (!t.runs) t.lost += (t.ticket.perMinute * dt) / 60;
    if (!this.here.runs) this.here.spent += dt;
  }
  /** The machine runs, so it costs nothing any more, and whatever hangs on it comes back. */
  finish(i: number) { this.tickets[i].runs = true; }
  file(i: number, questions: Question[], chosen: number[]) { Object.assign(this.tickets[i], { runs: true, filed: true, questions, chosen }); }
  get left() { return this.tickets.filter((t) => !t.runs).length; }
  get over() { return this.tickets.every((t) => t.filed); }
  get perMinute() { return this.tickets.reduce((n, t) => n + (t.runs ? 0 : t.ticket.perMinute), 0); }
  get lost() { return Math.floor(this.tickets.reduce((n, t) => n + t.lost, 0) + 1e-6); }
  get onTime() { return !this.job.minutes || this.clock <= this.job.minutes * 60; }
  get stars(): Stars { return [0, 1, 2].map((i) => this.tickets.every((t) => !!t.attempt?.stars()[i])) as Stars; }
  get watched() { return this.tickets.filter((t) => t.attempt?.watched).length; }

  /** What does not arrive here because of another ticket. from: whose machine it comes from. */
  missing(i: number): (Need & { from: number })[] {
    return (this.tickets[i].ticket.needs ?? []).flatMap((n): (Need & { from: number })[] => {
      const from = this.tickets.findIndex((t) => nameOf(t.ticket) === n.from), source = this.tickets[from];
      if (!source || source.runs) return [];
      if (n.what === 'air') return [{ what: n.what, from }];
      const pole = phaseLost(source.faults); return pole === null ? [] : [{ what: n.what, pole, from }];
    });
  }

  /** The cheapest order for the same minutes of work, where nothing comes before what it waits for. */
  best(): { lost: number; order: number[] } {
    const waits = this.tickets.map((_, i) => (this.tickets[i].ticket.needs ?? []).map((n) => this.tickets.findIndex((t) => nameOf(t.ticket) === n.from)).filter((k) => k >= 0));
    let best = { lost: Infinity, order: [] as number[] };
    const walk = (order: number[], clock: number, lost: number) => {
      if (lost >= best.lost) return;
      if (order.length === this.tickets.length) { best = { lost, order }; return; }
      this.tickets.forEach((t, i) => {
        if (order.includes(i) || waits[i].some((k) => !order.includes(k))) return;
        const then = clock + t.spent / 60; walk([...order, i], then, lost + then * t.ticket.perMinute);
      });
    };
    walk([], 0, 0);
    return { ...best, lost: Math.floor(best.lost + 1e-6) };
  }
}

/** One or two sentences about the order the work was done in. */
export function orderSaid(s: Shift): string {
  const best = s.best(), names = best.order.map((i) => s.tickets[i].ticket.job.title);
  if (s.lost <= best.lost + Math.max(1, best.lost * 0.03)) return `Machines standing still cost ${s.lost} €. No other order would have been cheaper.`;
  return `Machines standing still cost ${s.lost} €. With the same minutes on each machine, the cheapest order would have cost ${best.lost} €: ${names.join(', then ')}.`;
}

/** What a shift pays. Tickets that somebody else solved are not paid, and with every one of them watched there is no pay at all. */
export function shiftPay(s: Shift, before: Progress['jobs'][string] | undefined, relaxed: boolean): Payslip | null {
  const fee = s.job.fee ?? 0, n = s.tickets.length, { watched } = s;
  if (watched === n) return null;
  const lines: PayLine[] = [], lost = relaxed ? 0 : Math.min(s.lost, Math.round(fee * MOST));
  if (watched) lines.push({ text: `${watched} of ${n} tickets were done for you`, euros: -Math.round((before ? fee * 0.4 : fee) * (watched / n)) });
  if (lost) lines.push({ text: `Machines standing still${s.lost > lost ? ', as much as I have the heart for' : ''}`, euros: -lost });
  return payslip(s.job, s.stars, before, [...lines, ...s.tickets.flatMap((t) => t.costs)], s.onTime && !relaxed);
}
