import * as THREE from 'three';
import { Clay } from './clay';
import { FONT, HAND_FONT, PAINT, PRINT } from './look';
import { Professor } from './professor';
import { Sculpt, card, paint } from './sculpt';

/** Tilo Takt: leads the control lab, has eleven sticky notes on him and has read none of them. */
export class Tilo extends Professor {
  override readonly voice = 1.24;
  protected override paints() { return { lid: PAINT.tiloShade, brow: PAINT.tiloHair, browLight: PAINT.tiloHairLight }; }

  protected override buildFace(quiet: { shadow: boolean; rim: boolean }) {
    // A headset. The call ended an hour ago.
    const s = new Sculpt()
      .rod([[-0.84, 0.95, -0.05], [-0.74, 1.72, -0.1], [0, 2.06, -0.12], [0.76, 1.74, -0.1], [0.85, 0.98, -0.05]], 0.055, PAINT.black)
      .cyl(0.24, 0.24, 0.15, PAINT.charcoal, { p: [-0.84, 0.82, 0.0], r: [0, 0, Math.PI / 2] }, 18).cyl(0.24, 0.24, 0.15, PAINT.charcoal, { p: [0.85, 0.86, 0.0], r: [0, 0, Math.PI / 2] }, 18)
      .rod([[-0.88, 0.7, 0.08], [-0.82, 0.32, 0.5], [-0.42, 0.13, 0.82]], 0.03, PAINT.black).ball(0.075, PAINT.rubber, { p: [-0.4, 0.13, 0.83], s: [1.3, 0.8, 0.8] });
    this.head.add(s.mesh(quiet));
    this.mouthHole.position.set(0.03, 0.29, 0.6);
    const lip = new Clay().limb([-0.2, 0.02, 0], [0.02, 0.0, 0.05], 0.028, 0.036, PAINT.tiloLip, { blend: 0.03 }).limb([0.02, 0, 0.05], [0.24, 0.05, 0], 0.036, 0.026, PAINT.tiloLip, { blend: 0.03 }).mesh(0.03, quiet), holder = new THREE.Group();
    lip.position.y = -0.08; holder.add(lip); holder.position.set(0.02, 0.46, 0.6);
    this.head.add(holder);
    return holder;
  }

  protected override buildHead() {
    const { tiloSkin: skin, tiloShade: shade, tiloLip: lip } = PAINT, c = new Clay();
    c.ball([0, 1.2, -0.06], [0.7, 0.78, 0.7], skin)
      .ball([0, 0.62, 0.06], [0.56, 0.62, 0.54], skin, { blend: 0.2 })
      .ball([0.03, 0.02, 0.26], [0.25, 0.3, 0.3], skin, { blend: 0.16 }) // a long chin, pointing at the next appointment
      .ball([-0.4, 0.68, 0.4], [0.17, 0.12, 0.16], skin, { blend: 0.09 }).ball([0.43, 0.73, 0.38], [0.17, 0.12, 0.16], skin, { blend: 0.09 })
      .limb([-0.42, 1.12, 0.56], [0.45, 1.17, 0.54], 0.08, 0.08, skin, { blend: 0.12 })
      .ball([-0.27, 0.93, 0.78], [0.2, 0.15, 0.18], shade, { cut: true, blend: 0.08 }).ball([0.29, 0.99, 0.76], [0.21, 0.16, 0.18], shade, { cut: true, blend: 0.08 })
      .ball([-0.28, 0.76, 0.58], [0.16, 0.035, 0.08], shade, { rot: [0, 0, 0.14], blend: 0.03 }).ball([0.3, 0.81, 0.57], [0.16, 0.035, 0.08], shade, { rot: [0, 0, -0.14], blend: 0.03 })
      .limb([0, 1.0, 0.64], [0.05, 0.62, 0.92], 0.055, 0.085, skin, { blend: 0.06 }).ball([0.06, 0.58, 0.92], [0.09, 0.08, 0.1], skin, { blend: 0.04 }) // long, slightly to one side
      .limb([-0.22, 0.24, 0.56], [0.24, 0.28, 0.55], 0.032, 0.03, lip, { blend: 0.04 })
      .ball([-0.71, 0.84, -0.02], [0.08, 0.2, 0.14], skin, { rot: [0, -0.5, 0.2], blend: 0.05 }).ball([0.72, 0.88, -0.02], [0.08, 0.2, 0.14], skin, { rot: [0, 0.5, -0.24], blend: 0.05 })
      .limb([0, 0.1, -0.1], [0, -0.85, -0.14], 0.25, 0.3, skin, { blend: 0.1 }).ball([0.01, -0.3, 0.13], [0.08, 0.1, 0.08], skin, { blend: 0.06 });
    const red = new THREE.Color(0xb8604c), stubble = new THREE.Color(0x6d6258);
    return c.mesh(0.065, { shadow: false }, (p, colour) => {
      const near = (x: number, y: number, z: number, r: number) => Math.max(0, 1 - Math.hypot(p.x - x, p.y - y, p.z - z) / r);
      colour.lerp(red, 0.4 * Math.max(near(0.07, 0.58, 1.0, 0.24), near(-0.71, 0.84, 0, 0.3), near(0.72, 0.88, 0, 0.3)));
      colour.lerp(stubble, 0.34 * near(0.03, 0.02, 0.4, 0.55)); // shaved on Monday
    });
  }

