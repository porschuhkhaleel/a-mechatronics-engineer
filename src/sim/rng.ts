/** Small seeded random generator (mulberry32), so parts and faults can be replayed. */
export class Rng {
  constructor(public state: number) {}
  /** 0 <= n < 1 */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** Bell-shaped, always within -1..1 */
  spread(): number {
    return (this.next() + this.next() + this.next()) / 1.5 - 1;
  }
}
