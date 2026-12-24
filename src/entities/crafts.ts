import * as THREE from 'three';
import { K, RGB, hex, mulc } from '../mesh/geo';
import { damp } from '../core/rng';
import { flat, sculpt } from './figure';

const grp = (p: THREE.Object3D, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
/** A little boat that rides on the mist. Origin at the waterline, +z is the bow. */
export class Skiff {
  root = new THREE.Group(); mat = flat(); private hull: THREE.Group; private sail: THREE.Group; seat = 0.18; tilt = 0; private belly = 0.6;
  constructor() {
    const m = this.mat, h = (this.hull = grp(this.root, 0, 0, 0)), wood = hex(0x8a5a34), dk = hex(0x5c3a22);
    sculpt(m, (g) => {
      const N = 11, ribs: [number, number, number][] = []; for (let i = 0; i <= N; i++) { const t = i / N, w = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.62 + (t < 0.1 ? 0.3 * (1 - t * 10) : 0); ribs.push([-1.35 + t * 2.85, w, Math.pow(Math.abs(t - 0.42) * 1.72, 2.4) * 0.52]); }
      for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const f = (q: number, r: [number, number, number]): number[] => { const a = q / 4; return [s * r[1] * Math.sin(Math.min(1, a * 1.25) * 1.57), r[2] - 0.3 + a * a * 0.62, r[0]]; }; const a = f(k, ribs[i]), b = f(k + 1, ribs[i]), c = f(k + 1, ribs[i + 1]), d = f(k, ribs[i + 1]), col = mulc(k === 3 ? hex(0x2f7d80) : wood, 0.86 + ((i * 7 + k * 3) % 5) * 0.07); g.pen(K.WOOD, 0.25); if (s > 0) { g.quad(a, b, c, d, col); g.quad(d, c, b, a, mulc(col, 0.62)); } else { g.quad(d, c, b, a, col); g.quad(a, b, c, d, mulc(col, 0.62)); } }
      g.pen(K.WOOD, 0.3); for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const a = ribs[i], b = ribs[i + 1]; g.ball(s * (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5 + 0.34, (a[0] + b[0]) * 0.5, 0.05, 0.045, 0.17, dk, 6, 4); } for (const z of [-0.62, 0.42]) g.box(0, 0.1, z, 0.5, 0.03, 0.14, 0.02, mulc(wood, 1.15)); g.box(0, -0.18, 0.0, 0.33, 0.02, 1.0, 0.01, mulc(wood, 0.7));
      g.ball(0, 0.78, 1.52, 0.045, 0.19, 0.06, dk, 7, 5); g.pen(K.METAL, 0.8); g.lathe(0, 0.95, 1.52, [[0.07, 0], [0.09, 0.05], [0.07, 0.17], [0.02, 0.22]], 7, hex(0xc9963f)); g.pen(K.FLAME, 0, 0.8); g.ball(0, 1.04, 1.52, 0.055, 0.06, 0.055, hex(0xffb052), 7, 5); g.pen(K.WOOD, 0.2); g.lathe(0, -0.1, 0.28, [[0.055, 0], [0.045, 1.2], [0.03, 2.5]], 7, dk);
    }, h);
    this.sail = grp(h, 0, 0.55, 0.28); sculpt(m, (g) => {
      const cloth: RGB = hex(0xefe2c4), st: RGB = hex(0xb8432e); g.pen(K.WOOD, 0.2); g.ball(0, 1.78, 0, 0.82, 0.035, 0.035, dk, 9, 4); g.ball(0, 0.08, 0, 0.72, 0.035, 0.035, dk, 9, 4); g.pen(K.CLOTH, 0.05); const C = 8, Rw = 7, p = (i: number, j: number): number[] => { const u = i / C - 0.5, v = j / Rw; return [u * 1.5 * (0.88 + v * 0.14), 0.1 + v * 1.66, Math.cos(u * 3.0) * Math.sin(v * 3.14) * 0.3 + 0.02]; };
      for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) { const c = Math.abs(i - 3.5) < 1 && j > 1 && j < 5 ? hex(0xd9a441) : i % 4 === 1 || i % 4 === 2 ? cloth : st; g.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), c); g.quad(p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j), mulc(c, 0.8)); }
    }, this.sail);
  }
  update(dt: number, sp: number, turn: number) { const t = performance.now() * 0.001; this.tilt += (turn - this.tilt) * damp(3, dt); this.belly += (0.35 + Math.min(1, sp / 12) * 0.9 - this.belly) * damp(2, dt); this.hull.position.y = Math.sin(t * 1.1) * 0.07; this.hull.rotation.set(Math.sin(t * 0.9) * 0.025 - Math.min(0.1, sp * 0.008), 0, -this.tilt * 0.22 + Math.sin(t * 0.7) * 0.03); this.sail.scale.z = this.belly; this.sail.rotation.y = this.tilt * 0.4; this.seat = 0.0 + this.hull.position.y; }
}
/** Striped hot-air balloon with a wicker basket. Origin at the floor of the basket. */
export class Balloon {
  root = new THREE.Group(); mat = flat(); private bag: THREE.Group; private flame: THREE.Mesh; burn = 0;
  constructor(kind = 0) {
    const m = this.mat, P = [[0xb8432e, 0xefe2c4], [0x2f6f92, 0xe0c878], [0x54407e, 0xe9a3b4], [0xd9a441, 0xefe2c4], [0xe9a3b4, 0xf6efe0]][kind % 5].map(hex) as [RGB, RGB];
    sculpt(m, (g) => { g.pen(K.WOOD, 0.1); for (let i = 0; i < 6; i++) for (const [x, z, sx, sz] of [[0, 0.62, 0.66, 0.05], [0, -0.62, 0.66, 0.05], [0.62, 0, 0.05, 0.66], [-0.62, 0, 0.05, 0.66]]) g.box(x, 0.08 + i * 0.125, z, sx, 0.055, sz, 0.03, mulc(hex(0xb08046), 0.85 + ((i + (x ? 1 : 0)) % 2) * 0.22)); g.box(0, 0.02, 0, 0.64, 0.04, 0.64, 0.02, hex(0x7a5230)); g.pen(K.CLOTH, 0.05); for (const [x, z, sx, sz] of [[0, 0.62, 0.7, 0.085], [0, -0.62, 0.7, 0.085], [0.62, 0, 0.085, 0.7], [-0.62, 0, 0.085, 0.7]]) g.box(x, 0.8, z, sx, 0.05, sz, 0.045, P[0]); g.pen(K.WOOD, 0.05); for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) for (let i = 0; i < 14; i++) { const t = i / 13; g.box(x * (1 + t * 0.12), 0.85 + t * 1.75, z * (1 + t * 0.12), 0.016, 0.07, 0.016, 0.006, hex(0x6a5238)); } g.pen(K.CLOTH, 0.05); for (const [x, z] of [[0.72, 0.3], [-0.72, -0.2], [0.2, 0.72]]) g.ball(x, 0.42, z, 0.12, 0.17, 0.12, hex(0xc8b48a), 8, 6); g.pen(K.METAL, 0.8); g.lathe(0, 1.95, 0, [[0.05, 0], [0.16, 0.08], [0.14, 0.2]], 8, hex(0xc9963f), 1, 0, false); }, this.root);
    this.bag = grp(this.root, 0, 2.55, 0); sculpt(m, (g) => { g.pen(K.CLOTH, 0.25); const SEG = 16, R = 12, prof = (t: number): [number, number] => { const a = t * Math.PI * 0.93 + 0.2; return [Math.sin(a) * 2.05 * (t < 0.3 ? 0.72 + t * 0.93 : 1), t * 4.35 - Math.cos(a) * 0.18]; }; for (let j = 0; j < R; j++) for (let i = 0; i < SEG; i++) { const a0 = (i / SEG) * 6.2832, a1 = ((i + 1) / SEG) * 6.2832, p = (a: number, t: number): number[] => { const [r, y] = prof(t); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, band = j === 6 || j === 7, c = band ? hex(0xe0c878) : i & 1 ? P[0] : P[1], q = 0.92 + ((i * 5 + j) % 3) * 0.05; const am = (a0 + a1) / 2, bul = (a: number[], b: number[]): number[] => [(a[0] + b[0]) / 2 + Math.cos(am) * 0.09, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + Math.sin(am) * 0.09]; const A = p(a0, j / R), B = p(a1, j / R), C = p(a1, (j + 1) / R), D = p(a0, (j + 1) / R), E = bul(A, B), F = bul(D, C), cc = mulc(c, q); g.quad(A, D, F, E, cc); g.quad(E, F, C, B, cc); } g.pen(K.WOOD, 0.1); g.lathe(0, -0.16, 0, [[0.52, 0], [0.55, 0.05], [0.5, 0.12]], 14, hex(0x6a4a30), 1, 0, false); }, this.bag);
    this.flame = sculpt(m, (g) => { g.pen(K.FLAME, 0, 1); g.lathe(0, 0, 0, [[0.05, 0], [0.12, 0.14], [0.07, 0.36], [0.005, 0.6]], 8, hex(0xffa63c)); }, this.root, 0, 2.1, 0);
  }
  update(dt: number) { const t = performance.now() * 0.001; this.burn = Math.max(0, this.burn - dt); this.bag.rotation.set(Math.sin(t * 0.6) * 0.03, 0, Math.cos(t * 0.5) * 0.03); this.flame.scale.set(1, this.burn > 0 ? 1.2 + Math.sin(t * 40) * 0.2 : 0.35 + Math.sin(t * 17) * 0.06, 1); }
}
