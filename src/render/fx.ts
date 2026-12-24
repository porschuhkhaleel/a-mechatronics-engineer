import * as THREE from 'three';
import { gradientMap } from './sculpt';

interface Bit { p: THREE.Vector3; v: THREE.Vector3; life: number; age: number; size: number; colour: THREE.Color; kind: 'smoke' | 'spark' | 'paper'; spin: number }

const MAX = 160;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Smoke, sparks and confetti from two instanced meshes. */
export class Effects {
  private bits: Bit[] = [];
  private puffs: THREE.InstancedMesh;
  private chips: THREE.InstancedMesh;
  calm = false;

  constructor(scene: THREE.Object3D) {
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geo, mat, MAX);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.count = 0; mesh.frustumCulled = false; mesh.raycast = () => {};
      scene.add(mesh);
      return mesh;
    };
    this.puffs = make(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshToonMaterial({ gradientMap, transparent: true, opacity: 0.85 }));
    this.chips = make(new THREE.BoxGeometry(1, 0.12, 0.7), new THREE.MeshBasicMaterial());
  }

  private add(kind: Bit['kind'], at: THREE.Vector3, v: THREE.Vector3, life: number, size: number, colour: number) {
    if (this.bits.length < MAX) this.bits.push({ kind, p: at.clone(), v, life, age: 0, size, colour: new THREE.Color(colour), spin: rnd(-9, 9) });
  }
  smoke(at: THREE.Vector3, amount = 1, dark = false) {
    for (let i = 0; i < amount; i++) this.add('smoke', at, new THREE.Vector3(rnd(-0.4, 0.4), rnd(1.1, 2.1), rnd(-0.3, 0.3)), rnd(0.7, 1.3), rnd(0.3, 0.7), dark ? 0x4a4152 : 0xd9d4e2);
  }
  sparks(at: THREE.Vector3, amount = 18) {
    for (let i = 0; i < (this.calm ? amount / 3 : amount); i++) this.add('spark', at, new THREE.Vector3(rnd(-5, 5), rnd(2, 8), rnd(-4, 5)), rnd(0.25, 0.6), rnd(0.09, 0.2), i % 2 ? 0xffe45c : 0xffffff);
  }
  confetti(at: THREE.Vector3) {
    const colours = [0xe8352b, 0xffc928, 0x37c2b4, 0x7b5cc4, 0xff8a3d, 0xffffff];
    for (let i = 0; i < (this.calm ? 14 : 90); i++) this.add('paper', at, new THREE.Vector3(rnd(-5, 5), rnd(5, 11), rnd(-3, 4)), rnd(1.5, 2.8), rnd(0.13, 0.26), colours[i % 6]);
  }

  update(dt: number) {
    let a = 0, b = 0;
    this.bits = this.bits.filter((x) => (x.age += dt) < x.life);
    for (const x of this.bits) {
      if (x.kind === 'smoke') x.v.multiplyScalar(Math.exp(-0.9 * dt));
      else { x.v.y -= (x.kind === 'paper' ? 9 : 16) * dt; if (x.kind === 'paper') x.v.multiplyScalar(Math.exp(-1.3 * dt)); }
      x.p.addScaledVector(x.v, dt);
      if (x.kind !== 'smoke' && x.p.y < 0.05) { x.p.y = 0.05; x.v.set(0, 0, 0); }
      const f = x.age / x.life;
      const size = x.kind === 'smoke' ? x.size * (0.5 + f * 1.6) * (f > 0.7 ? (1 - f) / 0.3 : 1) : x.size * (f > 0.8 ? (1 - f) / 0.2 : 1);
      m.compose(x.p, q.setFromEuler(e.set(x.age * x.spin, x.age * x.spin * 0.6, 0)), s.setScalar(Math.max(size, 0.001)));
      const mesh = x.kind === 'smoke' ? this.puffs : this.chips, i = x.kind === 'smoke' ? a++ : b++;
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, x.colour);
    }
    this.puffs.count = a; this.chips.count = b;
    this.puffs.instanceMatrix.needsUpdate = this.chips.instanceMatrix.needsUpdate = true;
    this.puffs.instanceColor!.needsUpdate = this.chips.instanceColor!.needsUpdate = true;
  }
}
