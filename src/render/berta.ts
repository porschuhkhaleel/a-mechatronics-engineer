import * as THREE from 'three';
import { Clay } from './clay';
import { PAINT } from './look';
import { Professor } from './professor';
import { Sculpt } from './sculpt';

type V3 = [number, number, number];

/** Berta Knopf: runs the workshop, trusts her ears, and is right more often than she would like. */
export class Berta extends Professor {
  override readonly voice = 0.82;
  protected override paints() { return { lid: PAINT.bertaShade, brow: PAINT.ginger, browLight: PAINT.gingerLight }; }

  protected override buildFace(quiet: { shadow: boolean; rim: boolean }) {
    // safety glasses, pushed up where they protect nothing
    const s = new Sculpt()
      .ring(0.27, 0.035, PAINT.ochre, { p: [-0.33, 1.6, 0.62], r: [-0.62, -0.25, 0.04], s: [1.15, 0.78, 1] }, 26).ring(0.27, 0.035, PAINT.ochre, { p: [0.35, 1.63, 0.6], r: [-0.62, 0.25, 0.04], s: [1.15, 0.78, 1] }, 26)
      .rod([[-0.07, 1.6, 0.72], [0.02, 1.64, 0.76], [0.09, 1.61, 0.72]], 0.035, PAINT.ochre)
      .rod([[-0.62, 1.58, 0.52], [-0.88, 1.42, 0.1], [-0.88, 1.25, -0.4]], 0.04, PAINT.black).rod([[0.64, 1.62, 0.5], [0.9, 1.45, 0.1], [0.9, 1.28, -0.4]], 0.04, PAINT.black)
      // pencil behind the ear
      .cyl(0.04, 0.04, 0.85, PAINT.pencil, { p: [0.9, 1.06, 0.12], r: [1.35, 0, 0.12] }, 6);
    for (const x of [-0.33, 0.35]) s.add(new THREE.SphereGeometry(0.27, 16, 8, 0, Math.PI * 2, 0, 0.6), { colour: 0x8fa6ad, surface: 'metal' }, { p: [x, 1.52, 0.52], r: [0.95, x * 0.7, 0], s: [1.15, 0.5, 0.8] });
    this.head.add(s.mesh(quiet));
    this.mouthHole.position.set(0.02, 0.27, 0.66);
    // The upper lip moves with her words.
    const lip = new Clay().limb([-0.23, 0, 0], [0, 0.03, 0.05], 0.04, 0.05, PAINT.bertaLip, { blend: 0.04 }).limb([0, 0.03, 0.05], [0.25, 0.015, 0], 0.05, 0.036, PAINT.bertaLip, { blend: 0.04 }).mesh(0.034, quiet), holder = new THREE.Group();
    lip.position.y = -0.1; holder.add(lip); holder.position.set(0.02, 0.46, 0.67);
    this.head.add(holder);
    return holder;
  }

