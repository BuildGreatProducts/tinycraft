import { B, BLOCKS, OPAQUE, PLASTER_TINT, STONE_TINT, isLeaf } from '../world/blocks';
import { Box, H } from '../world/world';
import { Geo, GeoData, K, RGB, hex } from './geo';
import { P, grassColor } from './shapes';
import { h01, noise2, clamp } from '../core/rng';

/**
 * The view from afar: a light skin over 32×32 columns, taken from the very same voxels, so that a town
 * you can see on the horizon is the town you will walk into. Tilt-shift hides the rest.
 */
export const FT = 32;
const FAR = 32; // added to the material kind so the shader knows
const paint = (c: RGB): RGB => [Math.pow(clamp(c[0]), 0.42), Math.pow(clamp(c[1]), 0.42), Math.pow(clamp(c[2]), 0.42)];
const FLAT: RGB[] = []; BLOCKS.forEach((d) => { if (d) FLAT[d.id] = paint(d.albedo); });
const mean = (a: RGB[]): RGB => { const o: RGB = [0, 0, 0]; for (const c of a) for (let i = 0; i < 3; i++) o[i] += c[i] / a.length; return o; };
FLAT[B.LEAF] = mean(P.leaf); FLAT[B.LEAFGOLD] = mean(P.gold); FLAT[B.PINE] = mean(P.pine); FLAT[B.ROCK] = mean(P.rock); FLAT[B.BRICK] = FLAT[B.COBBLE] = mean(P.stone); FLAT[B.MOSSBRICK] = [FLAT[B.BRICK][0] * 0.9, FLAT[B.BRICK][1] * 0.98, FLAT[B.BRICK][2] * 0.8]; FLAT[B.SLATE] = mean(P.slate); FLAT[B.PATH] = mean(P.path); FLAT[B.SAND] = mean(P.sand); FLAT[B.PLANK] = mean(P.wood); FLAT[B.DIRT] = mean(P.dirt); FLAT[B.LOG] = mean(P.bark);
export const TILES: RGB[][] = [P.tile, P.tileTeal, P.tileThatch, P.tileSlate, P.tileViolet, P.tileGold, P.tileSnow, P.tileBlue]; const TF = TILES.map(mean);
const KIND: Record<number, number> = { [B.LEAF]: K.LEAF, [B.LEAFGOLD]: K.LEAF, [B.PINE]: K.LEAF, [B.BLOSSOM]: K.LEAF, [B.SILVERLEAF]: K.LEAF, [B.TURF]: K.BLADE, [B.TILE]: K.TILE, [B.CORE]: K.TILE, [B.SPIRE]: K.TILE, [B.DOME]: K.METAL, [B.PLANK]: K.WOOD, [B.LOG]: K.WOOD, [B.TIMBER]: K.STONE, [B.WINDOW]: K.WINDOW, [B.WATER]: K.POND, [B.SNOW]: K.SOIL, [B.SAND]: K.SOIL, [B.DIRT]: K.SOIL, [B.PATH]: K.SOIL, [B.MOONGLASS]: K.CRYSTAL, [B.GLOWCAP]: K.TILE, [B.ICE]: K.POND };
const CAPS: RGB[] = [hex(0xb23a3f), hex(0x7a4fa8), hex(0x2f8f98), hex(0xc98a3a)]; const PSNOW = hex(0xe9f0f6);
const c0: RGB = [0, 0, 0];
function colour(b: number, m: number, x: number, y: number, z: number): RGB {
  let c: RGB; switch (b) { case B.TURF: c = grassColor(x, z, m); break; case B.TILE: case B.CORE: case B.SPIRE: c = TF[(b === B.TILE ? m : m & 7) % TF.length]; break; case B.DOME: c = TF[m === 1 ? 7 : 5]; break; case B.GLOWCAP: c = CAPS[m & 3]; break; case B.PINE: c = m ? PSNOW : FLAT[b]; break; default: c = FLAT[b] ?? FLAT[B.ROCK]; }
  const t = b === B.TIMBER ? PLASTER_TINT[m & 7] : (b === B.ROCK || b === B.SLATE || b === B.BRICK || b === B.COBBLE || b === B.MOSSBRICK) ? STONE_TINT[m & 7] : null; const v = 0.86 + h01(x * 3, y, z * 3) * 0.2 + (noise2(x * 0.3, z * 0.3 + y * 0.2, 9) - 0.5) * 0.2;
  c0[0] = c[0] * v * (t ? t[0] : 1); c0[1] = c[1] * v * (t ? t[1] : 1); c0[2] = c[2] * v * (t ? t[2] : 1); return c0;
}
const skin = new Uint8Array(256); for (const d of BLOCKS) if (d && (OPAQUE[d.id] || isLeaf(d.id))) skin[d.id] = 1; for (const b of [B.TILE, B.CORE, B.SPIRE, B.DOME, B.WATER, B.CRAG, B.BOULDER, B.HAY, B.AWNING, B.STEPS]) skin[b] = 1;
const isRoof = (b: number) => b === B.TILE || b === B.SPIRE;
const g = new Geo();