  protected override buildHair() {
    const { tiloHair: hair, tiloHairLight: light } = PAINT, c = new Clay();
    c.ball([0, 1.5, -0.2], [0.74, 0.62, 0.72], hair).ball([0, 1.15, -0.48], [0.64, 0.7, 0.44], hair, { blend: 0.12 });
    // He runs his hands through it in every meeting, and it stays that way.
    const tufts: [number, number, number][] = [[-0.52, 0.34, 0.16], [-0.3, 0.52, 0.24], [-0.08, 0.6, 0.3], [0.16, 0.66, 0.2], [0.38, 0.5, 0.34], [0.55, 0.36, 0.12], [0.04, 0.52, -0.2], [-0.32, 0.44, -0.24], [0.36, 0.46, -0.2]];
    tufts.forEach(([x, up, z], i) => c.limb([x, 1.86, z], [x * 1.3 + (i % 2 ? 0.18 : -0.1), 1.9 + up, z + 0.22 - (i % 3) * 0.12], 0.17, 0.035, i % 3 ? hair : light, { blend: 0.07 }));
    c.limb([-0.4, 1.82, 0.42], [-0.12, 1.42, 0.72], 0.13, 0.03, hair, { blend: 0.05 }).limb([-0.68, 1.2, 0.18], [-0.7, 0.86, 0.26], 0.09, 0.05, hair, { blend: 0.05 }).limb([0.68, 1.24, 0.18], [0.71, 0.92, 0.26], 0.09, 0.05, hair, { blend: 0.05 });
    return c.mesh(0.075, { shadow: false });
  }

  protected override buildBody() {
    const { tiloSkin: skin, polo, poloDark } = PAINT, c = new Clay();
    c.ball([0, -1.95, -0.06], [0.95, 1.65, 0.6], polo)
      .limb([-0.3, -0.72, -0.1], [-0.98, -0.98, -0.1], 0.3, 0.32, polo, { blend: 0.18 }).limb([0.3, -0.72, -0.1], [1.0, -0.94, -0.1], 0.3, 0.32, polo, { blend: 0.18 })
      .limb([-1.0, -1.02, -0.06], [-1.14, -1.5, 0.06], 0.31, 0.33, polo, { blend: 0.06 }).limb([1.02, -0.98, -0.06], [1.16, -1.46, 0.1], 0.31, 0.33, polo, { blend: 0.06 })
      .limb([-0.32, -0.66, 0.3], [0.02, -0.98, 0.5], 0.09, 0.07, poloDark, { blend: 0.03 }).limb([0.34, -0.64, 0.3], [0.04, -0.98, 0.5], 0.09, 0.07, poloDark, { blend: 0.03 })
      // one arm holds a mug, the other a finger in the air: "just quickly"
      .limb([-1.14, -1.55, 0.1], [-0.72, -1.7, 0.86], 0.19, 0.15, skin, { blend: 0.05 }).ball([-0.66, -1.66, 0.96], [0.2, 0.2, 0.18], skin, { blend: 0.06 })
      .limb([1.18, -1.5, 0.14], [1.36, -0.86, 0.72], 0.19, 0.14, skin, { blend: 0.05 }).ball([1.36, -0.7, 0.78], [0.18, 0.2, 0.15], skin, { blend: 0.06 })
      .limb([1.31, -0.58, 0.8], [1.28, -0.16, 0.86], 0.07, 0.055, skin, { blend: 0.03 }).limb([1.44, -0.6, 0.86], [1.42, -0.72, 0.98], 0.07, 0.06, skin, { blend: 0.02 }).limb([1.34, -0.68, 0.92], [1.34, -0.8, 0.98], 0.07, 0.06, skin, { blend: 0.02 });
    const body = new THREE.Group();
    body.add(c.mesh(0.1, { shadow: false }), new Sculpt()
      .cyl(0.24, 0.22, 0.46, PAINT.mug, { p: [-0.52, -1.5, 1.14] }, 20).cyl(0.21, 0.21, 0.02, { colour: 0x33201a, surface: 'plastic' }, { p: [-0.52, -1.275, 1.14] }, 20).ring(0.13, 0.035, PAINT.mug, { p: [-0.26, -1.5, 1.16] }, 14)
      .rod([[-0.3, -0.62, 0.28], [-0.16, -1.1, 0.58], [0.02, -1.62, 0.72]], 0.035, PAINT.oxblood).rod([[0.32, -0.6, 0.28], [0.2, -1.1, 0.58], [0.04, -1.62, 0.72]], 0.035, PAINT.oxblood)
      .mesh({ shadow: false }));
    const stick = (w: number, h: number, at: [number, number, number], turn: [number, number, number], bg: string, words: string[], hand = true) => {
      const m = card(w, h, paint(Math.round(w * 260), Math.round(h * 260), (g) => {
        const { width, height } = g.canvas; g.fillStyle = bg; g.fillRect(0, 0, width, height); g.fillStyle = PRINT.ink; g.textAlign = 'center';
        words.forEach((t, i) => { g.font = `${hand ? 400 : 700} ${height / (words.length + 0.9)}px ${hand ? HAND_FONT : FONT}`; g.fillText(t, width / 2, (height / (words.length + 0.35)) * (i + 0.85), width * 0.9); });
      }).texture);
      m.position.set(...at); m.rotation.set(...turn); body.add(m);
    };
    stick(0.44, 0.58, [0.05, -1.86, 0.8], [-0.1, 0, 0.05], '#e2dac4', ['TILO', 'Team', 'lead']);
    stick(0.36, 0.34, [-0.5, -1.02, 0.5], [-0.25, -0.35, 0.16], '#c9b45a', ['call', 'back!']);
    stick(0.36, 0.34, [0.54, -1.18, 0.54], [-0.12, 0.4, -0.12], '#a7b98a', ['Friday?']);
    stick(0.34, 0.32, [0.5, -1.66, 0.56], [0, 0.4, 0.2], '#c98f7e', ['IMPOR-', 'TANT']);
    stick(0.32, 0.3, [-0.62, -2.05, 0.5], [0, -0.45, -0.1], '#c9b45a', ['milk']);
    return body;
  }
}
