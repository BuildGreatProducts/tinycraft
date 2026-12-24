import { ballOf } from './geo';
import { B, OPAQUE } from '../world/blocks';
import { CS, H, Grid } from '../world/world';

export interface WaterData { pos: Float32Array; nrm: Float32Array; wat: Float32Array; idx: Uint32Array; ball: [number, number, number, number] }
/** still or running at the source; metas from 16 up also carry one of eight flow directions */
export const isSource = (m: number) => m === 0 || m >= 16;
/** wat attribute: x = foam (shore proximity), y = 1 when falling, zw = flow direction */
export function buildWater(w: Grid, cx: number, cz: number): WaterData | null {
  const pos: number[] = [], nor: number[] = [], wat: number[] = [], ix: number[] = [];
  const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, f: number, fall: number, fx = 0, fz = 0) => { pos.push(x, y, z); nor.push(nx, ny, nz); wat.push(f, fall, fx * 0.5 + 0.5, fz * 0.5 + 0.5); return pos.length / 3 - 1; };
  const wet = (x: number, y: number, z: number) => w.get(x, y, z) === B.WATER;
  for (let y = 0; y < H; y++) for (let z = cz * CS; z < (cz + 1) * CS; z++) for (let x = cx * CS; x < (cx + 1) * CS; x++) {
    if (!wet(x, y, z)) continue; const mr = w.getMeta(x, y, z), m = mr >= 16 ? 0 : mr, falling = m === 8;
    if (!wet(x, y + 1, z) && !OPAQUE[w.get(x, y + 1, z)]) {
      const N = 3, top = y + (m >= 1 && m < 8 ? 0.84 - m * 0.05 : 0.86), id: number[] = [];
      let fx = 0, fz = 0; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (wet(x + i, y, z + j)) { let mm = w.getMeta(x + i, y, z + j); if (mm >= 16) mm = 0; if (mm > m && mm < 8 || mm === 8) { fx += i; fz += j; } else if (mm < m) { fx -= i; fz -= j; } } }
      if (!fx && !fz && mr >= 16) { const a = ((mr - 16) / 8) * Math.PI * 2; fx = Math.cos(a) * 0.62; fz = Math.sin(a) * 0.62; }
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const u = i / N, t = j / N; let d = 1.2;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const q = w.get(x + a, y, z + b); if (q === B.WATER) { if (w.getMeta(x + a, y, z + b) === 8 && w.getMeta(x + a, y, z + b) !== m) d = Math.min(d, 0.1); continue; } if (!OPAQUE[q] && q !== B.STEPS && q !== B.BOULDER && q !== B.CRAG) continue; const ex = a < 0 ? u : a > 0 ? 1 - u : 0, ez = b < 0 ? t : b > 0 ? 1 - t : 0; d = Math.min(d, Math.hypot(ex, ez)); }
        id.push(v(x + u, top, z + t, 0, 1, 0, Math.max(0, 1 - d / 0.95), 0, fx, fz));
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; ix.push(id[a], id[a + N + 1], id[a + 1], id[a + 1], id[a + N + 1], id[a + N + 2]); }
    }
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = w.get(x + i, y, z + j); if (q === B.WATER || OPAQUE[q]) continue; if (!falling && !(m >= 1 && !OPAQUE[w.get(x, y - 1, z)])) { if (m === 0) continue; }
      const up = wet(x, y + 1, z), t = up ? 1 : 0.84, o = 0.02 - (falling ? 0.12 : 0.04); const px = x + 0.5 + i * (0.5 + o), pz = z + 0.5 + j * (0.5 + o), tx = -j, tz = i; const K = 3; const rows: number[][] = [];
      for (let k = 0; k <= 2; k++) { const row: number[] = []; for (let c = 0; c <= K; c++) { const s = c / K - 0.5, bul = Math.cos(s * 2.4) * 0.1, yy = y + t * (k / 2); row.push(v(px + tx * s + i * bul, yy, pz + tz * s + j * bul, i + tx * s * 0.6, 0.15, j + tz * s * 0.6, Math.abs(s) * 0.9 + (y < 6 ? 0.4 : 0), 1)); } rows.push(row); }
      for (let k = 0; k < 2; k++) for (let c = 0; c < K; c++) ix.push(rows[k][c], rows[k][c + 1], rows[k + 1][c + 1], rows[k][c], rows[k + 1][c + 1], rows[k + 1][c]);
    }
  }
  if (!ix.length) return null;
  const p = new Float32Array(pos); return { pos: p, nrm: new Float32Array(nor), wat: new Float32Array(wat), idx: new Uint32Array(ix), ball: ballOf(p) };
}
