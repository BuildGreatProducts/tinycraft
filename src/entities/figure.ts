import * as THREE from 'three';
import { Geo, K, RGB, hex, mixc, mulc } from '../mesh/geo';
import { emitBlock } from '../mesh/shapes';
import { worldMaterial } from '../render/materials';
import { LAYER } from '../render/pipeline';
import { damp } from '../core/rng';

const G = new Geo();
/** Build one mesh from pen strokes. */
export function sculpt(mat: THREE.Material, fn: (g: Geo) => void, parent?: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
  G.reset(); fn(G); const m = new THREE.Mesh(G.build()!, mat); m.position.set(x, y, z); m.layers.set(LAYER.DYN); parent?.add(m); return m;
}
const grp = (p: THREE.Object3D, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
export const flat = () => worldMaterial(false);

const SKIN = [hex(0xc68a62), hex(0xab7148), hex(0x764a31), hex(0xcf9a74), hex(0x8f5e3e)];
export interface Look { skin: number; coat: RGB; under: RGB; trim: RGB; hat: 'hood' | 'straw' | 'cap' | 'bun' | 'beard' | 'scarf' | 'fur' | 'turban' | 'witch' | 'flower' | 'helm'; hair: RGB; scale?: number }

/** A hand-painted figurine, local +z is forward. Feet at y = 0. */
export class Figure {
  root = new THREE.Group(); mat = flat(); body: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group; hand: THREE.Group; tail: THREE.Group | null = null;
  /** seated on something: 0 on foot, 1 astride */ astride = 0; phase = 0; amp = 0; swing = 0; squash = 0; private blink = 2; private eyes: THREE.Mesh; yaw = 0; talk = 0;
  constructor(public look: Look) {
    const m = this.mat, r = this.root, L = look, sk = SKIN[L.skin % 5]; const S = L.scale ?? 1; r.scale.setScalar(S);
    this.legL = grp(r, -0.1, 0.3, 0); this.legR = grp(r, 0.1, 0.3, 0);
    for (const l of [this.legL, this.legR]) sculpt(m, (g) => { g.pen(K.CLOTH, 0.05); g.box(0, -0.12, 0, 0.068, 0.14, 0.075, 0.035, mulc(L.under, 0.72)); g.pen(K.WOOD, 0.25); g.box(0, -0.25, 0.025, 0.078, 0.055, 0.11, 0.035, hex(0x54382a)); }, l);
    const b = (this.body = grp(r, 0, 0.27, 0));
    sculpt(m, (g) => {
      g.pen(K.CLOTH, 0.05); // coat with a soft flare
      g.lathe(0, 0, 0, [[0.235, -0.05, 0.62], [0.25, 0.0, 0.8], [0.215, 0.14], [0.18, 0.28], [0.13, 0.38], [0.06, 0.41]], 12, L.coat);
      g.pen(K.CLOTH, 0.05); g.lathe(0, 0, 0, [[0.253, -0.045, 0.9], [0.263, -0.01], [0.254, 0.03, 0.9]], 12, L.trim, 1, 0, false);
      g.pen(K.WOOD, 0.25); g.lathe(0, 0, 0, [[0.219, 0.115, 0.8], [0.226, 0.135], [0.214, 0.158, 0.8]], 12, hex(0x5a3c28), 1, 0, false); g.pen(K.METAL, 0.7); g.box(0, 0.135, 0.222, 0.03, 0.025, 0.012, 0.008, hex(0xd0a24a));
      if (L.hat === 'hood') { // scarf + little lantern pack
        g.pen(K.CLOTH, 0.05); g.lathe(0, 0.33, 0, [[0.15, 0, 0.75], [0.185, 0.035], [0.18, 0.075], [0.12, 0.1, 0.85]], 12, L.trim); g.pen(K.WOOD, 0.15); g.box(0, 0.19, -0.23, 0.125, 0.13, 0.075, 0.04, hex(0x8a5c38)); g.box(0, 0.33, -0.23, 0.14, 0.035, 0.085, 0.03, hex(0x6f452a)); g.pen(K.CLOTH, 0.05); g.box(0, 0.39, -0.22, 0.17, 0.04, 0.045, 0.036, hex(0x7f8f6a)); g.pen(K.METAL, 0.7); g.box(0.165, 0.2, -0.24, 0.032, 0.05, 0.032, 0.012, hex(0xc9963f)); g.pen(K.FLAME, 0, 0.7); g.ball(0.165, 0.2, -0.24, 0.038, 0.034, 0.038, hex(0xffb052), 6, 4, 1);
      }
    }, b);
    this.armL = grp(b, -0.19, 0.33, 0); this.armR = grp(b, 0.19, 0.33, 0);
    for (const a of [this.armL, this.armR]) sculpt(m, (g) => { g.pen(K.CLOTH, 0.05); g.box(0, -0.085, 0, 0.055, 0.115, 0.06, 0.04, mulc(L.coat, 0.93)); g.box(0, -0.175, 0, 0.062, 0.022, 0.066, 0.018, L.trim); g.pen(K.SKIN, 0.15); g.ball(0, -0.225, 0, 0.05, 0.05, 0.05, sk, 7, 5, 0.85); }, a);
    this.hand = grp(this.armR, 0, -0.23, 0.02);
    const h = (this.head = grp(b, 0, 0.42, 0));
    sculpt(m, (g) => {
      g.pen(K.SKIN, 0.15); g.ball(0, 0.19, 0, 0.205, 0.195, 0.195, sk, 14, 10, 0.86); g.ball(0, 0.165, 0.2, 0.028, 0.024, 0.026, mixc(sk, hex(0xe08a6a), 0.35), 7, 5, 0.95); for (const s of [-1, 1]) g.ball(s * 0.115, 0.135, 0.157, 0.04, 0.026, 0.02, mixc(sk, hex(0xe0705a), 0.42), 7, 4, 1);
      g.pen(K.CLOTH, 0.05);
      if (L.hat === 'hood') {
        // pointed hood, open at the face
        const seg = 14, rows: [number, number, number, number][] = [[0.0, 0.232, 0.0, 0.62], [0.13, 0.252, -0.01, 0.62], [0.26, 0.236, -0.02, 0.72], [0.37, 0.165, -0.055, 1.05], [0.46, 0.085, -0.13, 3.2], [0.51, 0.036, -0.215, 3.2], [0.49, 0.006, -0.285, 3.2]]; const ids: number[][] = [];
        for (const [y, rr, z, open] of rows) { const row: number[] = []; for (let i = 0; i <= seg; i++) { const a = Math.PI / 2 + open + ((Math.PI * 2 - open * 2) * i) / seg; const e = i === 0 || i === seg; row.push(g.v(Math.cos(a) * rr * (e ? 1.05 : 1), y, z + Math.sin(a) * rr * (e ? 1.08 : 1), Math.cos(a), 0.25, Math.sin(a), e ? mulc(L.coat, 1.12) : L.coat, 0.82 + y * 0.45)); } ids.push(row); }
        for (let j = 0; j + 1 < ids.length; j++) for (let i = 0; i < seg; i++) g.q(ids[j][i], ids[j + 1][i], ids[j + 1][i + 1], ids[j][i + 1]);
        g.pen(K.LEAF, 0.05); for (let i = -2; i <= 2; i++) g.ball(i * 0.055, 0.318 - Math.abs(i) * 0.016, 0.148 - Math.abs(i) * 0.012, 0.045, 0.034, 0.04, L.hair, 6, 4, 0.8);
      } else {
        const hair = () => { g.pen(K.CLOTH, 0.1); g.ball(0, 0.225, -0.025, 0.218, 0.195, 0.205, L.hair, 12, 8, 0.75); };
        if (L.hat === 'straw') { hair(); g.pen(K.WOOD, 0.05); g.lathe(0, 0.285, 0, [[0.18, -0.01, 0.7], [0.37, -0.03, 0.85], [0.375, -0.005], [0.2, 0.03], [0.17, 0.1], [0.11, 0.135], [0.01, 0.14]], 14, hex(0xb8924a)); g.pen(K.CLOTH, 0.05); g.lathe(0, 0.285, 0, [[0.205, 0.022], [0.2, 0.055], [0.19, 0.068]], 14, L.trim, 1, 0, false); }
        else if (L.hat === 'cap') { hair(); g.pen(K.CLOTH, 0.05); g.lathe(0, 0.27, -0.01, [[0.222, 0, 0.8], [0.232, 0.045], [0.2, 0.12], [0.1, 0.17], [0.01, 0.18]], 12, L.trim); g.box(0, 0.285, 0.21, 0.12, 0.014, 0.07, 0.01, mulc(L.trim, 0.85)); }
        else if (L.hat === 'bun') { hair(); g.ball(0, 0.42, -0.07, 0.092, 0.085, 0.092, L.hair, 8, 6, 0.8); }
        else if (L.hat === 'beard') { g.pen(K.CLOTH, 0.1); g.ball(0, 0.205, -0.045, 0.216, 0.17, 0.19, L.hair, 12, 7, 0.75); g.ball(0, 0.06, 0.09, 0.15, 0.125, 0.12, L.hair, 10, 7, 0.8); g.ball(0, 0.125, 0.19, 0.085, 0.025, 0.03, mulc(L.hair, 1.1), 8, 4, 0.9); }
        else if (L.hat === 'fur') { hair(); g.pen(K.LEAF, 0.5); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.ball(Math.cos(a) * 0.19, 0.27 + Math.sin(a) * 0.03, Math.sin(a) * 0.19 - 0.02, 0.07, 0.06, 0.07, L.trim, 6, 5, 0.8); } g.pen(K.CLOTH, 0.05); g.lathe(0, 0.29, -0.02, [[0.19, 0, 0.8], [0.18, 0.08], [0.1, 0.15], [0.01, 0.17]], 12, L.coat); }
        else if (L.hat === 'turban') { hair(); g.pen(K.CLOTH, 0.05); for (let i = 0; i < 4; i++) g.lathe(0, 0.255 + i * 0.045, -0.01, [[0.19 - i * 0.03, -0.01, 0.75], [0.235 - i * 0.045, 0.03], [0.17 - i * 0.035, 0.065, 0.85]], 14, mulc(L.trim, 1 + (i & 1) * 0.12), 1, i, i === 3); g.pen(K.METAL, 0.8); g.ball(0, 0.32, 0.2, 0.026, 0.032, 0.016, hex(0xe8c45a), 7, 5); }
        else if (L.hat === 'witch') { hair(); g.pen(K.CLOTH, 0.1); g.lathe(0, 0.28, -0.01, [[0.2, -0.005, 0.7], [0.4, -0.03, 0.85], [0.4, -0.012], [0.21, 0.03]], 16, L.coat, 1, 0, false); for (let i = 0; i < 6; i++) { const t = i / 5; g.lathe(0.03 * t * t * 3, 0.3 + t * 0.34, -0.01 - t * t * 0.16, [[0.205 * (1 - t * 0.92), 0], [0.205 * (1 - Math.min(1, t + 0.2) * 0.92), 0.08]], 12, mulc(L.coat, 0.95 + (i & 1) * 0.08)); } g.lathe(0, 0.29, -0.01, [[0.214, 0], [0.205, 0.045]], 14, L.trim, 1, 0, false); }
        else if (L.hat === 'flower') { hair(); g.pen(K.LEAF, 0.4); for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; g.ball(Math.cos(a) * 0.2, 0.31, Math.sin(a) * 0.195 - 0.02, 0.042, 0.038, 0.042, i % 3 ? L.trim : hex(0xf6d67a), 7, 5); } g.ball(0, 0.36, -0.15, 0.1, 0.1, 0.09, L.hair, 8, 6, 0.8); }
        else if (L.hat === 'helm') { hair(); g.pen(K.METAL, 0.7); g.lathe(0, 0.22, -0.01, [[0.225, -0.02, 0.7], [0.232, 0.06], [0.2, 0.15], [0.1, 0.215], [0.02, 0.23]], 14, hex(0xb8bcc4)); g.lathe(0, 0.24, -0.01, [[0.24, 0], [0.24, 0.03]], 14, L.trim, 1, 0, false); g.pen(K.CLOTH, 0.05); for (let i = 0; i < 6; i++) g.ball(0, 0.47 - i * i * 0.008, 0.06 - i * 0.055, 0.03, 0.055, 0.04, L.coat, 6, 5); }
        else { hair(); g.pen(K.CLOTH, 0.05); g.lathe(0, 0.2, -0.015, [[0.225, -0.02, 0.8], [0.24, 0.08], [0.21, 0.17], [0.1, 0.225], [0.01, 0.23]], 12, L.trim); g.ball(0, 0.1, -0.2, 0.07, 0.08, 0.05, L.trim, 7, 5); }
      }
    }, h);
    this.eyes = sculpt(m, (g) => { g.pen(K.SKIN, 0.85); for (const s of [-1, 1]) g.ball(s * 0.076, 0, 0, 0.026, 0.036, 0.017, hex(0x1c1512), 8, 6, 1); }, h, 0, 0.198, 0.184);
    if (L.hat === 'hood') { // two scarf ends that trail behind
      this.tail = grp(b, 0.07, 0.38, -0.16); sculpt(m, (g) => { g.pen(K.CLOTH, 0.05); g.box(0, -0.02, -0.15, 0.045, 0.012, 0.16, 0.01, L.trim); g.box(-0.1, -0.03, -0.11, 0.04, 0.012, 0.12, 0.01, mulc(L.trim, 0.88)); for (let i = -1; i <= 1; i++) g.box(i * 0.028, -0.02, -0.325, 0.009, 0.01, 0.025, 0.004, mixc(L.trim, hex(0xffffff), 0.4)); }, this.tail);
    }
  }
  setTool(m: THREE.Object3D | null) { this.hand.clear(); if (m) { m.traverse((o) => o.layers.set(LAYER.DYN)); this.hand.add(m); } }
  /** arms up while a spell gathers */ raise = 0; cast(t = 0.3) { this.raise = Math.max(this.raise, t); }
  strike() { if (this.swing <= 0.35) this.swing = 1; }
  update(dt: number, speed: number, grounded: boolean, vy = 0, swim = false) {
    const t = Math.min(1, speed / 3.2); this.amp += (t - this.amp) * damp(12, dt); this.phase += dt * (5 + speed * 3.1); const s = Math.sin(this.phase), a = this.amp;
    const air = !grounded && !swim;
    this.legL.rotation.x = air ? 0.55 : s * 0.95 * a; this.legR.rotation.x = air ? -0.4 : -s * 0.95 * a; if (swim) { this.legL.rotation.x = Math.sin(this.phase * 1.4) * 0.6; this.legR.rotation.x = -this.legL.rotation.x; }
    this.legL.position.y = 0.3 + Math.max(0, Math.cos(this.phase)) * 0.05 * a; this.legR.position.y = 0.3 + Math.max(0, -Math.cos(this.phase)) * 0.05 * a;
    this.swing = Math.max(0, this.swing - dt * 4.6); const w = this.swing > 0 ? Math.sin((1 - this.swing) * Math.PI) : 0, up = this.swing > 0.72 ? (this.swing - 0.72) / 0.28 : 0;
    this.armL.rotation.set(air ? -1.9 : -s * 0.8 * a, 0, -0.16 - (air ? 0.4 : 0)); this.armR.rotation.set((air ? -1.7 : s * 0.8 * a) * (1 - w) - w * 1.35 - up * 1.4, -w * 0.5, 0.16 + (air ? 0.4 : 0) * (1 - w));
    if (this.raise > 0) { this.raise -= dt; const k = Math.min(1, this.raise * 9); this.armR.rotation.x += (-2.9 - this.armR.rotation.x) * k; this.armR.rotation.z *= 1 - k * 0.6; this.armL.rotation.x += (-1.5 - this.armL.rotation.x) * k; }
    if (this.astride) { for (const [l, sd] of [[this.legL, -1], [this.legR, 1]] as [THREE.Group, number][]) { l.rotation.set(-0.75, 0, sd * 0.62); l.position.y = 0.3; } if (!w) { this.armL.rotation.set(-0.95, 0, 0.22); this.armR.rotation.set(-0.95, 0, -0.22); } }
    const bob = Math.abs(Math.cos(this.phase)) * 0.045 * a, breathe = Math.sin(performance.now() * 0.0022 + this.look.skin) * 0.006; this.squash += (0 - this.squash) * damp(11, dt); const q = this.squash + (air ? -Math.min(0.12, Math.abs(vy) * 0.014) : 0);
    this.body.position.y = 0.27 + bob; this.body.scale.set(1 + q * 0.7, 1 - q + breathe, 1 + q * 0.7); this.body.rotation.set(0.12 * a + w * 0.16, s * 0.08 * a - w * 0.25, s * 0.035 * a);
    this.talk = Math.max(0, this.talk - dt); this.head.rotation.x = -0.1 * a - w * 0.1 + (this.talk > 0 ? Math.sin(performance.now() * 0.022) * 0.09 : 0); this.head.rotation.z = -s * 0.04 * a; this.head.position.y = 0.42 + bob * 0.4;
    this.blink -= dt; if (this.blink < -0.11) this.blink = 1.5 + Math.random() * 3.5; this.eyes.scale.y = this.blink < 0 ? 0.12 : 1;
    if (this.tail) { this.tail.rotation.x = -0.95 + a * 0.75 + (air ? 0.5 : 0) + Math.sin(performance.now() * 0.006) * 0.07; this.tail.rotation.y = Math.sin(performance.now() * 0.004 + 1) * 0.1; }
  }
  place(x: number, y: number, z: number, yaw: number) { this.root.position.set(x, y, z); this.root.rotation.y = yaw; }
  dispose() { this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.mat.dispose(); }
}

