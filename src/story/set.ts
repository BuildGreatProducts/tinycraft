import * as THREE from 'three';
import { GloamModel, flat, sculpt } from '../entities/figure';
import { K, hex, mulc } from '../mesh/geo';

/** Small pieces of scenery that belong to the stories, and not to the blocks. */
export type Piece = { root: THREE.Object3D; update?(dt: number, t: number): void };
const paint = flat();
const W = hex(0x7a5636), W2 = hex(0x5a3c26), STRAW = hex(0xd2a350), CREAM = hex(0xf2e6c8), RED = hex(0xb8432e), IRON = hex(0x3a3c44), GOLD = hex(0xe0ad4c);
const own = (r: THREE.Object3D) => r;
export const PIECES: Record<string, () => Piece> = {
  /** a straw skep on a little table */
  hive() { const r = new THREE.Group(); sculpt(paint, (g) => { g.pen(K.WOOD, 0.1); g.box(0, 0.3, 0, 0.34, 0.035, 0.34, 0.02, W); for (const x of [-0.25, 0.25]) for (const z of [-0.25, 0.25]) g.box(x, 0.13, z, 0.035, 0.15, 0.035, 0.01, W2); g.pen(K.LEAF, 0.1); for (let i = 0; i < 7; i++) { const q = i / 7, w = 0.3 * Math.sqrt(1 - q * q * 0.9); g.lathe(0, 0.34 + i * 0.075, 0, [[w * 0.94, 0, 0.7], [w, 0.03], [w * 0.92, 0.075, 0.8]], 14, mulc(STRAW, 0.92 + (i & 1) * 0.14), 1, 0, i === 6); } g.ball(0, 0.88, 0, 0.05, 0.04, 0.05, STRAW, 8, 5); g.pen(K.SKIN, 0); g.ball(0, 0.4, 0.28, 0.055, 0.04, 0.03, hex(0x2a1a10), 8, 5, 1); }, r); return { root: own(r) }; },
  /** a corner lamp with one fat candle in it */
  candle() { const r = new THREE.Group(); sculpt(paint, (g) => { g.pen(K.METAL, 0.5); g.lathe(0, 0, 0, [[0.14, 0, 0.7], [0.12, 0.05], [0.05, 0.12], [0.04, 0.9], [0.12, 0.96], [0.15, 1]], 10, IRON); g.pen(K.SKIN, 0.2); g.lathe(0, 1, 0, [[0.09, 0, 0.8], [0.085, 0.2], [0.05, 0.23], [0.01, 0.22]], 10, CREAM); }, r); const f = sculpt(paint, (g) => { g.pen(K.FLAME, 0, 1); g.lathe(0, 1.24, 0, [[0.01, 0], [0.045, 0.05], [0.03, 0.12], [0.004, 0.2]], 8, hex(0xffb858)); }, r); return { root: r, update: (_d, t) => { f.scale.set(1 + Math.sin(t * 11) * 0.08, 1 + Math.sin(t * 7.3) * 0.12, 1); } }; },
  /** two poles and a ribbon between them */
  ribbon() { const r = new THREE.Group(); sculpt(paint, (g) => { g.pen(K.WOOD, 0.15); for (const s of [-1, 1]) { g.box(s * 1.7, 1.1, 0, 0.055, 1.1, 0.055, 0.02, W); g.pen(K.METAL, 0.7); g.ball(s * 1.7, 2.26, 0, 0.09, 0.09, 0.09, GOLD, 8, 6); g.pen(K.WOOD, 0.15); } }, r); const flags: THREE.Mesh[] = []; for (let i = 0; i < 9; i++) { const k = (i + 0.5) / 9, x = -1.7 + k * 3.4, y = 2.12 - Math.sin(k * Math.PI) * 0.34; flags.push(sculpt(paint, (g) => { g.pen(K.CLOTH, 0.05); g.box(0, -0.12, 0, 0.13, 0.12, 0.012, 0.008, [RED, CREAM, hex(0x2f7d80)][i % 3]); g.box(0, 0.0, 0, 0.2, 0.015, 0.015, 0.006, CREAM); }, r, x, y, 0)); } return { root: r, update: (_d, t) => flags.forEach((f, i) => (f.rotation.x = Math.sin(t * 3.2 + i * 0.8) * 0.35)) }; },
  /** a bare old tree */
  bare() { const r = new THREE.Group(); sculpt(paint, (g) => { g.pen(K.WOOD, 0.05); const c = hex(0x6a5444), limb = (x: number, y: number, z: number, dx: number, dy: number, dz: number, l: number, w: number, d: number, s: number) => { let px = x, py = y, pz = z; const n = 5; for (let i = 0; i < n; i++) { const k = i / n, q = w * (1 - k * 0.45); g.ball(px, py, pz, q, q * 1.25, q, mulc(c, 0.9 + ((i + s) & 1) * 0.12), 7, 5, 0.75); px += (dx * l) / n; py += (dy * l) / n + 0.02 * i; pz += (dz * l) / n; } if (d > 0) for (let i = 0; i < 3; i++) { const a = s * 1.7 + i * 2.1, sp = 0.75; const X = dx * 0.5 + Math.cos(a) * sp, Y = dy * 0.6 + 0.35, Z = dz * 0.5 + Math.sin(a) * sp, q = Math.hypot(X, Y, Z); limb(px, py, pz, X / q, Y / q, Z / q, l * 0.68, w * 0.55, d - 1, s + i + 1); } };
    g.lathe(0, 0, 0, [[0.62, 0, 0.6], [0.42, 0.25, 0.85], [0.33, 0.7]], 9, c); limb(0, 0.6, 0, 0.05, 1, 0.02, 1.9, 0.33, 3, 1); }, r); return { root: r }; },
  /** a lectern with a thick book chained to it */
  book() { const r = new THREE.Group(); sculpt(paint, (g) => { g.pen(K.WOOD, 0.15); g.box(0, 0.36, 0, 0.07, 0.36, 0.07, 0.02, W2); g.box(0, 0.05, 0, 0.24, 0.05, 0.2, 0.02, W); g.box(0, 0.75, 0, 0.3, 0.035, 0.22, 0.02, W); g.pen(K.CLOTH, 0.05); g.box(0, 0.82, 0, 0.25, 0.045, 0.18, 0.015, hex(0x7a2f35)); for (const s of [-1, 1]) g.box(s * 0.115, 0.868, 0, 0.11, 0.012, 0.155, 0.006, CREAM); }, r); return { root: r }; },
  /** a sherbet stall */
  stall() { const r = new THREE.Group(); sculpt(paint, (g) => { g.pen(K.WOOD, 0.1); g.box(0, 0.42, 0, 0.75, 0.06, 0.34, 0.02, W); g.box(0, 0.2, 0.28, 0.72, 0.2, 0.03, 0.01, hex(0x3a7a8a)); for (const x of [-0.7, 0.7]) for (const z of [-0.3, 0.3]) g.box(x, 0.8, z, 0.035, 0.8, 0.035, 0.01, W2); g.pen(K.CLOTH, 0.05); for (let i = 0; i < 6; i++) g.box(-0.7 + i * 0.28, 1.6, 0, 0.14, 0.03, 0.5, 0.015, i & 1 ? CREAM : RED); g.pen(K.SKIN, 0.6); for (let i = 0; i < 4; i++) g.lathe(-0.5 + i * 0.32, 0.48, 0.02, [[0.05, 0], [0.075, 0.12], [0.08, 0.16]], 9, [hex(0xf08a9a), hex(0xf4c060), hex(0xf08a9a), CREAM][i]); }, r); return { root: r }; },
  /** a gloam no bigger than a loaf */
  smudge() { const m = new GloamModel(); m.root.scale.setScalar(0.52); const inner = m.root, r = new THREE.Group(); r.add(inner); return { root: r, update: (dt) => m.update(dt, 0, true) }; },
  /** the great tapestry: a frame with cloth in it. The cloth is painted on from outside */
  frame() { const r = new THREE.Group(); sculpt(paint, (g) => { g.pen(K.WOOD, 0.15); for (const s of [-1, 1]) { g.box(s * 1.75, 1.35, 0, 0.08, 1.35, 0.08, 0.02, W); g.box(s * 1.75, 0.06, 0, 0.12, 0.06, 0.42, 0.02, W2); g.pen(K.METAL, 0.7); g.ball(s * 1.75, 2.78, 0, 0.11, 0.11, 0.11, GOLD, 8, 6); g.pen(K.WOOD, 0.15); } g.box(0, 2.6, 0, 1.75, 0.07, 0.07, 0.02, W); g.box(0, 0.34, 0, 1.75, 0.07, 0.07, 0.02, W); g.pen(K.CLOTH, 0.02); g.box(0, 1.47, -0.03, 1.62, 1.07, 0.02, 0.01, hex(0xd8c8a0)); }, r); return { root: r }; },
};

