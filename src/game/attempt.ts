import type { Stars } from '../save/progress';

/** Keeps score for one go at a job. Measuring, however often, is never held against anybody. */
export class Attempt {
  private diagnosis: boolean | null = null;
  private lost = 0;
  private live = 0;
  private toldAnswer = false;

  get partsLost() { return this.lost; }
  /** A part or the meter's fuse was destroyed. */
  burnt() { this.lost++; }
  /** The circuit was changed by hand. True the first time that happens with the power on. */
  edited(powerOn: boolean): boolean { return powerOn && this.live++ === 0; }
  /** The written answer of a fault job was opened. */
  sawAnswer() { this.toldAnswer = true; }
  /** The first report is the one that counts. */
  reported(allRight: boolean) { this.diagnosis ??= allRight && !this.toldAnswer; }

  stars(): Stars { return [this.diagnosis === true, this.lost === 0, this.live === 0]; }
}
