import * as THREE from 'three';
import type { Game } from './game';
import { Figure, GloamModel, Hen, Look, Sheep } from '../entities/figure';
import { Cat, Dragon, Horse, Leafhorn, Mossback } from '../entities/creatures';
import { Body, body, moveBody } from '../entities/physics';
import { B, SOLID } from '../world/blocks';
import { Ent } from '../world/terrain';
import { tkey } from '../world/world';
import { hex } from '../mesh/geo';
import { skyState } from '../render/sky';
import { audio } from '../audio/audio';
import { clamp, damp, h01, lerp } from '../core/rng';

export interface Folk { kind: 'folk'; tile: number; look: number; role: string; name: string; f: Figure; b: Body; home: [number, number]; r: number; tx: number; tz: number; wait: number; yaw: number; voice: number; say: number; asleep: boolean; /** somebody in the story */ who?: string; /** stand still and look where you are told */ hold?: boolean; /** walking pace, when in a hurry */ haste?: number }
export type BeastKind = 'sheep' | 'hen' | 'horse' | 'deer' | 'cat' | 'mossback' | 'dragon';
export interface Beast { kind: BeastKind; tile: number; m: any; b: Body; tx: number; tz: number; wait: number; yaw: number; scare: number; hx: number; hz: number; v: number; /** follows and carries the player */ tame: boolean; follow: number; id: string; name?: string }
export interface Gloam { kind: 'gloam'; m: GloamModel; b: Body; hp: number; hop: number; hurt: number; fade: number; stun: number }
export type Being = Folk | Beast | Gloam;

const L = (skin: number, coat: number, under: number, trim: number, hat: Look['hat'], hair: number, scale = 1): Look => ({ skin, coat: hex(coat), under: hex(under), trim: hex(trim), hat, hair: hex(hair), scale });
/** 0-5 the people of the first island, then townsfolk by region */
export const LOOKS: Look[] = [
  L(1, 0x7b5d8c, 0x4b4458, 0xd8c49a, 'straw', 0x4a3020), L(0, 0x5f7f4c, 0x6a5238, 0xb8432e, 'cap', 0xb0733a), L(2, 0xb8583a, 0x3f4a58, 0xb08a4c, 'scarf', 0x241a16), L(3, 0x4f6f8f, 0x50463c, 0xc9a35a, 'beard', 0x9d958a, 0.94), L(4, 0xa98a4c, 0x5b3f34, 0x4d7480, 'bun', 0x3a2418), L(0, 0x8a4048, 0x4c4a42, 0xe0cf9a, 'straw', 0xd0a050, 0.8),
  L(2, 0x2f5f8a, 0x3a3a48, 0xd8b04a, 'cap', 0x1c1614), L(0, 0x9a3a3a, 0x3c3438, 0xe0c878, 'bun', 0x8a4a2a), L(4, 0x3f6b5a, 0x4a4034, 0xc8a060, 'beard', 0x5a4838), L(1, 0xc8a24a, 0x6a4a3a, 0x7a3a5a, 'scarf', 0x2a1c16), // the marches
  L(1, 0x3f6a3c, 0x4a3a2a, 0xa8b060, 'hood', 0x5a3a20), L(3, 0x7a5a38, 0x3c4a34, 0x8fa84a, 'beard', 0xb07a40, 0.95), L(0, 0x567a56, 0x54402c, 0xd88a4a, 'bun', 0xc08a50), // the woods
  L(3, 0x5a7090, 0x3a4252, 0xf2f0ea, 'fur', 0x7a5a40), L(0, 0x8a4a4a, 0x3c3a44, 0xf2f0ea, 'fur', 0xd0a868), L(4, 0x6a5a7a, 0x34323c, 0xe6dccb, 'fur', 0x2a201c, 0.9), // the cold
  L(2, 0xe6d8b8, 0x3f6a8a, 0x2f62a0, 'turban', 0x1a1412), L(4, 0xc87a3a, 0xe0d0a8, 0xd9a441, 'turban', 0x1a1412), L(2, 0x3a7a8a, 0xe0d0a8, 0xe0b050, 'scarf', 0x1a1412), L(1, 0xd8b868, 0x7a3a3a, 0xc04a3a, 'turban', 0x241a16, 0.85), // the gold
  L(0, 0x4a3a78, 0x2c2648, 0xc4b4e0, 'witch', 0xd8d0e8), L(3, 0x2c3a6a, 0x24243c, 0xd9a441, 'witch', 0x5a4a6a), L(2, 0x6a4a8a, 0x2c2648, 0x8fe6f5, 'witch', 0x1a1420, 0.92), // the moon
  L(1, 0xe9a3b4, 0x7a8a5a, 0xf6efe0, 'flower', 0x3a2418), L(0, 0xd8e0b8, 0x6a7a5a, 0xe9a3b4, 'flower', 0xb07a40), L(4, 0x9ab8c8, 0x5a5a4a, 0xf4c3cc, 'straw', 0x2a1c16, 0.85), // the blossom
  L(3, 0x7a2f35, 0x3a3c44, 0xd9a441, 'helm', 0x4a3020, 1.05), // 26: a guard
];
const NAMES = ['Tamsin', 'Odd', 'Bramble', 'Hob', 'Wren', 'Pell', 'Marrow', 'Ivo', 'Sorrel', 'Tuck', 'Nettie', 'Garrick', 'Fenn', 'Lark', 'Osric', 'Plum', 'Idris', 'Maud', 'Corin', 'Thessaly', 'Bo', 'Yarrow', 'Quill', 'Ansel'];
const RAD: Record<BeastKind, [number, number]> = { sheep: [0.3, 0.7], hen: [0.14, 0.4], horse: [0.32, 1.1], deer: [0.24, 1], cat: [0.12, 0.35], mossback: [0.9, 1.6], dragon: [0.8, 1.8] };

