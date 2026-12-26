import type { JobData } from '../content/jobs';
import { priceOf } from '../content/shop';
import type { Progress, Stars } from '../save/progress';
import type { Bench } from '../sim/bench';
import { partName, type PartSpec } from '../sim/parts';
import type { Attempt } from './attempt';

export interface PayLine { text: string; euros: number }
export interface Payslip { lines: PayLine[]; total: number }
const PER_STAR = 5, LEAST = 5, ON_TIME = 10;

/** Everything used up on a job: what was destroyed or built in, and what came from the shelf and stays in the customer's machine. */
export function bill(bench: Bench, started: string[], attempt: Attempt): PayLine[] {
  const used = [...attempt.destroyed, ...bench.parts.filter((p) => !started.includes(p.id) && !p.failed).map((p) => p.spec)];
  const lines = new Map<string, number>();
  for (const s of used) {
    const euros = priceOf(s), name = s.kind === 'wire' ? 'Clip lead' : s.kind === 'meterFuse' ? 'Fuse for the meter' : partName(s as PartSpec);
    if (euros) lines.set(name, (lines.get(name) ?? 0) + euros);
  }
  return [...lines].map(([text, e]) => ({ text, euros: -e }));
}

/** In the factory the line stands still while you think. Minutes cost, but never the whole fee. */
export const DOWNTIME = { perMinute: 3, jars: 40, most: 0.4 };
export const downtime = (job: JobData, seconds: number) => (job.id.startsWith('engineer') ? Math.min(Math.round((job.fee ?? 0) * DOWNTIME.most), Math.floor(seconds / 60) * DOWNTIME.perMinute) : 0);

/** What a job pays. A replay pays less, stars count once, and there is always something left. */
export function payslip(job: JobData, stars: Stars, before: Progress['jobs'][string] | undefined, costs: PayLine[], onTime = false, stood = 0): Payslip | null {
  if (!job.fee) return null;
  const lines: PayLine[] = [{ text: before ? 'Fee, repeat visit' : 'Fee', euros: before ? Math.round(job.fee * 0.4) : job.fee }];
  const fresh = stars.filter((s, i) => s && !before?.stars[i]).length;
  if (fresh) lines.push({ text: `${fresh} new ${fresh === 1 ? 'star' : 'stars'}`, euros: fresh * PER_STAR });
  if (onTime && !before) lines.push({ text: job.tickets ? 'Done before the lorry left' : 'Before the deadline', euros: job.bonus ?? ON_TIME });
  const lost = downtime(job, stood);
  if (lost) lines.push({ text: `Line standing still, ${Math.floor(stood / 60)} min`, euros: -lost });
  lines.push(...costs);
  const sum = lines.reduce((n, l) => n + l.euros, 0);
  if (sum < LEAST) lines.push({ text: `${job.boss.split(' ')[0]} rounds it up`, euros: LEAST - sum });
  return { lines, total: Math.max(sum, LEAST) };
}

/** Follows from the finished jobs, so it can never be lost or farmed. */
export const experience = (p: Progress) => Object.values(p.jobs).reduce((n, j) => n + 100 + 25 * j.stars.filter(Boolean).length, 0);
