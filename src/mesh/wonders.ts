import { B, OPAQUE, SOLID } from '../world/blocks';
import type { Grid } from '../world/world';
import { Geo, K, RGB, at, frame, hex, mixc, mulc } from './geo';
import { P, R, blade, boulder, bump, flame, frond, nugget, oriented, pillow, plate, softTop, tones, vary } from './shapes';
import { noise2 } from '../core/rng';

/** colours of the five threads (and starlight for anything unaligned) */
export const THREAD: RGB[] = [hex(0x8fe6f5), hex(0xff8a3c), hex(0x4fb4ff), hex(0xe6fff2), hex(0x8df05a), hex(0xc69bff), hex(0xffd27a)];
const ring = (n: number, f: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * Math.PI * 2, i); };

/* ------------------------------------------------------------------ cold things */
const SNOW: RGB[] = [hex(0xe4ecf4), hex(0xd6e2ee), hex(0xf2f6fa)];
const snowCol = (a: number, b: number): RGB => mulc(mixc(SNOW[1], SNOW[2], noise2(a * 0.7, b * 0.7, 81)), 0.94 + noise2(a * 5, b * 5, 82) * 0.09);
export function snowTop(g: Geo, w: Grid, x: number, y: number, z: number) { g.pen(K.SOIL, 0.35); softTop(g, w, x, y, z, 5, -0.03, snowCol, 0.12); R.seed(x, y, z, 83); if (R.n() < 0.1) { g.pen(K.STONE, 0.1); nugget(g, [x + R.n(), y + 1.02, z + R.n()], R.r(0.04, 0.09), R.pick(P.rock), R); } }
export function snowFace(g: Geo, x: number, y: number, z: number, d: number) {
  const f = frame(x, y, z, d); R.seed(x, y, z, d + 84); g.pen(K.SOIL, 0.3); plate(g, f, 0, 1, 0, 1, 0, P.dirt[1], 0.8); let u = -0.03; const n = 3;
  for (let i = 0; i < n; i++) { const u1 = i === n - 1 ? 1.03 : (i + 1) / n + R.j(0.08); pillow(g, f, u, u1, R.r(0.02, 0.38), 1.02, R.r(0.07, 0.15), 0.11, vary(R.pick(SNOW), R, 0.03), 0.86); u = u1; }
  for (let i = 0; i < 3; i++) if (d !== 3) pillow(g, f, i / 3, (i + 1) / 3, 0, 0.4, 0.03, 0.05, vary(R.pick(P.dirt), R, 0.1), 0.7);
}
export function iceFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number) {
  const f = frame(x, y, z, d); R.seed(x, y, z, d + 85); g.pen(K.STONE, 0.95); if (d === 2) { plate(g, f, 0, 1, 0, 1, -0.06, hex(0x5f9ab4), 1); for (let i = 0; i < 3; i++) { const a = R.n(), b = R.n(), t = R.n() * 3.1, l = R.r(0.15, 0.45); const p = at(f, a, b, -0.055), dx = Math.cos(t) * l, dz = Math.sin(t) * l, q = 0.012; g.quad([p[0] - dx, p[1], p[2] - dz], [p[0] - dz * q * 3, p[1], p[2] + dx * q * 3], [p[0] + dx, p[1], p[2] + dz], [p[0] + dz * q * 3, p[1], p[2] - dx * q * 3], hex(0xc8e6f0)); } return; }
  pillow(g, f, 0.01, 0.99, 0.01, 0.94, 0.03, 0.12, vary(hex(0x7fb4c8), R, 0.08), 0.8);
}
export function frost(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 86); g.pen(K.CRYSTAL, 0.9, 0.3); const c = hex(0xbfeaff); g.box(x + 0.5, y + 0.9, z + 0.5, 0.5, 0.09, 0.5, 0.04, mixc(c, hex(0x7fc4e6), R.n() * 0.6), 0.75);
  for (let i = 0; i < 9; i++) { const a = R.n() * 6.28, q = R.r(0.2, 0.5), px = x + 0.5 + Math.cos(a) * q, pz = z + 0.5 + Math.sin(a) * q, h = R.r(0.05, 0.16), s = R.r(0.02, 0.045); g.tri([px - s, y + 0.97, pz], [px + s * 0.5, y + 0.97, pz + s], [px + R.j(0.04), y + 0.97 + h, pz], c); g.tri([px + s * 0.5, y + 0.97, pz + s], [px + s, y + 0.97, pz - s], [px + R.j(0.04), y + 0.97 + h, pz], c, 0.9); g.tri([px + s, y + 0.97, pz - s], [px - s, y + 0.97, pz], [px + R.j(0.04), y + 0.97 + h, pz], c, 0.8); }
}

