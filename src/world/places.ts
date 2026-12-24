import { B } from './blocks';
import { Site, nearest, spot } from './atlas';
import { Box } from './world';
import { generate } from './island';
import { Built, Ent, columns, deck, flora } from './terrain';

/** Build everything inside one settlement or landmark. Runs in a worker, once per place. */
export function buildSite(s: Site): Built {
  if (s.kind === 'home') return home();
  const b = new Box(s.x - s.r, s.z - s.r, s.r * 2, s.r * 2), ents: Ent[] = [], c = columns(b, ents), P = c.P;
  const sp = (x: number, z: number) => { const i = x - b.x0 + 1, j = z - b.z0 + 1; return i >= 0 && j >= 0 && i < P && j < b.d + 2 ? c.f[j * P + i] : spot(x, z); };
  flora(b, c.hs, sp, (x, z, room) => x >= b.x0 + room && z >= b.z0 + room && x < b.x0 + b.w - room && z < b.z0 + b.d - room);
  return { box: b, ents };
}
function home(): Built {
  const b = new Box(0, 0, 80, 80), s = generate(b), ents: Ent[] = [];
  for (const f of s.folk) ents.push({ k: 'folk', x: f.x + 0.5, y: 21, z: f.z + 0.5, a: f.kind, r: f.r }); for (const q of s.sheep) ents.push({ k: 'sheep', x: q[0] + 0.5, y: 21, z: q[1] + 0.5 }); for (const q of s.hens) ents.push({ k: 'hen', x: q[0] + 0.5, y: 21, z: q[1] + 0.5 });
  for (const q of s.chimneys) ents.push({ k: 'smoke', x: q[0], y: q[1], z: q[2] }); for (const q of s.falls) ents.push({ k: 'falls', x: q[0], y: q[1], z: q[2] }); ents.push({ k: 'mill', x: s.mill.x, y: s.mill.y, z: s.mill.z });
  for (let z = 60; z < 80; z++) for (let x = 36; x < 56; x++) { const r = nearest(x, z, 0); if (!r || r.d > 3) continue; let t = -1; for (let y = 24; y >= 0 && t < 0; y--) { const q = b.get(x, y, z); if (q && q !== B.CRAG && q !== B.BOULDER && q !== B.FERN && q !== B.PINE && q !== B.LEAF && q !== B.LEAFGOLD && q !== B.LOG && q !== B.BUSH && q !== B.FLOWER) t = y; } if (t < 18) deck(b, x, z, r, 0); }
  return { box: b, ents };
}
