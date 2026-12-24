import { B, OPAQUE, PLASTER_TINT, SOLID, STONE_TINT, isBrick, isLeaf, isRocky } from '../world/blocks';
import { Rng, clamp, h01, hash3, noise2, vnoise3 } from '../core/rng';
import { DIRS, Frame, Geo, K, Mat, RGB, at, frame, hex, mixc, mulc } from './geo';

import { THREAD, berth, capFace, chest, dome, egg, frost, iceFace, lily, reeds, rune, seam, sign, snowFace, snowTop, spike, spire, spool, stalk, statue, veil, vineBridge } from './wonders';
import type { Grid } from '../world/world';

/* ------------------------------------------------------------------ palette */
export const P = {
  stone: [hex(0xa39179), hex(0x8f7e69), hex(0xb3a187), hex(0x7f7264), hex(0x9a8a78), hex(0x877a70)] as RGB[],
  mortar: hex(0x4a4035),
  rock: [hex(0x8d8275), hex(0x7b7268), hex(0x9c9080), hex(0x6d6660), hex(0x857769)] as RGB[],
  slate: [hex(0x5c5f6b), hex(0x4f525e), hex(0x686a74), hex(0x474a55)] as RGB[],
  deep: [hex(0x4a464c), hex(0x3f3c43), hex(0x565158)] as RGB[],
  moss: [hex(0x777540), hex(0x676b3c), hex(0x868050), hex(0x575e38)] as RGB[],
  grassA: hex(0x737a3c), grassB: hex(0x938a4c), grassC: hex(0x546238), grassD: hex(0x85734a),
  dirt: [hex(0x7a5a3c), hex(0x6b4d34), hex(0x876646), hex(0x5e432e)] as RGB[],
  path: [hex(0xa98d66), hex(0x9a7e5a), hex(0xb79b74), hex(0x8c7252)] as RGB[],
  sand: [hex(0xbfa67c), hex(0xb0966c), hex(0xcbb48a)] as RGB[],
  tile: [hex(0xa03c2a), hex(0xae4a33), hex(0x8c3024), hex(0xb85c42), hex(0x963528), hex(0x742820)] as RGB[],
  tileTeal: [hex(0x4a666c), hex(0x587378), hex(0x3d545e), hex(0x6c8582), hex(0x455d64), hex(0x32454e)] as RGB[],
  tileSlate: [hex(0x59606e), hex(0x4b5262), hex(0x6a7280), hex(0x424958), hex(0x606878), hex(0x343a48)] as RGB[],
  tileViolet: [hex(0x5b4480), hex(0x6a5092), hex(0x4c3a70), hex(0x7a60a0), hex(0x54407a), hex(0x3a2c58)] as RGB[],
  tileGold: [hex(0xd9a441), hex(0xc78f33), hex(0xe6b858), hex(0xb67e2c), hex(0xcf9a3c), hex(0x8a5e22)] as RGB[],
  tileSnow: [hex(0xe6edf4), hex(0xd8e2ec), hex(0xf2f6fa), hex(0xcbd8e4), hex(0xe0e8f0), hex(0x8a98a8)] as RGB[],
  tileBlue: [hex(0x2f62a0), hex(0x3a70b0), hex(0x285590), hex(0x4a82bc), hex(0x336aa6), hex(0x1e3f6c)] as RGB[],
  blossom: [hex(0xe9a3b4), hex(0xd98a9f), hex(0xf4c3cc), hex(0xc67890), hex(0xfbe0e0)] as RGB[],
  silver: [hex(0x8f93c4), hex(0x7a7eb4), hex(0xa8aed6), hex(0x646a9c), hex(0xc4d0e8)] as RGB[],
  tileThatch: [hex(0xb8944f), hex(0xa58243), hex(0xc7a562), hex(0x94733b), hex(0xb08c4a), hex(0x7a5f32)] as RGB[],
  wood: [hex(0x8a6340), hex(0x7a5536), hex(0x9a7049), hex(0x6d4b30)] as RGB[],
  beam: [hex(0x5a3d28), hex(0x4d3322), hex(0x664730)] as RGB[],
  bark: [hex(0x6a4e36), hex(0x59402c), hex(0x775a40)] as RGB[],
  plaster: [hex(0xd9c49a), hex(0xcfb88c), hex(0xe2cfa8)] as RGB[],
  leaf: [hex(0x6b7f3a), hex(0x587038), hex(0x7f8c46), hex(0x465e34), hex(0x929a54)] as RGB[],
  gold: [hex(0xc88434), hex(0xb86a2a), hex(0xd49c48), hex(0x9c5426), hex(0xdcb060)] as RGB[],
  pine: [hex(0x47614a), hex(0x3b543f), hex(0x577254), hex(0x304636), hex(0x6a8460)] as RGB[],
  red: [hex(0xb83425), hex(0xa62c20), hex(0xc4402d)] as RGB[],
  cream: hex(0xe8d8b4), iron: hex(0x4a4648), brass: hex(0xc9963f), copper: hex(0xc9693a), verd: hex(0x5aa08a),
  straw: [hex(0xd9b45a), hex(0xc79e46), hex(0xe6c673)] as RGB[],
};
/** density of grass and leaves, lowered on slower machines */
/** k thins grass and leaves; lo drops the bevels, for pieces far enough away to be out of focus */
export const DETAIL = { k: 1, lo: false };
export const R = new Rng(), R2 = new Rng();
export const vary = (c: RGB, r: Rng, a = 0.08): RGB => { const k = 1 + r.j(a), h = r.j(a * 0.35); return [c[0] * k + h, c[1] * k, c[2] * k - h]; };

/** How mossy a spot in the world is, 0..1 */
export function mossAt(x: number, y: number, z: number) {
  return clamp((vnoise3(x * 0.23, y * 0.2, z * 0.23, 77) - 0.5) * 3.2 + (noise2(x * 0.9 + y, z * 0.9 - y, 5) - 0.5) * 0.9);
}

/* ------------------------------------------------------------------ primitives */
/** Rounded pillow stone sitting on a face. Smooth-shaded, 10 tris / 8 verts. */
export function pillow(g: Geo, f: Frame, u0: number, u1: number, v0: number, v1: number, d: number, b: number, c: RGB, edge = 0.6, base = 0) {
  if (DETAIL.lo) { plate(g, f, u0, u1, v0, v1, d, c, (0.95 + edge) / 2, 1.04); return; }
  b = Math.min(b, (u1 - u0) * 0.42, (v1 - v0) * 0.42);
  const s = 0.32, { u, v, n } = f;
  const U = [u0, u1, u1, u0], V = [v0, v0, v1, v1], SU = [-1, 1, 1, -1], SV = [-1, -1, 1, 1];
  const o: number[] = [], i: number[] = [];
  for (let k = 0; k < 4; k++) {
    const p = at(f, U[k], V[k], base), su = SU[k], sv = SV[k];
    o.push(g.v(p[0], p[1], p[2], u[0] * su + v[0] * sv + n[0] * 0.5, u[1] * su + v[1] * sv + n[1] * 0.5, u[2] * su + v[2] * sv + n[2] * 0.5, c, edge));
    const q = at(f, U[k] - su * b, V[k] - sv * b, d);
    i.push(g.v(q[0], q[1], q[2], n[0] + (u[0] * su + v[0] * sv) * s, n[1] + (u[1] * su + v[1] * sv) * s, n[2] + (u[2] * su + v[2] * sv) * s, c, k >= 2 ? 1.06 : 0.95));
  }
  g.q(i[0], i[1], i[2], i[3]);
  for (let k = 0; k < 4; k++) { const k2 = (k + 1) & 3; g.q(o[k], o[k2], i[k2], i[k]); }
}
/** Flat plate in face space. */
export function plate(g: Geo, f: Frame, u0: number, u1: number, v0: number, v1: number, d: number, c: RGB, k = 1, kTop = k) {
  g.quad(at(f, u0, v0, d), at(f, u1, v0, d), at(f, u1, v1, d), at(f, u0, v1, d), c, k, k, kTop, kTop);
}
/** Rough-hewn faceted chunk on a face: crisp flat-shaded planes. */
function chunk(g: Geo, f: Frame, u0: number, u1: number, v0: number, v1: number, d: number, b: number, c: RGB, r: Rng, rough = 0.1) {
  const U = [u0, u1, u1, u0], V = [v0, v0, v1, v1], SU = [-1, 1, 1, -1], SV = [-1, -1, 1, 1];
  const o: number[][] = [], i: number[][] = [];
  for (let k = 0; k < 4; k++) {
    o.push(at(f, U[k], V[k], 0));
    i.push(at(f, U[k] - SU[k] * b * r.r(0.55, 1.5), V[k] - SV[k] * b * r.r(0.55, 1.5), d + r.j(rough)));
  }
  const m = at(f, (u0 + u1) / 2 + r.j((u1 - u0) * 0.24), (v0 + v1) / 2 + r.j((v1 - v0) * 0.24), d + r.r(0.0, rough * 1.1));
  for (let k = 0; k < 4; k++) {
    const k2 = (k + 1) & 3;
    g.tri(i[k], i[k2], m, c, 1 + r.j(0.05), 1 + r.j(0.05), 1.05);
    g.quad(o[k], o[k2], i[k2], i[k], c, 0.42, 0.42, 1.04, 1.04);
  }
}
const convex = (w: Grid, x: number, y: number, z: number, d: number, s: number, f: Frame) => {
  // is the neighbour along +-u open, making this an outer corner?
  return !OPAQUE[w.get(x + f.u[0] * s, y + f.u[1] * s, z + f.u[2] * s)];
};

/* ------------------------------------------------------------------ masonry */
const rowV = (wy: number, n: number) => (wy % n === 0 ? 0 : (h01(wy, 3, 9) - 0.5) * 0.035);
/** Running-bond wall that flows across cells. */
function brickFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number, id: number) {
  const f = frame(x, y, z, d);
  g.pen(K.STONE, 0.12);
  plate(g, f, 0, 1, 0, 1, 0, P.mortar, 0.8);
  const ROWS = 3, COLS = 2;
  const wu = x * f.u[0] + z * f.u[2] + (f.u[0] < 0 || f.u[2] < 0 ? 0 : 0); // integer world coord along u
  const base = f.u[0] < 0 || f.u[2] < 0 ? wu - 1 : wu;
  const same = (s: number) => {
    const nx = x + f.u[0] * s, nz = z + f.u[2] * s;
    return isBrick(w.get(nx, y, nz)) && !OPAQUE[w.get(nx + f.n[0], y, nz + f.n[2])];
  };
  const L = same(-1), Rr = same(1), cl = convex(w, x, y, z, d, -1, f), cr = convex(w, x, y, z, d, 1, f);
  for (let r = 0; r < ROWS; r++) {
    const wr = y * ROWS + r;
    const v0 = r / ROWS + rowV(wr, ROWS), v1 = (r + 1) / ROWS + rowV(wr + 1, ROWS);
    const off = wr & 1 ? 0.25 : 0;
    const jb = (k: number) => (h01(k, wr, d >> 1, 21) - 0.5) * 0.13;
    for (let k = 0; k <= COLS; k++) {
      const kk = base * COLS + k;
      let a = k / COLS - off + jb(kk) , b = (k + 1) / COLS - off + jb(kk + 1);
      if (!off && k === COLS) continue;
      const over = off ? k === 0 : false;
      if (off && k === 0) { if (L) continue; a = 0; }
      if (off && k === COLS && !Rr) b = 1;
      if (!off) { if (k === 0 && !L) a = 0; if (k === COLS - 1 && !Rr) b = 1; }
      if (b - a < 0.05) continue;
      const depth = 0.045 + h01(kk, wr, d, 4) * 0.05;
      const quoin = (cl && a <= 0) || (cr && b >= 1);
      if (cl && a <= 0) a = -depth + 0.012;
      if (cr && b >= 1) b = 1 + depth - 0.012;
      R.seed(kk, wr, d * 131 + (f.n[0] ? x : z), 9);
      const wp = at(f, (a + b) / 2, (v0 + v1) / 2, 0);
      let c = vary(R.pick(P.stone), R, 0.13);
      if (quoin) c = mixc(c, hex(0xbdae95), 0.35);
      const ms = mossAt(wp[0], wp[1], wp[2]) * (id === B.MOSSBRICK ? 1 : 0.35) + (id === B.MOSSBRICK ? 0.25 : 0);
      if (R.n() < ms * 1.1) c = mixc(c, R.pick(P.moss), 0.35 + R.n() * 0.5);
      // soot & damp streaks
      c = mulc(c, 0.86 + 0.2 * noise2(wp[0] * 0.7 + wp[2] * 0.7, wp[1] * 0.35, 8));
      const gp = 0.016;
      pillow(g, f, a + gp, b - gp, v0 + gp, v1 - gp, depth, 0.045, c, 0.5);
      void over;
    }
  }
}
/** Irregular rounded cobbles. */
function cobbleFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number) {
  const f = frame(x, y, z, d);
  g.pen(K.STONE, 0.12);
  plate(g, f, 0, 1, 0, 1, 0, P.mortar, 0.8);
  R.seed(x, y, z, d + 40);
  const cl = d !== 2 && d !== 3 && convex(w, x, y, z, d, -1, f), cr = d !== 2 && d !== 3 && convex(w, x, y, z, d, 1, f);
  let v = 0;
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const v1 = r === rows - 1 ? 1 : (r + 1) / rows + R.j(0.05);
    let u = 0;
    while (u < 0.98) {
      let u1 = u + R.r(0.26, 0.5); if (u1 > 0.8) u1 = 1;
      const dep = R.r(0.05, 0.1);
      let c = vary(R.pick(P.stone), R, 0.15);
      if (R.n() < mossAt(x + u, y + v, z) * 0.5) c = mixc(c, R.pick(P.moss), 0.5);
      pillow(g, f, (cl && u === 0 ? -dep + 0.02 : u) + 0.018, (cr && u1 === 1 ? 1 + dep - 0.02 : u1) - 0.018, v + 0.018 + R.n() * 0.02, v1 - 0.018, dep, 0.085, c, 0.5);
      u = u1;
    }
    v = v1;
  }
}
/** Paved top for masonry: worn flagstones + occasional moss. */
export function flagTop(g: Geo, w: Grid, x: number, y: number, z: number, d: number, mossy: number) {
  const f = frame(x, y, z, d);
  g.pen(K.STONE, 0.14);
  plate(g, f, 0, 1, 0, 1, 0, P.mortar, 0.8);
  R.seed(x, y, z, 61);
  const s = R.r(0.38, 0.62), t1 = R.r(0.4, 0.6), t2 = R.r(0.4, 0.6);
  const cells = [[0, s, 0, t1], [0, s, t1, 1], [s, 1, 0, t2], [s, 1, t2, 1]];
  const e = 0.045;
  const op = (i: number, j: number) => !OPAQUE[w.get(x + i, y, z + j)];
  const xl = op(-1, 0), xr = op(1, 0), zf = op(0, 1), zb = op(0, -1);
  for (const q of cells) {
    let c = vary(R.pick(P.stone), R, 0.12);
    const m = mossAt(x + q[0], y, z + q[2]);
    if (R.n() < m * mossy) c = mixc(c, R.pick(P.moss), 0.6);
    pillow(g, f, q[0] + 0.015 - (xl && q[0] === 0 ? e : 0), q[1] - 0.015 + (xr && q[1] === 1 ? e : 0), q[2] + 0.015 - (zf && q[2] === 0 ? e : 0), q[3] - 0.015 + (zb && q[3] === 1 ? e : 0), R.r(0.03, 0.06), 0.04, c, 0.5);
  }
}

