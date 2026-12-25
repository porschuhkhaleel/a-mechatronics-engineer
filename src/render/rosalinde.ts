import * as THREE from 'three';
import type { ArmPlan } from './arms';
import { Clay } from './clay';
import { FONT, PAINT, PRINT } from './look';
import { Professor, type Looks } from './professor';
import { Sculpt, card, paint } from './sculpt';

/** Rosalinde Schicht: fourth generation, counts everything in jars, and is the first one down on the floor when a line starts again. */
export class Rosalinde extends Professor {
  override readonly voice = 0.98;
  protected override paints() { return { lid: PAINT.roseSkin, brow: PAINT.roseHair, browLight: PAINT.roseHairLight }; }
  protected override looks(): Looks { return { open: 0.86, nod: 0.05, tilt: -0.05, brows: [1.2, 1.24], slant: [-0.08, 0.08], brow: 0.62, eye: 1.2, pupil: 1.32, neck: 0.02, head: 1.2, rise: 0 }; }

  protected override buildFace(quiet: { shadow: boolean; rim: boolean }) {
    // Round red glasses, big enough to see all of the hall at once.
    const s = new Sculpt();
    for (const [x, y] of [[-0.29, 0.92], [0.31, 0.95]]) s.ring(0.265, 0.03, PAINT.roseFrame, { p: [x, y, 0.79], r: [-0.06, x * 0.35, 0] }, 30);
    s.rod([[-0.05, 0.96, 0.84], [0.01, 0.99, 0.87], [0.07, 0.97, 0.84]], 0.028, PAINT.roseFrame).rod([[-0.54, 0.95, 0.74], [-0.76, 0.96, 0.35], [-0.8, 0.86, -0.02]], 0.026, PAINT.roseFrame).rod([[0.56, 0.98, 0.72], [0.77, 0.98, 0.35], [0.81, 0.88, -0.02]], 0.026, PAINT.roseFrame)
      .ball(0.07, PAINT.gold, { p: [-0.83, 0.48, 0.02] }).ball(0.07, PAINT.gold, { p: [0.84, 0.5, 0.02] })
      .cyl(0.045, 0.045, 1.3, PAINT.pencil, { p: [0.22, 2.1, -0.2], r: [0.35, 0, -1.1] }, 6); // the pencil she is always looking for
    this.head.add(s.mesh(quiet));
    this.mouthHole.position.set(0.01, 0.29, 0.665); this.mouthHole.scale.setX(1.2);
    const lip = new Clay().limb([-0.25, 0.075, -0.045], [-0.12, -0.005, 0.02], 0.026, 0.036, PAINT.roseLip, { blend: 0.03 }).limb([-0.12, -0.005, 0.02], [0.13, -0.005, 0.02], 0.036, 0.036, PAINT.roseLip, { blend: 0.03 }).limb([0.13, -0.005, 0.02], [0.27, 0.085, -0.05], 0.036, 0.026, PAINT.roseLip, { blend: 0.03 }).mesh(0.028, quiet);
    const holder = new THREE.Group(); lip.position.y = -0.12; holder.add(lip); holder.position.set(0.01, 0.46, 0.69); this.head.add(holder);
    return holder;
  }

  protected override buildHead() {
    const { roseSkin: skin, roseShade: shade } = PAINT, c = new Clay();
    c.ball([0, 1.12, -0.06], [0.82, 0.76, 0.76], skin).ball([0, 0.6, 0.08], [0.78, 0.6, 0.64], skin, { blend: 0.2 }).ball([0, 0.16, 0.26], [0.42, 0.28, 0.38], skin, { blend: 0.18 })
      .ball([-0.44, 0.55, 0.46], [0.25, 0.21, 0.2], skin, { blend: 0.1 }).ball([0.46, 0.57, 0.45], [0.25, 0.21, 0.2], skin, { blend: 0.1 }) // apples for cheeks
      .ball([-0.28, 0.94, 0.8], [0.19, 0.16, 0.13], shade, { cut: true, blend: 0.1 }).ball([0.3, 0.98, 0.79], [0.19, 0.16, 0.13], shade, { cut: true, blend: 0.1 })
      .limb([0, 0.9, 0.7], [0.01, 0.68, 0.82], 0.06, 0.08, skin, { blend: 0.07 }).ball([0.01, 0.64, 0.86], [0.125, 0.11, 0.11], skin, { blend: 0.05 })
      .ball([-0.82, 0.74, -0.04], [0.09, 0.2, 0.14], skin, { rot: [0, -0.4, 0.1], blend: 0.05 }).ball([0.83, 0.77, -0.04], [0.09, 0.2, 0.14], skin, { rot: [0, 0.4, -0.12], blend: 0.05 })
      .limb([0, 0.1, -0.1], [0, -0.6, -0.12], 0.4, 0.46, skin, { blend: 0.14 });
    const rouge = new THREE.Color(0xc65a4c);
    return c.mesh(0.065, { shadow: false }, (p, colour) => { const near = (x: number, y: number, z: number, r: number) => Math.max(0, 1 - Math.hypot(p.x - x, p.y - y, p.z - z) / r); colour.lerp(rouge, 0.5 * Math.max(near(-0.48, 0.55, 0.62, 0.3), near(0.5, 0.57, 0.6, 0.3), 0.8 * near(0.01, 0.62, 0.95, 0.2))); });
  }

