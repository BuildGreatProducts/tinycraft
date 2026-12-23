import * as THREE from 'three';
import { B, BLOCKS, OPAQUE } from './blocks';
import { H, W, World, idx } from './world';

/**
 * Two world-sized 3D textures sampled by every material:
 *  A: rgb = one bounce of coloured light, a = sky visibility
 *  B: rgb = lantern / fire / crystal light, a = window glow (only on at night)
 * Trilinear filtering turns them into smooth, soft-shadowed ambient light.
 */
const N = W * W * H;
const OP = new Float32Array(256); // how much a cell blocks light
for (const d of BLOCKS) if (d) OP[d.id] = OPAQUE[d.id] ? 1 : 0;
OP[B.TILE] = 1; OP[B.LEAF] = OP[B.LEAFGOLD] = 0.42; OP[B.PINE] = 0.45; OP[B.CRAG] = 0.45; OP[B.AWNING] = 0.8; OP[B.STEPS] = 0.55; OP[B.BOULDER] = 0.3; OP[B.HAY] = 0.8; OP[B.CRATE] = OP[B.BARREL] = 0.4;
OP[B.DOOR] = 0.85; OP[B.BUSH] = 0.3;

const DN = 40;
const dirs: number[][] = [];
for (let i = 0; i < DN; i++) { const y = 1 - (2 * (i + 0.5)) / DN, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }

interface L { x: number; y: number; z: number; r: number; c: number[]; win: boolean }

export class LightVolume {
  a = new Uint8Array(N * 4); b = new Uint8Array(N * 4);
  private acc = new Float32Array(N * 4); // rgb + window
  texA: THREE.Data3DTexture; texB: THREE.Data3DTexture;
  lights = new Map<number, L>();
  colTop = new Int16Array(W * W);

  constructor(public w: World) {
    const mk = (d: Uint8Array) => { const t = new THREE.Data3DTexture(d as any, W, W, H); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; return t; };
    this.texA = mk(this.a); this.texB = mk(this.b);
  }
  // texture layout is x, z, y
  private column(x: number, z: number) { let y = H - 1; while (y > 0 && OP[this.w.id[idx(x, y, z)]] < 0.5) y--; this.colTop[z * W + x] = y; }

