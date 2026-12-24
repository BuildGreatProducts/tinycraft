import { B, OPAQUE } from './blocks';
import { Biome, G, Near, Site, Spot, WATER, nearest, placeAt, sitesIn, spot } from './atlas';
import { Box, H, TS, tkey } from './world';
import { fbm2, h01, hash3, noise2, vnoise3 } from '../core/rng';
import { buildSite } from './places';

/** something alive, moving or noisy that the game should set up when this ground comes into view */
export interface Ent { k: string; x: number; y: number; z: number; a?: number; s?: string; r?: number }
export interface Tile { id: Uint8Array; meta: Uint8Array; ents: Ent[] }
const S = 707;
const TURF_OF: Record<Biome, number> = { meadow: 0, forest: 5, snow: 2, steppe: 1, fen: 3, lake: 4, isle: 0 };
const ROCK_OF: Record<Biome, number> = { meadow: 0, forest: 0, snow: 1, steppe: 2, fen: 4, lake: 0, isle: 0 };

/** a road crossing water or open air rides on a stone arch */
export function deck(b: Box, x: number, z: number, r: Near, bottom: number) {
  if (r.d > r.w + 0.75) return false; const edge = r.d > r.w - 0.25, L = 13, t = ((r.t % L) + L) % L, c = Math.abs(t / L - 0.5) * 2, pier = c > 0.8;
  const under = pier ? bottom : 19 - Math.floor(c ** 5 * 9 + 0.1), moss = (y: number) => (vnoise3(x * 0.3, y * 0.3, z * 0.3, S + 31) > 0.55 ? B.MOSSBRICK : B.BRICK);
  for (let y = Math.max(0, under); y < G; y++) if (!OPAQUE[b.get(x, y, z)]) b.set(x, y, z, moss(y));
  b.set(x, G, z, edge ? moss(G) : h01(x, 9, z, S) < 0.6 ? B.COBBLE : B.BRICK); for (let y = G + 1; y < G + 4; y++) b.set(x, y, z, 0);
  if (edge) { b.set(x, G + 1, z, moss(G + 1)); if (pier && c > 0.9 && r.d > r.w + 0.1) { b.set(x, G + 2, z, B.LANTERN); } }
  return true;
}

