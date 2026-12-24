import * as THREE from 'three';
import { BOARD, ROWS, holeAt } from '../sim/board';
import { FONT, PAINT, SIGNAL } from './look';
import { Sculpt, age, card, paint } from './sculpt';

const W = BOARD.halfW * 2, D = BOARD.halfD * 2, U = 160; // pixels per desk unit

/** The breadboard: one bevelled block and one painted top. The holes are paint, so 238 of them cost nothing. */
export function boardModel(): THREE.Group {
  const group = new THREE.Group();
  group.add(new Sculpt()
    .box(W, BOARD.top - 0.02, D, PAINT.ivory, { p: [0, (BOARD.top - 0.02) / 2, 0] }, 0.05)
    .box(0.24, 0.16, 0.5, PAINT.ivory, { p: [-W / 2 - 0.08, 0.13, -1.2] }, 0.03).box(0.24, 0.16, 0.5, PAINT.ivory, { p: [-W / 2 - 0.08, 0.13, 1.2] }, 0.03) // lugs that join boards together
    .mesh({ rim: false }));
  const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
  const top = card(W - 0.06, D - 0.06, paint(Math.round((W - 0.06) * U), Math.round((D - 0.06) * U), (g) => {
    const w = g.canvas.width, h = g.canvas.height;
    const at = (hole: string) => { const p = holeAt(hole); return { x: (p.x - BOARD.x) * U + w / 2, y: (p.z - BOARD.z) * U + h / 2 }; };
    g.fillStyle = '#bdb296'; g.fillRect(0, 0, w, h);
    // the gap down the middle, and the seams where the rails clip on
    const gap = (at('bb.f1').y + at('bb.e1').y) / 2;
    const cut = g.createLinearGradient(0, gap - 17, 0, gap + 17); cut.addColorStop(0, '#5d5644'); cut.addColorStop(0.35, '#7d745d'); cut.addColorStop(1, '#a69b7f');
    g.fillStyle = cut; g.fillRect(10, gap - 17, w - 20, 34);
    g.strokeStyle = 'rgba(60,52,36,0.5)'; g.lineWidth = 3;
    for (const [p, q] of [['T-1', 'j1'], ['a1', 'B+1']]) { const y = (at(`bb.${p}`).y + at(`bb.${q}`).y) / 2; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // rails: a line and a sign, so colour is never the only clue
    g.lineWidth = 5; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const rail of ['T+', 'T-', 'B+', 'B-']) {
      const plus = rail[1] === '+', y = at(`bb.${rail}1`).y, edge = y + (plus ? -24 : 24);
      g.strokeStyle = g.fillStyle = plus ? hex(SIGNAL.wire.red) : hex(SIGNAL.wire.blue);
      g.beginPath(); g.moveTo(52, edge); g.lineTo(w - 52, edge); g.stroke();
      g.font = `700 46px ${FONT}`; for (const x of [28, w - 28]) g.fillText(plus ? '+' : '−', x, y);
    }
    g.fillStyle = '#5b523e';
    for (const row of ROWS) if (row.length === 1) { g.font = `600 30px ${FONT}`; for (const x of [28, w - 28]) g.fillText(row, x, at(`bb.${row}1`).y); }
    g.font = `600 25px ${FONT}`;
    for (let c = 1; c <= BOARD.cols; c++) for (const y of [at('bb.j1').y - 31, at('bb.a1').y + 31]) g.fillText(String(c), at(`bb.j${c}`).x, y);
    for (const row of ROWS) for (let c = 1; c <= BOARD.cols; c++) {
      const { x, y } = at(`bb.${row}${c}`);
      g.fillStyle = 'rgba(250,244,224,0.55)'; g.fillRect(x - 10, y - 8, 21, 21);
      g.fillStyle = '#8d8369'; g.fillRect(x - 11, y - 11, 21, 21);
      g.fillStyle = '#1c1812'; g.fillRect(x - 7, y - 7, 14, 14);
    }
    age(g, 1.2);
  }).texture);
  top.rotation.x = -Math.PI / 2; top.position.y = BOARD.top - 0.015;
  group.add(top);
  group.position.set(BOARD.x, 0, BOARD.z);
  group.traverse((o) => { o.userData.board = true; });
  return group;
}