/** `b` must cover the tile plus two columns on every side */
export function farMesh(b: Box, fx: number, fz: number): GeoData | null {
  g.reset(); const X0 = fx * FT, Z0 = fz * FT, N = FT + 4, top = new Int16Array(N * N).fill(-1), O = (x: number, z: number) => (z - Z0 + 2) * N + x - X0 + 2, id = b.id, w = b.w, d = b.d;
  for (let z = Z0 - 2; z < Z0 + FT + 2; z++) for (let x = X0 - 2; x < X0 + FT + 2; x++) { let y = H - 1; while (y >= 0 && !skin[id[b.at(x, y, z)]]) y--; top[O(x, z)] = y; }
  const T = (x: number, z: number) => top[O(x, z)], CN = [0, 0, 0, 0];
  const corner = (x: number, z: number, y: number, roof: boolean) => { // the four cells round a corner agree on its height wherever they are within a step of each other
    let s = 0, n = 0, lo = 99; for (let j = -1; j <= 0; j++) for (let i = -1; i <= 0; i++) { const t = T(x + i, z + j); lo = Math.min(lo, t); if (Math.abs(t - y) <= 1) { s += t; n++; } } if (roof) return lo >= y ? y + 1 : y; return s / n + 1; };
  for (let z = Z0; z < Z0 + FT; z++) for (let x = X0; x < X0 + FT; x++) {
    const t = T(x, z); if (t < 0) continue; let y = t, first = true;
    for (let layer = 0; layer < 2 && y >= 0; layer++) {
      const o = b.at(x, y, z), q = id[o], m = b.meta[o], leaf = isLeaf(q), roof = isRoof(q), k = KIND[q] ?? K.STONE; const c = colour(q, m, x, y, z);
      if (first) { CN[0] = corner(x, z, t, roof); CN[1] = corner(x + 1, z, t, roof); CN[2] = corner(x + 1, z + 1, t, roof); CN[3] = corner(x, z + 1, t, roof); if (leaf) for (let i = 0; i < 4; i++) CN[i] -= h01(x + (i === 1 || i === 2 ? 1 : 0), 5, z + (i > 1 ? 1 : 0)) * 0.5; if (q === B.WATER) for (let i = 0; i < 4; i++) CN[i] = Math.max(CN[i], t + 1) - 0.13; }
      else CN[0] = CN[1] = CN[2] = CN[3] = y + 1;
      const nx = (CN[0] + CN[3] - CN[1] - CN[2]) / 2, nz = (CN[0] + CN[1] - CN[2] - CN[3]) / 2; let ao = first ? 1 : 0.5;
      if (first) { let h = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) h += clamp((T(x + i, z + j) - t) / 5); for (const [i, j] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) h += clamp((T(x + i, z + j) - t) / 8); ao = 1 - h * 0.075; }
      g.pen(FAR + k, k === K.POND ? 0.8 : 0.1); g.gloss = 0.1; const mid = roof && !first ? y + 1 : 0; void mid;
      const v = [g.v(x, CN[0], z, nx, 1, nz, c), g.v(x + 1, CN[1], z, nx, 1, nz, c), g.v(x + 1, CN[2], z + 1, nx, 1, nz, c), g.v(x, CN[3], z + 1, nx, 1, nz, c)]; for (const i of v) g.col[i * 4 + 3] = ao * 255;
      if (roof && first) { const h = Math.max(...CN) > y ? (CN[0] + CN[1] + CN[2] + CN[3]) / 4 : y + 0.5; const e = g.v(x + 0.5, h, z + 0.5, nx, 1, nz, c); g.col[e * 4 + 3] = 255; g.t(v[0], v[3], e); g.t(v[3], v[2], e); g.t(v[2], v[1], e); g.t(v[1], v[0], e); } else { g.t(v[0], v[3], v[2]); g.t(v[0], v[2], v[1]); }
      // walls down to whatever stands next door
      let bot = y; while (bot >= 0 && skin[id[b.at(x, bot, z)]]) bot--; const lo = bot + 1;
      for (let f = 0; f < 4; f++) {
        const ax = f === 0 ? 1 : f === 1 ? -1 : 0, az = f === 2 ? 1 : f === 3 ? -1 : 0, tn = T(x + ax, z + az); if (roof && first && tn >= y - 1 && lo >= y) continue; let ys = Math.max(lo, tn + (first && Math.abs(tn - y) <= 1 ? 2 : 1)); if (first && !leaf && tn < y - 1) ys = Math.max(lo, tn); if (ys > y) continue;
        let yy = y, hiY = -1; while (yy >= ys) {
          const i0 = b.at(x, yy, z), bb = id[i0], mm = b.meta[i0]; let y2 = yy; while (y2 - 1 >= ys && id[i0 - (yy - y2 + 1) * w * d] === bb && yy - y2 < 5) y2--; const kk = KIND[bb] ?? K.STONE, cc = colour(bb === B.TURF ? B.DIRT : bb, mm, x, yy, z), px = x + (f === 0 ? 1 : 0), pz = z + (f === 2 ? 1 : 0), A = first && yy === y && hiY < 0;
          let y1a = yy + 1, y1b = yy + 1; if (A && !(roof)) { const e = f === 0 ? [1, 2] : f === 1 ? [0, 3] : f === 2 ? [3, 2] : [0, 1]; y1a = CN[e[0]]; y1b = CN[e[1]]; } else if (A && roof) { y1a = y1b = yy; } hiY = yy; const sh = clamp(0.55 + (y2 - tn) * 0.09, 0.45, 1); g.pen(FAR + kk, 0.1, kk === K.WINDOW ? 1 : 0); g.gloss = 0.1;
          if (y1a > y2 || y1b > y2) { const p = f < 2 ? [[px, y2, z], [px, y2, z + 1], [px, y1b, z + 1], [px, y1a, z]] : [[x, y2, pz], [x + 1, y2, pz], [x + 1, y1b, pz], [x, y1a, pz]], vv = p.map((q) => g.v(q[0], q[1], q[2], ax, 0.05, az, cc)); vv.forEach((i, n) => { g.col[i * 4 + 3] = clamp(n < 2 ? sh : sh + (yy - y2) * 0.09 + 0.1) * 255; }); g.q(vv[0], vv[1], vv[2], vv[3]); }
          yy = y2 - 1; }
      }
      // under a canopy, eave or bridge there is another surface worth drawing
      y = bot; while (y >= 0 && !skin[id[b.at(x, y, z)]]) y--; first = false; if (t - y > 26 && layer === 0 && !leaf) break;
    }
  }
  // lamps and fires, so towns twinkle from the air
  for (let z = Z0; z < Z0 + FT; z++) for (let x = X0; x < X0 + FT; x++) { const t = T(x, z); for (let y = Math.max(1, t - 10); y <= Math.min(H - 1, t + 2); y++) { const q = id[b.at(x, y, z)]; if (q === B.LANTERN || q === B.CAMPFIRE || q === B.MOONGLASS || q === B.VEIL || q === B.SPOOL) { g.pen(FAR + (q === B.MOONGLASS || q === B.VEIL ? K.CRYSTAL : K.FLAME), 0, 0.8); g.ball(x + 0.5, y + (q === B.LANTERN ? 0.75 : 0.4), z + 0.5, 0.2, 0.26, 0.2, q === B.MOONGLASS || q === B.VEIL ? hex(0x8fd8ff) : hex(0xffa848), 5, 3, 1); } } }
  return g.data();
}
