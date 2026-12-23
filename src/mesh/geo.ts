import * as THREE from 'three';

/** Surface kinds understood by the world shader (ext.x). */
export const K = { STONE: 0, SOIL: 1, WOOD: 2, LEAF: 3, CLOTH: 4, TILE: 5, METAL: 6, WINDOW: 7, FLAME: 8, CRYSTAL: 9, SKIN: 10, BLADE: 11 } as const;

export type RGB = [number, number, number];
export const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

const c8 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255) | 0);

/** Growable vertex soup with a compact 24-byte vertex. */
export class Geo {
  pos = new Float32Array(3 * 4096);
  nrm = new Int8Array(4 * 4096);
  col = new Uint8Array(4 * 4096);
  ext = new Uint8Array(4 * 4096);
  idx = new Uint32Array(8192);
  nv = 0; ni = 0;
  // pen state
  kind = 0; glow = 0; sway = 0; gloss = 0;
  // optional affine transform
  m: THREE.Matrix4 | null = null;
  private tv = new THREE.Vector3();

  reset() { this.nv = this.ni = 0; this.m = null; this.kind = this.glow = this.sway = this.gloss = 0; }
  pen(kind: number, gloss = 0, glow = 0, sway = 0) { this.kind = kind; this.gloss = gloss; this.glow = glow; this.sway = sway; }

