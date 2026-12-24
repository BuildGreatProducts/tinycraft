import { B, BLOCKS, OPAQUE, SOLID } from './blocks';

/**
 * The land is far too big to hold at once, so the voxels live in a ring that slides with the player:
 * a cell's slot is its coordinate modulo W. Tiles (16×16 columns) are written in as they arrive and
 * simply overwrite whatever used that slot before.
 */
export const W = 256, MASK = W - 1, H = 72, CS = 8, TS = 16, TN = W / TS, LW = 128;
export const idx = (x: number, y: number, z: number) => (y * W + (z & MASK)) * W + (x & MASK);
/** index inside one tile */
export const tidx = (x: number, y: number, z: number) => (y * TS + (z & 15)) * TS + (x & 15);
export const tkey = (tx: number, tz: number) => (tx + 4096) * 8192 + (tz + 4096);
/** pack a world cell into one number, and back */
export const pk = (x: number, y: number, z: number) => ((x + 32768) * 65536 + (z + 32768)) * 128 + y;
export const unpk = (k: number): [number, number, number] => { const y = k % 128, q = (k - y) / 128, z = q % 65536; return [(q - z) / 65536 - 32768, y, z - 32768]; };

export type ChangeFn = (x: number, y: number, z: number, was: number, now: number) => void;
export interface Grid { get(x: number, y: number, z: number): number; getMeta(x: number, y: number, z: number): number }

/** A plain box of voxels, used by the generator and the mesh workers. */
export class Box implements Grid {
  id: Uint8Array; meta: Uint8Array;
  constructor(public x0: number, public z0: number, public w: number, public d: number, id?: Uint8Array, meta?: Uint8Array) { this.id = id ?? new Uint8Array(w * d * H); this.meta = meta ?? new Uint8Array(w * d * H); }
  at(x: number, y: number, z: number) { return (y * this.d + z - this.z0) * this.w + x - this.x0; }
  inside(x: number, y: number, z: number) { x -= this.x0; z -= this.z0; return x >= 0 && z >= 0 && y >= 0 && x < this.w && z < this.d && y < H; }
  get(x: number, y: number, z: number) { x -= this.x0; z -= this.z0; return x >= 0 && z >= 0 && y >= 0 && x < this.w && z < this.d && y < H ? this.id[(y * this.d + z) * this.w + x] : 0; }
  getMeta(x: number, y: number, z: number) { x -= this.x0; z -= this.z0; return x >= 0 && z >= 0 && y >= 0 && x < this.w && z < this.d && y < H ? this.meta[(y * this.d + z) * this.w + x] : 0; }
  set(x: number, y: number, z: number, b: number, m = 0) { x -= this.x0; z -= this.z0; if (x < 0 || z < 0 || y < 0 || x >= this.w || z >= this.d || y >= H) return; const i = (y * this.d + z) * this.w + x; this.id[i] = b; this.meta[i] = m; }
}

export class World implements Grid {
  id = new Uint8Array(W * W * H); meta = new Uint8Array(W * W * H);
  private sx = new Int32Array(TN * TN).fill(1 << 30); private sz = new Int32Array(TN * TN).fill(1 << 30);
  /** everything ever changed by hand: tile -> cell -> id | meta<<8 */
  edits = new Map<number, Map<number, number>>();
  listeners: ChangeFn[] = []; /** goes up with every change */ version = 0;
  /** 2-unit map of where there is rock underfoot, for cutaways */
  land = new Uint8Array(128 * 128); landDirty = true;

  loaded(x: number, z: number) { const s = ((z >> 4) & 15) * TN + ((x >> 4) & 15); return this.sx[s] === x >> 4 && this.sz[s] === z >> 4; }
  hasTile(tx: number, tz: number) { const s = (tz & 15) * TN + (tx & 15); return this.sx[s] === tx && this.sz[s] === tz; }
  inside(x: number, y: number, z: number) { return y >= 0 && y < H && this.loaded(x, z); }
  get(x: number, y: number, z: number): number { return y >= 0 && y < H && this.loaded(x, z) ? this.id[(y * W + (z & MASK)) * W + (x & MASK)] : 0; }
  getMeta(x: number, y: number, z: number): number { return y >= 0 && y < H && this.loaded(x, z) ? this.meta[(y * W + (z & MASK)) * W + (x & MASK)] : 0; }
  opaque(x: number, y: number, z: number) { return OPAQUE[this.get(x, y, z)] === 1; }
  solid(x: number, y: number, z: number) { return SOLID[this.get(x, y, z)] === 1; }

