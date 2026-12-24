import { clamp, fbm2, h01, lerp, noise2, smooth } from '../core/rng';

/**
 * The map of the realm: great plateaus standing in a sea of mist, the settlements on them, and the
 * roads, rivers and seams that run between. Everything here is a pure function of position, so any
 * thread can work out any piece of the world without knowing about the rest.
 */
export type Biome = 'meadow' | 'forest' | 'snow' | 'steppe' | 'fen' | 'lake' | 'isle';
export interface Land { name: string; x: number; z: number; r: number; b: Biome }
export const G = 20, WATER = 19;
export const LANDS: Land[] = [
  { name: 'Middlemark', x: 120, z: 385, r: 288, b: 'meadow' }, { name: 'Hushwood', x: -400, z: 200, r: 245, b: 'forest' }, { name: 'The Hoarfells', x: -240, z: -430, r: 285, b: 'snow' },
  { name: 'Saffron Reach', x: 480, z: -240, r: 290, b: 'steppe' }, { name: 'Moonfen', x: 660, z: 400, r: 228, b: 'fen' }, { name: 'Tarnwater', x: 60, z: 930, r: 250, b: 'lake' },
  { name: 'Halfpenny Isle', x: 150, z: -150, r: 62, b: 'meadow' }, { name: 'The Pincushion', x: -160, z: -60, r: 56, b: 'forest' }, { name: 'Gullstack', x: 360, z: 95, r: 52, b: 'isle' }, { name: "Dragon's Cradle", x: 160, z: -610, r: 80, b: 'steppe' },
  { name: 'Lantern Rock', x: -430, z: 610, r: 72, b: 'forest' }, { name: 'The Far Fen', x: 490, z: 800, r: 78, b: 'fen' }, { name: 'Snowdrop', x: -620, z: -190, r: 60, b: 'snow' }, { name: 'Marrow Isle', x: 900, z: 90, r: 74, b: 'lake' },
];