/* ------------------------------------------------------------------ rough rock */
function rockColor(id: number, x: number, y: number, z: number, r: Rng): RGB {
  const pal = id === B.SLATE ? P.slate : id === B.DEEPROCK ? P.deep : P.rock;
  let c = vary(r.pick(pal), r, 0.12);
  // strata banding
  const band = noise2(y * 0.55 + vnoise3(x * 0.1, 0, z * 0.1, 3) * 3, 1.5, 12);
  c = mixc(mulc(c, 0.82 + band * 0.4), hex(0xb08d62), id === B.ROCK || id === B.EMBER || id === B.COPPER ? band * 0.28 : 0);
  return c;
}
/** Which macro stone does this rock face belong to? Returns [du, dv, owner] or null when it stands alone. */
function macroStone(w: Grid, x: number, y: number, z: number, d: number, id: number): [number, number, boolean] | null {
  if (id !== B.ROCK && id !== B.SLATE && id !== B.DEEPROCK) return null;
  const f = frame(x, y, z, d), n = f.n;
  // plane coordinates; pick the axes so owner is always the minimum cell along +u/+v
  const cu = f.u[0] * x + f.u[2] * z, cv = f.v[1] * y + f.v[2] * z;
  const mu = cu & 1, mv = cv & 1, bu = cu - mu, bv = cv - mv, p = h01(bu, bv, d * 57 + (n[0] ? x : n[1] ? y : z), 600);
  const ok = (a: number, b: number) => { const X = x + f.u[0] * (a - mu) + f.v[0] * (b - mv), Y = y + f.v[1] * (b - mv), Z = z + f.u[2] * (a - mu) + f.v[2] * (b - mv); const q = w.get(X, Y, Z); return q === id && !OPAQUE[w.get(X + n[0], Y + n[1], Z + n[2])]; };
  if (p < 0.4 && ok(0, 0) && ok(1, 0) && ok(0, 1) && ok(1, 1)) return [2, 2, mu === 0 && mv === 0];
  if (p < 0.66 && ok(0, mv) && ok(1, mv)) return [2, 1, mu === 0];
  if (p < 0.88 && ok(mu, 0) && ok(mu, 1)) return [1, 2, mv === 0];
  return null;
}
export function rockFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number, id: number) {
  const f = frame(x, y, z, d);
  const ms = macroStone(w, x, y, z, d, id);
  if (ms) {
    if (!ms[2]) return;
    g.pen(K.STONE, id === B.SLATE ? 0.3 : 0.1); R.seed(x, y, z, d + 17);
    let c = rockColor(id, x, y, z, R); const m = mossAt(x, y, z);
    if (id === B.ROCK && y > 10 && R.n() < m * (d === 2 ? 0.95 : 0.4)) c = mixc(c, R.pick(P.moss), d === 2 ? 0.7 : 0.4);
    const e = 0.05, [mu, mv] = ms;
    const at2 = (a: number, b: number) => !OPAQUE[w.get(x + f.u[0] * a + f.v[0] * b, y + f.v[1] * b, z + f.u[2] * a + f.v[2] * b)];
    const U0 = at2(-1, 0) ? -e : 0, U1 = mu + (at2(mu, 0) ? e : 0), V1 = mv + (at2(0, mv) ? e * 0.6 : 0);
    const big = mu * mv === 4;
    if (big && R.n() < 0.55) { // split on a slant into two uneven slabs
      const s = R.r(0.7, 1.3), dep = R.r(0.04, 0.2), c2 = rockColor(id, x + 1, y, z, R);
      if (R.n() < 0.5) { chunk(g, f, U0, U1, 0, s, dep, 0.12, c, R, 0.08); chunk(g, f, U0, U1, s, V1, R.r(0.04, 0.2), 0.12, mixc(c, c2, 0.5), R, 0.08); }
      else { chunk(g, f, U0, s, 0, V1, dep, 0.12, c, R, 0.08); chunk(g, f, s, U1, 0, V1, R.r(0.04, 0.2), 0.12, mixc(c, c2, 0.5), R, 0.08); }
    } else chunk(g, f, U0, U1, 0, V1, R.r(0.05, 0.22), R.r(0.1, 0.18), c, R, 0.1);
    return;
  }
  g.pen(K.STONE, id === B.SLATE ? 0.3 : 0.1);
  R.seed(x, y, z, d + 7);
  const vert = d !== 2 && d !== 3;
  const cl = convex(w, x, y, z, d, -1, f), cr = convex(w, x, y, z, d, 1, f);
  const ct = !OPAQUE[w.get(x + f.v[0], y + f.v[1], z + f.v[2])], cb = !OPAQUE[w.get(x - f.v[0], y - f.v[1], z - f.v[2])];
  const e = 0.05;
  const U0 = cl ? -e : 0, U1 = cr ? 1 + e : 1, V0 = cb && !vert ? -e : 0, V1 = ct ? 1 + e * 0.6 : 1;
  const parts: number[][] = [];
  const t = R.n();
  if (vert && t < 0.38) { const s = R.r(0.35, 0.65); parts.push([U0, U1, V0, s], [U0, U1, s, V1]); }
  else if (t < 0.62) { const s = R.r(0.35, 0.65); parts.push([U0, s, V0, V1], [s, U1, V0, V1]); }
  else if (t < 0.74) { const s = R.r(0.38, 0.62), q = R.r(0.38, 0.62); parts.push([U0, U1, V0, s], [U0, q, s, V1], [q, U1, s, V1]); }
  else parts.push([U0, U1, V0, V1]);
  for (const p of parts) {
    let c = rockColor(id, x, y, z, R);
    const wp = at(f, (p[0] + p[1]) / 2, (p[2] + p[3]) / 2, 0);
    const m = mossAt(wp[0], wp[1], wp[2]);
    if (id === B.ROCK && y > 10 && R.n() < m * (d === 2 ? 0.95 : 0.5)) c = mixc(c, R.pick(P.moss), d === 2 ? 0.75 : 0.5);
    chunk(g, f, p[0], p[1], p[2], p[3], R.r(0.02, 0.14), R.r(0.07, 0.13), c, R, 0.06);
  }
  if (id === B.EMBER || id === B.COPPER) {
    const n = 5 + R.i(4);
    for (let i = 0; i < n; i++) {
      const a = R.r(0.15, 0.85), b = R.r(0.15, 0.85), s = R.r(0.06, 0.13);
      if (id === B.EMBER) { g.pen(K.FLAME, 0.4, 0.55); nugget(g, at(f, a, b, 0.1), s, R.n() < 0.5 ? hex(0xff7a2a) : hex(0xffa040), R); }
      else { g.pen(K.METAL, 0.75); nugget(g, at(f, a, b, 0.1), s, R.n() < 0.3 ? P.verd : vary(P.copper, R, 0.1), R); }
    }
  }
}
export function nugget(g: Geo, p: number[], s: number, c: RGB, r: Rng) {
  const n = 5, top: number[] = [p[0] + r.j(s * 0.3), p[1] + s, p[2] + r.j(s * 0.3)], bot = [p[0], p[1] - s, p[2]];
  const ring: number[][] = [], a0 = r.n() * 6;
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, q = s * r.r(0.8, 1.2); ring.push([p[0] + Math.cos(a) * q, p[1] + r.j(s * 0.3), p[2] + Math.sin(a) * q]); }
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; g.tri(b, a, top, c, 0.9, 0.9, 1.15); g.tri(a, b, bot, c, 0.8, 0.8, 0.6); }
}
/** Free-standing boulder: squashed, faceted, mossy on top. */
export function boulder(g: Geo, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: RGB, r: Rng, moss = 0.5, seg = 7) {
  g.pen(K.STONE, 0.1);
  const a0 = r.n() * 6.28, rings: number[][][] = [];
  const lv = [[-0.4, 0.86], [0.12, 1], [0.62, 0.8], [0.96, 0.36]];
  for (const [h, q] of lv) {
    const row: number[][] = [];
    for (let i = 0; i < seg; i++) {
      const a = a0 + ((i + (rings.length & 1) * 0.5) / seg) * 6.283, k = q * r.r(0.84, 1.14);
      row.push([cx + Math.cos(a) * rx * k, cy + (h + r.j(0.08)) * ry, cz + Math.sin(a) * rz * k]);
    }
    rings.push(row);
  }
  const top = [cx + r.j(rx * 0.2), cy + ry * r.r(1.0, 1.1), cz + r.j(rz * 0.2)];
  const col = (up: number): RGB => (up > 0.55 && r.n() < moss ? mixc(c, r.pick(P.moss), 0.75) : vary(c, r, 0.1));
  for (let j = 0; j < 3; j++) for (let i = 0; i < seg; i++) {
    const i2 = (i + 1) % seg, A = rings[j], C = rings[j + 1], k0 = j === 0 ? 0.55 : 1, up = j === 2 ? 0.7 : 0.1;
    if (j & 1) { g.tri(A[i], C[i2], A[i2], col(up), k0, 1.04, k0); g.tri(A[i], C[i], C[i2], col(up), k0, 1.04, 1.04); }
    else { g.tri(A[i], C[i], A[i2], col(up), k0, 1.04, k0); g.tri(A[i2], C[i], C[i2], col(up), k0, 1.04, 1.04); }
  }
  for (let i = 0; i < seg; i++) g.tri(rings[3][i], top, rings[3][(i + 1) % seg], col(1), 1, 1.08, 1);
}
/** Upright shard of weathered stone. */
function shard(g: Geo, cx: number, cy: number, cz: number, r0: number, h: number, lx: number, lz: number, c: RGB, r: Rng, moss: number) {
  g.pen(K.STONE, 0.1);
  const seg = 5 + r.i(2), a0 = r.n() * 6.28, sq = r.r(0.62, 1);
  const rows: number[][][] = [];
  const lv = [[-0.25, 1.08], [0.42, 0.96], [0.8, 0.74]];
  for (const [t, q] of lv) {
    const row: number[][] = [];
    for (let i = 0; i < seg; i++) { const a = a0 + (i / seg) * 6.283, k = q * r0 * r.r(0.86, 1.14); row.push([cx + lx * t * h + Math.cos(a) * k, cy + t * h + (t > 0.7 ? r.j(0.1) * h : 0), cz + lz * t * h + Math.sin(a) * k * sq]); }
    rows.push(row);
  }
  const top = [cx + lx * h + r.j(r0 * 0.35), cy + h * r.r(0.96, 1.08), cz + lz * h + r.j(r0 * 0.35)];
  for (let j = 0; j < 2; j++) for (let i = 0; i < seg; i++) {
    const i2 = (i + 1) % seg, A = rows[j], C = rows[j + 1], q = vary(c, r, 0.13);
    const k0 = j === 0 ? 0.5 : 1;
    g.quad(A[i], C[i], C[i2], A[i2], j === 0 && r.n() < moss * 0.6 ? mixc(q, r.pick(P.moss), 0.5) : q, k0, 1.03, 1.03, k0);
  }
  for (let i = 0; i < seg; i++) { const q = vary(c, r, 0.12); g.tri(rows[2][i], top, rows[2][(i + 1) % seg], r.n() < moss ? mixc(q, r.pick(P.moss), 0.7) : mulc(q, 1.08), 1, 1.12, 1); }
}
function crag(g: Geo, w: Grid, x: number, y: number, z: number) {
  R2.seed(x, y, z, 311);
  const r = R2;
  // skip if we are the upper part of a stack: the base draws the tall shard
  if (w.get(x, y - 1, z) === B.CRAG) return;
  let run = 1; while (w.get(x, y + run, z) === B.CRAG && run < 4) run++;
  const m = mossAt(x, y, z);
  const n = 2 + r.i(2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + r.n(), q = i === 0 ? 0.06 : r.r(0.24, 0.36);
    const c = rockColor(B.ROCK, x, y, z, r);
    shard(g, x + 0.5 + Math.cos(a) * q, y, z + 0.5 + Math.sin(a) * q, i === 0 ? r.r(0.36, 0.48) : r.r(0.2, 0.33), (i === 0 ? run + r.r(-0.12, 0.35) : run * r.r(0.42, 0.8)), r.j(0.13), r.j(0.13), c, r, 0.25 + m * 0.6);
  }
}

