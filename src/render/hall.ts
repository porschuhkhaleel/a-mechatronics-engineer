import * as THREE from 'three';
import { AIR_PLATE, FLOOR, PLATE, WALL, type Bounds } from '../content/viewpoints';
import { FONT, HAND_FONT, PAINT, PRINT, deskMaterial, solid, type Finish } from './look';
import { jarShape } from './plantViews';
import { Sculpt, age, card, dress, paint } from './sculpt';

export const LONG = { from: -30, to: 66, high: -19 };
const INSIDE: Finish = { colour: 0x59625f, surface: 'paint' }, PIPE: Finish = { colour: 0x7a7f7c, surface: 'metal' };

/** Brick, dusk behind dirty glass, and light only where somebody still works. */
function wallTexture() {
  const W = 2048, w = LONG.to - LONG.from, U = W / w, H = Math.round((FLOOR - LONG.high) * U);
  return paint(W, H, (g) => {
    const X = (x: number) => (x - LONG.from) * U, Z = (z: number) => (z - LONG.high) * U;
    let seed = 5; const rnd = (a = 0, b = 1) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
    const box = (x: number, z: number, wide: number, tall: number, c: string) => { g.fillStyle = c; g.fillRect(X(x), Z(z), wide * U, tall * U); };
    g.fillStyle = '#39352f'; g.fillRect(0, 0, W, H);
    for (let y = 0, row = 0; y < H; y += 9, row++) for (let x = -(row % 2) * 13; x < W; x += 26) { g.fillStyle = `rgba(${rnd() > 0.5 ? '122,88,66' : '20,18,18'},${rnd(0.04, 0.17)})`; g.fillRect(x + 1, y + 1, 24, 7); }
    box(LONG.from, 4.4, w, 8, '#2c3a36'); box(LONG.from, 4.2, w, 0.2, '#8a7a3e'); // green up to the shoulder, once washable
    // tall windows on the yard
    for (const x of [-24, 10.5, 24.5, 50]) {
      const sky = g.createLinearGradient(0, Z(-19), 0, Z(-7)); sky.addColorStop(0, '#223044'); sky.addColorStop(0.7, '#5a5666'); sky.addColorStop(1, '#96694c');
      box(x - 0.4, -19, 9.8, 12.4, '#1f201e'); g.fillStyle = sky; g.fillRect(X(x), Z(-19), 9 * U, 12 * U);
      g.fillStyle = '#1b1f26'; let at = 0; while (at < 8.6) { const b = rnd(0.7, 1.7), t = rnd(1, 3.2); g.fillRect(X(x + at), Z(-7 - t), Math.min(b, 9 - at) * U, t * U); at += b; }
      for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(236,186,110,0.75)'; g.fillRect(X(x + rnd(0.3, 8.6)), Z(rnd(-8.6, -7.3)), 2, 3); }
      for (let i = 1; i < 6; i++) box(x + i * 1.5 - 0.06, -19, 0.12, 12, '#232522'); for (let i = 1; i < 6; i++) box(x, -19 + i * 2, 9, 0.12, '#232522');
      for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '190,170,130' : '10,12,14'},${rnd(0.04, 0.14)})`; g.fillRect(X(x + Math.floor(rnd(0, 6)) * 1.5), Z(-19 + Math.floor(rnd(0, 6)) * 2), 1.5 * U, 2 * U); }
    }
    // damp, soot, and brine that got away
    for (let i = 0; i < 70; i++) { const x = rnd(0, W), y = rnd(0, H), r = rnd(20, 130), b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, rnd() > 0.55 ? 'rgba(120,112,88,0.08)' : 'rgba(8,8,8,0.16)'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(x - r, y - r, r * 2, r * 2); }
    // soft shadows of what stands in front of it
    for (const [x, z, a, b] of [[-1, 1.5, 12, 9.5], [17, 7, 5, 4.5], [27, 5, 8, 4.6], [37.4, 2, 5, 7], [44, 2, 4, 8]]) {
      g.save(); g.translate(X(x), Z(z)); g.scale(a * U, b * U); const d = g.createRadialGradient(0, 0, 0.35, 0, 0, 1); d.addColorStop(0, 'rgba(4,4,5,0.7)'); d.addColorStop(1, 'rgba(4,4,5,0)'); g.fillStyle = d; g.fillRect(-1, -1, 2, 2); g.restore();
    }
    g.globalCompositeOperation = 'screen';
    for (const [x, r, c] of [[-1.5, 15, '255,190,116'], [22, 17, '255,196,130'], [41, 13, '255,190,120']] as const) { const l = g.createRadialGradient(X(x), Z(-12), 6, X(x), Z(-7), r * U); l.addColorStop(0, `rgba(${c},0.42)`); l.addColorStop(0.5, `rgba(${c},0.13)`); l.addColorStop(1, `rgba(${c},0)`); g.fillStyle = l; g.fillRect(0, 0, W, H); }
    g.globalCompositeOperation = 'multiply';
    const far = g.createLinearGradient(0, 0, W, 0); for (const [at, c] of [[0, '#23252c'], [0.16, '#6a6764'], [0.3, '#e8e0d2'], [0.62, '#e8e0d2'], [0.84, '#8d8882'], [1, '#26282e']] as const) far.addColorStop(at, c); g.fillStyle = far; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
  }).texture;
}

function floorTexture(deep: number) {
  const W = 2048, w = LONG.to - LONG.from, U = W / w, H = Math.round(deep * U);
  return paint(W, H, (g) => {
    g.fillStyle = '#3d3c39'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '120,114,100' : '12,12,12'},${Math.random() * 0.12})`; g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 60, 1 + Math.random() * 6); }
    g.fillStyle = 'rgba(196,152,46,0.75)'; g.fillRect(0, 7.2 * U, W, 0.45 * U); // stand behind this line. Nobody does.
    for (let i = 0; i < 240; i++) { g.fillStyle = 'rgba(50,48,44,0.6)'; g.fillRect(Math.random() * W, (7.15 + Math.random() * 0.5) * U, Math.random() * 14, 2); }
    const dark = g.createLinearGradient(0, 0, 0, H); dark.addColorStop(0, 'rgba(6,6,8,0.75)'); dark.addColorStop(0.28, 'rgba(6,6,8,0.1)'); dark.addColorStop(1, 'rgba(6,6,8,0.55)'); g.fillStyle = dark; g.fillRect(0, 0, W, H);
  }).texture;
}

