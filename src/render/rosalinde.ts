import * as THREE from 'three';
import { Clay } from './clay';
import { FONT, PAINT, PRINT } from './look';
import { Professor } from './professor';
import { Sculpt, card, paint } from './sculpt';

/** Rosalinde Schicht: fourth generation, counts everything in jars, and has never once raised her voice. She raises the stopwatch. */
export class Rosalinde extends Professor {
  override readonly voice = 0.92;
  protected override paints() { return { lid: PAINT.roseShade, brow: PAINT.roseHair, browLight: PAINT.roseHairLight }; }

  protected override buildFace(quiet: { shadow: boolean; rim: boolean }) {
    // the hard hat has met a conveyor, twice
    const helmet = { colour: 0xe0ddd0, surface: 'plastic' } as const, dent = new Clay().ball([0, 1.52, -0.08], [0.86, 0.72, 0.9], PAINT.helmet).ball([0.44, 2.16, 0.34], [0.3, 0.22, 0.28], PAINT.helmet, { cut: true, blend: 0.08 }).ball([0, 0.86, -0.08], [1.1, 0.62, 1.1], PAINT.helmet, { cut: true, blend: 0.02 })
      .limb([0, 2.2, -0.75], [0, 2.26, 0.45], 0.09, 0.08, PAINT.helmet, { blend: 0.06 });
    const s = new Sculpt().add(new THREE.CylinderGeometry(0.95, 0.99, 0.07, 30), helmet, { p: [0, 1.47, 0.02], s: [0.93, 1, 1.06] }).box(0.98, 0.06, 0.4, helmet, { p: [0, 1.45, 0.98], r: [0.14, 0, 0] }, 0.03)
      // pearls in her ears, and thin glasses on a chain
      .ball(0.075, PAINT.pearl, { p: [-0.7, 0.55, 0.08] }).ball(0.075, PAINT.pearl, { p: [0.7, 0.6, 0.08] })
      .ring(0.19, 0.018, PAINT.gold, { p: [-0.27, 0.9, 0.77] }, 22).ring(0.19, 0.018, PAINT.gold, { p: [0.29, 0.95, 0.76] }, 22).rod([[-0.09, 0.92, 0.79], [0.0, 0.97, 0.83], [0.11, 0.95, 0.79]], 0.016, PAINT.gold)
      .rod([[-0.46, 0.9, 0.72], [-0.66, 0.86, 0.3], [-0.7, 0.4, -0.1], [-0.5, -0.25, 0.2]], 0.012, PAINT.gold).rod([[0.48, 0.95, 0.72], [0.67, 0.9, 0.3], [0.71, 0.45, -0.1], [0.5, -0.25, 0.2]], 0.012, PAINT.gold);
    this.head.add(s.mesh(quiet), dent.mesh(0.06, quiet));
    const badge = card(0.52, 0.3, paint(156, 90, (g) => { g.fillStyle = '#24473c'; g.fillRect(0, 0, 156, 90); g.fillStyle = '#dccfa6'; g.textAlign = 'center'; g.font = `700 44px ${FONT}`; g.fillText('R. S.', 78, 60); }).texture); badge.position.set(0, 1.82, 0.785); badge.rotation.x = -0.36; this.head.add(badge);
    this.mouthHole.position.set(0.02, 0.25, 0.6);
    const lip = new Clay().limb([-0.17, 0.0, 0], [0.0, 0.03, 0.05], 0.03, 0.045, PAINT.roseLip, { blend: 0.03 }).limb([0, 0.03, 0.05], [0.18, 0.0, 0], 0.045, 0.03, PAINT.roseLip, { blend: 0.03 }).mesh(0.028, quiet), holder = new THREE.Group();
    lip.position.y = -0.13; holder.add(lip); holder.position.set(0.02, 0.46, 0.62); this.head.add(holder);
    return holder;
  }

