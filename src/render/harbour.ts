import * as THREE from 'three';
import { FLOOR, WALL } from '../content/viewpoints';
import { Hall, LONG } from './hall';
import { FONT, HAND_FONT, PAINT, PRINT, type Finish } from './look';
import { Sculpt, age, card, paint } from './sculpt';

const f = (colour: number, surface: Finish['surface'] = 'paint'): Finish => ({ colour, surface });
const BEAM = f(0x33485a), RAIL = f(0xc79a2c), GRATE = f(0x4b5a66, 'metal'), CREAM = '#dfe3dc';
/** The band of windows, and how far outside the water, the cranes and the ship are. */
const GLASS = { top: -18.6, bottom: -6.4 }, FAR = -14, CRANES = -11.5, SHIP = -9.5;

/** The same dice every time, so that the harbour looks the same every night. */
const dice = (seed: number) => (a = 0, b = 1) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);

/** Steel sheet up to the roof, with holes where the windows are. */
function wallTexture() {
  const W = 2048, w = LONG.to - LONG.from, U = W / w, H = Math.round((FLOOR - LONG.high) * U);
  return paint(W, H, (g) => {
    const X = (x: number) => (x - LONG.from) * U, Z = (z: number) => (z - LONG.high) * U, rnd = dice(11);
    const box = (x: number, z: number, wide: number, tall: number, c: string) => { g.fillStyle = c; g.fillRect(X(x), Z(z), wide * U, tall * U); };
    g.fillStyle = '#2b3b48'; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 9) { g.fillStyle = 'rgba(160,196,220,0.10)'; g.fillRect(x, 0, 2, H); g.fillStyle = 'rgba(4,8,12,0.28)'; g.fillRect(x + 5, 0, 3, H); }
    box(LONG.from, 3.4, w, 9, '#23303a'); for (let x = LONG.from; x < LONG.to; x += 1.6) { g.fillStyle = '#c79a2c'; g.beginPath(); g.moveTo(X(x), Z(3.75)); g.lineTo(X(x + 0.8), Z(3.75)); g.lineTo(X(x + 1.15), Z(3.4)); g.lineTo(X(x + 0.35), Z(3.4)); g.fill(); }
    // rust below every seam, because of the salt
    for (let i = 0; i < 90; i++) { const x = rnd(0, W), y = rnd(Z(-6), H), l = rnd(20, 130), s = g.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, `rgba(150,84,48,${rnd(0.1, 0.34)})`); s.addColorStop(1, 'rgba(150,84,48,0)'); g.fillStyle = s; g.fillRect(x, y, rnd(2, 9), l); }
    // light from the tubes and from outside
    g.globalCompositeOperation = 'screen';
    for (const [x, r, c, a] of [[-1.5, 15, '150,196,235', 0.34], [22, 18, '150,196,235', 0.32], [42, 14, '150,196,235', 0.32], [8, 9, '255,190,110', 0.14]] as const) { const l = g.createRadialGradient(X(x), Z(-8), 6, X(x), Z(-3), r * U); l.addColorStop(0, `rgba(${c},${a})`); l.addColorStop(1, `rgba(${c},0)`); g.fillStyle = l; g.fillRect(0, 0, W, H); }
    g.globalCompositeOperation = 'source-over';
    for (const [x, z, a, b] of [[-1, 1.5, 12, 9.5], [17, 7, 5, 4.5], [27, 5, 8, 5], [37.4, 2, 5, 7], [44, 2, 4, 8]]) { g.save(); g.translate(X(x), Z(z)); g.scale(a * U, b * U); const d = g.createRadialGradient(0, 0, 0.35, 0, 0, 1); d.addColorStop(0, 'rgba(3,6,10,0.72)'); d.addColorStop(1, 'rgba(3,6,10,0)'); g.fillStyle = d; g.fillRect(-1, -1, 2, 2); g.restore(); }
    // the windows: frames stay, panes go
    for (let x = LONG.from + 2; x < LONG.to - 4; x += 11) {
      box(x - 0.3, GLASS.top - 0.3, 9.6, GLASS.bottom - GLASS.top + 0.6, '#16202a'); g.clearRect(X(x), Z(GLASS.top), 9 * U, (GLASS.bottom - GLASS.top) * U);
      for (const k of [3, 6]) box(x + k - 0.07, GLASS.top, 0.14, GLASS.bottom - GLASS.top, '#1d2a36'); for (const k of [4, 8]) box(x, GLASS.top + k - 0.07, 9, 0.14, '#1d2a36');
    }
  }).texture;
}

