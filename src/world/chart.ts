import { Biome, G, WATER, nearest, spot } from './atlas';
import { h01, noise2, fbm2 } from '../core/rng';

/** The paper map: 64×64 pixels for every 192 blocks, inked with hills, water, roads and seams. */
export const MP = 64, MS = 3;
const INK: Record<Biome, number[]> = { meadow: [176, 176, 112], forest: [128, 148, 98], snow: [222, 224, 222], steppe: [222, 192, 126], fen: [152, 148, 172], lake: [214, 186, 168], isle: [178, 172, 122] };
export function mapPixels(mx: number, mz: number): Uint8ClampedArray {
  const o = new Uint8ClampedArray(MP * MP * 4), N = MP + 1, h = new Float32Array(N * N), D = new Float32Array(N * N), bio: Biome[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const s = spot((mx * MP + i - 1) * MS, (mz * MP + j - 1) * MS); h[j * N + i] = s.h; D[j * N + i] = s.d; bio.push(s.b); }
  for (let j = 0; j < MP; j++) for (let i = 0; i < MP; i++) {
    const q = (j + 1) * N + i + 1, x = (mx * MP + i) * MS, z = (mz * MP + j) * MS, t = h[q], k = (j * MP + i) * 4; const paper = 0.93 + noise2(x * 0.2, z * 0.2, 3) * 0.05 + noise2(x * 0.04, z * 0.04, 4) * 0.08; let c: number[];
    if (t < 0) { const e = Math.min(1, -D[q] / 26), wv = Math.sin((x + z) * 0.09 + noise2(x * 0.03, z * 0.03, 5) * 9) > 0.93 && e > 0.5 ? 10 : 0; c = [86 + 32 * (1 - e) + wv, 108 + 26 * (1 - e) + wv, 122 + 14 * (1 - e) + wv]; if (D[q] > -4) c = [78, 62, 52]; }
    else if (t < WATER) c = [104, 142, 148]; else { c = [...INK[bio[q]]]; const s = 1 + Math.max(-0.4, Math.min(0.35, (h[q] - h[q - N - 1]) * 0.075)); c = c.map((v) => v * s); if (bio[q] === 'forest' && fbm2(x * 0.09, z * 0.09, 2, 8) > 0.47 && h01(i, mx, j) < 0.3) c = c.map((v) => v * 0.72); if (t > G + 16) c = c.map((v) => v * 1.06); }
    const rd = nearest(x, z, 0), sm = nearest(x, z, 2); if (rd && rd.d < 2.6) c = [112, 74, 48]; else if (sm && sm.d < 2 && sm.t % 14 < 8) c = [62, 158, 160]; o[k] = c[0] * paper; o[k + 1] = c[1] * paper; o[k + 2] = c[2] * paper * 0.98; o[k + 3] = 255;
  }
  return o;
}