  protected override buildHair() {
    const { roseHair: hair, roseHairLight: light } = PAINT, c = new Clay();
    c.ball([0, 1.36, -0.24], [0.88, 0.7, 0.8], hair).ball([0, 1.0, -0.46], [0.82, 0.74, 0.52], hair, { blend: 0.12 });
    // A cloud of silver curls, and more of them piled up on top.
    for (let i = 0; i < 13; i++) { const a = -2.0 + (i / 12) * 4.0, low = Math.abs(a) / 2; c.ball([Math.sin(a) * 0.84, 1.62 - low * 0.86 + (i % 2) * 0.06, 0.34 - low * 0.42], 0.23 - (i % 3) * 0.02, i % 3 ? hair : light, { blend: 0.06 }); }
    for (let i = 0; i < 9; i++) { const a = i * 0.7; c.ball([Math.sin(a) * 0.56, 1.92, -0.12 + Math.cos(a) * 0.48], 0.25, i % 2 ? hair : light, { blend: 0.07 }); }
    c.ball([0.02, 2.26, -0.16], [0.42, 0.36, 0.4], hair, { blend: 0.08 }).ball([-0.2, 2.42, -0.02], 0.2, light, { blend: 0.07 }).ball([0.22, 2.4, -0.2], 0.21, light, { blend: 0.07 }).ball([0.02, 2.52, -0.14], 0.19, hair, { blend: 0.07 });
    return c.mesh(0.08, { shadow: false });
  }

