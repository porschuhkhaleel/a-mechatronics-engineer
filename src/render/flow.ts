import * as THREE from 'three';

/** Something current runs along. Positive amps move from the first point to the last. */
export interface Path { id: string; points: THREE.Vector3[]; amps: number; colour: THREE.Color }

const MOST = 420, GAP = 0.5;

/** Units per second. Real electrons crawl; this only shows more against less, over a huge range. */
export const dotSpeed = (amps: number) => {
  const ma = Math.abs(amps) * 1000;
  return ma < 0.005 ? 0 : Math.min(5, Math.max(0.12, 0.45 + 0.75 * Math.log10(ma)));
};

/** The moving dots of the electricity view: one draw call for all of them. */
export class Flow {
  readonly dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 8, 6), new THREE.MeshBasicMaterial(), MOST);
  /** How far each path has run, in units, kept between frames so changing the current never makes dots jump. */
  private run = new Map<string, number>();
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();

  constructor() {
    this.dots.frustumCulled = false; this.dots.raycast = () => {}; this.dots.count = 0;
    this.dots.setColorAt(0, new THREE.Color(1, 1, 1));
  }

  update(dt: number, paths: Path[], still: boolean) {
    let n = 0;
    for (const { id, points, amps, colour } of paths) {
      const speed = dotSpeed(amps);
      if (speed === 0) continue;
      const lengths = points.slice(1).map((q, i) => q.distanceTo(points[i])), total = lengths.reduce((a, b) => a + b, 0);
      const count = Math.max(1, Math.round(total / GAP)), gap = total / count;
      const run = (((this.run.get(id) ?? 0) + (still ? 0 : Math.sign(amps) * speed * dt)) % gap + gap) % gap;
      this.run.set(id, run);
      for (let k = 0; k < count && n < MOST; k++) {
        let d = run + k * gap, i = 0;
        while (i < lengths.length - 1 && d > lengths[i]) d -= lengths[i++];
        this.p.lerpVectors(points[i], points[i + 1], lengths[i] ? Math.min(d / lengths[i], 1) : 0);
        this.dots.setMatrixAt(n, this.m.makeTranslation(this.p));
        this.dots.setColorAt(n++, colour);
      }
    }
    this.dots.count = n;
    this.dots.visible = n > 0;
    this.dots.instanceMatrix.needsUpdate = true;
    this.dots.instanceColor!.needsUpdate = true;
  }
}