  protected override buildHead() {
    const { bertaSkin: skin, bertaShade: shade, bertaLip: lip } = PAINT, c = new Clay();
    c.ball([0, 1.16, -0.08], [0.82, 0.76, 0.78], skin)
      .ball([0, 0.62, 0.08], [0.76, 0.64, 0.62], skin, { blend: 0.18 })
      .ball([0.02, 0.06, 0.24], [0.46, 0.28, 0.38], skin, { blend: 0.18 }) // broad chin
      .ball([0.02, 0.05, 0.56], [0.16, 0.11, 0.1], skin, { blend: 0.08 })
      .ball([0, -0.1, 0.12], [0.5, 0.2, 0.4], skin, { blend: 0.14 }) // and the one below it
      .ball([-0.47, 0.6, 0.42], [0.25, 0.2, 0.2], skin, { blend: 0.1 }).ball([0.5, 0.65, 0.4], [0.25, 0.2, 0.2], skin, { blend: 0.1 })
      .limb([-0.45, 1.11, 0.56], [0.47, 1.17, 0.54], 0.1, 0.1, skin, { blend: 0.12 })
      .ball([-0.27, 0.93, 0.78], [0.19, 0.13, 0.18], shade, { cut: true, blend: 0.08 }).ball([0.29, 0.99, 0.76], [0.2, 0.14, 0.18], shade, { cut: true, blend: 0.08 })
      .ball([-0.28, 0.78, 0.61], [0.17, 0.045, 0.09], shade, { rot: [0, 0, 0.1], blend: 0.035 }).ball([0.3, 0.83, 0.6], [0.17, 0.045, 0.09], shade, { rot: [0, 0, -0.1], blend: 0.035 })
      .limb([0, 0.98, 0.68], [0.02, 0.72, 0.8], 0.06, 0.08, skin, { blend: 0.06 }).ball([0.02, 0.65, 0.84], [0.155, 0.125, 0.13], skin, { blend: 0.04 }) // potato of a nose
      .ball([-0.1, 0.61, 0.79], [0.07, 0.06, 0.07], skin, { blend: 0.03 }).ball([0.14, 0.61, 0.785], [0.07, 0.06, 0.07], skin, { blend: 0.03 })
      .limb([-0.24, 0.23, 0.64], [0.26, 0.26, 0.62], 0.05, 0.045, lip, { blend: 0.05 })
      .ball([-0.85, 0.78, -0.04], [0.09, 0.22, 0.15], skin, { rot: [0, -0.35, 0.1], blend: 0.05 }).ball([0.86, 0.83, -0.04], [0.09, 0.22, 0.15], skin, { rot: [0, 0.35, -0.16], blend: 0.05 })
      .limb([0, 0.15, -0.1], [0, -0.75, -0.12], 0.44, 0.52, skin, { blend: 0.12 });
    const red = new THREE.Color(0xb5543f), soot = new THREE.Color(0x3a322d);
    return c.mesh(0.07, { shadow: false }, (p, colour) => {
      const near = (x: number, y: number, z: number, r: number) => Math.max(0, 1 - Math.hypot(p.x - x, p.y - y, p.z - z) / r);
      colour.lerp(red, 0.55 * Math.max(near(-0.5, 0.62, 0.55, 0.32), near(0.52, 0.67, 0.52, 0.32), near(0.02, 0.65, 0.92, 0.26)));
      colour.lerp(soot, 0.62 * near(0.42, 0.36, 0.6, 0.2) * (0.6 + 0.4 * Math.sin(p.x * 40 + p.y * 25))); // a thumb of grease
    });
  }

  protected override buildHair() {
    const { scarf, scarfDark, ginger, gingerLight } = PAINT, c = new Clay();
    c.ball([0, 1.42, -0.2], [0.89, 0.72, 0.84], scarf).ball([0, 1.25, -0.5], [0.8, 0.8, 0.6], scarf, { blend: 0.12 })
      .limb([-0.72, 1.35, 0.42], [0.74, 1.4, 0.4], 0.1, 0.1, scarfDark, { blend: 0.08 }) // rolled front edge
      .ball([0.1, 2.12, 0.2], [0.2, 0.16, 0.17], scarfDark, { blend: 0.05 }) // the knot
      .limb([0.1, 2.12, 0.2], [-0.34, 2.42, 0.28], 0.1, 0.17, scarf, { blend: 0.05 }).limb([0.1, 2.12, 0.2], [0.56, 2.34, 0.26], 0.1, 0.16, scarf, { blend: 0.05 });
    const curls: [V3, V3, number][] = [[[-0.3, 1.45, 0.6], [-0.5, 1.26, 0.72], 0.1], [[-0.05, 1.48, 0.64], [-0.16, 1.27, 0.78], 0.09], [[0.7, 1.2, 0.35], [0.86, 0.82, 0.38], 0.1], [[-0.72, 1.18, 0.32], [-0.86, 0.72, 0.36], 0.1], [[-0.78, 0.8, 0.3], [-0.72, 0.5, 0.36], 0.07]];
    curls.forEach(([a, b, r], i) => c.limb(a, b, r, r * 0.45, i % 2 ? gingerLight : ginger, { blend: 0.05 }));
    const dot = new THREE.Color(0xd9cdb0), base = new THREE.Color(scarf.colour);
    return c.mesh(0.08, { shadow: false }, (p, colour) => { // white dots, only on the scarf itself
      if (Math.abs(colour.r - base.r) + Math.abs(colour.g - base.g) > 0.05) return;
      const a = Math.atan2(p.x, p.z + 0.2) * 3.2, b = p.y * 3.4, row = Math.round(b), u = a + (row % 2) * 0.5;
      if (Math.hypot(u - Math.round(u), b - row) < 0.24) colour.lerp(dot, 0.8);
    });
  }

