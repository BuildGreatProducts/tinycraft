import { B, OPAQUE } from './blocks';
import { Box } from './world';
import { Rng, clamp, fbm2, h01, lerp, noise2, smooth, vnoise3 } from '../core/rng';

/** Landmarks other systems care about (spawn points, animated bits, sound emitters). */
export interface Sites {
  spawn: [number, number, number];
  beacon: [number, number, number];
  mill: { x: number; y: number; z: number };
  chimneys: [number, number, number][];
  folk: { x: number; z: number; r: number; kind: number }[];
  sheep: [number, number][]; hens: [number, number][];
  mine: [number, number, number];
  falls: [number, number, number][];
  crystal: [number, number, number];
}
/** the first island keeps exactly the shape it had when it was the whole world, so old saves still fit */
const W = 80, H = 64;
const C = 40, G = 20;           // island centre, meadow level
const KX = 29, KZ = 29, KY = 27; // keep crag centre & level

const ang = (x: number, z: number) => Math.atan2(z - C, x - C);
function rim(x: number, z: number, s: number) {
  const a = ang(x, z), u = Math.cos(a) * 1.9 + 7, v = Math.sin(a) * 1.9 + 7;
  return 29.5 + (noise2(u, v, s + 1) - 0.35) * 8 + (noise2(u * 3.1, v * 3.1, s + 2) - 0.5) * 4;
}