/** One long piece of yarn, held up by everybody along it. It sags between them until they pull. */
export class Rope {
  m: THREE.Mesh<THREE.TubeGeometry, THREE.MeshBasicMaterial>; private sag = 1; pull = 0; private drawn = -1; private map: THREE.CanvasTexture;
  constructor(private hands: THREE.Vector3[]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d')!; c.fillStyle = '#f0b848'; c.fillRect(0, 0, 32, 32); for (const [w, s] of [[11, '#a86a1e'], [4, '#fff0b8']] as const) { c.strokeStyle = s; c.lineWidth = w; const o = w > 5 ? 0 : 14; for (const d of [-32, 0, 32]) { c.beginPath(); c.moveTo(d + o - 8, 40); c.lineTo(d + o + 40, -8); c.stroke(); } }
    this.map = new THREE.CanvasTexture(cv); this.map.wrapS = this.map.wrapT = THREE.RepeatWrapping; this.map.colorSpace = THREE.SRGBColorSpace; this.map.repeat.set(170, 1); this.m = new THREE.Mesh(this.shape(1), new THREE.MeshBasicMaterial({ map: this.map })); this.m.layers.set(1); this.m.frustumCulled = false;
  }
  private shape(s: number) { const p: THREE.Vector3[] = [], h = this.hands; h.forEach((a, i) => { p.push(a); const b = h[i + 1]; if (b) for (const k of [0.3, 0.5, 0.7]) p.push(a.clone().lerp(b, k).add(new THREE.Vector3(0, -a.distanceTo(b) * 0.16 * s * (k === 0.5 ? 1 : 0.84), 0))); }); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'centripetal'), 220, 0.05, 6); }
  update(dt: number, t: number) {
    this.sag += ((this.pull ? 0.04 : 1) - this.sag) * Math.min(1, dt * (this.pull ? 7 : 2)); const s = this.sag + (this.pull ? Math.sin(t * 34) * 0.05 * Math.max(0, 1 - this.pull * 0.4) : Math.sin(t * 1.7) * 0.05); if (this.pull) { this.pull += dt; this.map.offset.x = -Math.min(1, this.pull * 0.5) * 6; } if (Math.abs(s - this.drawn) > 0.004) { this.m.geometry.dispose(); this.m.geometry = this.shape(s); this.drawn = s; }
    const b = this.pull ? 1.5 + 1.6 * Math.exp(-this.pull * 0.8) : 0.95; this.m.material.color.setScalar(b);
  }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.m.material.dispose(); this.map.dispose(); }
}