export type Kind = 'home' | 'city' | 'town' | 'village' | 'wild';
export interface Site { id: string; name: string; kind: Kind; x: number; z: number; /** half the box */ r: number; /** radius levelled for building */ flat: number; lvl: number; style: string; seed: number; what?: string; blurb?: string }
const S = (id: string, name: string, kind: Kind, x: number, z: number, r: number, style: string, blurb = '', lvl = G, what?: string): Site => ({ id, name, kind, x, z, r, flat: r - 10, lvl, style, seed: (x * 73856093) ^ (z * 19349663), what, blurb });
export const TOWNS: Site[] = [
  { ...S('home', 'Thimblekeep', 'home', 40, 40, 40, 'keep', 'Where your thimble was found') },
  S('brindlewick', 'Brindlewick', 'town', 66, 190, 42, 'thatch', 'Barley, bees and slow afternoons'),
  S('candlemarch', 'Candlemarch', 'city', 140, 416, 74, 'royal', 'The old capital, ten thousand candles high'),
  S('otterford', 'Otterford', 'town', 318, 292, 42, 'river', 'Boats, bridges and smoked trout'),
  S('thistledown', 'Thistledown', 'village', -70, 440, 32, 'thatch', 'Mostly sheep, by a wide margin'),
  S('mossbeck', 'Mossbeck', 'town', -372, 190, 46, 'forest', 'Built under the boughs, and partly in them'),
  S('rimeholt', 'Rimeholt', 'town', -200, -346, 46, 'snow', 'Warm windows at the foot of the Fells'),
  S('cinderford', 'Cinderford', 'village', -352, -476, 34, 'snow', 'Miners, and the stories miners tell', 22),
  S('sunspindle', 'Sunspindle', 'city', 430, -262, 70, 'sand', 'Gold domes, blue shade, a market for every hour'),
  S('dapplewell', 'Dapplewell', 'village', 604, -136, 34, 'sand', 'Horse country'),
  S('moonwick', 'Moonwick', 'city', 652, 392, 68, 'moon', 'Where weavers study the night'),
  S('petalmere', 'Petalmere', 'town', 62, 900, 48, 'blossom', 'Always spring, nobody knows why'),
];
export const WILDS: Site[] = [
  S('cradle', "Dragon's Cradle", 'wild', 178, -602, 34, 'steppe', 'Warm stones and very large eggs', 26, 'cradle'), S('elder', 'The Hollow Elder', 'wild', -480, 96, 26, 'forest', 'Older than the mist', 22, 'elder'),
  S('lanternrock', 'Lantern Rock', 'wild', -405, 618, 24, 'forest', 'A light for anyone out late', 22, 'lighthouse'), S('gullstack', 'Gullstack', 'wild', 332, 105, 22, 'isle', '', 22, 'lighthouse'),
  S('halfpenny', 'Halfpenny Isle', 'wild', 119, -112, 24, 'meadow', '', 21, 'roost'), S('snowdrop', 'Snowdrop', 'wild', -558, -151, 24, 'snow', '', 24, 'roost'), S('marrow', 'Marrow Isle', 'wild', 878, 116, 24, 'lake', '', 21, 'ringgrove'), S('farfen', 'The Far Fen', 'wild', 490, 800, 24, 'fen', '', 21, 'ringgrove'),
];
export const PLACES = [...TOWNS, ...WILDS];
/** fixed fittings, as offsets from the middle of a place: the needle's eye, the balloon meadow, the great spool and the thread wound on it (0 ember 1 dew 2 gale 3 root 4 moon, 5 the Great Loom, 6 gale and root together) */
export interface Fit { gate?: [number, number]; pad?: [number, number]; spool?: [number, number]; thread?: number }
export const FITS: Record<string, Fit> = {
  home: { gate: [24, 3], spool: [23, -2], thread: 6 }, brindlewick: { gate: [10, -7], pad: [22, 14] }, candlemarch: { gate: [16, -9], pad: [44, 24], spool: [-19, -19], thread: 5 }, otterford: { gate: [10, -8] }, thistledown: { gate: [8, -6] },
  mossbeck: { gate: [10, -8], pad: [24, 14] }, rimeholt: { gate: [10, -8], pad: [24, 15] }, cinderford: { gate: [8, -6], spool: [-6, 8], thread: 2 }, sunspindle: { gate: [16, -9], pad: [42, 24], spool: [-18, -18], thread: 0 }, dapplewell: { gate: [8, -6], pad: [18, 14] },
  moonwick: { gate: [16, -9], pad: [42, 22], spool: [-18, -18], thread: 4 }, petalmere: { gate: [12, -8], pad: [28, 16], spool: [-10, -10], thread: 1 }, elder: { gate: [9, 8], spool: [0, 7], thread: 3 }, cradle: { gate: [13, 12], spool: [9, 15], thread: 0 }, marrow: { gate: [8, 6], spool: [0, 0], thread: 1 }, farfen: { gate: [8, 6], spool: [0, 0], thread: 4 },
};
export const fitAt = (id: string, k: 'gate' | 'pad' | 'spool'): [number, number] | null => { const s = siteById(id), f = FITS[id]?.[k]; return s && f ? [s.x + f[0], s.z + f[1]] : null; };
/** fixed spots on the first island */
export const HOME = { spawn: [38.5, 21, 52.5], beacon: [25, 48, 32], mine: [58, 21, 36], crystal: [48, 8, 18] };
export const siteById = (id: string) => PLACES.find((p) => p.id === id);