/** Moon, town and water. */
function outside() {
  return paint(2048, 820, (g) => {
    const { width: W, height: H } = g.canvas, rnd = dice(23), line = H * 0.72;
    const sky = g.createLinearGradient(0, 0, 0, line); sky.addColorStop(0, '#0d1a30'); sky.addColorStop(0.6, '#1d3a58'); sky.addColorStop(1, '#47637a'); g.fillStyle = sky; g.fillRect(0, 0, W, line);
    for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(214,228,240,${rnd(0.15, 0.8)})`; g.fillRect(rnd(0, W), rnd(0, line * 0.7), 2, 2); }
    const mx = W * 0.665, my = H * 0.27, halo = g.createRadialGradient(mx, my, 10, mx, my, 210); halo.addColorStop(0, 'rgba(210,226,240,0.55)'); halo.addColorStop(1, 'rgba(210,226,240,0)'); g.fillStyle = halo; g.fillRect(0, 0, W, H);
    g.fillStyle = '#dfe6e6'; g.beginPath(); g.arc(mx, my, 34, 0, 7); g.fill(); g.fillStyle = 'rgba(150,168,180,0.5)'; for (const [x, y, r] of [[-10, -8, 8], [12, 6, 10], [-4, 14, 5]]) { g.beginPath(); g.arc(mx + x, my + y, r, 0, 7); g.fill(); }
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(20,34,54,0.5)'; g.beginPath(); g.ellipse(rnd(0, W), rnd(H * 0.1, line * 0.8), rnd(90, 260), rnd(8, 22), 0, 0, 7); g.fill(); }
    // the far side: sheds, a church, a chimney, and somebody still up
    let x = 0; while (x < W) { const b = rnd(20, 90), t = rnd(14, 62); g.fillStyle = '#14202e'; g.fillRect(x, line - t, b, t); for (let k = 0; k < b / 11; k++) if (rnd() > 0.55) { g.fillStyle = rnd() > 0.3 ? 'rgba(245,196,112,0.85)' : 'rgba(170,214,240,0.8)'; g.fillRect(x + 4 + k * 10, line - rnd(6, t - 2), 3, 4); } x += b; }
    const sea = g.createLinearGradient(0, line, 0, H); sea.addColorStop(0, '#2a4a62'); sea.addColorStop(1, '#0c1826'); g.fillStyle = sea; g.fillRect(0, line, W, H - line);
    for (let i = 0; i < 520; i++) { const y = line + rnd(2, H - line) , near = Math.abs(rnd(-1, 1)) * 120; g.fillStyle = i % 3 ? `rgba(150,190,215,${rnd(0.05, 0.25)})` : `rgba(225,232,226,${rnd(0.15, 0.5)})`; g.fillRect(i % 3 ? rnd(0, W) : mx - 60 + near * (rnd() > 0.5 ? 1 : -1), y, rnd(8, 46), 2); }
  }).texture;
}

/** A freighter that has seen most oceans and liked none of them. */
function shipTexture() {
  return paint(1500, 520, (g) => {
    const rnd = dice(41), H = 520, deck = 330;
    // containers, stacked by somebody with a sense of colour
    const colours = ['#7d3b34', '#2f5c74', '#4f6b4a', '#a9772f', '#57606b', '#8a5a3c'];
    for (let i = 0; i < 9; i++) for (let k = 0; k < 2 + Math.floor(rnd(0, 2.9)); k++) { const x = 380 + i * 100, y = deck - 52 - k * 50; g.fillStyle = colours[Math.floor(rnd(0, 6))]; g.fillRect(x, y, 97, 48); g.fillStyle = 'rgba(0,0,0,0.22)'; for (let q = 0; q < 12; q++) g.fillRect(x + 3 + q * 8, y + 4, 3, 40); }
    // the house, with everybody waiting at the windows
    g.fillStyle = '#c3c8c4'; g.fillRect(120, 130, 190, 205); g.fillStyle = '#aab1b0'; g.fillRect(100, 118, 230, 16); g.fillRect(138, 74, 150, 48); g.fillStyle = '#7d3b34'; g.fillRect(180, 18, 62, 60); g.fillStyle = CREAM; g.fillRect(180, 36, 62, 14);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) { g.fillStyle = rnd() > 0.3 ? '#f3c877' : '#3c4a56'; g.fillRect(134 + k * 25, 152 + r * 44, 14, 16); } for (let k = 0; k < 6; k++) { g.fillStyle = '#f7dc9c'; g.fillRect(146 + k * 23, 88, 17, 18); }
    // the hull
    g.fillStyle = '#1b2c3e'; g.beginPath(); g.moveTo(40, deck); g.lineTo(1410, deck); g.lineTo(1490, deck - 46); g.lineTo(1420, H); g.lineTo(90, H); g.closePath(); g.fill(); g.fillStyle = '#7a3029'; g.beginPath(); g.moveTo(76, H - 46); g.lineTo(1434, H - 46); g.lineTo(1420, H); g.lineTo(90, H); g.closePath(); g.fill();
    g.fillStyle = CREAM; g.fillRect(48, deck + 10, 1376, 5); g.font = `700 58px ${FONT}`; g.fillText('GHERKIN QUEEN', 960, deck + 92); for (let i = 0; i < 24; i++) { g.fillStyle = 'rgba(243,200,119,0.9)'; g.beginPath(); g.arc(150 + i * 32, deck + 62, 6, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { const x = rnd(80, 1400), l = rnd(20, 90); g.fillStyle = `rgba(150,84,48,${rnd(0.1, 0.4)})`; g.fillRect(x, deck + rnd(20, 80), 4, l); }
    g.strokeStyle = '#8f9a9f'; g.lineWidth = 4; for (const x of [70, 1380]) { g.beginPath(); g.moveTo(x, deck); g.lineTo(x, deck - 150); g.stroke(); }
  }).texture;
}

/** Two cranes, black against the sky. */
function craneTexture() {
  return paint(1400, 900, (g) => {
    const one = (x: number, y: number, k: number) => {
      g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = '#0e1926'; g.lineCap = 'round'; const l = (w: number, ...p: number[]) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
      l(18, -90, 0, -60, -420); l(18, 90, 0, 60, -420); l(12, -84, -90, 84, -90); l(8, -84, -90, 66, -330); l(8, 84, -90, -66, -330); l(24, -190, -430, 420, -430); l(10, -60, -430, 0, -590, 60, -430); l(7, 0, -590, 410, -434); l(7, 0, -590, -186, -434);
      for (let i = 0; i < 15; i++) l(5, -180 + i * 40, -430, -160 + i * 40, -452, -140 + i * 40, -430); l(4, 300, -430, 300, -250); g.fillStyle = '#0e1926'; g.fillRect(262, -250, 76, 34); g.fillRect(-34, -418, 68, 60); g.fillStyle = '#f3c877'; g.fillRect(-20, -404, 40, 20); g.restore();
    };
    one(330, 890, 1.15); one(1010, 890, 0.86);
  }).texture;
}

function floorTexture(deep: number) {
  const W = 2048, w = LONG.to - LONG.from, U = W / w, H = Math.round(deep * U);
  return paint(W, H, (g) => {
    const rnd = dice(7); g.fillStyle = '#33404a'; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 11 * U) { g.fillStyle = 'rgba(8,12,16,0.55)'; g.fillRect(x, 0, 3, H); } g.fillRect(0, 9 * U, W, 3);
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${rnd() > 0.5 ? '150,176,196' : '8,12,16'},${rnd(0, 0.12)})`; g.fillRect(rnd(0, W), rnd(0, H), rnd(2, 70), rnd(1, 6)); }
    // puddles, with the windows in them
    for (const [x, y, a, b] of [[7.5, 6.5, 5, 1.1], [31, 5.2, 6, 1.2], [-19, 8.5, 5, 1], [52, 7, 6, 1.3], [17, 11, 7, 1.4]]) { const c = (x - LONG.from) * U; g.save(); g.beginPath(); g.ellipse(c, y * U, a * U, b * U, 0, 0, 7); g.clip(); g.fillStyle = '#4e7492'; g.fillRect(0, 0, W, H); const m = g.createRadialGradient(0, 0, 0.2, 0, 0, 1); g.translate(c, y * U); g.scale(a * U, b * U); m.addColorStop(0, 'rgba(176,208,226,0.5)'); m.addColorStop(1, 'rgba(20,34,46,0.75)'); g.fillStyle = m; g.fillRect(-1, -1, 2, 2); g.fillStyle = 'rgba(14,24,34,0.4)'; for (const k of [-0.45, 0.1, 0.62]) g.fillRect(k, -1, 0.05, 2); g.restore(); }
    g.fillStyle = 'rgba(214,166,46,0.8)'; g.fillRect(0, 7.2 * U, W, 0.45 * U);
    const dark = g.createLinearGradient(0, 0, 0, H); dark.addColorStop(0, 'rgba(4,8,12,0.7)'); dark.addColorStop(0.25, 'rgba(4,8,12,0.05)'); dark.addColorStop(1, 'rgba(4,8,12,0.55)'); g.fillStyle = dark; g.fillRect(0, 0, W, H);
  }).texture;
}

