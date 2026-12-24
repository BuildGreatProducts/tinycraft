import { HUE } from '../fx/spells';
import type { Game } from './game';
import type { Beast } from './life';
import type { Thing } from './props';
import { turn } from './life';
import { B, SOLID } from '../world/blocks';
import { Body, moveBody } from '../entities/physics';
import { BREEDS, Dragon, Horse, Mossback } from '../entities/creatures';
import { Balloon, Skiff } from '../entities/crafts';
import { allDocks, fitAt, mooring, siteById } from '../world/atlas';
import { audio } from '../audio/audio';
import { clamp, damp, lerp, smooth } from '../core/rng';

export type RideKind = 'horse' | 'dragon' | 'mossback' | 'skiff' | 'balloon';
interface Ride { kind: RideKind; beast?: Beast; m: any }
const CEIL = 66, SEA = 19.2;
/** Everything the player can sit on. */
export class Travel {
  ride: Ride | null = null; flying = false; own: { horse: number | null; dragon: number | null } = { horse: null, dragon: null }; last: 'horse' | 'dragon' = 'horse'; speed = 0; private vy = 0; private bank = 0; private beat = 0; private hoof = 0; private whistled = -9;
  trip: { from: [number, number]; to: [number, number]; id: string; t: number; len: number } | null = null; /** the boat, wherever it was left */ boat: { x: number; z: number; yaw: number } | null = null; private boatThing: Thing | null = null;
  constructor(private g: Game) {}
  on(b: Beast) { return this.ride?.beast === b; }
  /** how much of the world the camera would like to see */
  get view() { if (!this.ride) return 0; return this.flying ? 42 : this.ride.kind === 'balloon' ? 46 : this.ride.kind === 'skiff' ? 34 : this.ride.kind === 'dragon' ? 32 : 28; }
  get label() { return this.ride?.kind ?? ''; }

