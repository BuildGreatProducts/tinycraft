import * as THREE from 'three';
import { Geo } from './geo';
import { DETAIL, emitBlock } from './shapes';
import { CS, H, NC, World, idx, W } from '../world/world';
import { B } from '../world/blocks';
import { buildWater } from './water';

interface Chunk { mesh: THREE.Mesh | null; water: THREE.Mesh | null; dirty: boolean }

/** Splits the island in 8×8 columns and rebuilds only what an edit touches. */
export class Chunks {
  group = new THREE.Group(); waterGroup = new THREE.Group();
  list: Chunk[] = [];
  private g = new Geo();
  tris = 0;
  onRebuilt: () => void = () => {};
  constructor(public w: World, public mat: THREE.Material, public waterMat: THREE.Material) {
    for (let i = 0; i < NC * NC; i++) this.list.push({ mesh: null, water: null, dirty: true });
  }
  buildOne(cx: number, cz: number) {
    const c = this.list[cz * NC + cx], w = this.w, g = this.g; c.dirty = false; g.reset(); let hasWater = false;
    for (let y = 0; y < H; y++) for (let z = cz * CS; z < (cz + 1) * CS; z++) { let i = idx(cx * CS, y, z); for (let x = cx * CS; x < (cx + 1) * CS; x++, i++) { const b = w.id[i]; if (!b) continue; if (b === B.WATER) { hasWater = true; continue; } emitBlock(g, w, x, y, z, b, w.meta[i]); } }
    const swap = (old: THREE.Mesh | null, geo: THREE.BufferGeometry | null, mat: THREE.Material, grp: THREE.Group): THREE.Mesh | null => {
      if (!geo) { if (old) { grp.remove(old); old.geometry.dispose(); } return null; }
      if (old) { old.geometry.dispose(); old.geometry = geo; return old; }
      const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; grp.add(m); return m;
    };
    c.mesh = swap(c.mesh, g.build(), this.mat, this.group);
    c.water = swap(c.water, hasWater ? buildWater(w, cx, cz) : null, this.waterMat, this.waterGroup);
    if (c.water) c.water.renderOrder = 5;
  }
  *buildAll(): Generator<number> { let n = 0; for (let z = 0; z < NC; z++) for (let x = 0; x < NC; x++) { this.buildOne(x, z); yield ++n / (NC * NC); } this.count(); }
  count() { this.tris = 0; for (const c of this.list) if (c.mesh) this.tris += c.mesh.geometry.index!.count / 3; }
  mark(x: number, z: number) { for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i, Z = z + j; if (X < 0 || Z < 0 || X >= W || Z >= W) continue; this.list[((Z / CS) | 0) * NC + ((X / CS) | 0)].dirty = true; } }
  private stale = new Set<number>(); private tickN = 0;
  /** change how dense grass and leaves are; chunks catch up a few at a time */
  setDetail(k: number) { if (k === DETAIL.k) return; DETAIL.k = k; for (let i = 0; i < this.list.length; i++) if (this.list[i].mesh) this.stale.add(i); }
  /** rebuild up to n dirty chunks, nearest to the action first */
  flush(px: number, pz: number, n = 2) {
    let did = 0;
    while (did < n) { let best = -1, bd = 1e9; for (let i = 0; i < this.list.length; i++) if (this.list[i].dirty) { const cx = (i % NC) * CS + 4, cz = ((i / NC) | 0) * CS + 4, d = (cx - px) ** 2 + (cz - pz) ** 2; if (d < bd) { bd = d; best = i; } } if (best < 0) break; this.buildOne(best % NC, (best / NC) | 0); this.stale.delete(best); did++; }
    if (!did && this.stale.size && ++this.tickN % 3 === 0) { const i = this.stale.values().next().value!; this.stale.delete(i); this.buildOne(i % NC, (i / NC) | 0); did++; }
    if (did) this.onRebuilt();
    return did;
  }
}