/* ------------------------------------------------------------------ soil & grass */
/** Shared bumpy height for turf / path tops so neighbours line up. */
export function bump(x: number, z: number) { return (noise2(x * 1.7, z * 1.7, 31) - 0.5) * 0.12 + (noise2(x * 4.1, z * 4.1, 32) - 0.5) * 0.05; }
/** which land's grass is being drawn: meadow, steppe, frost, fen, blossom, forest */
let GB = 0;
const GRASS = () => [[P.grassA, P.grassB, P.grassC, P.grassD], [hex(0xa98f45), hex(0xc4a552), hex(0x8f7a3c), hex(0xd8bd6e)], [hex(0x74806a), hex(0x8c9684), hex(0x5f6e5c), hex(0xb4bdb4)], [hex(0x3f6a62), hex(0x57807a), hex(0x4a5a80), hex(0x7a70a4)], [hex(0x7c9a48), hex(0x9cb458), hex(0x5f8a48), hex(0xc4cc7a)], [hex(0x4c6e34), hex(0x628040), hex(0x3a5a30), hex(0x8a9a48)]];
let GP: RGB[][] | null = null;
export function grassColor(x: number, z: number, m = GB): RGB {
  const G4 = (GP ??= GRASS())[m] ?? GP[0], a = noise2(x * 0.16, z * 0.16, 41), b = noise2(x * 0.6, z * 0.6, 42), c = noise2(x * 2.3, z * 2.3, 43);
  let q = mixc(G4[0], G4[1], clamp((a - 0.35) * 2.2));
  q = mixc(q, G4[2], clamp((b - 0.5) * 2));
  q = mixc(q, G4[3], clamp((c - 0.62) * 1.6));
  return mulc(q, 0.9 + c * 0.2);
}
/** Smoothed "is this trodden?" field shared by turf and path so their border wanders instead of following the grid. */
function pathness(w: Grid, y: number, wx: number, wz: number) {
  const fx = wx - 0.5, fz = wz - 0.5, x0 = Math.floor(fx), z0 = Math.floor(fz), u = fx - x0, v = fz - z0;
  const t = (i: number, j: number) => { const b = w.get(x0 + i, y, z0 + j); return b === B.PATH ? 1 : b === B.TURF ? 0 : OPAQUE[b] ? 0.5 : 0; };
  const q = (t(0, 0) * (1 - u) + t(1, 0) * u) * (1 - v) + (t(0, 1) * (1 - u) + t(1, 1) * u) * v;
  const n = noise2(wx * 1.9, wz * 1.9, 56) * 0.62 + noise2(wx * 5.3, wz * 5.3, 57) * 0.38 - 0.5, bare = clamp((noise2(wx * 0.33, wz * 0.33, 58) - 0.6) * 1.6);
  return clamp((q + n * 0.95 + bare - 0.5) * 3 + 0.5);
}
const pathColor = (a: number, b: number): RGB => { const n = noise2(a * 0.8, b * 0.8, 51), m = noise2(a * 3, b * 3, 52); return mulc(mixc(mixc(P.path[1], P.path[2], n), P.path[3], m * 0.55), 0.84 + m * 0.18); };
function sandness(w: Grid, y: number, wx: number, wz: number) {
  const fx = wx - 0.5, fz = wz - 0.5, x0 = Math.floor(fx), z0 = Math.floor(fz), u = fx - x0, v = fz - z0;
  const t = (i: number, j: number) => (w.get(x0 + i, y, z0 + j) === B.SAND ? 1 : 0);
  const q = (t(0, 0) * (1 - u) + t(1, 0) * u) * (1 - v) + (t(0, 1) * (1 - u) + t(1, 1) * u) * v;
  return q <= 0 ? 0 : clamp((q + (noise2(wx * 2.4, wz * 2.4, 60) - 0.5) * 0.9 - 0.5) * 2.6 + 0.5);
}
/** wind-blown: ripples that wander, and fade out in patches */
const sandColor = (a: number, b: number): RGB => { const rip = Math.sin((a * 0.9 + b * 1.5 + noise2(a * 0.35, b * 0.35, 63) * 5) * 3.7), k = clamp(noise2(a * 0.13, b * 0.13, 64) * 2.4 - 0.6); return mulc(mixc(P.sand[1], P.sand[2], noise2(a * 0.7, b * 0.7 + a * 0.3, 54)), 0.86 + noise2(a * 5, b * 5, 61) * 0.14 + rip * 0.1 * k); };
const groundColor0 = (w: Grid, y: number) => (a: number, b: number): RGB => mixc(mulc(grassColor(a, b), 0.8 + 0.12 * noise2(a * 6, b * 6, 59)), pathColor(a, b), pathness(w, y, a, b));
export function softTop(g: Geo, w: Grid, x: number, y: number, z: number, N: number, drop: number, colf: (wx: number, wz: number) => RGB, edgeDrop = 0.07) {
  const nb = (i: number, j: number) => { const b = w.get(x + i, y, z + j); return OPAQUE[b] || b === B.STEPS; };
  const e = [nb(-1, 0), nb(1, 0), nb(0, -1), nb(0, 1), nb(-1, -1), nb(1, -1), nb(-1, 1), nb(1, 1)];
  const id: number[] = [], H: number[] = [];
  const hh = (wx: number, wz: number) => bump(wx, wz);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const u = i / N, v = j / N, wx = x + u, wz = z + v;
    let ox = 0, oz = 0, dy = 0;
    const open = (i === 0 && !e[0]) || (i === N && !e[1]) || (j === 0 && !e[2]) || (j === N && !e[3]) ||
      (i === 0 && j === 0 && !e[4]) || (i === N && j === 0 && !e[5]) || (i === 0 && j === N && !e[6]) || (i === N && j === N && !e[7]);
    if (open) { dy = -edgeDrop - h01(wx * 8, 1, wz * 8) * 0.03; }
    if (i === 0 && !e[0]) ox = -0.05; if (i === N && !e[1]) ox = 0.05; if (j === 0 && !e[2]) oz = -0.05; if (j === N && !e[3]) oz = 0.05;
    const h = hh(wx, wz), E = 0.12;
    let nx = (hh(wx - E, wz) - hh(wx + E, wz)) / (2 * E), nz = (hh(wx, wz - E) - hh(wx, wz + E)) / (2 * E);
    nx += ox * 11; nz += oz * 11;
    id.push(g.v(wx + ox, y + 1 - drop + h * (open ? 0.6 : 1) + dy, wz + oz, nx, 1, nz, colf(wx, wz), open ? 0.88 : 1));
    H.push(h);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const q = j * (N + 1) + i, a = id[q], b = id[q + 1], c = id[q + N + 1], d = id[q + N + 2];
    if ((i + j) & 1) { g.t(a, c, b); g.t(b, c, d); } else { g.t(a, c, d); g.t(a, d, b); }
  }
}
const groundColor = (w: Grid, y: number) => { const f = groundColor0(w, y); return (a: number, b: number): RGB => { const s = sandness(w, y, a, b); const c = f(a, b); return s ? mixc(c, sandColor(a, b), s) : c; }; };
/** One curved blade of grass (2 tris). */
export function blade(g: Geo, x: number, y: number, z: number, h: number, wd: number, a: number, lean: number, c0: RGB, c1: RGB, sway: number) {
  const cx = Math.cos(a), cz = Math.sin(a), lx = -cz * lean, lz = cx * lean;
  g.sway = 0;
  const p0 = g.v(x - cx * wd, y, z - cz * wd, lx * 0.5, 1, lz * 0.5, c0), p1 = g.v(x + cx * wd, y, z + cz * wd, lx * 0.5, 1, lz * 0.5, c0);
  g.sway = sway * 0.45;
  const p2 = g.v(x + cx * wd * 0.7 + lx * 0.45, y + h * 0.6, z + cz * wd * 0.7 + lz * 0.45, lx, 1, lz, mixc(c0, c1, 0.6));
  g.sway = sway;
  const p3 = g.v(x + lx, y + h, z + lz, lx, 1, lz, c1);
  g.sway = 0;
  g.t(p0, p1, p2); g.t(p0, p2, p3);
}
function turfTop(g: Geo, w: Grid, x: number, y: number, z: number) {
  g.pen(K.SOIL, 0.02);
  softTop(g, w, x, y, z, 5, 0.02, groundColor(w, y));
  const above = w.get(x, y + 1, z);
  if (OPAQUE[above]) return;
  R.seed(x, y, z, 71);
  const lush = noise2(x * 0.32, z * 0.32, 44) * 0.75 + noise2(x * 1.1, z * 1.1, 45) * 0.5;
  const n = Math.round(clamp(lush * 1.6 - 0.2, 0.16, 1) * 46 * DETAIL.k);
  g.pen(K.BLADE, 0.05);
  for (let i = 0; i < n; i++) {
    const wx = x + R.n(), wz = z + R.n();
    const pn = pathness(w, y, wx, wz); if (R.n() < pn * 1.1) continue;
    const cl = noise2(wx * 2.6, wz * 2.6, 46);
    const h = (0.07 + 0.36 * Math.pow(cl, 2.4) * 1.9) * (0.5 + lush * 0.8) * (1 - pn * 0.5) * R.r(0.7, 1.35);
    const c = grassColor(wx, wz);
    blade(g, wx, y + 0.95 + bump(wx, wz), wz, h, R.r(0.02, 0.036), R.n() * 6.28, R.r(0.03, 0.14), mulc(c, 0.62), mixc(mulc(c, 1.2 + cl * 0.2), GP![GB][1], R.n() * 0.5), 0.5);
  }
  // scattered pebbles
  if (R.n() < 0.16) { const s = R.r(0.05, 0.13); boulder(g, x + R.r(0.2, 0.8), y + 0.97, z + R.r(0.2, 0.8), s * 1.3, s, s, vary(R.pick(P.rock), R), R, 0.4, 5); }
}
function dirtFace(g: Geo, x: number, y: number, z: number, d: number, turfAbove: boolean) {
  const f = frame(x, y, z, d);
  R.seed(x, y, z, d + 90);
  g.pen(K.SOIL, 0.02);
  plate(g, f, 0, 1, 0, 1, 0, P.dirt[3], 0.6);
  const c0 = noise2(x * 0.4 + z * 0.4, y * 0.4, 50);
  const s = R.r(0.35, 0.65), t = R.r(0.35, 0.6);
  for (const p of [[-0.02, s, -0.02, t], [s, 1.02, -0.02, t + R.j(0.1)], [-0.02, s + R.j(0.12), t, 1.02], [s, 1.02, t, 1.02]])
    pillow(g, f, p[0], p[1], p[2], p[3], R.r(0.02, 0.06), 0.12, mulc(vary(R.pick(P.dirt), R, 0.1), 0.85 + c0 * 0.3), 0.72);
  // embedded pebbles
  const n = 2 + R.i(4);
  for (let i = 0; i < n; i++) { const a = R.r(0.08, 0.9), b = R.r(0.06, turfAbove ? 0.6 : 0.9), q = R.r(0.04, 0.09); g.pen(K.STONE, 0.1); pillow(g, f, a - q, a + q, b - q * 0.7, b + q * 0.7, 0.09, q * 0.6, vary(R.pick(P.rock), R), 0.6); }
}
/** Moss lip that hangs over a turf edge. */
function turfSkirt(g: Geo, x: number, y: number, z: number, d: number) {
  const f = frame(x, y, z, d);
  R.seed(x, y, z, d + 120);
  g.pen(K.SOIL, 0.02);
  const n = 5;
  let u = -0.03;
  for (let i = 0; i < n; i++) {
    const u1 = i === n - 1 ? 1.03 : (i + 1) / n + R.j(0.05), len = R.r(0.14, 0.42);
    const p = at(f, (u + u1) / 2, 1, 0), c = grassColor(p[0], p[2]);
    const a = at(f, u, 0.99, 0.055), b = at(f, u1, 0.99, 0.055), m0 = at(f, u + 0.01, 1 - len * 0.55, 0.1), m1 = at(f, u1 - 0.01, 1 - len * 0.5, 0.1), e = at(f, (u + u1) / 2 + R.j(0.04), 1 - len, 0.05);
    const N = f.n;
    const va = g.v(a[0], a[1], a[2], N[0] * 0.5, 0.9, N[2] * 0.5, c, 0.98), vb = g.v(b[0], b[1], b[2], N[0] * 0.5, 0.9, N[2] * 0.5, c, 0.98);
    const v0 = g.v(m0[0], m0[1], m0[2], N[0], 0.25, N[2], c, 0.82), v1 = g.v(m1[0], m1[1], m1[2], N[0], 0.25, N[2], c, 0.86), ve = g.v(e[0], e[1], e[2], N[0], -0.1, N[2], c, 0.6);
    g.q(va, v0, v1, vb); g.t(v0, ve, v1);
    u = u1;
  }
  g.pen(K.BLADE, 0.05);
  for (let i = 0; i < 7; i++) { const a = R.n(), p = at(f, a, 0.98, 0.04), c = grassColor(p[0], p[2]); blade(g, p[0], p[1], p[2], R.r(0.08, 0.2), 0.02, Math.atan2(f.n[0], -f.n[2]) + R.j(0.6) + Math.PI, R.r(0.05, 0.13), mulc(c, 0.75), mulc(c, 1.2), 0.5); }
}
function pathTop(g: Geo, w: Grid, x: number, y: number, z: number) {
  g.pen(K.SOIL, 0.03);
  softTop(g, w, x, y, z, 5, 0.035, groundColor(w, y), 0.05);
  R.seed(x, y, z, 72);
  const f = frame(x, y, z, 2);
  const flags = noise2(x * 0.45, z * 0.45, 53);
  const n = flags > 0.52 ? 1 + R.i(3) : R.n() < 0.4 ? 1 : 0;
  for (let i = 0; i < n; i++) { const a = R.r(0.18, 0.82), b = R.r(0.18, 0.82), q = R.r(0.09, 0.2), q2 = R.r(0.09, 0.17); g.pen(K.STONE, 0.12); const p = at(f, a, b, 0), h = bump(p[0], p[2]) - 0.05; pillow(g, f, a - q, a + q, b - q2, b + q2, h + 0.035, 0.05, vary(mixc(R.pick(P.rock), P.path[2], 0.35), R), 0.75, h - 0.03); }
  for (let i = 0; i < 4; i++) { const s = R.r(0.018, 0.045), wx = x + R.n(), wz = z + R.n(); nugget(g, [wx, y + 0.95 + bump(wx, wz) + s * 0.4, wz], s, vary(R.pick(P.rock), R), R); }
  // grass wins back whatever nobody treads on
  g.pen(K.BLADE, 0.05);
  for (let k = 0; k < 30; k++) { const wx = x + R.n(), wz = z + R.n(), pn = pathness(w, y, wx, wz); if (pn > 0.55 || R.n() < pn) continue; const c = grassColor(wx, wz); blade(g, wx, y + 0.94 + bump(wx, wz), wz, R.r(0.07, 0.2), 0.026, R.n() * 6.28, 0.08, mulc(c, 0.62), mulc(c, 1.2), 0.5); }
}
function sandTop(g: Geo, w: Grid, x: number, y: number, z: number) {
  g.pen(K.SOIL, 0.05);
  softTop(g, w, x, y, z, 5, 0.05, groundColor(w, y));
  R.seed(x, y, z, 73);
  for (let i = 0; i < 3; i++) { const s = R.r(0.015, 0.04), wx = x + R.n(), wz = z + R.n(); nugget(g, [wx, y + 0.95 + bump(wx, wz), wz], s, vary(R.pick(P.rock), R), R); }
}
function sandFace(g: Geo, x: number, y: number, z: number, d: number) {
  const f = frame(x, y, z, d); R.seed(x, y, z, d + 95); g.pen(K.SOIL, 0.04);
  let v = 0; for (let i = 0; i < 3; i++) { const v1 = i === 2 ? 1 : (i + 1) / 3 + R.j(0.06); pillow(g, f, -0.02, 1.02, v, v1, R.r(0.01, 0.05), 0.06, vary(R.pick(P.sand), R, 0.05), 0.8); v = v1; }
}