export function toolMesh(key: string, mat: THREE.Material): THREE.Object3D {
  const cop = key.endsWith('2'), metal = cop ? hex(0xcf7341) : hex(0x8d8a86), k = cop ? K.METAL : K.STONE; const o = new THREE.Group();
  sculpt(mat, (g) => {
    g.pen(K.WOOD, 0.1); g.box(0, 0.06, 0.18, 0.02, 0.02, 0.27, 0.01, hex(0x8a6340));
    if (key.startsWith('pick')) { g.pen(k, 0.6); for (const s of [-1, 1]) { g.box(0, 0.06 + s * 0.085, 0.425, 0.028, 0.07, 0.03, 0.015, metal); g.box(0, 0.06 + s * 0.18, 0.4, 0.02, 0.05, 0.022, 0.012, mulc(metal, 1.12)); } g.box(0, 0.06, 0.43, 0.036, 0.04, 0.04, 0.012, mulc(metal, 0.8)); }
    else if (key.startsWith('axe')) { g.pen(k, 0.6); g.box(0, -0.03, 0.4, 0.022, 0.09, 0.07, 0.015, metal); g.box(0, -0.13, 0.4, 0.012, 0.028, 0.1, 0.008, mulc(metal, 1.2)); }
    else { g.pen(K.METAL, 0.5); g.box(0, 0.06, 0.52, 0.075, 0.012, 0.095, 0.02, metal); }
  }, o); return o;
}
const single = { get: () => 0, getMeta: () => 0 };
/** Tiny centred model of a block, used for drops, the held item, the ghost and icons. */
export function blockMesh(id: number, meta: number, mat: THREE.Material): THREE.Mesh {
  // a one-block world so auto-shaped blocks still know who they are
  const grid = { get: (x: number, y: number, z: number) => (x === 200 && y === 40 && z === 200 ? id : 0), getMeta: (x: number, y: number, z: number) => (x === 200 && y === 40 && z === 200 ? meta : 0) }; void single;
  G.reset(); emitBlock(G, grid, 200, 40, 200, id, meta); const n = G.nv; for (let i = 0; i < n; i++) { G.pos[i * 3] -= 200.5; G.pos[i * 3 + 1] -= 40.5; G.pos[i * 3 + 2] -= 200.5; }
  const m = new THREE.Mesh(G.build()!, mat); m.layers.set(LAYER.DYN); return m;
}
export function stuffMesh(key: string, mat: THREE.Material): THREE.Mesh {
  return sculpt(mat, (g) => {
    const lump = (c: RGB, k: number, gloss: number, glow = 0, n = 3) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; g.pen(k, gloss, glow); g.lathe(Math.cos(a) * 0.17, -0.2 + (i & 1) * 0.12, Math.sin(a) * 0.17, [[0.13, 0, 0.7], [0.21, 0.13], [0.17, 0.3], [0.06, 0.4, 1.15]], 5, mulc(c, 0.9 + i * 0.1), 1, i); } };
    if (key === 'ember') lump(hex(0xff7a2c), K.FLAME, 0.4, 0.3); else if (key === 'copper') lump(hex(0xd07040), K.METAL, 0.8); else if (key === 'wool') { g.pen(K.LEAF, 0.5); for (const [x, y, z] of [[0, 0, 0], [0.2, -0.05, 0.1], [-0.2, -0.04, 0.08], [0, -0.06, -0.2], [0.05, 0.16, 0.02]]) g.ball(x, y, z, 0.24, 0.22, 0.24, hex(0xf1e8d6), 9, 6, 0.75); }
    else if (key === 'grain') { g.pen(K.BLADE, 0.05); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; g.box(Math.cos(a) * 0.09, -0.08, Math.sin(a) * 0.09, 0.016, 0.34, 0.016, 0.008, hex(0xc9a24c)); g.lathe(Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15, [[0.02, 0], [0.055, 0.1], [0.05, 0.2], [0.005, 0.32]], 5, hex(0xe2bf66)); } g.pen(K.CLOTH, 0.05); g.lathe(0, -0.1, 0, [[0.13, 0], [0.14, 0.05], [0.13, 0.1]], 9, hex(0xa83a28), 1, 0, false); }
    else if (key === 'berry') { g.pen(K.SKIN, 0.7); for (const [x, y, z] of [[0, 0.04, 0.1], [0.2, -0.05, -0.02], [-0.18, -0.04, 0], [0.02, -0.08, -0.18], [0, 0.18, -0.03]]) g.ball(x, y, z, 0.15, 0.15, 0.15, hex(0xb8283c), 9, 7, 0.7); g.pen(K.LEAF, 0.05); g.box(0.05, 0.36, -0.02, 0.13, 0.015, 0.07, 0.012, hex(0x6c8238)); }
    else if (key === 'trout') { g.pen(K.METAL, 0.5); g.ball(0, 0, 0, 0.36, 0.13, 0.09, hex(0xb98a5a), 14, 8, 0.8); g.ball(0.2, 0.01, 0, 0.16, 0.1, 0.085, hex(0xc99a66), 10, 7, 0.85); for (const s of [-1, 1]) g.quad([-0.3, 0, s * 0.012], [-0.52, 0.17, s * 0.012], [-0.44, 0, s * 0.012], [-0.52, -0.17, s * 0.012], hex(0x9a6c42)); g.pen(K.SKIN, 0.9); g.ball(0.27, 0.04, 0.075, 0.022, 0.024, 0.014, hex(0x15100e), 6, 5); }
    else if (key === 'honey') { g.pen(K.SKIN, 0.9, 0.12); g.lathe(0, -0.3, 0, [[0.2, 0], [0.27, 0.06], [0.27, 0.34], [0.2, 0.42]], 12, hex(0xe09a2c)); g.pen(K.CLOTH, 0.05); g.lathe(0, 0.12, 0, [[0.29, -0.03, 0.8], [0.24, 0.03], [0.1, 0.07], [0.01, 0.075]], 12, hex(0xb84a3c)); g.pen(K.WOOD, 0.1); g.box(0, -0.1, 0.265, 0.13, 0.08, 0.02, 0.012, hex(0xefe2c4)); }
    else if (key === 'loaf') { g.pen(K.SOIL, 0.1); g.ball(0, -0.05, 0, 0.42, 0.24, 0.26, hex(0xb87a3c), 14, 8, 0.7); for (const x of [-0.18, 0, 0.18]) g.box(x, 0.165, 0, 0.022, 0.022, 0.13, 0.012, hex(0xe9cd94)); }
    else { g.pen(K.STONE, 0.1); g.box(0, 0, 0, 0.3, 0.3, 0.3, 0.08, hex(0x887766)); }
  });
}