  /** lay a freshly generated tile into the ring, with the player's own changes on top */
  put(tx: number, tz: number, id: Uint8Array, meta: Uint8Array) {
    const X = (tx & 15) * TS, Z = (tz & 15) * TS;
    for (let y = 0; y < H; y++) for (let z = 0; z < TS; z++) { const s = (y * TS + z) * TS, o = (y * W + Z + z) * W + X; this.id.set(id.subarray(s, s + TS), o); this.meta.set(meta.subarray(s, s + TS), o); }
    const e = this.edits.get(tkey(tx, tz)); if (e) for (const [i, v] of e) { const o = (((i / 256) | 0) * W + Z + ((i >> 4) & 15)) * W + X + (i & 15); this.id[o] = v & 255; this.meta[o] = v >> 8; }
    const s = (tz & 15) * TN + (tx & 15); this.sx[s] = tx; this.sz[s] = tz;
    for (let z = 0; z < 8; z++) for (let x = 0; x < 8; x++) { let n = 0; for (const y of [3, 7, 11, 15]) if (OPAQUE[id[(y * TS + z * 2) * TS + x * 2]]) n++; this.land[(((tz & 15) * 8 + z) * 128) + (tx & 15) * 8 + x] = n * 63; }
    this.landDirty = true;
  }
  set(x: number, y: number, z: number, b: number, m = 0) {
    if (y < 0 || y >= H) return; const on = this.loaded(x, z), i = idx(x, y, z), was = on ? this.id[i] : -1; if (on) { if (was === b && this.meta[i] === m) return; this.id[i] = b; this.meta[i] = m; }
    const k = tkey(x >> 4, z >> 4); let e = this.edits.get(k); if (!e) this.edits.set(k, (e = new Map())); e.set(tidx(x, y, z), b | (m << 8));
    this.version++; if (on) for (const l of this.listeners) l(x, y, z, was, b);
  }
  /** highest solid cell in a column at or below `from` */
  top(x: number, z: number, from = H - 1): number { for (let y = from; y >= 0; y--) if (this.solid(x, y, z)) return y; return -1; }
  /** Collision top of a cell (0 = empty). */
  colH(x: number, y: number, z: number): number { const b = this.get(x, y, z); return SOLID[b] ? BLOCKS[b].h : 0; }
  /** copy a region out for a worker */
  region(x0: number, z0: number, n: number): [Uint8Array, Uint8Array] {
    const a = new Uint8Array(n * n * H), b = new Uint8Array(n * n * H), X = x0 & MASK, k = Math.min(n, W - X);
    for (let y = 0; y < H; y++) for (let z = 0; z < n; z++) { const o = (y * n + z) * n, r = (y * W + ((z0 + z) & MASK)) * W; a.set(this.id.subarray(r + X, r + X + k), o); b.set(this.meta.subarray(r + X, r + X + k), o); if (k < n) { a.set(this.id.subarray(r, r + n - k), o + k); b.set(this.meta.subarray(r, r + n - k), o + k); } }
    return [a, b];
  }
  /** voxel ray: calls visit for every cell until it returns true */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number,
    visit: (x: number, y: number, z: number, t: number, nx: number, ny: number, nz: number) => boolean) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
    const tdx = sx ? Math.abs(1 / dx) : 1e9, tdy = sy ? Math.abs(1 / dy) : 1e9, tdz = sz ? Math.abs(1 / dz) : 1e9;
    let tx = sx ? (sx > 0 ? x + 1 - ox : ox - x) * tdx : 1e9;
    let ty = sy ? (sy > 0 ? y + 1 - oy : oy - y) * tdy : 1e9;
    let tz = sz ? (sz > 0 ? z + 1 - oz : oz - z) * tdz : 1e9;
    let t = 0, nx = 0, ny = 0, nz = 0;
    while (t <= max) {
      if (visit(x, y, z, t, nx, ny, nz)) return true;
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = nz = 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; ny = -sy; nx = nz = 0; }
      else { z += sz; t = tz; tz += tdz; nz = -sz; nx = ny = 0; }
    }
    return false;
  }
  /* ---- saving ---- */
  pack(): Record<string, number[]> { const o: Record<string, number[]> = {}; for (const [k, m] of this.edits) { const a: number[] = []; for (const [i, v] of m) a.push(i, v); o[k] = a; } return o; }
  unpack(o: Record<string, number[]>) { for (const k of Object.keys(o)) { const m = new Map<number, number>(), a = o[k]; for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]); this.edits.set(+k, m); } }
  /** changes saved by the first version of the game, whose whole world was one 80×80×64 island */
  unpackV1(a: [number, number][]) { for (const [i, v] of a) { const x = i % 80, z = ((i / 80) | 0) % 80, y = (i / 6400) | 0; this.set(x, y, z, v & 255, v >> 8); } }
}
void B;