/* ------------------------------------------------------------------ wood */
function plankFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number) {
  const f = frame(x, y, z, d); g.pen(K.WOOD, 0.12);
  plate(g, f, 0, 1, 0, 1, 0, P.beam[1], 0.45);
  const top = d === 2 || d === 3, n = 4;
  const cl = !top && convex(w, x, y, z, d, -1, f), cr = !top && convex(w, x, y, z, d, 1, f);
  for (let i = 0; i < n; i++) {
    R.seed(top ? 0 : x * 7, y * n + i, top ? z * n - i : z * 7, d + 140);
    const c = vary(R.pick(P.wood), R, 0.12), dep = R.r(0.03, 0.055);
    pillow(g, f, (cl ? -dep + 0.01 : 0), (cr ? 1 + dep - 0.01 : 1), i / n + 0.012, (i + 1) / n - 0.012, dep, 0.022, c, 0.6);
    R.seed(x, y * n + i, z, d + 150);
    if (R.n() < 0.6) { g.pen(K.METAL, 0.5); const p = at(f, 0.1, (i + 0.5) / n, dep + 0.008); nugget(g, p, 0.022, P.iron, R); g.pen(K.WOOD, 0.12); }
  }
}
function timberFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number) {
  if (d === 2 || d === 3) return plankFace(g, w, x, y, z, d);
  const f = frame(x, y, z, d); g.pen(K.SOIL, 0.05);
  R.seed(x, y, z, d + 160);
  const cl = convex(w, x, y, z, d, -1, f), cr = convex(w, x, y, z, d, 1, f);
  const c0 = vary(R.pick(P.plaster), R, 0.05), pt = PLASTER_TINT[w.getMeta(x, y, z) & 7] ?? PLASTER_TINT[0], c: RGB = [c0[0] * pt[0], c0[1] * pt[1], c0[2] * pt[2]];
  pillow(g, f, cl ? -0.02 : 0, cr ? 1.02 : 1, 0, 1, 0.02, 0.03, c, 0.85);
  g.pen(K.WOOD, 0.12);
  const beam = () => vary(R.pick(P.beam), R, 0.1);
  const up = w.get(x, y + 1, z) !== B.TIMBER, dn = w.get(x, y - 1, z) !== B.TIMBER;
  const same = (s: number) => w.get(x + f.u[0] * s, y, z + f.u[2] * s) === B.TIMBER;
  pillow(g, f, cl ? -0.07 : 0, cr ? 1.07 : 1, up ? 0.8 : 0.92, 1.0, 0.085, 0.03, beam(), 0.55);
  pillow(g, f, cl ? -0.07 : 0, cr ? 1.07 : 1, 0, dn ? 0.18 : 0.08, 0.085, 0.03, beam(), 0.55);
  if (cl || !same(-1)) pillow(g, f, cl ? -0.07 : 0, 0.17, 0, 1, 0.09, 0.03, beam(), 0.55);
  if (cr || !same(1)) pillow(g, f, 0.83, cr ? 1.07 : 1, 0, 1, 0.09, 0.03, beam(), 0.55);
  const k = (Math.abs(x * f.u[0] + z * f.u[2]) + y) & 1;
  // diagonal brace
  const a = k ? [0.1, 0.06] : [0.9, 0.06], b = k ? [0.9, 0.94] : [0.1, 0.94], t = 0.075;
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), px = (-dy / l) * t, py = (dx / l) * t;
  const bc = beam();
  const q = [[a[0] + px, a[1] + py], [a[0] - px, a[1] - py], [b[0] - px, b[1] - py], [b[0] + px, b[1] + py]];
  const T = q.map((p) => at(f, p[0], p[1], 0.075)), L = q.map((p) => at(f, p[0], p[1], 0));
  g.quad(T[0], T[1], T[2], T[3], bc); for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; g.quad(L[i], L[j], T[j], T[i], bc, 0.6, 0.6, 0.9, 0.9); }
}
function log(g: Geo, w: Grid, x: number, y: number, z: number, meta: number) {
  R.seed(x, 0, z, 170);
  g.pen(K.WOOD, 0.05);
  const thin = (meta & 4) !== 0, seg = thin ? 7 : 11, r0 = thin ? 0.2 : 0.38;
  const rad: number[] = [], sh: number[] = [], pal: RGB[] = [];
  for (let i = 0; i < seg; i++) { rad.push(r0 * R.r(0.9, 1.08)); sh.push(R.r(0.72, 1.12)); pal.push(vary(meta & 8 ? hex(0xc9c4cf) : R.pick(P.bark), R, 0.1)); }
  const axis = meta & 3; // 0 y, 1 x, 2 z
  const pt = (a: number, r: number, t: number): number[] => {
    const c = Math.cos(a) * r, s = Math.sin(a) * r;
    return axis === 0 ? [x + 0.5 + c, y + t, z + 0.5 + s] : axis === 1 ? [x + 1 - t, y + 0.5 + c, z + 0.5 + s] : [x + 0.5 + c, y + 0.5 + s, z + t];
  };
  const below = axis === 0 && w.get(x, y - 1, z) !== B.LOG, d = axis === 0 ? [0, 1, 0] : axis === 1 ? [-1, 0, 0] : [0, 0, 1];
  const rows = [0, 0.33, 0.66, 1];
  for (let j = 0; j < 3; j++) for (let i = 0; i < seg; i++) {
    const i2 = (i + 1) % seg, a0 = (i / seg) * 6.283, a1 = ((i + 1) / seg) * 6.283;
    const fl = (t: number) => (below ? 1 + Math.pow(1 - t, 3) * 0.32 : 1);
    const wb = (t: number, k: number) => 1 + (vnoise3(x + k * 1.7, (y + t) * 2.2, z, 171) - 0.5) * 0.14;
    const A = pt(a0, rad[i] * fl(rows[j]) * wb(rows[j], i), rows[j]), Bb = pt(a1, rad[i2] * fl(rows[j]) * wb(rows[j], i2), rows[j]);
    const C = pt(a1, rad[i2] * fl(rows[j + 1]) * wb(rows[j + 1], i2), rows[j + 1]), D = pt(a0, rad[i] * fl(rows[j + 1]) * wb(rows[j + 1], i), rows[j + 1]);
    if (axis === 2) g.quad(A, Bb, C, D, pal[i], sh[i], sh[i2], sh[i2], sh[i]); else g.quad(A, D, C, Bb, pal[i], sh[i], sh[i], sh[i2], sh[i2]);
  }
  // end grain
  for (const s of [0, 1]) {
    const dd = s ? 1 : -1, nx = x + d[0] * dd, ny = y + d[1] * dd, nz = z + d[2] * dd;
    const nb = w.get(nx, ny, nz); if (nb === B.LOG && (w.getMeta(nx, ny, nz) & 3) === axis) continue; if (OPAQUE[nb]) continue;
    const t = s, n = [d[0] * dd, d[1] * dd, d[2] * dd];
    for (let q = 0; q < 3; q++) {
      const r1 = [1, 0.72, 0.4][q], r2 = [0.72, 0.4, 0][q], c = q & 1 ? hex(0xb58a58) : hex(0xcaa06c);
      for (let i = 0; i < seg; i++) {
        const i2 = (i + 1) % seg, a0 = (i / seg) * 6.283, a1 = ((i + 1) / seg) * 6.283;
        const vs = [pt(a0, rad[i] * r1, t), pt(a1, rad[i2] * r1, t), pt(a1, rad[i2] * r2, t), pt(a0, rad[i] * r2, t)].map((p) => g.v(p[0], p[1], p[2], n[0], n[1], n[2], c, q === 0 ? 0.8 : 1));
        const flip = (axis === 2) === (s === 1); if (flip) g.q(vs[0], vs[1], vs[2], vs[3]); else g.q(vs[0], vs[3], vs[2], vs[1]);
      }
    }
  }
}

/* ------------------------------------------------------------------ foliage */
/** Model-railway foam foliage: dark lumpy core dusted with little leaves. */
function leaves(g: Geo, w: Grid, x: number, y: number, z: number, id: number) {
  let open = 0; for (const d of DIRS) { const b = w.get(x + d[0], y + d[1], z + d[2]); if (!isLeaf(b) && !OPAQUE[b]) open++; }
  if (!open) return;
  R.seed(x, y, z, 200);
  const pal = id === B.LEAFGOLD ? P.gold : id === B.PINE ? P.pine : id === B.BLOSSOM ? P.blossom : id === B.SILVERLEAF ? P.silver : P.leaf, snowy = id === B.PINE && w.getMeta(x, y, z) === 1;
  const pine = id === B.PINE;
  let ox0 = 0, oz0 = 0, tip = false;
  if (pine) { // lean away from the trunk so boughs form drooping tiers
    let bd = 9; for (let k = -3; k <= 3; k++) for (let i = -3; i <= 3; i++) if (w.get(x + i, y, z + k) === B.LOG) { const q = Math.hypot(i, k); if (q < bd) { bd = q; ox0 = -i / q; oz0 = -k / q; } }
    if (bd > 8) { ox0 = oz0 = 0; tip = w.get(x, y - 1, z) === B.PINE || w.get(x, y - 1, z) === B.LOG; }
  }
  const cx = x + 0.5 + (pine ? ox0 * 0.12 + R.j(0.06) : R.j(0.2)), cy = y + (pine ? 0.42 : 0.5 + R.j(0.16)), cz = z + 0.5 + (pine ? oz0 * 0.12 + R.j(0.06) : R.j(0.2)), rr = pine ? R.r(0.66, 0.78) : R.r(0.62, 0.84);
  const sqy = pine ? (tip ? 1.35 : 0.62) : R.r(0.78, 0.95), taper = pine && tip ? 0.75 : pine ? 0.25 : 0, droop = pine && !tip ? 0.34 : 0;
  g.pen(K.LEAF, 0.05);
  // light the canopy as one soft mass: normals lean towards the outside of the whole tree
  let hx = 0, hy = 0, hz = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (let i = -1; i <= 1; i++) if (isLeaf(w.get(x + i, y + j, z + k))) { hx -= i; hy -= j; hz -= k; }
  { const l = Math.hypot(hx, hy, hz); if (l > 0.5) { const q = Math.min(1, l / 6) / l; hx *= q; hy *= q; hz *= q; } } hy += 0.25; const deep = 0.80 + 0.26 * Math.max(-1, Math.min(1, hy));
  const core = pal[1];
  g.gloss = 0.5; // marks the flocked core for the shader
  // core: low-poly ball
  const rows: number[][] = [];
  for (let j = 0; j <= 4; j++) { const f = (j / 4) * Math.PI, yy = -Math.cos(f), q = Math.sin(f) * (1 - taper * Math.max(0, yy) * 0.8), row: number[] = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + j * 0.45, k = rr * (0.70 + 0.44 * h01(x * 7 + i, y * 5 + j, z)); g.sway = 0.25; row.push(g.v(cx + Math.cos(a) * q * k, cy + yy * k * sqy - droop * Math.max(0, Math.cos(a) * ox0 + Math.sin(a) * oz0) * q, cz + Math.sin(a) * q * k, Math.cos(a) * q * 0.55 + hx, yy * 0.55 + 0.1 + hy, Math.sin(a) * q * 0.55 + hz, core, deep * (0.62 + 0.5 * (yy * 0.5 + 0.5)))); } rows.push(row); }
  g.gloss = 0.05;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { const i2 = (i + 1) % 7; g.q(rows[j][i], rows[j + 1][i], rows[j + 1][i2], rows[j][i2]); }
  // leaves
  const n = Math.round((34 + open * 17) * DETAIL.k), fat = DETAIL.k < 1 ? 1.3 : 1;
  for (let i = 0; i < n; i++) {
    const yy = R.r(-0.72, 1), a = R.n() * 6.283, q = Math.sqrt(1 - yy * yy);
    let nx = Math.cos(a) * q, ny = yy, nz = Math.sin(a) * q;
    // do not waste leaves inside the canopy
    const bx = w.get(Math.floor(cx + nx * 0.95), Math.floor(cy + ny * 0.95), Math.floor(cz + nz * 0.95));
    if (isLeaf(bx) && R.n() < 0.7) continue;
    const k = rr * R.r(0.84, 1.22), tp = 1 - taper * Math.max(0, ny) * 0.8, px = cx + nx * k * tp, py = cy + ny * k * sqy - droop * Math.max(0, nx * ox0 + nz * oz0), pz = cz + nz * k * tp;
    const s = (id === B.PINE ? 0.068 : 0.078) * R.r(0.7, 1.45) * fat;
    // leaf frame: random tangent, tilted
    let tx = R.j(1), ty = R.j(0.6) - (id === B.PINE ? 0.5 : 0.1), tz = R.j(1); const dt = tx * nx + ty * ny + tz * nz; tx -= nx * dt * 0.7; ty -= ny * dt * 0.7; tz -= nz * dt * 0.7;
    let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let ox = ny * tz - nz * ty, oy = nz * tx - nx * tz, oz = nx * ty - ny * tx; l = Math.hypot(ox, oy, oz) || 1; ox /= l; oy /= l; oz /= l;
    const c = snowy && ny > -0.05 + R.n() * 0.5 ? vary(P.tileSnow[0], R, 0.04) : vary(R.pick(pal), R, 0.12), sh = deep * (0.66 + 0.46 * (ny * 0.5 + 0.5));
    const L = s * (id === B.PINE ? 2.1 : 1.5), wd = s * (id === B.PINE ? 0.5 : 0.8);
    g.sway = 0.3 + R.n() * 0.4;
    const N = [nx * 0.6 + hx + R.j(0.35), ny * 0.6 + hy + 0.15 + R.j(0.3), nz * 0.6 + hz + R.j(0.35)];
    const p0 = g.v(px - tx * L, py - ty * L, pz - tz * L, N[0], N[1], N[2], c, sh * 0.8), p1 = g.v(px + ox * wd, py + oy * wd, pz + oz * wd, N[0], N[1], N[2], c, sh);
    const p2 = g.v(px + tx * L, py + ty * L, pz + tz * L, N[0], N[1], N[2], c, sh * 1.12), p3 = g.v(px - ox * wd, py - oy * wd, pz - oz * wd, N[0], N[1], N[2], c, sh);
    g.q(p0, p1, p2, p3);
  }
  g.sway = 0;
}
/** leaf-shaped card pointing out from a base */
export function frond(g: Geo, x: number, y: number, z: number, a: number, len: number, up: number, wd: number, c0: RGB, c1: RGB, sway: number, seg = 3) {
  const cx = Math.cos(a), cz = Math.sin(a); let pl = -1, pr = -1;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, r = len * t, h = up * Math.sin(t * 2.2) , ww = wd * Math.sin(0.35 + t * 2.7) * (i === seg ? 0.05 : 1), c = mixc(c0, c1, t);
    g.sway = sway * t;
    const l = g.v(x + cx * r - cz * ww, y + h, z + cz * r + cx * ww, -cz * 0.3 + cx * 0.2, 1, cx * 0.3 + cz * 0.2, c), q = g.v(x + cx * r + cz * ww, y + h, z + cz * r - cx * ww, cz * 0.3 + cx * 0.2, 1, -cx * 0.3 + cz * 0.2, c);
    if (i) { g.q(pl, l, q, pr); } pl = l; pr = q;
  }
  g.sway = 0;
}