export function generate(w: Box, seed = 7): Sites {
  const S = seed * 101, r = new Rng(seed);
  const h = new Int16Array(W * W).fill(-1);
  const hi = (x: number, z: number) => (x < 0 || z < 0 || x >= W || z >= W ? -1 : h[z * W + x]);

  /* ---- terrain heights ---- */
  const keepD = (x: number, z: number) => Math.hypot((x - KX) * 0.94, z - KZ) + (noise2(x * 0.22, z * 0.22, S + 5) - 0.5) * 4.5;
  const hillD = (x: number, z: number) => Math.hypot(x - 58, (z - 24) * 0.95) + (noise2(x * 0.25, z * 0.25, S + 6) - 0.5) * 4;
  // stream centreline from the hill spring to the eastern rim
  const path = [[53, 31], [51, 36], [50, 41], [53, 46], [58, 50], [64, 52], [71, 52], [79, 53]];
  const streamD = (x: number, z: number) => { let d = 99; for (let i = 0; i + 1 < path.length; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
  const pondD = (x: number, z: number) => Math.hypot(x - 57, (z - 50) * 1.15) - 4.3 + (noise2(x * 0.4, z * 0.4, S + 8) - 0.5) * 2;

  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x + 0.5 - C, z + 0.5 - C), R = rim(x, z, S);
    if (d > R) continue;
    let y = G + (fbm2(x * 0.07, z * 0.07, 3, S + 3) - 0.5) * 4.2;
    // keep the village green gentle
    const green = smooth(15, 8, Math.hypot(x - 42, z - 49)); y = lerp(y, G, green * 0.95);
    const kd = keepD(x, z);
    if (kd < 14.2) y = kd < 12.4 ? KY : KY - 3 - (kd > 13.4 ? 1 : 0);
    const hd = hillD(x, z); if (hd < 11) y = Math.max(y, G + (1 - (hd / 11) ** 1.7) * 9.5 + noise2(x * 0.5, z * 0.5, S + 9) * 1.4);
    // windmill knoll
    const md = Math.hypot(x - 20, z - 54); if (md < 9) y = Math.max(y, G + 2.6 - Math.max(0, md - 4.5) * 0.6);
    h[z * W + x] = Math.round(clamp(y, 8, 44));
  }
  // carve water channel
  const wl = G - 1;
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const i = z * W + x; if (h[i] < 0) continue; const sd = streamD(x, z), pd = pondD(x, z), m = Math.min(sd - 1.05, pd);
    if (m < 0 && !(z < 33 && h[i] > G + 3)) h[i] = wl - 1 - (pd < -1.2 ? 1 : 0) - (pd < -2.6 ? 1 : 0);
    else if (m < 2.2 && z > 33) h[i] = Math.min(h[i], G);
  }

  /* ---- solid body ---- */
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x + 0.5 - C, z + 0.5 - C), R = rim(x, z, S), t = h[z * W + x];
    const top = t >= 0 ? t : 17;
    const steep = t >= 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => hi(x + i, z + j) < t - 2);
    for (let y = 0; y <= top; y++) {
      // the cliff flares out in broken ledges towards its foot
      const flare = t >= 0 ? 99 : (17 - y) * 0.36 + (vnoise3(x * 0.32, y * 0.28, z * 0.32, S + 11) - 0.5) * 3.6 - 0.9;
      if (t < 0 && d > R + flare) continue;
      let b: number = B.ROCK;
      if (t >= 0) {
        const dep = t - y, soil = steep ? 0 : 2 + (h01(x, 1, z, S) < 0.4 ? 1 : 0);
        if (dep === 0) b = steep && h01(x, 2, z, S) < 0.55 ? B.ROCK : B.TURF; else if (dep <= soil) b = B.DIRT;
      }
      if (b === B.ROCK) { if (y < 2 + noise2(x * 0.3, z * 0.3, S) * 2) b = B.DEEPROCK; else if (vnoise3(x * 0.13, y * 0.2, z * 0.13, S + 12) > 0.66) b = B.SLATE; }
      w.set(x, y, z, b);
    }
  }
  const surf = (x: number, z: number) => { for (let y = H - 1; y >= 0; y--) if (OPAQUE[w.get(x, y, z)]) return y; return -1; };

  /* ---- ore ---- */
  const vein = (id: number, n: number, y0: number, y1: number, len: number) => { for (let i = 0; i < n; i++) { let x = 12 + r.i(56), y = y0 + r.i(y1 - y0), z = 12 + r.i(56); for (let k = 0; k < len; k++) { const q = w.get(x, y, z); if (q === B.ROCK || q === B.SLATE) w.set(x, y, z, id); x += r.i(3) - 1; y += r.i(3) - 1; z += r.i(3) - 1; } } };
  vein(B.EMBER, 95, 6, 28, 7); vein(B.COPPER, 70, 4, 19, 6);

  /* ---- mine & crystal cavern ---- */
  const carve = (x: number, y: number, z: number, rad: number, ry = rad) => { for (let j = -Math.ceil(ry); j <= ry; j++) for (let k = -Math.ceil(rad); k <= rad; k++) for (let i = -Math.ceil(rad); i <= rad; i++) { const q = (i * i + k * k) / (rad * rad) + (j * j) / (ry * ry); if (q <= 1 + (h01(x + i, y + j, z + k, S) - 0.5) * 0.35) { const X = Math.round(x + i), Y = Math.round(y + j), Z = Math.round(z + k); if (Y > 2) { const b = w.get(X, Y, Z); if (b && b !== B.WATER) w.set(X, Y, Z, 0); } } } };
  const mine: [number, number, number] = [54, G + 1, 33];
  // straight adit into the hill, then a stair down
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) for (let k = -1; k <= 1; k++) w.set(58 + k, G + 1 + j, 35 - i, 0);
  for (let i = -2; i < 9; i++) for (let k = -1; k <= 1; k++) { if (OPAQUE[w.get(58 + k, G, 35 - i)]) w.set(58 + k, G, 35 - i, B.PATH); }
  for (const i of [0, 3, 6]) { for (let j = 0; j < 3; j++) { w.set(56, G + 1 + j, 35 - i, B.LOG); w.set(60, G + 1 + j, 35 - i, B.LOG); } for (let k = 56; k <= 60; k++) w.set(k, G + 4, 35 - i, B.LOG, 1); }
  let [cx, cy, cz] = [58, G + 1, 26]; const down = [[-1, 0], [0, -1]];
  for (let s = 0; s < 15; s++) { const [dx, dz] = down[s < 8 ? 0 : 1]; cx += dx; cz += dz; if (s % 7 !== 6) cy -= 1; for (let j = 0; j < 4; j++) for (let k = -1; k <= 1; k++) w.set(cx + (dx ? 0 : k), cy + j, cz + (dz ? 0 : k), 0); }
  const crystal: [number, number, number] = [cx - 2, cy, cz - 1];
  carve(cx - 2, cy + 2, cz + 1, 6.5, 4); carve(cx - 9, cy + 1, cz + 5, 5, 3.2); carve(cx - 5, cy + 1, cz + 4, 4, 2.6);
  carve(cx - 14, cy, cz + 11, 4, 2.6); carve(cx - 12, cy + 0, cz + 8, 3.4, 2.4);
  for (let i = 0; i < 6; i++) { let x = 20 + r.i(40), y = 7 + r.i(8), z = 20 + r.i(40); for (let k = 0; k < 14; k++) { carve(x, y, z, 1.9 + r.n() * 0.8, 1.6); x += r.j(2.2); y += r.j(0.8); z += r.j(2.2); y = clamp(y, 6, 15); } }
  for (let y = 3; y < 15; y++) for (let z = 8; z < 72; z++) for (let x = 8; x < 72; x++) {
    if (w.get(x, y, z) || !OPAQUE[w.get(x, y - 1, z)] || surf(x, z) <= y) continue;
    const near = Math.hypot(x - crystal[0], z - crystal[2]);
    const p = h01(x, y, z, S + 20); if (p < (near < 9 ? 0.1 : 0.012)) w.set(x, y, z, B.MOONGLASS); else if (p > 0.985) w.set(x, y, z, B.MUSHROOM); else if (p > 0.96) w.set(x, y, z, B.BOULDER);
  }
  w.set(56, G + 3, 31, 0); w.set(57, G + 3, 34, B.LANTERN); w.set(59, G + 3, 28, B.LANTERN);

  /* ---- water ---- */
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) {
    const m = Math.min(streamD(x, z) - 1.05, pondD(x, z)), t = hi(x, z); if (t < 0 || m >= 0 || t > wl) continue;
    for (let y = t + 1; y <= wl; y++) w.set(x, y, z, B.WATER, x > 47 ? (z < 46 ? 17 : 16) : 0);
    if (OPAQUE[w.get(x, t, z)]) w.set(x, t, z, h01(x, 3, z) < 0.5 ? B.SAND : B.PATH);
  }
  // sandy banks
  for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) { const m = Math.min(streamD(x, z) - 1.05, pondD(x, z)); if (m >= 0 && m < 1.3 && w.get(x, G, z) === B.TURF && !w.get(x, G + 1, z) && h01(x, 5, z) < 0.62) w.set(x, G, z, x > 52 ? B.SAND : B.PATH); }
  const falls: [number, number, number][] = [];
  // plunge over the rim: clear the flare below and drop
  for (let z = 48; z < 57; z++) { let ex = -1; for (let x = 60; x < W; x++) if (w.get(x, wl, z) === B.WATER) ex = x; if (ex < 0) continue; const x = ex + 1; for (let k = 0; k < 5; k++) for (let y = 0; y <= wl; y++) if (hi(x + k, z) < 0) w.set(x + k, y, z, 0); w.set(x, wl, z, B.WATER, 1); for (let y = wl - 1; y >= 0; y--) w.set(x, y, z, B.WATER, 8); falls.push([x + 0.5, wl, z + 0.5]); }
  // spring on the hill, cascading into the stream head
  { const zz = 33; for (let x = 52; x <= 53; x++) { let y = surf(x, 30); if (y < G + 3) y = G + 4; for (let q = G; q <= y; q++) { w.set(x, q, 31, B.ROCK); } w.set(x, y, 30, B.WATER, 0); w.set(x, y, 31, B.WATER, 0); w.set(x, y - 1, 30, B.ROCK); w.set(x, y + 1, 30, 0); w.set(x, y + 1, 31, 0); w.set(x, y, 32, B.WATER, 1); for (let q = y - 1; q >= wl; q--) w.set(x, q, 32, B.WATER, 8); for (let q = wl; q < y + 3; q++) if (w.get(x, q, zz) && q > wl) w.set(x, q, zz, 0); w.set(x, wl - 1, 32, B.ROCK); w.set(x, wl, 33, B.WATER, 0); w.set(x, wl, 34, B.WATER, 0); w.set(x, wl - 1, 33, B.SAND); w.set(x, wl - 1, 34, B.SAND); for (let q = G; q < y + 3; q++) { w.set(x, q, 33, 0); w.set(x, q, 34, 0); } } w.set(51, surf(51, 31) + 1, 31, B.BOULDER); w.set(54, surf(54, 31) + 1, 31, B.CRAG); falls.push([53, G + 2, 32.6]); }

  /* ================================================================ buildings */
  const taken = new Uint8Array(W * W);
  const claim = (x0: number, z0: number, x1: number, z1: number) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x >= 0 && z >= 0 && x < W && z < W) taken[z * W + x] = 1; };
  const fill = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number, m = 0) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.set(x, y, z, b, m); };
  const stoneAt = (x: number, y: number, z: number, y0: number) => (vnoise3(x * 0.3, y * 0.3, z * 0.3, S + 31) > 0.56 + (y - y0) * 0.02 ? B.MOSSBRICK : B.BRICK);
  const walls = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: 'stone' | number) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) w.set(x, y, z, mat === 'stone' ? stoneAt(x, y, z, y0) : mat); };
  /** hipped roof; `run` layers per step inward = steepness */
  const roof = (x0: number, y: number, z0: number, x1: number, z1: number, run = 2, tone = 0) => { let i = 0; for (;;) { const k = Math.floor(i / run), a = x0 + k, b = x1 - k, c = z0 + k, d = z1 - k; if (a > b || c > d) break; fill(a, y + i, c, b, y + i, d, B.TILE, tone); i++; } return y + i; };
  const footing = (x0: number, y: number, z0: number, x1: number, z1: number) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { for (let q = y; q > 1 && !OPAQUE[w.get(x, q, z)]; q--) w.set(x, q, z, B.COBBLE); } };
  const clear = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => fill(x0, y0, z0, x1, y1, z1, 0);

  /* ---- keep crag top ---- */
  for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) if (hi(x, z) === KY && keepD(x, z) < 11.2) { const n = noise2(x * 0.28, z * 0.28, S + 40); if (n > 0.4 && Math.hypot(x - 33, z - 33) < 9) w.set(x, KY, z, B.PATH); }

  // Beacon tower: tall, octagonal, open crown
  const bt: [number, number, number] = [25, KY + 1, 32];
  {
    const [tx, ty, tz] = bt, rr = 3, top = ty + 17; claim(tx - 5, tz - 5, tx + 5, tz + 5);
    const oct = (i: number, k: number, q: number) => Math.abs(i) <= q && Math.abs(k) <= q && Math.abs(i) + Math.abs(k) <= q * 2 - 1;
    footing(tx - 4, ty - 1, tz - 4, tx + 4, tz + 4);
    for (let y = ty; y <= top; y++) { const q = y < ty + 2 ? rr + 1 : rr; for (let i = -q; i <= q; i++) for (let k = -q; k <= q; k++) if (oct(i, k, q)) { const inner = oct(i, k, q === rr ? rr - 1 : rr) && !(q > rr && !oct(i, k, rr - 0)); w.set(tx + i, y, tz + k, inner && Math.max(Math.abs(i), Math.abs(k)) < rr && Math.abs(i) + Math.abs(k) < rr * 2 - 1 ? 0 : stoneAt(tx + i, y, tz + k, ty)); } }
    // flared crown with merlons
    for (let i = -4; i <= 4; i++) for (let k = -4; k <= 4; k++) if (oct(i, k, 4)) { w.set(tx + i, top + 1, tz + k, B.BRICK); const e = Math.max(Math.abs(i), Math.abs(k)) === 4 || Math.abs(i) + Math.abs(k) === 7; if (e) { w.set(tx + i, top + 2, tz + k, B.BRICK); if ((i + k) & 1) w.set(tx + i, top + 3, tz + k, B.BRICK); } }
    // corner turret with a little spire
    for (const [a, b] of [[-4, -3], [4, -3]] as const) { void a; void b; }
    // inside: spiral of steps
    let k = 0; const ring = [[2, -1], [2, 0], [2, 1], [1, 2], [0, 2], [-1, 2], [-2, 1], [-2, 0], [-2, -1], [-1, -2], [0, -2], [1, -2]];
    for (let y = ty; y <= top + 1; y++) { const a = ring[k % 12], b = ring[(k + 1) % 12]; w.set(tx + a[0], y, tz + a[1], B.PLANK); w.set(tx + b[0], y, tz + b[1], B.PLANK); if (y >= top - 1) for (let q = 1; q < 4; q++) for (const c of [a, b]) if (y + q >= top + 1) w.set(tx + c[0], y + q, tz + c[1], 0); k += 2; }
    for (const y of [ty + 3, ty + 9, ty + 14]) w.set(tx, y, tz, B.LANTERN), w.set(tx, y - 1, tz, B.LOG);
    for (const [i, kz] of [[rr, 0], [0, rr], [-rr, 0], [0, -rr]]) for (const y of [ty + 6, ty + 12]) { w.set(tx + i, y, tz + kz, B.WINDOW); w.set(tx + i, y + 1, tz + kz, B.WINDOW); }
    // door toward +z
    for (const q of [rr, rr + 1]) { w.set(tx, ty, tz + q, 0); w.set(tx, ty + 1, tz + q, 0); } w.set(tx, ty, tz + rr + 1, B.DOOR, 0); w.set(tx, ty + 1, tz + rr + 1, B.DOOR, 0); w.set(tx, ty - 1, tz + rr + 1, B.COBBLE);
    w.set(tx + 1, ty + 2, tz + rr + 2, 0); w.set(tx - 2, ty, tz + rr + 2, B.LANTERN);
  }
  const beacon: [number, number, number] = [bt[0], bt[1] + 19, bt[2]];
  w.set(beacon[0], beacon[1], beacon[2], B.COBBLE); beacon[1]++;

  // Great hall: stone ground floor, jettied timber storey, long steep roof
  {
    const x0 = 29, z0 = 18, x1 = 38, z1 = 24, y = KY + 1; claim(x0 - 2, z0 - 2, x1 + 2, z1 + 3);
    footing(x0, y - 1, z0, x1, z1); clear(x0, y, z0, x1, y + 8, z1);
    fill(x0, y - 1, z0, x1, y - 1, z1, B.PLANK); walls(x0, y, z0, x1, y + 3, z1, 'stone');
    fill(x0 - 1, y + 4, z0 - 1, x1 + 1, y + 4, z1 + 1, B.PLANK); walls(x0 - 1, y + 5, z0 - 1, x1 + 1, y + 7, z1 + 1, B.TIMBER);
    for (let x = x0 - 1; x <= x1 + 1; x += x1 + 2 - x0) for (const z of [z0, z0 + 3, z1]) w.set(x, y + 6, z, B.WINDOW);
    for (const x of [x0 + 1, x0 + 4, x0 + 5, x0 + 8]) { w.set(x, y + 6, z1 + 1, B.WINDOW); w.set(x, y + 6, z0 - 1, B.WINDOW); }
    for (const x of [x0 + 1, x0 + 7]) for (const j of [1, 2]) { w.set(x, y + j, z1, B.WINDOW); w.set(x, y + j, z0, B.WINDOW); }
    for (const z of [z0 + 2, z0 + 4]) for (const j of [1, 2]) w.set(x1, y + j, z, B.WINDOW);
    roof(x0 - 2, y + 8, z0 - 2, x1 + 2, z1 + 2, 2);
    const dx = x0 + 4; for (const j of [0, 1]) w.set(dx, y + j, z1, B.DOOR, 0); w.set(dx, y - 1, z1 + 1, B.COBBLE); w.set(dx - 1, y, z1 + 1, B.LANTERN); w.set(dx + 1, y, z1 + 1, B.POT);
    // chimney
    for (let q = y; q < y + 17; q++) w.set(x1 + 1, q, z0 + 1, q > y + 15 ? B.COBBLE : B.BRICK), q < y + 5 && w.set(x1 + 1, q, z0 + 2, B.BRICK);
    // furnishing
    w.set(x0 + 2, y, z0 + 1, B.BENCH, 0); w.set(x0 + 5, y, z0 + 3, B.LANTERN); w.set(x1 - 1, y, z0 + 1, B.BARREL); w.set(x1 - 2, y, z0 + 1, B.CRATE); w.set(x0 + 1, y, z1 - 2, B.CRATE);
  }
  // gate tower guarding the stair, slim with a pyramid cap
  {
    const x0 = 36, z0 = 31, y = KY + 1, x1 = 40, z1 = 35; claim(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
    footing(x0, y - 1, z0, x1, z1); walls(x0, y, z0, x1, y + 8, z1, 'stone'); fill(x0 + 1, y + 5, z0 + 1, x1 - 1, y + 5, z1 - 1, B.PLANK);
    // archway through along z
    for (let z = z0; z <= z1; z++) for (let x = x0 + 1; x <= x1 - 1; x++) for (let j = 0; j < 4; j++) if (!(j === 3 && x !== x0 + 2)) w.set(x, y + j, z, 0);
    fill(x0 + 1, y - 1, z0, x1 - 1, y - 1, z1, B.PATH);
    w.set(x0 + 2, y + 4, z0 + 2, B.PLANK); w.set(x0 + 2, y + 3, z0 + 2, B.LANTERN);
    walls(x0 - 1, y + 9, z0 - 1, x1 + 1, y + 10, z1 + 1, B.TIMBER); fill(x0 - 1, y + 8, z0 - 1, x1 + 1, y + 8, z1 + 1, B.PLANK);
    w.set(x0 + 2, y + 6, z1, B.WINDOW); w.set(x0 + 2, y + 7, z1, B.WINDOW); w.set(x1, y + 6, z0 + 2, B.WINDOW); w.set(x1, y + 7, z0 + 2, B.WINDOW);
    for (const q of [x0 + 1, x0 + 3]) { w.set(q, y + 10, z1 + 1, B.WINDOW); } for (const q of [z0 + 1, z0 + 3]) w.set(x1 + 1, y + 10, q, B.WINDOW);
    const t = roof(x0 - 2, y + 11, z0 - 2, x1 + 2, z1 + 2, 2); w.set(x0 + 2, t, z0 + 2, B.FLAG);
  }
  // curtain walls linking hall, gate and beacon tower; partly tumbled
  const curtain = (x0: number, z0: number, x1: number, z1: number, top: number, ruin = 0) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)); for (let i = 0; i <= n; i++) { const x = Math.round(lerp(x0, x1, i / n)), z = Math.round(lerp(z0, z1, i / n)); const t = top - Math.round(ruin * noise2(i * 0.35, x0, S + 50) * 4); const g = surf(x, z); for (let y = Math.max(2, g); y <= KY + t; y++) if (!OPAQUE[w.get(x, y, z)]) w.set(x, y, z, stoneAt(x, y, z, KY)); if (!ruin && i % 2 === 0) w.set(x, KY + t + 1, z, B.BRICK); taken[z * W + x] = 1; } };
  curtain(39, 25, 39, 30, 4); curtain(40, 25, 40, 30, 3, 0.4); curtain(29, 34, 35, 34, 4); curtain(29, 35, 35, 35, 3, 0.5);
  curtain(20, 27, 20, 31, 3, 0.8); curtain(22, 20, 28, 20, 3, 0.9);
  // courtyard clutter
  const deco = (x: number, z: number, b: number, m = 0, lift = 1) => { const y = surf(x, z); if (y < 0) return; const c = w.get(x, y + 1, z); if (c && c !== B.FERN && c !== B.FLOWER) return; w.set(x, y + lift, z, b, m); taken[z * W + x] = 1; };
  deco(37, 26, B.BARREL); deco(38, 26, B.BARREL); deco(38, 27, B.CRATE); deco(30, 33, B.CRATE); deco(31, 33, B.HAY); deco(30, 32, B.HAY); deco(33, 28, B.CAMPFIRE); deco(27, 25, B.LANTERN); deco(35, 29, B.LANTERN); deco(24, 26, B.BENCH, 1);
  for (const [x, z] of [[32, 33], [36, 27], [28, 28]]) deco(x, z, B.POT);

  /* ---- grand stair from the gate down to the green ---- */
  { let y = KY; const x0 = 37; for (let z = 36; z < 60 && y > G; z++) { const land = z === 36 || z === 40 || z === 41; for (let x = x0; x < x0 + 3; x++) { clear(x, y + 1, z, x, y + 6, z); for (let q = y; q > G - 2; q--) if (q === y || !OPAQUE[w.get(x, q, z)]) w.set(x, q, z, B.COBBLE); if (!land) { w.set(x, y, z, B.STEPS, 0); w.set(x, y - 1, z, B.COBBLE); } taken[z * W + x] = 1; }
      for (const x of [x0 - 1, x0 + 3]) { const t = y + (land ? 1 : 0); for (let q = G - 1; q <= t; q++) if (!OPAQUE[w.get(x, q, z)]) w.set(x, q, z, stoneAt(x, q, z, G)); if (z === 41 || z === 36) w.set(x, t + 1, z, B.LANTERN); taken[z * W + x] = 1; }
      if (!land) y--; } }

  /* ---- village ---- */
  const lane = (pts: number[][], wd: number) => { for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2); for (let k = 0; k <= n; k++) { const x = lerp(ax, bx, k / n), z = lerp(az, bz, k / n); for (let j = -3; j <= 3; j++) for (let q = -3; q <= 3; q++) { const X = Math.round(x + q), Z = Math.round(z + j); if (Math.hypot(X - x, Z - z) > wd + (h01(X, 7, Z, S) - 0.5) * 1.1) continue; const y = surf(X, Z); if (w.get(X, y, Z) === B.TURF && y <= G + 4) { w.set(X, y, Z, B.PATH); taken[Z * W + X] |= 2; } } } } };
  lane([[38, 43], [38, 50], [42, 53]], 2.1); lane([[38, 48], [30, 50], [24, 52], [21, 54]], 1.1); lane([[42, 51], [47, 48], [56, 40], [58, 37]], 1.15); lane([[42, 53], [46, 58], [45, 64]], 1.2); lane([[38, 50], [33, 58], [31, 62]], 1.0); lane([[36, 51], [44, 51]], 3.2);

  const cottage = (x0: number, z0: number, wd: number, dp: number, door: 'x' | 'z', chim: number) => {
    const x1 = x0 + wd - 1, z1 = z0 + dp - 1; let y = 0; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) y = Math.max(y, Math.min(surf(x, z), G + 1)); claim(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
    footing(x0, y, z0, x1, z1); clear(x0 - 1, y + 1, z0 - 1, x1 + 1, y + 12, z1 + 1); fill(x0, y, z0, x1, y, z1, B.PLANK); y++;
    walls(x0, y, z0, x1, y, z1, B.COBBLE); walls(x0, y + 1, z0, x1, y + 3, z1, B.TIMBER);
    const mx = (x0 + x1) >> 1, mz = (z0 + z1) >> 1;
    if (door === 'z') { w.set(mx, y, z1, B.DOOR, 0); w.set(mx, y + 1, z1, B.DOOR, 0); w.set(mx + 2, y + 1, z1, B.WINDOW); w.set(mx - 2, y + 1, z1, B.WINDOW); w.set(x1, y + 1, mz, B.WINDOW); deco(mx + 1, z1 + 1, B.POT); deco(mx - 1, z1 + 1, B.LANTERN); }
    else { w.set(x1, y, mz, B.DOOR, 1); w.set(x1, y + 1, mz, B.DOOR, 1); w.set(x1, y + 1, mz - 2, B.WINDOW); w.set(x1, y + 1, mz + 2, B.WINDOW); w.set(mx, y + 1, z1, B.WINDOW); deco(x1 + 1, mz + 1, B.POT); deco(x1 + 1, mz - 1, B.LANTERN); }
    roof(x0 - 1, y + 4, z0 - 1, x1 + 1, z1 + 1, 2, 1); w.set(mx, y, mz, B.LANTERN);
    if (chim) { const c = x0 + 1, d = z0; for (let q = y; q < y + 9; q++) w.set(c, q, d, q > y + 7 ? B.COBBLE : B.BRICK); chimneys.push([c + 0.5, y + 9.2, d + 0.5]); }
  };
  const chimneys: [number, number, number][] = [[39.5, KY + 1 + 17.2, 19.5]];
  cottage(27, 41, 5, 5, 'z', 1); cottage(50, 56, 5, 6, 'x', 1); cottage(25, 57, 6, 5, 'z', 1);

  // market green
  const stall = (x: number, z: number, wd: number, dp: number, y = G) => { for (let i = 0; i < wd; i++) for (let k = 0; k < dp; k++) { w.set(x + i, y + 3, z + k, B.AWNING); } claim(x - 1, z - 1, x + wd, z + dp); };
  stall(33, 53, 3, 2); w.set(33, G + 1, 53, B.CRATE); w.set(34, G + 1, 53, B.CRATE); w.set(35, G + 1, 53, B.BARREL);
  stall(41, 46, 2, 3); w.set(41, G + 1, 46, B.BARREL); w.set(41, G + 1, 47, B.CRATE); w.set(41, G + 1, 48, B.HAY);
  deco(39, 54, B.CAMPFIRE); deco(43, 49, B.BENCH, 3); deco(36, 47, B.LANTERN); deco(41, 56, B.LANTERN); deco(45, 52, B.LANTERN); deco(37, 57, B.BARREL); deco(38, 58, B.CRATE);

  // stone bridge over the stream
  { const bx = 52, bz0 = 0; void bz0; for (let i = -3; i <= 3; i++) for (let k = -1; k <= 1; k++) { const x = bx + i, z = 43 + k, y = G + (Math.abs(i) < 2 ? 1 : 0); clear(x, G + 1, z, x, G + 4, z); if (Math.abs(i) >= 2) { for (let q = G - 2; q <= G; q++) w.set(x, q, z, B.COBBLE); if (Math.abs(i) === 2) w.set(x, G + 1, z, B.STEPS, i < 0 ? 3 : 1); } else w.set(x, y, z, B.BRICK); taken[z * W + x] = 1; }
    for (const k of [-2, 2]) for (let i = -2; i <= 2; i++) { const x = bx + i, z = 43 + k; for (let q = Math.abs(i) === 2 ? G - 2 : G + 1; q <= G + 1; q++) w.set(x, q, z, B.MOSSBRICK); if (Math.abs(i) === 2) w.set(x, G + 2, z, B.LANTERN); else if (i === 0) w.set(x, G + 2, z, B.BRICK); taken[z * W + x] = 1; } }

  // windmill: tapered stone drum, timber cap (sails are animated separately)
  const mill = { x: 20.5, y: 0, z: 54.5 };
  { const mx = 20, mz = 54; let y = surf(mx, mz) + 1; claim(mx - 4, mz - 4, mx + 4, mz + 4); footing(mx - 3, y - 1, mz - 3, mx + 3, mz + 3); clear(mx - 3, y, mz - 3, mx + 3, y + 12, mz + 3);
    for (let j = 0; j < 9; j++) { const q = j < 3 ? 3 : 2; for (let i = -q; i <= q; i++) for (let k = -q; k <= q; k++) { if (Math.abs(i) + Math.abs(k) > q * 2 - 1) continue; const e = Math.max(Math.abs(i), Math.abs(k)) === q || Math.abs(i) + Math.abs(k) === q * 2 - 1; if (e) w.set(mx + i, y + j, mz + k, j < 3 ? stoneAt(mx + i, y + j, mz + k, y) : j === 3 ? B.PLANK : B.TIMBER); else if (j === 3) w.set(mx + i, y + j, mz + k, B.PLANK); } }
    roof(mx - 3, y + 9, mz - 3, mx + 3, mz + 3, 1, 2); w.set(mx, y, mz + 3, B.DOOR, 0); w.set(mx, y + 1, mz + 3, B.DOOR, 0); w.set(mx + 2, y + 5, mz, B.WINDOW); w.set(mx, y + 5, mz + 2, B.WINDOW); w.set(mx, y, mz, B.LANTERN); deco(mx + 1, mz + 4, B.LANTERN); deco(mx - 2, mz + 4, B.HAY); deco(mx + 4, mz + 1, B.CRATE); mill.y = y + 7.6; }

  // barley field, fenced
  for (let z = 61; z <= 66; z++) for (let x = 34; x <= 41; x++) { const y = surf(x, z); if (y < 0 || Math.abs(y - G) > 2 || w.get(x, y, z) === B.PLANK) continue; if (y !== G) { if (y > G) w.set(x, y, z, 0); w.set(x, G, z, B.TURF); w.set(x, G - 1, z, B.DIRT); w.set(x, G + 1, z, 0); } const e = x === 34 || x === 41 || z === 61 || z === 66; if (e) { if (!(z === 61 && (x === 37 || x === 38))) w.set(x, G + 1, z, B.FENCE); } else { w.set(x, G, z, B.DIRT); w.set(x, G + 1, z, B.WHEAT, 0); } taken[z * W + x] = 1; }

  // old stone ring in the eastern wood
  { const rx = 63, rz = 38; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, x = Math.round(rx + Math.cos(a) * 3.4), z = Math.round(rz + Math.sin(a) * 3.4), y = surf(x, z); if (y < 0) continue; w.set(x, y + 1, z, B.CRAG); if (i % 3) w.set(x, y + 2, z, B.CRAG); taken[z * W + x] = 1; } claim(rx - 2, rz - 2, rx + 2, rz + 2); const y = surf(rx, rz); w.set(rx, y + 1, rz, B.MOONGLASS); }

  /* ---- crags & boulders along the rims ---- */
  for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) {
    const t = surf(x, z); if (t < 12 || taken[z * W + x] || w.get(x, t + 1, z)) continue; const b = w.get(x, t, z); if (b !== B.TURF && b !== B.ROCK) continue;
    let drop = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) drop = Math.max(drop, t - surf(x + i, z + j));
    const n = noise2(x * 0.21, z * 0.21, S + 60), p = h01(x, 8, z, S);
    if (drop >= 3 && p < 0.2 + (n - 0.4) * 1.3) { w.set(x, t + 1, z, B.CRAG); if (p < 0.13 && n > 0.45) { w.set(x, t + 2, z, B.CRAG); if (p < 0.04) w.set(x, t + 3, z, B.CRAG); } taken[z * W + x] = 1; }
    else if (drop >= 2 && p < 0.42) { w.set(x, t + 1, z, B.BOULDER); taken[z * W + x] = 1; }
    else if (p > 0.988) { w.set(x, t + 1, z, B.BOULDER); taken[z * W + x] = 1; }
  }
  // ledges on the cliff face catch moss, ferns and the odd pine
  for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) if (hi(x, z) < 0) { const t = surf(x, z); if (t < 7) continue; const p = h01(x, 9, z, S); if (p < 0.22) w.set(x, t + 1, z, B.BOULDER); else if (p < 0.42) { w.set(x, t, z, B.TURF); if (p < 0.3) w.set(x, t + 1, z, B.FERN); } else if (p < 0.5) w.set(x, t + 1, z, B.CRAG); }

  /* ---- trees ---- */
  const leafBall = (cx: number, cy: number, cz: number, rad: number, id: number) => { const q = Math.ceil(rad); for (let j = -q; j <= q; j++) for (let k = -q; k <= q; k++) for (let i = -q; i <= q; i++) if (i * i + k * k + j * j * 1.35 <= rad * rad + (h01(cx + i, cy + j, cz + k, S) - 0.5) * 2.2 && !w.get(cx + i, cy + j, cz + k)) w.set(cx + i, cy + j, cz + k, id); };
  const treeOk = (x: number, z: number, q: number) => { for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const X = x + i, Z = z + j; if (X < 1 || Z < 1 || X >= W - 1 || Z >= W - 1 || (taken[Z * W + X] & 1 && Math.abs(i) + Math.abs(j) < q * 2)) return false; } return true; };
  let nt = 0;
  for (let i = 0; i < 6000 && nt < 88; i++) {
    const x = 6 + r.i(68), z = 6 + r.i(68), t = hi(x, z); if (t < 0 || w.get(x, t, z) !== B.TURF || w.get(x, t + 1, z)) continue;
    const den = noise2(x * 0.075, z * 0.075, S + 70), edge = Math.hypot(x - C, z - C);
    if (Math.hypot(x - 59, z - 40) < 7.5) continue; const far = Math.hypot(x - 42, z - 50); if (far < 12 && r.n() < 0.93) continue; if (den < 0.4 && r.n() < 0.8) continue; if (keepD(x, z) < 13 && r.n() < 0.75) continue; if (x + z > 100 && r.n() < 0.86) continue; if (x + z > 88 && Math.abs(x - z + 14) < 9 && r.n() < 0.9) continue;
    if (!treeOk(x, z, 1)) continue;
    const pine = noise2(x * 0.09 + 5, z * 0.09, S + 71) > 0.5 || t > G + 4; taken[z * W + x] = 1; for (let j = -1; j <= 1; j++) for (let q = -1; q <= 1; q++) taken[(z + j) * W + x + q] = 1;
    if (pine) { const ht = 6 + r.i(4); for (let y = 1; y < ht - 1; y++) w.set(x, t + y, z, B.LOG, 4); for (let y = 2; y <= ht; y++) { const f = 1 - (y - 2) / (ht - 1), rad = y === ht ? 0 : Math.max(0.6, f * 2.7 * ((ht - y) % 2 ? 0.72 : 1.05)); const q = Math.ceil(rad); for (let j = -q; j <= q; j++) for (let k = -q; k <= q; k++) if (j * j + k * k <= rad * rad + 0.35 && !w.get(x + j, t + y, z + k)) w.set(x + j, t + y, z + k, B.PINE); } }
    else { const ht = 3 + r.i(3), id = noise2(x * 0.11, z * 0.11, S + 72) > 0.55 ? B.LEAFGOLD : B.LEAF; for (let y = 1; y <= ht; y++) w.set(x, t + y, z, B.LOG); leafBall(x, t + ht + 1, z, 2.1 + r.n() * 0.6, id); if (r.n() < 0.7) leafBall(x + (r.n() < 0.5 ? 1 : -1), t + ht, z + (r.n() < 0.5 ? 1 : -1), 1.7, id); }
    nt++;
  }
  // a big amber oak on the village green
  { const x = 44, z = 45, t = surf(x, z); if (t > 0) { for (let y = 1; y <= 5; y++) w.set(x, t + y, z, B.LOG); leafBall(x, t + 7, z, 3.1, B.LEAFGOLD); leafBall(x + 2, t + 6, z + 1, 2.2, B.LEAFGOLD); leafBall(x - 1, t + 6, z - 2, 2.2, B.LEAFGOLD); } }

  /* ---- undergrowth ---- */
  for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) {
    const t = surf(x, z); if (t < 0 || w.get(x, t, z) !== B.TURF || w.get(x, t + 1, z) || (taken[z * W + x] & 1 && h01(x, 11, z) < 0.6)) continue;
    const p = h01(x, 10, z, S), m = noise2(x * 0.2, z * 0.2, S + 80); if (p < 0.05 + m * 0.1) w.set(x, t + 1, z, B.FERN); else if (p > 0.9 && noise2(x * 0.17, z * 0.17, S + 81) > 0.5) w.set(x, t + 1, z, B.FLOWER, 0); else if (p > 0.978) w.set(x, t + 1, z, B.BUSH); else if (p > 0.965 && m > 0.5) w.set(x, t + 1, z, B.MUSHROOM);
  }
  return {
    spawn: [38.5, G + 1, 52.5], beacon, mill, chimneys, mine: [58, G + 1, 36], falls, crystal,
    folk: [{ x: 39, z: 52, r: 5, kind: 0 }, { x: 35, z: 55, r: 3, kind: 1 }, { x: 42, z: 50, r: 4, kind: 2 }, { x: 33, z: 29, r: 4, kind: 3 }, { x: 31, z: 30, r: 4, kind: 4 }, { x: 38, z: 59, r: 3, kind: 5 }, { x: 24, z: 59, r: 4, kind: 1 }, { x: 46, z: 50, r: 3, kind: 4 }],
    sheep: [[24, 49], [27, 52], [30, 54], [17, 47], [47, 63]], hens: [[41, 59], [43, 57], [34, 58], [48, 52]],
  };
}
