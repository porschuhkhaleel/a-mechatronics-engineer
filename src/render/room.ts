import * as THREE from 'three';
import { partName, type PartSpec, ohmsText } from '../sim/parts';
import { PartView } from './partViews';
import { DESK, FONT, Sculpt, card, ease, paint, setHot } from './sculpt';

/** The area where parts may be placed. */
export const MAT = { minX: -4.9, maxX: 4.7, minZ: -2.1, maxZ: 4.0 };

export interface Bin { spec: PartSpec; group: THREE.Group; lift: number; hot: boolean }

function deskTexture() {
  const w = 1536, h = Math.round((w * (DESK.maxZ - DESK.minZ)) / (DESK.maxX - DESK.minX));
  return paint(w, h, (g) => {
    const px = (x: number) => ((x - DESK.minX) / (DESK.maxX - DESK.minX)) * w;
    const pz = (z: number) => ((z - DESK.minZ) / (DESK.maxZ - DESK.minZ)) * h;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // planks
    for (let i = 0; i < 6; i++) {
      g.fillStyle = ['#e8963c', '#df8a33', '#ec9f47', '#e39038', '#ea9a40', '#dc8730'][i];
      g.fillRect(0, (i * h) / 6, w, h / 6 + 1);
      g.strokeStyle = 'rgba(140,66,20,0.35)'; g.lineWidth = 3;
      for (let k = 0; k < 7; k++) {
        const y = (i + rnd()) * (h / 6), x = rnd() * w;
        g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 90, y - 9, x + 160, y + 9, x + 150 + rnd() * 260, y); g.stroke();
      }
      g.strokeStyle = '#8f4a1c'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, (i * h) / 6); g.lineTo(w, (i * h) / 6 + (i % 2 ? 6 : -5)); g.stroke();
    }
    // coffee ring and a burn mark, because somebody was here before you
    g.strokeStyle = 'rgba(110,52,20,0.45)'; g.lineWidth = 7;
    g.beginPath(); g.arc(px(-6.4), pz(4.7), 42, 0.3, 5.6); g.stroke();
    const burn = g.createRadialGradient(px(5.35), pz(4.6), 4, px(5.35), pz(4.6), 34);
    burn.addColorStop(0, 'rgba(40,20,20,0.75)'); burn.addColorStop(1, 'rgba(40,20,20,0)');
    g.fillStyle = burn; g.fillRect(px(4.6), pz(3.9), 120, 120);
    // mat
    const x0 = px(MAT.minX - 0.25), x1 = px(MAT.maxX + 0.25), y0 = pz(MAT.minZ - 0.2), y1 = pz(MAT.maxZ + 0.2);
    const quad = (o: number) => {
      g.beginPath(); g.moveTo(x0 + 6 - o, y0 - o); g.lineTo(x1 - 3 + o, y0 + 5 - o); g.lineTo(x1 + 5 + o, y1 - 3 + o); g.lineTo(x0 - 4 - o, y1 + o); g.closePath();
    };
    g.lineJoin = 'round';
    quad(4); g.fillStyle = '#2a1f3d'; g.fill();
    quad(0); g.fillStyle = '#3f9f97'; g.fill();
    g.save(); quad(0); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 2;
    for (let x = x0; x < x1; x += 40) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
    for (let y = y0; y < y1; y += 40) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
    quad(-12); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; g.setLineDash([16, 12]); g.stroke();
    g.restore();
  }).texture;
}

function wallTexture() {
  return paint(1024, 512, (g) => {
    g.fillStyle = '#56509f'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = 'rgba(255,255,255,0.045)';
    for (let x = 0; x < 1024; x += 64) g.fillRect(x, 0, 30, 512);
    const lamp = g.createRadialGradient(700, 330, 20, 700, 330, 460);
    lamp.addColorStop(0, 'rgba(255,190,110,0.62)'); lamp.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = lamp; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#3b3676'; g.fillRect(0, 380, 1024, 132);
    g.fillStyle = '#2a1f3d'; g.fillRect(0, 374, 1024, 7);
  }).texture;
}

export class Room {
  readonly group = new THREE.Group();
  readonly bins: Bin[] = [];
  readonly ticket = new THREE.Group();
  private clockHands: THREE.Mesh[] = [];
  private ticketHot = false;

  constructor(shelf: PartSpec[], ticketTitle: string) {
    this.buildShell();
    this.buildDecor();
    shelf.forEach((spec, i) => this.addBin(spec, (i - (shelf.length - 1) / 2) * 1.66, i));
    this.buildTicket(ticketTitle);
  }