/* ------------------------------------------------------------------ roof */
const roofish = (b: number) => b === B.TILE || OPAQUE[b] === 1;
/** a roof tile joins its neighbour only when both are pitched the same way, so dormers and wings cut cleanly into the slope */
let PITCH = 0;
const joins = (w: Grid, x: number, y: number, z: number) => { const b = w.get(x, y, z); return b === B.TILE ? ((w.getMeta(x, y, z) >> 3) & 3) === PITCH : OPAQUE[b] === 1; };
/** Inset of a roof cell on one side at its bottom and top (0 = full, 1 = other side). */
function roofSide(w: Grid, x: number, y: number, z: number, dx: number, dz: number): [number, number] {
  if (joins(w, x + dx, y, z + dz)) return [0, 0];
  let y0 = y, y1 = y;
  while (w.get(x, y0 - 1, z) === B.TILE && !joins(w, x + dx, y0 - 1, z + dz)) y0--;
  while (w.get(x, y1 + 1, z) === B.TILE && !joins(w, x + dx, y1 + 1, z + dz)) y1++;
  const n = y1 + 1 - y0;
  return [(y - y0) / n, (y + 1 - y0) / n];
}
const TILES = () => [P.tile, P.tileTeal, P.tileThatch, P.tileSlate, P.tileViolet, P.tileGold, P.tileSnow, P.tileBlue];
export const tones = (i: number) => TILES()[i & 7];
let TP: RGB[] = [];
function roofCell(g: Geo, w: Grid, x: number, y: number, z: number) {
  const meta = w.getMeta(x, y, z), gab = (meta >> 3) & 3; TP = tones(meta); PITCH = gab;
  const s = [roofSide(w, x, y, z, 1, 0), roofSide(w, x, y, z, -1, 0), roofSide(w, x, y, z, 0, 1), roofSide(w, x, y, z, 0, -1)];
  const open = [0, 1, 2, 3].map((i) => !joins(w, x + [1, -1, 0, 0][i], y, z + [0, 0, 1, -1][i]));
  if (open[0] && open[1]) { s[0] = [s[0][0] / 2, s[0][1] / 2]; s[1] = [s[1][0] / 2, s[1][1] / 2]; }
  if (open[2] && open[3]) { s[2] = [s[2][0] / 2, s[2][1] / 2]; s[3] = [s[3][0] / 2, s[3][1] / 2]; }
  if (gab & 1) s[2] = s[3] = [0, 0]; if (gab & 2) s[0] = s[1] = [0, 0];
  const lo = [x + s[1][0], x + 1 - s[0][0], z + s[3][0], z + 1 - s[2][0]], hi = [x + s[1][1], x + 1 - s[0][1], z + s[3][1], z + 1 - s[2][1]];
  const eave = !roofish(w.get(x, y - 1, z)) || [0, 1, 2, 3].some((i) => open[i] && s[i][0] === 0);
  const y0 = y, y1 = y + 1, topOpen = !joins(w, x, y + 1, z), capped = roofish(w.get(x, y + 1, z));
  R.seed(x, y, z, 220);
  const corners = (q: number[], yy: number) => [[q[0], yy, q[2]], [q[1], yy, q[2]], [q[1], yy, q[3]], [q[0], yy, q[3]]];
  const L = corners(lo, y0), H = corners(hi, y1);
  // underside
  if (!roofish(w.get(x, y - 1, z))) { g.pen(K.WOOD, 0.05); g.quad(L[0], L[1], L[2], L[3], P.beam[1], 0.7); }
  // sides: index pairs (bottom a->b counter clockwise seen from outside)
  const side = [[2, 1], [0, 3], [3, 2], [1, 0]];
  for (let i = 0; i < 4; i++) {
    if (!open[i]) continue;
    const [a, b] = side[i], A = L[a], Bb = L[b], C = H[b], D = H[a];
    if (gab & (i > 1 ? 1 : 2)) { gable(g, A, Bb, C, D, i, x, y, z, PLASTER_TINT[meta >> 5] ?? PLASTER_TINT[0]); continue; }
    slopeTiles(g, A, Bb, C, D, x, y, z, i, s[i][0] === 0 && !roofish(w.get(x + [1, -1, 0, 0][i], y - 1, z + [0, 0, 1, -1][i])));
  }
  const wx = hi[1] - hi[0], wz = hi[3] - hi[2];
  if (topOpen) {
    const px = open[0] && open[1], pz = open[2] && open[3];
    if (wx > 0.02 && wz > 0.02) { g.pen(K.TILE, 0.3); g.quad(H[0], H[3], H[2], H[1], TP[2], 0.8); const f = frame(x, y, z, 2); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) pillow(g, f, i / 3 + 0.01, (i + 1) / 3 - 0.01, j / 3 + 0.01, (j + 1) / 3 - 0.01, 0.04, 0.03, vary(R.pick(TP), R, 0.12), 0.6); }
    else {
      // ridge caps
      const ridgeX = wx > 0.02, ridgeZ = wz > 0.02, cx = (hi[0] + hi[1]) / 2, cz = (hi[2] + hi[3]) / 2;
      g.pen(K.TILE, 0.3);
      if (ridgeX || ridgeZ) { const n = 3; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n - 0.5; g.box(cx + (ridgeX ? t : 0), y1 + 0.02, cz + (ridgeZ ? t : 0), ridgeX ? 0.17 : 0.1, 0.075, ridgeZ ? 0.17 : 0.1, 0.05, vary(R.pick(TP), R, 0.12), 0.92); } }
      if (capped) { /* a dormer sits here */ } else if (px && pz) finial(g, cx, y1 - 0.05, cz, 1);
      else {
        // ridge ends get small finials
        const l = roofish(w.get(x - 1, y, z)), r = roofish(w.get(x + 1, y, z)), b = roofish(w.get(x, y, z - 1)), f = roofish(w.get(x, y, z + 1));
        if (+l + +r + +b + +f === 1) finial(g, cx + (ridgeX ? (l ? 0.25 : -0.25) * 0 : 0), y1, cz, 0.8);
      }
    }
  }
  void eave;
}
/** the plastered end of a pitched roof, with barge boards along the slopes */
function gable(g: Geo, A: number[], Bb: number[], C: number[], D: number[], side: number, x: number, y: number, z: number, tint: number[]) {
  R.seed(x, y, z, 225 + side); const nx = side === 0 ? 1 : side === 1 ? -1 : 0, nz = side === 2 ? 1 : side === 3 ? -1 : 0, c0 = vary(P.plaster[0], R, 0.05), c: RGB = [c0[0] * tint[0], c0[1] * tint[1], c0[2] * tint[2]], out = (p: number[], d: number) => [p[0] + nx * d, p[1], p[2] + nz * d]; g.pen(K.SOIL, 0.05);
  const w0 = Math.hypot(Bb[0] - A[0], Bb[2] - A[2]), w1 = Math.hypot(C[0] - D[0], C[2] - D[2]); if (w1 < 0.02) g.tri(out(A, 0.02), out(Bb, 0.02), out(C, 0.02), c, 0.92, 0.92, 1.02); else g.quad(out(A, 0.02), out(Bb, 0.02), out(C, 0.02), out(D, 0.02), c, 0.92, 0.92, 1.02, 1.02);
  g.pen(K.WOOD, 0.12); const u = w0 > 0.01 ? [(Bb[0] - A[0]) / w0, (Bb[2] - A[2]) / w0] : [-(D[0] - C[0]), 0]; const beam = (p: number[], q: number[], t: number, d: number, up = false) => { const e = vary(R.pick(P.beam), R, 0.1), ox = up ? 0 : u[0] * t, oz = up ? 0 : u[1] * t, oy = up ? t : 0, a = out([p[0] - ox, p[1] - oy, p[2] - oz], d), b = out([p[0] + ox, p[1] + oy, p[2] + oz], d), cc = out([q[0] + ox, q[1] + oy, q[2] + oz], d), dd = out([q[0] - ox, q[1] - oy, q[2] - oz], d); if (up) { g.quad(a, dd, cc, b, e, 0.8, 0.8, 1.05, 1.05); const b0 = out([p[0], p[1] + oy, p[2]], 0), c1 = out([q[0], q[1] + oy, q[2]], 0); g.quad(b, cc, c1, b0, e, 1.15); } else { g.quad(a, b, cc, dd, e, 0.9, 0.9, 1, 1); if (!DETAIL.lo) { g.quad(out(a, -d), a, dd, out(dd, -d), e, 0.6); g.quad(b, out(b, -d), out(cc, -d), cc, e, 0.6); } } };
  const sl = Math.hypot(D[0] - A[0], D[2] - A[2]), sr = Math.hypot(C[0] - Bb[0], C[2] - Bb[2]); if (sl > 0.02) beam(A, D, 0.11, 0.16); if (sr > 0.02) beam(Bb, C, 0.11, 0.16);
  if (w0 > 0.6) beam([A[0], A[1] + 0.07, A[2]], [Bb[0], Bb[1] + 0.07, Bb[2]], 0.07, 0.08, true); if (sl < 0.02 && sr < 0.02 && !DETAIL.lo) { const k = (x + y + z) & 1; beam(k ? A : [A[0] + u[0] * w0, A[1], A[2] + u[1] * w0], k ? C : D, 0.075, 0.07); }
}
function finial(g: Geo, x: number, y: number, z: number, s: number) {
  g.pen(K.METAL, 0.6);
  g.lathe(x, y, z, [[0.12 * s, 0], [0.13 * s, 0.08 * s], [0.06 * s, 0.13 * s], [0.045 * s, 0.24 * s], [0.1 * s, 0.31 * s], [0.1 * s, 0.38 * s], [0.035 * s, 0.45 * s], [0.02 * s, 0.7 * s], [0.004, 0.85 * s]], 8, hex(0x6e4a34));
}
/** Overlapping clay tiles laid on an arbitrary quad (A,B bottom; C,D top). */
function slopeTiles(g: Geo, A: number[], Bb: number[], C: number[], D: number[], x: number, y: number, z: number, side: number, eave: boolean) {
  const ab = [Bb[0] - A[0], Bb[1] - A[1], Bb[2] - A[2]], ad = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], bc = [C[0] - Bb[0], C[1] - Bb[1], C[2] - Bb[2]];
  const mid = [(ad[0] + bc[0]) / 2, (ad[1] + bc[1]) / 2, (ad[2] + bc[2]) / 2];
  let n = [ab[1] * mid[2] - ab[2] * mid[1], ab[2] * mid[0] - ab[0] * mid[2], ab[0] * mid[1] - ab[1] * mid[0]];
  const nl = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map((v) => v / nl);
  const sl = Math.hypot(mid[0], mid[1], mid[2]);
  g.pen(K.TILE, 0.28);
  g.quad(A, Bb, C, D, TP[5], 0.5);
  const rows = Math.max(3, Math.round(sl * 3.4)), cols = 4;
  const axisX = side >= 2, du = axisX ? ab[0] : ab[2];
  const up = mid.map((v) => v / sl), uDir = du >= 0 ? 1 : -1;
  const L0 = axisX ? A[0] : A[2], L1 = axisX ? Bb[0] : Bb[2], T0 = axisX ? D[0] : D[2], T1 = axisX ? C[0] : C[2];
  const cellMin = axisX ? x : z;
  for (let r = eave ? -1 : 0; r < rows; r++) {
    const t0 = r / rows, t1 = (r + 1) / rows + 0.32 / rows;
    const tm = clamp((t0 + t1) / 2);
    // extent of the slope at this row, so tiles are clipped at hips
    const e0 = L0 + (T0 - L0) * tm, e1 = L1 + (T1 - L1) * tm, lo = Math.min(e0, e1), hi = Math.max(e0, e1);
    const off = ((y * rows + r) & 1) * 0.5;
    for (let k = 0; k <= cols; k++) {
      let a = cellMin + (k - off) / cols, b = a + 1 / cols;
      if (off && k === 0) a = cellMin; if (off && k === cols) b = cellMin + 1; if (!off && k === cols) continue;
      a = Math.max(a, lo); b = Math.min(b, hi); if (b - a < 0.035) continue;
      R.seed(Math.round((a + b) * 50), y * rows + r, side * 7 + (axisX ? z : x), 230);
      const c = vary(R.pick(TP), R, 0.16), lift0 = 0.085 + R.j(0.014), lift1 = 0.03, sag = 0.018 * R.n();
      const gap = 0.006, ua = a + gap, ub = b - gap, um = (a + b) / 2;
      const pt = (u: number, t: number, h: number): number[] => {
        const f = [A[0] + mid[0] * t, A[1] + mid[1] * t, A[2] + mid[2] * t];
        const p = axisX ? [u, f[1], f[2]] : [f[0], f[1], u];
        return [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
      };
      const l = uDir > 0 ? ua : ub, rr = uDir > 0 ? ub : ua, tv = [axisX ? uDir : 0, 0, axisX ? 0 : uDir];
      const N = (s: number) => [n[0] + tv[0] * s, n[1], n[2] + tv[2] * s];
      if (DETAIL.lo) { const p = pt(l, t0 - sag, lift0 + 0.02), q = pt(rr, t0 - sag, lift0 + 0.02), p1 = pt(l, Math.min(t1, 1.06), lift1 + 0.02), q1 = pt(rr, Math.min(t1, 1.06), lift1 + 0.02), nn = N(0), a0 = g.v(p[0], p[1], p[2], nn[0], nn[1], nn[2], c, 1.12), a1 = g.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], c, 1.12), a2 = g.v(q1[0], q1[1], q1[2], nn[0], nn[1], nn[2], c, 0.72), a3 = g.v(p1[0], p1[1], p1[2], nn[0], nn[1], nn[2], c, 0.72); g.q(a0, a1, a2, a3); continue; }
      // three-point barrel cross-section
      const pts = [l, um, rr], hs = [0, 0.035, 0], sN = [-0.75, 0, 0.75];
      const lowT: number[] = [], topT: number[] = [], lowB: number[] = [];
      for (let i = 0; i < 3; i++) {
        const nn = N(sN[i]), p = pt(pts[i], t0 - sag, lift0 + hs[i]), q = pt(pts[i], Math.min(t1, 1.06), lift1 + hs[i]), o = pt(pts[i], t0 - sag, lift0 + hs[i] - 0.075);
        lowT.push(g.v(p[0], p[1], p[2], nn[0] - up[0] * 0.35, nn[1] - up[1] * 0.35, nn[2] - up[2] * 0.35, c, 1.12));
        topT.push(g.v(q[0], q[1], q[2], nn[0], nn[1], nn[2], c, 0.72));
        lowB.push(g.v(o[0], o[1], o[2], nn[0] * 0.4 - up[0], nn[1] * 0.4 - up[1], nn[2] * 0.4 - up[2], c, 0.42));
      }
      for (let i = 0; i < 2; i++) { g.q(lowT[i], lowT[i + 1], topT[i + 1], topT[i]); g.q(lowB[i], lowB[i + 1], lowT[i + 1], lowT[i]); }
    }
  }
}