/* ------------------------------------------------------------------ growing wonders */
const CAPS: RGB[] = [hex(0xb23a3f), hex(0x7a4fa8), hex(0x2f8f98), hex(0xc98a3a)];
export function capFace(g: Geo, w: Grid, x: number, y: number, z: number, d: number, meta: number) {
  const f = frame(x, y, z, d); R.seed(x, y, z, d + 90); const c = CAPS[meta & 3];
  if (d === 3) { g.pen(K.SKIN, 0.1); plate(g, f, 0, 1, 0, 1, 0, hex(0xe8d6b0), 0.95); for (let i = 0; i < 6; i++) pillow(g, f, i / 6 + 0.02, (i + 1) / 6 - 0.02, 0, 1, 0.05, 0.05, hex(0xf2e4c4), 0.7); return; }
  g.pen(K.SKIN, 0.55); const nb = (a: number, b: number) => w.get(x + f.u[0] * a + f.v[0] * b, y + f.v[1] * b, z + f.u[2] * a + f.v[2] * b) === B.GLOWCAP; const e = [nb(-1, 0) ? 0 : -0.06, nb(1, 0) ? 1 : 1.06, nb(0, -1) ? 0 : -0.04, nb(0, 1) ? 1 : 1.05];
  pillow(g, f, e[0], e[1], e[2], e[3], 0.16, 0.24, vary(c, R, 0.06), 0.72);
  for (let i = 0; i < 2; i++) if (R.n() < 0.75) { const p = at(f, R.r(0.22, 0.78), R.r(0.22, 0.78), 0.15), s = R.r(0.07, 0.15); g.pen(K.SKIN, 0.2, 0); g.ball(p[0], p[1], p[2], s, f.n[1] ? 0.05 : s, f.n[1] ? s : s, hex(0xf6ead0), 7, 4); }
}
export function stalk(g: Geo, w: Grid, x: number, y: number, z: number) {
  R.seed(x, 0, z, 91); g.pen(K.SKIN, 0.1); const lo = w.get(x, y - 1, z) !== B.STALK, hi = w.get(x, y + 1, z) !== B.STALK; const r = 0.3; g.lathe(x + 0.5, y, z + 0.5, [[lo ? r * 1.5 : r, -0.03, 0.6], [r * (lo ? 1.1 : 1), 0.35, 0.95], [r * 0.96, 0.7, 1], [hi ? r * 1.25 : r, 1.01, hi ? 0.8 : 1]], 9, vary(hex(0xe6d8b6), R, 0.05));
  if (hi) g.lathe(x + 0.5, y + 0.6, z + 0.5, [[r * 1.02, 0], [r * 1.9, -0.1, 0.8], [r * 1.85, -0.06, 1], [r * 1.0, 0.12, 0.9]], 10, hex(0xf0e4c6), 1, 0, false);
}
export function reeds(g: Geo, w: Grid, x: number, y: number, z: number) {
  R.seed(x, y, z, 92); const wet = !SOLID[w.get(x, y - 1, z)], y0 = wet ? y - 0.5 : y; g.pen(K.BLADE, 0.05); for (let i = 0; i < 13; i++) { const px = x + R.r(0.05, 0.95), pz = z + R.r(0.05, 0.95), h = R.r(0.8, 1.7), a = R.n() * 6.28; blade(g, px, y0, pz, h, 0.028, a, R.r(0.05, 0.3), hex(0x4c5a2c), mixc(hex(0x9aa04c), hex(0xc8b464), R.n()), 0.8); }
  for (let i = 0; i < 3; i++) { const px = x + R.r(0.15, 0.85), pz = z + R.r(0.15, 0.85), h = R.r(1.2, 1.7); g.pen(K.BLADE, 0.05); blade(g, px, y0, pz, h, 0.014, 0, 0.02, hex(0x6a7436), hex(0x8a8a44), 0.25); g.pen(K.LEAF, 0.05, 0, 0.25); g.ball(px, y0 + h, pz, 0.04, 0.13, 0.04, hex(0x6b4226), 6, 5); g.sway = 0; }
}
export function lily(g: Geo, x: number, y: number, z: number) {
  R.seed(x, y, z, 93); for (let i = 0; i < 4; i++) { const cx = x + R.r(0.2, 0.8), cz = z + R.r(0.2, 0.8), r = R.r(0.14, 0.28), a0 = R.n() * 6.28, c = mixc(hex(0x4f7a3c), hex(0x7fa04a), R.n()), Y = y - 0.1 + i * 0.012; g.pen(K.LEAF, 0.3); const m = g.v(cx, Y, cz, 0, 1, 0, c, 0.8), rr: number[] = []; for (let k = 0; k <= 9; k++) { const a = a0 + (k / 9) * 5.7; rr.push(g.v(cx + Math.cos(a) * r, Y + 0.02, cz + Math.sin(a) * r, Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3, c, 1.1)); } for (let k = 0; k < 9; k++) g.t(m, rr[k + 1], rr[k]); if (i === 0 && R.n() < 0.6) { g.pen(K.LEAF, 0.1); ring(8, (a, k) => { const q = k & 1 ? 0.13 : 0.09, h = k & 1 ? 0.07 : 0.15; frond(g, cx, Y + 0.03, cz, a, q, h, 0.045, hex(0xf6c4d2), hex(0xfff4f4), 0, 2); }); g.ball(cx, Y + 0.08, cz, 0.035, 0.04, 0.035, hex(0xf0c040), 6, 4); } }
}
export function spike(g: Geo, w: Grid, x: number, y: number, z: number) {
  R.seed(x, 0, z, 94); const hi = w.get(x, y + 1, z) !== B.SPIKE, r = 0.31; const c = hex(0x6f8f4c); g.pen(K.SKIN, 0.2); const prof = hi ? [[r, -0.02, 0.8], [r * 1.05, 0.4, 1], [r * 0.95, 0.75, 1], [r * 0.6, 0.97, 1.05], [0.02, 1.05, 1.05]] : [[r, -0.02, 0.8], [r * 1.05, 0.5, 1], [r, 1.02, 0.95]];
  const rows: number[][] = []; const seg = 16; for (const p of prof) { const row: number[] = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.283, k = i & 1 ? 0.84 : 1.06; row.push(g.v(x + 0.5 + Math.cos(a) * p[0] * k, y + p[1], z + 0.5 + Math.sin(a) * p[0] * k, Math.cos(a), 0.2, Math.sin(a), c, p[2] * (i & 1 ? 0.7 : 1.1))); } rows.push(row); } for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; g.q(rows[j][i], rows[j + 1][i], rows[j + 1][k], rows[j][k]); }
  g.pen(K.BLADE, 0.1); for (let i = 0; i < 22; i++) { const a = (Math.floor(R.n() * 8) / 8) * 6.283, h = R.r(0.05, 0.9), q = r * 1.06; g.tri([x + 0.5 + Math.cos(a) * q, y + h, z + 0.5 + Math.sin(a) * q], [x + 0.5 + Math.cos(a + 0.05) * q, y + h + 0.02, z + 0.5 + Math.sin(a + 0.05) * q], [x + 0.5 + Math.cos(a) * (q + 0.1), y + h + 0.04, z + 0.5 + Math.sin(a) * (q + 0.1)], hex(0xf0e6c0)); }
  if (hi) for (let i = 0; i < 4; i++) { const a = R.n() * 6.28, q = R.r(0.06, 0.2); g.pen(K.SKIN, 0.5); g.ball(x + 0.5 + Math.cos(a) * q, y + 1.02, z + 0.5 + Math.sin(a) * q, 0.075, 0.095, 0.075, i & 1 ? hex(0xc8385a) : hex(0xe0633c), 7, 5); }
}
export function vineBridge(g: Geo, w: Grid, x: number, y: number, z: number) {
  R.seed(x, y, z, 95); g.pen(K.WOOD, 0.05); for (let i = 0; i < 5; i++) { const t = (i + 0.5) / 5; g.box(x + 0.5, y + 0.86 + (i & 1) * 0.03, z + t, 0.53, 0.045, 0.07, 0.03, vary(hex(0x7a6a34), R, 0.15)); g.box(x + t, y + 0.88 + (1 - (i & 1)) * 0.03, z + 0.5, 0.07, 0.04, 0.53, 0.03, vary(hex(0x6a7a38), R, 0.15)); }
  for (let i = 0; i < 9; i++) frond(g, x + R.n(), y + 0.94, z + R.n(), R.n() * 6.28, R.r(0.14, 0.3), R.r(0.03, 0.12), 0.05, P.leaf[1], P.leaf[3], 0.2, 2); g.pen(K.LEAF, 0.05); for (let i = 0; i < 2; i++) if (R.n() < 0.5) g.ball(x + R.n(), y + 1, z + R.n(), 0.04, 0.03, 0.04, hex(0xf2e6c8), 6, 4);
}

