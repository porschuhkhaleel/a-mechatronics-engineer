import * as THREE from 'three';
import { LEDS, type LedColour } from '../content/partsData';
import { TERMINALS, colourBands, type Load, type Part, type PartSpec } from '../sim/parts';
import { FONT, INK, Sculpt, card, dress, ease, gradientMap, paint, setHot } from './sculpt';

const METAL = 0xc9d0dc, BRASS = 0xf0b93a;
export const BAND_HEX: Record<string, number> = {
  black: 0x2b2733, brown: 0x8a4b20, red: 0xe03427, orange: 0xff8a1f, yellow: 0xffd92e, green: 0x35a646,
  blue: 0x2d6fe0, violet: 0x9147d6, grey: 0x9a9aa6, white: 0xffffff, gold: 0xd9a227,
};
const LED_HEX: Record<LedColour, number> = { red: 0xff3b2e, green: 0x37d957, blue: 0x3d7bff, white: 0xfff6e0 };

/** Light is purer than the plastic it shines through, otherwise it washes out to pastel. */
const GLOW_HEX: Record<LedColour, number> = { red: 0xff1402, green: 0x0ce83a, blue: 0x1c48ff, white: 0xffeccc };

/** Where the clips bite, in part space. Same order as TERMINALS. */
const TERMINAL_AT: Record<PartSpec['kind'], [THREE.Vector3, THREE.Vector3]> = {
  battery9v: [new THREE.Vector3(-0.46, 2.0, 0), new THREE.Vector3(0.46, 2.0, 0)],
  switch: [new THREE.Vector3(-1.3, 0.36, 0), new THREE.Vector3(1.3, 0.36, 0)],
  resistor: [new THREE.Vector3(-1.2, 0.34, 0), new THREE.Vector3(1.2, 0.34, 0)],
  led: [new THREE.Vector3(-1.15, 0.34, 0), new THREE.Vector3(0.8, 0.34, 0)],
};
/** Footprint radius used to keep parts from overlapping. */
export const FOOTPRINT: Record<PartSpec['kind'], number> = { battery9v: 0.95, switch: 1.25, resistor: 1.05, led: 0.95 };
/** Height at which a hand grips the part. */
export const GRIP_HEIGHT: Record<PartSpec['kind'], number> = { battery9v: 1.7, switch: 0.7, resistor: 0.65, led: 1.5 };

/** Generous invisible box for picking a part up: width, height, depth. */
const GRAB: Record<PartSpec['kind'], [number, number, number]> = {
  battery9v: [1.9, 1.9, 1.2], switch: [2.1, 1.1, 1.4], resistor: [1.7, 0.8, 0.8], led: [1.3, 2.0, 1.1],
};
const unseen = new THREE.MeshBasicMaterial({ visible: false });

const glowTexture = () => paint(128, 128, (g) => {
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
}).texture;
let glow: THREE.Texture | null = null;

/** The visible model of one part. Knows nothing about circuits beyond the numbers it is shown. */
export class PartView {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly terminals: { id: string; label: string; at: THREE.Vector3 }[];
  /** 0..1.6 LED brightness, read by the scene light */
  brightness = 0;
  private lever: THREE.Group | null = null;
  private leverAngle = 0;
  private leverSpeed = 0;
  private bulb: THREE.MeshToonMaterial | null = null;
  private halo: THREE.Sprite | null = null;
  private pool: THREE.Mesh | null = null;
  private shine: THREE.Mesh | null = null;
  private burnt = false;
  private hop = 0;
  private hopSpeed = 0;
  private swell = 1;
  hot = false;