  private buildShell() {
    const desk = card(DESK.maxX - DESK.minX, DESK.maxZ - DESK.minZ, deskTexture());
    desk.rotation.x = -Math.PI / 2;
    desk.position.set((DESK.minX + DESK.maxX) / 2, 0, (DESK.minZ + DESK.maxZ) / 2);
    this.group.add(desk);
    const wall = card(46, 20, wallTexture());
    wall.position.set(0, 3.2, -11);
    this.group.add(wall);
    const lip = new Sculpt()
      .box(19.6, 0.7, 0.5, 0xc06a22, { p: [0, -0.38, DESK.minZ - 0.1] }, 0.1)
      .mesh({ shadow: false });
    this.group.add(lip);
  }

  private buildDecor() {
    const s = new Sculpt();
    // parts rack: two crooked rails and a back board
    s.box(10.6, 1.9, 0.3, 0xd9482f, { p: [0, 0.95, -4.85], r: [-0.06, 0, 0.012] }, 0.12)
      .box(10.3, 0.35, 1.5, 0xb93a26, { p: [0, 0.18, -3.95], r: [0, 0, -0.006] }, 0.1)
      .box(0.35, 2.3, 0.5, 0xb93a26, { p: [-5.25, 1.05, -4.7], r: [0, 0, 0.07] })
      .box(0.35, 2.2, 0.5, 0xb93a26, { p: [5.25, 1.0, -4.7], r: [0, 0, -0.05] });
    // bench power supply (not needed in job 1)
    s.box(2.7, 1.75, 1.6, 0x7b5cc4, { p: [7.0, 0.95, -3.7], r: [0, -0.18, 0.02] }, 0.16)
      .cyl(0.24, 0.27, 0.2, 0xffc928, { p: [7.45, 1.2, -2.83], r: [Math.PI / 2, 0, 0.18] })
      .cyl(0.24, 0.27, 0.2, 0xffc928, { p: [6.85, 1.2, -2.94], r: [Math.PI / 2, 0, 0.18] })
      .ball(0.16, 0xe8352b, { p: [6.55, 0.5, -2.98] })
      .ball(0.16, 0x2b2733, { p: [7.15, 0.5, -2.88] });
    // notebook with a pencil on top
    s.box(2.1, 0.26, 2.6, 0x2f7de1, { p: [-7.35, 0.14, 3.75], r: [0, 0.2, 0] }, 0.06)
      .box(1.98, 0.18, 2.5, 0xfff8e6, { p: [-7.3, 0.15, 3.77], r: [0, 0.2, 0] }, 0.03)
      .cyl(0.09, 0.09, 1.7, 0xffc928, { p: [-7.2, 0.37, 3.7], r: [Math.PI / 2, 0, -0.75] }, 6)
      .cyl(0, 0.09, 0.25, 0xf2cf9b, { p: [-6.54, 0.37, 2.99], r: [-Math.PI / 2, 0, -0.75] }, 6);
    // mug of pencils
    s.cyl(0.55, 0.48, 1.05, 0x37c2b4, { p: [-8.3, 0.53, -1.9], r: [0, 0, 0.05] })
      .ring(0.3, 0.09, 0x37c2b4, { p: [-8.87, 0.55, -1.9] })
      .cyl(0.07, 0.07, 1.5, 0xe8352b, { p: [-8.45, 1.2, -1.95], r: [0.1, 0, 0.25] }, 6)
      .cyl(0.07, 0.07, 1.6, 0xffc928, { p: [-8.1, 1.25, -1.9], r: [-0.1, 0, -0.2] }, 6)
      .box(0.42, 0.3, 0.07, 0x9a9aa6, { p: [-8.28, 1.62, -2.05], r: [0, 0, 0.1] });
    // lamp leaning in from behind the rack
    s.cyl(0.1, 0.1, 3.4, 0x37a07f, { p: [5.35, 1.9, -6.1], r: [0, 0, 0.12] }, 8)
      .cyl(0.1, 0.1, 1.7, 0x37a07f, { p: [4.55, 3.95, -5.9], r: [0.2, 0, 1.1] }, 8)
      .ball(0.2, 0xffc928, { p: [5.17, 3.6, -6.1] })
      .cyl(0.25, 0.85, 0.85, 0x37a07f, { p: [3.65, 4.05, -5.65], r: [0.3, 0, -0.35] })
      .ball(0.36, 0xffe9a0, { p: [3.52, 3.68, -5.53] });
    this.group.add(s.mesh());

    const put = (w: number, h: number, pos: [number, number, number], rot: [number, number, number], pw: number, ph: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const m = card(w, h, paint(pw, ph, draw).texture, true);
      m.position.set(...pos); m.rotation.set(...rot);
      this.group.add(m);
      return m;
    };
    const ink = '#2a1f3d';
    put(1.5, 0.66, [6.98, 1.36, -2.83], [0, -0.18, 0.02], 200, 88, (g) => {
      g.fillStyle = ink; g.fillRect(0, 0, 200, 88); g.fillStyle = '#4d4468'; g.font = `800 54px ${FONT}`; g.textAlign = 'center'; g.fillText('- - . -', 100, 62);
    });
    put(1.15, 0.95, [7.75, 0.72, -2.62], [-0.1, -0.18, -0.14], 200, 165, (g) => {
      g.fillStyle = '#ffe45c'; g.fillRect(0, 0, 200, 165); g.fillStyle = ink; g.font = `800 40px ${FONT}`; g.textAlign = 'center';
      g.fillText('Not yet.', 100, 66); g.font = `600 32px ${FONT}`; g.fillText('I mean it. W.', 100, 118);
    });
    put(1.4, 0.8, [-7.45, 0.285, 3.95], [-Math.PI / 2, 0, 0.2], 224, 128, (g) => {
      g.fillStyle = '#fff8e6'; g.fillRect(0, 0, 224, 128); g.fillStyle = ink; g.font = `800 44px ${FONT}`; g.textAlign = 'center'; g.fillText('Notes', 112, 58);
      g.font = `600 26px ${FONT}`; g.fillText('(empty so far)', 112, 98);
    });
    put(2.2, 2.8, [-1.5, 3.55, -10.8], [0, 0, 0.05], 260, 330, (g) => {
      g.fillStyle = '#ffd84d'; g.fillRect(0, 0, 260, 330); g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(5, 5, 250, 320);
      g.fillStyle = ink; g.textAlign = 'center'; g.font = `900 46px ${FONT}`; g.fillText('NO LOOP', 130, 66);
      g.lineWidth = 9; g.beginPath(); g.arc(130, 165, 62, -0.9, 4.6); g.stroke();
      g.font = `900 46px ${FONT}`; g.fillText('NO GLOW', 130, 296);
    });
    put(1.7, 1.7, [1.5, 3.95, -10.8], [0, 0, -0.08], 210, 210, (g) => {
      g.clearRect(0, 0, 210, 210);
      g.fillStyle = ink; g.beginPath(); g.arc(105, 105, 102, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(105, 105, 88, 0, 7); g.fill();
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 28px ${FONT}`;
      for (let i = 1; i <= 12; i++) g.fillText(String(i), 105 + Math.sin((i * Math.PI) / 6) * 68, 107 - Math.cos((i * Math.PI) / 6) * 68);
    });
    for (const [len, w] of [[0.34, 0.1], [0.54, 0.06]]) {
      const hand = new THREE.Mesh(new THREE.PlaneGeometry(w, len).translate(0, len / 2 - 0.06, 0), new THREE.MeshBasicMaterial({ color: 0x2a1f3d }));
      hand.position.set(1.5, 3.95, -10.75);
      this.group.add(hand);
      this.clockHands.push(hand);
    }
  }

  private addBin(spec: PartSpec, x: number, i: number) {
    const group = new THREE.Group();
    const colours = [0xffc928, 0x37c2b4, 0xff8a3d, 0x37c2b4, 0xffc928, 0xff8a3d];
    const c = colours[i % colours.length];
    group.add(new Sculpt()
      .box(1.42, 0.12, 1.4, c, { p: [0, 0.06, 0] }, 0.05)
      .box(1.42, 0.95, 0.12, c, { p: [0, 0.48, -0.66] }, 0.05)
      .box(0.12, 0.72, 1.35, c, { p: [-0.66, 0.36, 0] }, 0.05)
      .box(0.12, 0.72, 1.35, c, { p: [0.66, 0.36, 0] }, 0.05)
      .box(1.46, 0.6, 0.12, c, { p: [0, 0.27, 0.68], r: [-0.12, 0, 0] }, 0.05)
      .box(1.1, 0.12, 1.1, 0x2a1f3d, { p: [0, 0.1, 0] }, 0.02)
      .mesh());
    const isLed = spec.kind === 'led';
    for (let k = 0; k < 3; k++) {
      const sample = new PartView(spec);
      sample.group.scale.setScalar(isLed ? 0.62 : 0.46);
      sample.group.position.set((k - 1) * 0.36 + (isLed ? 0.03 : 0), isLed ? 0.1 : 0.3 + k * 0.1, (k % 2) * 0.28 - 0.18);
      sample.group.rotation.set(0.35, isLed ? 0.4 * k : 0.9 + k * 0.5, isLed ? 0.2 * (k - 1) : 0.12);
      // Samples are only decoration: skip their shadows and glow to save draw calls.
      const extras: THREE.Object3D[] = [];
      sample.group.traverse((o) => { if (o.name === 'shadow' || o instanceof THREE.Sprite) extras.push(o); });
      for (const o of extras) o.removeFromParent();
      group.add(sample.body);
      sample.body.scale.copy(sample.group.scale); sample.body.position.copy(sample.group.position); sample.body.rotation.copy(sample.group.rotation);
    }
    const label = card(1.24, 0.5, paint(248, 100, (g) => {
      g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 248, 100);
      g.fillStyle = '#2a1f3d'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 ${isLed ? 44 : 58}px ${FONT}`;
      g.fillText(spec.kind === 'resistor' ? ohmsText(spec.ohms) : partName(spec), 124, 54);
    }).texture);
    label.position.set(0, 0.29, 0.752); label.rotation.x = -0.12;
    group.add(label);
    group.position.set(x, 0.36, -3.75);
    group.rotation.set(0.14, (i % 2 ? 1 : -1) * 0.03, 0);
    const bin: Bin = { spec, group, lift: 0, hot: false };
    group.traverse((o) => { o.userData.bin = i; });
    this.bins.push(bin);
    this.group.add(group);
  }