/* ------------------------------------------------------------------ magic things */
export function seam(g: Geo, x: number, y: number, z: number, meta: number) {
  const a = ((meta & 3) / 4) * Math.PI, dx = Math.cos(a), dz = Math.sin(a), cx = x + 0.5, cz = z + 0.5, L = meta & 1 ? 0.62 : 0.46, c = THREAD[0]; const n = 6, seg = 5; g.pen(K.CRYSTAL, 0.4, 1); const rows: number[][] = [];
  for (let j = 0; j <= n; j++) { const t = j / n - 0.5, h = y + 0.03 + bump(cx + dx * t, cz + dz * t) + Math.cos(t * Math.PI) * 0.1, r = 0.062 * Math.sqrt(Math.max(0.05, Math.cos(t * 2.9))), row: number[] = []; for (let i = 0; i < seg; i++) { const q = (i / seg) * 6.283, u = Math.cos(q), v = Math.sin(q); row.push(g.v(cx + dx * t * 2 * L - dz * u * r, h + v * r, cz + dz * t * 2 * L + dx * u * r, -dz * u, v, dx * u, c)); } rows.push(row); }
  for (let j = 0; j < n; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; g.q(rows[j][i], rows[j + 1][i], rows[j + 1][k], rows[j][k]); }
}
export function rune(g: Geo, x: number, y: number, z: number, meta: number) {
  R.seed(x, y, z, 96); const c = THREAD[meta % THREAD.length], sets = [[[-0.2, 0.2, 0, 0.75], [0, 0.75, 0.2, 0.2], [-0.12, 0.42, 0.12, 0.42]], [[-0.18, 0.75, 0.18, 0.5], [0.18, 0.5, -0.18, 0.3], [0, 0.15, 0, 0.8]], [[-0.2, 0.7, 0.2, 0.7], [0, 0.7, 0, 0.18], [-0.15, 0.4, 0.15, 0.2]]];
  g.pen(K.CRYSTAL, 0.4, 1); for (let d = 0; d < 6; d++) { if (d === 2 || d === 3) continue; const f = frame(x, y, z, d); for (const s of sets[(meta + d + y) % 3]) { const dx = s[2] - s[0], dy = s[3] - s[1], l = Math.hypot(dx, dy) || 1, px = (-dy / l) * 0.032, py = (dx / l) * 0.032, e = 0.235; g.quad(at(f, 0.5 + s[0] + px, s[1] + py, e), at(f, 0.5 + s[0] - px, s[1] - py, e), at(f, 0.5 + s[2] - px, s[3] - py, e), at(f, 0.5 + s[2] + px, s[3] + py, e), c); } }
}
/** thin shimmering film inside a needle's eye; meta 1 turns it to face along x */
export function veil(g: Geo, x: number, y: number, z: number, meta: number) {
  g.pen(K.CRYSTAL, 0.6, 1); const N = 3, c0 = hex(0x7f7cff), c1 = hex(0xc6f4ff); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = (a: number, b: number) => { const h = 0.5 + Math.sin((x + z + a) * 2.1 + (y + b) * 1.7) * 0.07; return meta & 1 ? [x + h, y + b, z + a] : [x + a, y + b, z + h]; }; const u = i / N, v = j / N, s = 1 / N, c = mixc(c0, c1, noise2((x + z + u) * 1.7, (y + v) * 1.7, 97)); g.quad(q(u, v), q(u + s, v), q(u + s, v + s), q(u, v + s), c); g.quad(q(u, v + s), q(u + s, v + s), q(u + s, v), q(u, v), c); }
}
export function spool(g: Geo, x: number, y: number, z: number, meta: number) {
  const cx = x + 0.5, cz = z + 0.5, c = THREAD[meta % THREAD.length]; R.seed(x, y, z, 98); g.pen(K.WOOD, 0.35); const wood = hex(0x9a6a3c);
  g.lathe(cx, y, cz, [[0.62, 0, 0.7], [0.66, 0.05], [0.66, 0.14], [0.5, 0.24], [0.4, 0.27]], 16, wood); g.lathe(cx, y + 1.45, cz, [[0.4, 0, 0.7], [0.5, 0.05, 0.8], [0.66, 0.14], [0.66, 0.24], [0.58, 0.28], [0.16, 0.28], [0.13, 0.2, 0.5]], 16, wood);
  g.pen(K.CRYSTAL, 0.5, 0.8); const rows = 12; for (let i = 0; i < rows; i++) { const t = i / rows, r = 0.42 + Math.sin(t * Math.PI) * 0.08; g.lathe(cx, y + 0.26 + t * 1.2, cz, [[r - 0.03, 0, 0.7], [r + 0.03, 0.05, 1], [r - 0.03, 0.1, 0.7]], 14, mulc(c, i & 1 ? 1 : 0.86), 1, 0, false); }
  g.pen(K.METAL, 0.8); g.lathe(cx, y + 1.7, cz, [[0.03, 0], [0.035, 0.7], [0.05, 0.78], [0.03, 0.95], [0.005, 1.05]], 7, hex(0xdfe4ea));
}

