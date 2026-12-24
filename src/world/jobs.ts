import { B, OPAQUE } from './blocks';
import { Box, H, TS, tidx } from './world';
import { Ent, tileAt } from './terrain';
import { Lamp, lightChunk } from './light';
import { Geo, GeoData } from '../mesh/geo';
import { DETAIL, emitBlock } from '../mesh/shapes';
import { WaterData, buildWater } from '../mesh/water';
import { FT, farMesh } from '../mesh/far';
import { mapPixels } from './chart';

/** Everything heavy, written so it can run on any thread. */
export type Job =
  | { t: 'gen'; n: number; tx: number; tz: number }
  | { t: 'chunk'; n: number; cx: number; cz: number; w: number; m: number; id: Uint8Array; meta: Uint8Array; detail: number; lo: boolean; geo: boolean }
  | { t: 'far'; n: number; fx: number; fz: number; edits: [number, number, number, number][] }
  | { t: 'map'; n: number; mx: number; mz: number };
export type Done =
  | { t: 'gen'; n: number; id: Uint8Array; meta: Uint8Array; ents: Ent[] }
  | { t: 'chunk'; n: number; geo?: GeoData | null; water?: WaterData | null; a: Uint8Array; b: Uint8Array; lamps: Lamp[] }
  | { t: 'far'; n: number; geo: GeoData | null }
  | { t: 'map'; n: number; px: Uint8ClampedArray };

const g = new Geo();
export function run(j: Job): Done {
  switch (j.t) {
    case 'gen': { const t = tileAt(j.tx, j.tz); return { t: 'gen', n: j.n, id: t.id.slice(), meta: t.meta.slice(), ents: t.ents }; }
    case 'chunk': {
      const b = new Box(j.cx * 8 - j.m, j.cz * 8 - j.m, j.w, j.w, j.id, j.meta), l = lightChunk(b, j.cx * 8, j.cz * 8), out: Done = { t: 'chunk', n: j.n, ...l }; if (!j.geo) return out;
      DETAIL.k = j.lo ? Math.min(0.5, j.detail) : j.detail; DETAIL.lo = j.lo; g.reset(); let wet = false; for (let y = 0; y < H; y++) for (let z = 0; z < 8; z++) for (let x = 0; x < 8; x++) { const i = (y * j.w + z + j.m) * j.w + x + j.m, q = j.id[i]; if (!q) continue; if (q === B.WATER) { wet = true; continue; } emitBlock(g, b, j.cx * 8 + x, y, j.cz * 8 + z, q, j.meta[i]); }
      out.geo = g.data(); out.water = wet ? buildWater(b, j.cx, j.cz) : null; return out;
    }
    case 'far': {
      const x0 = j.fx * FT, z0 = j.fz * FT, b = new Box(x0 - 2, z0 - 2, FT + 4, FT + 4);
      for (let tz = (z0 - 2) >> 4; tz <= (z0 + FT + 1) >> 4; tz++) for (let tx = (x0 - 2) >> 4; tx <= (x0 + FT + 1) >> 4; tx++) { const t = tileAt(tx, tz), ax = Math.max(tx * TS, b.x0), bx = Math.min(tx * TS + TS, b.x0 + b.w), az = Math.max(tz * TS, b.z0), bz = Math.min(tz * TS + TS, b.z0 + b.d); for (let y = 0; y < H; y++) for (let z = az; z < bz; z++) { const f = tidx(ax, y, z), o = b.at(ax, y, z); b.id.set(t.id.subarray(f, f + bx - ax), o); b.meta.set(t.meta.subarray(f, f + bx - ax), o); } }
      for (const [x, y, z, v] of j.edits) b.set(x, y, z, v & 255, v >> 8); return { t: 'far', n: j.n, geo: farMesh(b, j.fx, j.fz) };
    }
    case 'map': return { t: 'map', n: j.n, px: mapPixels(j.mx, j.mz) };
  }
}
export function buffers(d: Done): ArrayBuffer[] {
  const o: ArrayBufferLike[] = []; if (d.t === 'gen') o.push(d.id.buffer, d.meta.buffer); else if (d.t === 'map') o.push(d.px.buffer); else { if (d.geo) o.push(d.geo.pos.buffer, d.geo.nrm.buffer, d.geo.col.buffer, d.geo.ext.buffer, d.geo.idx.buffer); if (d.t === 'chunk') { o.push(d.a.buffer, d.b.buffer); if (d.water) o.push(d.water.pos.buffer, d.water.nrm.buffer, d.water.wat.buffer, d.water.idx.buffer); } } return o as ArrayBuffer[];
}
void OPAQUE;