/* ------------------------------------------------------------------ props */
const FACE = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // meta 0..3 -> facing vector (x,z)
export function oriented(g: Geo, x: number, y: number, z: number, meta: number, fn: () => void, mat: any) {
  const [fx, fz] = FACE[meta & 3]; // local +z -> facing
  mat.set(fz, 0, fx, x + 0.5, 0, 1, 0, y, -fx, 0, fz, z + 0.5, 0, 0, 0, 1);
  g.m = mat; fn(); g.m = null;
}
const M = new Mat();

function steps(g: Geo, w: Grid, x: number, y: number, z: number, meta: number) {
  // rises away from the facing side
  oriented(g, x, y, z, meta, () => {
    R.seed(x, y, z, 240);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const h = (i + 1) / n, z0 = 0.5 - i / n, dep = 1 / n, k = 2;
      let u = -0.5;
      for (let j = 0; j < k; j++) {
        const u1 = j === k - 1 ? 0.5 : R.j(0.18);
        let c = vary(R.pick(P.stone), R, 0.13); if (R.n() < mossAt(x, y, z) * 0.7) c = mixc(c, R.pick(P.moss), 0.45);
        g.pen(K.STONE, 0.14);
        g.box((u + u1) / 2, h / 2 + R.j(0.012), z0 - dep / 2 + 0.015, (u1 - u) / 2 - 0.008, h / 2, dep / 2 + 0.03, 0.045, c, 1, 0.6);
        u = u1;
      }
    }
  }, M);
}
function lantern(g: Geo, w: Grid, x: number, y: number, z: number) {
  const hang = !SOLID[w.get(x, y - 1, z)] && (OPAQUE[w.get(x, y + 1, z)] === 1 || w.get(x, y + 1, z) === B.AWNING);
  R.seed(x, y, z, 250);
  let cx = x + 0.5, cz = z + 0.5, by = y;
  if (hang) { g.pen(K.METAL, 0.6); g.box(cx, y + 0.82, cz, 0.018, 0.18, 0.018, 0.005, P.iron); by = y + 0.22; }
  else {
    g.pen(K.WOOD, 0.1); g.box(cx, y + 0.36, cz, 0.055, 0.38, 0.055, 0.02, P.beam[2]); g.pen(K.STONE, 0.1); g.lathe(cx, y - 0.03, cz, [[0.17, 0], [0.16, 0.08], [0.09, 0.12]], 7, P.rock[1]); by = y + 0.72;
  }
  g.pen(K.METAL, 0.65);
  g.lathe(cx, by, cz, [[0.1, 0], [0.13, 0.03], [0.13, 0.06]], 8, P.brass, 0.8);
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; g.box(cx + Math.cos(a) * 0.115, by + 0.18, cz + Math.sin(a) * 0.115, 0.012, 0.13, 0.012, 0.004, P.iron); }
  g.lathe(cx, by + 0.3, cz, [[0.17, 0], [0.16, 0.03], [0.07, 0.12], [0.03, 0.14], [0.04, 0.18], [0.01, 0.2]], 8, P.brass, 0.9);
  g.pen(K.FLAME, 0, 0.75); g.ball(cx, by + 0.16, cz, 0.062, 0.092, 0.062, w.getMeta(x, y, z) === 1 ? hex(0x9ab8ff) : hex(0xffa848), 7, 5, 1);
}
function campfire(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 260);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; boulder(g, x + 0.5 + Math.cos(a) * 0.4, y + 0.04, z + 0.5 + Math.sin(a) * 0.4, 0.11, 0.1, 0.1, vary(P.rock[i % 5], R), R, 0.05, 5); }
  g.pen(K.WOOD, 0.05);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.4; M.makeRotationY(-a); M.multiply(new Mat().makeRotationZ(-0.85)); M.setPosition(x + 0.5 + Math.cos(a) * 0.13, y + 0.16, z + 0.5 + Math.sin(a) * 0.13); g.m = M; g.box(0, 0, 0, 0.045, 0.24, 0.045, 0.02, i & 1 ? hex(0x3a2418) : P.bark[1]); g.m = null; }
  g.pen(K.FLAME, 0, 0.8); g.ball(x + 0.5, y + 0.05, z + 0.5, 0.2, 0.08, 0.2, hex(0xff6a1c), 8, 4, 1);
}
/** A teardrop of fire, animated in the shader */
export function flame(g: Geo, x: number, y: number, z: number, r: number, h: number, c0: RGB, c1: RGB) {
  g.pen(K.FLAME, 0, 1, 1);
  const rows = [[0.5, 0], [1, 0.18], [0.85, 0.4], [0.45, 0.7], [0.02, 1]]; const seg = 7, id: number[][] = [];
  rows.forEach(([q, t]) => { g.sway = t; const row: number[] = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.283; row.push(g.v(x + Math.cos(a) * r * q, y + h * t, z + Math.sin(a) * r * q, Math.cos(a), 0.3, Math.sin(a), mixc(c0, c1, t))); } id.push(row); });
  for (let j = 0; j < 4; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; g.q(id[j][i], id[j + 1][i], id[j + 1][k], id[j][k]); }
  g.sway = 0;
}
function fence(g: Geo, w: Grid, x: number, y: number, z: number) {
  R.seed(x, y, z, 270); g.pen(K.WOOD, 0.08);
  g.box(x + 0.5, y + 0.43, z + 0.5, 0.075, 0.47, 0.075, 0.03, vary(P.beam[2], R)); g.box(x + 0.5, y + 0.92, z + 0.5, 0.095, 0.035, 0.095, 0.02, vary(P.wood[1], R));
  const link = (b: number) => b === B.FENCE || OPAQUE[b];
  for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (link(w.get(x + i, y, z + j))) for (const h of [0.34, 0.7]) g.box(x + 0.5 + i * 0.28, y + h + R.j(0.02), z + 0.5 + j * 0.28, i ? 0.24 : 0.03, 0.05, j ? 0.24 : 0.03, 0.02, vary(P.wood[1], R));
}
function crate(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 280); g.pen(K.WOOD, 0.1);
  const s = 0.4, a = R.j(0.16); M.makeRotationY(a); M.setPosition(x + 0.5, y, z + 0.5); g.m = M;
  g.box(0, 0.4, 0, s - 0.03, 0.38, s - 0.03, 0.01, mulc(P.wood[3], 0.8));
  for (const sy of [0.05, 0.4, 0.75]) for (const k of [0, 1, 2, 3]) { const c = Math.cos(k * 1.5708), n = Math.sin(k * 1.5708); g.box(c * s, sy, n * s, Math.abs(c) * 0.02 + Math.abs(n) * s, sy === 0.4 ? 0.12 : 0.06, Math.abs(n) * 0.02 + Math.abs(c) * s, 0.015, vary(R.pick(P.wood), R)); }
  for (const i of [-1, 1]) for (const j of [-1, 1]) g.box(i * s, 0.4, j * s, 0.05, 0.4, 0.05, 0.02, vary(P.wood[1], R));
  for (let i = -1; i <= 1; i++) g.box(i * 0.27, 0.79, 0, 0.125, 0.02, s, 0.012, vary(R.pick(P.wood), R));
  g.m = null;
}
function barrel(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 290); const c = vary(P.wood[1], R), cx = x + 0.5, cz = z + 0.5;
  g.pen(K.WOOD, 0.15);
  const n = 11; for (let i = 0; i < n; i++) { const a0 = (i / n) * 6.283, a1 = ((i + 1) / n) * 6.283, q = vary(R.pick(P.wood), R, 0.12); const rr = [0.31, 0.38, 0.4, 0.38, 0.32], hh = [0, 0.22, 0.44, 0.66, 0.88]; for (let j = 0; j < 4; j++) { const p = (a: number, k: number) => [cx + Math.cos(a) * rr[k], y + hh[k], cz + Math.sin(a) * rr[k]]; g.quad(p(a0, j), p(a0, j + 1), p(a1, j + 1), p(a1, j), q, 0.9, 0.95, 0.95, 0.9); } }
  g.lathe(cx, y, cz, [[0.29, 0.8], [0.28, 0.82]], n, mulc(c, 0.8)); g.pen(K.METAL, 0.55);
  for (const [h, r] of [[0.14, 0.365], [0.62, 0.4], [0.8, 0.345]]) g.lathe(cx, y + h, cz, [[r, -0.035], [r + 0.018, 0], [r, 0.035]], n, P.iron, 1, 0, false);
}
function awning(g: Geo, w: Grid, x: number, y: number, z: number) {
  // striped cloth, sagging; edges scalloped where open
  R.seed(x, y, z, 300);
  const N = 6, same = (i: number, j: number) => w.get(x + i, y, z + j) === B.AWNING;
  const e = [same(-1, 0), same(1, 0), same(0, -1), same(0, 1)];
  const hf = (wx: number, wz: number) => { let d = 9; if (!e[0]) d = Math.min(d, wx - x); if (!e[1]) d = Math.min(d, x + 1 - wx); if (!e[2]) d = Math.min(d, wz - z); if (!e[3]) d = Math.min(d, z + 1 - wz); return y + 0.72 - Math.pow(1 - clamp(d, 0, 1), 2) * 0.42 + Math.sin(wx * 5 + wz * 3) * 0.015; };
  const id: number[] = [];
  g.pen(K.CLOTH, 0.05, 0, 0.12);
  for (const s of [1, -1]) {
    id.length = 0;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, wx = x + u + (i === 0 && !e[0] ? -0.08 : i === N && !e[1] ? 0.08 : 0), wz = z + v + (j === 0 && !e[2] ? -0.08 : j === N && !e[3] ? 0.08 : 0), h = hf(x + u, z + v), E = 0.05;
      const nx = (hf(x + Math.max(0, u - E), z + v) - hf(x + Math.min(1, u + E), z + v)) / (2 * E), nz = (hf(x + u, z + Math.max(0, v - E)) - hf(x + u, z + Math.min(1, v + E))) / (2 * E);
      const stripe = Math.floor((x + u) * 3 + 0.001) & 1;
      id.push(g.v(wx, h - (s < 0 ? 0.03 : 0), wz, nx * s, s, nz * s, stripe ? P.red[0] : mixc(P.cream, P.red[2], 0.12), s > 0 ? 1 : 0.6));
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i, a = id[q], b = id[q + 1], c = id[q + N + 1], d = id[q + N + 2]; if (s > 0) g.q(a, c, d, b); else g.q(a, b, d, c); }
  }
  // posts under outer corners
  g.pen(K.WOOD, 0.1);
  for (const [i, j, a, b] of [[0, 0, 0, 2], [1, 0, 1, 2], [0, 1, 0, 3], [1, 1, 1, 3]]) if (!e[a] && !e[b]) {
    let d = 1; while (d < 5 && !OPAQUE[w.get(x, y - d, z)]) d++;
    const h = d - 1 + 0.3; g.box(x + (i ? 0.94 : 0.06), y + 0.3 - h / 2, z + (j ? 0.94 : 0.06), 0.04, h / 2, 0.04, 0.015, P.beam[2]);
  }
}
function windowFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number) {
  if (d === 2 || d === 3) return brickFlat(g, w, x, y, z, d);
  const f = frame(x, y, z, d); R.seed(x, y, z, d + 310);
  // stone surround
  const wood = [1, -1].some((s) => w.get(x + f.u[0] * s, y, z + f.u[2] * s) === B.TIMBER);
  g.pen(wood ? K.WOOD : K.STONE, 0.12);
  const pal = wood ? P.beam : P.stone;
  const cl = convex(w, x, y, z, d, -1, f), cr = convex(w, x, y, z, d, 1, f);
  plate(g, f, 0, 1, 0, 1, 0, P.mortar, 0.7);
  const dep = wood ? 0.085 : 0.1;
  const up = w.get(x, y + 1, z) === B.WINDOW, dn = w.get(x, y - 1, z) === B.WINDOW;
  for (let i = 0; i < 3; i++) for (const s of [0, 1]) pillow(g, f, s ? 0.79 : cl ? -0.06 : 0.01, s ? (cr ? 1.06 : 0.99) : 0.21, i / 3 + 0.01, (i + 1) / 3 - 0.01, dep, 0.035, vary(R.pick(pal), R, 0.1), 0.55);
  if (!dn) pillow(g, f, 0.1, 0.9, 0.0, 0.15, dep + 0.07, 0.03, vary(mulc(pal[0], 1.1), R), 0.55);
  if (!up) for (let i = 0; i < 3; i++) pillow(g, f, 0.19 + i * 0.207, 0.19 + (i + 1) * 0.207, 0.84, 1.0, dep + 0.02, 0.03, vary(mulc(pal[i % pal.length], 1.05), R), 0.55);
  // glass
  const g0 = dn ? 0 : 0.13, g1 = up ? 1 : 0.86;
  g.pen(K.WINDOW, 0.7, 1);
  const n = 3, m = 4;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = 0.21 + (i / n) * 0.58, b = 0.21 + ((i + 1) / n) * 0.58, c = g0 + (j / m) * (g1 - g0), e = g0 + ((j + 1) / m) * (g1 - g0), t = R.j(0.12); const q = vary(hex(0xffbe62), R, 0.16); const p = at(f, 0, 0, 0); void p; const nn = f.n, uu = f.u; const vs = [[a, c], [b, c], [b, e], [a, e]].map(([s, t2]) => { const o = at(f, s, t2, 0.02); return g.v(o[0], o[1], o[2], nn[0] + uu[0] * t, t * 0.6, nn[2] + uu[2] * t, q, 0.85 + 0.3 * t2); }); g.q(vs[0], vs[1], vs[2], vs[3]); }
  g.pen(K.METAL, 0.4);
  for (let i = 1; i < n; i++) pillow(g, f, 0.21 + (i / n) * 0.58 - 0.014, 0.21 + (i / n) * 0.58 + 0.014, g0, g1, 0.045, 0.01, P.iron, 0.8);
  for (let j = 1; j < m; j++) { const t = g0 + (j / m) * (g1 - g0); pillow(g, f, 0.21, 0.79, t - 0.012, t + 0.012, 0.04, 0.01, P.iron, 0.8); }
}
function brickFlat(g: Geo, w: Grid, x: number, y: number, z: number, d: number) { flagTop(g, w, x, y, z, d, 0.4); }
function door(g: Geo, w: Grid, x: number, y: number, z: number, meta: number) {
  oriented(g, x, y, z, meta, () => {
    R.seed(x, 0, z, 320);
    const top = w.get(x, y + 1, z) !== B.DOOR, h = top ? 0.94 : 1;
    g.pen(K.WOOD, 0.12);
    for (let i = 0; i < 4; i++) { const hh = top ? h - Math.abs(i - 1.5) * 0.1 + 0.02 : 1; g.box(-0.36 + i * 0.24, hh / 2, -0.2, 0.115, hh / 2, 0.05, 0.02, vary(P.wood[i & 3], R)); }
    g.pen(K.METAL, 0.5); g.box(0, 0.3, -0.14, 0.44, 0.045, 0.015, 0.01, P.iron);
    if (!top) g.ball(0.3, 0.85, -0.12, 0.04, 0.04, 0.04, P.brass, 6, 4);
    g.pen(K.STONE, 0.1);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.box(s * 0.5, (i + 0.5) / 3, -0.18, 0.055, 1 / 6 - 0.008, 0.15, 0.025, vary(R.pick(P.stone), R));
    if (top) for (let i = 0; i < 5; i++) g.box(-0.4 + i * 0.2, 1.0 - Math.abs(i - 2) * 0.035, -0.18, 0.095, 0.08, 0.17, 0.025, vary(R.pick(P.stone), R));
  }, M);
}
function flag(g: Geo, w: Grid, x: number, y: number, z: number, meta: number) {
  const cx = x + 0.5, cz = z + 0.5; g.pen(K.WOOD, 0.2);
  g.box(cx, y + 0.75, cz, 0.03, 1.0, 0.03, 0.01, P.beam[2]); g.pen(K.METAL, 0.6); g.ball(cx, y + 1.8, cz, 0.06, 0.06, 0.06, P.brass, 7, 5);
  const N = 8; g.pen(K.CLOTH, 0.05);
  const [fx, fz] = [0.80, -0.6]; const ids: number[][] = [];
  for (const s of [1, -1]) { ids.length = 0; for (let i = 0; i <= N; i++) { const t = i / N, hh = 0.3 * (1 - t * 0.85); g.sway = 0; const row: number[] = []; for (const v of [-1, 1]) { g.sway = t; row.push(g.v(cx + fx * t * 1.05, y + 1.4 + v * hh, cz + fz * t * 1.05, -fz * s, 0.1, fx * s, t < 0.3 && t > 0.12 ? P.cream : P.red[0], 0.9 + v * 0.1)); } ids.push(row); } for (let i = 0; i < N; i++) { if (s < 0) g.q(ids[i][0], ids[i][1], ids[i + 1][1], ids[i + 1][0]); else g.q(ids[i][0], ids[i + 1][0], ids[i + 1][1], ids[i][1]); } }
  g.sway = 0; void meta;
}
function beacon(g: Geo, x: number, y: number, z: number, meta: number) {
  const cx = x + 0.5, cz = z + 0.5; R.seed(x, y, z, 330);
  g.pen(K.STONE, 0.12); g.lathe(cx, y, cz, [[0.42, 0], [0.4, 0.1], [0.24, 0.2], [0.2, 0.42], [0.3, 0.5]], 9, P.stone[1]);
  g.pen(K.METAL, 0.7); g.lathe(cx, y + 0.48, cz, [[0.2, 0], [0.4, 0.14], [0.46, 0.32], [0.42, 0.33], [0.3, 0.2]], 10, P.brass, 1, 0, false);
  if (meta) { g.pen(K.FLAME, 0, 1); g.ball(cx, y + 0.72, cz, 0.32, 0.12, 0.32, hex(0xffa030), 9, 4, 1); flame(g, cx, y + 0.72, cz, 0.3, 1.1, hex(0xffb03a), hex(0xff5a1c)); }
  else { g.pen(K.WOOD, 0.05); for (let i = 0; i < 6; i++) nugget(g, [cx + R.j(0.2), y + 0.7, cz + R.j(0.2)], 0.1, hex(0x3a2a22), R); }
}
function moonglass(g: Geo, x: number, y: number, z: number, meta = 0) {
  const T0 = meta ? mulc(THREAD[meta % THREAD.length], 0.8) : hex(0x5cc8dd), T1 = meta ? mixc(THREAD[meta % THREAD.length], [1, 1, 1], 0.4) : hex(0xb6f2ff);
  R.seed(x, y, z, 340); boulder(g, x + 0.5, y + 0.05, z + 0.5, 0.46, 0.24, 0.46, P.slate[1], R, 0);
  const n = 5 + R.i(3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + R.n(), q = i === 0 ? 0 : R.r(0.14, 0.32), h = i === 0 ? R.r(0.75, 0.95) : R.r(0.3, 0.62), r = i === 0 ? 0.14 : R.r(0.06, 0.1), lx = Math.cos(a) * q * 1.1, lz = Math.sin(a) * q * 1.1;
    const cx = x + 0.5 + Math.cos(a) * q, cz = z + 0.5 + Math.sin(a) * q, c = mixc(T0, T1, R.n()); g.pen(K.CRYSTAL, 0.95, 0.5);
    const s = 5, bt: number[][] = [], md: number[][] = [], tp = [cx + lx, y + 0.1 + h, cz + lz];
    for (let k = 0; k < s; k++) { const t = (k / s) * 6.283; bt.push([cx + Math.cos(t) * r, y + 0.08, cz + Math.sin(t) * r]); md.push([cx + lx * 0.72 + Math.cos(t) * r * 1.15, y + 0.1 + h * 0.72, cz + lz * 0.72 + Math.sin(t) * r * 1.15]); }
    for (let k = 0; k < s; k++) { const k2 = (k + 1) % s; g.quad(bt[k], md[k], md[k2], bt[k2], c, 0.6, 1, 1, 0.6); g.tri(md[k], tp, md[k2], c, 1, 1.2, 1); }
  }
}
function flowers(g: Geo, x: number, y: number, z: number, meta: number) {
  R.seed(x, y, z, 350); const pals: RGB[][] = [[hex(0xf2e6c8), hex(0xffffff)], [hex(0xd9566b), hex(0xe88a94)], [hex(0x7e8fd8), hex(0xa9b4ea)], [hex(0xf0b23c), hex(0xf6cf6a)]];
  const pal = pals[(meta ? meta - (h01(x, 3, z) < 0.3 ? 1 : 0) : hash3(x >> 2, 0, z >> 2, 4)) & 3]; const n = 5 + R.i(4);
  for (let i = 0; i < n; i++) {
    const px = x + R.r(0.12, 0.88), pz = z + R.r(0.12, 0.88), h = R.r(0.2, 0.42), py = y - 0.03 + bump(px, pz), a = R.n() * 6.28, le = R.r(0, 0.07);
    g.pen(K.BLADE, 0.05); blade(g, px, py, pz, h, 0.014, a, le, hex(0x4c662a), hex(0x7d9440), 0.35);
    const hx = px - Math.sin(a) * le, hz = pz + Math.cos(a) * le, c = R.pick(pal), s = R.r(0.05, 0.075), m = 5; g.pen(K.LEAF, 0.05, 0, 0.35);
    const top = py + h; const ctr = g.v(hx, top + 0.005, hz, 0, 1, 0, c, 0.8);
    for (let k = 0; k < m; k++) { const t = (k / m) * 6.283, d = 0.5; const p1 = g.v(hx + Math.cos(t - d) * s, top + 0.02, hz + Math.sin(t - d) * s, Math.cos(t) * 0.4, 1, Math.sin(t) * 0.4, c, 1.05), p2 = g.v(hx + Math.cos(t + d) * s, top + 0.02, hz + Math.sin(t + d) * s, Math.cos(t) * 0.4, 1, Math.sin(t) * 0.4, c, 1.05); g.t(ctr, p2, p1); }
    g.pen(K.LEAF, 0.1, 0, 0.35); g.ball(hx, top + 0.02, hz, 0.02, 0.015, 0.02, hex(0xe8b030), 5, 3); g.sway = 0;
  }
  g.pen(K.BLADE, 0.05); for (let i = 0; i < 10; i++) { const px = x + R.n(), pz = z + R.n(), c = grassColor(px, pz); blade(g, px, y - 0.03 + bump(px, pz), pz, R.r(0.1, 0.24), 0.022, R.n() * 6.28, 0.08, mulc(c, 0.7), mulc(c, 1.2), 0.45); }
}
function mushrooms(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 360); const n = 2 + R.i(3);
  for (let i = 0; i < n; i++) {
    const px = x + R.r(0.2, 0.8), pz = z + R.r(0.2, 0.8), h = R.r(0.12, 0.3), r = h * R.r(0.5, 0.7), py = y + bump(px, pz) - 0.03; g.pen(K.SKIN, 0.2);
    g.lathe(px, py, pz, [[r * 0.36, 0], [r * 0.26, h * 0.5], [r * 0.3, h]], 7, P.cream, 0.95); g.lathe(px, py + h * 0.86, pz, [[r * 0.35, 0.0, 0.7], [r, 0.0, 0.8], [r * 0.96, r * 0.28], [r * 0.62, r * 0.66], [r * 0.02, r * 0.82]], 9, hex(0xb8301f));
    for (let k = 0; k < 5; k++) { const a = R.n() * 6.28, q = R.r(0.2, 0.72) * r; g.ball(px + Math.cos(a) * q, py + h * 0.86 + r * 0.78 * Math.sqrt(1 - (q / r) ** 2) * 0.98, pz + Math.sin(a) * q, r * 0.11, r * 0.06, r * 0.11, P.cream, 5, 3); }
  }
}
function fern(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 370); const cx = x + 0.5 + R.j(0.15), cz = z + 0.5 + R.j(0.15), n = 9 + R.i(4); g.pen(K.BLADE, 0.05);
  const c = grassColor(cx, cz); for (let i = 0; i < n; i++) frond(g, cx, y - 0.02, cz, (i / n) * 6.283 + R.j(0.3), R.r(0.32, 0.55), R.r(0.22, 0.42), 0.06, mulc(mixc(c, P.leaf[3], 0.6), 0.75), mixc(mulc(c, 1.15), P.leaf[2], 0.5), 0.5);
}
function wheat(g: Geo, x: number, y: number, z: number, meta: number) {
  R.seed(x, y, z, 380); g.pen(K.BLADE, 0.05); const grow = [1, 0.35, 0.65][meta] ?? 1, ripe = grow === 1;
  for (let i = 0; i < 26; i++) {
    const px = x + (((i % 5) + 0.5) / 5) + R.j(0.07), pz = z + ((Math.floor(i / 5) + 0.5) / 5.2) + R.j(0.07), h = R.r(0.55, 0.78) * grow, a = R.n() * 6.28, le = R.r(0.04, 0.14), c = ripe ? R.pick(P.straw) : P.leaf[2];
    blade(g, px, y - 0.05, pz, h, 0.013, a, le, mulc(c, 0.66), c, 0.8);
    if (ripe) { const hx = px - Math.sin(a) * le, hz = pz + Math.cos(a) * le; g.sway = 0.8; g.kind = K.BLADE; const s = 0.028; const t = [hx - Math.sin(a) * 0.04, y + h + 0.13, hz + Math.cos(a) * 0.04], b = [hx, y + h - 0.07, hz]; const r = [[hx + s, y + h + 0.02, hz], [hx, y + h + 0.02, hz + s], [hx - s, y + h + 0.02, hz], [hx, y + h + 0.02, hz - s]]; for (let k = 0; k < 4; k++) { g.tri(r[k], t, r[(k + 1) & 3], mulc(c, 1.12)); g.tri(r[(k + 1) & 3], b, r[k], mulc(c, 0.85)); } }
  }
  g.sway = 0;
}
function bush(g: Geo, w: Grid, x: number, y: number, z: number) {
  R.seed(x, y, z, 390); g.pen(K.LEAF, 0.05); const cx = x + 0.5, cz = z + 0.5;
  g.sway = 0.1; g.ball(cx, y + 0.32, cz, 0.38, 0.36, 0.38, mulc(P.leaf[3], 0.6), 8, 5); g.sway = 0;
  for (let i = 0; i < 80; i++) { const yy = R.r(-0.4, 1), a = R.n() * 6.28, q = Math.sqrt(1 - yy * yy), k = R.r(0.38, 0.47); frond(g, cx + Math.cos(a) * q * k, y + 0.32 + yy * k * 0.92, cz + Math.sin(a) * q * k, a + R.j(1), 0.14, 0.03, 0.05, mulc(R.pick(P.leaf), 0.75 + yy * 0.2), R.pick(P.leaf), 0.2, 2); }
  g.pen(K.SKIN, 0.6); for (let i = 0; i < 9; i++) { const yy = R.r(0, 0.85), a = R.n() * 6.28, q = Math.sqrt(1 - yy * yy) * 0.45; g.ball(cx + Math.cos(a) * q, y + 0.32 + yy * 0.42, cz + Math.sin(a) * q, 0.035, 0.035, 0.035, hex(0xc02a3a), 6, 4); }
}
function sprout(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 400); g.pen(K.WOOD, 0.05); g.box(x + 0.5, y + 0.2, z + 0.5, 0.022, 0.22, 0.022, 0.01, P.bark[0]); g.pen(K.LEAF, 0.05);
  for (let i = 0; i < 16; i++) frond(g, x + 0.5, y + 0.22 + (i % 4) * 0.075, z + 0.5, i * 2.4, 0.2 - (i % 4) * 0.025, 0.06, 0.05, P.leaf[1], P.leaf[4], 0.4, 2);
}
function bench(g: Geo, x: number, y: number, z: number, meta: number) {
  oriented(g, x, y, z, meta, () => {
    R.seed(x, y, z, 410); g.pen(K.WOOD, 0.12);
    for (const i of [-1, 1]) for (const j of [-1, 1]) g.box(i * 0.36, 0.36, j * 0.3, 0.06, 0.36, 0.06, 0.02, vary(P.beam[2], R));
    g.box(0, 0.22, 0, 0.38, 0.025, 0.3, 0.01, P.wood[3]);
    for (let i = 0; i < 3; i++) g.box(0, 0.76, -0.27 + i * 0.27, 0.49, 0.05, 0.13, 0.02, vary(P.wood[i], R));
    g.pen(K.METAL, 0.6); g.box(-0.22, 0.86, 0.02, 0.09, 0.03, 0.045, 0.012, P.iron); g.pen(K.WOOD, 0.1); g.box(-0.08, 0.84, 0.02, 0.12, 0.018, 0.018, 0.008, P.wood[2]);
    g.pen(K.CLOTH, 0.05); g.box(0.24, 0.822, 0.02, 0.15, 0.008, 0.2, 0.004, P.cream); g.pen(K.METAL, 0.6); g.box(0.3, 0.85, -0.24, 0.05, 0.05, 0.05, 0.02, P.brass);
  }, M);
}
function hay(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 420); g.pen(K.LEAF, 0.05); g.box(x + 0.5, y + 0.43, z + 0.5, 0.45, 0.42, 0.45, 0.09, P.straw[1]);
  g.pen(K.BLADE, 0.05);
  for (let i = 0; i < 90; i++) { const d = [0, 1, 2, 4, 5][R.i(5)], f = frame(x + 0.05, y - 0.06, z + 0.05, d), p = at(f, R.n() * 0.9 - (d === 5 || d === 0 ? 0 : 0), R.r(0.05, 0.9), d === 2 ? -0.085 : -0.09), n = f.n, a = R.n() * 6.28, l = R.r(0.08, 0.2), c = vary(R.pick(P.straw), R, 0.12), dx = f.u[0] * Math.cos(a) + f.v[0] * Math.sin(a), dy = f.u[1] * Math.cos(a) + f.v[1] * Math.sin(a), dz = f.u[2] * Math.cos(a) + f.v[2] * Math.sin(a), ex = f.v[0] * 0.02, ey = f.v[1] * 0.02, ez = f.v[2] * 0.02; g.quad([p[0], p[1], p[2]], [p[0] + dx * l + n[0] * 0.03, p[1] + dy * l + n[1] * 0.03, p[2] + dz * l + n[2] * 0.03], [p[0] + dx * l + ex + n[0] * 0.03, p[1] + dy * l + ey + n[1] * 0.03, p[2] + dz * l + ez + n[2] * 0.03], [p[0] + ex, p[1] + ey, p[2] + ez], c); }
  g.pen(K.WOOD, 0.05); for (const s of [-0.2, 0.2]) { g.box(x + 0.5 + s, y + 0.43, z + 0.5, 0.018, 0.435, 0.465, 0.01, P.beam[2]); }
}
function pot(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 430); g.pen(K.TILE, 0.2); g.lathe(x + 0.5, y, z + 0.5, [[0.17, 0], [0.24, 0.25], [0.27, 0.27], [0.27, 0.33], [0.22, 0.33], [0.2, 0.28]], 10, P.tile[3], 1, 0, true); g.pen(K.LEAF, 0.05);
  for (let i = 0; i < 22; i++) frond(g, x + 0.5 + R.j(0.1), y + 0.3, z + 0.5 + R.j(0.1), R.n() * 6.28, R.r(0.14, 0.28), R.r(0.1, 0.26), 0.045, P.leaf[1], P.leaf[4], 0.3, 2);
  for (let i = 0; i < 7; i++) g.ball(x + 0.5 + R.j(0.2), y + R.r(0.42, 0.58), z + 0.5 + R.j(0.2), 0.045, 0.04, 0.045, i & 1 ? hex(0xe5667a) : hex(0xf4d9a0), 6, 4);
}