/** raw ground: rock, soil, water, roads, seams */
export function columns(b: Box, ents: Ent[]) {
  const P = b.w + 2, f: Spot[] = new Array(P * (b.d + 2)); for (let z = -1; z <= b.d; z++) for (let x = -1; x <= b.w; x++) f[(z + 1) * P + x + 1] = spot(b.x0 + x, b.z0 + z);
  const hs = new Int16Array(b.w * b.d);
  for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
    const x = b.x0 + i, z = b.z0 + j, o = (j + 1) * P + i + 1, s = f[o], t = s.h, rv = nearest(x, z, 1), rd = nearest(x, z, 0), sm = nearest(x, z, 2); hs[j * b.w + i] = t; const near = [f[o + 1], f[o - 1], f[o + P], f[o - P]];
    if (t < 0) { // out over the edge: broken ledges flare towards the foot of the cliff
      const mouth = rv && rv.d < rv.w + 1.6 && s.d > -14;
      if (rv && rv.d < rv.w - 0.35 && near.some((n) => n.h >= 0)) { b.set(x, WATER, z, B.WATER, 1); for (let y = WATER - 1; y >= 0; y--) b.set(x, y, z, B.WATER, 8); if (rv.d < 1.2) ents.push({ k: 'falls', x: x + 0.5, y: WATER, z: z + 0.5 }); continue; }
      if (!mouth && s.d > -10) { let top = -1; for (let y = 0; y <= 17; y++) { const fl = (17 - y) * 0.36 + (vnoise3(x * 0.32, y * 0.28, z * 0.32, S + 11) - 0.5) * 3.6 - 0.9; if (-s.d > fl) continue; b.set(x, y, z, y < 3 ? B.DEEPROCK : vnoise3(x * 0.13, y * 0.2, z * 0.13, S + 12) > 0.66 ? B.SLATE : B.ROCK, ROCK_OF[s.b]); top = y; } if (top > 6) { const p = h01(x, 9, z, S); if (p < 0.2) b.set(x, top + 1, z, B.BOULDER); else if (p < 0.42) { b.set(x, top, z, B.TURF, TURF_OF[s.b]); if (p < 0.3) b.set(x, top + 1, z, B.FERN); } else if (p < 0.5) b.set(x, top + 1, z, B.CRAG); } }
      if (rd) deck(b, x, z, rd, 0); else if (sm && sm.d < 0.62 && sm.t % 3.4 < 2.1) b.set(x, G, z, B.SEAM, dirOf(sm)); continue;
    }
    const steep = near.some((n) => n.h < t - 2), wet = t < WATER, road = rd && rd.d < rd.w + (h01(x, 7, z, S) - 0.5) * 1.1 && !wet && !(placeAt(x, z, -12)?.kind ?? 'wild').match(/city|town|village/), rm = ROCK_OF[s.b], tm = TURF_OF[s.b];
    const shore = !wet && t <= G && near.some((n) => n.h >= 0 && n.h < WATER), dune = s.b === 'steppe' && noise2(x * 0.019, z * 0.019, 33) > 0.56, snowy = s.b === 'snow' && (t > G + 1 || noise2(x * 0.06, z * 0.06, 34) > 0.36), soil = steep ? 0 : 2 + (h01(x, 1, z, S) < 0.4 ? 1 : 0);
    for (let y = 0; y <= t; y++) {
      const dep = t - y; let q: number, m = 0;
      if (dep <= soil && !(steep && dep === 0 && h01(x, 2, z, S) < 0.55)) { if (dep === 0) { if (wet) q = h01(x, 3, z) < 0.6 ? B.SAND : B.PATH; else if (road) q = B.PATH; else if (shore && h01(x, 5, z) < 0.72) q = B.SAND; else if (dune) q = B.SAND; else if (snowy) q = B.SNOW; else { q = B.TURF; m = tm; } } else q = dune || wet ? B.SAND : B.DIRT; }
      else { m = rm; if (y < 2 + noise2(x * 0.3, z * 0.3, S) * 2) { q = B.DEEPROCK; m = 0; } else { q = vnoise3(x * 0.13, y * 0.2, z * 0.13, S + 12) > 0.66 ? B.SLATE : B.ROCK; if (y < 40) { const e = vnoise3(x * 0.42, y * 0.42, z * 0.42, S + 50); if (e > 0.845) q = B.EMBER; else if (e < 0.13 && y < 18) q = B.COPPER; if (q === B.EMBER || q === B.COPPER) m = 0; } } }
      b.set(x, y, z, q, m);
    }
    if (wet) { const flow = rv && rv.d < rv.w + 0.5 ? 16 + (Math.round((Math.atan2(rv.uz, rv.ux) / Math.PI) * 4 + 8) % 8) : 0; for (let y = t + 1; y <= WATER; y++) b.set(x, y, z, B.WATER, flow); if (s.b === 'snow' && !flow && h01(x, 6, z) < 0.94) b.set(x, WATER, z, B.ICE); }
    else if (s.d > 5 && t > 15) caves(b, x, z, t);
    if (rd && wet) deck(b, x, z, rd, t);
    if (sm && sm.d < 0.62 && sm.t % 3.4 < 2.1 && !road && !wet) b.set(x, t + 1, z, B.SEAM, dirOf(sm)); else if (sm && wet && sm.d < 0.62 && sm.t % 3.4 < 2.1 && !b.get(x, G, z)) b.set(x, G, z, B.SEAM, dirOf(sm));
  }
  return { hs, f, P };
}
const dirOf = (n: Near) => Math.round((Math.atan2(n.uz, n.ux) / Math.PI) * 4 + 8) % 4;
/** winding tunnels, with crystals and redcaps where the light never comes */
function caves(b: Box, x: number, z: number, t: number) {
  const top = Math.min(t - (noise2(x * 0.02, z * 0.02, 61) > 0.63 ? 0 : 4), 26); let open = false;
  for (let y = 4; y <= top; y++) { const u = vnoise3(x * 0.055, y * 0.1, z * 0.055, S + 71) - 0.5; if (u > 0.055 || u < -0.055) { open = false; continue; } const v = vnoise3(x * 0.055 + 40, y * 0.1, z * 0.055, S + 72) - 0.5; if (v > 0.06 || v < -0.06) { open = false; continue; } if (!open && OPAQUE[b.get(x, y - 1, z)]) { const p = h01(x, y, z, S + 20); b.set(x, y, z, p < 0.03 ? B.MOONGLASS : p > 0.98 ? B.MUSHROOM : p > 0.95 ? B.BOULDER : 0); } else b.set(x, y, z, 0); open = true; }
}

