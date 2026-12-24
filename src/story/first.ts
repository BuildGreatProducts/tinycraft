import * as THREE from 'three';
import type { Story } from './story';
import { B, SOLID, isLeaf } from '../world/blocks';
import { HOME, fitAt } from '../world/atlas';
import { ARCS } from '../game/errands';
import { GloamModel } from '../entities/figure';
import { HUE } from '../fx/spells';
import { D, P } from '../fx/stage';
import { audio } from '../audio/audio';
import { clamp, damp } from '../core/rng';
import { ECHOES } from './echoes';
import { GUSTED, HELLO, INTRO, LAMPLIT, LOGS, MENDED, PLANKS, PULLED, SENDOFF, SKIPPED, THREADED } from './lines';
import type { Line } from './tales';

type V3 = [number, number, number];
/** the middle of the bridge, which fell out in the night */
export const GAP: V3[] = [[52, 21, 42], [52, 21, 43], [52, 21, 44]];
/** the road off the rock, sewn shut until Nan says so */
const EDGE = { x0: 43, x1: 50.4, z: 68.2, y: 21 };

/**
 * The first day: one small thing at a time, each of them something that will be needed later, and Nan never further than a shout.
 * After it the curtain comes down off the road, and nobody tells the player what to do again unless asked.
 */