  mount(b: Beast) {
    const G = this.g; if (this.ride || G.dead) return; const k = b.kind as RideKind;
    if (k === 'dragon' && !b.tame && this.own.dragon === null) { if (G.inv.count('ember') < 3) { G.ui.toast('It sniffs your hands. Dragons like emberstone. Three pieces should do it'); audio.roar(b.b); b.m.roar = 0.6; return; } G.inv.take('ember', 3); this.befriend(b); return; }
    if (k === 'horse' && !b.tame && b.id && !this.saddled(b)) { if (G.inv.count('grain') < 1 && G.inv.count('berry') < 1) { G.ui.toast('Too shy. Hold out some barley or berries, or weave a Call'); b.scare = 1; audio.whinny(b.b); return; } if (!G.inv.take('grain', 1)) G.inv.take('berry', 1); this.befriend(b); }
    this.sit({ kind: k, beast: b, m: b.m }); if (k === 'horse') { b.m.saddle(true); audio.whinny(b.b, 0.7); if (!b.tame) this.befriend(b, true); G.errands.bump('horse'); this.last = 'horse'; } else if (k === 'dragon') { this.last = 'dragon'; audio.roar(b.b); b.m.roar = 0.5; }
    const n = G.touchy ? 'Tap Off to get down' : k === 'dragon' ? 'Space to fly and climb, Shift to sink, T to get down' : 'Shift to gallop, T to get down'; if (!G.told.has(k)) { G.told.add(k); G.ui.toast(n); }
  }
  private saddled(b: Beast) { return b.v >= 100; }
  befriend(b: Beast, quiet = false) {
    const G = this.g, k = b.kind; if (k !== 'horse' && k !== 'dragon') return; for (const o of G.life.beasts) if (o.kind === k && o.tame && o !== b) o.tame = false; b.tame = true; this.own[k] = b.v % 100; b.m.saddle(true); this.last = k; G.fx.hearts(b.b.x, b.b.y + 1.4, b.b.z, 9); G.fx.crosses(b.b.x, b.b.y + 1, b.b.z, HUE.gold, 14, 2.4);
    if (!quiet) { audio.quest(); G.ui.toast(k === 'dragon' ? `${BREEDS[b.v % 5].name} has decided to like you. ${G.touchy ? 'Tap Whistle' : 'Press Y'} to call` : `This one is yours now. ${G.touchy ? 'Tap Whistle' : 'Press T'} to call`); } if (k === 'dragon') G.errands.bump('dragon');
  }
  private sit(r: Ride) { const G = this.g, p = G.pb; this.ride = r; this.flying = false; this.speed = 0; this.vy = 0; G.hold = null; p.r = r.kind === 'dragon' ? 0.75 : r.kind === 'mossback' ? 0.8 : r.kind === 'horse' ? 0.33 : 0.8; p.h = r.kind === 'dragon' ? 2.2 : r.kind === 'horse' ? 1.7 : 1.4; if (r.beast) { Object.assign(p, { x: r.beast.b.x, y: r.beast.b.y, z: r.beast.b.z, vx: 0, vy: 0, vz: 0 }); G.pyaw = r.beast.yaw; r.beast.wait = 1; if (r.kind === 'dragon') r.m.sleep = 0; } G.pip.astride = r.kind === 'balloon' ? 0 : 1; G.ui.ride(r.kind); }
  /** solid ground to stand on near here, or null */
  private footing(r0: number, r1: number, low: number, high: number): [number, number, number] | null { const w = this.g.w, p = this.g.pb; for (let r = r0; r <= r1; r += 0.6) for (let i = 0; i < 16; i++) { const a = this.g.pyaw + Math.PI / 2 + (i / 16) * 6.283, x = Math.floor(p.x + Math.sin(a) * r), z = Math.floor(p.z + Math.cos(a) * r); for (let y = high; y >= low; y--) if (SOLID[w.get(x, y - 1, z)] && !SOLID[w.get(x, y, z)] && !SOLID[w.get(x, y + 1, z)] && w.get(x, y, z) !== B.WATER) return [x + 0.5, y, z + 0.5]; } return null; }
  hopOff(force = false): boolean {
    const G = this.g, r = this.ride, p = G.pb; if (!r) return false; if (r.kind === 'balloon' && this.trip && !force) { this.skip(); return false; } if (this.flying && !force) { G.ui.toast('Come down to the ground first'); return false; }
    const y = Math.floor(p.y); let f = r.kind === 'skiff' ? this.footing(1.2, 6.5, 16, 24) : this.footing(1.2, 3, y - 2, y + 2); if (!f && !force) { if (r.kind === 'skiff') { G.ui.toast('Bring her closer to the shore'); return false; } f = [p.x, p.y + 0.1, p.z]; }
    this.ride = null; this.flying = false; G.pip.astride = 0; p.r = 0.26; p.h = 1.15; if (r.beast) { Object.assign(r.beast.b, { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, vis: p.y }); r.beast.yaw = G.pyaw; r.beast.hx = p.x; r.beast.hz = p.z; r.beast.wait = 4; if (r.kind === 'mossback') r.beast.wait = 1; }
    if (r.kind === 'skiff') { this.park(p.x, p.z, G.pyaw); G.scene.remove(r.m.root); } if (r.kind === 'balloon') { G.scene.remove(r.m.root); G.props.gone = ''; } if (f) Object.assign(p, { x: f[0], y: f[1] + 0.05, z: f[2] }); p.vis = p.y; p.vx = p.vy = p.vz = 0; G.ui.ride(''); audio.jump(); return true;
  }
  /** the nearest thing to climb onto, if there is one */
  get within(): Beast | Thing | null { const G = this.g; let b: Beast | null = null, d = 3.4; for (const e of G.life.beasts) if (e.kind === 'horse' || e.kind === 'dragon' || e.kind === 'mossback') { const q = Math.hypot(e.b.x - G.pb.x, e.b.z - G.pb.z) - e.b.r; if (q < d) { d = q; b = e; } } return b ?? G.props.things.find((q) => Math.hypot(q.b.x - G.pb.x, q.b.z - G.pb.z) < 5.2) ?? (this.boatThing && Math.hypot(this.boatThing.b.x - G.pb.x, this.boatThing.b.z - G.pb.z) < 5 ? this.boatThing : null); }
  toggle() { if (this.ride) { this.hopOff(); return; } const t = this.within; if (!t) this.whistle(this.last); else if (t.kind === 'thing') this.board(t); else this.mount(t); }
  whistle(k: 'horse' | 'dragon') {
    const G = this.g, p = G.pb; if (this.ride || G.dead || G.now - this.whistled < 1.2) return; if (this.own[k] === null) k = k === 'horse' ? 'dragon' : 'horse'; if (this.own[k] === null) { G.ui.toast('Nobody comes. Find a stable first'); audio.deny(); return; } this.whistled = G.now; audio.whistle();
    if (G.cave > 0.6) { G.ui.toast('It will not come underground'); return; } let b = G.life.beasts.find((e) => e.kind === k && e.tame); if (b && Math.hypot(b.b.x - p.x, b.b.z - p.z) > 24) { G.life.beasts = G.life.beasts.filter((e) => e !== b); G.life.drop(b); b = undefined; }
    if (!b) { const w = G.w; let at: [number, number, number] | null = null; for (let i = 0; i < 40 && !at; i++) { const a = G.yaw + Math.PI + (Math.random() - 0.5) * 4, r = (k === 'dragon' ? 5 : 7) + (i % 5) * 1.4, x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r); if (!w.loaded(x, z)) continue; const y = G.life.groundY(x, z, p.y); if (Math.abs(y - p.y) < 5 && SOLID[w.get(x, y - 1, z)] && !SOLID[w.get(x, y + 2, z)] && w.get(x, y - 1, z) !== B.WATER) at = [x + 0.5, y, z + 0.5]; } if (!at) at = [p.x + 1.4, p.y, p.z + 1.4]; b = G.life.add(k, at[0], at[1], at[2], this.own[k]! + 100, -1); b.tame = true; b.m.saddle(true); if (k === 'dragon') { b.m.sleep = 0; b.b.y += 14; b.b.vis = b.b.y; b.m.roar = 0.6; audio.roar(b.b); } else audio.whinny(b.b); for (let i = 0; i < 14; i++) G.puffs.add(at[0], b.b.y + 0.5 + Math.random(), at[2], { vx: (Math.random() - 0.5) * 2, vy: Math.random(), vz: (Math.random() - 0.5) * 2, s0: 0.2, s1: 0.6, max: 0.9, r: 0.9, g: 0.95, b: 1, a: 0.5 }); }
    b.follow = 14; b.hx = p.x; b.hz = p.z; this.last = k;
  }

  /* ---------------------------------------------------------------- boats and balloons */
  private park(x: number, z: number, yaw: number) { this.boat = { x, z, yaw }; const G = this.g; if (this.boatThing) G.scene.remove(this.boatThing.root); const m = new Skiff(); m.root.position.set(x, SEA, z); m.root.rotation.y = yaw; G.scene.add(m.root); this.boatThing = { kind: 'thing', what: 'skiff', tile: -1, id: 'mine', b: { x, y: SEA, z, vis: SEA }, hy: 0.5, rad: 1.1, root: m.root, m }; }
  restore() { if (this.boat) this.park(this.boat.x, this.boat.z, this.boat.yaw); }
  get parked() { return this.boatThing; }
  board(t: Thing) {
    const G = this.g; if (this.ride) return; if (t.what === 'balloon') { G.ui.map('balloon', t.id); return; }
    if (t === this.boatThing) { G.scene.remove(t.root); this.boatThing = null; } const m = new Skiff(); G.scene.add(m.root); this.sit({ kind: 'skiff', m }); Object.assign(G.pb, { x: t.b.x, y: SEA, z: t.b.z, vx: 0, vy: 0, vz: 0, vis: SEA }); G.pyaw = t.root.rotation.y; audio.place('wood'); audio.splash(0.5); if (!G.told.has('skiff')) { G.told.add('skiff'); G.ui.toast(G.touchy ? 'Steer with the stick. Tap Off near land' : 'She sails on the mist. T near land to step ashore'); }
  }
  fly(from: string, to: string) { const G = this.g, a = fitAt(from, 'pad')!, b = fitAt(to, 'pad'); if (!b || this.ride) return; const m = new Balloon(siteById(from)!.seed & 3); G.scene.add(m.root); G.props.gone = from; this.sit({ kind: 'balloon', m }); Object.assign(G.pb, { x: a[0] + 0.5, z: a[1] + 0.5 }); this.trip = { from: a, to: b, id: to, t: 0, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; audio.burner(); G.ui.toast(`Next stop, ${siteById(to)!.name}. ${G.touchy ? 'Tap Off' : 'Press T'} to nap until then`); }
  private skip() { const T = this.trip; if (!T) return; this.trip = null; const G = this.g; G.warp(T.to[0] + 2.5, T.to[1] + 3.5, () => this.land()); }
  private land() { const G = this.g, r = this.ride; this.trip = null; if (r?.kind === 'balloon') { this.ride = null; G.scene.remove(r.m.root); G.props.gone = ''; G.pb.r = 0.26; G.pb.h = 1.15; G.pip.astride = 0; G.ui.ride(''); } }

  /* ---------------------------------------------------------------- driving */
  /** mx,mz is where the player is pushing, in world space */
  drive(dt: number, mx: number, mz: number, run: boolean, up: boolean, down: boolean) {
    const G = this.g, r = this.ride!, p = G.pb, l = Math.hypot(mx, mz); if (r.kind === 'balloon') this.balloon(dt, r); else if (r.kind === 'skiff') this.sail(dt, r, mx, mz, run); else if (this.flying) this.soar(dt, r, mx, mz, run, up, down);
    else {
      const horse = r.kind === 'horse', top = horse ? (run ? 11 : 7) : r.kind === 'dragon' ? (run ? 6.5 : 4.2) : 2.2, wet = p.water ? 0.45 : 1, to = l > 0.1 ? Math.atan2(mx, mz) : G.pyaw, was = G.pyaw; G.pyaw = turn(G.pyaw, to, damp(horse ? 7.5 : 4, dt)); const al = clamp(Math.cos(to - G.pyaw)); this.speed += ((l > 0.1 ? top * wet * Math.min(1, l) * (0.35 + 0.65 * al) : 0) - this.speed) * damp(horse ? 3.4 : 3, dt); if (l < 0.1 && this.speed < 0.15) this.speed = 0;
      p.vx = Math.sin(G.pyaw) * this.speed; p.vz = Math.cos(G.pyaw) * this.speed; if (up && r.kind === 'dragon') { this.flying = true; this.vy = 7; p.ground = false; audio.flap(1.4); for (let i = 0; i < 14; i++) G.puffs.dust(p.x + (Math.random() - 0.5) * 2, p.y, p.z + (Math.random() - 0.5) * 2, 2); return; }
      if (up && horse && (p.ground || p.water)) { p.vy = 9.6; p.ground = false; audio.jump(); } const land = moveBody(G.w, p, dt); if (p.blocked && p.ground && l > 0.1 && p.hitH > 0.6 && p.hitH <= (horse ? 2.05 : 1.1)) { p.vy = p.hitH > 1.1 ? 9.8 : 7.6; p.ground = false; } if (p.blocked) this.speed *= 0.9; if (land > 3) { audio.land(G.matUnder(p), clamp((land - 3) / 12)); G.puffs.dust(p.x, p.y, p.z, 5); } if (land < 0) audio.splash(1);
      if (p.ground && this.speed > 1) { this.hoof += this.speed * dt; if (this.hoof > (horse ? 1.35 : 1.3)) { this.hoof = 0; if (horse) audio.hoof(G.matUnder(p), run ? 1 : 0); else audio.land(G.matUnder(p), 0.15); if (run) G.puffs.dust(p.x - Math.sin(G.pyaw) * 0.6, p.y, p.z - Math.cos(G.pyaw) * 0.6, 2); } }
      this.bank += (clamp((((G.pyaw - was + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / Math.max(dt, 1e-3) / 3, -1, 1) - this.bank) * damp(5, dt); r.m.update(dt, this.speed, r.kind === 'dragon' ? 0 : !p.ground, 0, this.bank);
    }
    const s = r.m.seat ?? 0.05, m = r.m.root; if (r.kind !== 'balloon') { m.position.set(p.x, r.kind === 'skiff' ? p.y : p.vis, p.z); m.rotation.y = G.pyaw; } if (r.beast) { Object.assign(r.beast.b, { x: p.x, y: p.y, z: p.z, vis: p.vis }); r.beast.yaw = G.pyaw; } this.seatY = s; void Horse; void Dragon; void Mossback;
  }
  seatY = 0;
  private soar(dt: number, r: Ride, mx: number, mz: number, run: boolean, up: boolean, down: boolean) {
    const G = this.g, p = G.pb, w = G.w, l = Math.hypot(mx, mz), was = G.pyaw; if (l > 0.1) G.pyaw = turn(G.pyaw, Math.atan2(mx, mz), damp(2.6, dt)); const rate = (((G.pyaw - was + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / Math.max(dt, 1e-3); this.bank += (clamp(-rate / 1.7, -1, 1) - this.bank) * damp(4, dt); const top = run && !down ? 25 : 17; this.speed += ((l > 0.1 ? top * Math.min(1, l) : 1.2) - this.speed) * damp(l > 0.1 ? 1.1 : 1.5, dt);
    const sx = Math.sin(G.pyaw), sz = Math.cos(G.pyaw); let want = up ? 9.5 : down ? -9.5 : Math.sin(G.now * 1.3) * 0.25; // rise over whatever is coming
    if (!down || this.speed > 6) { let hi = 0; for (const d of [2, 5, 9, 13]) { const x = Math.floor(p.x + sx * d), z = Math.floor(p.z + sz * d); if (w.loaded(x, z)) hi = Math.max(hi, w.top(x, z) + (d < 6 ? 2.2 : 1.6) - d * 0.08); } if (this.speed > 3 && p.y < hi) want = Math.max(want, Math.min(16, (hi - p.y) * 3.2 + 3)); } if (p.y > CEIL && want > 0) want = 0; this.vy += (want - this.vy) * damp(3.6, dt);
    const free = (x: number, y: number, z: number) => { for (let k = Math.floor(z - 0.6); k <= Math.floor(z + 0.6); k++) for (let i = Math.floor(x - 0.6); i <= Math.floor(x + 0.6); i++) for (let j = Math.floor(y + 0.05); j <= Math.floor(y + 1.8); j++) if (SOLID[w.get(i, j, k)]) return false; return true; };
    const nx = p.x + sx * this.speed * dt, nz = p.z + sz * this.speed * dt, stuck = !free(p.x, p.y, p.z); if (stuck || free(nx, p.y, p.z)) p.x = nx; else { this.speed *= 0.86; this.vy = Math.max(this.vy, 5); } if (stuck || free(p.x, p.y, nz)) p.z = nz; else { this.speed *= 0.86; this.vy = Math.max(this.vy, 5); } const ny = p.y + this.vy * dt;
    if (this.vy >= 0 || stuck || free(p.x, ny, p.z)) p.y = Math.max(w.loaded(p.x, p.z) && w.top(Math.floor(p.x), Math.floor(p.z)) > 4 ? 9 : SEA + 0.4, ny); else if (down || this.vy < -2) { this.flying = false; p.ground = true; p.y = Math.floor(ny + 1); p.vy = 0; this.speed = Math.min(this.speed, 4); audio.land(G.matUnder(p), 0.7); for (let i = 0; i < 10; i++) G.puffs.dust(p.x + (Math.random() - 0.5) * 2, p.y, p.z + (Math.random() - 0.5) * 2, 2); G.shake = 0.12; } else this.vy = 0;
    p.vis = p.y; p.vx = sx * this.speed; p.vz = sz * this.speed; p.vy = 0; r.m.update(dt, this.speed, 1, clamp(this.vy / 9, -1, 1), this.bank); const gl = this.speed > 14 && this.vy < 1; this.beat -= dt; if (this.beat < 0) { this.beat = this.vy > 1.5 ? 0.42 : gl ? 1.9 : 0.62; audio.flap(this.vy > 1.5 ? 1 : 0.6); } if (this.speed > 12 && Math.random() < dt * 14) G.puffs.add(p.x - sx * 2 + (Math.random() - 0.5) * 3, p.y + 0.6, p.z - sz * 2 + (Math.random() - 0.5) * 3, { vx: -sx * 2, vy: 0.1, vz: -sz * 2, s0: 0.05, s1: 0.3, max: 0.9, a: 0.18 });
  }
  private sail(dt: number, r: Ride, mx: number, mz: number, run: boolean) {
    const G = this.g, p = G.pb, w = G.w, l = Math.hypot(mx, mz), was = G.pyaw; if (l > 0.1) G.pyaw = turn(G.pyaw, Math.atan2(mx, mz), damp(1.9, dt)); const rate = (((G.pyaw - was + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / Math.max(dt, 1e-3); this.speed += ((l > 0.1 ? (run ? 15 : 10.5) * l : 0) - this.speed) * damp(l > 0.1 ? 0.9 : 0.7, dt); const sx = Math.sin(G.pyaw), sz = Math.cos(G.pyaw);
    const hit = (x: number, z: number) => { for (const [a, b] of [[0, 0], [sx * 1.3, sz * 1.3], [-sx * 1.1, -sz * 1.1], [sz * 0.6, -sx * 0.6], [-sz * 0.6, sx * 0.6]]) for (const y of [18, 19, 20]) if (SOLID[w.get(Math.floor(x + a), y, Math.floor(z + b))]) return true; return false; };
    const nx = p.x + sx * this.speed * dt, nz = p.z + sz * this.speed * dt, stuck = hit(p.x, p.z), bump = (q: boolean) => { if (q && this.speed > 3) { audio.bonk(); G.shake = 0.1; } if (q) this.speed *= 0.6; }; if (stuck || !hit(nx, p.z)) p.x = nx; else bump(true); if (stuck || !hit(p.x, nz)) p.z = nz; else bump(true); p.y = p.vis = SEA; p.vx = sx * this.speed; p.vz = sz * this.speed; p.vy = 0; r.m.update(dt, this.speed, clamp(rate, -1, 1));
    if (this.speed > 1.5 && Math.random() < dt * (6 + this.speed * 2)) { const s = Math.random() < 0.5 ? 1 : -1; G.puffs.add(p.x + sx * 1.1 + sz * s * 0.5, SEA - 0.25, p.z + sz * 1.1 - sx * s * 0.5, { vx: sz * s * 1.1, vy: 0.25, vz: -sx * s * 1.1, s0: 0.12, s1: 0.75, max: 1.8, r: 0.85, g: 0.93, b: 1, a: 0.3, wob: 0.15 }); } this.beat -= dt; if (this.speed > 3 && this.beat < 0) { this.beat = 1.6 + Math.random(); audio.splash(0.22); }
  }
  private balloon(dt: number, r: Ride) {
    const G = this.g, T = this.trip, p = G.pb; if (!T) return; const dur = T.len / 22 + 9; T.t += dt; const k = clamp(T.t / dur), q = smooth(0.06, 0.94, k), y0 = G.w.loaded(T.from[0], T.from[1]) ? 21 : 21, h = Math.min(smooth(0, 5.5, T.t), smooth(0, 5.5, dur - T.t)); const x = lerp(T.from[0] + 0.5, T.to[0] + 0.5, q), z = lerp(T.from[1] + 0.5, T.to[1] + 0.5, q); let gy = y0; if (h < 0.4) { const t = G.w.top(Math.floor(x), Math.floor(z)); if (t > 8) gy = t + 1; } const y = lerp(gy, 57 + Math.sin(G.now * 0.4) * 1.2, h);
    p.vx = (x - p.x) / Math.max(dt, 1e-3); p.vz = (z - p.z) / Math.max(dt, 1e-3); p.x = x; p.z = z; p.y = p.vis = y; p.vy = 0; r.m.root.position.set(x, y, z); r.m.root.rotation.y = 0.6 + T.t * 0.03; r.m.update(dt); this.beat -= dt; if (this.beat < 0) { this.beat = T.t < 6 ? 1.3 : 3 + Math.random() * 3; r.m.burn = 0.8; audio.burner(); } if (k >= 1) { this.land(); const f = this.footing(1.4, 5, Math.floor(y) - 3, Math.floor(y) + 3); if (f) { Object.assign(p, { x: f[0], y: f[1] + 0.05, z: f[2], vx: 0, vz: 0 }); p.vis = p.y; } audio.arrive(); }
  }
  /** docks near enough to be worth pointing at */
  static moorings() { return allDocks().map((d) => ({ id: d.id, at: mooring(d) })); }
}
export type { Body };
