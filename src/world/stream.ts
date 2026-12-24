import * as THREE from 'three';
import WorkerCtor from './worker?worker&inline';
import { Done, Job, run } from './jobs';
import { CS, H, LW, MASK, TS, World, tkey, tidx } from './world';
import { Ent } from './terrain';
import { Lamp } from './light';
import { FT } from '../mesh/far';
import { release, solidGeometry, waterGeometry } from '../mesh/three';
import { sitesIn } from './atlas';
import { MP } from './chart';

const M = 13, RW = CS + M * 2, CN = LW / CS;
interface Chunk { cx: number; cz: number; mesh: THREE.Mesh | null; water: THREE.Mesh | null; want: number; got: number; lit: number; litWant: number; busy: boolean; edited: boolean; cover: number; ready: boolean; stale: boolean; lo: boolean; fails: number }
interface Far { fx: number; fz: number; mesh: THREE.Mesh | null; ready: boolean; busy: boolean; want: number; got: number }
interface W1 { post(j: Job, tr: ArrayBuffer[]): void; load: number }

/** 3D light textures that slide with the player, 128×128 columns, repeating. */
export class LightRing {
  a = new Uint8Array(LW * LW * H * 4); b = new Uint8Array(LW * LW * H * 4); texA = this.mk(this.a); texB = this.mk(this.b); private sa = this.mk(new Uint8Array(CS * CS * H * 4), CS); private sb = this.mk(new Uint8Array(CS * CS * H * 4), CS); private at = new THREE.Vector3();
  constructor() { this.a.fill(200); this.b.fill(0); }
  private mk(d: Uint8Array, n = LW) { const t = new THREE.Data3DTexture(d as Uint8Array<ArrayBuffer>, n, n, H); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
  put(r: THREE.WebGLRenderer, cx: number, cz: number, a: Uint8Array, b: Uint8Array) {
    const X = (cx & (CN - 1)) * CS, Z = (cz & (CN - 1)) * CS; for (let y = 0; y < H; y++) for (let z = 0; z < CS; z++) { const s = (y * CS + z) * CS * 4, o = ((y * LW + Z + z) * LW + X) * 4; this.a.set(a.subarray(s, s + CS * 4), o); this.b.set(b.subarray(s, s + CS * 4), o); }
    this.at.set(X, Z, 0); this.sa.image.data = a as any; r.copyTextureToTexture(this.sa, this.texA, null, this.at); this.sb.image.data = b as any; r.copyTextureToTexture(this.sb, this.texB, null, this.at);
  }
  private i(x: number, y: number, z: number) { return ((Math.max(0, Math.min(H - 1, y)) * LW + (z & (LW - 1))) * LW + (x & (LW - 1))) * 4; }
  lampAt(x: number, y: number, z: number) { const i = this.i(x, y, z), b = this.b; return Math.max(b[i], b[i + 1], b[i + 2]) / 255; }
  skyAt(x: number, y: number, z: number) { return this.a[this.i(x, y, z) + 3] / 255; }
}

/** Keeps the right pieces of the world around the player: voxels near, detail nearer, a light skin far away. */
export class Stream {
  group = new THREE.Group(); waterGroup = new THREE.Group(); farGroup = new THREE.Group();
  light = new LightRing(); lamps = new Map<number, Lamp[]>();
  cover = new Uint8Array(CN * CN); coverTex: THREE.DataTexture; landTex: THREE.DataTexture;
  near = 52; sharp = 27; far = 160; detail = 1; fast = false; tris = 0;
  onTile: (tx: number, tz: number, e: Ent[]) => void = () => {}; onGone: (tx: number, tz: number) => void = () => {}; onRebuilt: () => void = () => {};
  private tiles = new Map<number, { tx: number; tz: number; ready: boolean }>(); private chunks = new Map<number, Chunk>(); private fars = new Map<number, Far>();
  private pool: W1[] = []; private jobs = new Map<number, { done: (d: any) => void; w: W1 }>(); private n = 1; private inbox: Done[] = []; private px = 0; private pz = 0; private scan = 0; private maps = new Map<string, (p: Uint8ClampedArray) => void>(); private mapQ: [number, number][] = [];
  constructor(public w: World, public r: THREE.WebGLRenderer, public mat: THREE.Material, public farMat: THREE.Material, public waterMat: THREE.Material) {
    r.initTexture(this.light.texA); r.initTexture(this.light.texB);
    this.coverTex = new THREE.DataTexture(this.cover, CN, CN, THREE.RedFormat); this.coverTex.wrapS = this.coverTex.wrapT = THREE.RepeatWrapping; this.coverTex.unpackAlignment = 1; this.coverTex.needsUpdate = true;
    this.landTex = new THREE.DataTexture(w.land, 128, 128, THREE.RedFormat); this.landTex.wrapS = this.landTex.wrapT = THREE.RepeatWrapping; this.landTex.magFilter = this.landTex.minFilter = THREE.LinearFilter; this.landTex.unpackAlignment = 1; this.landTex.needsUpdate = true;
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)); try { for (let i = 0; i < n; i++) this.pool.push(this.spawn(new WorkerCtor())); } catch { this.pool = []; } if (!this.pool.length) this.pool.push(this.local());
  }
  private spawn(k: Worker): W1 { const w: W1 = { load: 0, post: (j, tr) => k.postMessage(j, tr) }; k.onmessage = (e) => { if (e.data.t === 'fail') { console.error('worker', e.data.msg); this.settle(e.data.n)?.done(null); return; } this.inbox.push(e.data); }; k.onerror = (e) => { e.preventDefault(); if (this.pool.includes(w)) { this.pool = this.pool.filter((q) => q !== w); if (!this.pool.length) this.pool.push(this.local()); for (const [n, j] of this.jobs) if (j.w === w) { this.jobs.delete(n); j.done(null); } } }; return w; }
  /** no workers here: do the same work in small sips on the main thread */
  private local(): W1 { return { load: 0, post: (j) => { setTimeout(() => this.inbox.push(run(j)), 0); } }; }
  private settle(n: number) { const j = this.jobs.get(n); if (j) { this.jobs.delete(n); j.w.load--; } return j; }
  private send(w: W1, j: any, tr: ArrayBuffer[], done: (d: any) => void) { j.n = this.n++; this.jobs.set(j.n, { done, w }); w.load++; w.post(j, tr); }
  /** pieces of one region always go to the same worker, which remembers what it has already grown there */
  private owner(x: number, z: number) { const s = sitesIn(x, z, x + 1, z + 1)[0]; const k = s && s.r > 20 ? s.x * 7 + s.z * 13 : (x >> 6) * 31 + (z >> 6) * 17; return this.pool[((k % this.pool.length) + this.pool.length) % this.pool.length]; }
  private idle() { let b = this.pool[0]; for (const w of this.pool) if (w.load < b.load) b = w; return b; }
  private ck = (cx: number, cz: number) => tkey(cx, cz);

  /** an edit at this cell: remesh what touches it, relight what might see it */
  mark(x: number, z: number) {
    for (let j = -M; j <= M; j += M) for (let i = -M; i <= M; i += M) { const c = this.chunks.get(this.ck((x + i) >> 3, (z + j) >> 3)); if (c) { c.litWant++; c.edited = true; } }
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = this.chunks.get(this.ck((x + i) >> 3, (z + j) >> 3)); if (c) { c.want++; c.edited = true; } }
    const f = this.fars.get(tkey(Math.floor(x / FT), Math.floor(z / FT))); if (f) f.want++;
  }
  setDetail(k: number, near: number, far: number, sharp = 27) { this.sharp = sharp; if (k !== this.detail) for (const c of this.chunks.values()) c.stale = true; this.detail = k; this.near = near; this.far = far; }

  /** how much of the area within `r` blocks is ready to be seen, 0..1 */
  ready(x: number, z: number, r: number) { let n = 0, t = 0; for (let cz = (z - r) >> 3; cz <= (z + r) >> 3; cz++) for (let cx = (x - r) >> 3; cx <= (x + r) >> 3; cx++) { if (Math.hypot(cx * 8 + 4 - x, cz * 8 + 4 - z) > r) continue; t++; if (this.chunks.get(this.ck(cx, cz))?.ready) n++; } return t ? n / t : 1; }

  update(px: number, pz: number, dt: number, budget = 3) {
    this.px = px; this.pz = pz; let did = false, solid = 0;
    while (this.inbox.length && (budget > 0 || this.inbox[0].t === 'gen')) { let i = this.inbox.findIndex((d) => d.t === 'gen'); if (i < 0) i = 0; const d = this.inbox.splice(i, 1)[0]; if (d.t !== 'gen') budget--; const j = this.settle(d.n); j?.done(d); if (d.t === 'chunk') { solid++; did = true; } }
    if (solid || did) this.onRebuilt();
    let cov = false; for (const c of this.chunks.values()) if (c.ready && (c.cover < 1 || this.cover[((c.cz & (CN - 1)) * CN) + (c.cx & (CN - 1))] !== 255)) { c.cover = Math.min(1, c.cover + dt * 2.6); this.cover[((c.cz & (CN - 1)) * CN) + (c.cx & (CN - 1))] = c.cover * 255; cov = true; } if (cov) this.coverTex.needsUpdate = true;
    if (this.w.landDirty) { this.w.landDirty = false; this.landTex.needsUpdate = true; }
    this.plan();
  }
  private plan() {
    const { px, pz, w } = this; if (++this.scan % 30 === 0) this.forget(); const cap = this.fast ? 3 : 2; if (this.pool.every((q) => q.load >= cap)) return;
    // 1. anything the player has just changed
    for (const c of this.chunks.values()) if (c.edited && !c.busy && (c.want !== c.got || c.litWant !== c.lit)) { this.chunk(c, this.idle()); }
    // 2. nearest missing thing first
    const T = this.near + M + 9, best: { d: number; go: (w: W1) => void; own: W1 | null }[] = [], free = this.pool.reduce((a, q) => a + Math.max(0, cap - q.load), 0); if (!free) return;
    const push = (d: number, go: (w: W1) => void, own: W1 | null) => { if (own && own.load >= cap + 1) return; if (best.length < free * 3 || d < best[best.length - 1].d) { let i = best.length; while (i > 0 && best[i - 1].d > d) i--; best.splice(i, 0, { d, go, own }); if (best.length > free * 3) best.pop(); } };
    for (let tz = Math.floor((pz - T) / TS); tz <= Math.floor((pz + T) / TS); tz++) for (let tx = Math.floor((px - T) / TS); tx <= Math.floor((px + T) / TS); tx++) { const k = tkey(tx, tz); if (this.tiles.has(k)) continue; const d = Math.max(Math.abs(tx * TS + 8 - px), Math.abs(tz * TS + 8 - pz)); if (d < T + 4) push(d - 16, (q) => this.gen(tx, tz, q), this.owner(tx * TS, tz * TS)); }
    const R = this.near; for (let cz = Math.floor((pz - R) / CS); cz <= Math.floor((pz + R) / CS); cz++) for (let cx = Math.floor((px - R) / CS); cx <= Math.floor((px + R) / CS); cx++) {
      const d = Math.hypot(cx * CS + 4 - px, cz * CS + 4 - pz); if (d > R) continue; const c = this.chunks.get(this.ck(cx, cz)); if (c && !c.busy && !c.stale && c.ready && (c.lo ? d < this.sharp && !this.fast : d > this.sharp + 16)) c.stale = true; if (c && (c.busy || (c.got === c.want && c.lit === c.litWant && !c.stale))) continue; const x0 = cx * CS - M, z0 = cz * CS - M; if (!(w.loaded(x0, z0) && w.loaded(x0 + RW - 1, z0) && w.loaded(x0, z0 + RW - 1) && w.loaded(x0 + RW - 1, z0 + RW - 1) && w.loaded(x0 + 16, z0) && w.loaded(x0, z0 + 16) && w.loaded(x0 + 16, z0 + 16) && w.loaded(x0 + 16, z0 + RW - 1) && w.loaded(x0 + RW - 1, z0 + 16))) continue;
      push(c?.stale && c.got === c.want ? d + (c.lo && d < this.sharp ? 60 : 300) : d, (q) => { let c = this.chunks.get(this.ck(cx, cz)); if (!c) { c = { cx, cz, mesh: null, water: null, want: 1, got: 0, lit: 0, litWant: 1, busy: false, edited: false, cover: 0, ready: false, stale: false, lo: false, fails: 0 }; this.chunks.set(this.ck(cx, cz), c); } this.chunk(c, q); }, null);
    }
    const F = this.far; for (let fz = Math.floor((pz - F) / FT); fz <= Math.floor((pz + F) / FT); fz++) for (let fx = Math.floor((px - F) / FT); fx <= Math.floor((px + F) / FT); fx++) { const d = Math.hypot(fx * FT + 16 - px, fz * FT + 16 - pz); if (d > F + 16) continue; const f = this.fars.get(tkey(fx, fz)); if (f && (f.busy || f.got === f.want)) continue; push(d + (f ? 500 : 45), (q) => this.farTile(fx, fz, q), this.owner(fx * FT, fz * FT)); }
    if (this.mapQ.length) push(260, (q) => { const [mx, mz] = this.mapQ.shift()!; this.send(q, { t: 'map', mx, mz }, [], (d) => { const k = mx + ',' + mz; this.maps.get(k)?.(d?.px ?? new Uint8ClampedArray(MP * MP * 4)); this.maps.delete(k); }); }, null);
    for (const b of best) { const q = b.own ?? this.idle(); if (q.load < cap) b.go(q); }
  }
  private gen(tx: number, tz: number, q: W1) {
    const k = tkey(tx, tz), t = { tx, tz, ready: false }; this.tiles.set(k, t);
    this.send(q, { t: 'gen', tx, tz }, [], (d) => { if (!d) { this.tiles.delete(k); return; } if (this.tiles.get(k) !== t) return; this.w.put(tx, tz, d.id, d.meta); t.ready = true; this.onTile(tx, tz, d.ents); });
  }
  private chunk(c: Chunk, q: W1) {
    const geo = c.got !== c.want || c.stale, want = c.want, lw = c.litWant, lo = Math.hypot(c.cx * CS + 4 - this.px, c.cz * CS + 4 - this.pz) > this.sharp + (c.lo ? 0 : 8) || this.fast, [id, meta] = this.w.region(c.cx * CS - M, c.cz * CS - M, RW); c.busy = true; c.stale = false; c.edited = false;
    this.send(q, { t: 'chunk', cx: c.cx, cz: c.cz, w: RW, m: M, id, meta, detail: this.detail, lo, geo }, [id.buffer as ArrayBuffer, meta.buffer as ArrayBuffer], (d) => {
      c.busy = false; if (this.chunks.get(this.ck(c.cx, c.cz)) !== c) return; if (!d) { if (++c.fails > 3) { c.got = want; c.lit = lw; c.ready = true; } return; } c.fails = 0; c.lit = lw; if (c.lit !== c.litWant) c.edited = true; this.light.put(this.r, c.cx, c.cz, d.a, d.b); this.lamps.set(this.ck(c.cx, c.cz), d.lamps); if (!geo) return; c.got = want; c.lo = lo; if (c.got !== c.want) c.edited = true;
      c.mesh = this.swap(c.mesh, d.geo ? solidGeometry(d.geo) : null, this.mat, this.group); c.water = this.swap(c.water, d.water ? waterGeometry(d.water) : null, this.waterMat, this.waterGroup); if (c.water) c.water.renderOrder = 5; c.ready = true;
    });
  }
  private farTile(fx: number, fz: number, q: W1) {
    const k = tkey(fx, fz); let f = this.fars.get(k); if (!f) this.fars.set(k, (f = { fx, fz, mesh: null, ready: false, busy: false, want: 1, got: 0 })); const F = f, want = f.want; f.busy = true; const edits: [number, number, number, number][] = [];
    for (let tz = (fz * FT - 2) >> 4; tz <= (fz * FT + FT + 1) >> 4; tz++) for (let tx = (fx * FT - 2) >> 4; tx <= (fx * FT + FT + 1) >> 4; tx++) { const e = this.w.edits.get(tkey(tx, tz)); if (e) for (const [i, v] of e) edits.push([tx * TS + (i & 15), (i / 256) | 0, tz * TS + ((i >> 4) & 15), v]); }
    this.send(q, { t: 'far', fx, fz, edits }, [], (d) => { F.busy = false; if (this.fars.get(k) !== F || !d) return; F.got = want; F.ready = true; F.mesh = this.swap(F.mesh, d.geo ? solidGeometry(d.geo) : null, this.farMat, this.farGroup); this.onRebuilt(); });
  }
  private swap(old: THREE.Mesh | null, geo: THREE.BufferGeometry | null, mat: THREE.Material, grp: THREE.Group): THREE.Mesh | null {
    if (!geo) { if (old) { grp.remove(old); old.geometry.dispose(); } return null; } release(geo); if (old) { old.geometry.dispose(); old.geometry = geo; return old; } const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; grp.add(m); return m;
  }
  private forget() {
    const { px, pz } = this; this.tris = 0;
    for (const [k, t] of this.tiles) if (Math.max(Math.abs(t.tx * TS + 8 - px), Math.abs(t.tz * TS + 8 - pz)) > 116) { this.tiles.delete(k); if (t.ready) this.onGone(t.tx, t.tz); }
    for (const [k, c] of this.chunks) if (Math.hypot(c.cx * CS + 4 - px, c.cz * CS + 4 - pz) > this.near + 9) { this.chunks.delete(k); this.lamps.delete(k); c.mesh = this.swap(c.mesh, null, this.mat, this.group); c.water = this.swap(c.water, null, this.waterMat, this.waterGroup); const i = ((c.cz & (CN - 1)) * CN) + (c.cx & (CN - 1)); if (this.cover[i] && c.cover) { this.cover[i] = 0; this.coverTex.needsUpdate = true; } } else if (c.mesh) this.tris += (c.mesh.geometry.index?.count ?? 0) / 3;
    for (const [k, f] of this.fars) if (Math.hypot(f.fx * FT + 16 - px, f.fz * FT + 16 - pz) > this.far + 60) { this.fars.delete(k); f.mesh = this.swap(f.mesh, null, this.farMat, this.farGroup); }
  }
  /** throw everything away after a long jump */
  jump() { for (const [, t] of this.tiles) if (t.ready) this.onGone(t.tx, t.tz); this.tiles.clear(); const x = this.px, z = this.pz; this.px = 1e7; this.pz = 1e7; this.forget(); this.px = x; this.pz = z; this.cover.fill(0); this.coverTex.needsUpdate = true; }
  chart(mx: number, mz: number, f: (p: Uint8ClampedArray) => void) { this.maps.set(mx + ',' + mz, f); this.mapQ.push([mx, mz]); }
  get busyJobs() { return this.jobs.size + this.inbox.length; }
}
void MASK; void tidx;