/** Works 2 of Schicht & Sons, on the quay: steel, big windows, and a ship outside that leaves when it leaves. */
export class Harbour extends Hall {
  // Filled while the walls go up, which is before this class gets its own turn.
  private declare ship: THREE.Group;
  private declare lights: THREE.MeshBasicMaterial;
  protected override get steel(): Finish { return f(0x4d6e84); }
  protected override get words() { return { line: 'Quay 4: control panel', cars: 'Vehicles: battery and fuses', notes: ['salt side', 'K1 hums here as well.  R. S.', 'wet hands? go away'], air: ['air, 5 bar', 'hiss = still money'], ground: '12 V only. The beep is louder than the bite.' }; }

  protected override idleAt(machine: boolean): number { return machine ? 0 : -14; }
  override update(dt: number, time: number, gone: boolean, calm: boolean) {
    const { ship } = this, to = gone ? 95 : 0;
    // It does not hurry, and it does not come back until the next shift.
    ship.position.x = !gone ? 0 : calm ? to : Math.min(to, ship.position.x + dt * Math.min(3.2, 0.25 + ship.position.x * 0.35));
    ship.position.z = calm ? 0 : Math.sin(time * 0.5) * 0.1; ship.visible = ship.position.x < 90;
    this.lights.color.setHex(calm || time % 2 < 1.1 ? 0xff4a38 : 0x4a1410);
  }