export class First {
  /** the first loose thread has shown itself */ loose = false; private mark: V3 | null = null; private step = ''; private t = 0; private lead = 0; private tree: V3 | null = null; private outline: THREE.Group | null = null; private curtain: { m: THREE.InstancedMesh; at: V3[]; go: number } | null = null; private dark: { m: GloamModel; x: number; y: number; z: number; in: number } | null = null; private dawn = -1; private lost = 0; private dusk = false; private rush = false;
  constructor(private s: Story) {}
  private get g() { return this.s.g; }
  get now(): string { return this.g.errands.step(ARCS[0])?.id ?? ''; }
  resume() { if (this.s.open) return; if (this.now === 'echo' || this.now === 'leave') this.loose = true; if (['lamp', 'echo', 'leave'].includes(this.now)) this.dusk = true; }
  /** a new game: a hundred years in four sentences, then a small person on a green */
  async begin() {
    const g = this.g, w = g.w; for (const [x, y, z] of GAP) w.set(x, y, z, 0); g.time = 0.3; g.paused = true; this.s.busy = true; g.keys.clear(); this.s.ui.scene(true); const o = { x: 40, y: 26, z: 40, view: 60, k: 1.2 }; g.shot = o; g.focus.set(40, 26, 40); g.view = 64;
    await this.s.wait(0.6); for (let i = 0; i < INTRO.length; i++) { if (i === 3) Object.assign(o, { x: g.pb.x, y: g.pb.y + 0.8, z: g.pb.z, view: 11, k: 0.9 }); else o.view = 60 - i * 7; if (i === 1) audio.thread(3); if (i === 3) audio.thread(2); await this.s.ui.caption('', INTRO[i]); }
    g.fx.laid(g.pb, HUE.gold, true); g.pip.cast(0.8); audio.thread(4); this.s.ui.scene(false); g.shot = null; g.paused = false; this.s.busy = false; g.keys.clear(); this.s.ui.chapter('Thimblekeep', 'The first day', 'A small rock, a small castle, and a thimble that fits'); this.s.ui.quest(); this.lead = 5; g.save();
  }
  /** a player who knows the way about */
  private skip() {
    const g = this.g, M = g.magic; for (const [x, y, z] of GAP) if (!g.w.get(x, y, z)) g.w.set(x, y, z, B.BRICK, 0); if (!M.lv[2]) { M.learn(2); M.learn(3); g.realm.seen.add('spool:home'); g.fx.spool(g.pb.x, g.pb.y, g.pb.z, g.pb, HUE.leaf, HUE.ice); audio.fanfare(); } g.inv.add('plank', 12); g.inv.add('lantern', 2); this.clear();
  }
  wants() { return !this.s.open && (this.now === 'nan' || this.now === 'leave' || this.now === 'walk'); }
  async talk(): Promise<boolean> {
    const s = this.s, g = this.g, E = g.errands; if (s.open) return false; const n = this.now;
    if (n === 'walk' || n === 'nan') { E.bump('walk', 9); await s.run(HELLO); if (s.flags.has('skip')) { this.skip(); await s.run(SKIPPED); E.closeFirst(); await this.unpick(); return true; } E.bump('nan'); return true; }
    if (n === 'leave') { await s.run(SENDOFF); E.bump('leave'); await this.unpick(); return true; }
    await s.ui.line(s.who('nan'), E.step(ARCS[0])!.talk); return true;
  }
  echoed() { this.g.errands.bump('echo'); this.bark(['Well? What was it?', 'Come and tell me. I have put the kettle on, and I have been counting the pipes.'], 1.2); }
  private bark(l: string[] | Line[], wait = 0.4) { const t = l.map((q) => (typeof q === 'string' ? q : Array.isArray(q) ? q[1] : '')).filter((q) => q); this.g.after(wait, () => this.s.ui.bark(this.s.who('nan'), t)); }
  /** something finished: what Nan has to say about it, and what she hands over */
  private entered(n: string, fresh: boolean) {
    const g = this.g, inv = g.inv; if (!fresh) return; if (n === 'plank') this.bark(LOGS); if (n === 'mend') this.bark(PLANKS); if (n === 'thread') this.bark(MENDED); if (n === 'gust') this.bark(PULLED, 4.5);
    if (n === 'lamp') { this.bark(GUSTED, 1.2); this.dusk = true; g.after(2.5, () => { if (!inv.count('lantern')) inv.add('lantern', 1); const i = inv.slots.findIndex((q) => q?.key === 'lantern'); if (i >= 0 && i < 9) inv.sel = i; audio.pickup(); g.ui.pop('lantern'); }); }
  }
  /** where to go next */
  goal(): V3 | null {
    const g = this.g, n = this.now, f = this.s.folk.get('nan'); if (n === 'walk' || n === 'nan' || n === 'leave') return f ? [f.b.x, f.b.y, f.b.z] : this.s.place('who:nan', 'home', [-5, 11]);
    if (n === 'log') return this.trunk(); if (n === 'mend') { const c = GAP.find(([x, y, z]) => !g.w.get(x, y, z)); return c ? [c[0] - 1.6, c[1] + 1, c[2] + 0.5] : null; } if (n === 'thread') { const q = fitAt('home', 'spool')!; return [q[0], g.life.groundY(q[0] - 2, q[1], 22), q[1]]; } if (n === 'lamp') return this.spot(); if (n === 'echo') return this.s.place('echo:home', 'home', ECHOES.find((e) => e.id === 'home')!.off); return null;
  }
  private spot() { return this.s.place('lampmark', 'home', [2, 17]); }
  private trunk(): V3 | null {
    const g = this.g, w = g.w, c = this.tree; if (c && w.get(Math.floor(c[0]), c[1], Math.floor(c[2])) === B.LOG) return c; const [sx, , sz] = HOME.spawn; let b: V3 | null = null, bd = 1e9; for (let z = 40; z < 66; z++) for (let x = 22; x < 50; x++) for (let y = 21; y < 23; y++) { if (w.get(x, y, z) !== B.LOG || (w.getMeta(x, y, z) & 3) !== 0) continue; let leaf = false; for (let j = 2; j < 8 && !leaf; j++) if (isLeaf(w.get(x + 1, y + j, z)) || isLeaf(w.get(x, y + j, z + 1))) leaf = true; if (!leaf) continue; const d = Math.hypot(x - sx, z - sz); if (d < bd) { bd = d; b = [x + 0.5, y, z + 0.5]; } } return (this.tree = b);
  }
  /** cells the player is meant to fill, so that pointing roughly at one is enough */
  wish(): V3[] { if (this.s.open) return []; const n = this.now, w = this.g.w; if (n === 'mend') return GAP.filter(([x, y, z]) => !w.get(x, y, z)); if (n === 'lamp' && this.mark) return [[Math.floor(this.mark[0]), this.mark[1], Math.floor(this.mark[2])]]; return []; }
  /** may the player leave the rock yet? */
  held() { return !this.s.open; }

