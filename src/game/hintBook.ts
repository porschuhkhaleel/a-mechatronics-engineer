import type { Three } from '../content/leadHints';

export interface Hints { given: string[]; left: number }

/** Which of the three hints somebody has had, for each problem on its own. */
export class HintBook {
  private had = new Map<string, number>();
  /** The ones so far. The first one comes by asking. */
  open(problem: string, three: Three): Hints { if (!this.had.has(problem)) this.had.set(problem, 1); const n = this.had.get(problem)!; return { given: three.slice(0, n), left: 3 - n }; }
  next(problem: string, three: Three): Hints { this.had.set(problem, Math.min(3, (this.had.get(problem) ?? 0) + 1)); return this.open(problem, three); }
}