  protected override buildHead() {
    const { roseSkin: skin, roseShade: shade, roseLip: lip } = PAINT, c = new Clay();
    c.ball([0, 1.18, -0.06], [0.64, 0.74, 0.68], skin).ball([0, 0.62, 0.08], [0.5, 0.6, 0.52], skin, { blend: 0.2 }).ball([0.02, 0.06, 0.28], [0.2, 0.22, 0.26], skin, { blend: 0.16 })
      .ball([-0.4, 0.62, 0.42], [0.17, 0.1, 0.14], skin, { blend: 0.08 }).ball([0.42, 0.66, 0.4], [0.17, 0.1, 0.14], skin, { blend: 0.08 }) // cheekbones you could file a bill on
      .ball([-0.27, 0.93, 0.78], [0.2, 0.15, 0.18], shade, { cut: true, blend: 0.08 }).ball([0.29, 0.99, 0.76], [0.21, 0.16, 0.18], shade, { cut: true, blend: 0.08 })
      .limb([0, 1.02, 0.64], [0.02, 0.6, 0.86], 0.045, 0.06, skin, { blend: 0.05 }).ball([0.02, 0.56, 0.86], [0.075, 0.06, 0.09], skin, { blend: 0.03 })
      .limb([-0.17, 0.22, 0.56], [0.19, 0.23, 0.555], 0.026, 0.026, lip, { blend: 0.03 })
      .ball([-0.66, 0.78, -0.02], [0.07, 0.17, 0.12], skin, { rot: [0, -0.5, 0.2], blend: 0.05 }).ball([0.67, 0.82, -0.02], [0.07, 0.17, 0.12], skin, { rot: [0, 0.5, -0.24], blend: 0.05 })
      .limb([0, 0.05, -0.1], [0, -0.95, -0.14], 0.2, 0.25, skin, { blend: 0.1 });
    const rouge = new THREE.Color(0xb05a52);
    return c.mesh(0.062, { shadow: false }, (p, colour) => { const near = (x: number, y: number, z: number, r: number) => Math.max(0, 1 - Math.hypot(p.x - x, p.y - y, p.z - z) / r); colour.lerp(rouge, 0.45 * Math.max(near(-0.42, 0.52, 0.55, 0.26), near(0.44, 0.56, 0.53, 0.26))); });
  }

  protected override buildHair() {
    const { roseHair: hair, roseHairLight: light } = PAINT, c = new Clay();
    c.ball([0, 1.2, -0.36], [0.7, 0.72, 0.52], hair).ball([0.04, 0.72, -0.86], [0.36, 0.34, 0.32], light, { blend: 0.1 }) // a bun, wound tight
      .limb([-0.6, 1.36, 0.28], [-0.68, 0.96, 0.02], 0.13, 0.12, hair, { blend: 0.06 }).limb([0.6, 1.4, 0.28], [0.69, 1.0, 0.02], 0.13, 0.12, hair, { blend: 0.06 })
      .limb([-0.62, 0.98, 0.2], [-0.62, 0.62, 0.3], 0.045, 0.014, light, { blend: 0.02 });
    return c.mesh(0.07, { shadow: false });
  }