  protected override arms(): ArmPlan {
    const watch = new THREE.Group(), board = new THREE.Group();
    watch.add(new Sculpt().cyl(0.25, 0.25, 0.1, PAINT.gold, { r: [Math.PI / 2, 0, 0] }, 24).cyl(0.045, 0.045, 0.12, PAINT.gold, { p: [0, 0.3, 0] }, 8).cyl(0.2, 0.2, 0.02, PAINT.collar, { p: [0, 0, 0.055], r: [Math.PI / 2, 0, 0] }, 24).box(0.025, 0.15, 0.02, PAINT.oxblood, { p: [0.04, 0.05, 0.07], r: [0, 0, -0.6] }, 0.004).mesh({ shadow: false }));
    watch.position.set(1.42, -1.02, 1.2); watch.rotation.set(-0.15, 0.1, -0.1);
    const list = card(0.66, 0.92, paint(172, 240, (g) => { g.fillStyle = PRINT.paper; g.fillRect(0, 0, 172, 240); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 34px ${FONT}`; g.fillText('Jars', 86, 40); for (let r = 0; r < 5; r++) for (let k = 0; k < 6; k++) g.fillRect(22 + k * 23, 62 + r * 33, k === 4 ? 0 : 5, 22); }).texture);
    list.position.set(0, -0.03, 0.036);
    board.add(new Sculpt().box(0.78, 1.08, 0.06, PAINT.walnut, {}, 0.02).box(0.3, 0.1, 0.08, PAINT.steel, { p: [0, 0.5, 0.04] }, 0.02).mesh({ shadow: false }), list);
    board.position.set(-0.3, -1.8, 1.16); board.rotation.set(-0.35, 0.12, 0.1);
    return { shoulders: [[-1.12, -0.95, -0.08], [1.14, -0.93, -0.08]], rest: [[-0.62, -2.12, 1.0], [1.46, -1.3, 1.02]], upper: 1.2, fore: 1.0, thick: [0.42, 0.34, 0.2], sleeve: PAINT.knit, skin: PAINT.roseSkin, covered: 0.62, clap: 0.35, props: [board, watch], paint: ribs };
  }

  protected override buildBody() {
    const { knit, hivis, reflector, trousers } = PAINT, c = new Clay(), vest = new Clay(), shine = new THREE.Color(reflector.colour);
    c.ball([0, -1.75, -0.05], [1.14, 1.15, 0.82], knit).ball([0, -2.7, 0.02], [1.22, 0.95, 0.92], knit, { blend: 0.2 }) // soup, mostly, and no regrets
      .limb([-0.35, -0.72, -0.1], [-1.06, -0.96, -0.1], 0.36, 0.38, knit, { blend: 0.18 }).limb([0.35, -0.72, -0.1], [1.08, -0.94, -0.1], 0.36, 0.38, knit, { blend: 0.18 })
      .ball([0, -0.52, -0.06], [0.58, 0.2, 0.54], knit, { blend: 0.06 }) // roll neck
      .ball([0, -3.5, 0], [1.16, 0.62, 0.86], trousers, { blend: 0.05 });
    for (const x of [-0.56, 0.56]) c.limb([x, -3.6, 0], [x * 0.98, -6.3, 0.02], 0.56, 0.42, trousers, { blend: 0.08 });
    vest.ball([0, -1.75, -0.07], [1.25, 1.2, 0.95], hivis).ball([0, -2.6, 0], [1.36, 0.8, 1.06], hivis, { blend: 0.2 }).limb([-0.42, -0.74, -0.1], [-0.9, -0.9, -0.1], 0.4, 0.4, hivis, { blend: 0.12 }).limb([0.42, -0.74, -0.1], [0.9, -0.9, -0.1], 0.4, 0.4, hivis, { blend: 0.12 })
      .limb([0, -0.9, 1.0], [0, -3.4, 1.15], 0.44, 0.24, hivis, { cut: true, blend: 0.06 }).ball([0, -4.4, 0], [3, 1.45, 3], hivis, { cut: true, blend: 0.05 }).ball([0, -0.35, -0.06], [0.66, 0.46, 0.66], hivis, { cut: true, blend: 0.05 });
    const s = new Sculpt();
    for (const x of [-0.55, 0.55]) s.cyl(0.47, 0.4, 0.95, PAINT.lampGreen, { p: [x, -6.55, 0.02] }, 20).cyl(0.5, 0.5, 0.12, PAINT.reflector, { p: [x, -6.1, 0.02] }, 20).box(0.78, 0.42, 1.25, PAINT.lampGreen, { p: [x, -7.18, 0.26] }, 0.18); // rubber boots, whatever the weather
    s.cyl(0.16, 0.16, 0.05, PAINT.lampGreen, { p: [-0.74, -1.45, 0.86], r: [1.45, 0, 0.55] }, 20); // a jar lid for a brooch
    const body = new THREE.Group();
    body.add(c.mesh(0.1, { shadow: false }, ribs), vest.mesh(0.062, { shadow: false }, (p, colour) => { if (Math.abs(p.y + 2.45) < 0.085 || Math.abs(p.y + 1.95) < 0.085) colour.copy(shine); }), s.mesh({ shadow: false }));
    const badge = card(0.5, 0.3, paint(150, 90, (g) => { g.fillStyle = PRINT.card; g.fillRect(0, 0, 150, 90); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 32px ${FONT}`; g.fillText('Rosalinde', 75, 42, 136); g.font = `500 20px ${FONT}`; g.fillText('The boss', 75, 72); }).texture);
    badge.position.set(0.76, -1.5, 0.86); badge.rotation.set(-0.1, 0.62, 0.04); body.add(badge);
    return body;
  }
}
/** The ribs of a jumper somebody's aunt has knitted. */
const wool = new THREE.Color(PAINT.knit.colour);
function ribs(p: THREE.Vector3, colour: THREE.Color) { if (Math.abs(colour.r - wool.r) + Math.abs(colour.g - wool.g) < 0.04) colour.multiplyScalar(0.9 + 0.13 * Math.sin((Math.abs(p.x) + p.z * 0.6) * 30)); }
