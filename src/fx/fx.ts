import * as THREE from 'three';
import { Geo, K, RGB } from '../mesh/geo';
import { flat } from '../entities/figure';
import { LAYER } from '../render/pipeline';
import { World } from '../world/world';
import { P, Stage } from './stage';

const N = 420;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; s: number; life: number; max: number; g: number }
/** Little tumbling chips. */
export class Chips {
  mesh: THREE.InstancedMesh; private bits: Bit[] = []; private o = new THREE.Object3D(); private c = new THREE.Color(); private head = 0;
  constructor(private w: World) { const g = new Geo(); g.pen(K.STONE, 0.1); g.box(0, 0, 0, 0.5, 0.42, 0.5, 0.16, [1, 1, 1]); this.mesh = new THREE.InstancedMesh(g.build()!, flat(), N); this.mesh.layers.set(LAYER.DYN); this.mesh.frustumCulled = false; for (let i = 0; i < N; i++) { this.bits.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, s: 0, life: 0, max: 1, g: 14 }); this.mesh.setColorAt(i, this.c.setRGB(1, 1, 1)); } this.mesh.count = N; }
  emit(x: number, y: number, z: number, c: RGB, n: number, o: { sp?: number; up?: number; s?: number; g?: number; life?: number; spread?: number } = {}) {
    for (let k = 0; k < n; k++) { const i = (this.head = (this.head + 1) % N), b = this.bits[i], q = o.spread ?? 0.35, sp = o.sp ?? 1.6; b.x = x + (Math.random() * 2 - 1) * q; b.y = y + (Math.random() * 2 - 1) * q; b.z = z + (Math.random() * 2 - 1) * q; const a = Math.random() * 6.28; b.vx = Math.cos(a) * sp * Math.random(); b.vz = Math.sin(a) * sp * Math.random(); b.vy = (o.up ?? 2.6) * (0.4 + Math.random() * 0.8); b.s = (o.s ?? 0.09) * (0.5 + Math.random()); b.life = b.max = (o.life ?? 0.75) * (0.6 + Math.random() * 0.7); b.g = o.g ?? 13; b.rx = Math.random() * 6; b.ry = Math.random() * 6; const v = 0.8 + Math.random() * 0.45; this.mesh.setColorAt(i, this.c.setRGB(Math.sqrt(c[0]) * v, Math.sqrt(c[1]) * v, Math.sqrt(c[2]) * v)); }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) { const o = this.o; for (let i = 0; i < N; i++) { const b = this.bits[i]; if (b.life > 0) { b.life -= dt; b.vy -= b.g * dt; const ny = b.y + b.vy * dt; if (b.vy < 0 && this.w.opaque(Math.floor(b.x), Math.floor(ny - 0.02), Math.floor(b.z))) { b.vy *= -0.32; b.vx *= 0.6; b.vz *= 0.6; } else b.y = ny; b.x += b.vx * dt; b.z += b.vz * dt; b.rx += b.vx * dt * 5; b.ry += dt * 3; } const s = b.life > 0 ? b.s * Math.min(1, (b.life / b.max) * 2.6) : 0; o.position.set(b.x, b.y, b.z); o.rotation.set(b.rx, b.ry, 0); o.scale.setScalar(s); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); } this.mesh.instanceMatrix.needsUpdate = true; }
}

interface Puff { vx: number; vy: number; vz: number; s0: number; s1: number; max: number; r: number; g: number; b: number; a: number; add: number; wob: number }
/** Small everyday smoke, dust and sparks. They are drawn on the stage with the spells, so they fade into the ground like everything else. */
export class Puffs {
  constructor(private s: Stage) {}
  add(x: number, y: number, z: number, o: Partial<Puff>) { const add = !!o.add; this.s.bit({ k: add ? P.GLOW : P.SMOKE, x, y, z, vx: o.vx, vy: o.vy, vz: o.vz, life: o.max ?? 1, c: [o.r ?? 1, o.g ?? 1, o.b ?? 1], a: (o.a ?? 0.5) * (add ? 1 : 1.35), s0: (o.s0 ?? 0.1) * (add ? 1.5 : 1.15), s1: (o.s1 ?? 0.3) * (add ? 1.5 : 1.15), curl: (o.wob ?? 0) * 0.45, spin: (Math.random() - 0.5) * 1.2 }); }
  smoke(x: number, y: number, z: number, big = 1) { const R = Math.random; this.s.bit({ k: P.SMOKE, x: x + (R() - 0.5) * 0.15, y, z: z + (R() - 0.5) * 0.15, vx: 0.28 + R() * 0.12, vy: 0.62, vz: 0.12, life: 4.2 + R(), c: [0.74, 0.74, 0.77], a: 0.46, s0: 0.13 * big, s1: (0.75 + R() * 0.35) * big, curl: 0.22, spin: (R() - 0.5) * 0.7 }); }
  dust(x: number, y: number, z: number, n = 4, c: RGB = [0.62, 0.53, 0.41]) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 0.6 + Math.random() * 0.7; this.s.bit({ k: P.SMOKE, x: x + Math.cos(a) * 0.12, y: y + 0.06, z: z + Math.sin(a) * 0.12, vx: Math.cos(a) * v, vy: 0.3 + Math.random() * 0.35, vz: Math.sin(a) * v, life: 0.5 + Math.random() * 0.4, c, a: 0.55, s0: 0.06, s1: 0.2 + Math.random() * 0.12, drag: 2.4, spin: Math.random() - 0.5 }); } }
  spark(x: number, y: number, z: number, c: RGB, v = 1, life = 0.7, s = 0.05) { const R = Math.random; this.s.bit({ k: P.STITCH, x, y, z, vx: (R() - 0.5) * v, vy: R() * v, vz: (R() - 0.5) * v, life: life * (0.7 + R() * 0.6), c, s0: s * 1.7, s1: s * 0.5, drag: 1.2, spin: (R() - 0.5) * 7 }); }
}