/** Everyone who lives in the bit of world that is currently awake. */
export class Life {
  folk: Folk[] = []; beasts: Beast[] = []; gloams: Gloam[] = []; private q: { e: Ent; tile: number }[] = []; private pool = new Map<number, Figure[]>(); private spawnT = 3;
  constructor(private g: Game) {}
  arrive(tx: number, tz: number, e: Ent[]) { const tile = tkey(tx, tz); for (const v of e) if (v.k === 'folk' || v.k in RAD) this.q.push({ e: v, tile }); }
  leave(tx: number, tz: number) { const k = tkey(tx, tz); this.q = this.q.filter((v) => v.tile !== k); this.folk = this.folk.filter((f) => { if (f.tile !== k) return true; this.g.scene.remove(f.f.root); const p = this.pool.get(f.look) ?? []; p.push(f.f); this.pool.set(f.look, p); return false; }); this.beasts = this.beasts.filter((b) => { if (b.tile !== k || b.tame) return true; this.drop(b); return false; }); }
  drop(b: Beast) { this.g.scene.remove(b.m.root); b.m.root.traverse((o: any) => o.geometry?.dispose()); }
  /** surface height near a guess, below any roof or canopy */
  groundY(x: number, z: number, y0: number) { const w = this.g.w; x = Math.floor(x); z = Math.floor(z); y0 = Math.floor(y0); for (let d = 0; d < 16; d++) for (const y of [y0 + d, y0 - d]) if (y > 1 && y < 69 && SOLID[w.get(x, y - 1, z)] && !SOLID[w.get(x, y, z)] && !SOLID[w.get(x, y + 1, z)] && w.get(x, y, z) !== B.WATER) return y; return y0; }
  private wake(n: number) {
    const g = this.g; while (n-- > 0 && this.q.length) {
      let bi = 0, bd = 1e9; this.q.forEach((v, i) => { const d = Math.hypot(v.e.x - g.pb.x, v.e.z - g.pb.z); if (d < bd) { bd = d; bi = i; } }); if (bd > 52) return; const { e, tile } = this.q.splice(bi, 1)[0], y = this.groundY(e.x, e.z, e.y), i = Math.floor(h01(Math.floor(e.x), 7, Math.floor(e.z)) * 997);
      if (e.k === 'folk') { const look = (e.a ?? 0) % LOOKS.length, f = this.pool.get(look)?.pop() ?? new Figure(LOOKS[look]); this.folk.push({ kind: 'folk', tile, look, role: e.s ?? '', name: NAMES[i % NAMES.length], f, b: body(e.x, y, e.z), home: [e.x, e.z], r: e.r ?? 4, tx: e.x, tz: e.z, wait: (i % 5) * 0.8, yaw: i % 6, voice: look, say: 2 + (i % 9), asleep: false }); g.scene.add(f.root); }
      else { const k = e.k as BeastKind, id = `${k}${Math.floor(e.x)},${Math.floor(e.z)}`; if (this.beasts.some((b) => b.id === id)) continue; this.add(k, e.x, y, e.z, e.a ?? i, tile, id); }
    }
  }
  add(k: BeastKind, x: number, y: number, z: number, v: number, tile: number, id = ''): Beast {
    const m = k === 'sheep' ? new Sheep(v % 5 === 4 ? 2 : v % 2) : k === 'hen' ? new Hen(v) : k === 'horse' ? new Horse(v) : k === 'deer' ? new Leafhorn(v) : k === 'cat' ? new Cat(v) : k === 'mossback' ? new Mossback(v) : new Dragon(v); if (k === 'dragon') (m as Dragon).sleep = 1;
    const b: Beast = { kind: k, tile, m, b: body(x, y, z, RAD[k][0], RAD[k][1]), tx: x, tz: z, wait: (v % 5) + 1, yaw: (v * 1.7) % 6.28, scare: 0, hx: x, hz: z, v, tame: false, follow: 0, id }; this.beasts.push(b); this.g.scene.add(m.root); return b;
  }