/* ------------------------------------------------------------------ roofs that are not made of blocks */
/** the tall hats of towers: an anchor cell draws the whole cone, plain CORE cells inside keep it solid.
 *  meta: bits 0-2 colour, 3-4 radius, 5-7 height */
export const spireSize = (m: number) => ({ r: 1.55 + ((m >> 3) & 3) * 1, h: 3 + (m >> 5) * 1.6 });
export function spire(g: Geo, x: number, y: number, z: number, meta: number) {
  const { r, h } = spireSize(meta), T = tones(meta & 7), cx = x + 0.5, cz = z + 0.5; R.seed(x, y, z, 99); const rows = Math.round(h * 3.4), prof = (t: number) => (r + 0.32) * Math.pow(1 - t, 1.12) * (1 + 0.24 * Math.max(0, 0.16 - t) * 6) + 0.03, lean = (t: number) => Math.pow(t, 2.4) * 0.16;
  g.pen(K.TILE, 0.28);
  for (let j = 0; j < rows; j++) {
    const t0 = j / rows, t1 = Math.min(1, (j + 1.35) / rows), r0 = prof(t0) + 0.05, r1 = prof(t1), n = Math.max(6, Math.round((r0 * 6.283) / 0.27)), y0 = y + t0 * h - 0.02, y1 = y + t1 * h, l0 = lean(t0), l1 = lean(t1), off = (j & 1) * 0.5;
    for (let i = 0; i < n; i++) { const a = ((i + off) / n) * 6.283, b = ((i + 1 + off) / n) * 6.283, m = (a + b) / 2, c = vary(R.pick(T), R, 0.14), A = [Math.cos(a), Math.sin(a)], M = [Math.cos(m), Math.sin(m)], E = [Math.cos(b), Math.sin(b)], s = 0.5, bz = 0.035;
      const p = (q: number[], rr: number, yy: number, l: number, k: number) => g.v(cx + l + q[0] * rr, yy, cz + l * 0.6 + q[1] * rr, q[0], s, q[1], c, k); const v0 = p(A, r0, y0, l0, 1.05), v1 = p(M, r0 + bz, y0 - 0.02, l0, 1.12), v2 = p(E, r0, y0, l0, 1.05), v3 = p(A, r1, y1, l1, 0.7), v4 = p(M, r1 + bz * 0.6, y1, l1, 0.74), v5 = p(E, r1, y1, l1, 0.7); g.q(v0, v3, v4, v1); g.q(v1, v4, v5, v2); const u0 = p(A, r0 - 0.08, y0 - 0.02, l0, 0.4), u2 = p(E, r0 - 0.08, y0 - 0.02, l0, 0.4); g.q(u0, v0, v1, u2); g.t(v1, v2, u2); }
  }
  g.pen(K.WOOD, 0.05); g.lathe(cx, y - 0.05, cz, [[0.02, 0.03, 0.5], [prof(0), 0, 0.5]], 14, P.beam[1], 1, 0, false); // eave shadow
  g.pen(K.METAL, 0.8); const L = lean(1); g.lathe(cx + L, y + h - 0.12, cz + L * 0.6, [[0.1, 0], [0.07, 0.1], [0.16, 0.24], [0.16, 0.32], [0.05, 0.42], [0.03, 0.85], [0.004, 1.05]], 8, P.brass);
}
/** meta: bit 0 blue rather than gold, 1-2 radius, 3 onion shape */
export const domeSize = (m: number) => ({ r: 1.6 + ((m >> 1) & 3) * 1 + (m & 16 ? 4 : 0), onion: (m & 8) !== 0 });
export function dome(g: Geo, x: number, y: number, z: number, meta: number) {
  const { r, onion } = domeSize(meta), cx = x + 0.5, cz = z + 0.5, T = tones(meta & 1 ? 7 : 5), seg = 20; R.seed(x, y, z, 100); g.pen(K.METAL, 0.62); const prof: number[][] = [], N = 9, H = onion ? r * 1.75 : r * 1.02;
  for (let i = 0; i <= N; i++) { const t = i / N; prof.push(onion ? [(r + 0.15) * (Math.sin(Math.min(1, t * 1.15 + 0.42) * Math.PI * 0.86 + 0.3) * 1.1 * (1 - t ** 3) + 0.02), t * H] : [(r + 0.15) * Math.cos((t * Math.PI) / 2) + 0.02, Math.sin((t * Math.PI) / 2) * H]); }
  const rows: number[][] = []; prof.forEach((p, j) => { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(N, j + 1)], ny = a[0] - b[0], nr = b[1] - a[1], row: number[] = []; for (let i = 0; i < seg * 2; i++) { const t = (i / (seg * 2)) * 6.283, k = i & 1 ? 1.025 : 0.985; row.push(g.v(cx + Math.cos(t) * p[0] * k, y + p[1], cz + Math.sin(t) * p[0] * k, Math.cos(t) * nr, ny + 0.05, Math.sin(t) * nr, T[(i >> 1) % 3], i & 1 ? 1.12 : 0.82)); } rows.push(row); });
  for (let j = 0; j < N; j++) for (let i = 0; i < seg * 2; i++) { const k = (i + 1) % (seg * 2); g.q(rows[j][i], rows[j + 1][i], rows[j + 1][k], rows[j][k]); }
  g.pen(K.STONE, 0.2); g.lathe(cx, y - 0.02, cz, [[r + 0.3, 0, 0.7], [r + 0.34, 0.1], [r + 0.2, 0.22]], 24, hex(0xe9d7b2), 1, 0, false); g.pen(K.METAL, 0.85); g.lathe(cx, y + H - 0.08, cz, [[0.14, 0], [0.06, 0.12], [0.17, 0.3], [0.17, 0.4], [0.04, 0.52], [0.02, 1], [0.004, 1.15]], 9, P.brass);
}