/* ------------------------------------------------------------------ lines: roads, rivers, seams */
interface Seg { ax: number; az: number; dx: number; dz: number; l2: number; t0: number; len: number; k: number; w: number; n: number }
const CELL = 32, grid = new Map<number, Seg[]>();
const gk = (i: number, j: number) => (i + 2048) * 4096 + j + 2048;
export interface Line { k: number; pts: [number, number][]; from?: string; to?: string }
export const LINES: Line[] = [];
/** k: 0 road, 1 river, 2 seam */
function line(k: number, raw: number[][], wig: number, w: number, from?: string, to?: string) {
  const pts: [number, number][] = [], n0 = LINES.length; let tot = 0; for (let i = 0; i + 1 < raw.length; i++) tot += Math.hypot(raw[i + 1][0] - raw[i][0], raw[i + 1][1] - raw[i][1]);
  let run = 0; for (let i = 0; i + 1 < raw.length; i++) { const [ax, az] = raw[i], [bx, bz] = raw[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 9)); for (let q = 0; q < n; q++) { const t = q / n, s = run + l * t, f = Math.min(1, s / 70, (tot - s) / 70), o = ((noise2(s * 0.017, n0 * 9.1, 881) - 0.5) * 2 + (noise2(s * 0.045, n0 * 5.3, 882) - 0.5) * 0.7) * wig * f; pts.push([ax + (bx - ax) * t - ((bz - az) / l) * o, az + (bz - az) * t + ((bx - ax) / l) * o]); } run += l; }
  pts.push(raw[raw.length - 1] as [number, number]); LINES.push({ k, pts, from, to }); let t0 = 0;
  for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), s: Seg = { ax, az, dx, dz, l2: dx * dx + dz * dz || 1, t0, len, k, w, n: n0 }; t0 += len; const P = 20; for (let a = Math.floor((Math.min(ax, bx) - P) / CELL); a <= Math.floor((Math.max(ax, bx) + P) / CELL); a++) for (let b = Math.floor((Math.min(az, bz) - P) / CELL); b <= Math.floor((Math.max(az, bz) + P) / CELL); b++) { const key = gk(a, b); let g = grid.get(key); if (!g) grid.set(key, (g = [])); g.push(s); } }
}
const at = (id: string): number[] => { const s = siteById(id)!; return [s.x, s.z]; };
const road = (a: string, b: string, ...via: number[][]) => line(0, [at(a), ...via, at(b)], 13, 2.1, a, b);
line(0, [[45, 65], [46, 84], [52, 130], at('brindlewick')], 5, 2.1, 'home', 'brindlewick');
road('brindlewick', 'candlemarch', [110, 280], [136, 330]); road('candlemarch', 'otterford', [230, 380], [300, 350]); road('candlemarch', 'thistledown', [40, 440]); road('otterford', 'moonwick', [390, 300], [500, 370]); road('thistledown', 'mossbeck', [-150, 400], [-260, 270]);
road('candlemarch', 'petalmere', [130, 520], [90, 640], [70, 780]); road('mossbeck', 'rimeholt', [-370, 90], [-330, -60], [-250, -230]); road('rimeholt', 'cinderford', [-270, -400]); road('moonwick', 'dapplewell', [670, 260], [650, 60]); road('dapplewell', 'sunspindle', [540, -190]);
line(0, [at('mossbeck'), [-420, 130], at('elder')], 8, 1.6, 'mossbeck', 'elder');
// rivers all sit at one level and pour off the edge of the land
line(1, [[-70, 310], [30, 318], [130, 306], [230, 318], [320, 334], [400, 352], [470, 330]], 10, 3.6); line(1, [[-430, 330], [-340, 262], [-230, 262], [-120, 250]], 14, 2.8); line(1, [[620, -380], [548, -300], [506, -176], [392, -132], [230, -30]], 12, 3.2);
line(1, [[720, 300], [724, 400], [690, 500], [720, 680]], 14, 2.8); line(1, [[90, 960], [-20, 985], [-130, 1000], [-260, 1040]], 12, 3); line(1, [[-250, -330], [-150, -292], [-60, -260], [40, -190]], 10, 2.8); line(1, [[-300, 90], [-250, 60], [-180, 30], [-90, 10]], 6, 2.2);
// seams: the stitching that holds the lands together
const seam = (a: string, b: string, ...via: number[][]) => line(2, [at(a), ...via, at(b)], 16, 1, a, b);
line(2, [[63, 38], [96, 90], at('brindlewick')], 8, 1, 'home', 'brindlewick'); seam('brindlewick', 'candlemarch', [40, 300]); seam('candlemarch', 'moonwick', [330, 440], [480, 440]); seam('candlemarch', 'petalmere', [200, 640]); seam('candlemarch', 'mossbeck', [-100, 330]);
seam('mossbeck', 'rimeholt', [-460, -80]); seam('rimeholt', 'cradle', [0, -480]); seam('cradle', 'sunspindle', [300, -440]); seam('sunspindle', 'moonwick', [560, 40]); line(2, [[63, 38], [110, -40], at('halfpenny'), [290, -210], at('sunspindle')], 10, 1, 'home', 'sunspindle'); line(2, [[63, 38], [-60, -20], at('rimeholt')], 14, 1, 'home', 'rimeholt');