  /** somebody with a name joins the crowd, and stays until sent away */
  join(name: string, look: Look, voice: number, at: [number, number, number], r: number, who: string): Folk { const f: Folk = { kind: 'folk', tile: -1, look: -1, role: 'story', name, f: new Figure(look), b: body(at[0], at[1], at[2]), home: [at[0], at[2]], r, tx: at[0], tz: at[2], wait: 1, yaw: Math.PI / 4, voice, say: 6, asleep: false, who }; this.folk.push(f); this.g.scene.add(f.f.root); return f; }
  private walkTo(e: { b: Body; tx: number; tz: number; yaw: number }, sp: number, dt: number) { const b = e.b, dx = e.tx - b.x, dz = e.tz - b.z, d = Math.hypot(dx, dz); if (d < 0.25) { b.vx *= 0.8; b.vz *= 0.8; return true; } b.vx += ((dx / d) * sp - b.vx) * damp(7, dt); b.vz += ((dz / d) * sp - b.vz) * damp(7, dt); e.yaw = turn(e.yaw, Math.atan2(dx, dz), damp(8, dt)); return false; }
  /** stop critters walking off cliffs or into the pond */
  private wary(b: Body) { const w = this.g.w, a = Math.hypot(b.vx, b.vz); if (a < 0.1) return false; const q = 0.4 + b.r, x = Math.floor(b.x + (b.vx / a) * q), z = Math.floor(b.z + (b.vz / a) * q), y = Math.floor(b.y + 0.2); if (!w.loaded(x, z)) return true; if (w.get(x, y - 1, z) === B.WATER || w.get(x, y, z) === B.WATER) return true; for (let k = 0; k <= 2; k++) if (SOLID[w.get(x, y - k, z)]) return false; return true; }
  update(dt: number) { this.wake(1); this.people(dt); this.animals(dt); if (!this.g.paused) this.monsters(dt); }
  private people(dt: number) {
    const G = this.g, p = G.pb, play = G.mode === 'play'; for (const f of this.folk) {
      const b = f.b, dp = Math.hypot(p.x - b.x, p.z - b.z), far = dp > 46; f.f.root.visible = !far; if (far || !G.w.loaded(b.x, b.z)) continue; const near = dp < 2.4 && Math.abs(p.y - b.y) < 2 && play && !f.hold; f.wait -= dt; if (near) { f.wait = Math.max(f.wait, 0.6); f.yaw = turn(f.yaw, Math.atan2(p.x - b.x, p.z - b.z), damp(7, dt)); }
      let sp = 0; if (f.wait > 0 || f.r <= 0) { b.vx *= 1 - damp(9, dt); b.vz *= 1 - damp(9, dt); } else { if (this.walkTo(f, f.haste || 1.15, dt) || (b.blocked && b.hitH > 1.1) || this.wary(b)) { b.vx = b.vz = 0; f.wait = 1.2 + Math.random() * 5; const a = Math.random() * 6.28, r = Math.random() * f.r * (skyState.night > 0.6 ? 0.5 : 1); f.tx = f.home[0] + Math.cos(a) * r; f.tz = f.home[1] + Math.sin(a) * r; } else if (b.blocked && b.ground && b.hitH > 0.6) { b.vy = 6.8; b.ground = false; } sp = Math.hypot(b.vx, b.vz); }
      moveBody(G.w, b, dt); if (b.y < 5) { b.x = f.home[0]; b.z = f.home[1]; b.y = this.groundY(b.x, b.z, 21); } f.f.update(dt, sp * 1.3, b.ground, b.vy); f.f.place(b.x, b.vis, b.z, f.yaw); f.say -= dt; if (f.say < 0 && !this.g.story.busy) { f.say = 7 + Math.random() * 18; if (dp < 9 && dp > 2.4) { audio.babble(b, f.voice, 3 + ((Math.random() * 4) | 0)); f.f.talk = 0.6; } }
    }
  }
  private animals(dt: number) {
    const G = this.g, p = G.pb; for (const e of this.beasts) {
      if (G.travel.on(e)) continue; const b = e.b, k = e.kind, m = e.m, dp = Math.hypot(p.x - b.x, p.z - b.z), far = dp > (k === 'dragon' ? 70 : 48); m.root.visible = !far; if (far || !G.w.loaded(b.x, b.z)) { if (e.tame && dp > 70) continue; if (far) continue; } e.wait -= dt; e.scare -= dt; if (k === 'hen' && dp < 1.5 && Math.hypot(p.vx, p.vz) > 2.4 && e.scare < 0) { e.scare = 1; audio.hen(b); }
      if (k === 'deer' && !e.tame && dp < 4.5 && Math.hypot(p.vx, p.vz) > 4 && e.scare < 0) e.scare = 1.6; if (e.scare > 0) { const l = dp || 1; e.tx = b.x + ((b.x - p.x) / l) * 3; e.tz = b.z + ((b.z - p.z) / l) * 3; e.wait = 0; }
      if (e.follow > 0) { e.follow -= dt; if (dp > 2.6 + b.r) { e.tx = p.x; e.tz = p.z; e.wait = 0; } else e.wait = Math.max(e.wait, 0.3); }
      const idle = e.wait > 0 || k === 'dragon', eat = Math.sin(e.wait * 1.1 + e.v) > 0 ? 1 : 0, base = { sheep: 0.7, hen: 0.9, horse: 1.3, deer: 1.1, cat: 1.4, mossback: 0.35, dragon: 0 }[k]; if (idle) { b.vx *= 1 - damp(9, dt); b.vz *= 1 - damp(9, dt); if (k === 'sheep') m.eat = eat; else if (k === 'hen') m.peck = Math.sin(e.wait * 2.6) > 0.35 ? 1 : 0; else if (k === 'horse' || k === 'deer') m.graze = e.follow > 0 ? 0 : eat; } else {
        if (k === 'sheep') m.eat = 0; else if (k === 'hen') m.peck = 0; else if (k === 'horse' || k === 'deer') m.graze = 0; const run = e.follow > 0 ? clamp(dp * 1.1, base, 9) : e.scare > 0 ? (k === 'deer' ? 6.5 : 3) : base;
        if (this.walkTo(e, run, dt) || (b.blocked && b.hitH > 1.1) || this.wary(b)) { b.vx = b.vz = 0; e.wait = 1.5 + Math.random() * 6; const a = Math.random() * 6.28, r = 1 + Math.random() * (k === 'horse' || k === 'mossback' ? 6 : 3.5); e.tx = lerp(b.x, e.hx, 0.4) + Math.cos(a) * r; e.tz = lerp(b.z, e.hz, 0.4) + Math.sin(a) * r; if (Math.random() < 0.3 && dp < 16) k === 'sheep' ? audio.sheep(b) : k === 'hen' ? audio.hen(b) : k === 'horse' ? audio.whinny(b, 0.5) : k === 'cat' ? audio.meow(b) : 0; } else if (b.blocked && b.ground && b.hitH > 0.6) { b.vy = 6.6; b.ground = false; } }
      moveBody(G.w, b, dt); if (b.y < 5) { b.x = e.hx; b.z = e.hz; b.y = this.groundY(e.hx, e.hz, 21); } m.root.position.set(b.x, b.vis, b.z); m.root.rotation.y = e.yaw; const v = Math.hypot(b.vx, b.vz); if (k === 'sheep') { m.shorn -= dt; m.update(dt, v); } else if (k === 'dragon') { m.sleep += ((dp < 11 || e.tame ? 0 : 1) - m.sleep) * damp(2.2, dt); m.update(dt, v, 0); if (dp < 7) e.yaw = turn(e.yaw, Math.atan2(p.x - b.x, p.z - b.z), damp(0.6, dt)); if (m.sleep > 0.7 && Math.random() < dt * 1.4) { const a = e.yaw + 0.9; G.puffs.smoke(b.x + Math.sin(a) * 1.7, b.y + 0.7, b.z + Math.cos(a) * 1.7, 0.55); } } else m.update(dt, v, !b.ground);
    }
  }
  private monsters(dt: number) {
    const G = this.g, p = G.pb, night = skyState.night > 0.7, w = G.w; this.spawnT -= dt; if (this.spawnT < 0 && G.mode === 'play') { this.spawnT = 2.4; const cave = G.cave > 0.6; if (G.story.open && !G.story.busy && ((night && !(G.lit && G.realm.place?.id === 'home')) || cave) && !G.travel.flying && this.gloams.length < (cave ? 2 : 3)) { const a = Math.random() * 6.28, r = 8 + Math.random() * 6, x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r); for (let d = 0; d < 7; d++) { const y = Math.floor(p.y) + (d & 1 ? -((d + 1) >> 1) : d >> 1); if (!SOLID[w.get(x, y - 1, z)] || w.get(x, y, z) || w.get(x, y + 1, z) || w.get(x, y - 1, z) === B.TILE || w.get(x, y - 1, z) === B.CORE) continue; if (G.stream.light.lampAt(x, y, z) > 0.2 || y < 3) break; const m = new GloamModel(); G.scene.add(m.root); this.gloams.push({ kind: 'gloam', m, b: body(x + 0.5, y, z + 0.5, 0.28, 0.7), hp: 2, hop: 1, hurt: 0, fade: 0, stun: 0 }); G.fx.gloamIn(x + 0.5, y, z + 0.5); break; } } }
    for (const g of this.gloams) {
      const b = g.b, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), light = G.stream.light, lamp = Math.max(light.lampAt(Math.floor(b.x), Math.floor(b.y + 0.3), Math.floor(b.z)), G.magic.glow(b.x, b.y, b.z)); g.hop -= dt; g.hurt -= dt; g.stun -= dt; if (b.ground) { b.vx *= 1 - damp(10, dt); b.vz *= 1 - damp(10, dt); if (g.hop < 0 && g.stun < 0) { g.hop = 0.65 + Math.random() * 0.6; const flee = lamp > 0.34 && !G.story.ended, s = flee ? -1 : 1; let ux = (dx / (d || 1)) * s, uz = (dz / (d || 1)) * s; const ahead = light.lampAt(Math.floor(b.x + ux * 1.3), Math.floor(b.y + 0.3), Math.floor(b.z + uz * 1.3)); if (!flee && ((ahead > 0.36 && !G.story.ended) || d > 15 || (G.story.ended && d < 2.2))) { const a = Math.random() * 6.28; ux = Math.cos(a) * 0.6; uz = Math.sin(a) * 0.6; } b.vx = ux * 3.1; b.vz = uz * 3.1; b.vy = 5.4; b.ground = false; if (this.wary(b)) { b.vx = b.vz = 0; } audio.gloamHop(b); } }
      moveBody(w, b, dt); if (d < 0.62 && !G.story.ended && Math.abs(p.y - b.y) < 0.9 && !G.dead && g.hurt < 0 && G.hurtT <= 0 && G.mode === 'play' && !G.travel.ride) { G.damage(1, (dx / (d || 1)) * 5, (dz / (d || 1)) * 5); g.hop = 2.2; b.vx = (-dx / (d || 1)) * 3; b.vz = (-dz / (d || 1)) * 3; } if ((!night && G.cave < 0.4) || lamp > 0.6 || d > 34) g.fade += dt * 0.6; if (g.fade > 1 || b.y < 3) g.hp = 0; g.m.root.position.set(b.x, b.vis, b.z); g.m.root.rotation.y = Math.atan2(dx, dz); g.m.mat.uniforms.uFlash.value = g.hurt > 0 ? 0.6 : 0; g.m.update(dt, b.vy, b.ground); g.m.root.scale.setScalar(1 - g.fade * 0.7);
      if (g.hp <= 0) { G.scene.remove(g.m.root); if (d < 24) audio.gloamPop(b); G.fx.gloamOut(b.x, b.y, b.z, false); if (g.fade < 1) G.magic.gain(6); }
    }
    this.gloams = this.gloams.filter((g) => g.hp > 0);
  }
}
export function turn(a: number, b: number, k: number) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
