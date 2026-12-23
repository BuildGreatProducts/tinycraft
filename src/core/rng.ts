/** Deterministic hashing / noise helpers. Everything in the world is reproducible from coordinates. */
export function hash3(x: number, y: number, z: number, s = 0): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 0x5bd1e995) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
}
export const h01 = (x: number, y: number, z: number, s = 0) => hash3(x, y, z, s) / 4294967296;

/** Small mutable RNG (mulberry32). */
export class Rng {
  s = 1;
  constructor(seed = 1) { this.s = seed >>> 0; }
  seed(x: number, y = 0, z = 0, k = 0) { this.s = hash3(x, y, z, k); return this; }
  n(): number {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** symmetric -a..a */
  j(a: number) { return (this.n() * 2 - 1) * a; }
  r(a: number, b: number) { return a + (b - a) * this.n(); }
  i(n: number) { return Math.floor(this.n() * n); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.n() * a.length)]; }
}

const sm = (t: number) => t * t * (3 - 2 * t);
export function noise2(x: number, z: number, s = 0): number {
  const xi = Math.floor(x), zi = Math.floor(z), u = sm(x - xi), v = sm(z - zi);
  const a = h01(xi, 0, zi, s), b = h01(xi + 1, 0, zi, s), c = h01(xi, 0, zi + 1, s), d = h01(xi + 1, 0, zi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function noise3(x: number, y: number, z: number, s = 0): number {
  const yi = Math.floor(y), w = sm(y - yi);
  return noise2(x + yi * 31.7, z - yi * 17.3, s) * (1 - w) + noise2(x + (yi + 1) * 31.7, z - (yi + 1) * 17.3, s) * w;
}
/** Properly lattice-aligned 3D value noise (continuous in every axis). */
export function vnoise3(x: number, y: number, z: number, s = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = sm(x - xi), v = sm(y - yi), w = sm(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const p = (i: number, j: number, k: number) => h01(xi + i, yi + j, zi + k, s);
  return l(
    l(l(p(0, 0, 0), p(1, 0, 0), u), l(p(0, 1, 0), p(1, 1, 0), u), v),
    l(l(p(0, 0, 1), p(1, 0, 1), u), l(p(0, 1, 1), p(1, 1, 1), u), v), w);
}
export function fbm2(x: number, z: number, oct = 4, s = 0): number {
  let a = 0, amp = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { a += noise2(x, z, s + i * 17) * amp; n += amp; amp *= 0.5; x = x * 2.03 + 11.3; z = z * 2.03 - 7.1; }
  return a / n;
}
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** frame-rate independent damping factor */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