export interface Near { d: number; t: number; ux: number; uz: number; w: number; n: number }
/** nearest line of a kind within about 18 blocks */
export function nearest(x: number, z: number, k: number): Near | null {
  const g = grid.get(gk(Math.floor(x / CELL), Math.floor(z / CELL))); if (!g) return null; let best: Near | null = null, bd = 18;
  for (const s of g) { if (s.k !== k) continue; const t = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2), d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t); if (d < bd) { bd = d; best = { d, t: s.t0 + t * s.len, ux: s.dx / s.len, uz: s.dz / s.len, w: s.w, n: s.n }; } }
  return best;
}

/* ------------------------------------------------------------------ shape of the land */
export interface Spot { /** top solid block, -1 in the mist */ h: number; /** blocks inland, negative out in the mist */ d: number; b: Biome; land: number }
const ISLE = 150;
/** how far inland a spot is, and on which land */
export function inland(x: number, z: number): [number, number, Biome] {
  const wx = x + (noise2(x * 0.0068, z * 0.0068, 911) - 0.5) * 150 + (noise2(x * 0.015, z * 0.015, 901) - 0.5) * 60 + (noise2(x * 0.047, z * 0.047, 903) - 0.5) * 20 + (noise2(x * 0.16, z * 0.16, 905) - 0.5) * 5, wz = z + (noise2(x * 0.0068, z * 0.0068, 912) - 0.5) * 150 + (noise2(x * 0.015, z * 0.015, 902) - 0.5) * 60 + (noise2(x * 0.047, z * 0.047, 904) - 0.5) * 20 + (noise2(x * 0.16, z * 0.16, 906) - 0.5) * 5;
  let d = -999, l = -1, b: Biome = 'isle'; for (let i = 0; i < LANDS.length; i++) { const L = LANDS[i], q = L.r - Math.hypot(wx - L.x, wz - L.z); if (q > d) { d = q; l = i; b = L.b; } }
  if (d < 0) { // scattered islets, for ever
    const ci = Math.floor(x / ISLE), cj = Math.floor(z / ISLE); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = ci + i, c = cj + j, p = h01(a, 5, c, 77); if (p > 0.62) continue; const cx = (a + 0.2 + 0.6 * h01(a, 6, c, 77)) * ISLE, cz = (c + 0.2 + 0.6 * h01(a, 7, c, 77)) * ISLE, r = 9 + p * 38; if (Math.hypot(cx - 40, cz - 40) < 66 + r) continue; let ok = true; for (const L of LANDS) if (Math.hypot(cx - L.x, cz - L.z) < L.r + r + 22) { ok = false; break; } if (!ok) continue; const q = r - Math.hypot(x + (noise2(x * 0.09, z * 0.09, 907) - 0.5) * 14 - cx, z + (noise2(x * 0.09, z * 0.09, 908) - 0.5) * 14 - cz); if (q > d) { d = q; l = -2; b = (['isle', 'meadow', 'forest', 'lake', 'steppe'] as Biome[])[Math.floor(h01(a, 8, c, 77) * 5)]; } }
  }
  if (x > -8 && z > -8 && x < 88 && z < 88) { const q = 26 - Math.hypot(x - 40, z - 40); if (q > d - 30) { d = q; l = -3; b = 'meadow'; } }
  return [d, l, b];
}
function relief(x: number, z: number, d: number, b: Biome): [number, number] {
  const a = fbm2(x * 0.0095, z * 0.0095, 3, 11) - 0.46, e = fbm2(x * 0.062, z * 0.062, 3, 13) - 0.5; let h = G, lo = G;
  switch (b) {
    case 'meadow': lo = G + 1.7 + (a > 0 ? a * 34 : a * 20); h = lo + e * 4; break;
    case 'forest': lo = G + 1.5 + a * 40; h = lo + e * 6; break;
    case 'snow': { const n = noise2(x * 0.0085, z * 0.0085, 21), r = 1 - Math.abs(n * 2 - 1), q = 1 - Math.abs(noise2(x * 0.021 + 5, z * 0.021, 22) * 2 - 1); lo = G + 2 + a * 14; h = lo + (r * r * r * 30 + q * q * 9 * r) * smooth(8, 110, d) + e * 5; break; }
    case 'steppe': { lo = G + 1 + a * 20; const m = noise2(x * 0.013, z * 0.013, 31) + e * 0.1; h = lo + e * 2.4 + smooth(0.6, 0.635, m) * 7 + smooth(0.72, 0.75, m) * 7 + smooth(0.83, 0.85, m) * 5; break; }
    case 'fen': lo = G - 0.2 + a * 17; h = lo + e * 4.5; break;
    case 'lake': lo = G + 0.6 + a * 34 - Math.max(0, 0.1 - Math.abs(a + 0.12)) * 26; h = lo + e * 3; break;
    default: lo = G + 1 + a * 20; h = lo + e * 6;
  }
  return [h, lo];
}
/** levelled ground for settlements */
const flats = PLACES.filter((p) => p.kind !== 'home');
export function spot(x: number, z: number): Spot {
  const [d, land, b] = inland(x, z); if (d < 0) return { h: -1, d, b, land };
  const r = relief(x, z, d, b); let h = r[0]; const lo = r[1];
  // headlands stand a little proud, and no lake may spill over the edge
  h += noise2(x * 0.031, z * 0.031, 41) * 6 * smooth(30, 6, d) * (b === 'fen' || b === 'lake' ? 0.4 : 1); if (d < 10) h = Math.max(h, G);
  const rv = nearest(x, z, 1); if (rv) { h = lerp(G, h, smooth(rv.w + 1.5, rv.w + 15, rv.d)); if (rv.d < rv.w) h = WATER - 1 - Math.round((1 - rv.d / rv.w) * 2.2); else if (rv.d < rv.w + 3) h = Math.min(Math.max(h, G - 0.4), G + 0.4); }
  const rd = nearest(x, z, 0); if (rd && !(rv && rv.d < rv.w + 1)) { const hr = lerp(G, Math.max(G, G + (lo - G) * 0.45), smooth(6, 40, d)); h = lerp(hr, h, smooth(2.4, 11, rd.d)); }
  for (const p of flats) { const q = Math.max(Math.abs(x - p.x), Math.abs(z - p.z)); if (q > p.r + 4) continue; const m = Math.hypot(x - p.x, z - p.z), t = smooth(p.flat, p.flat + 14, m); if (t < 1 && !(rv && rv.d < rv.w + 1)) h = lerp(p.lvl + (h - p.lvl) * 0.06, h, t); }
  return { h: Math.round(clamp(h, 9, 60)), d, b, land };
}

