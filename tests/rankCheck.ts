import { expect } from 'vitest';
import { RANKS } from '../src/content/jobs';
import { jobChecks, type Check } from '../src/sim/selfCheck';

/** The self check behind the test button, for the jobs of one rank. */
export function checkRank(rank: string) {
  const seen = [...jobChecks((id) => id.startsWith(rank))].filter((c): c is Check => c !== null), jobs = RANKS.find((r) => r.id === rank)!.jobs;
  expect(seen).toHaveLength(jobs.length);
  expect(seen.filter((c) => !c.ok)).toEqual([]);
  expect(new Set(seen.map((c) => c.name)).size).toBe(jobs.length);
}