  private ambientCell(x: number, y: number, z: number) {
    const w = this.w, id = w.id, o = idx(x, y, z) * 4;
    let sky = 0, up = 0, r = 0, g = 0, b = 0;
    for (let i = 0; i < DN; i++) {
      const d = dirs[i]; let t = 1, px = x + 0.5, py = y + 0.5, pz = z + 0.5;
      const st = 0.9, wt = Math.max(0, d[1] * 0.75 + 0.35);
      for (let k = 0; k < 13; k++) {
        px += d[0] * st; py += d[1] * st; pz += d[2] * st;
        const ix = px | 0, iy = py | 0, iz = pz | 0;
        if (px < 0 || pz < 0 || ix >= W || iz >= W || iy >= H || py < 0) break;
        const q = id[(iy * W + iz) * W + ix], op = OP[q];
        if (op > 0) {
          const lit = this.colTop[iz * W + ix] <= iy + 1 ? 1 : 0.18, al = BLOCKS[q].albedo, h = t * op * lit;
          r += al[0] * h; g += al[1] * h; b += al[2] * h; t *= 1 - op; if (t < 0.05) { t = 0; break; }
        }
      }
      sky += t * wt; up += wt;
    }
    const A = this.a, s = sky / up;
    A[o] = Math.min(255, (r / DN) * 640); A[o + 1] = Math.min(255, (g / DN) * 640); A[o + 2] = Math.min(255, (b / DN) * 640); A[o + 3] = Math.min(255, Math.pow(s, 0.9) * 262);
  }
  private near(x: number, y: number, z: number) {
    const id = this.w.id;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j, Z = z + k; if (X < 0 || Y < 0 || Z < 0 || X >= W || Z >= W || Y >= H) continue; if (OP[id[(Y * W + Z) * W + X]] > 0) return true; }
    return false;
  }
  ambientRegion(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const w = this.w, A = this.a;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); z0 = Math.max(0, z0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1); z1 = Math.min(W - 1, z1);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y, z), op = OP[w.id[i]];
      if (op >= 1) { continue; }
      if (this.near(x, y, z) || this.colTop[z * W + x] > y) this.ambientCell(x, y, z);
      else { const o = i * 4; A[o] = A[o + 1] = A[o + 2] = 10; A[o + 3] = 255; }
    }
    // solid cells borrow a dimmed average so corners darken softly rather than going black
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const i = idx(x, y, z); if (OP[w.id[i]] < 1) continue; this.bleed(A, x, y, z, 0.42);
    }
  }
  private bleed(D: Uint8Array, x: number, y: number, z: number, k: number) {
    const w = this.w; let n = 0, r = 0, g = 0, b = 0, a = 0;
    for (let d = 0; d < 6; d++) {
      const X = x + (d === 0 ? 1 : d === 1 ? -1 : 0), Y = y + (d === 2 ? 1 : d === 3 ? -1 : 0), Z = z + (d === 4 ? 1 : d === 5 ? -1 : 0);
      if (!w.inside(X, Y, Z)) continue; const i = idx(X, Y, Z); if (OP[w.id[i]] >= 1) continue; const o = i * 4; r += D[o]; g += D[o + 1]; b += D[o + 2]; a += D[o + 3]; n++;
    }
    const o = idx(x, y, z) * 4, q = n ? k / n : 0; D[o] = r * q; D[o + 1] = g * q; D[o + 2] = b * q; D[o + 3] = a * q;
  }
  private addLight(l: L, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const R = Math.ceil(l.r), id = this.w.id, acc = this.acc;
    const cx = l.x + 0.5, cy = l.y + 0.62, cz = l.z + 0.5;
    for (let y = Math.max(y0, l.y - R, 0); y <= Math.min(y1, l.y + R, H - 1); y++)
      for (let z = Math.max(z0, l.z - R, 0); z <= Math.min(z1, l.z + R, W - 1); z++)
        for (let x = Math.max(x0, l.x - R, 0); x <= Math.min(x1, l.x + R, W - 1); x++) {
          const i = idx(x, y, z); if (OP[id[i]] >= 1) continue;
          const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dz = z + 0.5 - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d >= l.r) continue;
          let t = 1; const n = Math.ceil(d * 1.6);
          for (let k = 1; k < n && t > 0.03; k++) { const f = k / n, X = (cx + dx * f) | 0, Y = (cy + dy * f) | 0, Z = (cz + dz * f) | 0; if (X === l.x && Y === l.y && Z === l.z) continue; t *= 1 - OP[id[(Y * W + Z) * W + X]]; }
          if (t <= 0.03) continue;
          const q = 1 - d / l.r, v = (t * q * q * 2.6) / (0.7 + d * d * 0.16), o = i * 4;
          if (l.win) acc[o + 3] += v; else { acc[o] += v * l.c[0]; acc[o + 1] += v * l.c[1]; acc[o + 2] += v * l.c[2]; }
        }
  }
  lightRegion(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const acc = this.acc, Bv = this.b, w = this.w;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); z0 = Math.max(0, z0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1); z1 = Math.min(W - 1, z1);
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const s = idx(x0, y, z) * 4; acc.fill(0, s, s + (x1 - x0 + 1) * 4); }
    for (const l of this.lights.values()) { const R = l.r; if (l.x + R < x0 || l.x - R > x1 || l.y + R < y0 || l.y - R > y1 || l.z + R < z0 || l.z - R > z1) continue; this.addLight(l, x0, y0, z0, x1, y1, z1); }
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const o = idx(x, y, z) * 4; for (let k = 0; k < 4; k++) Bv[o + k] = Math.min(255, Math.sqrt(acc[o + k] / 4) * 255); }
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (OP[w.id[idx(x, y, z)]] >= 1) this.bleed(Bv, x, y, z, 0.6);
  }
  private scanLight(x: number, y: number, z: number) {
    const i = idx(x, y, z), b = this.w.id[i], l = BLOCKS[b].light;
    if (l && !(b === B.BEACON)) this.lights.set(i, { x, y, z, r: l[3], c: [l[0], l[1], l[2]], win: b === B.WINDOW });
    else if (b === B.BEACON && this.w.meta[i]) this.lights.set(i, { x, y, z, r: 15, c: [1.6, 0.85, 0.32], win: false });
    else this.lights.delete(i);
  }
  buildAll() {
    this.lights.clear();
    for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) this.column(x, z);
    for (let y = 0; y < H; y++) for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) if (BLOCKS[this.w.id[idx(x, y, z)]].light || this.w.id[idx(x, y, z)] === B.BEACON) this.scanLight(x, y, z);
    this.ambientRegion(0, 0, 0, W, H, W); this.lightRegion(0, 0, 0, W, H, W);
    this.texA.needsUpdate = this.texB.needsUpdate = true;
  }
  changed(x: number, y: number, z: number, was: number, now: number) {
    this.column(x, z); const had = this.lights.has(idx(x, y, z)); this.scanLight(x, y, z); const has = this.lights.has(idx(x, y, z));
    const R = 6; this.ambientRegion(x - R, y - R - 2, z - R, x + R, y + R - 2, z + R);
    if (had || has || OP[was] !== OP[now]) { const r = has || had ? (now === B.BEACON || was === B.BEACON ? 15 : 10) : 8; this.lightRegion(x - r, y - r, z - r, x + r, y + r, z + r); }
    this.texA.needsUpdate = this.texB.needsUpdate = true;
  }
  /** torch-light level 0..1+ at a cell, used by gameplay */
  lampAt(x: number, y: number, z: number) { if (!this.w.inside(x, y, z)) return 0; const o = idx(x, y, z) * 4; return Math.max(this.b[o], this.b[o + 1], this.b[o + 2]) / 255; }
  skyAt(x: number, y: number, z: number) { if (!this.w.inside(x, y, z)) return 1; return this.a[idx(x, y, z) * 4 + 3] / 255; }
}