/** the settlement or landmark whose ground this is */
export function placeAt(x: number, z: number, pad = 0): Site | null { for (const p of PLACES) if (Math.hypot(x - p.x, z - p.z) < p.r + pad) return p; return null; }
export function landName(x: number, z: number): string { const [d, l] = inland(x, z); if (d < -4) return 'The Mist'; return l >= 0 ? LANDS[l].name : l === -3 ? 'Thimblekeep' : ''; }

/* ------------------------------------------------------------------ smaller places scattered between */
export const WCELL = 104;
const TYPES: Record<Biome, string[]> = {
  meadow: ['farm', 'farm', 'windmill', 'camp', 'ruin', 'ring', 'well', 'chapel', 'cottage'], forest: ['camp', 'glowring', 'ruin', 'ring', 'cottage', 'glowring', 'chest'], snow: ['camp', 'ruin', 'roost', 'spring', 'crystal', 'cabin', 'chest'],
  steppe: ['camp', 'ruin', 'oasis', 'ring', 'crystal', 'herd', 'herd'], fen: ['crystal', 'glowring', 'floating', 'ring', 'crystal', 'ruin', 'floating'], lake: ['well', 'cottage', 'ring', 'chapel', 'camp', 'chest'], isle: ['ruin', 'chest', 'ring', 'lighthouse'],
};
const wcache = new Map<number, Site | null>();
export function wildIn(i: number, j: number): Site | null {
  const k = gk(i, j); if (wcache.has(k)) return wcache.get(k)!; let out: Site | null = null; const p = h01(i, 1, j, 303);
  if (p < 0.8) for (let t = 0; t < 6 && !out; t++) {
    const x = Math.round((i + 0.18 + 0.64 * h01(i, 2 + t, j, 303)) * WCELL), z = Math.round((j + 0.18 + 0.64 * h01(i, 20 + t, j, 303)) * WCELL), [d, , b] = inland(x, z); if (d < 9) continue;
    if (placeAt(x, z, 26) || dockSites().some((p) => Math.hypot(p.x - x, p.z - z) < 36) || Math.hypot(x - 40, z - 40) < 75) continue; const rd = nearest(x, z, 0), rv = nearest(x, z, 1); if ((rd && rd.d < 15) || (rv && rv.d < 17)) continue; const s = spot(x, z); if (s.h < G) continue;
    const L = TYPES[b], what = d < 24 && b !== 'isle' ? 'chest' : L[Math.floor(h01(i, 40, j, 303) * L.length)]; out = { id: `w${i},${j}`, name: '', kind: 'wild', x, z, r: 13, flat: 6, lvl: s.h, style: b, seed: Math.floor(h01(i, 50, j, 303) * 1e9), what };
  }
  if (wcache.size > 4000) wcache.clear(); wcache.set(k, out); return out;
}
/** every place whose box touches a rectangle */
export function sitesIn(x0: number, z0: number, x1: number, z1: number): Site[] {
  const o = PLACES.filter((p) => p.x + p.r > x0 && p.x - p.r < x1 && p.z + p.r > z0 && p.z - p.r < z1);
  for (let j = Math.floor((z0 - 13) / WCELL); j <= Math.floor((z1 + 13) / WCELL); j++) for (let i = Math.floor((x0 - 13) / WCELL); i <= Math.floor((x1 + 13) / WCELL); i++) { const p = wildIn(i, j); if (p && p.x + p.r > x0 && p.x - p.r < x1 && p.z + p.r > z0 && p.z - p.r < z1) o.push(p); }
  for (const p of dockSites()) if (p.x + p.r > x0 && p.x - p.r < x1 && p.z + p.r > z0 && p.z - p.r < z1) o.push(p); return o;
}
/** where a skiff can be moored: the edge of the land seen from a town, looking one way */
export interface Dock { id: string; x: number; z: number; ux: number; uz: number }
const DOCKS: [string, number, number][] = [['home', 0, 0], ['brindlewick', -1, -0.5], ['otterford', 0.6, -1], ['mossbeck', 0.4, 1], ['rimeholt', 1, 0.9], ['sunspindle', -1, 0.35], ['dapplewell', 1, 0.6], ['moonwick', -0.2, 1], ['petalmere', 1, 0.2], ['cradle', 0.3, 1], ['lanternrock', 1, -0.2], ['gullstack', -0.3, 1], ['halfpenny', 0.2, 1], ['thistledown', -0.3, 1]];
let docks: Dock[] | null = null;
export function allDocks(): Dock[] {
  if (docks) return docks; docks = []; for (const [id, dx, dz] of DOCKS) { if (id === 'home') { docks.push({ id, x: 52, z: 70, ux: 0.1, uz: 1 }); continue; } const s = siteById(id)!, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l; for (let q = s.r - 4; q < 420; q++) { const x = s.x + ux * q, z = s.z + uz * q; if (inland(x, z)[0] < 1) { docks.push({ id, x: Math.round(x), z: Math.round(z), ux, uz }); break; } } } return docks;
}

let dsites: Site[] | null = null;
/** the little harbours as places to build */
export function dockSites(): Site[] { if (dsites) return dsites; dsites = []; for (const d of allDocks()) if (d.id !== 'home') dsites.push({ id: 'dock:' + d.id, name: '', kind: 'wild', x: d.x, z: d.z, r: 13, flat: 6, lvl: G, style: 'dock', seed: d.x * 31 + d.z, what: 'dock' }); return dsites; }
/** where a boat sits when moored */
export const mooring = (d: Dock): [number, number, number] => (d.id === 'home' ? [54, 19.2, 73.5] : [d.x + d.ux * 9 - d.uz * 2.2, 19.2, d.z + d.uz * 9 + d.ux * 2.2]);
