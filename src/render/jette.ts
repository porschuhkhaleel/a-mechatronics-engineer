import * as THREE from 'three';
import type { ArmPlan } from './arms';
import { Clay } from './clay';
import { FONT, PAINT, PRINT } from './look';
import { Professor, type Looks } from './professor';
import { Sculpt, card, paint } from './sculpt';

/** Jette, freelance: orange beanie, freckles, a bicycle outside, and a card reader that is always charged. */
export class Jette extends Professor {
  override readonly voice = 1.18;
  protected override paints() { return { lid: PAINT.jetteSkin, brow: PAINT.jetteHair, browLight: PAINT.jetteHairLight }; }
  protected override looks(): Looks { return { open: 0.94, nod: 0.12, tilt: 0.08, brows: [1.22, 1.32], slant: [-0.04, 0.16], brow: 0.58, eye: 1.16, pupil: 1.3, neck: 0.2, head: 1.08, rise: 0.35 }; }

  protected override buildFace(quiet: { shadow: boolean; rim: boolean }) {
    const s = new Sculpt();
    s.ball(0.05, PAINT.steel, { p: [-0.79, 0.5, 0.04] }).ring(0.075, 0.018, PAINT.steel, { p: [0.8, 0.5, 0.04], r: [0, 1.3, 0] }, 14) // one stud, one ring
      .box(0.24, 0.1, 0.03, PAINT.ivory, { p: [0.5, 0.5, 0.575], r: [0.1, 0.75, 0.25] }, 0.02); // a plaster, since Tuesday
    this.head.add(s.mesh(quiet));
    this.mouthHole.position.set(0.04, 0.27, 0.64); this.mouthHole.scale.setX(1.3);
    // half a smile, the same half every time
    const lip = new Clay().limb([-0.23, 0.07, -0.05], [-0.1, -0.01, 0.01], 0.022, 0.03, PAINT.jetteLip, { blend: 0.03 }).limb([-0.1, -0.01, 0.01], [0.1, -0.02, 0.02], 0.026, 0.034, PAINT.jetteLip, { blend: 0.03 }).limb([0.1, -0.02, 0.02], [0.29, 0.13, -0.06], 0.034, 0.022, PAINT.jetteLip, { blend: 0.03 }).mesh(0.026, quiet);
    const holder = new THREE.Group(); lip.position.y = -0.12; holder.add(lip); holder.position.set(0.02, 0.45, 0.66); this.head.add(holder);
    return holder;
  }

  protected override buildHead() {
    const { jetteSkin: skin, jetteShade: shade } = PAINT, c = new Clay();
    c.ball([0, 1.14, -0.06], [0.75, 0.75, 0.74], skin).ball([0, 0.62, 0.08], [0.66, 0.6, 0.6], skin, { blend: 0.2 }).ball([0.02, 0.14, 0.28], [0.32, 0.25, 0.32], skin, { blend: 0.18 })
      .ball([-0.42, 0.58, 0.42], [0.2, 0.16, 0.18], skin, { blend: 0.12 }).ball([0.44, 0.6, 0.41], [0.2, 0.16, 0.18], skin, { blend: 0.12 })
      .ball([-0.28, 0.94, 0.78], [0.18, 0.15, 0.13], shade, { cut: true, blend: 0.1 }).ball([0.3, 0.98, 0.77], [0.18, 0.15, 0.13], shade, { cut: true, blend: 0.1 })
      .limb([0, 0.9, 0.68], [0.02, 0.68, 0.8], 0.055, 0.07, skin, { blend: 0.07 }).ball([0.02, 0.65, 0.84], [0.1, 0.085, 0.1], skin, { blend: 0.05 })
      .ball([-0.76, 0.74, -0.04], [0.08, 0.19, 0.13], skin, { rot: [0, -0.4, 0.1], blend: 0.05 }).ball([0.77, 0.77, -0.04], [0.08, 0.19, 0.13], skin, { rot: [0, 0.4, -0.12], blend: 0.05 })
      .limb([0, 0.1, -0.1], [0, -0.7, -0.12], 0.32, 0.36, skin, { blend: 0.12 });
    const rouge = new THREE.Color(0xc9604a), spot = new THREE.Color(0x9a5a38), dots = [[-0.52, 0.66], [-0.42, 0.58], [-0.34, 0.68], [-0.46, 0.75], [-0.28, 0.58], [0.3, 0.6], [0.4, 0.7], [0.34, 0.76], [0.24, 0.7], [-0.1, 0.72], [0.1, 0.75]];
    return c.mesh(0.06, { shadow: false }, (p, colour) => {
      const near = (x: number, y: number, z: number, r: number) => Math.max(0, 1 - Math.hypot(p.x - x, p.y - y, p.z - z) / r);
      colour.lerp(rouge, 0.42 * Math.max(near(-0.46, 0.58, 0.56, 0.26), near(0.48, 0.6, 0.54, 0.26), 0.8 * near(0.02, 0.63, 0.94, 0.16)));
      if (p.z > 0.4) for (const [x, y] of dots) if (Math.hypot(p.x - x, p.y - y) < 0.034) colour.lerp(spot, 0.6);
    });
  }