/* ------------------------------------------------------------------ furniture of the wide world */
export function chest(g: Geo, x: number, y: number, z: number, meta: number, M: any) {
  oriented(g, x, y, z, meta & 3, () => { R.seed(x, y, z, 101); const open = (meta & 4) !== 0; g.pen(K.WOOD, 0.2); for (let i = 0; i < 4; i++) g.box(-0.27 + i * 0.18, 0.2, 0, 0.088, 0.2, 0.26, 0.02, vary(P.wood[i & 3], R)); g.pen(K.METAL, 0.7); for (const s of [-0.3, 0.3]) g.box(s, 0.21, 0, 0.04, 0.215, 0.275, 0.012, P.brass);
    if (!open) { g.pen(K.WOOD, 0.2); for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI, q = Math.cos(a) * 0.2, h = Math.sin(a) * 0.17; g.box(0, 0.42 + h, q, 0.35, 0.045, 0.07, 0.02, vary(P.wood[i & 3], R)); } g.pen(K.METAL, 0.8); for (const s of [-0.3, 0.3]) for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI; g.box(s, 0.425 + Math.sin(a) * 0.18, Math.cos(a) * 0.21, 0.042, 0.05, 0.075, 0.015, P.brass); } g.box(0, 0.42, 0.275, 0.06, 0.08, 0.02, 0.012, P.brass); }
    else { g.pen(K.WOOD, 0.2); for (let i = 0; i < 4; i++) g.box(0, 0.45 + i * 0.1, -0.28 - Math.sin(i) * 0.05, 0.35, 0.05, 0.04, 0.015, vary(P.wood[i & 3], R)); g.pen(K.SOIL, 0); g.box(0, 0.36, 0, 0.31, 0.02, 0.21, 0.01, hex(0x1a1210)); } }, M);
}
export function sign(g: Geo, x: number, y: number, z: number, meta: number) {
  R.seed(x, y, z, 102); const cx = x + 0.5, cz = z + 0.5; g.pen(K.WOOD, 0.15); g.box(cx, y + 0.8, cz, 0.06, 0.82, 0.06, 0.02, P.beam[2]); g.pen(K.STONE, 0.1); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; boulder(g, cx + Math.cos(a) * 0.14, y + 0.04, cz + Math.sin(a) * 0.14, 0.09, 0.08, 0.08, vary(P.rock[i], R), R, 0.4, 5); }
  const n = 2 + (meta & 1); for (let i = 0; i < n; i++) { const a = i * 2.2 + (meta >> 1) * 0.785, h = y + 1.42 - i * 0.26, ux = Math.cos(a), uz = Math.sin(a), c = vary(P.wood[i & 3], R, 0.1), w = 0.095, t = 0.025; const p = (u: number, v: number, s: number) => [cx + ux * u - uz * s, h + v, cz + uz * u + ux * s]; g.pen(K.WOOD, 0.12); for (const s of [1, -1]) { const q = [p(-0.12, -w, s * t), p(0.5, -w, s * t), p(0.64, 0, s * t), p(0.5, w, s * t), p(-0.12, w, s * t)]; if (s > 0) { g.quad(q[4], q[3], q[1], q[0], c); g.tri(q[3], q[2], q[1], c); } else { g.quad(q[0], q[1], q[3], q[4], c, 0.9); g.tri(q[1], q[2], q[3], c, 0.9); } } g.quad(p(-0.12, w, t), p(-0.12, w, -t), p(0.5, w, -t), p(0.5, w, t), c, 1.2); }
  g.pen(K.METAL, 0.5); g.ball(cx, y + 1.66, cz, 0.075, 0.05, 0.075, P.brass, 7, 4);
}
export function statue(g: Geo, x: number, y: number, z: number, meta: number) {
  const cx = x + 0.5, cz = z + 0.5, s = P.stone[2], m = P.verd; R.seed(x, y, z, 103); g.pen(K.STONE, 0.15);
  if (meta === 3) { // fountain: two bowls and falling thread of water
    g.lathe(cx, y, cz, [[0.3, 0, 0.7], [0.2, 0.2], [0.16, 0.9], [0.3, 1.0]], 12, s); g.lathe(cx, y + 0.95, cz, [[0.2, 0, 0.6], [0.85, 0.25], [0.95, 0.38], [0.86, 0.4], [0.8, 0.33, 0.7]], 18, s, 1, 0, false); g.lathe(cx, y + 1.25, cz, [[0.13, 0], [0.1, 0.6], [0.2, 0.68]], 10, s); g.lathe(cx, y + 1.9, cz, [[0.12, 0, 0.6], [0.44, 0.15], [0.5, 0.24], [0.42, 0.25]], 14, s, 1, 0, false); g.pen(K.CRYSTAL, 0.8, 0.3); g.lathe(cx, y + 1.29, cz, [[0.82, 0], [0.01, 0.02]], 16, hex(0x86c8d8)); g.lathe(cx, y + 2.12, cz, [[0.43, 0], [0.05, 0.03], [0.05, 0.4], [0.01, 0.46]], 12, hex(0xa6e0ec));
    ring(10, (a) => { const q = [0.48, 0.72, 0.8], hh = [2.12, 1.85, 1.3]; for (let i = 0; i < 2; i++) { const w = 0.05, A = [cx + Math.cos(a) * q[i], y + hh[i], cz + Math.sin(a) * q[i]], Bb = [cx + Math.cos(a) * q[i + 1], y + hh[i + 1], cz + Math.sin(a) * q[i + 1]], px = -Math.sin(a) * w, pz = Math.cos(a) * w; g.quad([A[0] - px, A[1], A[2] - pz], [Bb[0] - px, Bb[1], Bb[2] - pz], [Bb[0] + px, Bb[1], Bb[2] + pz], [A[0] + px, A[1], A[2] + pz], hex(0xa6e0ec)); } }); return; }
  g.box(cx, y + 0.2, cz, 0.72, 0.22, 0.72, 0.05, s, 0.9); g.box(cx, y + 0.72, cz, 0.55, 0.34, 0.55, 0.05, s); g.box(cx, y + 1.1, cz, 0.64, 0.08, 0.64, 0.04, s);
  if (meta === 1) { // a dragon curled about a needle
    g.pen(K.METAL, 0.35); const n = 26; let q: number[] | null = null; for (let i = 0; i < n; i++) { const t = i / n, a = t * 11, r = 0.46 - t * 0.2, p = [cx + Math.cos(a) * r, y + 1.28 + t * 1.75, cz + Math.sin(a) * r], k = 0.05 + Math.sin(t * Math.PI) * 0.12; g.ball(p[0], p[1], p[2], k * 1.3, k, k * 1.3, mulc(m, 0.85 + (i & 1) * 0.2), 7, 5); q = p; } g.ball(q![0], q![1] + 0.1, q![2] + 0.12, 0.13, 0.1, 0.22, m, 8, 6); for (const u of [-1, 1]) g.tri([cx + u * 0.2, y + 2.2, cz], [cx + u * 1.05, y + 2.9, cz - 0.1], [cx + u * 0.3, y + 2.75, cz], m, 0.8, 1.1, 1); g.pen(K.METAL, 0.9); g.lathe(cx, y + 1.15, cz, [[0.06, 0], [0.07, 2.2], [0.004, 2.7]], 8, hex(0xd8dde2)); return; }
  if (meta === 2) { g.pen(K.STONE, 0.2); g.lathe(cx, y + 1.15, cz, [[0.42, 0, 0.8], [0.3, 2.6, 1], [0.02, 3.1, 1.1]], 4, s, 1, 0.785); g.pen(K.CRYSTAL, 0.6, 1); g.ball(cx, y + 4.45, cz, 0.13, 0.2, 0.13, THREAD[6], 6, 4); return; }
  // the first weaver, needle held high
  g.pen(K.METAL, 0.3); g.lathe(cx, y + 1.15, cz, [[0.42, 0, 0.7], [0.36, 0.3], [0.26, 0.8], [0.27, 1.05], [0.14, 1.2], [0.1, 1.26]], 12, m); g.ball(cx, y + 2.55, cz, 0.17, 0.19, 0.17, m, 10, 8); g.lathe(cx, y + 2.62, cz, [[0.24, 0], [0.16, 0.1], [0.05, 0.36], [0.01, 0.42]], 10, m); for (const u of [-1, 1]) for (let i = 0; i < 5; i++) { const t = i / 4; g.ball(cx + u * (0.24 + t * 0.2), y + 2.18 + (u > 0 ? t * 0.55 : -t * 0.34), cz + 0.05 + t * 0.12, 0.075, 0.075, 0.075, m, 6, 5); } g.pen(K.METAL, 0.9); g.lathe(cx + 0.45, y + 2.1, cz + 0.18, [[0.02, 0], [0.035, 0.7], [0.05, 1.15], [0.01, 1.35]], 7, hex(0xe8c878));
}
/** speckled, warm, and taller than you are */
export function egg(g: Geo, x: number, y: number, z: number, meta: number) {
  const cx = x + 0.5, cz = z + 0.5, C = [hex(0xc8694a), hex(0x7fb0c8), hex(0x86a05a), hex(0xe0c27a), hex(0x8a72b8)][meta % 5]; R.seed(x, y, z, 105); g.pen(K.CRYSTAL, 0.55, 0.12); const prof: number[][] = [], n = 11; for (let i = 0; i <= n; i++) { const t = i / n, a = t * Math.PI; prof.push([Math.max(0.004, Math.sin(a) * 0.47 * (1 - 0.22 * t)), (1 - Math.cos(a)) * 0.62, 0.62 + t * 0.6]); } g.lathe(cx, y - 0.04, cz, prof, 16, C, 1, R.n());
  g.pen(K.STONE, 0.3); for (let i = 0; i < 26; i++) { const a = R.n() * 6.283, t = R.r(0.18, 0.86), p = t * Math.PI, q = Math.sin(p) * 0.47 * (1 - 0.22 * t), s = R.r(0.025, 0.07); g.ball(cx + Math.cos(a) * q, y - 0.04 + (1 - Math.cos(p)) * 0.62, cz + Math.sin(a) * q, s, s, s, mulc(C, R.n() < 0.3 ? 1.5 : 0.45), 6, 4); }
}
export function berth(g: Geo, x: number, y: number, z: number) {
  const cx = x + 0.5, cz = z + 0.5; R.seed(x, y, z, 104); g.pen(K.WOOD, 0.15); g.lathe(cx, y, cz, [[0.16, 0, 0.7], [0.13, 0.1], [0.12, 1.2], [0.16, 1.26], [0.15, 1.4], [0.04, 1.46]], 9, P.beam[2]); g.pen(K.CLOTH, 0.05); for (let i = 0; i < 4; i++) g.lathe(cx, y + 0.72 + i * 0.075, cz, [[0.13, 0, 0.7], [0.18, 0.035], [0.13, 0.075, 0.8]], 10, hex(0xd8c49a), 1, 0, false); g.sway = 0.3; g.tri([cx + 0.1, y + 1.3, cz], [cx + 0.62, y + 1.18, cz + 0.05], [cx + 0.1, y + 1.02, cz], hex(0x3f78a8)); g.tri([cx + 0.1, y + 1.02, cz], [cx + 0.62, y + 1.18, cz + 0.05], [cx + 0.1, y + 1.3, cz], hex(0x3f78a8)); g.sway = 0;
}
void flame; void OPAQUE;
