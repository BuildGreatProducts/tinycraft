// Counts triangles by block around the middle of a place, near and far: npx tsx tools/tris.ts home candlemarch
import { siteById } from '../src/world/atlas'; import { buildSite } from '../src/world/places'; import { BLOCKS } from '../src/world/blocks'; import { H } from '../src/world/world'; import { Geo } from '../src/mesh/geo'; import { DETAIL, emitBlock } from '../src/mesh/shapes';
for (const id of process.argv.slice(2)) for (const k of [1, 0.45]) {
  const s = siteById(id)!, b = buildSite(s).box, g = new Geo(), t: Record<string, number[]> = {}; DETAIL.k = k;
  for (let z = s.z - 24; z < s.z + 24; z++) { g.reset(); for (let x = s.x - 24; x < s.x + 24; x++) for (let y = 0; y < H; y++) { const q = b.get(x, y, z); if (!q || !BLOCKS[q]) continue; const n = g.ni; emitBlock(g, b, x, y, z, q, b.getMeta(x, y, z)); const e = (t[BLOCKS[q].key] ??= [0, 0]); e[0]++; e[1] += (g.ni - n) / 3; } }
  console.log(id, 'detail', k, 'total', Object.values(t).reduce((a, v) => a + v[1], 0) | 0); console.table(Object.entries(t).sort((a, c) => c[1][1] - a[1][1]).slice(0, 10).map(([block, v]) => ({ block, cells: v[0], triangles: v[1] | 0, each: (v[1] / v[0]) | 0 })));
}