  protected override buildBody() {
    const { roseSkin: skin, hivis, dress: cloth } = PAINT, c = new Clay();
    c.limb([0, -1.1, -0.08], [0, -2.9, -0.06], 0.6, 0.55, cloth).limb([0, -2.9, -0.06], [0, -5.0, -0.02], 0.62, 0.72, cloth, { blend: 0.12 })
      .limb([-0.3, -0.78, -0.1], [-0.82, -1.02, -0.1], 0.24, 0.24, hivis, { blend: 0.16 }).limb([0.3, -0.78, -0.1], [0.84, -0.98, -0.1], 0.24, 0.24, hivis, { blend: 0.16 })
      .ball([0, -1.65, -0.05], [0.8, 1.0, 0.56], hivis, { blend: 0.08 })
      .limb([-0.86, -1.08, -0.06], [-1.04, -2.1, 0.0], 0.2, 0.17, cloth, { blend: 0.05 }).limb([-1.04, -2.1, 0], [-0.62, -2.5, 0.62], 0.17, 0.13, cloth, { blend: 0.06 }).ball([-0.52, -2.52, 0.74], [0.17, 0.15, 0.16], skin, { blend: 0.04 })
      // the other arm holds up the stopwatch
      .limb([0.88, -1.04, -0.06], [1.12, -1.95, 0.1], 0.2, 0.17, cloth, { blend: 0.05 }).limb([1.12, -1.95, 0.1], [1.24, -1.2, 0.74], 0.17, 0.12, cloth, { blend: 0.06 }).ball([1.24, -1.06, 0.8], [0.15, 0.17, 0.14], skin, { blend: 0.04 })
      .limb([-0.28, -5.0, 0], [-0.3, -6.3, 0], 0.17, 0.15, skin, { blend: 0.04 }).limb([0.28, -5.0, 0], [0.3, -6.3, 0], 0.17, 0.15, skin, { blend: 0.04 });
    const s = new Sculpt();
    for (const x of [-0.31, 0.31]) s.cyl(0.27, 0.23, 1.2, PAINT.lampGreen, { p: [x, -6.75, 0] }, 16).box(0.44, 0.3, 0.92, PAINT.lampGreen, { p: [x, -7.24, 0.2] }, 0.1); // rubber boots under a silk dress
    for (let i = 0; i < 15; i++) { const a = -1.35 + (i / 14) * 2.7; s.ball(0.075, PAINT.pearl, { p: [Math.sin(a) * 0.44, -0.72 - Math.cos(a) * 0.42, 0.2 + Math.cos(a) * 0.34] }); }
    for (const y of [-1.5, -2.05]) s.ring(0.8, 0.075, PAINT.reflector, { p: [0, y, -0.05], r: [Math.PI / 2, 0, 0], s: [1.0, 0.72, 0.6] }, 34);
    s.cyl(0.25, 0.25, 0.1, PAINT.gold, { p: [1.26, -0.74, 0.9], r: [Math.PI / 2, 0, 0] }, 24).cyl(0.04, 0.04, 0.12, PAINT.gold, { p: [1.26, -0.44, 0.9] }, 8).box(0.62, 0.86, 0.05, PAINT.walnut, { p: [-0.42, -2.3, 0.92], r: [-0.3, 0.2, 0.08] }, 0.02);
    const body = new THREE.Group(); body.add(c.mesh(0.1, { shadow: false }), s.mesh({ shadow: false }));
    const put = (w: number, h: number, p: [number, number, number], r: [number, number, number], draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) => { const m = card(w, h, paint(Math.round(w * 260), Math.round(h * 260), (g) => draw(g, g.canvas.width, g.canvas.height)).texture); m.position.set(...p); m.rotation.set(...r); body.add(m); };
    put(0.4, 0.4, [1.26, -0.74, 0.956], [0, 0, 0], (g, W) => { g.fillStyle = '#b8903a'; g.fillRect(0, 0, W, W); g.fillStyle = PRINT.card; g.beginPath(); g.arc(W / 2, W / 2, W * 0.46, 0, 7); g.fill(); g.strokeStyle = '#8c3a2c'; g.lineWidth = 6; g.beginPath(); g.moveTo(W / 2, W / 2); g.lineTo(W * 0.72, W * 0.24); g.stroke(); });
    put(0.52, 0.72, [-0.412, -2.3, 0.952], [-0.3, 0.2, 0.08], (g, W, H) => { g.fillStyle = PRINT.paper; g.fillRect(0, 0, W, H); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 30px ${FONT}`; g.fillText('Jars', W / 2, 36); for (let r = 0; r < 5; r++) for (let k = 0; k < 5; k++) g.fillRect(18 + k * 20, 54 + r * 24, k === 4 ? 14 : 4, 15); });
    return body;
  }
}