/* ------------------------------------------------------------------ growing things */
const leafBall = (b: Box, cx: number, cy: number, cz: number, rad: number, id: number, flat = 1.35, m = 0) => { const q = Math.ceil(rad); for (let j = -q; j <= q; j++) for (let k = -q; k <= q; k++) for (let i = -q; i <= q; i++) if (i * i + k * k + j * j * flat <= rad * rad + (h01(cx + i, cy + j, cz + k, S) - 0.5) * 2.2 && !b.get(cx + i, cy + j, cz + k)) b.set(cx + i, cy + j, cz + k, id, m); };
export type TreeKind = 'oak' | 'amber' | 'pine' | 'snowpine' | 'blossom' | 'silver' | 'cap' | 'flat' | 'great';
export function tree(b: Box, x: number, t: number, z: number, kind: TreeKind) {
  const r = (n: number) => h01(x, 60 + n, z, S), P = (a: number) => (r(a) < 0.5 ? 1 : -1); b.set(x, t, z, B.DIRT);
  switch (kind) {
    case 'pine': case 'snowpine': { const ht = 6 + Math.floor(r(1) * 5), m = kind === 'snowpine' ? 1 : 0; for (let y = 1; y < ht - 1; y++) b.set(x, t + y, z, B.LOG, 4); for (let y = 2; y <= ht; y++) { const f = 1 - (y - 2) / (ht - 1), rad = y === ht ? 0 : Math.max(0.6, f * 2.7 * ((ht - y) % 2 ? 0.72 : 1.05)), q = Math.ceil(rad); for (let j = -q; j <= q; j++) for (let k = -q; k <= q; k++) if (j * j + k * k <= rad * rad + 0.35 && !b.get(x + j, t + y, z + k)) b.set(x + j, t + y, z + k, B.PINE, m); } return; }
    case 'cap': { const ht = 4 + Math.floor(r(1) * 5), R = 2 + Math.floor(r(2) * 2.4), m = Math.floor(r(3) * 4); for (let y = 1; y <= ht; y++) b.set(x, t + y, z, B.STALK); for (let k = 0; k <= 2; k++) { const q = k === 0 ? R : k === 1 ? R - 1 : R - 2; if (q < 0) break; for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { if (i * i + j * j > q * q + 0.8) continue; if (k === 0 && i * i + j * j < (q - 1) * (q - 1)) continue; b.set(x + i, t + ht + k, z + j, B.GLOWCAP, m); } } return; }
    case 'flat': { const ht = 5 + Math.floor(r(1) * 3), dx = P(2), dz = P(3); for (let y = 1; y <= ht; y++) b.set(x + (y > 3 ? dx : 0), t + y, z + (y > 4 ? dz : 0), B.LOG); leafBall(b, x + dx, t + ht + 1, z + dz, 3.2, B.LEAFGOLD, 6); return; }
    case 'great': { const ht = 9 + Math.floor(r(1) * 4); for (let y = 1; y <= ht; y++) for (const [i, k] of [[0, 0], [1, 0], [0, 1], [1, 1]]) b.set(x + i, t + y, z + k, B.LOG); for (const [i, k] of [[-1, 0], [2, 1], [0, 2], [1, -1]]) { b.set(x + i, t + 1, z + k, B.LOG); if (r(5 + i) < 0.5) b.set(x + i, t + 2, z + k, B.LOG); } leafBall(b, x, t + ht + 1, z, 4.2, B.LEAF); leafBall(b, x + 3, t + ht - 1, z + 1, 2.8, B.LEAF); leafBall(b, x - 3, t + ht - 1, z - 1, 2.8, B.LEAF); leafBall(b, x, t + ht - 2, z + 4, 2.4, B.LEAF); return; }
    default: { const id = kind === 'amber' ? B.LEAFGOLD : kind === 'blossom' ? B.BLOSSOM : kind === 'silver' ? B.SILVERLEAF : B.LEAF, ht = 3 + Math.floor(r(1) * 3) + (kind === 'silver' ? 2 : 0); for (let y = 1; y <= ht; y++) b.set(x, t + y, z, B.LOG, kind === 'silver' ? 8 : 0); leafBall(b, x, t + ht + 1, z, 2.1 + r(2) * 0.6, id); if (r(3) < 0.7) leafBall(b, x + P(4), t + ht, z + P(5), 1.7, id); }
  }
}
function treeFor(b: Biome, x: number, z: number, h: number): TreeKind | null {
  const p = h01(x, 70, z, S), den = noise2(x * 0.03, z * 0.03, S + 70), mix = noise2(x * 0.045 + 5, z * 0.045, S + 71), q = h01(x, 71, z, S);
  switch (b) {
    case 'meadow': if (p > (den > 0.56 ? 0.75 : den > 0.45 ? 0.07 : 0.02)) return null; return mix > 0.62 ? 'pine' : mix < 0.32 ? 'amber' : 'oak';
    case 'forest': if (p > (den > 0.3 ? 0.9 : 0.35)) return null; return q < 0.05 ? 'great' : mix > 0.55 ? 'pine' : mix < 0.27 ? 'cap' : q > 0.93 ? 'amber' : 'oak';
    case 'snow': if (h > 42 || p > (den > 0.5 ? 0.6 : 0.08)) return null; return 'snowpine';
    case 'steppe': if (p > (den > 0.62 ? 0.42 : 0.035)) return null; return q < 0.75 ? 'flat' : 'amber';
    case 'fen': if (p > (den > 0.5 ? 0.45 : 0.06)) return null; return mix > 0.5 ? 'silver' : 'cap';
    case 'lake': if (p > (den > 0.45 ? 0.4 : 0.06)) return null; return q < 0.7 ? 'blossom' : 'oak';
    default: if (p > 0.25) return null; return q < 0.5 ? 'pine' : 'oak';
  }
}
const TC = 4;
/** trees, boulders, ferns and flowers. `ok` can veto a spot, such as someone's kitchen floor. */
export function flora(b: Box, hs: Int16Array, sp: (x: number, z: number) => Spot, ok: (x: number, z: number, room: number) => boolean) {
  for (let j = Math.floor((b.z0 - 6) / TC); j <= Math.floor((b.z0 + b.d + 6) / TC); j++) for (let i = Math.floor((b.x0 - 6) / TC); i <= Math.floor((b.x0 + b.w + 6) / TC); i++) {
    const c = hash3(i, 3, j, S), x = i * TC + (c % TC), z = j * TC + ((c >>> 8) % TC); if (!ok(x, z, 2)) continue; const [dl] = [0]; void dl;
    const s = sp(x, z); if (s.h < G || s.d < 2.5) continue; const k = treeFor(s.b, x, z, s.h); if (!k) continue; if (s.b === 'steppe' && noise2(x * 0.019, z * 0.019, 33) > 0.56) continue;
    const rd = nearest(x, z, 0); if (rd && rd.d < 5.2) continue; const rv = nearest(x, z, 1); if (rv && rv.d < rv.w + 1.6) continue; const sm = nearest(x, z, 2); if (sm && sm.d < 3) continue;
    if (Math.abs(sp(x + 1, z).h - s.h) > 2 || Math.abs(sp(x, z + 1).h - s.h) > 2) continue; tree(b, x, s.h, z, k);
  }
  for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
    const x = b.x0 + i, z = b.z0 + j, t = hs[j * b.w + i]; if (t < WATER - 4 || !ok(x, z, 0)) continue; const s = sp(x, z), p = h01(x, 8, z, S);
    if (t < WATER) { if (b.get(x, WATER + 1, z)) continue; const w = b.get(x, WATER, z); if (w !== B.WATER) continue; const nb = Math.min(sp(x + 1, z).h, sp(x - 1, z).h, sp(x, z + 1).h, sp(x, z - 1).h), hb = Math.max(sp(x + 1, z).h, sp(x - 1, z).h, sp(x, z + 1).h, sp(x, z - 1).h); if (hb >= G && s.b !== 'snow' && p < 0.3) b.set(x, G, z, B.REED); else if (nb < WATER && s.b !== 'snow' && b.getMeta(x, WATER, z) === 0 && p > 0.95 - (noise2(x * 0.1, z * 0.1, 88) > 0.6 ? 0.25 : 0)) b.set(x, G, z, B.LILY); continue; }
    if (b.get(x, t + 1, z)) continue; const g = b.get(x, t, z); let drop = 0; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) drop = Math.max(drop, t - sp(x + a, z + c).h); if (drop > 40) drop = 6;
    const n = noise2(x * 0.21, z * 0.21, S + 60); if (g !== B.TURF && g !== B.ROCK && g !== B.SNOW && g !== B.SAND) continue; const rd = nearest(x, z, 0); if (rd && rd.d < 2.8) continue;
    if (g !== B.SAND) { if (drop >= 3 && p < 0.2 + (n - 0.4) * 1.3) { b.set(x, t + 1, z, B.CRAG); if (p < 0.13 && n > 0.45) { b.set(x, t + 2, z, B.CRAG); if (p < 0.04) b.set(x, t + 3, z, B.CRAG); } continue; } if ((drop >= 2 && p < 0.42) || p > 0.992) { b.set(x, t + 1, z, B.BOULDER); continue; } }
    if (g === B.SAND) { if (s.b === 'steppe' && p > 0.986) { b.set(x, t + 1, z, B.SPIKE); if (p > 0.992) b.set(x, t + 2, z, B.SPIKE); } else if (s.b === 'steppe') { if (p < 0.007) b.set(x, t + 1, z, B.BOULDER); else if (p < 0.012) b.set(x, t + 1, z, B.BUSH); else if (n > 0.56 && p < 0.075) b.set(x, t + 1, z, B.FERN); } continue; } if (g !== B.TURF) { if (g === B.SNOW && p < 0.006) b.set(x, t + 1, z, B.BUSH); continue; }
    const u = h01(x, 10, z, S), m = noise2(x * 0.2, z * 0.2, S + 80), fl = noise2(x * 0.05, z * 0.05, S + 81); const F = s.b === 'steppe' ? 0.5 : 1;
    if (u < (0.05 + m * 0.1) * F) b.set(x, t + 1, z, B.FERN); else if (u > (s.b === 'lake' ? 0.82 : 0.9) && fl > (s.b === 'lake' ? 0.42 : 0.52)) b.set(x, t + 1, z, B.FLOWER, s.b === 'fen' ? 2 : s.b === 'lake' ? 1 : 0); else if (u > 0.985) b.set(x, t + 1, z, B.BUSH); else if (u > 0.965 && (m > 0.55 || s.b === 'forest')) b.set(x, t + 1, z, B.MUSHROOM); else if (s.b === 'fen' && u > 0.955 && n > 0.6) b.set(x, t + 1, z, B.MOONGLASS, 1 + Math.floor(h01(x, 12, z) * 5));
  }
}

