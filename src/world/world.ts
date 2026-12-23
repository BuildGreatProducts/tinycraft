import { B, BLOCKS, OPAQUE, SOLID } from './blocks';

export const W = 80, H = 64, CS = 8;
export const NC = W / CS;
export const idx = (x: number, y: number, z: number) => (y * W + z) * W + x;

export type ChangeFn = (x: number, y: number, z: number, was: number, now: number) => void;

export class World {
  id = new Uint8Array(W * W * H);
  meta = new Uint8Array(W * W * H);
  /** edits since generation: index -> id | meta<<8 */
  edits = new Map<number, number>();
  recording = false;
  listeners: ChangeFn[] = [];

  inside(x: number, y: number, z: number) { return x >= 0 && z >= 0 && y >= 0 && x < W && z < W && y < H; }
  get(x: number, y: number, z: number): number {
    return x >= 0 && z >= 0 && y >= 0 && x < W && z < W && y < H ? this.id[(y * W + z) * W + x] : 0;
  }
  getMeta(x: number, y: number, z: number): number {
    return x >= 0 && z >= 0 && y >= 0 && x < W && z < W && y < H ? this.meta[(y * W + z) * W + x] : 0;
  }
  opaque(x: number, y: number, z: number) { return OPAQUE[this.get(x, y, z)] === 1; }
  solid(x: number, y: number, z: number) { return SOLID[this.get(x, y, z)] === 1; }
  set(x: number, y: number, z: number, b: number, m = 0) {
    if (!this.inside(x, y, z)) return;
    const i = idx(x, y, z), was = this.id[i];
    if (was === b && this.meta[i] === m) return;
    this.id[i] = b; this.meta[i] = m;
    if (this.recording) {
      this.edits.set(i, b | (m << 8));
      for (const l of this.listeners) l(x, y, z, was, b);
    }
  }
  /** highest solid cell in a column at or below `from` */
  top(x: number, z: number, from = H - 1): number {
    for (let y = from; y >= 0; y--) if (this.solid(x, y, z)) return y;
    return -1;
  }
  /** Collision top of a cell (0 = empty). */
  colH(x: number, y: number, z: number): number {
    const b = this.get(x, y, z);
    return SOLID[b] ? BLOCKS[b].h : 0;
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
}