  constructor(readonly spec: PartSpec, readonly id = 'ghost') {
    this.group.add(this.body);
    this.terminals = TERMINALS[spec.kind].map((t, i) => ({ id: `${id}.${t.pin}`, label: t.label, at: TERMINAL_AT[spec.kind][i] }));
    this.build();
    const [w, h, d] = GRAB[spec.kind];
    const grab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(spec.kind === 'led' ? -0.05 : 0, h / 2, 0), unseen);
    grab.name = 'grab';
    this.body.add(grab);
    this.body.traverse((o) => { o.userData.partId = id; });
  }

  get glow() { return this.spec.kind === 'led' ? GLOW_HEX[this.spec.colour] : 0xffffff; }

  terminalWorld(index: number, out = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, false);
    return out.copy(this.terminals[index].at).applyMatrix4(this.group.matrixWorld);
  }

  private build() {
    const s = new Sculpt();
    const loop = (x: number, y = 0.34) => s.ring(0.14, 0.045, METAL, { p: [x, y, 0], r: [Math.PI / 2, 0, 0] });
    switch (this.spec.kind) {
      case 'battery9v': {
        s.box(1.75, 1.72, 1.05, 0x2f3a8f, { p: [0, 0.86, 0] }, 0.14)
          .box(1.79, 0.5, 1.09, 0xff7a2f, { p: [0, 1.42, 0] }, 0.14)
          .box(1.5, 0.08, 0.86, 0x2b2733, { p: [0, 1.74, 0] }, 0.03)
          .cyl(0.2, 0.22, 0.24, BRASS, { p: [-0.46, 1.87, 0] })
          .cyl(0.29, 0.23, 0.24, BRASS, { p: [0.46, 1.87, 0] }, 6);
        this.body.add(s.mesh());
        const face = card(1.6, 1.0, paint(256, 160, (g) => {
          g.fillStyle = '#2f3a8f'; g.fillRect(0, 0, 256, 160);
          g.fillStyle = '#ffe9b8'; g.textAlign = 'center';
          g.font = `900 92px ${FONT}`; g.fillText('9V', 128, 92);
          g.font = `700 24px ${FONT}`; g.fillText('Grumbly Cell', 128, 130);
        }).texture);
        face.position.set(0, 0.62, 0.535);
        this.body.add(face);
        const signs = card(1.7, 0.4, paint(256, 60, (g) => {
          g.fillStyle = '#ff7a2f'; g.fillRect(0, 0, 256, 60);
          g.fillStyle = '#2a1f3d'; g.textAlign = 'center'; g.font = `900 64px ${FONT}`;
          g.fillText('+', 58, 50); g.fillText('−', 198, 50);
        }).texture);
        signs.position.set(0, 1.42, 0.555);
        this.body.add(signs);
        this.body.rotation.z = 0.035;
        break;
      }
      case 'switch': {
        s.box(1.9, 0.5, 1.25, 0x27a3a0, { p: [0, 0.27, 0], r: [0, 0.02, 0] }, 0.12)
          .box(1.0, 0.16, 0.7, METAL, { p: [0, 0.56, 0] }, 0.05)
          .cyl(0.09, 0.09, 0.5, METAL, { p: [-1.08, 0.34, 0], r: [0, 0, Math.PI / 2] })
          .cyl(0.09, 0.09, 0.5, METAL, { p: [1.08, 0.34, 0], r: [0, 0, Math.PI / 2] });
        loop(-1.3, 0.36); loop(1.3, 0.36);
        this.body.add(s.mesh());
        const plate = card(1.7, 0.36, paint(256, 54, (g) => {
          g.fillStyle = '#27a3a0'; g.fillRect(0, 0, 256, 54);
          g.fillStyle = '#fff6df'; g.font = `800 38px ${FONT}`;
          g.textAlign = 'left'; g.fillText('OFF', 16, 41); g.textAlign = 'right'; g.fillText('ON', 240, 41);
        }).texture);
        plate.position.set(0, 0.27, 0.655); plate.rotation.y = 0.02;
        this.body.add(plate);
        this.lever = new THREE.Group();
        this.lever.position.y = 0.58;
        this.lever.add(new Sculpt()
          .cyl(0.13, 0.1, 0.75, METAL, { p: [0, 0.36, 0] })
          .ball(0.3, 0xe8352b, { p: [0, 0.85, 0] })
          .mesh());
        this.body.add(this.lever);
        this.leverAngle = 0.55;
        break;
      }
      case 'resistor': {
        s.cyl(0.045, 0.045, 2.2, METAL, { p: [0, 0.34, 0], r: [0, 0, Math.PI / 2] }, 8)
          .cyl(0.21, 0.21, 0.9, 0xf2cf9b, { p: [0, 0.34, 0], r: [0, 0, Math.PI / 2] })
          .ball(0.29, 0xf2cf9b, { p: [-0.44, 0.34, 0], s: [0.85, 1, 1] })
          .ball(0.29, 0xf2cf9b, { p: [0.44, 0.34, 0], s: [0.85, 1, 1] });
        colourBands(this.spec.ohms).forEach((name, i) => {
          const x = [-0.44, -0.17, 0.06, 0.44][i], r = i === 0 || i === 3 ? 0.305 : 0.225;
          s.cyl(r, r, 0.12, BAND_HEX[name], { p: [x, 0.34, 0], r: [0, 0, Math.PI / 2] });
        });
        loop(-1.2); loop(1.2);
        this.body.add(s.mesh());
        break;
      }
      case 'led': {
        // Long leg (anode) reaches further out; the rim has its flat on the cathode side.
        s.cyl(0.05, 0.05, 0.62, METAL, { p: [-0.18, 0.62, 0] }, 8).cyl(0.05, 0.05, 0.62, METAL, { p: [0.18, 0.62, 0] }, 8)
          .cyl(0.05, 0.05, 0.92, METAL, { p: [-0.6, 0.34, 0], r: [0, 0, Math.PI / 2] }, 8)
          .cyl(0.05, 0.05, 0.58, METAL, { p: [0.43, 0.34, 0], r: [0, 0, Math.PI / 2] }, 8);
        loop(-1.15); loop(0.8);
        this.body.add(s.mesh());
        const dome = new Sculpt()
          .cyl(0.42, 0.42, 0.5, 0xffffff, { p: [0, 1.2, 0] }, 18)
          .add(new THREE.SphereGeometry(0.42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff, { p: [0, 1.45, 0] })
          .cyl(0.52, 0.52, 0.13, 0xffffff, { p: [-0.03, 0.94, 0] }, 18)
          .geometry();
        // Unlit plastic is dull; lit, it burns towards white in the middle of its colour.
        this.bulb = new THREE.MeshToonMaterial({ color: new THREE.Color(LED_HEX[this.spec.colour]).multiplyScalar(0.55), gradientMap, emissive: this.glow, emissiveIntensity: 0 });
        this.body.add(dress(new THREE.Mesh(dome, this.bulb)));
        const shine = card(0.16, 0.3, paint(16, 32, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(8, 16, 6, 14, 0.2, 0, 7); g.fill(); }).texture, true);
        shine.position.set(-0.17, 1.45, 0.4); shine.rotation.x = -0.35;
        this.body.add(shine);
        this.shine = shine;
        glow ??= glowTexture();
        this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 }));
        this.halo.position.y = 1.4; this.halo.raycast = () => {};
        this.group.add(this.halo);
        this.pool = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: glow, color: this.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
        this.pool.rotation.x = -Math.PI / 2; this.pool.position.y = 0.02; this.pool.raycast = () => {};
        this.group.add(this.pool);
        break;
      }
    }
  }

  /** Little bounce, for landing and connecting. */
  bounce(strength = 1) { this.hopSpeed = 3.2 * strength; }

  setHot(hot: boolean) {
    if (hot !== this.hot) { this.hot = hot; setHot(this.body, hot); }
  }

  private char() {
    this.burnt = true;
    if (this.shine) this.shine.visible = false;
    if (this.bulb) this.bulb.color.set(0x3b3340);
    else if (this.spec.kind !== 'switch') {
      this.body.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || m.name === 'outline' || m.name === 'shadow' || m.name === 'grab') return;
        const mat = (m.material as THREE.MeshToonMaterial).clone();
        mat.color.set(0x5b5058);
        m.material = mat;
      });
    }
  }

  /** Mirrors the simulated part. time drives small wobbles. */
  update(dt: number, part: Part, load: Load, time: number, calm: boolean) {
    this.hopSpeed -= 26 * dt;
    this.hop += this.hopSpeed * dt;
    if (this.hop < 0) { this.hop = 0; this.hopSpeed = this.hopSpeed < -1.2 ? -this.hopSpeed * 0.35 : 0; }
    this.swell = ease(this.swell, this.hot ? 1.06 : 1, 18, dt);
    this.body.position.y = calm ? 0 : this.hop;
    this.body.scale.setScalar(this.swell);
    if (part.stress > 0.15 && !part.failed && !calm) this.body.position.x = Math.sin(time * 70) * 0.03 * part.stress;
    else this.body.position.x = 0;

    if (this.lever) {
      // Underdamped spring, so the lever slams over and shivers.
      const target = part.closed ? -0.55 : 0.55;
      const h = Math.min(dt, 1 / 60);
      this.leverSpeed += ((target - this.leverAngle) * 900 - this.leverSpeed * 26) * h;
      this.leverAngle += this.leverSpeed * h;
      this.lever.rotation.z = this.leverAngle;
    }
    if (part.failed && !this.burnt) this.char();

    if (this.bulb && this.halo && this.pool && this.spec.kind === 'led') {
      const spec = LEDS[this.spec.colour];
      const amps = Math.max(load.amps, 0);
      let b = part.failed || amps < 1e-5 ? 0 : Math.min((amps / spec.normalAmps) ** 0.55, 1.7);
      if (amps > spec.maxAmps && !calm) b *= 0.85 + 0.15 * Math.sin(time * 55);
      this.brightness = ease(this.brightness, b, 30, dt);
      this.bulb.emissiveIntensity = this.brightness * 0.95;
      (this.halo.material as THREE.SpriteMaterial).opacity = Math.min(this.brightness, 1) * 0.6;
      this.halo.scale.setScalar(1.8 + this.brightness * 3.6);
      (this.pool.material as THREE.MeshBasicMaterial).opacity = Math.min(this.brightness, 1.3) * 0.6;
    }
  }

  setLeverPull(amount: number) { if (this.lever) this.lever.rotation.z = this.leverAngle + amount; }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.name !== 'outline' && m.name !== 'shadow') m.geometry.dispose();
    });
  }
}

/** Dark ring shown under a terminal target. */
export const targetRing = () => new THREE.InstancedMesh(
  new THREE.TorusGeometry(0.27, 0.05, 6, 20).rotateX(Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffd23e, depthTest: false, transparent: true, opacity: 0.95 }), 64,
);
export { INK };
