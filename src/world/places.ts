import { B, OPAQUE } from './blocks';
import { Site, allDocks, mooring, nearest, siteById, spot } from './atlas';
import { Box } from './world';
import { generate } from './island';
import { Built, Ent, columns, deck, flora } from './terrain';
import { Kit } from './kit';
import { plan } from './towns';

/** Build everything inside one settlement or landmark. Runs in a worker, once per place. */
export function buildSite(s: Site): Built {
  if (s.kind === 'home') return home();
  const b = new Box(s.x - s.r, s.z - s.r, s.r * 2, s.r * 2), ents: Ent[] = [], c = columns(b, ents), P = c.P;
  const sp = (x: number, z: number) => { const i = x - b.x0 + 1, j = z - b.z0 + 1; return i >= 0 && j >= 0 && i < P && j < b.d + 2 ? c.f[j * P + i] : spot(x, z); };
  const k = new Kit(b, s, ents, c.hs); plan(k); const town = s.kind !== 'wild';
  flora(b, c.hs, sp, (x, z, room) => { if (x < b.x0 + room || z < b.z0 + room || x >= b.x0 + b.w - room || z >= b.z0 + b.d - room) return false; if (!room) return !k.isTaken(x, z); if (town && Math.hypot(x - s.x, z - s.z) < s.flat - 2) return false; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (k.isTaken(x + i, z + j)) return false; return true; });
  return { box: b, ents };
}
function home(): Built {
  const b = new Box(0, 0, 80, 80), s = generate(b), ents: Ent[] = [];
  for (const f of s.folk) ents.push({ k: 'folk', x: f.x + 0.5, y: 21, z: f.z + 0.5, a: f.kind, r: f.r }); for (const q of s.sheep) ents.push({ k: 'sheep', x: q[0] + 0.5, y: 21, z: q[1] + 0.5 }); for (const q of s.hens) ents.push({ k: 'hen', x: q[0] + 0.5, y: 21, z: q[1] + 0.5 });
  for (const q of s.chimneys) ents.push({ k: 'smoke', x: q[0], y: q[1], z: q[2] }); for (const q of s.falls) ents.push({ k: 'falls', x: q[0], y: q[1], z: q[2] }); ents.push({ k: 'mill', x: s.mill.x, y: s.mill.y, z: s.mill.z });
  for (let z = 60; z < 80; z++) for (let x = 36; x < 56; x++) { const r = nearest(x, z, 0); if (!r || r.d > 3) continue; let t = -1; for (let y = 24; y >= 0 && t < 0; y--) { const q = b.get(x, y, z); if (q && q !== B.CRAG && q !== B.BOULDER && q !== B.FERN && q !== B.PINE && q !== B.LEAF && q !== B.LEAFGOLD && q !== B.LOG && q !== B.BUSH && q !== B.FLOWER) t = y; } if (t < 18) deck(b, x, z, r, 0); }
  // the first spool, a needle's eye and a boat, waiting for someone small enough to need them
  const hs = new Int16Array(6400); for (let z = 0; z < 80; z++) for (let x = 0; x < 80; x++) { let y = 60; while (y >= 0 && !OPAQUE[b.get(x, y, z)]) y--; hs[z * 80 + x] = y; } const k = new Kit(b, siteById('home')!, ents, hs); k.gate(24, 3); { let y = 26; while (y > 10 && b.get(63, y, 38) !== B.MOONGLASS) y--; if (y > 10) b.set(63, y, 38, B.SPOOL, 0); }
  for (let z = 67; z <= 72; z++) for (const x of [51, 52]) { b.set(x, 20, z, B.PLANK); for (let y = 21; y < 24; y++) b.set(x, y, z, 0); } b.set(51, 21, 71, B.BERTH); b.set(52, 21, 72, B.LANTERN); const m = mooring(allDocks().find((d) => d.id === 'home')!); ents.push({ k: 'skiff', x: m[0], y: m[1], z: m[2], r: 0.1, s: 'home' });
  return { box: b, ents };
}
