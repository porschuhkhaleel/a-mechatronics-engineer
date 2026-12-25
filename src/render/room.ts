import * as THREE from 'three';
import { partName, type PartSpec, ohmsText } from '../sim/parts';
import { Clay } from './clay';
import { boardModel } from './boardView';
import { FONT, HAND_FONT, LIGHT, PAINT, PRINT, deskMaterial } from './look';
import { CAT_AT, JAR_AT } from './cat';
import { FOOTPRINT, PartView } from './partViews';
import { DecorView } from './decor';
import { DESK, Sculpt, age, card, ease, paint, setHot } from './sculpt';

/** The area where parts may be placed. */
export const MAT = { minX: -4.9, maxX: 4.7, minZ: -2.1, maxZ: 4.0 };

const SLOTS = 6, SLOT = 1.66;
/** What fits on a drawer label. */
export const shortName = (s: PartSpec) => (s.kind === 'switch' ? (s.amps ? 'Switch, 0.5 A' : 'Switch') : s.kind === 'fuse' ? `Fuse ${s.amps} A` : s.kind === 'gear' ? `${s.teeth} teeth` : s.kind === 'transistor' ? 'Transistor' : s.kind === 'bearing' ? 'Bearing' : s.kind === 'hbridge' ? 'H-bridge' : s.kind === 'relay' ? 'Relay' : partName(s));
export interface Bin { spec: PartSpec; group: THREE.Group; lift: number; hot: boolean }

/** Dark smudges baked under things that never move: x, z, half width, half depth. */
const RESTING: [number, number, number, number][] = [
  [0, -4.3, 5.9, 1.4], [-7.55, -3.55, 1.8, 1.3], [6.45, 1.25, 1.6, 2.3], [-7.35, 3.8, 1.4, 1.7], [-6.75, 0.6, 1.6, 2.0], [8.75, -5.0, 1.1, 0.9], [-9.1, -1.0, 0.8, 0.8],
  [CAT_AT.x + 0.05, CAT_AT.z - 0.05, 1.3, 1.35], [JAR_AT.x, JAR_AT.z, 0.65, 0.6],
];