/* ------------------------------------------------------------------ tiles */
export interface Built { box: Box; ents: Ent[] }
const built = new Map<string, Built>(), tiles = new Map<number, Tile>();
function siteOf(s: Site): Built {
  let q = built.get(s.id); if (q) { built.delete(s.id); built.set(s.id, q); return q; } q = buildSite(s); built.set(s.id, q); if (built.size > 14) built.delete(built.keys().next().value!); return q;
}
export function tileAt(tx: number, tz: number): Tile {
  const k = tkey(tx, tz); let t = tiles.get(k); if (t) { tiles.delete(k); tiles.set(k, t); return t; } t = make(tx, tz); tiles.set(k, t); if (tiles.size > 260) tiles.delete(tiles.keys().next().value!); return t;
}
function make(tx: number, tz: number): Tile {
  const x0 = tx * TS, z0 = tz * TS, x1 = x0 + TS, z1 = z0 + TS, b = new Box(x0, z0, TS, TS), ents: Ent[] = [], sites = sitesIn(x0 - 6, z0 - 6, x1 + 6, z1 + 6);
  const covers = (s: Site, a: number, c: number, p = 0) => a >= s.x - s.r - p && a < s.x + s.r + p && c >= s.z - s.r - p && c < s.z + s.r + p;
  const whole = sites.find((s) => covers(s, x0, z0) && covers(s, x1 - 1, z1 - 1));
  if (!whole) { const c = columns(b, ents), P = c.P; const sp = (x: number, z: number) => { const i = x - x0 + 1, j = z - z0 + 1; return i >= 0 && j >= 0 && i < P && j < TS + 2 ? c.f[j * P + i] : spot(x, z); }; flora(b, c.hs, sp, (x, z, room) => !sites.some((s) => covers(s, x, z, room))); }
  for (const s of whole ? [whole] : sites) {
    const q = siteOf(s), B0 = q.box, ax = Math.max(x0, B0.x0), bx = Math.min(x1, B0.x0 + B0.w), az = Math.max(z0, B0.z0), bz = Math.min(z1, B0.z0 + B0.d); if (ax >= bx || az >= bz) continue;
    for (let y = 0; y < H; y++) for (let z = az; z < bz; z++) { const f = B0.at(ax, y, z), o = b.at(ax, y, z); b.id.set(B0.id.subarray(f, f + bx - ax), o); b.meta.set(B0.meta.subarray(f, f + bx - ax), o); }
    for (let i = ents.length - 1; i >= 0; i--) if (covers(s, ents[i].x, ents[i].z)) ents.splice(i, 1);
    for (const e of q.ents) if (e.x >= x0 && e.x < x1 && e.z >= z0 && e.z < z1) ents.push(e);
  }
  if (!whole) wildlife(b, x0, z0, ents); return { id: b.id, meta: b.meta, ents };
}
/** herds and flocks out in the open */
function wildlife(b: Box, x0: number, z0: number, ents: Ent[]) {
  const p = h01(x0, 90, z0, S), x = x0 + 8, z = z0 + 8; const s = spot(x, z); if (s.h < G || s.d < 10 || b.get(x, s.h, z) === B.PATH) return;
  if (s.b === 'steppe' && p < 0.05) for (let i = 0; i < 3; i++) ents.push({ k: 'horse', x: x + i * 2 - 2, y: s.h + 1, z: z + (i % 2) * 3, a: Math.floor(h01(x, i, z) * 6) }); else if (s.b === 'meadow' && p < 0.07) for (let i = 0; i < 3; i++) ents.push({ k: 'sheep', x: x + i * 2, y: s.h + 1, z: z + (i % 2) * 2, a: i }); else if (s.b === 'meadow' && p > 0.985) ents.push({ k: 'horse', x, y: s.h + 1, z, a: Math.floor(p * 9e3) % 6 });
}
void fbm2;