  protected override buildHair() {
    const { jetteHair: hair, jetteHairLight: light, beanie, beanieDark } = PAINT, c = new Clay();
    // the beanie: a soft dome that leans back, with a rolled edge
    c.ball([0, 1.5, -0.2], [0.84, 0.66, 0.82], beanie).ball([0.06, 1.98, -0.4], [0.5, 0.34, 0.5], beanie, { blend: 0.2 });
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; c.ball([Math.sin(a) * 0.8, 1.42 + Math.cos(a) * 0.09, -0.12 + Math.cos(a) * 0.78], [0.19, 0.17, 0.17], beanieDark, { blend: 0.05 }); }
    // a fringe that got away, and a short plait over one shoulder
    c.limb([-0.5, 1.3, 0.55], [-0.14, 1.16, 0.74], 0.12, 0.05, hair, { blend: 0.04 }).limb([-0.6, 1.26, 0.45], [-0.5, 0.98, 0.62], 0.11, 0.04, light, { blend: 0.04 }).limb([0.62, 1.2, 0.34], [0.72, 0.74, 0.36], 0.11, 0.05, hair, { blend: 0.04 });
    c.ball([0, 0.86, -0.46], [0.72, 0.52, 0.42], hair, { blend: 0.08 });
    for (let i = 0; i < 6; i++) c.ball([-0.62 - Math.sin(i * 0.5) * 0.1, 0.5 - i * 0.21, 0.02 + i * 0.09], [0.17 - i * 0.012, 0.15, 0.16 - i * 0.01], i % 2 ? light : hair, { blend: 0.03 });
    c.ball([-0.7, -0.72, 0.52], [0.09, 0.07, 0.09], beanie, { blend: 0.02 }).limb([-0.7, -0.76, 0.54], [-0.68, -0.98, 0.58], 0.09, 0.03, hair, { blend: 0.02 });
    return c.mesh(0.075, { shadow: false }, (p, colour) => { if (p.y > 1.55) colour.multiplyScalar(0.92 + 0.1 * Math.sin(Math.atan2(p.x, p.z + 0.2) * 26)); });
  }

  protected override arms(): ArmPlan {
    const reader = new THREE.Group(), spanner = new THREE.Group();
    // the card reader, held out politely
    const screen = card(0.42, 0.3, paint(140, 100, (g) => { g.fillStyle = '#b9c9a4'; g.fillRect(0, 0, 140, 100); g.fillStyle = '#26321f'; g.textAlign = 'center'; g.font = `700 32px ${FONT}`; g.fillText('Please', 70, 42); g.fillText('pay', 70, 78); }).texture);
    screen.position.set(0, 0.24, 0.085);
    const s = new Sculpt().box(0.56, 1.0, 0.16, PAINT.charcoal, {}, 0.05).box(0.4, 0.1, 0.02, PAINT.paper, { p: [0, 0.55, 0.0], r: [0.2, 0, 0] }, 0.005); for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) s.box(0.1, 0.08, 0.04, r === 2 && k === 2 ? { colour: 0x4c8a3a, surface: 'plastic' } : PAINT.ivory, { p: [-0.14 + k * 0.14, -0.06 - r * 0.13, 0.09] }, 0.01);
    reader.add(s.mesh({ shadow: false }), screen); reader.position.set(1.5, -1.12, 1.24); reader.rotation.set(-0.3, -0.12, -0.08);
    spanner.add(new Sculpt().box(0.13, 1.3, 0.07, PAINT.steel, {}, 0.02).ring(0.17, 0.06, PAINT.steel, { p: [0, 0.74, 0] }, 16).cyl(0.17, 0.17, 0.08, PAINT.steel, { p: [0, -0.7, 0], r: [Math.PI / 2, 0, 0] }, 6).mesh({ shadow: false }));
    spanner.position.set(-1.42, -2.75, 0.55); spanner.rotation.set(-0.35, 0, 0.25);
    return { shoulders: [[-1.0, -0.96, -0.08], [1.02, -0.92, -0.08]], rest: [[-1.38, -2.72, 0.42], [1.48, -1.5, 1.08]], upper: 1.12, fore: 1.02, thick: [0.33, 0.27, 0.18], sleeve: PAINT.jetteJacket, skin: PAINT.jetteSkin, covered: 0.55, clap: 0.35, props: [spanner, reader] };
  }

  protected override buildBody() {
    const { jetteJacket: jacket, jetteSuit: suit, collar } = PAINT, c = new Clay(), coat = new Clay();
    c.ball([0, -1.7, -0.05], [0.94, 1.15, 0.66], suit).ball([0, -2.75, 0], [0.98, 0.9, 0.72], suit, { blend: 0.2 }).ball([0, -3.45, 0], [0.96, 0.55, 0.7], suit, { blend: 0.1 }).ball([0, -0.6, -0.04], [0.48, 0.2, 0.46], collar, { blend: 0.05 });
    for (const x of [-0.48, 0.48]) c.limb([x, -3.5, 0], [x * 1.05, -6.3, 0.02], 0.47, 0.36, suit, { blend: 0.08 });
    coat.ball([0, -1.6, -0.08], [1.06, 1.12, 0.8], jacket).limb([-0.36, -0.7, -0.1], [-0.94, -0.94, -0.1], 0.32, 0.34, jacket, { blend: 0.16 }).limb([0.36, -0.7, -0.1], [0.96, -0.92, -0.1], 0.32, 0.34, jacket, { blend: 0.16 })
      .limb([0, -0.6, 0.95], [0, -3.2, 1.0], 0.4, 0.5, jacket, { cut: true, blend: 0.06 }).ball([0, -4.3, 0], [3, 1.75, 3], jacket, { cut: true, blend: 0.05 }).ball([0, -0.3, -0.06], [0.52, 0.4, 0.52], jacket, { cut: true, blend: 0.05 });
    const s = new Sculpt();
    for (const x of [-0.5, 0.5]) s.cyl(0.4, 0.42, 0.8, PAINT.walnut, { p: [x, -6.6, 0.02] }, 18).box(0.72, 0.42, 1.2, PAINT.walnut, { p: [x, -7.18, 0.26] }, 0.18).box(0.76, 0.12, 1.26, PAINT.rubber, { p: [x, -7.36, 0.26] }, 0.05);
    // a belt with pouches, and a strap across from the bag of the bicycle
    s.ring(0.95, 0.08, PAINT.walnutDark, { p: [0, -2.92, 0], r: [Math.PI / 2, 0, 0], s: [1.05, 1, 1] }, 30).box(0.5, 0.6, 0.3, PAINT.walnut, { p: [-0.62, -3.12, 0.62], r: [0, -0.6, 0] }, 0.06).box(0.24, 0.24, 0.1, PAINT.brass, { p: [0.02, -2.92, 0.74] }, 0.03)
      .rod([[-0.92, -0.86, 0.36], [-0.45, -1.4, 0.76], [0.2, -2.1, 0.8], [0.86, -2.75, 0.5]], 0.075, PAINT.walnutDark);
    const body = new THREE.Group(), ribbon = new THREE.Color(PAINT.reflector.colour);
    body.add(c.mesh(0.085, { shadow: false }), coat.mesh(0.062, { shadow: false }, (p, colour) => { if (Math.abs(p.y + 2.1) < 0.07) colour.copy(ribbon); }), s.mesh({ shadow: false }));
    const badge = card(0.5, 0.3, paint(150, 90, (g) => { g.fillStyle = PRINT.card; g.fillRect(0, 0, 150, 90); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 34px ${FONT}`; g.fillText('Jette', 75, 42, 136); g.font = `500 20px ${FONT}`; g.fillText('Freelance', 75, 72); }).texture);
    badge.position.set(0.66, -1.42, 0.7); badge.rotation.set(-0.1, 0.6, 0.04); body.add(badge);
    return body;
  }
}