function deskTexture(mat: { base: string; worn: string } = { base: PRINT.mat, worn: 'rgba(43,68,55,0.4)' }) {
  const w = 1960, h = Math.round((w * (DESK.maxZ - DESK.minZ)) / (DESK.maxX - DESK.minX));
  return paint(w, h, (g) => {
    const U = w / (DESK.maxX - DESK.minX);
    const px = (x: number) => (x - DESK.minX) * U, pz = (z: number) => (z - DESK.minZ) * U;
    let seed = 7;
    const rnd = (a = 0, b = 1) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
    // boards, each with its own tone and long uneven grain
    const boards = 5;
    for (let i = 0; i < boards; i++) {
      const top = (i * h) / boards, tall = h / boards;
      g.save(); g.beginPath(); g.rect(0, top, w, tall); g.clip();
      g.fillStyle = ['#6b4630', '#5f3d29', '#704a32', '#63402b', '#6a4530'][i]; g.fillRect(0, top, w, tall);
      const knots = [rnd(0, w), rnd(0, w)];
      for (let k = 0; k < 90; k++) {
        const y0 = top + rnd() * tall;
        g.strokeStyle = rnd() > 0.35 ? `rgba(38,20,10,${rnd(0.08, 0.36)})` : `rgba(170,118,76,${rnd(0.05, 0.16)})`;
        g.lineWidth = rnd(0.7, 3.4);
        g.beginPath(); g.moveTo(0, y0);
        for (let x = 0; x <= w; x += 60) {
          let y = y0 + Math.sin(x * 0.004 + k * 0.2 + i) * 6;
          for (const kn of knots) y += Math.sign(y0 - top - tall / 2) * 16 * Math.exp(-(((x - kn) / 60) ** 2));
          g.lineTo(x, y);
        }
        g.stroke();
      }
      for (const kn of knots) { g.fillStyle = 'rgba(30,14,8,0.55)'; g.beginPath(); g.ellipse(kn, top + tall / 2, 15, 8, 0, 0, 7); g.fill(); }
      g.restore();
      g.fillStyle = 'rgba(16,8,4,0.85)'; g.fillRect(0, top - 1.5, w, 3.5);
      g.fillStyle = 'rgba(190,140,96,0.16)'; g.fillRect(0, top + 2, w, 1.5);
    }
    // decades of use: scratches, rings, burns, ink
    for (let i = 0; i < 130; i++) {
      const x = rnd(0, w), y = rnd(0, h), a = rnd(0, 6.3), n = rnd(14, 120);
      g.strokeStyle = rnd() > 0.5 ? `rgba(200,156,112,${rnd(0.06, 0.24)})` : `rgba(20,10,5,${rnd(0.1, 0.35)})`; g.lineWidth = rnd(0.6, 1.8);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * n, y + Math.sin(a) * n); g.stroke();
    }
    const ring = (x: number, z: number, r: number, a: number) => { g.strokeStyle = `rgba(28,14,8,${a})`; g.lineWidth = 6; g.beginPath(); g.arc(px(x), pz(z), r, 0.4, 5.7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(px(x), pz(z), r - 6, 0, 7); g.stroke(); };
    ring(-5.6, 5.1, 44, 0.42); ring(-6.2, 4.75, 44, 0.24); ring(7.3, 4.9, 40, 0.3);
    const blot = (x: number, z: number, r: number, c: string) => { const b = g.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), r); b.addColorStop(0, c); b.addColorStop(0.5, c); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(px(x) - r, pz(z) - r, r * 2, r * 2); };
    blot(5.35, 4.7, 22, 'rgba(14,8,6,0.8)'); blot(5.75, 4.55, 12, 'rgba(14,8,6,0.7)'); blot(-5.3, -2.7, 34, 'rgba(24,30,58,0.45)');

    // the bench mat
    const x0 = px(MAT.minX - 0.25), x1 = px(MAT.maxX + 0.25), y0 = pz(MAT.minZ - 0.2), y1 = pz(MAT.maxZ + 0.2);
    const quad = (o: number) => { g.beginPath(); g.moveTo(x0 + 7 - o, y0 - o); g.lineTo(x1 - 3 + o, y0 + 6 - o); g.lineTo(x1 + 6 + o, y1 - 4 + o); g.lineTo(x0 - 5 - o, y1 + o); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 16; g.shadowOffsetX = -5; g.shadowOffsetY = 7;
    quad(0); g.fillStyle = mat.base; g.fill(); g.restore();
    g.save(); quad(0); g.clip();
    for (let i = 0; i < 26; i++) blot(rnd(MAT.minX, MAT.maxX), rnd(MAT.minZ, MAT.maxZ), rnd(60, 230), rnd() > 0.45 ? 'rgba(128,150,120,0.05)' : 'rgba(10,18,12,0.09)');
    g.strokeStyle = PRINT.matLine;
    for (let i = 0, x = x0; x < x1; x += U / 2, i++) { g.lineWidth = i % 2 ? 0.8 : 1.6; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
    for (let i = 0, y = y0; y < y1; y += U / 2, i++) { g.lineWidth = i % 2 ? 0.8 : 1.6; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
    // rubbed-out patches where everybody works, knife cuts, solder splashes
    for (let i = 0; i < 9; i++) blot(rnd(-3, 3), rnd(-0.5, 3), rnd(40, 110), mat.worn);
    for (let i = 0; i < 48; i++) { const x = rnd(x0, x1), y = rnd(y0, y1), a = rnd(-0.5, 0.5) + (i % 3 ? 0 : 1.5), n = rnd(20, 170); g.strokeStyle = i % 4 ? 'rgba(8,14,10,0.42)' : 'rgba(170,190,164,0.2)'; g.lineWidth = rnd(0.6, 1.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * n, y + Math.sin(a) * n); g.stroke(); }
    for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(176,178,172,0.55)'; g.beginPath(); g.ellipse(rnd(x0, x1), rnd(y0, y1), rnd(1.5, 4), rnd(1.5, 3), rnd(0, 3), 0, 7); g.fill(); }
    blot(3.7, 3.3, 20, 'rgba(10,8,6,0.75)'); blot(-1.9, -1.5, 13, 'rgba(10,8,6,0.65)');
    g.fillStyle = 'rgba(196,214,186,0.34)'; g.font = `600 17px ${FONT}`; g.fillText('BENCH 4', x0 + 16, y1 - 14);
    for (let i = 1; i < 10; i++) g.fillText(String(i), x0 + i * U + 4, y0 + 20);
    quad(-9); g.strokeStyle = 'rgba(196,214,186,0.3)'; g.lineWidth = 2; g.stroke();
    g.restore();

    // where things have been standing
    for (const [x, z, a, b] of RESTING) {
      g.save(); g.translate(px(x), pz(z)); g.scale(a * U, b * U);
      const d = g.createRadialGradient(0, 0, 0.45, 0, 0, 1); d.addColorStop(0, 'rgba(6,4,3,0.72)'); d.addColorStop(1, 'rgba(6,4,3,0)');
      g.fillStyle = d; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    }
  }).texture;
}

/** Plaster, dado, chalkboard and window, all painted: the room is mostly suggestion. */
function wallTexture() {
  const W = 2048, H = 640; // 46 by 14.4 units
  return paint(W, H, (g) => {
    const U = W / 46, X = (x: number) => (x + 23) * U, Y = (y: number) => (6.2 - y) * U;
    g.fillStyle = '#34372f'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { const x = Math.random() * W, y = Math.random() * H, r = 20 + Math.random() * 120; const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, Math.random() > 0.5 ? 'rgba(92,94,78,0.09)' : 'rgba(12,12,10,0.12)'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = '#22271f'; g.fillRect(0, Y(0.5), W, H); g.fillStyle = '#171a15'; g.fillRect(0, Y(0.5) - 3, W, 6);
    // damp stain
    g.strokeStyle = 'rgba(14,12,8,0.35)'; g.lineWidth = 5; g.beginPath(); g.moveTo(X(4.9), 0); g.bezierCurveTo(X(5.6), Y(4), X(4.4), Y(3), X(5.2), Y(1.6)); g.stroke();

    // chalkboard
    g.fillStyle = '#3b2b1d'; g.fillRect(X(-4.1), Y(4.5), 6.9 * U, 3.7 * U);
    const board = g.createLinearGradient(X(-4), 0, X(2.7), 0); board.addColorStop(0, '#1b2621'); board.addColorStop(1, '#26352c');
    g.fillStyle = board; g.fillRect(X(-3.95), Y(4.35), 6.6 * U, 3.4 * U);
    g.save(); g.beginPath(); g.rect(X(-3.95), Y(4.35), 6.6 * U, 3.4 * U); g.clip();
    for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(196,202,188,0.045)'; g.lineWidth = 26; g.beginPath(); g.moveTo(X(-3.9 + Math.random() * 5), Y(4.3 - Math.random() * 3)); g.quadraticCurveTo(X(0), Y(1 + Math.random() * 3), X(-1 + Math.random() * 3.6), Y(4.3 - Math.random() * 3)); g.stroke(); }
    g.strokeStyle = g.fillStyle = 'rgba(214,218,204,0.62)'; g.lineWidth = 2;
    const line = (...p: number[]) => { g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i]), Y(p[i + 1])); g.stroke(); };
    // battery, resistor, LED: a loop
    line(-2.6, 2.75, -2.6, 3.7, -2.0, 3.7); line(-2.0, 3.7, -1.9, 3.85, -1.75, 3.55, -1.6, 3.85, -1.45, 3.55, -1.3, 3.85, -1.2, 3.7, -0.5, 3.7, -0.5, 3.1);
    line(-0.72, 3.1, -0.28, 3.1, -0.5, 2.75, -0.72, 3.1); line(-0.72, 2.72, -0.28, 2.72); line(-0.5, 2.72, -0.5, 1.9, -2.6, 1.9, -2.6, 2.5); line(-2.95, 2.75, -2.25, 2.75); line(-2.78, 2.5, -2.42, 2.5);
    g.font = `400 25px ${HAND_FONT}`; g.fillText('no loop,', X(0.2), Y(3.6)); g.fillText('no current', X(0.2), Y(3.05)); g.fillText('ask me why', X(0.2), Y(2.05), 2.3 * U);
    g.font = `400 21px ${HAND_FONT}`; g.fillText('DO NOT ERASE (Mon.)', X(-3.7), Y(1.2));
    g.restore();
    g.fillStyle = '#4a3726'; g.fillRect(X(-4.1), Y(0.9), 6.9 * U, 7);

    // window: the last of the evening outside
    const sky = g.createLinearGradient(0, Y(6), 0, Y(1)); sky.addColorStop(0, '#1b2636'); sky.addColorStop(0.65, '#3b4a5c'); sky.addColorStop(1, '#6b6259');
    g.fillStyle = '#20221e'; g.fillRect(X(-14.6), 0, 5.1 * U, Y(0.85)); g.fillStyle = sky; g.fillRect(X(-14.4), 0, 4.7 * U, Y(1.05));
    g.fillStyle = '#151a22'; let bx = -14.4; while (bx < -9.9) { const bw = 0.4 + Math.random() * 0.7, bh = 1.5 + Math.random() * 1.1; g.fillRect(X(bx), Y(bh), Math.min(bw, -9.7 - bx) * U, (bh - 1.05) * U); bx += bw; }
    for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(232,180,104,0.7)'; g.fillRect(X(-14.2 + Math.random() * 4.3), Y(1.2 + Math.random() * 0.7), 3, 4); }
    g.fillStyle = '#2a2c27'; for (const x of [-12.9, -11.3]) g.fillRect(X(x), 0, 6, Y(1.05)); g.fillRect(X(-14.4), Y(3.4), 4.7 * U, 6);
    g.fillStyle = '#34362f'; g.fillRect(X(-14.9), Y(1.05), 5.7 * U, 10);

    // lamp light up the wall, then the corners go dark
    const lamp = g.createRadialGradient(X(4.6), Y(1.6), 10, X(4.6), Y(1.6), 11 * U);
    lamp.addColorStop(0, 'rgba(255,178,96,0.42)'); lamp.addColorStop(0.35, 'rgba(230,150,80,0.16)'); lamp.addColorStop(1, 'rgba(200,120,60,0)');
    g.globalCompositeOperation = 'screen'; g.fillStyle = lamp; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'multiply';
    const edge = g.createRadialGradient(X(1), Y(1.5), 6 * U, X(1), Y(1.5), 18 * U); edge.addColorStop(0, 'rgba(255,255,255,1)'); edge.addColorStop(1, 'rgba(62,64,74,1)');
    g.fillStyle = edge; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  }).texture;
}

