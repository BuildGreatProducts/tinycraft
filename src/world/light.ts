import { B, BLOCKS, LIGHTS, OPAQUE } from './blocks';
import { Box, H } from './world';

/**
 * Soft light for one chunk, worked out from the voxels around it:
 *  a: rgb = one bounce of coloured light, a = sky visibility
 *  b: rgb = lantern / fire / crystal light, a = window glow (only on at night)
 * The results are written into two sliding 3D textures that every material samples.
 */
export const OP = new Float32Array(256); // how much a cell blocks light
for (const d of BLOCKS) if (d) OP[d.id] = OPAQUE[d.id] ? 1 : 0;
OP[B.TILE] = 1; OP[B.CORE] = 0.85; OP[B.LEAF] = OP[B.LEAFGOLD] = OP[B.BLOSSOM] = OP[B.SILVERLEAF] = 0.42; OP[B.PINE] = 0.45; OP[B.CRAG] = 0.45; OP[B.AWNING] = 0.8; OP[B.STEPS] = 0.55; OP[B.BOULDER] = 0.3; OP[B.HAY] = 0.8; OP[B.CRATE] = OP[B.BARREL] = 0.4;
OP[B.DOOR] = 0.85; OP[B.BUSH] = 0.3;

const DN = 40, dirs: number[][] = [];
for (let i = 0; i < DN; i++) { const y = 1 - (2 * (i + 0.5)) / DN, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
const ALB = new Float32Array(256 * 3); for (const d of BLOCKS) if (d) ALB.set(d.albedo, d.id * 3);

export interface Lamp { x: number; y: number; z: number; r: number; c: number[]; win: boolean; id: number }
export function lampsIn(b: Box): Lamp[] {
  const out: Lamp[] = []; const n = b.w * b.d;
  for (let i = 0; i < b.id.length; i++) { const q = b.id[i]; if (!LIGHTS[q]) continue; const m = b.meta[i]; if (q === B.BEACON && !m) continue; let l = BLOCKS[q].light ?? [2.6, 1.35, 0.5, 10]; if (q === B.LANTERN && m === 1) l = [0.45, 0.5, 1.15, 9]; if (q === B.SPOOL || q === B.VEIL || q === B.RUNE) l = TINTL[m % TINTL.length]; if (q === B.MOONGLASS && m) l = TINTL[m % TINTL.length]; const y = (i / n) | 0, z = ((i % n) / b.w) | 0; out.push({ x: b.x0 + (i % b.w), y, z: b.z0 + z, r: l[3], c: [l[0], l[1], l[2]], win: q === B.WINDOW, id: q }); }
  return out;
}
/** glow of magic things by thread: ember, dew, gale, root, moon, gold */
export const TINTL: [number, number, number, number][] = [[0.25, 0.75, 1, 7], [1.1, 0.42, 0.12, 8], [0.2, 0.6, 1.1, 8], [0.75, 0.95, 0.85, 8], [0.4, 0.95, 0.25, 8], [0.7, 0.42, 1.15, 8], [1.05, 0.75, 0.3, 8]];

const S = 10; // eight cells and a one cell border, so solid cells can borrow from their neighbours
const A = new Uint8Array(S * S * H * 4), Bv = new Uint8Array(S * S * H * 4), acc = new Float32Array(S * S * H * 4);

export function lightChunk(w: Box, x0: number, z0: number): { a: Uint8Array; b: Uint8Array; lamps: Lamp[] } {
  const id = w.id, WW = w.w, WD = w.d, X0 = w.x0, Z0 = w.z0; const colTop = new Int16Array(WW * WD); let hi = 0;
  for (let z = 0; z < WD; z++) for (let x = 0; x < WW; x++) { let y = H - 1; while (y > 0 && OP[id[(y * WD + z) * WW + x]] < 0.5) y--; colTop[z * WW + x] = y; }
  const bx = x0 - 1 - X0, bz = z0 - 1 - Z0; // border corner in box space
  for (let z = -1; z <= S; z++) for (let x = -1; x <= S; x++) { let y = H - 1; while (y > 0 && !OP[id[(y * WD + bz + z) * WW + bx + x]]) y--; hi = Math.max(hi, y); }
  const near = (x: number, y: number, z: number) => { for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++) for (let k = z - 1; k <= z + 1; k++) { const o = (j * WD + k) * WW + x; if (OP[id[o - 1]] > 0 || OP[id[o]] > 0 || OP[id[o + 1]] > 0) return true; } return false; };
  for (let y = 0; y < H; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const o = ((y * S + z) * S + x) * 4, X = bx + x, Z = bz + z; if (OP[id[(y * WD + Z) * WW + X]] >= 1) continue;
    if (y > hi + 1 || !(colTop[Z * WW + X] > y || near(X, y, Z))) { A[o] = A[o + 1] = A[o + 2] = 10; A[o + 3] = 255; continue; }
    let sky = 0, up = 0, r = 0, g = 0, b = 0;
    for (let i = 0; i < DN; i++) {
      const d = dirs[i], dx = d[0] * 0.9, dy = d[1] * 0.9, dz = d[2] * 0.9; let t = 1, px = X + 0.5, py = y + 0.5, pz = Z + 0.5; const wt = Math.max(0, d[1] * 0.75 + 0.35);
      for (let k = 0; k < 13; k++) {
        px += dx; py += dy; pz += dz; if (px < 0 || pz < 0 || px >= WW || pz >= WD || py >= H || py < 0) break; const ix = px | 0, iy = py | 0, iz = pz | 0;
        const q = id[(iy * WD + iz) * WW + ix], op = OP[q];
        if (op > 0) { const h = t * op * (colTop[iz * WW + ix] <= iy + 1 ? 1 : 0.18), a = q * 3; r += ALB[a] * h; g += ALB[a + 1] * h; b += ALB[a + 2] * h; t *= 1 - op; if (t < 0.05) { t = 0; break; } }
      }
      sky += t * wt; up += wt;
    }
    A[o] = Math.min(255, (r / DN) * 640); A[o + 1] = Math.min(255, (g / DN) * 640); A[o + 2] = Math.min(255, (b / DN) * 640); A[o + 3] = Math.min(255, Math.pow(sky / up, 0.9) * 262);
  }
  const lamps = lampsIn(w); acc.fill(0);
  for (const l of lamps) {
    const R = Math.ceil(l.r), lx = l.x - X0, lz = l.z - Z0, cx = lx + 0.5, cy = l.y + 0.62, cz = lz + 0.5; if (lx + R < bx || lx - R >= bx + S || lz + R < bz || lz - R >= bz + S) continue;
    for (let y = Math.max(0, l.y - R); y <= Math.min(l.y + R, H - 1); y++) for (let z = Math.max(bz, lz - R); z < Math.min(bz + S, lz + R + 1); z++) for (let x = Math.max(bx, lx - R); x < Math.min(bx + S, lx + R + 1); x++) {
      if (OP[id[(y * WD + z) * WW + x]] >= 1) continue; const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dz = z + 0.5 - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d >= l.r) continue;
      let t = 1; const n = Math.ceil(d * 1.6); for (let k = 1; k < n && t > 0.03; k++) { const f = k / n, X = (cx + dx * f) | 0, Y = (cy + dy * f) | 0, Z = (cz + dz * f) | 0; if (X === lx && Y === l.y && Z === lz) continue; t *= 1 - OP[id[(Y * WD + Z) * WW + X]]; }
      if (t <= 0.03) continue; const q = 1 - d / l.r, v = (t * q * q * 2.6) / (0.7 + d * d * 0.16), o = ((y * S + z - bz) * S + x - bx) * 4; if (l.win) acc[o + 3] += v; else { acc[o] += v * l.c[0]; acc[o + 1] += v * l.c[1]; acc[o + 2] += v * l.c[2]; }
    }
  }
  for (let i = 0; i < acc.length; i++) Bv[i] = acc[i] ? Math.min(255, Math.sqrt(acc[i] / 4) * 255) : 0;
  // solid cells borrow a dimmed average so corners darken softly rather than going black
  const bleed = (D: Uint8Array, x: number, y: number, z: number, k: number, o: number) => { let n = 0, r = 0, g = 0, b = 0, a = 0; for (let d = 0; d < 6; d++) { const X = x + (d === 0 ? 1 : d === 1 ? -1 : 0), Y = y + (d === 2 ? 1 : d === 3 ? -1 : 0), Z = z + (d === 4 ? 1 : d === 5 ? -1 : 0); if (Y < 0 || Y >= H || OP[id[(Y * WD + bz + Z) * WW + bx + X]] >= 1) continue; const q = ((Y * S + Z) * S + X) * 4; r += D[q]; g += D[q + 1]; b += D[q + 2]; a += D[q + 3]; n++; } const q = n ? k / n : 0; out[o] = r * q; out[o + 1] = g * q; out[o + 2] = b * q; out[o + 3] = a * q; };
  let out!: Uint8Array; const pack = (D: Uint8Array, k: number) => { out = new Uint8Array(8 * 8 * H * 4); for (let y = 0; y < H; y++) for (let z = 1; z < 9; z++) for (let x = 1; x < 9; x++) { const o = ((y * 8 + z - 1) * 8 + x - 1) * 4; if (OP[id[(y * WD + bz + z) * WW + bx + x]] >= 1) bleed(D, x, y, z, k, o); else { const q = ((y * S + z) * S + x) * 4; out[o] = D[q]; out[o + 1] = D[q + 1]; out[o + 2] = D[q + 2]; out[o + 3] = D[q + 3]; } } return out; };
  const a = pack(A, 0.42), b = pack(Bv, 0.6); return { a, b, lamps: lamps.filter((l) => !l.win && l.x >= x0 && l.x < x0 + 8 && l.z >= z0 && l.z < z0 + 8) };
}