/* ------------------------------------------------------------------ dispatch */
/** Emit all geometry of one cell. */
export function emitBlock(g: Geo, w: Grid, x: number, y: number, z: number, id: number, meta: number) {
  { const u = id === B.TURF || id === B.PATH ? meta : w.get(x, y - 1, z); GB = id === B.TURF || id === B.PATH ? meta : u === B.TURF || u === B.PATH ? w.getMeta(x, y - 1, z) : 0; if (GB > 5) GB = 0; GP ??= GRASS(); }
  if (meta && (id === B.BRICK || id === B.MOSSBRICK || id === B.COBBLE || id === B.ROCK || id === B.SLATE)) { g.tint = STONE_TINT[meta] ?? null; emitBlock1(g, w, x, y, z, id, meta); g.tint = null; } else emitBlock1(g, w, x, y, z, id, meta);
}
function emitBlock1(g: Geo, w: Grid, x: number, y: number, z: number, id: number, meta: number) {
  switch (id) {
    case B.LEAF: case B.LEAFGOLD: case B.PINE: case B.BLOSSOM: case B.SILVERLEAF: return leaves(g, w, x, y, z, id);
    case B.TILE: return roofCell(g, w, x, y, z);
    case B.STEPS: return steps(g, w, x, y, z, meta);
    case B.LANTERN: return lantern(g, w, x, y, z);
    case B.CAMPFIRE: campfire(g, x, y, z); flame(g, x + 0.5, y + 0.08, z + 0.5, 0.19, 0.62, hex(0xffc04a), hex(0xff5a1a)); return flame(g, x + 0.42, y + 0.06, z + 0.56, 0.11, 0.4, hex(0xffd070), hex(0xff7a24));
    case B.FENCE: return fence(g, w, x, y, z);
    case B.CRATE: return crate(g, x, y, z);
    case B.BARREL: return barrel(g, x, y, z);
    case B.AWNING: return awning(g, w, x, y, z);
    case B.DOOR: return door(g, w, x, y, z, meta);
    case B.FLAG: return flag(g, w, x, y, z, meta);
    case B.BEACON: return beacon(g, x, y, z, meta);
    case B.MOONGLASS: return moonglass(g, x, y, z, meta);
    case B.CRAG: return crag(g, w, x, y, z);
    case B.BOULDER: { R2.seed(x, y, z, 440); const m = mossAt(x, y, z); boulder(g, x + 0.5, y + 0.12, z + 0.5, R2.r(0.42, 0.56), R2.r(0.4, 0.55), R2.r(0.4, 0.55), rockColor(B.ROCK, x, y, z, R2), R2, 0.25 + m * 0.6); if (R2.n() < 0.7) boulder(g, x + R2.r(0.1, 0.9), y + 0.03, z + R2.r(0.1, 0.9), 0.2, 0.19, 0.2, rockColor(B.ROCK, x, y, z, R2), R2, 0.3, 6); return; }
    case B.FLOWER: return flowers(g, x, y, z, meta);
    case B.MUSHROOM: return mushrooms(g, x, y, z);
    case B.FERN: return fern(g, x, y, z);
    case B.WHEAT: return wheat(g, x, y, z, meta);
    case B.BUSH: return bush(g, w, x, y, z);
    case B.SPROUT: return sprout(g, x, y, z);
    case B.BENCH: return bench(g, x, y, z, meta);
    case B.HAY: return hay(g, x, y, z);
    case B.POT: return pot(g, x, y, z);
    case B.WATER: case B.CORE: return;
    case B.SEAM: return seam(g, x, y, z, meta); case B.CHEST: return chest(g, x, y, z, meta, M); case B.VEIL: return veil(g, x, y, z, meta); case B.SPOOL: return spool(g, x, y, z, meta); case B.SPIRE: return spire(g, x, y, z, meta); case B.DOME: return dome(g, x, y, z, meta);
    case B.REED: return reeds(g, w, x, y, z); case B.LILY: return lily(g, x, y, z); case B.SPIKE: return spike(g, w, x, y, z); case B.VINE: return vineBridge(g, w, x, y, z); case B.FROST: return frost(g, x, y, z); case B.SIGN: return sign(g, x, y, z, meta); case B.STATUE: return statue(g, x, y, z, meta); case B.BERTH: return berth(g, x, y, z); case B.EGG: return egg(g, x, y, z, meta); case B.STALK: return stalk(g, w, x, y, z);
    case B.RUNE: rune(g, x, y, z, meta); break;
  }
  if (id === B.LOG) return log(g, w, x, y, z, meta);
  for (let d = 0; d < 6; d++) {
    if (d !== 2 && d !== 3) { const dn = w.get(x + DIRS[d][0], y - 1, z + DIRS[d][2]); if (OPAQUE[dn] && !OPAQUE[w.get(x + DIRS[d][0], y, z + DIRS[d][2])]) { g.pen(K.SOIL, 0); plate(g, frame(x, y, z, d), -0.01, 1.01, -0.2, 0.03, -0.005, P.dirt[3], 0.45); } }
    const nx = x + DIRS[d][0], ny = y + DIRS[d][1], nz = z + DIRS[d][2], nb = w.get(nx, ny, nz);
    if (OPAQUE[nb] && nb !== B.LOG) continue;
    if (d === 3 && y === 0) continue;
    switch (id) {
      case B.TURF: if (d === 2) turfTop(g, w, x, y, z); else { dirtFace(g, x, y, z, d, true); if (d !== 3) turfSkirt(g, x, y, z, d); } break;
      case B.DIRT: if (d === 2) { g.pen(K.SOIL, 0.02); softTop(g, w, x, y, z, 4, 0.02, (a, b) => mixc(P.dirt[0], P.dirt[2], noise2(a * 2, b * 2, 55))); } else dirtFace(g, x, y, z, d, false); break;
      case B.PATH: if (d === 2) pathTop(g, w, x, y, z); else dirtFace(g, x, y, z, d, false); break;
      case B.SAND: if (d === 2) sandTop(g, w, x, y, z); else sandFace(g, x, y, z, d); break;
      case B.BRICK: case B.MOSSBRICK: if (d === 2 || d === 3) flagTop(g, w, x, y, z, d, id === B.MOSSBRICK ? 1.4 : 0.8); else brickFace(g, w, x, y, z, d, id); break;
      case B.COBBLE: cobbleFace(g, w, x, y, z, d); break;
      case B.PLANK: plankFace(g, w, x, y, z, d); break;
      case B.TIMBER: timberFace(g, w, x, y, z, d); break;
      case B.WINDOW: windowFace(g, w, x, y, z, d); break;
      case B.SNOW: if (d === 2) snowTop(g, w, x, y, z); else snowFace(g, x, y, z, d); break;
      case B.ICE: iceFace(g, w, x, y, z, d); break;
      case B.GLOWCAP: capFace(g, w, x, y, z, d, meta); break;
      case B.RUNE: rockFace(g, w, x, y, z, d, B.SLATE); break;
      default: rockFace(g, w, x, y, z, d, id); if (d === 2 && id === B.ROCK && meta !== 2 && meta !== 1) rockMoss(g, x, y, z);
    }
  }
}
/** little tufts growing on bare rock ledges */
function rockMoss(g: Geo, x: number, y: number, z: number) {
  const m = mossAt(x + 0.5, y + 1, z + 0.5); if (m < 0.3 || y < 8) return;
  R.seed(x, y, z, 450); g.pen(K.BLADE, 0.05); const n = Math.round(m * 26);
  for (let i = 0; i < n; i++) { const px = x + R.n(), pz = z + R.n(), c = grassColor(px, pz); blade(g, px, y + 1.02, pz, R.r(0.07, 0.2), 0.022, R.n() * 6.28, R.r(0.03, 0.1), mulc(c, 0.7), mulc(c, 1.15), 0.4); }
}