  protected override buildBody() {
    const { bertaSkin: skin, overall, overallDark, checked } = PAINT, c = new Clay();
    c.ball([0, -1.75, -0.05], [1.32, 1.6, 0.82], checked)
      .limb([-0.45, -0.5, -0.1], [-1.32, -0.95, -0.1], 0.4, 0.44, checked, { blend: 0.2 }).limb([0.45, -0.5, -0.1], [1.34, -0.9, -0.1], 0.4, 0.44, checked, { blend: 0.2 })
      .limb([-1.36, -1.0, -0.05], [-1.46, -1.72, 0.32], 0.42, 0.36, checked, { blend: 0.08 }).limb([1.38, -0.95, -0.05], [1.48, -1.7, 0.32], 0.42, 0.36, checked, { blend: 0.08 })
      // forearms, folded: she has all day, you do not
      .limb([-1.46, -1.78, 0.4], [0.35, -1.42, 1.0], 0.34, 0.26, skin, { blend: 0.05 }).limb([1.48, -1.76, 0.42], [-0.3, -1.66, 1.12], 0.34, 0.26, skin, { blend: 0.05 })
      .ball([0.62, -1.36, 0.92], [0.34, 0.22, 0.2], skin, { blend: 0.07 }).ball([-0.58, -1.62, 1.1], [0.34, 0.22, 0.2], skin, { blend: 0.07 });
    for (let i = 0; i < 4; i++) c.limb([-0.62 - i * 0.02, -1.5 - i * 0.09, 1.18], [-0.92, -1.48 - i * 0.1, 1.0], 0.07, 0.06, skin, { blend: 0.02 });
    const body = new THREE.Group(), line = new THREE.Color(0x5b2a2c), base = new THREE.Color(checked.colour);
    body.add(c.mesh(0.12, { shadow: false }, (p, colour) => { // lumberjack checks
      if (Math.abs(colour.g - base.g) > 0.03) return;
      const on = (v: number) => Math.abs(((v % 0.42) + 0.42) % 0.42 - 0.21) < 0.075;
      if (on(p.x + p.y * 0.1)) colour.lerp(line, 0.5); if (on(p.y)) colour.lerp(line, 0.5);
    }), new Sculpt()
      .box(1.35, 1.25, 0.14, overall, { p: [0, -1.42, 0.72], r: [-0.14, 0, 0] }, 0.05).box(0.6, 0.42, 0.05, overallDark, { p: [0.02, -1.08, 0.83], r: [-0.14, 0, 0] }, 0.02)
      .rod([[-0.56, -0.88, 0.72], [-0.62, -0.42, 0.5], [-0.6, -0.12, -0.1]], 0.1, overall).rod([[0.56, -0.88, 0.72], [0.62, -0.42, 0.5], [0.6, -0.12, -0.1]], 0.1, overall)
      .cyl(0.1, 0.1, 0.05, PAINT.brass, { p: [-0.56, -0.88, 0.82], r: [1.45, 0, 0] }).cyl(0.1, 0.1, 0.05, PAINT.brass, { p: [0.56, -0.88, 0.82], r: [1.45, 0, 0] })
      .cyl(0.045, 0.045, 0.5, PAINT.oxblood, { p: [-0.12, -0.86, 0.88], r: [-0.1, 0, 0.1] }, 8).cyl(0.03, 0.03, 0.44, PAINT.steel, { p: [0.12, -0.86, 0.88], r: [-0.1, 0, -0.06] }, 8)
      .mesh({ shadow: false }));
    return body;
  }
}