  private growV() {
    const g = <T extends Float32Array | Int8Array | Uint8Array>(a: T): T => { const b = new (a.constructor as any)(a.length * 2); b.set(a); return b; };
    this.pos = g(this.pos); this.nrm = g(this.nrm); this.col = g(this.col); this.ext = g(this.ext);
  }
  /** push vertex, k multiplies colour */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGB, k = 1): number {
    const i = this.nv++;
    if (i * 3 + 3 > this.pos.length) this.growV();
    if (this.m) {
      const t = this.tv.set(x, y, z).applyMatrix4(this.m); x = t.x; y = t.y; z = t.z;
      t.set(nx, ny, nz).transformDirection(this.m); nx = t.x; ny = t.y; nz = t.z;
    }
    const p = i * 3, q = i * 4;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    const l = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    this.nrm[q] = nx * l; this.nrm[q + 1] = ny * l; this.nrm[q + 2] = nz * l;
    this.col[q] = c8(c[0] * k); this.col[q + 1] = c8(c[1] * k); this.col[q + 2] = c8(c[2] * k); this.col[q + 3] = 255;
    this.ext[q] = this.kind; this.ext[q + 1] = c8(this.glow); this.ext[q + 2] = c8(this.sway); this.ext[q + 3] = c8(this.gloss);
    return i;
  }
  t(a: number, b: number, c: number) {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  q(a: number, b: number, c: number, d: number) { this.t(a, b, c); this.t(a, c, d); }

  /** flat triangle */
  tri(a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>, col: RGB, ka = 1, kb = 1, kc = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    this.t(this.v(a[0], a[1], a[2], nx, ny, nz, col, ka), this.v(b[0], b[1], b[2], nx, ny, nz, col, kb), this.v(c[0], c[1], c[2], nx, ny, nz, col, kc));
  }
  /** flat quad a,b,c,d counter-clockwise */
  quad(a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>, d: ArrayLike<number>, col: RGB, ka = 1, kb = 1, kc = 1, kd = 1) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    this.q(this.v(a[0], a[1], a[2], nx, ny, nz, col, ka), this.v(b[0], b[1], b[2], nx, ny, nz, col, kb), this.v(c[0], c[1], c[2], nx, ny, nz, col, kc), this.v(d[0], d[1], d[2], nx, ny, nz, col, kd));
  }

  /** Bevelled box, rounded shading. faces bitmask: +x1 -x2 +y4 -y8 +z16 -z32 */
  box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, b: number, c: RGB, k = 1, dark = 0.72) {
    b = Math.min(b, hx * 0.9, hy * 0.9, hz * 0.9);
    const X = [-hx, hx], Y = [-hy, hy], Z = [-hz, hz];
    const s = 0.28;
    // each corner has three verts (one per axis-face)
    const vx: number[] = [], vy: number[] = [], vz: number[] = [];
    for (let i = 0; i < 8; i++) {
      const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 4 ? 1 : -1;
      const x = X[i & 1], y = Y[(i >> 1) & 1], z = Z[(i >> 2) & 1];
      const kk = sy > 0 ? k : k * dark;
      vx.push(this.v(cx + x, cy + y - sy * b, cz + z - sz * b, sx, sy * s, sz * s, c, kk));
      vy.push(this.v(cx + x - sx * b, cy + y, cz + z - sz * b, sx * s, sy, sz * s, c, kk));
      vz.push(this.v(cx + x - sx * b, cy + y - sy * b, cz + z, sx * s, sy * s, sz, c, kk));
    }
    this.q(vx[1], vx[3], vx[7], vx[5]); this.q(vx[0], vx[4], vx[6], vx[2]);
    this.q(vy[2], vy[6], vy[7], vy[3]); this.q(vy[0], vy[1], vy[5], vy[4]);
    this.q(vz[4], vz[5], vz[7], vz[6]); this.q(vz[0], vz[2], vz[3], vz[1]);
    // edges parallel to z
    this.q(vx[3], vy[3], vy[7], vx[7]); this.q(vx[5], vy[5], vy[1], vx[1]); this.q(vx[6], vy[6], vy[2], vx[2]); this.q(vx[0], vy[0], vy[4], vx[4]);
    // parallel to x
    this.q(vy[6], vz[6], vz[7], vy[7]); this.q(vy[3], vz[3], vz[2], vy[2]); this.q(vy[5], vz[5], vz[4], vy[4]); this.q(vy[0], vz[0], vz[1], vy[1]);
    // parallel to y
    this.q(vx[5], vx[7], vz[7], vz[5]); this.q(vx[3], vx[1], vz[1], vz[3]); this.q(vx[6], vx[4], vz[4], vz[6]); this.q(vx[0], vx[2], vz[2], vz[0]);
    // corners
    this.t(vx[7], vy[7], vz[7]); this.t(vx[3], vz[3], vy[3]); this.t(vx[5], vz[5], vy[5]); this.t(vx[1], vy[1], vz[1]);
    this.t(vx[6], vz[6], vy[6]); this.t(vx[2], vy[2], vz[2]); this.t(vx[4], vy[4], vz[4]); this.t(vx[0], vz[0], vy[0]);
  }

  /** Lathe around y: profile = [r, y, shade?][] bottom to top, smooth sides. */
  lathe(cx: number, cy: number, cz: number, prof: number[][], seg: number, c: RGB, k = 1, rot = 0, capTop = true, cols?: RGB[]) {
    const rows: number[][] = [];
    for (let j = 0; j < prof.length; j++) {
      const p = prof[j], a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)];
      const ny = -(b[0] - a[0]), nr = b[1] - a[1];
      const row: number[] = [];
      for (let i = 0; i < seg; i++) {
        const t = rot + (i / seg) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
        row.push(this.v(cx + cs * p[0], cy + p[1], cz + sn * p[0], cs * nr, ny, sn * nr, cols ? cols[j] : c, k * (p[2] ?? 1)));
      }
      rows.push(row);
    }
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg;
      this.q(rows[j][i], rows[j + 1][i], rows[j + 1][i2], rows[j][i2]);
    }
    const last = prof[prof.length - 1];
    if (capTop && last[0] > 0.001) {
      const cc = cols ? cols[prof.length - 1] : c;
      const m = this.v(cx, cy + last[1], cz, 0, 1, 0, cc, k * (last[2] ?? 1));
      const r: number[] = [];
      for (let i = 0; i < seg; i++) { const t = rot + (i / seg) * Math.PI * 2; r.push(this.v(cx + Math.cos(t) * last[0], cy + last[1], cz + Math.sin(t) * last[0], 0, 1, 0, cc, k * (last[2] ?? 1))); }
      for (let i = 0; i < seg; i++) this.t(m, r[(i + 1) % seg], r[i]);
    }
  }

  /** Smooth ellipsoid. */
  ball(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: RGB, seg = 10, rings = 7, shadeLow = 0.7) {
    const rows: number[][] = [];
    for (let j = 0; j <= rings; j++) {
      const f = (j / rings) * Math.PI, y = -Math.cos(f), r = Math.sin(f), row: number[] = [];
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * Math.PI * 2, x = Math.cos(t) * r, z = Math.sin(t) * r;
        row.push(this.v(cx + x * rx, cy + y * ry, cz + z * rz, x / rx, y / ry, z / rz, c, shadeLow + (1 - shadeLow) * (y * 0.5 + 0.5)));
      }
      rows.push(row);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const i2 = (i + 1) % seg; this.q(rows[j][i], rows[j + 1][i], rows[j + 1][i2], rows[j][i2]); }
  }

  build(): THREE.BufferGeometry | null {
    if (!this.ni) return null;
    const g = new THREE.BufferGeometry(), n = this.nv;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, n * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setAttribute('ext', new THREE.BufferAttribute(this.ext.slice(0, n * 4), 4, false));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), 1));
    g.computeBoundingSphere();
    return g;
  }
}

export interface Frame { o: number[]; u: number[]; v: number[]; n: number[] }
/** dir order: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z ; u × v = n */
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const FU = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [1, 0, 0], [1, 0, 0], [-1, 0, 0]];
const FV = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
const FO = [[1, 0, 1], [0, 0, 0], [0, 1, 1], [0, 0, 0], [0, 0, 1], [1, 0, 0]];
export function frame(x: number, y: number, z: number, d: number): Frame {
  return { o: [x + FO[d][0], y + FO[d][1], z + FO[d][2]], u: FU[d], v: FV[d], n: DIRS[d] };
}
export const at = (f: Frame, a: number, b: number, d: number): [number, number, number] => [
  f.o[0] + f.u[0] * a + f.v[0] * b + f.n[0] * d,
  f.o[1] + f.u[1] * a + f.v[1] * b + f.n[1] * d,
  f.o[2] + f.u[2] * a + f.v[2] * b + f.n[2] * d];
