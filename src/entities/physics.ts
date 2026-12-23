import { B, BLOCKS, SOLID } from '../world/blocks';
import { World } from '../world/world';

const FACE = [[0, 1], [1, 0], [0, -1], [-1, 0]];
/** Height of the walkable surface inside a cell at a given spot (stairs are ramps). */
export function surfH(w: World, x: number, y: number, z: number, wx: number, wz: number): number {
  const b = w.get(x, y, z); if (!SOLID[b]) return 0;
  if (b === B.STEPS) { const [fx, fz] = FACE[w.getMeta(x, y, z) & 3]; const t = 0.5 - ((wx - x - 0.5) * fx + (wz - z - 0.5) * fz); return Math.max(0.12, Math.min(1, t * 0.95 + 0.14)); }
  return b === B.TURF ? 0.99 : b === B.PATH || b === B.SAND ? 0.965 : BLOCKS[b].h;
}
export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; h: number; ground: boolean; water: boolean; blocked: boolean; hitH: number; fall: number; /** eased height for drawing */ vis: number }
export const body = (x: number, y: number, z: number, r = 0.26, h = 1.15): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, r, h, ground: false, water: false, blocked: false, hitH: 0, fall: 0, vis: y });
const STEP = 0.6;

function hits(w: World, b: Body, px: number, pz: number): number {
  // returns top of the tallest thing we would run into (0 = free)
  let top = 0; const y0 = Math.floor(b.y - 0.01), y1 = Math.floor(b.y + b.h);
  for (let z = Math.floor(pz - b.r); z <= Math.floor(pz + b.r); z++) for (let x = Math.floor(px - b.r); x <= Math.floor(px + b.r); x++) {
    const cx = Math.max(x, Math.min(x + 1, px)), cz = Math.max(z, Math.min(z + 1, pz)); if ((cx - px) ** 2 + (cz - pz) ** 2 > b.r * b.r) continue;
    for (let y = y0; y <= y1; y++) { if (!SOLID[w.get(x, y, z)]) continue; const t = y + surfH(w, x, y, z, cx, cz); if (t > b.y + STEP && y < b.y + b.h) top = Math.max(top, t); }
  }
  return top;
}
function floorAt(w: World, b: Body): number {
  let f = -99;
  for (let z = Math.floor(b.z - b.r * 0.8); z <= Math.floor(b.z + b.r * 0.8); z++) for (let x = Math.floor(b.x - b.r * 0.8); x <= Math.floor(b.x + b.r * 0.8); x++) {
    const cx = Math.max(x, Math.min(x + 1, b.x)), cz = Math.max(z, Math.min(z + 1, b.z));
    for (let y = Math.floor(b.y + STEP); y >= Math.floor(b.y) - 2; y--) { const h = surfH(w, x, y, z, cx, cz); if (h && y + h <= b.y + STEP + 0.02) { f = Math.max(f, y + h); break; } }
  }
  return f;
}
/** Integrate one entity. Sets ground/blocked/water flags and returns landing speed (0 if none). */
export function moveBody(w: World, b: Body, dt: number, gravity = 24): number {
  b.blocked = false; b.hitH = 0; let landed = 0;
  const inW = w.get(Math.floor(b.x), Math.floor(b.y + 0.35), Math.floor(b.z)) === B.WATER; const was = b.water; b.water = inW; if (inW && !was && b.vy < -3) landed = -1;
  const stuck = hits(w, b, b.x, b.z) > 0;
  const nx = b.x + b.vx * dt; let t = stuck ? 0 : hits(w, b, nx, b.z); if (!t) b.x = nx; else { b.blocked = true; b.hitH = Math.max(b.hitH, t - b.y); b.vx = 0; }
  const nz = b.z + b.vz * dt; t = stuck ? 0 : hits(w, b, b.x, nz); if (!t) b.z = nz; else { b.blocked = true; b.hitH = Math.max(b.hitH, t - b.y); b.vz = 0; }
  if (inW) { b.vy += (6 - b.vy * 4) * dt; const top = Math.floor(b.y + 0.35) + 0.86; if (b.y > top - 0.5 && w.get(Math.floor(b.x), Math.floor(b.y + 0.35) + 1, Math.floor(b.z)) !== B.WATER) b.vy = Math.min(b.vy, (top - 0.5 - b.y) * 4); b.vx *= 1 - 2.5 * dt; b.vz *= 1 - 2.5 * dt; }
  else b.vy -= gravity * dt;
  b.vy = Math.max(-22, b.vy);
  if (b.vy > 0) { // ceiling
    const cy = Math.floor(b.y + b.h + b.vy * dt); if (SOLID[w.get(Math.floor(b.x), cy, Math.floor(b.z))] && cy > b.y + b.h - 0.2) b.vy = 0; }
  const f = floorAt(w, b), ny = b.y + b.vy * dt; const wasG = b.ground;
  if (ny <= f && b.vy <= 0.01) { if (!wasG) landed = Math.max(landed, -b.vy); b.y = f; b.vy = 0; b.ground = true; }
  else if (wasG && b.vy <= 0 && b.y - f < 0.62 && f > -50) { b.y = f; b.vy = 0; b.ground = true; }
  else { b.y = ny; b.ground = false; }
  if (b.ground && f > b.y) b.y = f;
  b.vis += (b.y - b.vis) * Math.min(1, dt * (b.ground ? 18 : 60)); if (Math.abs(b.y - b.vis) > 1.2) b.vis = b.y;
  return landed;
}