  update(dt: number) {
    const g = this.g, s = this.s; if (this.dawn >= 0) this.sunrise(dt); if (this.curtain?.go) this.fall(dt); if (s.open) { if (this.dark) this.wisp(dt); return; } const n = this.now, p = g.pb;
    if (n !== this.step) { const fresh = this.step !== ''; this.step = n; this.entered(n, fresh); this.lead = Math.min(this.lead, 1.5); } this.t += dt; if (!this.curtain) this.hang(); this.edge(); this.outlines(dt);
    // the day waits for the player: morning until the magic, dusk for the lantern, night for the thread
    if (!this.dusk) g.time = Math.min(g.time, 0.585); else if (g.time < 0.79 && g.time > 0.25) g.time = Math.min(this.rush ? 0.79 : 0.74, g.time + dt * (this.rush ? 0.16 : g.time < 0.55 ? 0.016 : 0.008)); else if (g.time > 0.82 || g.time < 0.25) g.time = 0.82;
    if (n === 'mend') { const c = GAP.filter(([x, y, z]) => SOLID[g.w.get(x, y, z)]).length, k = g.errands.count('mend'); if (c > k) { g.errands.bump('mend', c - k); audio.thread(c % 5); } }
    if (n === 'lamp') { if (!this.mark && s.place('lampmark', 'home', [2, 17])[1]) this.mark = this.spot(); const m = this.mark; if (m && g.w.get(Math.floor(m[0]), m[1], Math.floor(m[2])) === B.LANTERN) this.lit(m); else if (m && !s.busy && !g.inv.count('lantern') && this.t > 14) { this.t = 0; g.inv.add('lantern', 1); g.ui.pop('lantern'); } }
    if (this.dark) this.wisp(dt); this.nan(dt); if (s.busy) return; if ((this.lead -= dt) < 0) { this.lead = 4.2; this.way(); } void p;
  }
  /** Nan keeps up */
  private nan(dt: number) {
    const g = this.g, f = this.s.folk.get('nan'), p = g.pb; if (!f || this.s.busy) return; const d = Math.hypot(f.b.x - p.x, f.b.z - p.z); if (['walk', 'nan'].includes(this.now)) return; if (this.now === 'leave' || this.now === 'echo') { f.r = 0.5; return; }
    if (d > 5.5) { const k = 3.4 / d; f.tx = p.x + (f.b.x - p.x) * k; f.tz = p.z + (f.b.z - p.z) * k; f.wait = 0; f.haste = d > 8 ? 2.9 : 2; } else f.haste = 0; this.lost = d > 11 ? this.lost + dt : 0;
    if (this.lost > 5) { this.lost = 0; for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28, x = p.x + Math.cos(a) * 9, z = p.z + Math.sin(a) * 9, y = g.life.groundY(x, z, p.y); if (Math.abs(y - p.y) > 2 || !g.w.opaque(Math.floor(x), y - 1, Math.floor(z))) continue; const v = new THREE.Vector3(x, y + 0.6, z).project(g.cam); if (Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98) continue; Object.assign(f.b, { x, y, z, vis: y, vx: 0, vz: 0, vy: 0 }); f.home = [x, z]; break; } }
    f.home = [f.b.x, f.b.z];
  }
  /** a few golden stitches along the ground, towards whatever is next */
  private way() {
    const g = this.g, q = this.goal(), p = g.pb; if (!q || g.travel.ride) return; const d = Math.hypot(q[0] - p.x, q[2] - p.z); if (d < 3) return; let to: [number, number] = [q[0], q[2]]; const W = p.x < 52, E = q[0] < 52; if (W !== E && Math.hypot(52.5 - p.x, 43.5 - p.z) > 2.5) to = [W ? 49.5 : 55, 43.5]; else if (W !== E) to = [W ? 57 : 47, 43.5]; const l = Math.hypot(to[0] - p.x, to[1] - p.z), k = Math.min(1, 11 / l); g.fx.guide(g.fx.over(p.x, p.y, p.z, p.x + (to[0] - p.x) * k, p.z + (to[1] - p.z) * k, 44));
  }
  /** the lantern is down: something comes to look at it */
  private lit(m: V3) {
    const g = this.g, s = this.s; g.errands.bump('lamp'); this.rush = true; const late = Math.max(1.4, (0.775 - g.time) / 0.16), x = m[0] - 0.9, z = m[2] + 3, a = Math.atan2(x - g.pb.x, z - g.pb.z), y = g.life.groundY(x, z, m[1]); const f = s.folk.get('nan'); if (f) { const nx = g.pb.x + Math.cos(a) * 1.6, nz = g.pb.z - Math.sin(a) * 1.6; Object.assign(f.b, { x: nx, z: nz, y: g.life.groundY(nx, nz, m[1]), vx: 0, vz: 0 }); f.b.vis = f.b.y; f.yaw = a; f.home = [nx, nz]; f.tx = nx; f.tz = nz; }
    g.after(late - 0.3, () => { g.fx.gloamIn(x, y, z); audio.gloamHop({ x, y, z }); const mo = new GloamModel(); g.scene.add(mo.root); this.dark = { m: mo, x, y, z, in: 0 }; mo.root.rotation.y = a + Math.PI; }); g.after(late + 0.5, () => void s.scene(async () => { await s.run(LAMPLIT); this.loose = true; const e = s.place('echo:home', 'home', ECHOES.find((q) => q.id === 'home')!.off); g.fx.s.dim(0.5, 1); g.fx.spring({ x: e[0], y: e[1], z: e[2] }, e[0], e[1], e[2], g.fx.look('Gust', HUE.gold as any, HUE.fire as any), 1.2); g.shot = { x: e[0], y: e[1] + 0.6, z: e[2], view: 17 }; audio.thread(2); await s.wait(0.5); await s.run(THREADED); }, { x: (m[0] + x) / 2, y: m[1] + 0.6, z: (m[2] + z) / 2 }, 12));
  }
  private wisp(dt: number) { const q = this.dark!, g = this.g; q.in = Math.min(1, q.in + dt * 1.2); q.m.update(dt, 0, true); q.m.root.position.set(q.x, q.y, q.z); q.m.root.scale.setScalar(q.in * 0.8); if (this.s.open || Math.hypot(q.x - g.pb.x, q.z - g.pb.z) < 1.8) { g.fx.gloamOut(q.x, q.y, q.z, true); audio.gloamPop({ x: q.x, y: q.y, z: q.z }); g.scene.remove(q.m.root); this.dark = null; } }

  /* ---------------------------------------------------------------- outlines of what is missing */
  private outlines(dt: number) {
    void dt; const g = this.g, w = this.wish(); if (!w.length) { if (this.outline) { g.scene.remove(this.outline); this.outline = null; } return; } if (!this.outline) { const o = (this.outline = new THREE.Group()), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.1, 0.6), transparent: true, depthWrite: false, depthTest: false }); for (let k = 0; k < 3; k++) { const c = new THREE.Group(); for (let a = 0; a < 3; a++) for (const u of [-1, 1]) for (const v of [-1, 1]) for (let i = 0; i < 4; i++) { const s = [0.055, 0.055, 0.055], p = [0, 0, 0]; s[a] = 0.15; p[a] = -0.375 + i * 0.25; p[(a + 1) % 3] = u * 0.49; p[(a + 2) % 3] = v * 0.49; const b = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), m); b.position.set(p[0], p[1], p[2]); b.layers.set(2); c.add(b); } o.add(c); } g.scene.add(o); }
    this.outline.children.forEach((c, i) => { const q = w[i]; c.visible = !!q; if (q) { c.position.set(q[0] + 0.5, q[1] + 0.5, q[2] + 0.5); c.scale.setScalar(1 + Math.sin(g.now * 4 + i) * 0.02); if (Math.random() < 0.05) g.fx.s.bit({ k: P.STAR, x: q[0] + Math.random(), y: q[1] + 1, z: q[2] + Math.random(), life: 0.5, c: HUE.gold, s0: 0.04, s1: 0.22 }); } }); ((this.outline.children[0].children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(g.now * 4) * 0.3;
  }

  /* ---------------------------------------------------------------- the edge of the rock, sewn shut */
  private hang() { const at: V3[] = []; for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) at.push([EDGE.x0 + 0.3 + i * 0.63 + (j & 1) * 0.3, EDGE.y + 0.35 + j * 0.62, EDGE.z]); const g = new THREE.BufferGeometry(), v: number[] = []; for (const s of [1, -1]) { const a = 0.24, b = 0.028; const q = [[-a - b * s, -a + b], [-a + b * s, -a - b], [a + b * s, a - b], [a - b * s, a + b]].map(([x, y]) => [x, y * s, s * 0.01]); for (const i of [0, 1, 2, 0, 2, 3]) v.push(...q[i]); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, 2.3), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }), at.length); m.layers.set(2); m.frustumCulled = false; this.curtain = { m, at, go: 0 }; this.sway(0); this.g.scene.add(m); }
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private V = new THREE.Vector3(); private Sc = new THREE.Vector3(); private Ax = new THREE.Vector3(0, 0, 1);
  private sway(gone: number) { const c = this.curtain!, t = this.g.now; c.at.forEach(([x, y, z], i) => { const k = clamp(gone * 1.9 - (i % 12) * 0.055 - Math.floor(i / 12) * 0.05), wob = Math.sin(t * 1.4 + x * 1.3 + y) * 0.05; this.Q.setFromAxisAngle(this.Ax, k * 5 * (i & 1 ? 1 : -1)); this.M.compose(this.V.set(x + k * (i & 1 ? 1.6 : -1.6), y + k * 3.4, z + wob + k * k * 1.5), this.Q, this.Sc.setScalar(Math.max(0.001, (1 - k) * (0.95 + wob)))); c.m.setMatrixAt(i, this.M); }); c.m.instanceMatrix.needsUpdate = true; }
  private edge() {
    const g = this.g, p = g.pb, r = g.travel.ride; this.sway(0); if (p.z > EDGE.z - 0.45 && p.x > EDGE.x0 - 2 && p.x < EDGE.x1 + 0.3) { p.z = EDGE.z - 0.45; p.vz = Math.min(0, p.vz) - 1.5; if (g.now > this.told) { this.told = g.now + 6; audio.fizzle(); g.fx.crosses(p.x, p.y + 0.8, EDGE.z, [1.5, 1.1, 2.4], 14, 2); g.ui.toast('The road is sewn shut. Nan would know about that'); } } void r;
    p.x = clamp(p.x, -4, 86); p.z = clamp(p.z, -6, 76); // nobody goes over the side before breakfast
  }
  private told = 0;
  /** every stitch lets go at once, the sun comes up, and there is a road */
  async unpick() {
    const g = this.g, s = this.s; this.clear(); s.open = true; s.track = s.echoes.length ? 'other' : 'threads'; const c = this.curtain ?? (this.hang(), this.curtain!); s.ui.hushed(); s.ui.scene(true); g.shot = { x: 46.8, y: 23, z: 66, view: 26, k: 2.2 }; g.after(1.0, () => { c.go = 0.001; audio.gateway(); g.shake = 0.4; const S = g.fx.s; for (let i = 0; i < 5; i++) S.sew(g.fx.arc([EDGE.x0, 21 + i * 0.9, EDGE.z], [EDGE.x1 + 6, 27 + i, EDGE.z - 4], 3, 40), { c: i & 1 ? HUE.gold : HUE.moon, w: 0.07, draw: 0.8, hold: 0.1, out: 0.8, wait: i * 0.08 }); S.wave(46.8, 23, EDGE.z, 7, 1, 0.8); S.flash(46.8, 23, EDGE.z, [1.8, 1.4, 2.4], 10, 1.2); S.mark({ k: D.RIPPLE, x: 46.8, y: 21, z: EDGE.z, r: 7, c: HUE.moon, life: 2, tall: 2 }); for (let i = 0; i < 6; i++) g.fx.crosses(EDGE.x0 + i * 1.3, 22 + (i % 3), EDGE.z, i & 1 ? HUE.gold : HUE.moon, 12, 3); });
    if (g.time > 0.6 || g.time < 0.25) this.dawn = 0; await s.wait(4.4); s.ui.scene(false); audio.fanfare(); s.ui.chapter('The whole realm', 'Go where you like', 'Your journal keeps track of everything. None of it is in a hurry'); g.shot = null; s.ui.quest(); g.save();
  }
  private fall(dt: number) { const c = this.curtain!; c.go += dt * 0.55; this.sway(c.go); if (c.go > 1.4) { this.g.scene.remove(c.m); c.m.geometry.dispose(); this.curtain = null; } }
  private sunrise(dt: number) { const g = this.g; this.dawn += dt; const t = g.time < 0.4 ? g.time + 1 : g.time; const v = t + (1.285 - t) * damp(0.75, dt) + dt * 0.012; g.time = v % 1; if (v >= 1.28 || this.dawn > 14) this.dawn = -1; }
  private clear() { if (this.outline) { this.g.scene.remove(this.outline); this.outline = null; } this.mark = null; this.loose = true; }
}