/* ------------------------------------------------------------------ animals */
export class Sheep {
  root = new THREE.Group(); mat = flat(); head: THREE.Group; legs: THREE.Group[] = []; wool: THREE.Mesh; shorn = 0; phase = Math.random() * 6; eat = 0;
  constructor(tint: number) {
    const m = this.mat, r = this.root, w = [hex(0xf0e6d2), hex(0xe3d3b8), hex(0x6b5a50)][tint % 3], dk = hex(0x3d322e);
    for (const [x, z] of [[-0.12, 0.17], [0.12, 0.17], [-0.12, -0.17], [0.12, -0.17]]) { const l = grp(r, x, 0.2, z); this.legs.push(l); sculpt(m, (g) => { g.pen(K.SKIN, 0.1); g.box(0, -0.09, 0, 0.038, 0.12, 0.038, 0.018, dk); }, l); }
    sculpt(m, (g) => { g.pen(K.SKIN, 0.05); g.ball(0, 0.36, 0, 0.2, 0.18, 0.28, mulc(w, 0.82), 10, 7); }, r);
    this.wool = sculpt(m, (g) => { g.pen(K.LEAF, 0.5); g.ball(0, 0.4, 0, 0.27, 0.24, 0.35, w, 12, 8, 0.7); for (let i = 0; i < 16; i++) { const y = 1 - ((i + 0.5) / 16) * 1.5, q = Math.sqrt(1 - y * y), a = i * 2.4; g.ball(Math.cos(a) * q * 0.22, 0.41 + y * 0.18, Math.sin(a) * q * 0.31, 0.11, 0.1, 0.11, mulc(w, 0.96 + (i % 3) * 0.04), 7, 5, 0.75); } g.ball(0, 0.42, -0.37, 0.065, 0.065, 0.06, w, 7, 5); }, r);
    this.head = grp(r, 0, 0.5, 0.33); sculpt(m, (g) => { g.pen(K.SKIN, 0.12); g.ball(0, 0, 0.06, 0.1, 0.1, 0.13, dk, 10, 7, 0.8); for (const s of [-1, 1]) { g.ball(s * 0.125, 0.03, 0.0, 0.06, 0.024, 0.036, mulc(dk, 1.2), 7, 4); g.pen(K.SKIN, 0.9); g.ball(s * 0.07, 0.03, 0.14, 0.022, 0.026, 0.016, hex(0xf5efe2), 7, 5, 1); g.ball(s * 0.074, 0.028, 0.153, 0.012, 0.016, 0.01, hex(0x15100e), 6, 4, 1); g.pen(K.SKIN, 0.12); } g.pen(K.LEAF, 0.5); g.ball(0, 0.1, -0.01, 0.1, 0.075, 0.1, w, 8, 5, 0.8); }, this.head);
  }
  update(dt: number, sp: number) { this.phase += dt * (4 + sp * 9); const a = Math.min(1, sp * 1.4), s = Math.sin(this.phase); this.legs.forEach((l, i) => (l.rotation.x = (i === 0 || i === 3 ? s : -s) * 0.7 * a)); this.root.position.y += Math.abs(s) * 0.03 * a; this.head.rotation.x += ((this.eat > 0 ? 0.95 + Math.sin(performance.now() * 0.012) * 0.07 : 0) - this.head.rotation.x) * damp(6, dt); this.head.position.y = 0.5 - Math.max(0, this.head.rotation.x) * 0.16; const t = this.shorn > 0 ? 0 : 1, k = this.wool.scale.x + (t - this.wool.scale.x) * damp(5, dt); this.wool.scale.setScalar(Math.max(0.001, k)); this.wool.visible = k > 0.02; }
}
export class Hen {
  root = new THREE.Group(); mat = flat(); head: THREE.Group; legs: THREE.Group[] = []; wings: THREE.Group[] = []; phase = Math.random() * 6; peck = 0;
  constructor(tint: number) {
    const m = this.mat, r = this.root, c = [hex(0xf2e8d8), hex(0xa85f34), hex(0x5c4a40)][tint % 3];
    for (const s of [-1, 1]) { const l = grp(r, s * 0.05, 0.11, 0); this.legs.push(l); sculpt(m, (g) => { g.pen(K.SKIN, 0.2); g.box(0, -0.055, 0, 0.011, 0.06, 0.011, 0.004, hex(0xd99a3a)); g.box(0, -0.104, 0.02, 0.028, 0.007, 0.036, 0.004, hex(0xd99a3a)); }, l); }
    sculpt(m, (g) => { g.pen(K.LEAF, 0.5); g.ball(0, 0.2, -0.01, 0.115, 0.115, 0.15, c, 10, 7, 0.7); for (let i = -1; i <= 1; i++) g.ball(i * 0.03, 0.29, -0.15, 0.03, 0.075, 0.04, mulc(c, 0.86), 6, 5); }, r);
    for (const s of [-1, 1]) { const w = grp(r, s * 0.105, 0.24, 0); this.wings.push(w); sculpt(m, (g) => { g.pen(K.LEAF, 0.5); g.ball(s * 0.012, -0.05, -0.02, 0.028, 0.065, 0.095, mulc(c, 0.9), 7, 5); }, w); }
    this.head = grp(r, 0, 0.3, 0.1); sculpt(m, (g) => { g.pen(K.LEAF, 0.5); g.ball(0, 0.03, 0.01, 0.065, 0.075, 0.065, c, 9, 6, 0.8); g.pen(K.SKIN, 0.3); g.ball(0, 0.025, 0.088, 0.018, 0.015, 0.032, hex(0xe0a03c), 6, 4); for (const [y, z] of [[0.108, 0.03], [0.116, 0.0], [0.102, -0.03]]) g.ball(0, y, z, 0.013, 0.028, 0.02, hex(0xc63a2c), 6, 4); g.ball(0, -0.018, 0.075, 0.015, 0.024, 0.013, hex(0xc63a2c), 6, 4); g.pen(K.SKIN, 0.9); for (const s of [-1, 1]) g.ball(s * 0.052, 0.045, 0.045, 0.011, 0.013, 0.01, hex(0x14100e), 6, 4, 1); }, this.head);
  }
  update(dt: number, sp: number, air: boolean) { this.phase += dt * (6 + sp * 14); const a = Math.min(1, sp * 1.6), s = Math.sin(this.phase); this.legs[0].rotation.x = s * a; this.legs[1].rotation.x = -s * a; this.head.position.z = 0.1 + Math.max(0, Math.sin(this.phase * 2)) * 0.035 * a; this.head.rotation.x += ((this.peck > 0 ? 1.4 + Math.sin(performance.now() * 0.024) * 0.35 : 0) - this.head.rotation.x) * damp(13, dt); this.head.position.y = 0.3 - Math.max(0, this.head.rotation.x) * 0.095; const f = air ? 1.1 + Math.sin(performance.now() * 0.05) * 0.7 : 0; this.wings[0].rotation.z = -f; this.wings[1].rotation.z = f; }
}
/** Gloam: a blot of night that hops about after dark and cannot bear lantern light. */
export class GloamModel {
  root = new THREE.Group(); mat = flat(); blob: THREE.Group; eyes: THREE.Group; phase = Math.random() * 6; sq = 0;
  constructor() {
    const m = this.mat, b = (this.blob = grp(this.root, 0, 0, 0)), c = hex(0x3a3150), d = hex(0x241d38);
    sculpt(m, (g) => { g.pen(K.CLOTH, 0.45, 0, 0); g.lathe(0, 0, 0, [[0.1, 0.0, 0.6], [0.27, 0.05, 0.7], [0.32, 0.18, 0.9], [0.285, 0.33], [0.2, 0.46], [0.11, 0.57], [0.05, 0.67], [0.012, 0.77]], 14, c, 1, 0, false, [d, d, c, c, c, mixc(c, hex(0x6a5a92), 0.5), hex(0x8a78b8), hex(0xa896d8)]); for (const s of [-1, 1]) { g.ball(s * 0.3, 0.2, 0.05, 0.065, 0.09, 0.065, d, 7, 5); g.ball(s * 0.13, 0.035, 0.12, 0.085, 0.05, 0.1, d, 7, 5); } }, b);
    this.eyes = grp(b, 0, 0.29, 0.25); sculpt(m, (g) => { g.pen(K.FLAME, 0, 0.45); for (const s of [-1, 1]) g.ball(s * 0.095, 0, 0, 0.05, 0.062, 0.03, hex(0xaef0d8), 9, 6, 1); g.pen(K.SKIN, 0.4); for (const s of [-1, 1]) g.ball(s * 0.088, -0.006, 0.026, 0.02, 0.03, 0.012, hex(0x120e1e), 7, 5, 1); }, this.eyes);
  }
  update(dt: number, vy: number, ground: boolean) { this.sq += ((ground ? Math.sin(performance.now() * 0.006 + this.phase) * 0.05 : -Math.min(0.24, Math.abs(vy) * 0.045)) - this.sq) * damp(14, dt); this.blob.scale.set(1 + this.sq, 1 - this.sq, 1 + this.sq); const t = (performance.now() * 0.001 + this.phase) % 3.4; this.eyes.scale.y = t < 0.1 ? 0.15 : 1; }
}
