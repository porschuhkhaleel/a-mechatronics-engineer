import * as THREE from 'three';

interface Bit { p: THREE.Vector3; v: THREE.Vector3; life: number; age: number; size: number; colour: THREE.Color; kind: 'smoke' | 'spark' | 'paper'; spin: number }

const MAX = 160;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Smoke, sparks and confetti from two instanced meshes. */
export class Effects {
  private bits: Bit[] = [];
  private puffs: THREE.InstancedMesh;
  private chips: THREE.InstancedMesh;
  private embers: THREE.InstancedMesh;
  calm = false;
  /** Where up is. In front of a wall that is along the wall. */
  wall = false;
  /** Things fly in desk directions; a wall is a desk stood on its edge. */
  private go(x: number, y: number, z: number) { return this.wall ? new THREE.Vector3(x, z + 0.6, -y) : new THREE.Vector3(x, y, z); }

  constructor(scene: THREE.Object3D) {
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geo, mat, MAX);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.count = 0; mesh.frustumCulled = false; mesh.raycast = () => {};
      scene.add(mesh);
      return mesh;
    };
    this.puffs = make(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.32, depthWrite: false }));
    this.chips = make(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 7), new THREE.MeshLambertMaterial({ emissive: 0x2a2620 }));
    this.embers = make(new THREE.BoxGeometry(1, 0.3, 0.3), new THREE.MeshBasicMaterial());
  }

  private add(kind: Bit['kind'], at: THREE.Vector3, v: THREE.Vector3, life: number, size: number, colour: number) {
    if (this.bits.length < MAX) this.bits.push({ kind, p: at.clone(), v, life, age: 0, size, colour: new THREE.Color(colour), spin: rnd(-9, 9) });
  }
  smoke(at: THREE.Vector3, amount = 1, dark = false) {
    for (let i = 0; i < amount; i++) this.add('smoke', at, this.go(rnd(-0.4, 0.4), rnd(1.1, 2.1), rnd(-0.3, 0.3)), rnd(0.7, 1.3), rnd(0.3, 0.7), dark ? 0x3a3633 : 0xa9a59c);
  }
  sparks(at: THREE.Vector3, amount = 18) {
    for (let i = 0; i < (this.calm ? amount / 3 : amount); i++) this.add('spark', at, this.go(rnd(-5, 5), rnd(2, 8), rnd(-4, 5)), rnd(0.25, 0.6), rnd(0.09, 0.2), i % 2 ? 0xffb347 : 0xfff2cf);
  }
  /** Hole-punch dots. The department has no budget for real confetti. */
  confetti(at: THREE.Vector3) {
    const colours = [0xd8ceb4, 0xe2dac4, 0xc9b45a, 0xd8ceb4, 0x8b9aa6, 0xa8553f];
    for (let i = 0; i < (this.calm ? 12 : 70); i++) this.add('paper', at, this.go(rnd(-5, 5), rnd(5, 11), rnd(-3, 4)), rnd(1.5, 2.8), rnd(0.1, 0.19), colours[i % 6]);
  }

  update(dt: number) {
    const used = { smoke: 0, spark: 0, paper: 0 };
    const meshes = { smoke: this.puffs, spark: this.embers, paper: this.chips };
    this.bits = this.bits.filter((x) => (x.age += dt) < x.life);
    for (const x of this.bits) {
      if (x.kind === 'smoke') x.v.multiplyScalar(Math.exp(-0.9 * dt));
      else { x.v[this.wall ? 'z' : 'y'] += (x.kind === 'paper' ? 9 : 16) * dt * (this.wall ? 1 : -1); if (x.kind === 'paper') x.v.multiplyScalar(Math.exp(-1.3 * dt)); }
      x.p.addScaledVector(x.v, dt);
      if (x.kind !== 'smoke' && !this.wall && x.p.y < 0.05) { x.p.y = 0.05; x.v.set(0, 0, 0); }
      const f = x.age / x.life;
      const size = x.kind === 'smoke' ? x.size * (0.5 + f * 1.6) * (f > 0.7 ? (1 - f) / 0.3 : 1) : x.size * (f > 0.8 ? (1 - f) / 0.2 : 1);
      m.compose(x.p, q.setFromEuler(e.set(x.age * x.spin, x.age * x.spin * 0.6, 0)), s.setScalar(Math.max(size, 0.001)));
      const mesh = meshes[x.kind], i = used[x.kind]++;
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, x.colour);
    }
    for (const kind of ['smoke', 'spark', 'paper'] as const) {
      const mesh = meshes[kind];
      mesh.count = used[kind];
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }
  }
}