  protected override backdrop() {
    const w = LONG.to - LONG.from, mid = (LONG.to + LONG.from) / 2, deep = 26;
    const wall = card(w, FLOOR - LONG.high, wallTexture(), { unlit: true }); (wall.material as THREE.MeshBasicMaterial).alphaTest = 0.5; wall.rotation.x = -Math.PI / 2; wall.position.set(mid, WALL, (FLOOR + LONG.high) / 2);
    const floor = card(w, deep, floorTexture(deep), { unlit: true }); floor.rotation.x = Math.PI; floor.position.set(mid, WALL + deep / 2, FLOOR);
    this.group.add(wall, floor);
    // what can be seen through the glass: three flat pictures, one behind the other
    const sheet = (width: number, high: number, x: number, y: number, bottom: number, t: THREE.Texture, clear: boolean, to: THREE.Object3D = this.group) => { const m = card(width, high, t, { unlit: true, transparent: clear }); m.rotation.x = -Math.PI / 2; m.position.set(x, y, bottom - high / 2); m.renderOrder = clear ? -1 : -2; to.add(m); return m; };
    sheet(136, 30, mid, FAR, 1.5, outside(), false);
    this.ship = new THREE.Group(); this.lights = new THREE.MeshBasicMaterial({ color: 0xff4a38 }); this.group.add(this.ship);
    sheet(38, 24, 0, CRANES, -4.6, craneTexture(), true); sheet(38, 13.2, 27, SHIP, -7.1, shipTexture(), true, this.ship);
    for (const [x, z] of [[-10.05, -21.4], [1.55, -16.8], [8.4, -18.3]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), this.lights); m.position.set(x, CRANES + 0.2, z); this.group.add(m); }
    // the frame of the hall: columns, a walkway along the windows, tubes below it
    const s = new Sculpt();
    for (let x = LONG.from + 1; x < LONG.to; x += 11) s.box(0.9, 1.1, FLOOR - LONG.high, BEAM, { p: [x, WALL + 0.4, (FLOOR + LONG.high) / 2] }, 0.04).box(0.4, 1.5, 2.6, BEAM, { p: [x, WALL + 1.1, -4.6], r: [-0.5, 0, 0] }, 0.03);
    s.box(w, 2.1, 0.22, GRATE, { p: [mid, -2.2, -6.0] }, 0.02).box(w, 0.2, 0.5, BEAM, { p: [mid, -1.15, -5.85] }, 0.03);
    for (const z of [-8.6, -7.4]) s.cyl(0.07, 0.07, w, RAIL, { p: [mid, -1.2, z], r: [0, 0, Math.PI / 2] }, 8);
    for (let x = LONG.from + 1; x < LONG.to; x += 3.66) s.cyl(0.06, 0.06, 2.6, RAIL, { p: [x, -1.2, -7.35], r: [Math.PI / 2, 0, 0] }, 6);
    for (const [x, wide] of [[-1.5, 9], [22, 11], [42, 9]]) s.box(wide, 0.9, 0.28, PAINT.charcoal, { p: [x, 2.4, -13.6] }, 0.05).cyl(0.04, 0.04, 6, PAINT.black, { p: [x - wide / 3, 2.4, -16.6], r: [Math.PI / 2, 0, 0] }, 6).cyl(0.04, 0.04, 6, PAINT.black, { p: [x + wide / 3, 2.4, -16.6], r: [Math.PI / 2, 0, 0] }, 6);
    // the hall crane, with its hook where nobody walks. Officially.
    s.box(1.5, 1.2, 1.1, RAIL, { p: [-19.5, 0.6, -14.6] }, 0.08); for (const d of [-0.22, 0.22]) s.cyl(0.04, 0.04, 9, PAINT.darkSteel, { p: [-19.5 + d, 0.6, -9.6], r: [Math.PI / 2, 0, 0] }, 6);
    s.box(1.1, 0.8, 0.9, RAIL, { p: [-19.5, 0.6, -4.8] }, 0.08).rod([[-19.5, 0.6, -4.4], [-19.5, 0.6, -3.7], [-19.0, 0.6, -3.2], [-19.5, 0.6, -2.8], [-20, 0.6, -3.2]], 0.15, PAINT.steel);
    this.group.add(s.mesh({ rim: false, shadow: false }));
    const tube = new THREE.MeshBasicMaterial({ color: 0xdcecff }); for (const [x, wide] of [[-1.5, 8.6], [22, 10.6], [42, 8.6]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.5, 0.14), tube); m.position.set(x, 2.4, -13.4); this.group.add(m); }

    this.poster(10.5, 2.6, 15.5, WALL + 2.3, -4.1, 70, (g, W, H) => {
      g.fillStyle = '#17364a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#d6a62e'; g.lineWidth = 7; g.strokeRect(11, 11, W - 22, H - 22); g.fillStyle = CREAM; g.textAlign = 'center';
      g.font = `700 88px ${FONT}`; g.fillText('Schicht & Sons', W * 0.5, H * 0.54); g.font = `500 42px ${FONT}`; g.fillText('Works 2, Quay 4', W * 0.5, H * 0.84); age(g, 1.6);
    }, { unlit: true, turn: -0.008 });
    this.poster(2.6, 3.3, 9.6, WALL + 0.12, -0.6, 90, (g, W, H) => { g.fillStyle = '#d6a62e'; g.fillRect(0, 0, W, H); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 44px ${FONT}`; ['Switch off.', 'Lock.', 'Test.'].forEach((t, i) => g.fillText(t, W / 2, 62 + i * 60)); g.font = `400 34px ${HAND_FONT}`; g.fillText('then touch', W / 2, 240); g.fillStyle = '#1d2a36'; g.fillRect(24, 266, W - 48, 8); age(g, 1.4); }, { unlit: true, turn: 0.02 });
    this.poster(4.6, 2.5, 31.5, WALL + 0.12, -3.6, 80, (g, W, H) => { g.fillStyle = CREAM; g.fillRect(0, 0, W, H); g.fillStyle = PRINT.ink; g.textAlign = 'center'; g.font = `700 38px ${FONT}`; g.fillText('Please do not feed the seagulls', W / 2, 56, W - 30); g.font = `400 40px ${HAND_FONT}`; g.fillText('they already have a key', W / 2, 118); g.lineWidth = 5; g.strokeStyle = PRINT.ink; g.beginPath(); g.moveTo(W / 2 - 60, 168); g.quadraticCurveTo(W / 2 - 28, 138, W / 2, 166); g.quadraticCurveTo(W / 2 + 28, 138, W / 2 + 60, 168); g.stroke(); age(g, 1.4); }, { unlit: true, turn: 0.015 });
  }

  /** A forklift from behind, with its engine lid up, or the truck that takes everything to the ship. */
  protected override car(truck: boolean, shaky = false) {
    const g = new THREE.Group(), s = new Sculpt(), x = 22, dark = f(0x1a2026), glass = f(0x28404f, 'plastic'), red = f(0xb43a2a, 'plastic'), lamp = f(0xe7b04a, 'plastic');
    s.box(16.6, 0.2, 11, dark, { p: [x, WALL + 0.35, 3] }, 0.02);
    const cable = () => s.rod([[7, -2.2, 3.0], [9.2, -2.6, 3.8], [11, -2.7, 6.4], [13.6, -2.2, 6.6]], 0.17, f(0x7c2a22, 'rubber')).rod([[7, -2.2, 3.5], [9, -2.6, 4.6], [10.8, -2.7, 7.0], [13.6, -2.2, 7.1]], 0.17, PAINT.rubber);
    if (!truck) {
      const skin = shaky ? f(0x3f8a86) : f(0xd39a26), iron = f(0x2b333b);
      for (const side of [-1, 1]) {
        const at = x + side * 8.3;
        s.box(1.9, 3.3, 9.6, skin, { p: [at, -1.8, 2.7] }, 0.45).box(0.5, 0.5, 11.4, iron, { p: [x + side * 7.4, -1.6, -7.2], r: [0, side * 0.05, 0] }, 0.08).cyl(1.45, 1.45, 1.8, PAINT.rubber, { p: [at, -1.7, 8.1], r: [0, 0, Math.PI / 2] }, 26).cyl(0.7, 0.7, 1.9, skin, { p: [at, -1.7, 8.1], r: [0, 0, Math.PI / 2] }, 20)
          .cyl(0.42, 0.42, 0.2, red, { p: [at, -0.1, -0.7] }, 20).cyl(0.42, 0.42, 0.2, lamp, { p: [at, -0.1, 0.5] }, 20)
          .box(0.7, 0.9, 19, iron, { p: [x + side * 3.4, -2.7, -9.5] }, 0.06).cyl(0.09, 0.09, 15, PAINT.steel, { p: [x + side * 2.6, -2.5, -8.5], r: [Math.PI / 2, 0, 0] }, 6); // the mast in front of it, and its chains
      }
      // the weight at the back that keeps the front on the ground
      s.box(17.6, 2.2, 2.6, skin, { p: [x, -1.3, 7.3] }, 0.5).cyl(0.3, 0.3, 0.7, PAINT.steel, { p: [x, 0, 6.5] }, 14).box(3, 0.6, 0.9, iron, { p: [x, -0.2, 7.6] }, 0.1);
      // seat, wheel, roof, and the light that turns
      s.box(5.6, 1.4, 4.0, PAINT.black, { p: [x, -2.3, -5.4], r: [0.08, 0, 0] }, 0.5).box(3, 1.2, 1.5, PAINT.black, { p: [x, -2.4, -8] }, 0.4).ring(1.25, 0.13, PAINT.black, { p: [x, -2.7, -7.6], r: [0.3, 0, 0] }, 26)
        .box(16.4, 2.6, 0.5, iron, { p: [x, -1.6, -12.9] }, 0.1).box(1.1, 0.8, 0.7, PAINT.black, { p: [x + 5.8, -1, -13.4] }, 0.1).cyl(0.4, 0.5, 0.8, lamp, { p: [x + 5.8, -1, -14], r: [-Math.PI / 2, 0, 0] }, 16);
      for (let i = -3; i <= 3; i++) s.box(0.22, 0.24, 0.8, iron, { p: [x + i * 2, -0.35, -12.9] }, 0.03);
      s.box(15.4, 0.24, 2.7, skin, { p: [x, -0.3, -3.7], r: [0.42, 0, 0] }, 0.1).cyl(0.09, 0.09, 4.4, PAINT.steel, { p: [x + 7, -0.7, -1.2], r: [1.35, 0, 0.06] }, 10); cable();
      g.add(s.mesh({ rim: false, shadow: false }));
      this.poster(13.4, 0.8, x, -0.16, 8.05, 60, (c, W, H) => { for (let i = -1; i < W / 40; i++) { c.fillStyle = i % 2 ? '#1a2026' : '#d6a62e'; c.beginPath(); c.moveTo(i * 40, H); c.lineTo(i * 40 + 40, H); c.lineTo(i * 40 + 70, 0); c.lineTo(i * 40 + 30, 0); c.fill(); } age(c, 1.6); }, { to: g });
      for (const side of [-1, 1]) this.poster(1.2, 1.3, x + side * 8.3, -0.1, 2.6, 90, (c, W, H) => { c.clearRect(0, 0, W, H); c.fillStyle = shaky ? CREAM : '#1a2026'; c.textAlign = 'center'; c.font = `700 104px ${FONT}`; c.fillText(shaky ? '5' : '3', W / 2, 94); }, { to: g, clear: true });
      return g;
    }
    const skin = f(0x9c3126), trim = f(0xd8dcd4), chrome = PAINT.steel;
    for (const side of [-1, 1]) {
      const at = x + side * 8.8;
      s.box(2.4, 3.2, 8.2, skin, { p: [at, -1.8, 1.9] }, 0.35).box(1.6, 0.4, 0.9, trim, { p: [at, -0.1, 0.6] }, 0.12).box(1.4, 0.3, 0.7, f(0xe9dcae, 'plastic'), { p: [at, 0.06, 0.6] }, 0.1).box(1.6, 0.3, 0.45, lamp, { p: [at, -0.08, 1.5] }, 0.08)
        .cyl(1.75, 1.75, 1.9, PAINT.rubber, { p: [at, -1.6, 7.85], r: [0, 0, Math.PI / 2] }, 28).cyl(0.8, 0.8, 2, chrome, { p: [at, -1.6, 7.85], r: [0, 0, Math.PI / 2] }, 20)
        .cyl(0.42, 0.42, 14.5, chrome, { p: [x + side * 10.6, -2, -7.4], r: [Math.PI / 2, 0, 0] }, 18).box(0.3, 0.3, 3.2, PAINT.black, { p: [x + side * 9.9, -1, -7.4] }, 0.06).box(0.5, 0.4, 2.6, PAINT.black, { p: [x + side * 10.1, -0.7, -7.4] }, 0.1); // stacks and mirrors
    }
    s.box(20.6, 1.5, 1.5, chrome, { p: [x, -0.6, 7.5] }, 0.25).box(16, 2.8, 0.8, skin, { p: [x, -1.8, 6.6] }, 0.12);
    for (const d of [-3.2, 3.2]) s.cyl(0.5, 0.5, 0.2, f(0xe9dcae, 'plastic'), { p: [x + d, 0.2, 7.5] }, 20);
    // the cab above, with a split screen, a visor and five lamps on the roof
    s.box(18.8, 2.6, 9.4, skin, { p: [x, -2.4, -9.3] }, 0.7).box(8.2, 0.3, 4.4, glass, { p: [x - 4.3, -1.05, -9.2] }, 0.25).box(8.2, 0.3, 4.4, glass, { p: [x + 4.3, -1.05, -9.2] }, 0.25).box(18, 1.4, 0.35, trim, { p: [x, -0.8, -11.9], r: [0.3, 0, 0] }, 0.1).box(18.8, 0.2, 0.5, trim, { p: [x, -1.05, -5.6] }, 0.06);
    for (let i = -2; i <= 2; i++) s.box(0.9, 0.6, 0.45, lamp, { p: [x + i * 3.4, -1.4, -14.2] }, 0.12);
    // the grille, folded up like a lid
    s.box(16, 0.3, 3.4, skin, { p: [x, -0.2, -3.8], r: [0.42, 0, 0] }, 0.1); for (let i = -7; i <= 7; i++) s.box(0.24, 0.16, 2.8, chrome, { p: [x + i, 0, -3.75], r: [0.42, 0, 0] }, 0.03);
    cable(); g.add(s.mesh({ rim: false, shadow: false }));
    this.poster(4.4, 0.95, x, 0.18, 7.5, 90, (c, W, H) => { c.fillStyle = '#d8d0b4'; c.fillRect(0, 0, W, H); c.strokeStyle = c.fillStyle = PRINT.ink; c.lineWidth = 5; c.strokeRect(6, 6, W - 12, H - 12); c.textAlign = 'center'; c.font = `700 58px ${FONT}`; c.fillText('QUAY 8', W / 2, 64); age(c, 1.6); }, { to: g, turn: 0.015 });
    this.poster(9, 1, x, -1.02, -13.2, 60, (c, W, H) => { c.fillStyle = '#9c3126'; c.fillRect(0, 0, W, H); c.fillStyle = CREAM; c.textAlign = 'center'; c.font = `700 46px ${FONT}`; c.fillText('Old Brine', W / 2, 45); }, { to: g });
    return g;
  }

  protected override clutter() {
    const pallet = (s: Sculpt, x: number, y: number) => { for (const d of [-1.3, 0, 1.3]) s.box(4.4, 0.34, 0.3, PAINT.rawWood, { p: [x, y + d, FLOOR - 0.24] }, 0.02); for (let i = 0; i < 6; i++) s.box(0.52, 3, 0.1, PAINT.rawWood, { p: [x - 1.9 + i * 0.76, y, FLOOR - 0.46] }, 0.01); };
    const s = new Sculpt(), drum = (x: number, y: number, z: number, c: Finish) => { s.cyl(0.95, 0.95, 2.5, c, { p: [x, y, z], r: [Math.PI / 2, 0, 0] }, 26); for (const d of [-0.7, 0, 0.7]) s.ring(0.96, 0.06, c, { p: [x, y, z + d] }, 26); };
    // drums on a pallet, a coil of rope and a bollard
    pallet(s, -16.5, 0.6); drum(-17.6, 0.6, FLOOR - 1.75, f(0x2f6a86)); drum(-15.5, 0.6, FLOOR - 1.75, f(0x2f6a86)); drum(-16.5, 0.5, FLOOR - 4.3, f(0xb5562c));
    for (let i = 0; i < 4; i++) s.ring(1.15 - (i % 2) * 0.12, 0.17, f(0xb79c68, 'cloth'), { p: [-21.5, 1, FLOOR - 0.18 - i * 0.3] }, 26);
    s.cyl(0.5, 0.62, 1.6, PAINT.charcoal, { p: [-24.6, 1.2, FLOOR - 0.8], r: [-Math.PI / 2, 0, 0] }, 20).cyl(0.85, 0.7, 0.4, PAINT.charcoal, { p: [-24.6, 1.2, FLOOR - 1.7], r: [-Math.PI / 2, 0, 0] }, 20);
    // a lifebelt, for people who fall into the gherkins
    s.ring(0.95, 0.27, f(0xc9482c, 'plastic'), { p: [-12.2, WALL + 0.5, 0.2], r: [Math.PI / 2, 0, 0] }, 30); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.78; s.ring(0.29, 0.07, PAINT.ivory, { p: [-12.2 + Math.cos(a) * 0.95, WALL + 0.5, 0.2 + Math.sin(a) * 0.95], r: [0, -a, 0] }, 14); }
    this.group.add(s.mesh({ rim: false, shadow: false }));
    // where the air would be: a container that nobody has asked about for years
    const t = new Sculpt(), blue = f(0x2c6076), top = FLOOR - 7.4; t.box(15, 3.2, 7.2, blue, { p: [42, -1, FLOOR - 3.7] }, 0.08); for (let i = 0; i < 25; i++) t.box(0.26, 0.2, 6.4, blue, { p: [35.1 + i * 0.575, 0.66, FLOOR - 3.7] }, 0.04);
    for (const x of [34.6, 49.4]) t.box(0.4, 3.4, 7.4, f(0x244f62), { p: [x, -1, FLOOR - 3.7] }, 0.04); for (const z of [top + 0.1, FLOOR - 0.2]) t.box(15, 3.4, 0.4, f(0x244f62), { p: [42, -1, z] }, 0.04);
    t.box(2.1, 1.7, 0.95, PAINT.rawWood, { p: [38, -0.4, top - 0.5] }, 0.04).box(2.1, 1.7, 0.95, PAINT.rawWood, { p: [40.3, -0.5, top - 0.5], r: [0, 0.03, 0] }, 0.04).box(2.1, 1.7, 0.95, PAINT.rawWood, { p: [39.1, -0.4, top - 1.5], r: [0, -0.04, 0] }, 0.04);
    this.idle.add(t.mesh({ rim: false, shadow: false }));
    this.poster(5.4, 1.5, 42, 0.86, FLOOR - 4.4, 60, (g, W, H) => { g.clearRect(0, 0, W, H); g.fillStyle = CREAM; g.textAlign = 'center'; g.font = `700 58px ${FONT}`; g.fillText('DILLINE', W / 2, 60); g.font = `500 22px ${FONT}`; g.fillText('SCHU 191119 4', W / 2, 86); }, { to: this.idle, clear: true });
    this.group.add(this.idle);
    const c = new Sculpt().lathe([[0, 1.5], [0.09, 1.5], [0.42, 0.1], [0, 0.1]], f(0xc9642a, 'plastic'), {}, 18).lathe([[0.2, 1.0], [0.215, 1.0], [0.32, 0.6], [0.3, 0.6]], PAINT.ivory, {}, 18).box(1, 0.1, 1, f(0xc9642a, 'plastic'), { p: [0, 0.05, 0] }, 0.02).mesh({ rim: false, shadow: false });
    c.rotation.x = -Math.PI / 2; c.position.set(8.6, 3.4, FLOOR); this.line.add(c);
  }
}
