import { B, BLOCKS } from '../world/blocks';
import { World, pk, unpk } from '../world/world';

/** Small cellular water: springs spread up to four cells, pour over edges, and dry up when cut off. */
export class WaterSim {
  private q = new Set<number>(); private t = 0; onFlow: (x: number, y: number, z: number) => void = () => {};
  constructor(private w: World) {}
  wake(x: number, y: number, z: number) { for (const [i, j, k] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (this.w.inside(x + i, y + j, z + k)) this.q.add(pk(x + i, y + j, z + k)); }
  update(dt: number) {
    this.t += dt; if (this.t < 0.16 || !this.q.size) return; this.t = 0; const w = this.w, now = [...this.q]; this.q.clear(); const ch: [number, number, number, number, number][] = [];
    for (const i of now) {
      const [x, y, z] = unpk(i), b = w.get(x, y, z), m = w.getMeta(x, y, z); if (!w.loaded(x, z) || (b === B.WATER && (m === 0 || m >= 16))) continue; if (b !== B.AIR && b !== B.WATER && !BLOCKS[b].plant) continue;
      let want = -1; if (w.get(x, y + 1, z) === B.WATER) want = 8;
      else if (y > 9) { let best = 99; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (w.get(x + a, y, z + c) !== B.WATER) continue; const l = w.getMeta(x + a, y, z + c), under = w.get(x + a, y - 1, z + c), firm = under !== B.AIR && under !== B.WATER; if (l === 0 || l >= 16) best = 0; else if (firm) best = Math.min(best, l === 8 ? 0 : l); } if (best < 4) want = best + 1; }
      if (want < 0) { if (b === B.WATER) ch.push([x, y, z, 0, 0]); } else if (b !== B.WATER || m !== want) ch.push([x, y, z, B.WATER, want]);
    }
    for (const [x, y, z, b, m] of ch.slice(0, 60)) { w.set(x, y, z, b, m); this.onFlow(x, y, z); this.wake(x, y, z); } for (const c of ch.slice(60)) this.q.add(pk(c[0], c[1], c[2]));
  }
}