/** Ambient life: falling leaves, birds, sails, smoke, fireflies. */
export class Birds {
  group = new THREE.Group(); private b: { m: THREE.Group; l: THREE.Object3D; r: THREE.Object3D; a: number; rad: number; h: number; sp: number; f: number }[] = [];
  constructor(n = 7) { const mat = flat(); for (let i = 0; i < n; i++) { const m = new THREE.Group(); const g = new Geo(); g.pen(K.CLOTH, 0.05); g.ball(0, 0, 0, 0.055, 0.05, 0.16, [0.93, 0.9, 0.85], 7, 5); g.ball(0, 0.02, 0.15, 0.045, 0.04, 0.05, [0.95, 0.92, 0.88], 6, 4); g.box(0, 0, 0.21, 0.01, 0.01, 0.03, 0.004, [0.85, 0.55, 0.2]); const bm = new THREE.Mesh(g.build()!, mat); bm.layers.set(LAYER.DYN); m.add(bm); const wing = (s: number) => { const p = new THREE.Group(); const q = new Geo(); q.pen(K.CLOTH, 0.05); q.quad([0, 0, 0.07], [s * 0.3, 0.01, 0.03], [s * 0.34, 0, -0.05], [0, 0, -0.08], [0.88, 0.85, 0.8]); q.quad([0, -0.004, -0.08], [s * 0.34, -0.004, -0.05], [s * 0.3, 0.006, 0.03], [0, -0.004, 0.07], [0.7, 0.68, 0.66]); const wm = new THREE.Mesh(q.build()!, mat); wm.layers.set(LAYER.DYN); p.add(wm); m.add(p); return p; }; const l = wing(-1), r = wing(1); this.group.add(m); this.b.push({ m, l, r, a: i * 0.32 + Math.random() * 0.2, rad: 15 + Math.random() * 5, h: 47 + Math.random() * 3, sp: 0.2, f: Math.random() * 6 }); } }
  update(t: number, night: number, x = 33, z = 33) { this.group.visible = night < 0.7; for (const b of this.b) { const a = b.a + t * b.sp, r = b.rad + Math.sin(t * 0.21 + b.f) * 3; b.m.position.set(x + Math.cos(a) * r, b.h + Math.sin(t * 0.4 + b.f) * 1.4 - 3, z + Math.sin(a) * r); b.m.rotation.set(0, -a, -0.35); const glide = Math.sin(t * 0.6 + b.f) > 0.2, w = glide ? 0.18 : Math.sin(t * 11 + b.f) * 0.75; b.l.rotation.z = -w; b.r.rotation.z = w; } }
}
export function makeSails(mat: THREE.Material) {
  const g = new Geo(), wood: RGB = [0.42, 0.28, 0.18], cloth: RGB = [0.92, 0.85, 0.7]; g.pen(K.WOOD, 0.1); g.lathe(0, 0, 0, [[0.2, -0.1], [0.26, 0.05], [0.2, 0.2], [0.03, 0.27]], 8, wood);
  // built flat around local y then tipped to face +z
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2, m = new THREE.Matrix4().makeRotationY(a); g.m = m; g.pen(K.WOOD, 0.1); g.box(1.75, 0.1, 0, 1.75, 0.05, 0.05, 0.02, wood); for (let i = 0; i < 6; i++) g.box(1.05 + i * 0.46, 0.12, 0.3, 0.022, 0.018, 0.34, 0.008, wood); g.box(2.2, 0.12, 0.64, 1.2, 0.018, 0.022, 0.008, wood); g.pen(K.CLOTH, 0.05); for (let i = 0; i < 5; i++) { const x0 = 1.07 + i * 0.46, x1 = x0 + 0.42, y = 0.155; g.quad([x0, y, 0.6], [x1, y, 0.6], [x1, y + 0.05, 0.06], [x0, y + 0.05, 0.06], cloth, 1, 1, 0.92, 0.92); } g.m = null; }
  const mesh = new THREE.Mesh(g.build()!, mat); mesh.rotation.x = Math.PI / 2; mesh.layers.set(LAYER.DYN); const spin = new THREE.Group(); spin.add(mesh); return spin;
}