/** A zinc plate that has been drilled more often than planned. */
function plateTexture(b: Bounds, rails: number[], notes: [string, number, number, number][]) {
  const U = 92, w = Math.round((b.maxX - b.minX) * U), h = Math.round((b.maxZ - b.minZ) * U);
  return paint(w, h, (g) => {
    const X = (x: number) => (x - b.minX) * U, Z = (z: number) => (z - b.minZ) * U;
    g.fillStyle = '#7d827d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 120; const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, Math.random() > 0.5 ? 'rgba(200,204,190,0.07)' : 'rgba(40,40,36,0.08)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = 'rgba(28,30,30,0.6)'; for (let x = 0.5; x < b.maxX - b.minX; x += 1.15) for (let z = 0.5; z < b.maxZ - b.minZ; z += 1.15) { g.beginPath(); g.arc(x * U, z * U, 4, 0, 7); g.fill(); }
    for (const z of rails) { // the rails everything is clipped to
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(24, Z(z) - 14, w - 48, 40); g.fillStyle = '#a9aea8'; g.fillRect(20, Z(z) - 17, w - 40, 34); g.fillStyle = '#6e736e'; g.fillRect(20, Z(z) - 9, w - 40, 18);
      g.fillStyle = '#3f4340'; for (let x = 60; x < w - 60; x += 74) g.fillRect(x, Z(z) - 4, 30, 8);
    }
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(${Math.random() > 0.5 ? '210,214,204' : '40,42,40'},${0.1 + Math.random() * 0.25})`; g.lineWidth = 0.6 + Math.random(); const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3, n = 12 + Math.random() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * n, y + Math.sin(a) * n); g.stroke(); }
    g.fillStyle = '#2b2d2f'; for (const [text, x, z, size] of notes) { g.save(); g.translate(X(x), Z(z)); g.rotate(-0.02); g.font = `400 ${size}px ${HAND_FONT}`; g.fillText(text, 0, 0); g.restore(); }
    g.strokeStyle = 'rgba(20,22,22,0.7)'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
  }).texture;
}

/**
 * The factory of Schicht & Sons. Directions as in content/viewpoints: x right, z down the wall, y towards you.
 * The cabinet's plate is the ground of the simulation, so everything that works on a bench works here.
 */
export class Hall {
  /** The cabinets, and what is written on and in them. */
  protected get steel(): Finish { return { colour: 0x6f7a78, surface: 'paint' }; }
  protected get words() { return { line: 'Line 2: control panel', cars: 'Vans: battery and fuses', notes: ['cold side', 'K1 hums. K1 has always hummed.  R. S.', 'do not move the buttons again'], air: ['air, 5 bar', 'hiss = money'], ground: '12 V only. Nobody has died of this one.' }; }
  readonly group = new THREE.Group();
  /** What the meter lies on. */
  readonly cart = new THREE.Group();
  private air = new THREE.Group();
  protected idle = new THREE.Group();
  private pipe = new THREE.Group();
  /** What belongs to the line, and what takes its place when a van is in the way. */
  protected line = new THREE.Group();
  private cars = new Map<string, THREE.Group>();
  private remote = new THREE.Group();
  private vans: THREE.Group | null = null;
  private key: THREE.Object3D | null = null;

  constructor(protected shadow: THREE.Texture) {
    this.group.visible = false;
    this.backdrop(); this.cabinet(shadow); this.airBoard(shadow); this.clutter(); this.holders();
    this.group.traverse((o) => { o.raycast = () => {}; });
  }
  /** Shows what a job needs: the corner with the air and the pipe to the motor, or crates where one of them would be. */
  furnish(air: boolean, motor: boolean, car: { lorry: boolean; beside: boolean } | null = null) {
    this.air.visible = air; this.pipe.visible = motor; this.idle.visible = !air || !motor; this.idle.position.x = this.idleAt(motor || !!car); this.line.visible = !car; this.vans!.visible = !!car;
    const id = car ? (car.lorry ? 'lorry' : car.beside ? 'shaky' : 'van') : '';
    if (id && !this.cars.has(id)) { const g = this.car(id === 'lorry', id === 'shaky'); g.traverse((o) => { o.raycast = () => {}; }); this.cars.set(id, g); this.group.add(g); }
    for (const [name, g] of this.cars) g.visible = name === id;
    this.remote.visible = !!car?.beside; this.key!.visible = !car?.beside;
  }

  /** How far the clutter moves over when there is no machine it stands beside. */
  protected idleAt(machine: boolean): number { return machine ? 0 : -17; }
  /** Whatever moves by itself. gone: the time is up. */
  update(_dt: number, _time: number, _gone: boolean, _calm: boolean) {}

  /** A van from the front, with its bonnet up and its engine showing. It has a face, and it is not a happy one. */
  protected car(lorry: boolean, _shaky = false): THREE.Group {
    const g = new THREE.Group(), s = new Sculpt(), x = 22, skin: Finish = lorry ? { colour: 0x2f5a4a, surface: 'paint' } : { colour: 0xb9ab86, surface: 'paint' }, dark: Finish = { colour: 0x1b1d1f, surface: 'paint' }, glass: Finish = { colour: 0x2b3a46, surface: 'plastic' };
    s.box(16.6, 0.2, 11, dark, { p: [x, WALL + 0.35, 3] }, 0.02);
    for (const side of [-1, 1]) {
      const at = x + side * 8.6;
      s.box(1.9, 3.2, 10.6, skin, { p: [at, -1.9, 2.9], r: [0, side * 0.012, 0] }, 0.35).cyl(0.92, 0.98, 0.5, PAINT.steel, { p: [at, -0.2, 0.6] }, 30).lathe([[0, 0.34], [0.5, 0.28], [0.78, 0.1], [0.8, 0]], { colour: 0xd8c88e, surface: 'plastic' }, { p: [at, 0.02, 0.6] }, 28).cyl(0.36, 0.38, 0.3, { colour: 0xc9742a, surface: 'plastic' }, { p: [at, -0.2, 2.7] }, 18)
        .box(1.8, 3, 1.1, skin, { p: [at, -0.6, -0.7], r: [0, side * -0.14, 0] }, 0.2) // eyelids, half shut
        .cyl(1.5, 1.5, 1.7, PAINT.rubber, { p: [at - side * 0.2, -1.6, 8.15], r: [0, 0, Math.PI / 2] }, 26)
        .box(0.24, 0.2, 2.6, PAINT.black, { p: [x + side * 9.7, -1.4, -5.2] }, 0.05).box(1.1, 0.3, 1.9, PAINT.black, { p: [x + side * 10.2, -1.2, -5.6] }, 0.12);
    }
    s.box(19.4, 1.1, 1.1, PAINT.steel, { p: [x, -0.2, 7.75], r: [0, 0.008, 0] }, 0.3).box(17, 3.1, 0.7, skin, { p: [x, -1.9, 6.95] }, 0.15);
    // cab, windscreen with a crack nobody has time for, wipers
    s.box(18.6, 2.2, 8.6, skin, { p: [x, -2.4, -7.4] }, 0.6).box(16.2, 0.3, 4.6, glass, { p: [x, -1.24, -8.4] }, 0.3).rod([[x - 5, -1.0, -6.2], [x - 1.4, -0.98, -8.6]], 0.07, PAINT.black).rod([[x + 1.4, -1.0, -6.2], [x + 5, -0.98, -8.4]], 0.07, PAINT.black);
    // the bonnet, propped open with a broom handle
    s.box(16.8, 0.24, 3.6, skin, { p: [x, -0.1, -4.6], r: [0.42, 0, 0.01] }, 0.1); for (const d of [-5.6, 0, 5.6]) s.box(0.5, 0.2, 3.2, dark, { p: [x + d, 0.06, -4.55], r: [0.42, 0, 0.01] }, 0.05);
    s.box(15.6, 0.2, 0.4, dark, { p: [x, -0.4, -3.35], r: [0.42, 0, 0.01] }, 0.05).cyl(0.1, 0.1, 4.6, PAINT.rawWood, { p: [x + 7.4, -0.6, -1.3], r: [1.35, 0, 0.06] }, 10);
    // two fat cables from the cabinet
    s.rod([[7, -2.2, 3.0], [9.2, -2.6, 3.8], [11, -2.7, 6.4], [13.6, -2.2, 6.6]], 0.17, { colour: 0x7c2a22, surface: 'rubber' }).rod([[7, -2.2, 3.5], [9, -2.6, 4.6], [10.8, -2.7, 7.0], [13.6, -2.2, 7.1]], 0.17, PAINT.rubber);
    g.add(s.mesh({ rim: false, shadow: false }));
    this.poster(4.2, 0.95, x, 0.36, 7.75, 90, (c, W, H) => { c.fillStyle = '#d8d0b4'; c.fillRect(0, 0, W, H); c.strokeStyle = c.fillStyle = PRINT.ink; c.lineWidth = 5; c.strokeRect(6, 6, W - 12, H - 12); c.textAlign = 'center'; c.font = `700 58px ${FONT}`; c.fillText(lorry ? 'GHERKIN 1' : 'DILL 3', W / 2, 64); age(c, 1.6); }, { to: g, turn: 0.02 });
    this.poster(9, 1.0, x, -1.26, -11.1, 60, (c, W, H) => { c.fillStyle = lorry ? '#2f5a4a' : '#b9ab86'; c.fillRect(0, 0, W, H); c.fillStyle = lorry ? '#dccfa6' : '#2f4a3e'; c.textAlign = 'center'; c.font = `700 46px ${FONT}`; c.fillText(lorry ? 'Schicht & Sons, since 1911' : 'Schicht & Sons: pickles, delivered', W / 2, 44, W - 30); age(c, 1.2); }, { to: g });
    return g;
  }

  /** A drawing on something that faces you. */
  protected poster(w: number, h: number, x: number, y: number, z: number, px: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { to?: THREE.Object3D; turn?: number; unlit?: boolean; clear?: boolean } = {}) {
    const m = card(w, h, paint(Math.round(w * px), Math.round(h * px), (g) => draw(g, g.canvas.width, g.canvas.height)).texture, { unlit: o.unlit, transparent: o.clear });
    m.rotation.set(-Math.PI / 2, 0, o.turn ?? 0); m.position.set(x, y, z); (o.to ?? this.group).add(m); return m;
  }

  protected backdrop() {
    const w = LONG.to - LONG.from, mid = (LONG.to + LONG.from) / 2, deep = 26;
    const wall = card(w, FLOOR - LONG.high, wallTexture(), { unlit: true }); wall.rotation.x = -Math.PI / 2; wall.position.set(mid, WALL, (FLOOR + LONG.high) / 2);
    const floor = card(w, deep, floorTexture(deep), { unlit: true }); floor.rotation.x = Math.PI; floor.position.set(mid, WALL + deep / 2, FLOOR);
    wall.renderOrder = floor.renderOrder = 1;
    this.group.add(wall, floor);
    this.poster(12.6, 3.1, 14.8, WALL + 0.5, -11.2, 60, (g, W, H) => {
      g.fillStyle = '#24473c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#cdbb86'; g.lineWidth = 6; g.strokeRect(11, 11, W - 22, H - 22); g.fillStyle = '#dccfa6'; g.textAlign = 'center';
      g.font = `700 96px ${FONT}`; g.fillText('Schicht & Sons', W * 0.5, H * 0.52); g.font = `500 42px ${FONT}`; g.fillText('Pickles since 1911', W * 0.5, H * 0.82); age(g, 2.4);
    }, { unlit: true, turn: 0.012 });
    this.poster(4.4, 2.7, 24.2, WALL + 0.1, -4.2, 80, (g, W, H) => {
      g.fillStyle = '#cfc6ab'; g.fillRect(0, 0, W, H); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 40px ${FONT}`; g.fillText('Days without spilled brine', W / 2, 52, W - 30);
      g.fillStyle = '#26282b'; g.fillRect(W / 2 - 62, 74, 124, 100); g.fillStyle = '#e2dac4'; g.font = `700 92px ${FONT}`; g.fillText('0', W / 2, 158); g.fillStyle = PRINT.ink; g.font = `400 28px ${HAND_FONT}`; g.fillText('record: 4', W - 74, 196); age(g, 1.6);
    }, { unlit: true, turn: -0.02 });
    this.poster(2.5, 3.3, 10.6, WALL + 0.1, -3.4, 90, (g, W, H) => {
      g.fillStyle = '#c9b45a'; g.fillRect(0, 0, W, H); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 44px ${FONT}`; g.fillText('Switch off.', W / 2, 62); g.fillText('Lock.', W / 2, 122); g.fillText('Test.', W / 2, 182);
      g.font = `400 34px ${HAND_FONT}`; g.fillText('then touch', W / 2, 240); g.fillStyle = '#a8322a'; g.fillRect(24, 266, W - 48, 8); age(g, 1.6);
    }, { unlit: true, turn: 0.02 });
    // pipes and the lamps
    const s = new Sculpt();
    for (const [z, r, y] of [[-14.6, 0.3, -2.7], [-15.4, 0.2, -2.9]]) s.cyl(r, r, w, PIPE, { p: [mid, y, z], r: [0, 0, Math.PI / 2] }, 12);
    for (let x = LONG.from + 4; x < LONG.to; x += 11) s.box(0.3, 1, 3.4, PAINT.darkSteel, { p: [x, -2.9, -15.4] }, 0.03);
    for (const x of [-1.5, 22, 41]) s.lathe([[0.18, 0.9], [0.3, 0.7], [1.5, 0], [1.42, 0], [0.24, 0.62], [0, 0.62]], PAINT.lampGreen, { p: [x, 2.6, -12.4], r: [-Math.PI / 2, 0, 0] }, 26).cyl(0.05, 0.05, 6, PAINT.black, { p: [x, 2.6, -16.2], r: [Math.PI / 2, 0, 0] }, 6);
    this.group.add(s.mesh({ rim: false, shadow: false }));
    const bulb = new THREE.MeshBasicMaterial({ color: 0xffdca4 }); for (const x of [-1.5, 22, 41]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), bulb); m.position.set(x, 2.6, -12.4); this.group.add(m); }
  }

  private plate(b: Bounds, shadow: THREE.Texture, rails: number[], notes: [string, number, number, number][], to: THREE.Object3D) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b.maxX - b.minX, b.maxZ - b.minZ), deskMaterial(plateTexture(b, rails, notes), shadow));
    m.rotation.x = -Math.PI / 2; m.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2); to.add(m);
  }
  /** Four sides around a plate, standing out from the wall. */
  private frame(s: Sculpt, b: Bounds, lip: number, t = 0.32) {
    const mid = (b.minX + b.maxX) / 2, deep = lip - WALL, y = (lip + WALL) / 2, half = (b.minZ + b.maxZ) / 2;
    for (const [x, i] of [[b.minX, -1], [b.maxX, 1]]) s.box(t, deep, b.maxZ - b.minZ + t * 2, this.steel, { p: [x + (i * t) / 2, y, half] }, 0.05);
    for (const [z, i] of [[b.minZ, -1], [b.maxZ, 1]]) s.box(b.maxX - b.minX, deep, t, this.steel, { p: [mid, y, z + (i * t) / 2] }, 0.05);
  }
  /** Slotted trunking: cables go in at the side and are not seen again. */
  private trunk(s: Sculpt, x: number, from: number, to: number) {
    s.box(0.62, 0.62, to - from, INSIDE, { p: [x, 0.32, (from + to) / 2] }, 0.04);
    for (let z = from + 0.3; z < to - 0.1; z += 0.42) for (const side of [-1, 1]) s.box(0.04, 0.4, 0.12, PAINT.black, { p: [x + side * 0.31, 0.3, z] }, 0.005);
  }

  private cabinet(shadow: THREE.Texture) {
    const b = PLATE;
    this.plate(b, shadow, [-4.2, 0.25, 4.2], [[this.words.notes[0], -8.9, -1.35, 44], [this.words.notes[1], -1.9, 2.35, 40], [this.words.notes[2], -6.6, 5.45, 36]], this.line);
    this.group.add(this.line, this.remote);
    const s = new Sculpt(); this.frame(s, b, 1.15); this.trunk(s, b.maxX - 0.5, b.minZ + 0.35, b.maxZ - 0.35);
    // the plinth, the open door with its hinges, and the pipe to the machines
    s.box(b.maxX - b.minX + 1.1, 4.8, FLOOR - b.maxZ - 0.3, PAINT.charcoal, { p: [(b.minX + b.maxX) / 2, -0.9, (FLOOR + b.maxZ + 0.3) / 2] }, 0.06)
      .box(0.24, 9.2, 11.9, this.steel, { p: [b.minX - 1.25, 5.6, 0], r: [0, 0, 0.2] }, 0.05).cyl(0.16, 0.16, 1.1, PAINT.darkSteel, { p: [b.minX - 0.35, 1.25, -4], r: [Math.PI / 2, 0, 0] }, 10).cyl(0.16, 0.16, 1.1, PAINT.darkSteel, { p: [b.minX - 0.35, 1.25, 4], r: [Math.PI / 2, 0, 0] }, 10);
    const run = new Sculpt()
      .rod([[b.maxX + 0.2, -2.2, 3.2], [9.5, -2.4, 3.2], [11.6, -2.5, 3.4], [12.6, -2.5, 4.6], [13.2, -2, 5.75], [15.4, -0.6, 5.85]], 0.3, PIPE).cyl(0.42, 0.42, 0.5, PAINT.darkSteel, { p: [b.maxX + 0.5, -2.2, 3.2], r: [0, 0, Math.PI / 2] }, 6);
    this.pipe.add(run.mesh({ rim: false, shadow: false }));
    this.group.add(s.mesh({ rim: false, shadow: false }), this.pipe);
    this.poster(2.6, 3.4, b.minX - 1.02, 5.2, -1.4, 80, (g, W, H) => { g.fillStyle = '#d8ceb4'; g.fillRect(0, 0, W, H); g.strokeStyle = g.fillStyle = PRINT.ink; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.strokeRect(24 + i * 26, 40, 14, 60 + (i % 3) * 40); g.beginPath(); g.moveTo(31 + i * 26, 100 + (i % 3) * 40); g.lineTo(31 + i * 26, 220); g.stroke(); } g.font = `400 26px ${HAND_FONT}`; g.fillText('drawing: old', 24, 256); }).rotation.set(0, Math.PI / 2, 0);
    this.poster(4.2, 0.5, -1.3, 1.17, b.minZ - 0.16, 90, (g, W, H) => { g.fillStyle = '#2a2d2e'; g.fillRect(0, 0, W, H); g.fillStyle = '#e2dac4'; g.textAlign = 'center'; g.font = `700 30px ${FONT}`; g.fillText(this.words.line, W / 2, 33); }, { to: this.line });
    this.garage();
  }

  /** The same cabinet as a test board for the vans, and the little box with ignition and Start on a long cable. */
  private garage() {
    const b = PLATE, vans = new THREE.Group(), box: Bounds = { minX: 9.9, maxX: 13.3, minZ: -0.6, maxZ: 6.2 }, s = new Sculpt();
    this.plate(b, this.shadow, [-3.5], [[this.words.ground, -5.6, -0.6, 42], ['thick = starter, thin = everything else', -4.4, 5.35, 38], ['F1', -6.85, -4.4, 46], ['F2', -3.45, -4.4, 46], ['starter relay', -0.55, -4.75, 40]], vans);
    this.poster(4.2, 0.5, -1.3, 1.17, b.minZ - 0.16, 90, (g, W, H) => { g.fillStyle = '#2a2d2e'; g.fillRect(0, 0, W, H); g.fillStyle = '#e2dac4'; g.textAlign = 'center'; g.font = `700 30px ${FONT}`; g.fillText(this.words.cars, W / 2, 33); }, { to: vans });
    this.key = this.poster(1.1, 0.34, -0.8, 0.03, 2.35, 110, (g, W, H) => { g.fillStyle = '#d8ceb4'; g.fillRect(0, 0, W, H); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 27px ${FONT}`; g.fillText('Ignition', W / 2, 28); }, { to: vans });
    this.group.add(vans); this.vans = vans;
    this.plate(box, this.shadow, [], [['Ignition', 10.75, 0.15, 46]], this.remote); this.frame(s, box, 0.3, 0.2);
    s.rod([[9.9, -0.6, 5.6], [8.6, -1.6, 6.6], [7.2, -2, 5.2], [7, -2.2, 4.4]], 0.13, PAINT.rubber).box(0.5, 0.5, 3.4, PAINT.darkSteel, { p: [11.6, -1.0, 7.9] }, 0.04);
    this.remote.add(s.mesh({ rim: false, shadow: false }));
  }

  private airBoard(shadow: THREE.Texture) {
    const b = AIR_PLATE, s = new Sculpt();
    this.plate(b, shadow, [], [[this.words.air[0], 37.2, -3.1, 44], [this.words.air[1], 35.6, 6.05, 40]], this.air);
    this.frame(s, b, 0.35, 0.24); this.trunk(s, b.minX + 0.45, b.minZ + 0.3, b.maxZ - 0.3);
    s.rod([[b.minX - 0.1, -2.3, 4.4], [33.2, -2.4, 4.8], [32.6, -2.6, 6.4], [32.2, -2.7, 9.6]], 0.26, PIPE);
    for (const x of [35, 39.4]) s.box(0.4, 0.5, FLOOR - b.maxZ, PAINT.darkSteel, { p: [x, -1.4, (FLOOR + b.maxZ) / 2] }, 0.04);
    this.air.add(s.mesh({ rim: false, shadow: false })); this.group.add(this.air);
  }

  protected clutter() {
    const wood = PAINT.rawWood, pallet = (s: Sculpt, x: number, y: number) => { for (const d of [-1.3, 0, 1.3]) s.box(4.4, 0.34, 0.3, wood, { p: [x, y + d, FLOOR - 0.24] }, 0.02); for (let i = 0; i < 6; i++) s.box(0.52, 3, 0.1, wood, { p: [x - 1.9 + i * 0.76, y, FLOOR - 0.46] }, 0.01); };
    const crate = (s: Sculpt, x: number, y: number, z: number, turn: number) => { s.box(2.1, 1.7, 0.95, PAINT.rawWood, { p: [x, y, z], r: [0, turn, 0] }, 0.04).box(2.16, 1.74, 0.1, PAINT.walnut, { p: [x, y, z - 0.2], r: [0, turn, 0] }, 0.01).box(2.16, 1.74, 0.1, PAINT.walnut, { p: [x, y, z + 0.25], r: [0, turn, 0] }, 0.01); };
    const s = new Sculpt(); pallet(s, -16, 0.6);
    for (let i = 0; i < 7; i++) crate(s, -17.1 + (i % 2) * 2.2, 0.6, FLOOR - 1 - Math.floor(i / 2) * 0.98, (i % 3 - 1) * 0.03);
    this.group.add(s.mesh({ rim: false, shadow: false }));
    const t = new Sculpt(); pallet(t, 36.6, 0.4); pallet(t, 41.8, 0.2);
    for (let i = 0; i < 9; i++) crate(t, 35.5 + (i % 2) * 2.2, 0.4, FLOOR - 1 - Math.floor(i / 2) * 0.98, (i % 3 - 1) * 0.03);
    for (let i = 0; i < 4; i++) crate(t, 40.7 + (i % 2) * 2.2, 0.2, FLOOR - 1 - Math.floor(i / 2) * 0.98, ((i + 1) % 3 - 1) * 0.04);
    this.idle.add(t.mesh({ rim: false, shadow: false }));
    // jars waiting for a lid, stood up from the desk directions of their shape
    const jars = new Sculpt(); for (let i = 0; i < 5; i++) jarShape(jars, [i * 0.92, 0, (i % 2) * 0.3], 1.1, i % 2 === 0);
    const row = new THREE.Mesh(jars.geometry(), solid); row.rotation.x = -Math.PI / 2; row.position.set(40, 0.4, FLOOR - 2.45); this.idle.add(dress(row, { rim: false, shadow: false }));
    this.group.add(this.idle);
    // a cone where somebody slipped
    const c = new Sculpt().lathe([[0, 1.5], [0.09, 1.5], [0.42, 0.1], [0, 0.1]], { colour: 0xc9642a, surface: 'plastic' }, {}, 18).lathe([[0.2, 1.0], [0.215, 1.0], [0.32, 0.6], [0.3, 0.6]], PAINT.ivory, {}, 18).box(1, 0.1, 1, { colour: 0xc9642a, surface: 'plastic' }, { p: [0, 0.05, 0] }, 0.02).mesh({ rim: false, shadow: false });
    c.rotation.x = -Math.PI / 2; c.position.set(8.6, 3.4, FLOOR); this.line.add(c);
  }

  /** Laid out in desk directions, because it travels with the meter: the open front pocket of your tool bag. */
  private holders() {
    const c = new Sculpt().box(4.1, 0.5, 6.9, PAINT.charcoal, { p: [6.4, -0.36, 2.5] }, 0.2).box(4.3, 0.34, 0.34, PAINT.walnut, { p: [6.4, -0.2, -0.95] }, 0.14)
      .rod([[4.5, -0.2, -0.95], [4.5, -0.14, 2], [4.45, -0.3, 5.8]], 0.13, PAINT.walnut).rod([[8.3, -0.2, -0.95], [8.3, -0.14, 2], [8.35, -0.3, 5.8]], 0.13, PAINT.walnut);
    this.cart.add(c.mesh({ rim: false, shadow: false }));
  }
}