  private buildTicket(title: string) {
    this.ticket.add(new Sculpt()
      .box(2.5, 0.14, 3.3, 0x9a5a2c, { p: [0, 0.08, 0] }, 0.06)
      .box(0.9, 0.2, 0.4, 0xc9d0dc, { p: [0, 0.2, -1.5] }, 0.08)
      .mesh());
    const paper = card(2.2, 2.8, paint(330, 420, (g) => {
      g.fillStyle = '#ffe372'; g.fillRect(0, 0, 330, 420);
      g.fillStyle = '#2a1f3d'; g.font = `900 44px ${FONT}`; g.fillText('Job ticket', 24, 66);
      g.font = `700 32px ${FONT}`;
      const words = title.split(' ');
      let line = '', y = 124;
      for (const word of words) {
        if (g.measureText(line + word).width > 280) { g.fillText(line, 24, y); line = ''; y += 38; }
        line += `${word} `;
      }
      g.fillText(line, 24, y);
      g.strokeStyle = 'rgba(42,31,61,0.45)'; g.lineWidth = 5; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(26, 192 + i * 32); g.lineTo(300 - (i % 3) * 46, 190 + i * 32); g.stroke(); }
      g.font = `600 27px ${FONT}`; g.fillText('Click to read', 24, 376);
    }).texture);
    paper.rotation.x = -Math.PI / 2; paper.position.set(0, 0.17, 0.14);
    this.ticket.add(paper);
    this.ticket.position.set(-6.75, 0, 0.55);
    this.ticket.rotation.y = 0.13;
    this.ticket.traverse((o) => { o.userData.ticket = true; });
    this.group.add(this.ticket);
  }

  hover(bin: number | null, ticket: boolean) {
    this.bins.forEach((b, i) => { if (b.hot !== (i === bin)) { b.hot = i === bin; setHot(b.group, b.hot); } });
    if (ticket !== this.ticketHot) { this.ticketHot = ticket; setHot(this.ticket, ticket); }
  }

  update(dt: number) {
    for (const b of this.bins) {
      b.lift = ease(b.lift, b.hot ? 0.16 : 0, 16, dt);
      b.group.position.y = 0.36 + b.lift;
    }
    this.ticket.position.y = ease(this.ticket.position.y, this.ticketHot ? 0.12 : 0, 16, dt);
    const now = new Date();
    this.clockHands[0].rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6) - 0.08;
    this.clockHands[1].rotation.z = -now.getMinutes() * (Math.PI / 30) - 0.08;
  }
}