/** Painted brick, a roller door on the yard, tool board and the firm's sign. */
function workshopTexture() {
  const W = 2048, H = 640;
  return paint(W, H, (g) => {
    const U = W / 46, X = (x: number) => (x + 23) * U, Y = (y: number) => (6.2 - y) * U;
    const box = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(X(x), Y(y), w * U, h * U); };
    g.fillStyle = '#4a4238'; g.fillRect(0, 0, W, H);
    for (let row = 0, y = 0; y < H; y += 15, row++) for (let x = -(row % 2) * 19; x < W; x += 38) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '110,92,72' : '30,24,20'},${0.05 + Math.random() * 0.14})`; g.fillRect(x + 1, y + 1, 36, 13); g.fillStyle = 'rgba(18,14,12,0.4)'; g.fillRect(x, y + 14, 38, 1.4); g.fillRect(x + 37, y, 1.4, 15); }
    box(-23, 0.7, 46, 8, '#2b3a38'); box(-23, 0.76, 46, 0.09, '#8a7a3e'); // oil-proof dado and its yellow line
    // roller door, half up: dusk in the yard
    box(-15.2, 5.6, 6.2, 7, '#24282a'); const sky = g.createLinearGradient(0, Y(3.2), 0, Y(0.4)); sky.addColorStop(0, '#5d5966'); sky.addColorStop(1, '#a8744a');
    g.fillStyle = sky; g.fillRect(X(-14.9), Y(3.1), 5.6 * U, 4 * U);
    box(-14.9, 1.5, 5.6, 3, '#26241f'); g.fillStyle = '#1b1a1a'; g.fillRect(X(-13.6), Y(2.15), 2.4 * U, 1.1 * U); g.fillRect(X(-13.2), Y(2.75), 1.5 * U, 0.8 * U); box(-13.0, 2.55, 0.5, 0.45, '#8d7f6a'); // a van that has been here since spring
    for (let i = 0; i < 9; i++) box(-14.9, 5.5 - i * 0.27, 5.6, 0.24, i % 2 ? '#5a625f' : '#4b5350');
    // tool board: every tool has its outline, and some have only that
    box(-4.2, 4.6, 6.6, 3.5, '#6a5233'); g.fillStyle = 'rgba(30,20,12,0.45)'; for (let x = -4.0; x < 2.3; x += 0.3) for (let y = 4.45; y > 1.2; y -= 0.3) { g.beginPath(); g.arc(X(x), Y(y), 1.4, 0, 7); g.fill(); }
    const tool = (x: number, y: number, draw: (fill: boolean) => void, here = true) => { g.save(); g.translate(X(x), Y(y)); g.strokeStyle = 'rgba(226,214,180,0.75)'; g.lineWidth = 2; draw(false); if (here) { g.fillStyle = '#2a2b2d'; g.translate(3, 2); draw(true); } g.restore(); };
    const spanner = (n: number) => (fill: boolean) => { g.beginPath(); g.arc(0, 0, n * 0.55, 0.9, Math.PI * 2 + 2.2); g.lineTo(-n * 0.2, n * 3); g.arc(0, n * 3.4, n * 0.5, -2, 5.1); g.closePath(); if (fill) g.fill(); else g.stroke(); };
    [16, 14, 12, 10, 8].forEach((n, i) => tool(-3.7 + i * 0.58, 4.1, spanner(n), i !== 2));
    const hammer = (fill: boolean) => { g.beginPath(); g.rect(-26, -8, 52, 18); g.rect(-5, 10, 10, 62); if (fill) g.fill(); else g.stroke(); };
    tool(-0.2, 4.1, hammer); tool(1.4, 4.1, hammer, false);
    const saw = (fill: boolean) => { g.beginPath(); g.moveTo(-50, 0); g.lineTo(46, -8); g.lineTo(46, 12); g.lineTo(-50, 26); g.closePath(); g.rect(48, -16, 30, 36); if (fill) g.fill(); else g.stroke(); };
    tool(0.3, 2.0, saw);
    g.fillStyle = 'rgba(226,214,180,0.85)'; g.font = `400 26px ${HAND_FONT}`; g.fillText('WHO has the 12?', X(-3.95), Y(1.85)); g.fillText('and my hammer', X(-3.95), Y(1.35));
    // the sign
    g.save(); g.translate(X(-0.9), Y(5.5)); g.rotate(-0.008); g.fillStyle = '#233a4a'; g.fillRect(-172, -26, 344, 50); g.strokeStyle = '#c9b88a'; g.lineWidth = 2.5; g.strokeRect(-166, -20, 332, 38);
    g.fillStyle = '#dccfa6'; g.font = `700 30px ${FONT}`; g.textAlign = 'center'; g.fillText('Knopf & Daughter', -34, 9); g.font = `500 20px ${FONT}`; g.fillText('repairs since 1961', 112, 7, 100); g.restore();
    // calendar
    box(4.6, 2.9, 1.0, 1.4, '#c9bfa4'); box(4.6, 2.9, 1.0, 0.6, '#7a6a4c'); g.fillStyle = '#3a332a'; for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) g.fillRect(X(4.7 + c * 0.14), Y(2.1 - r * 0.15), 3, 3);
    const lamp = g.createRadialGradient(X(4.6), Y(1.6), 10, X(4.6), Y(1.6), 11 * U);
    lamp.addColorStop(0, 'rgba(255,178,96,0.42)'); lamp.addColorStop(0.35, 'rgba(230,150,80,0.16)'); lamp.addColorStop(1, 'rgba(200,120,60,0)');
    g.globalCompositeOperation = 'screen'; g.fillStyle = lamp; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'multiply';
    const edge = g.createRadialGradient(X(1), Y(1.5), 6 * U, X(1), Y(1.5), 18 * U); edge.addColorStop(0, 'rgba(232,226,214,1)'); edge.addColorStop(1, 'rgba(62,60,66,1)');
    g.fillStyle = edge; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  }).texture;
}

/** The control lab: white boards, a rack that blinks, and far too many notes. */
function controlLabTexture() {
  const W = 2048, H = 640;
  return paint(W, H, (g) => {
    const U = W / 46, X = (x: number) => (x + 23) * U, Y = (y: number) => (6.2 - y) * U;
    const box = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(X(x), Y(y), w * U, h * U); };
    const line = (c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i]), Y(p[i + 1])); g.stroke(); };
    g.fillStyle = '#4d5659'; g.fillRect(0, 0, W, H);
    for (let x = -23; x < 23; x += 2.4) { box(x, 6.2, 0.05, 15, '#3f474a'); box(x + 0.05, 6.2, 0.03, 15, '#5a6467'); } // wall panels
    box(-23, 0.55, 46, 8, '#363d40'); box(-23, 0.6, 46, 0.07, '#7e8a3e');
    // cable tray along the ceiling
    box(-23, 6.0, 46, 0.32, '#2c3235'); ['#8a4a36', '#3f5f86', '#8f7f3c', '#24282a'].forEach((c, i) => line(c, 3, -23, 5.92 - i * 0.06, -9, 5.9 - i * 0.05, -4, 5.84 - i * 0.06, 23, 5.93 - i * 0.06));
    // switch cabinet with its door open
    box(-15.6, 5.3, 4.6, 7, '#6d7678'); box(-15.3, 5.0, 4.0, 6.4, '#23282a'); box(-10.9, 5.35, 0.3, 7, '#889294');
    for (let r = 0; r < 4; r++) { box(-15.1, 4.65 - r * 1.05, 3.6, 0.09, '#8d9698'); for (let k = 0; k < 7; k++) { const w = 0.34 + ((k * 7 + r * 3) % 3) * 0.05; box(-15.05 + k * 0.5, 4.95 - r * 1.05, w, 0.66, ['#59666b', '#b9b5a6', '#4a5a6a', '#6b6f5a'][(k * 5 + r) % 4]); if ((k + r) % 3 === 0) { g.fillStyle = (k + r) % 2 ? '#7fd38a' : '#e0b04a'; g.beginPath(); g.arc(X(-14.9 + k * 0.5), Y(4.8 - r * 1.05), 3, 0, 7); g.fill(); } } }
    // whiteboard: half a flow chart, and what became of it
    box(-5.2, 5.0, 8.2, 3.9, '#8c9496'); box(-5.05, 4.87, 7.9, 3.62, '#b6bab2'); const pen = '#31465c', red = '#93402f';
    g.font = `400 34px ${HAND_FONT}`; g.fillStyle = pen; g.textAlign = 'center';
    const step = (x: number, y: number, w: number, t: string) => { g.strokeStyle = pen; g.lineWidth = 3; g.strokeRect(X(x), Y(y), w * U, 0.62 * U); g.fillText(t, X(x + w / 2), Y(y - 0.44), w * U * 0.92); };
    step(-4.7, 4.5, 1.7, 'plan'); step(-2.3, 4.5, 1.7, 'build'); step(0.1, 4.5, 1.7, 'test'); line(pen, 3, -3.0, 4.2, -2.35, 4.2); line(pen, 3, -0.6, 4.2, 0.05, 4.2);
    line(red, 4, 0.95, 3.85, 0.95, 3.3, -3.9, 3.3, -3.9, 3.8); g.fillStyle = red; g.fillText('again?', X(-1.4), Y(3.4)); g.fillText('Friday!!', X(1.9), Y(2.1)); line(red, 3, 1.1, 1.95, 2.7, 2.0); g.fillStyle = pen; g.textAlign = 'left'; g.fillText('meetings today: 6', X(-4.7), Y(2.4)); g.fillText('work today: ?', X(-4.7), Y(1.75));
    // notes, breeding
    const notes = ['#c9b45a', '#a7b98a', '#c98f7e', '#8fa9bd'], words = ['call', 'ask Lena', 'why?', 'eggs', 'later', 'NOW', 'who?', 'milk'];
    for (let i = 0; i < 26; i++) { const x = 3.6 + (i % 7) * 0.72 + ((i * 13) % 5) * 0.06, y = 5.0 - Math.floor(i / 7) * 0.86 - ((i * 7) % 4) * 0.07; g.save(); g.translate(X(x), Y(y)); g.rotate((((i * 11) % 7) - 3) * 0.04); g.fillStyle = notes[(i * 3) % 4]; g.fillRect(0, 0, 0.6 * U, 0.58 * U); g.fillStyle = '#2f2b26'; g.font = `400 13px ${HAND_FONT}`; g.textAlign = 'center'; g.fillText(words[(i * 5) % 8], 0.3 * U, 0.36 * U, 0.55 * U); g.restore(); }
    // a clock-in terminal nobody has ever used right, and the sign
    g.save(); g.translate(X(-7.9), Y(4.4)); g.fillStyle = '#2b3a46'; g.fillRect(-58, -34, 116, 78); g.fillStyle = '#d6d2c0'; g.font = `700 21px ${FONT}`; g.textAlign = 'center'; g.fillText('Nordwind', 0, -6); g.font = `500 15px ${FONT}`; g.fillText('Automation', 0, 14); g.fillText('control lab', 0, 33); g.restore();
    const lamp = g.createRadialGradient(X(1), Y(5.8), 10, X(1), Y(5.8), 14 * U); lamp.addColorStop(0, 'rgba(214,228,220,0.3)'); lamp.addColorStop(0.5, 'rgba(180,205,205,0.1)'); lamp.addColorStop(1, 'rgba(120,150,160,0)');
    g.globalCompositeOperation = 'screen'; g.fillStyle = lamp; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'multiply'; const edge = g.createRadialGradient(X(0), Y(2.5), 6 * U, X(0), Y(2.5), 19 * U); edge.addColorStop(0, 'rgba(206,206,200,1)'); edge.addColorStop(1, 'rgba(58,62,72,1)');
    g.fillStyle = edge; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  }).texture;
}

/** What the ticket says about who asks and for when. */
export interface Place { id: string; place: string; setBy: string; due: string }

export class Room {
  private wall!: THREE.MeshBasicMaterial;
  private walls: Record<string, THREE.Texture> = {};
  private supplyNote!: THREE.Mesh;
  /** What the player has put on the wall and on the desk. */
  decor!: DecorView;
  private desk!: THREE.MeshPhongMaterial;
  private matId = 'green';
  readonly group = new THREE.Group();
  /** The drawers. In the factory they come along and everything else stays behind. */
  readonly rack = new THREE.Group();
  private scenery: THREE.Object3D[] = [];
  readonly bins: Bin[] = [];
  readonly ticket = new THREE.Group();
  private clockHands: THREE.Mesh[] = [];
  private ticketHot = false;
  private notebook = new THREE.Group();
  private notesHot = false;
  private noteLabel = paint(220, 144, () => {});
  private sheet = paint(436, 560, () => {});
  /** The breadboard, on the desk only for jobs that use it. */
  readonly board = boardModel();
  get clickable() { return !this.ticket.visible ? [] : this.board.visible ? [this.ticket, this.notebook, this.board] : [this.ticket, this.notebook]; }

  constructor(shadow: THREE.Texture) {
    this.buildShell(shadow);
    const before = this.group.children.length; this.buildRack(SLOTS); this.rack.add(...this.group.children.slice(before));
    this.buildSupply();
    this.buildLamp();
    this.buildClutter();
    this.buildClock();
    this.buildTicket();
    this.buildNotebook();
    this.buildTrinkets();
    this.board.visible = false;
    this.group.add(this.board);
    this.scenery = [...this.group.children].filter((o) => o !== this.board && o !== this.decor.group);
  }

  /** Fills the drawers, writes the ticket and sets out the breadboard for a job. */
  setJob(shelf: PartSpec[], title: string, stamp: string, place: Place, options: { board: boolean; blankLabels: boolean }) {
    const away = place.id === 'engineer';
    for (const o of this.scenery) o.visible = !away;
    this.decor.group.visible = !away;
    if (!away) this.wall.map = this.walls[place.id] ??= place.id === 'student' ? wallTexture() : place.id === 'intern' ? workshopTexture() : controlLabTexture();
    this.supplyNote.visible = place.id === 'student'; this.decor.setRoom(place.id);
    for (const b of this.bins.splice(0)) {
      b.group.removeFromParent();
      b.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name !== 'rim') { m.geometry.dispose(); (m.material as THREE.MeshLambertMaterial).map?.dispose(); } });
    }
    shelf.forEach((spec, i) => this.addBin(spec, (i - (shelf.length - 1) / 2) * SLOT, i, options.blankLabels));
    this.board.visible = options.board;
    this.drawTicket(title, stamp, place);
  }

  setMat(mat: { id: string; base: string; worn: string }) {
    if (mat.id === this.matId) return;
    this.matId = mat.id; this.desk.map?.dispose(); this.desk.map = deskTexture(mat);
  }
  /** Only for looks: a duck and a tin robot. */
  private buildTrinkets() {
    const duck = new Clay().ball([0, 0.3, 0], [0.42, 0.28, 0.34], PAINT.duck).ball([-0.34, 0.44, 0], [0.16, 0.13, 0.12], PAINT.duck, { blend: 0.1 }).ball([0.22, 0.68, 0], 0.23, PAINT.duck, { blend: 0.06 }).limb([0.4, 0.66, 0], [0.55, 0.64, 0], 0.075, 0.05, PAINT.beak, { blend: 0.02 }).ball([0.0, 0.36, 0.3], [0.22, 0.13, 0.07], PAINT.duck, { blend: 0.03 }).mesh(0.045);
    const eyes = new Sculpt().ball(0.035, PAINT.black, { p: [0.33, 0.76, 0.17] }).ball(0.035, PAINT.black, { p: [0.33, 0.76, -0.17] }).mesh({ rim: false });
    duck.add(eyes); duck.scale.setScalar(0.95);
    const s = new Sculpt().box(0.56, 0.62, 0.36, PAINT.tin, { p: [0, 0.72, 0] }, 0.05).box(0.44, 0.34, 0.32, PAINT.tin, { p: [0.02, 1.24, 0], r: [0, 0, 0.05] }, 0.04).box(0.3, 0.2, 0.02, PAINT.oxblood, { p: [0, 0.76, 0.185] }, 0.01).cyl(0.02, 0.02, 0.22, PAINT.steel, { p: [0.06, 1.5, 0], r: [0, 0, -0.2] }, 6).ball(0.05, PAINT.duck, { p: [0.09, 1.62, 0] });
    for (const x of [-1, 1]) s.box(0.17, 0.4, 0.2, PAINT.darkSteel, { p: [x * 0.15, 0.24, 0] }, 0.03).box(0.21, 0.1, 0.32, PAINT.oxblood, { p: [x * 0.15, 0.06, 0.04] }, 0.03).rod([[x * 0.3, 0.92, 0], [x * 0.44, 0.76, 0.06], [x * 0.42, 0.56, 0.16]], 0.05, PAINT.steel).cyl(0.055, 0.055, 0.04, PAINT.duck, { p: [x * 0.1 + 0.02, 1.28, 0.17], r: [1.57, 0, 0] }, 12).cyl(0.022, 0.022, 0.05, PAINT.black, { p: [x * 0.1 + 0.02, 1.28, 0.18], r: [1.57, 0, 0] }, 8);
    const robot = s.mesh();
    this.decor = new DecorView({ duck, robot }); this.group.add(this.decor.group);
  }

  private label(w: number, h: number, pos: [number, number, number], rot: [number, number, number], pw: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, opts = {}) {
    const ph = Math.round((pw * h) / w);
    const m = card(w, h, paint(pw, ph, (g) => draw(g, pw, ph)).texture, opts);
    m.position.set(...pos); m.rotation.set(...rot);
    this.group.add(m);
    return m;
  }

  private buildShell(shadow: THREE.Texture) {
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(DESK.maxX - DESK.minX, DESK.maxZ - DESK.minZ), (this.desk = deskMaterial(deskTexture(), shadow)));
    desk.rotation.x = -Math.PI / 2;
    desk.position.set((DESK.minX + DESK.maxX) / 2, 0, (DESK.minZ + DESK.maxZ) / 2);
    const wall = card(46, 14.4, (this.walls.student = wallTexture()), { unlit: true });
    this.wall = wall.material as THREE.MeshBasicMaterial;
    // The wall fades into the dark towards the ceiling, for when the view is wide enough to see over it.
    const dusk = card(46, 2.6, paint(4, 64, (c) => { const g = c.createLinearGradient(0, 64, 0, 0); g.addColorStop(0, 'rgba(20,22,26,0)'); g.addColorStop(0.85, 'rgba(20,22,26,1)'); c.fillStyle = g; c.fillRect(0, 0, 4, 64); }).texture, { unlit: true, transparent: true });
    dusk.position.set(0, 4.95, -10.98); dusk.renderOrder = 2; this.group.add(dusk);
    wall.position.set(0, -1, -11);
    desk.renderOrder = wall.renderOrder = 1; // drawn last, so hidden parts of them cost nothing
    this.group.add(desk, wall, new Sculpt()
      .box(19.8, 0.5, 0.3, PAINT.walnutDark, { p: [0, -0.24, DESK.minZ - 0.1] }, 0.08)
      .box(0.3, 0.5, 12.4, PAINT.walnutDark, { p: [DESK.minX - 0.1, -0.24, 0.5] }, 0.08).box(0.3, 0.5, 12.4, PAINT.walnutDark, { p: [DESK.maxX + 0.1, -0.24, 0.5] }, 0.08)
      .mesh({ shadow: false, rim: false }));
  }

  private buildRack(count: number) {
    const s = new Sculpt(), half = (count * 1.66) / 2 + 0.2;
    s.box(half * 2, 1.7, 0.12, PAINT.rackGreen, { p: [0, 0.95, -4.8], r: [-0.05, 0, 0.008] }, 0.03)
      .box(half * 2 + 0.1, 0.14, 1.6, PAINT.rackGreen, { p: [0, 0.2, -3.95], r: [0.02, 0, -0.004] }, 0.03)
      .box(half * 2 + 0.1, 0.16, 0.1, PAINT.rackGreen, { p: [0, 0.2, -3.13], r: [0, 0, -0.004] }, 0.03);
    for (const side of [-1, 1]) {
      s.box(0.12, 2.0, 1.75, PAINT.rackGreen, { p: [side * (half + 0.06), 0.72, -4.05], r: [0, 0, side * -0.03] }, 0.03);
      for (const z of [-4.6, -3.5]) s.screw(side * (half + 0.14), 0.9, z, [0, 0, side * -1.57], 0.09);
      for (const x of [half - 0.4, 0.5]) s.screw(side * x, 1.6, -4.71, [1.52, 0, 0], 0.08);
    }
    this.group.add(s.mesh({ rim: false }));
    this.label(1.9, 0.34, [-2.6, 1.55, -4.7], [-0.05, 0, 0.01], 380, (g, w, h) => {
      g.fillStyle = PRINT.card; g.fillRect(0, 0, w, h); g.fillStyle = PRINT.ink; g.font = `600 42px ${FONT}`; g.textAlign = 'center'; g.fillText('Loose components', w / 2, 49); age(g);
    });
    this.label(2.1, 0.42, [2.4, 1.5, -4.7], [-0.05, 0, -0.03], 420, (g, w, h) => {
      g.fillStyle = PRINT.sticky; g.fillRect(0, 0, w, h); g.fillStyle = PRINT.ink; g.font = `400 36px ${HAND_FONT}`; g.textAlign = 'center'; g.fillText('put them back in the RIGHT bin', w / 2, 53, w - 24); age(g);
    });
  }

  /** Bench supply: scenery until a later job needs it. */
  private buildSupply() {
    const at: [number, number, number] = [-7.55, 0, -3.6], turn = 0.24;
    const box = new THREE.Group();
    const s = new Sculpt()
      .box(2.9, 1.75, 1.7, PAINT.hammertone, { p: [0, 1.0, 0], r: [0, 0, 0.014] }, 0.07)
      .box(2.7, 1.52, 0.06, PAINT.putty, { p: [0, 1.0, 0.86], r: [0, 0, 0.014] }, 0.02)
      .rod([[-0.9, 1.9, 0], [-0.8, 2.15, 0], [0.8, 2.17, 0], [0.9, 1.92, 0]], 0.07, PAINT.black);
    for (const x of [-1.2, 1.2]) for (const z of [-0.6, 0.6]) s.cyl(0.13, 0.15, 0.13, PAINT.rubber, { p: [x, 0.07, z] });
    for (const x of [-1.24, 1.24]) for (const y of [0.38, 1.62]) s.screw(x, y, 0.89, [Math.PI / 2, 0, 0], 0.07);
    for (let i = 0; i < 8; i++) s.box(0.03, 0.07, 1.05, PAINT.black, { p: [1.46, 0.65 + i * 0.12, 0] }, 0.01);
    const knob = (x: number, y: number, r: number) => s.lathe([[0, 0.24], [r * 0.8, 0.24], [r, 0.18], [r, 0.03], [r * 1.25, 0]], PAINT.black, { p: [x, y, 0.89], r: [Math.PI / 2, 0, 0] }, 14).box(0.03, r * 0.9, 0.02, PAINT.ivory, { p: [x + 0.03, y + r * 0.4, 1.135], r: [0, 0, -0.3] }, 0.005);
    knob(0.45, 1.25, 0.2); knob(0.98, 1.25, 0.2);
    [[0.3, 0x8a2a22], [0.72, 0x1e1d1f], [1.1, 0x2f5a3c]].forEach(([x, colour]) => s.lathe([[0, 0.26], [0.09, 0.26], [0.12, 0.2], [0.12, 0.08], [0.08, 0]], { colour, surface: 'plastic' }, { p: [x, 0.6, 0.89], r: [Math.PI / 2, 0, 0] }, 12));
    s.box(1.32, 0.95, 0.07, PAINT.black, { p: [-0.6, 1.15, 0.88] }, 0.03);
    box.add(s.mesh({ rim: false }));
    const dial = card(1.18, 0.82, paint(236, 164, (g) => {
      g.fillStyle = '#b9ad8c'; g.fillRect(0, 0, 236, 164); g.strokeStyle = g.fillStyle = PRINT.ink; g.lineWidth = 2;
      g.beginPath(); g.arc(118, 168, 112, 3.9, 5.52); g.stroke();
      for (let i = 0; i <= 10; i++) { const a = 3.9 + i * 0.162, r = i % 5 ? 122 : 130; g.beginPath(); g.moveTo(118 + Math.cos(a) * 112, 168 + Math.sin(a) * 112); g.lineTo(118 + Math.cos(a) * r, 168 + Math.sin(a) * r); g.stroke(); }
      g.lineWidth = 3; g.beginPath(); g.moveTo(118, 168); g.lineTo(118 + Math.cos(3.94) * 116, 168 + Math.sin(3.94) * 116); g.stroke();
      g.font = `600 24px ${FONT}`; g.textAlign = 'center'; g.fillText('V', 118, 112); age(g, 2);
    }).texture);
    dial.position.set(-0.6, 1.17, 0.921); box.add(dial);
    const note = card(1.02, 0.78, paint(204, 156, (g) => {
      g.fillStyle = PRINT.sticky; g.fillRect(0, 0, 204, 156); g.fillStyle = PRINT.ink; g.textAlign = 'center';
      g.font = `400 46px ${HAND_FONT}`; g.fillText('Not yet.', 102, 62); g.font = `400 34px ${HAND_FONT}`; g.fillText('I will notice.  W.', 102, 112, 184); age(g);
    }).texture);
    note.position.set(-0.55, 0.52, 0.94); note.rotation.set(-0.1, 0, 0.07); box.add(note); this.supplyNote = note;
    box.position.set(...at); box.rotation.y = turn;
    this.group.add(box);
  }

  private buildLamp() {
    const s = new Sculpt();
    // weighted base, two sprung arms, enamel shade
    s.lathe([[0, 0.24], [0.2, 0.24], [0.62, 0.16], [0.7, 0.08], [0.7, 0]], PAINT.lampGreen, { p: [8.75, 0, -5.0] }, 26)
      .cyl(0.07, 0.09, 0.35, PAINT.steel, { p: [8.75, 0.4, -5.0] })
      .rod([[8.75, 0.5, -5.0], [8.95, 3.35, -5.35]], 0.05, PAINT.steel).rod([[8.55, 0.55, -5.0], [8.75, 3.35, -5.35]], 0.05, PAINT.steel)
      .rod([[8.85, 3.35, -5.35], [5.0, 4.32, -5.2]], 0.05, PAINT.steel).rod([[8.85, 3.12, -5.35], [5.0, 4.09, -5.2]], 0.05, PAINT.steel)
      .cyl(0.17, 0.17, 0.3, PAINT.darkSteel, { p: [8.85, 3.3, -5.35], r: [1.57, 0, 0] }).screw(8.85, 3.3, -5.17, [1.57, 0, 0], 0.11)
      .cyl(0.13, 0.13, 0.28, PAINT.darkSteel, { p: [4.95, 4.2, -5.2], r: [1.57, 0, 0] });
    for (let i = 0; i < 13; i++) s.ring(0.075, 0.016, PAINT.darkSteel, { p: [8.9 + i * 0.012, 1.2 + i * 0.075, -5.08 - i * 0.012], r: [1.57, 0, 0] }, 8);
    const tilt: [number, number, number] = [0.52, 0, -0.42];
    s.lathe([[0.1, 1.05], [0.26, 1.02], [0.3, 0.72], [0.42, 0.55], [0.78, 0.06], [0.82, 0], [0.76, 0.02], [0.38, 0.5], [0.24, 0.62]], PAINT.lampGreen, { p: [4.45, 3.5, -5.0], r: tilt }, 28);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; s.box(0.05, 0.18, 0.02, PAINT.black, { p: [4.45 + 0.42 + Math.cos(a) * 0.29, 4.26, -4.58 + Math.sin(a) * 0.29], r: [0.52, -a, -0.42] }, 0.005); }
    this.group.add(s.mesh({ shadow: false, rim: false }));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2ae }));
    bulb.position.set(4.46, 3.62, -4.92);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      color: LIGHT.lampColour, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
      map: paint(128, 128, (g) => { const d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.2, 'rgba(255,255,255,0.4)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); }).texture,
    }));
    halo.position.set(4.46, 3.45, -4.6); halo.scale.setScalar(4.2);
    this.group.add(bulb, halo);
  }

  private buildClutter() {
    const s = new Sculpt();
    // chipped mug doing duty as a pen pot
    s.lathe([[0, 0.06], [0.4, 0.06], [0.44, 0.94], [0.5, 0.96], [0.5, 0.9], [0.46, 0.05], [0.43, 0]], PAINT.mug, { p: [-9.1, 0, -1.0] }).ring(0.24, 0.055, PAINT.mug, { p: [-8.62, 0.5, -0.92], r: [0, -0.2, 0], s: [0.8, 1.15, 1] })
      .cyl(0.05, 0.05, 1.5, PAINT.pencil, { p: [-9.25, 1.0, -1.05], r: [0.1, 0, 0.2] }, 6).cyl(0.045, 0.045, 1.4, PAINT.black, { p: [-8.98, 1.0, -0.95], r: [-0.08, 0, -0.16] }, 8).cyl(0.04, 0.04, 1.7, PAINT.steel, { p: [-9.1, 1.05, -1.15], r: [-0.05, 0, 0.05] }, 8)
      .box(0.34, 0.34, 0.03, PAINT.steel, { p: [-9.06, 1.85, -1.19], r: [-0.05, 0, 0.6] }, 0.01);
    // dark shapes on a shelf at the back of the room
    s.box(7.5, 0.14, 1.2, PAINT.walnutDark, { p: [11.5, 1.7, -10.3] }).box(1.8, 1.3, 1.0, PAINT.hammertone, { p: [9.6, 2.45, -10.3] }).box(1.3, 0.9, 0.9, PAINT.navy, { p: [11.5, 2.25, -10.3], r: [0, 0.1, 0] }).box(1.5, 0.4, 0.9, PAINT.putty, { p: [11.45, 2.92, -10.3] });
    for (let i = 0; i < 5; i++) s.box(0.24, 1.2 + (i % 3) * 0.14, 0.8, i % 2 ? PAINT.oxblood : PAINT.book, { p: [13.0 + i * 0.27, 2.4 + (i % 3) * 0.07, -10.3], r: [0, 0, i === 4 ? -0.12 : 0] });
    this.group.add(s.mesh({ rim: false }));
    // oscilloscope left on overnight
    this.label(0.8, 0.7, [9.35, 2.55, -9.78], [0, 0, 0], 96, (g, w, h) => {
      g.fillStyle = '#0c1a14'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4f9a6c'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < w; x++) g.lineTo(x, h / 2 + Math.sin(x * 0.16) * 20); g.stroke();
    }, { unlit: true });
  }

  private buildClock() {
    const face = card(1.6, 1.6, paint(224, 224, (g) => {
      const disc = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(112, 112, r, 0, 7); g.fill(); };
      disc(110, '#141413'); disc(100, '#45463f'); disc(94, '#857b61');
      g.strokeStyle = PRINT.ink;
      for (let i = 0; i < 60; i++) { const a = (i * Math.PI) / 30, r = i % 5 ? 84 : 74; g.lineWidth = i % 5 ? 1.5 : 5; g.beginPath(); g.moveTo(112 + Math.cos(a) * 90, 112 + Math.sin(a) * 90); g.lineTo(112 + Math.cos(a) * r, 112 + Math.sin(a) * r); g.stroke(); }
      age(g, 2);
    }).texture, { transparent: true, unlit: true });
    face.position.set(3.85, 4.35, -10.8); face.rotation.z = -0.04;
    this.group.add(face);
    for (const [len, w] of [[0.36, 0.075], [0.56, 0.05]]) {
      const hand = new THREE.Mesh(new THREE.PlaneGeometry(w, len).translate(0, len / 2 - 0.06, 0), new THREE.MeshBasicMaterial({ color: 0x1a1816 }));
      hand.position.set(3.85, 4.35, -10.75);
      this.group.add(hand);
      this.clockHands.push(hand);
    }
  }

  private addBin(spec: PartSpec, x: number, i: number, blank: boolean) {
    const group = new THREE.Group();
    const s = new Sculpt(), m = PAINT.binGrey;
    s.box(1.4, 0.07, 1.4, m, { p: [0, 0.05, 0] }, 0.02).box(1.42, 0.92, 0.06, m, { p: [0, 0.48, -0.68] }, 0.02)
      .box(0.06, 0.74, 1.38, m, { p: [-0.69, 0.38, 0] }, 0.02).box(0.06, 0.74, 1.38, m, { p: [0.69, 0.38, 0] }, 0.02)
      .box(1.44, 0.56, 0.06, m, { p: [0, 0.3, 0.69], r: [-0.14, 0, 0] }, 0.02)
      .cyl(0.045, 0.045, 1.46, m, { p: [0, 0.585, 0.655], r: [0, 0, Math.PI / 2] }, 8) // rolled lip
      .cyl(0.04, 0.04, 1.42, m, { p: [-0.69, 0.76, 0], r: [Math.PI / 2, 0, 0] }, 8).cyl(0.04, 0.04, 1.42, m, { p: [0.69, 0.76, 0], r: [Math.PI / 2, 0, 0] }, 8)
      .box(1.26, 0.05, 0.05, PAINT.steel, { p: [0, 0.07, 0.775], r: [-0.14, 0, 0] }, 0.01).box(0.05, 0.42, 0.05, PAINT.steel, { p: [-0.62, 0.27, 0.755], r: [-0.14, 0, 0] }, 0.01).box(0.05, 0.42, 0.05, PAINT.steel, { p: [0.62, 0.27, 0.755], r: [-0.14, 0, 0] }, 0.01);
    group.add(s.mesh());
    const isLed = spec.kind === 'led', bulky = FOOTPRINT[spec.kind] > 1.1 || spec.kind === 'battery9v' || spec.kind === 'weight' || (spec.kind === 'gear' && spec.teeth > 20);
    Sculpt.detail = 0.45;
    for (let k = 0; k < (bulky ? 1 : 3); k++) {
      // Only the body: no glow, no contact smudge.
      const { body } = new PartView(spec);
      body.scale.setScalar(isLed ? 0.62 : 0.46);
      body.position.set((k - 1) * 0.36 + (isLed ? 0.03 : 0), isLed ? 0.08 : 0.26 + k * 0.1, (k % 2) * 0.28 - 0.18);
      body.rotation.set(0.35, isLed ? 0.4 * k : 0.9 + k * 0.5, isLed ? 0.2 * (k - 1) : 0.12);
      if (bulky) { body.scale.setScalar(0.56); body.position.set(0, 0.1, -0.1); body.rotation.set(spec.kind === 'switch' ? 0.5 : 0.12, -0.25, 0.05); }
      if (spec.kind === 'gear') { body.scale.setScalar(spec.teeth > 40 ? 0.55 : spec.teeth > 20 ? 0.9 : spec.teeth > 10 ? 0.95 : 1.3); if (bulky) body.position.set(0, spec.teeth > 40 ? 0.12 : 0.2, -0.15); }
      if (spec.kind === 'weight') { body.scale.setScalar(spec.kg > 10 ? 0.95 : 1.1); body.position.set(0, 0.2, -0.1); }
      if (spec.kind === 'motor') { body.scale.setScalar(0.4); body.position.set(0, 0.15, -0.1); }
      if (spec.kind === 'transistor') body.scale.setScalar(0.55);
      body.traverse((o) => o.layers.set(0));
      group.add(body);
    }
    Sculpt.detail = 1;
    const label = card(1.2, 0.4, paint(264, 88, (g) => {
      g.fillStyle = PRINT.card; g.fillRect(0, 0, 264, 88);
      g.strokeStyle = 'rgba(140,58,44,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 72); g.lineTo(264, 72); g.stroke();
      g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${spec.kind === 'resistor' || spec.kind === 'fuse' ? 60 : bulky ? 44 : 48}px ${FONT}`;
      if (blank && spec.kind === 'resistor') { // somebody soaked the label off
        g.fillStyle = 'rgba(70,84,110,0.16)'; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(40 + k * 48, 42, 40, 20 + (k % 3) * 8, 0, 0, 7); g.fill(); }
      } else g.fillText(spec.kind === 'resistor' ? ohmsText(spec.ohms) : shortName(spec), 132, 40, 240);
      age(g);
    }).texture);
    label.position.set(0, 0.29, 0.768); label.rotation.x = -0.14;
    group.add(label);
    group.position.set(x, 0.32, -3.75);
    group.rotation.set(0.14, (i % 2 ? 1 : -1) * 0.025, (i % 3 - 1) * 0.008);
    group.traverse((o) => { o.userData.bin = i; });
    this.bins.push({ spec, group, lift: 0, hot: false });
    this.rack.add(group);
  }

  /** Hard-backed lab notebook with a pencil on it. Click it to write. */
  private buildNotebook() {
    this.notebook.add(new Sculpt()
      .box(2.0, 0.05, 2.6, PAINT.book, { p: [-7.35, 0.04, 3.8], r: [0, 0.2, 0] }, 0.015).box(1.92, 0.2, 2.5, PAINT.paper, { p: [-7.33, 0.15, 3.8], r: [0, 0.2, 0] }, 0.02).box(2.0, 0.05, 2.6, PAINT.book, { p: [-7.35, 0.27, 3.8], r: [0, 0.2, 0.01] }, 0.015)
      .box(0.34, 0.054, 2.61, PAINT.oxblood, { p: [-8.17, 0.271, 3.97], r: [0, 0.2, 0.01] }, 0.015)
      .cyl(0.055, 0.055, 1.6, PAINT.pencil, { p: [-7.05, 0.35, 3.55], r: [Math.PI / 2, 0, -0.75] }, 6).cyl(0.004, 0.055, 0.2, PAINT.rawWood, { p: [-6.44, 0.35, 2.89], r: [-Math.PI / 2, 0, -0.75] }, 6).cyl(0.058, 0.058, 0.14, PAINT.steel, { p: [-7.63, 0.35, 4.17], r: [Math.PI / 2, 0, -0.75] }, 8)
      .mesh());
    const label = card(1.1, 0.72, this.noteLabel.texture);
    label.position.set(-7.28, 0.302, 4.1); label.rotation.set(-Math.PI / 2, 0, 0.2);
    this.notebook.add(label);
    this.notebook.traverse((o) => { o.userData.notes = true; });
    this.group.add(this.notebook);
    this.showNotes('');
  }

  /** Puts the first written line on the notebook's cover. */
  showNotes(text: string) {
    const { g, canvas, texture } = this.noteLabel, w = canvas.width, h = canvas.height;
    const first = text.split('\n').map((l) => l.trim()).find(Boolean) ?? 'blank, for now';
    g.fillStyle = PRINT.card; g.fillRect(0, 0, w, h); g.strokeStyle = PRINT.faded; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = PRINT.ink; g.textAlign = 'center';
    g.font = `600 27px ${FONT}`; g.fillText('Laboratory notes', w / 2, 50);
    g.font = `400 34px ${HAND_FONT}`; g.fillText(first.length > 20 ? `${first.slice(0, 19)}…` : first, w / 2, 100, w - 24);
    age(g); texture.needsUpdate = true;
  }

  private drawTicket(title: string, stamp: string, place: Place) {
    const { g, texture } = this.sheet;
    g.fillStyle = PRINT.card; g.fillRect(0, 0, 436, 560); g.textAlign = 'left';
    g.fillStyle = PRINT.ink; g.font = `700 46px ${FONT}`; g.fillText('Job ticket', 30, 72);
    g.font = `500 20px ${FONT}`; g.fillStyle = PRINT.faded; g.fillText(place.place, 30, 102);
    g.strokeStyle = PRINT.ink; g.lineWidth = 2.5; g.beginPath(); g.moveTo(30, 118); g.lineTo(406, 118); g.stroke();
    const row = (y: number, name: string, value: string) => { g.font = `500 20px ${FONT}`; g.fillStyle = PRINT.faded; g.fillText(name, 30, y); g.font = `400 42px ${HAND_FONT}`; g.fillStyle = '#27324a'; g.fillText(value, 122, y + 4, 284); g.strokeStyle = 'rgba(60,52,40,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(118, y + 12); g.lineTo(406, y + 12); g.stroke(); };
    row(166, 'Task', title); row(220, 'Set by', place.setBy); row(274, 'Due', place.due);
    g.strokeStyle = 'rgba(39,50,74,0.55)'; g.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) { g.beginPath(); for (let x = 32; x < 392 - (i % 3) * 70; x += 7) g.lineTo(x, 330 + i * 34 + Math.sin(x * 1.7 + i) * 4 * (x % 5 ? 1 : 0.2)); g.stroke(); }
    g.save(); g.translate(300, 500); g.rotate(-0.16); g.strokeStyle = g.fillStyle = PRINT.stamp; g.globalAlpha = 0.75; g.lineWidth = 4; g.strokeRect(-88, -31, 176, 58); g.font = `700 34px ${FONT}`; g.textAlign = 'center'; g.fillText(stamp, 0, 10); g.restore();
    g.fillStyle = PRINT.faded; g.font = `600 22px ${FONT}`; g.fillText('Click to read', 30, 528); age(g, 2);
    texture.needsUpdate = true;
  }

  private buildTicket() {
    this.ticket.add(new Sculpt()
      .box(2.45, 0.09, 3.3, PAINT.card, { p: [0, 0.055, 0] }, 0.03)
      .box(0.95, 0.05, 0.34, PAINT.steel, { p: [0, 0.14, -1.46] }, 0.015).cyl(0.07, 0.07, 0.9, PAINT.steel, { p: [0, 0.2, -1.52], r: [0, 0, Math.PI / 2] }).box(0.6, 0.03, 0.4, PAINT.steel, { p: [0, 0.23, -1.62], r: [0.35, 0, 0] }, 0.01)
      .mesh());
    const sheet = card(2.18, 2.8, this.sheet.texture);
    sheet.rotation.set(-Math.PI / 2, 0, -0.012); sheet.position.set(0, 0.112, 0.12);
    this.ticket.add(sheet);
    this.ticket.position.set(-6.75, 0, 0.6);
    this.ticket.rotation.y = 0.13;
    this.ticket.traverse((o) => { o.userData.ticket = true; });
    this.group.add(this.ticket);
  }

  hover(bin: number | null, ticket: boolean, notes: boolean) {
    if (notes !== this.notesHot) { this.notesHot = notes; setHot(this.notebook, notes); }
    this.bins.forEach((b, i) => { if (b.hot !== (i === bin)) { b.hot = i === bin; setHot(b.group, b.hot); } });
    if (ticket !== this.ticketHot) { this.ticketHot = ticket; setHot(this.ticket, ticket); }
  }

  update(dt: number) {
    for (const b of this.bins) {
      b.lift = ease(b.lift, b.hot ? 0.13 : 0, 16, dt);
      b.group.position.y = 0.32 + b.lift;
    }
    this.ticket.position.y = ease(this.ticket.position.y, this.ticketHot ? 0.1 : 0, 16, dt);
    this.notebook.position.y = ease(this.notebook.position.y, this.notesHot ? 0.1 : 0, 16, dt);
    const now = new Date();
    this.clockHands[0].rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6) - 0.04;
    this.clockHands[1].rotation.z = -now.getMinutes() * (Math.PI / 30) - 0.04;
  }
}
