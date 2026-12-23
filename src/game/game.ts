import * as THREE from 'three';
import { B, BLOCKS, OPAQUE, SOLID, isLeaf } from '../world/blocks';
import { H, W, World, idx } from '../world/world';
import { Sites, generate } from '../world/gen';
import { LightVolume } from '../world/light';
import { Chunks } from '../mesh/chunks';
import { RGB, hex, mixc } from '../mesh/geo';
import { U, makeDetailTexture } from '../render/globals';
import { waterMaterial, worldMaterial } from '../render/materials';
import { LAYER, Pipeline, QUALITY } from '../render/pipeline';
import { makeBackdrop } from '../render/backdrop';
import { applySky, skyState } from '../render/sky';
import { Figure, GloamModel, Hen, Look, Sheep, blockMesh, flat, stuffMesh, toolMesh } from '../entities/figure';
import { Body, body, moveBody } from '../entities/physics';
import { Birds, Chips, Puffs, makeSails } from '../fx/fx';
import { audio } from '../audio/audio';
import { ITEMS, Inventory, RECIPES, Recipe, TOOLS } from './items';
import { WaterSim } from './watersim';
import { Errands } from './errands';
import { clamp, damp, h01, lerp } from '../core/rng';

interface Drop { m: THREE.Mesh; b: Body; key: string; age: number; dead: boolean }
interface Folk { f: Figure; b: Body; home: [number, number]; r: number; tx: number; tz: number; wait: number; yaw: number; voice: number; say: number }
interface Beast { k: 'sheep' | 'hen'; m: Sheep | Hen; b: Body; tx: number; tz: number; wait: number; yaw: number; scare: number; hx: number; hz: number }
interface Gloam { m: GloamModel; b: Body; hp: number; hop: number; hurt: number; fade: number }
export interface Hit { x: number; y: number; z: number; nx: number; ny: number; nz: number; id: number; reach: boolean }

const PIP: Look = { skin: 0, coat: hex(0xb9781f), under: hex(0x5a6b58), trim: hex(0x2f7d80), hat: 'hood', hair: hex(0x7a4a2c), scale: 1.12 };
const FOLK: Look[] = [
  { skin: 1, coat: hex(0x7b5d8c), under: hex(0x4b4458), trim: hex(0xd8c49a), hat: 'straw', hair: hex(0x4a3020) }, { skin: 0, coat: hex(0x5f7f4c), under: hex(0x6a5238), trim: hex(0xb8432e), hat: 'cap', hair: hex(0xb0733a) },
  { skin: 2, coat: hex(0xb8583a), under: hex(0x3f4a58), trim: hex(0xb08a4c), hat: 'scarf', hair: hex(0x241a16) }, { skin: 3, coat: hex(0x4f6f8f), under: hex(0x50463c), trim: hex(0xc9a35a), hat: 'beard', hair: hex(0x9d958a), scale: 0.94 },
  { skin: 4, coat: hex(0xa98a4c), under: hex(0x5b3f34), trim: hex(0x4d7480), hat: 'bun', hair: hex(0x3a2418) }, { skin: 0, coat: hex(0x8a4048), under: hex(0x4c4a42), trim: hex(0xe0cf9a), hat: 'straw', hair: hex(0xd0a050), scale: 0.8 },
];
export const REACH = 5.6; const SAVE = 'thimblekeep.save.v1';

export class Game {
  w = new World(); sites!: Sites; light!: LightVolume; chunks!: Chunks; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(20, 1, 5, 1300); pipe: Pipeline; inv = new Inventory(); errands = new Errands(); sim!: WaterSim;
  chips!: Chips; puffs = new Puffs(); birds = new Birds(); sails!: THREE.Group;
  pip!: Figure; pb!: Body; pyaw = 0; hp = 6; hurtT = 0; safe: [number, number, number] = [0, 0, 0]; stepAcc = 0; toolShown = ''; dead = 0; best = 0; regen = 0;
  folk: Folk[] = []; beasts: Beast[] = []; gloams: Gloam[] = []; drops: Drop[] = [];
  // camera
  yaw = Math.PI / 4; yawT = Math.PI / 4; view = 25; viewT = 25; pitch = 0.62; focus = new THREE.Vector3(); shake = 0; mode: 'title' | 'play' = 'title'; titleT = 0; cut = 0;
  // input
  keys = new Set<string>(); mouse = { x: 0, y: 0, l: false, r: false, on: false }; stick = { x: 0, z: 0 }; jumpBuf = 0; coyote = 0; paused = false; touchBuild = false;
  hover: Hit | null = null; hoverBeast: Beast | Folk | Gloam | null = null; mine = { k: -1, p: 0, tick: 0 }; placeCd = 0; brackets!: THREE.Group; ghost: THREE.Mesh | null = null; ghostKey = ''; ghostMat = worldMaterial(false);
  photo = false; time = 0.31; dayLen = 780; freeze = false; now = 0; private queue: { t: number; f: () => void }[] = []; private emitT = 0; private growT = 0; private saveT = 0; private lampLevel = 1; cave = 0; lit = false;
  ui: { toast(s: string): void; hp(): void; bubble(o: THREE.Vector3, s: string, id: number): void; quest(done: string | null): void; pop(key: string): void; fade(v: number): void } = { toast() {}, hp() {}, bubble() {}, quest() {}, pop() {}, fade() {} };
  dropMat = flat(); private icons = new Map<string, string>(); flashMat: Figure | null = null;

  constructor(public r: THREE.WebGLRenderer) { this.pipe = new Pipeline(r); }

  async load(progress: (v: number, s: string) => void) {
    const tick = () => new Promise<void>((f) => setTimeout(f, 0)); progress(0.05, 'Raising the rock'); await tick();
    this.sites = generate(this.w); const saved = this.readSave(); if (saved) for (const [i, v] of saved.edits) { this.w.id[i] = v & 255; this.w.meta[i] = v >> 8; this.w.edits.set(i, v); }
    progress(0.2, 'Letting the light in'); await tick(); this.light = new LightVolume(this.w); this.light.buildAll(); U.uVolA.value = this.light.texA; U.uVolB.value = this.light.texB;
    progress(0.35, 'Mixing paint'); await tick(); U.uDetail.value = makeDetailTexture(); this.chunks = new Chunks(this.w, worldMaterial(true), waterMaterial());
    let i = 0; for (const p of this.chunks.buildAll()) if (++i % 6 === 0) { progress(0.4 + p * 0.5, 'Laying bricks, one by one'); await tick(); }
    this.traceRim(); this.scene.add(this.chunks.group, this.chunks.waterGroup, makeBackdrop()); this.fixLayers(); this.sim = new WaterSim(this.w);
    this.w.recording = true; this.w.listeners.push((x, y, z, was, now) => { this.light.changed(x, y, z, was, now); this.chunks.mark(x, z); if (was !== B.WATER || now !== B.WATER) this.sim.wake(x, y, z); }); this.chunks.onRebuilt = () => { this.fixLayers(); this.pipe.staticDirty = true; };
    this.populate(saved); this.makeBrackets(); progress(0.95, 'Waking the hens'); await tick(); this.makeIcons(); progress(1, 'Ready');
  }
  /** outline of the rock by direction, so cutaways show packed earth instead of the sky beyond */
  private traceRim() {
    const N = 128, d = new Float32Array(N); for (let i = 0; i < N; i++) { const a = ((i + 0.5) / N) * Math.PI * 2; let r = 39; for (; r > 6; r -= 0.5) { let n = 0; for (const y of [3, 6, 9, 12, 15]) if (OPAQUE[this.w.get(Math.floor(40 + Math.cos(a) * r), y, Math.floor(40 + Math.sin(a) * r))]) n++; if (n >= 4) break; } d[i] = r - 0.4; }
    const t = new THREE.DataTexture(d, N, 1, THREE.RedFormat, THREE.FloatType); t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; U.uRim.value = t;
  }
  private fixLayers() { this.chunks.waterGroup.children.forEach((o) => o.layers.set(LAYER.FX)); }
  private populate(saved: any) {
    const s = this.sites, sp = saved?.pos ?? s.spawn; this.pip = new Figure(PIP); this.pb = body(sp[0], sp[1] + 0.05, sp[2]); this.safe = [...(s.spawn as [number, number, number])]; this.scene.add(this.pip.root); this.pyaw = 0.8;
    if (saved) { this.inv.slots = saved.slots; this.inv.tools = new Set(saved.tools); this.errands.i = saved.err[0]; this.errands.n = saved.err[1]; this.time = saved.time; this.lit = !!saved.lit; this.hp = saved.hp ?? 6; }
    s.folk.forEach((o, i) => { const f = new Figure(FOLK[o.kind]); const y = this.groundY(o.x, o.z); this.folk.push({ f, b: body(o.x + 0.5, y, o.z + 0.5), home: [o.x + 0.5, o.z + 0.5], r: o.r, tx: o.x + 0.5, tz: o.z + 0.5, wait: h01(i, 1, 1) * 4, yaw: h01(i, 2, 1) * 6, voice: o.kind, say: 0 }); this.scene.add(f.root); });
    const beast = (k: 'sheep' | 'hen', x: number, z: number, i: number) => { const m = k === 'sheep' ? new Sheep(i % 5 === 4 ? 2 : i % 2) : new Hen(i); this.beasts.push({ k, m, b: body(x + 0.5, this.groundY(x, z), z + 0.5, k === 'sheep' ? 0.3 : 0.14, k === 'sheep' ? 0.7 : 0.4), tx: x, tz: z, wait: h01(i, 3, 1) * 4, yaw: h01(i, 4, 1) * 6, scare: 0, hx: x, hz: z }); this.scene.add(m.root); };
    s.sheep.forEach(([x, z], i) => beast('sheep', x, z, i)); s.hens.forEach(([x, z], i) => beast('hen', x, z, i));
    this.chips = new Chips(this.w); this.scene.add(this.chips.mesh, this.puffs.mesh, this.birds.group); this.sails = makeSails(flat()); this.sails.position.set(s.mill.x, s.mill.y + 0.1, s.mill.z + 2.95); this.scene.add(this.sails);
    this.focus.set(this.pb.x, this.pb.y + 1, this.pb.z);
  }
  /** surface height below any roof or canopy */
  groundY(x: number, z: number) { const g = 21; for (let d = 0; d < 14; d++) for (const y of [g + d, g - d]) if (y > 1 && y < H - 3 && SOLID[this.w.get(x, y - 1, z)] && !SOLID[this.w.get(x, y, z)] && !SOLID[this.w.get(x, y + 1, z)] && !isLeaf(this.w.get(x, y - 1, z))) return y; return g; }
  private makeBrackets() { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.6, 1.05), transparent: true, opacity: 0.9 }); const g = new THREE.Group(), a = 0.545, l = 0.17, t = 0.016; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let k = 0; k < 3; k++) { const s = [t, t, t]; s[k] = l; const p = [x * a, y * a, z * a]; p[k] -= [x, y, z][k] * (l / 2 - t / 2); const c = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), m); c.position.set(p[0], p[1], p[2]); c.layers.set(LAYER.FX); g.add(c); } g.visible = false; this.brackets = g; this.scene.add(g); }

  /* ---------------------------------------------------------------- icons */
  icon(key: string) { return this.icons.get(key) ?? ''; }
  itemMesh(key: string, mat: THREE.Material): THREE.Object3D { const it = ITEMS[key]; if (it.kind === 'tool') { const t = toolMesh(key, mat); return t; } return it.block ? blockMesh(it.block, it.meta ?? 0, mat) : stuffMesh(key, mat); }
  private makeIcons() {
    const S = 112, r = this.r, rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.86, 0.86, 0.86, -0.86, 0.1, 30), mat = worldMaterial(false), cv = document.createElement('canvas'), cx = cv.getContext('2d')!; cv.width = cv.height = S; const buf = new Uint8Array(S * S * 4);
    applySky(0.5); const sun = U.uSunDir.value.clone(); U.uSunDir.value.set(-0.25, 0.8, 0.62).normalize(); U.uFocusDist.value = 100; const keepS = U.uShadowM.value.clone(); U.uShadowM.value.makeTranslation(9, 9, 9); cam.layers.enableAll(); const O = new THREE.Vector3(40, 62, 40); cam.position.set(O.x + 7, O.y + 6, O.z + 7); cam.lookAt(O); cam.updateMatrixWorld();
    const f = (v: number) => { v = v / 255; v = v * 0.98; return 255 * Math.min(1, Math.pow(v, 1 / 2.05)); };
    for (const k of Object.keys(ITEMS)) { const m = this.itemMesh(k, mat); const g = new THREE.Group(); g.add(m); if (ITEMS[k].kind === 'tool') { const R = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), Up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), Bk = new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Bk, R.clone().sub(Up).multiplyScalar(Math.SQRT1_2), R.clone().add(Up).multiplyScalar(Math.SQRT1_2))); m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(Up, k.startsWith('spade') ? 1.1 : 0.4)); } g.updateMatrixWorld(true);
      { const inv = new THREE.Quaternion().copy(cam.quaternion).invert(), v = new THREE.Vector3(), lo = new THREE.Vector3(9, 9, 9), hi = new THREE.Vector3(-9, -9, -9); g.traverse((o) => { const ge = (o as THREE.Mesh).geometry; if (!ge) return; const q = ge.getAttribute('position'); for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q as THREE.BufferAttribute, i).applyMatrix4(o.matrixWorld).applyQuaternion(inv); lo.min(v); hi.max(v); } }); const ext = Math.max(hi.x - lo.x, hi.y - lo.y), f = Math.min(2.6, 1.6 / ext); g.scale.setScalar(f); v.addVectors(lo, hi).multiplyScalar(-0.5 * f); v.z = 0; g.position.copy(v.applyQuaternion(cam.quaternion)); }
      g.position.add(O); sc.add(g); const bright = U.uSunCol.value.clone(); U.uSunCol.value.multiplyScalar(0.42); const sky = U.uSky.value.clone(); U.uSky.value.multiplyScalar(0.62);
      r.setRenderTarget(rt); r.setClearColor(0, 0); r.autoClear = true; r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, buf); const im = cx.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4; im.data[b] = f(buf[a]); im.data[b + 1] = f(buf[a + 1]); im.data[b + 2] = f(buf[a + 2]); im.data[b + 3] = buf[a + 3]; } cx.putImageData(im, 0, 0); this.icons.set(k, cv.toDataURL('image/png')); sc.remove(g); U.uSunCol.value.copy(bright); U.uSky.value.copy(sky); }
    r.setRenderTarget(null); r.autoClear = false; rt.dispose(); U.uSunDir.value.copy(sun); U.uShadowM.value.copy(keepS); this.pipe.staticDirty = true;
  }

  /* ---------------------------------------------------------------- saving */
  private readSave(): any { try { const s = localStorage.getItem(SAVE); return s ? JSON.parse(s) : null; } catch { return null; } }
  save() { try { localStorage.setItem(SAVE, JSON.stringify({ edits: [...this.w.edits], pos: this.safe, slots: this.inv.slots, tools: [...this.inv.tools], err: [this.errands.i, this.errands.n], time: this.time, lit: this.lit, hp: this.hp })); } catch { /* storage may be unavailable */ } }
  hasSave() { return !!this.readSave(); }
  wipe() { try { localStorage.removeItem(SAVE); } catch { /* ignore */ } }

  after(t: number, f: () => void) { this.queue.push({ t: this.now + t, f }); }
  albedo(id: number): RGB { return BLOCKS[id].albedo; }

  /* ---------------------------------------------------------------- picking */
  private ray = new THREE.Raycaster(); private v2 = new THREE.Vector2();
  private inCut(x: number, y: number, z: number, leaf = false) { if (this.cut < 0.5) return false; const c = U.uCutPos.value, d = U.uCutDir.value, rx = x + 0.5 - c.x, ry = y + 0.5 - c.y, rz = z + 0.5 - c.z, t = rx * d.x + ry * d.y + rz * d.z; if (t < 0.45 || ry < (leaf ? -0.9 : 0.5)) return false; const px = rx - d.x * t, py = (ry - d.y * t) * 0.85, pz = rz - d.z * t; return Math.hypot(px, py, pz) < (2.0 + t * 0.14) * U.uCut.value; }
  pick() {
    this.hover = null; this.hoverBeast = null; if (!this.mouse.on || this.mode !== 'play' || this.paused) return; this.v2.set((this.mouse.x / innerWidth) * 2 - 1, 1 - (this.mouse.y / innerHeight) * 2); this.ray.setFromCamera(this.v2, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction; const w = this.w;
    // creatures first
    let bd = 0.42; const test = (e: any, y: number, rad: number) => { const px = e.b.x - o.x, py = e.b.vis + y - o.y, pz = e.b.z - o.z, t = px * d.x + py * d.y + pz * d.z, q = Math.hypot(px - d.x * t, py - d.y * t, pz - d.z * t) / rad; if (q < 1 && q * 0.42 < bd && Math.hypot(e.b.x - this.pb.x, e.b.z - this.pb.z) < 4.5) { bd = q * 0.42; this.hoverBeast = e; } };
    for (const g of this.gloams) test(g, 0.35, 0.6); for (const b of this.beasts) test(b, 0.3, b.k === 'sheep' ? 0.45 : 0.28); for (const f of this.folk) test(f, 0.6, 0.45);
    const start = Math.max(0, (H - o.y) / Math.min(-0.05, d.y)); const sx = o.x + d.x * start, sy = o.y + d.y * start - 0.001, sz = o.z + d.z * start;
    w.ray(sx, sy, sz, d.x, d.y, d.z, 140, (x, y, z, t, nx, ny, nz) => {
      const id = w.get(x, y, z); if (!id || id === B.WATER || y < 1) return false; if (this.inCut(x, y, z, isLeaf(id))) return false; const df = BLOCKS[id];
      if (!df.opaque && (df.plant || df.h < 1 || id === B.LANTERN || id === B.FENCE || id === B.FLAG || id === B.CAMPFIRE)) { const hh = df.plant ? 0.55 : id === B.CAMPFIRE ? 0.5 : id === B.LANTERN ? 1.1 : df.h, m = id === B.LANTERN || id === B.FENCE || id === B.FLAG ? 0.28 : 0.08; const lo = [x + m, y, z + m], hi = [x + 1 - m, y + hh, z + 1 - m], S = [sx, sy, sz], D = [d.x, d.y, d.z]; let t0 = 0, t1 = 1e9; for (let k = 0; k < 3; k++) { const a = (lo[k] - S[k]) / D[k], b = (hi[k] - S[k]) / D[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 > t1) return false; if (nx === 0 && nz === 0) ny = 1; }
      const p = this.pb, dist = Math.hypot(x + 0.5 - p.x, (y + 0.5 - p.y - 0.6) * 0.85, z + 0.5 - p.z); this.hover = { x, y, z, nx, ny, nz, id, reach: dist < REACH }; return true;
    });
  }

  /* ---------------------------------------------------------------- blocks */
  spawnDrop(key: string, x: number, y: number, z: number, pop = 1) { const m = this.itemMesh(key, this.dropMat) as THREE.Mesh; const it = ITEMS[key]; m.scale.setScalar(it.block ? 0.27 : 0.42); const g = m; g.traverse((o) => o.layers.set(LAYER.DYN)); this.scene.add(g); const b = body(x, y, z, 0.1, 0.2); b.vx = (Math.random() - 0.5) * 2 * pop; b.vz = (Math.random() - 0.5) * 2 * pop; b.vy = 3.2 * pop; this.drops.push({ m: g, b, key, age: Math.random() * 0.1, dead: false }); if (this.drops.length > 160) this.drops[0].dead = true; }
  dropsOf(id: number, m: number): [string, number][] {
    if (id === B.TILE) return [[['tile', 'tileteal', 'thatch'][m % 3], 1]]; if (id === B.WHEAT) return m === 0 ? [['grain', 1 + ((Math.random() * 2) | 0)]] : []; if (isLeaf(id)) return Math.random() < 0.1 ? [['sprout', 1]] : Math.random() < 0.18 ? [[BLOCKS[id].drop!, 1]] : []; if (id === B.SPROUT) return [['sprout', 1]];
    const d = BLOCKS[id].drop; return d && ITEMS[d] ? [[d, BLOCKS[id].dropN ?? 1]] : [];
  }
  breakAt(x: number, y: number, z: number, byPlayer = true, quiet = false) {
    const id = this.w.get(x, y, z), m = this.w.getMeta(x, y, z); if (!id || id === B.WATER) return; const d = BLOCKS[id], c = { x: x + 0.5, y: y + 0.5, z: z + 0.5 };
    if (!quiet) audio.breakBlock(d.mat, c); this.chips.emit(c.x, c.y, c.z, this.albedo(id), quiet ? 5 : 15); if (d.mat !== 'leaf' && !quiet) this.puffs.dust(c.x, y + 0.2, c.z, 5, mixc(this.albedo(id).map(Math.sqrt) as RGB, [1, 1, 1], 0.2));
    if (id === B.LEAF || id === B.LEAFGOLD) for (let i = 0; i < 3; i++) this.leafFall(c.x, c.y, c.z, id === B.LEAFGOLD);
    if (byPlayer) for (const [k, n] of this.dropsOf(id, m)) for (let i = 0; i < n; i++) this.spawnDrop(k, c.x, c.y, c.z);
    if (id === B.WHEAT && m === 0 && byPlayer) { this.w.set(x, y, z, B.WHEAT, 1); return; }
    this.w.set(x, y, z, 0); if (id === B.DOOR) { for (const s of [1, -1]) if (this.w.get(x, y + s, z) === B.DOOR) this.w.set(x, y + s, z, 0); } if (id === B.BEACON) this.lit = false;
    const up = this.w.get(x, y + 1, z); if (up && (BLOCKS[up].plant || up === B.LANTERN || up === B.POT || up === B.CAMPFIRE || up === B.FLAG)) this.after(0.06, () => this.breakAt(x, y + 1, z, true)); if (id === B.LOG && byPlayer) this.fell(x, y, z);
  }
  /** take a natural trunk down from the first cut */
  private fell(x: number, y: number, z: number) {
    const w = this.w, seen = new Set<number>(), out: [number, number, number][] = [], st: [number, number, number][] = [[x, y + 1, z]]; let leafy = false;
    while (st.length && out.length < 40) { const [a, b, c] = st.pop()!; if (b < y || !w.inside(a, b, c)) continue; const i = idx(a, b, c); if (seen.has(i)) continue; seen.add(i); if (w.get(a, b, c) !== B.LOG || (w.getMeta(a, b, c) & 3) !== 0) continue; out.push([a, b, c]); for (let j = 0; j <= 1; j++) for (let k = -1; k <= 1; k++) for (let q = -1; q <= 1; q++) { if (isLeaf(w.get(a + q, b + j, c + k))) leafy = true; st.push([a + q, b + j, c + k]); } }
    if (!leafy) return; out.sort((a, b) => a[1] - b[1]); out.forEach(([a, b, c], i) => this.after(0.09 + i * 0.07, () => { if (w.get(a, b, c) === B.LOG) this.breakAt(a, b, c, false, i % 2 === 1), this.spawnDrop('log', a + 0.5, b + 0.5, c + 0.5, 0.6), this.errands.bump('log', 0); }));
    const lv: [number, number, number][] = []; const top = out[out.length - 1] ?? [x, y, z]; for (let b = y; b <= top[1] + 5; b++) for (let c = z - 4; c <= z + 4; c++) for (let a = x - 4; a <= x + 4; a++) if (isLeaf(w.get(a, b, c))) { let held = false; for (let q = -3; q <= 3 && !held; q++) for (let k = -3; k <= 3 && !held; k++) for (let j = -2; j <= 2; j++) { const i = idx(a + q, b + j, c + k); if (w.get(a + q, b + j, c + k) === B.LOG && !seen.has(i) && Math.abs(q) + Math.abs(k) + Math.abs(j) < 5) { held = true; break; } } if (!held) lv.push([a, b, c]); }
    lv.sort((a, b) => a[1] - b[1]); const T = 0.25 + out.length * 0.07; lv.forEach(([a, b, c], i) => this.after(T + (i / lv.length) * 0.9 + Math.random() * 0.12, () => { const id = w.get(a, b, c); if (!isLeaf(id)) return; if (Math.random() < 0.16) for (const [k] of this.dropsOf(id, 0)) this.spawnDrop(k, a + 0.5, b + 0.5, c + 0.5, 0.5); this.breakAt(a, b, c, false, i % 5 !== 0); }));
  }
  private leafFall(x: number, y: number, z: number, gold: boolean) { const c: RGB = gold ? [0.95, 0.62, 0.22] : [0.5, 0.62, 0.28]; this.puffs.add(x, y, z, { vx: 0.25, vy: -0.75, vz: 0.1, s0: 0.05, s1: 0.055, max: 3.4, r: c[0], g: c[1], b: c[2], a: 1.1, wob: 0.75 }); }

  placeCell(): [number, number, number] | null { const h = this.hover; if (!h) return null; const d = BLOCKS[h.id]; if (d.plant) return [h.x, h.y, h.z]; const x = h.x + h.nx, y = h.y + h.ny, z = h.z + h.nz; const at = this.w.get(x, y, z); if (at && at !== B.WATER && !BLOCKS[at].plant) return null; if (!this.w.inside(x, y, z) || y < 1 || y > H - 3) return null; return [x, y, z]; }
  private facing(x: number, z: number) { const dx = this.pb.x - x - 0.5, dz = this.pb.z - z - 0.5; return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2; }
  metaFor(id: number, it: { meta?: number }, x: number, z: number) { const h = this.hover!; if (id === B.LOG) return h.nx ? 1 : h.nz ? 2 : 0; if (id === B.STEPS || id === B.DOOR || id === B.BENCH) return this.facing(x, z); return it.meta ?? 0; }
  usePlace() {
    const s = this.inv.held(), h = this.hover;
    if (h?.reach && h.id === B.CAMPFIRE && U.uNight.value > 0.6 && !s) return this.sleep(); if (!s) { if (h?.reach) this.ui.toast('Pick something from your belt first'); return; } const it = ITEMS[s.key];
    if (it.food) { if (this.hp >= 6) { this.ui.toast('You are quite full'); return audio.deny(); } this.inv.takeSel(); this.hp = Math.min(6, this.hp + it.food); this.ui.hp(); audio.munch(); this.placeCd = 0.5; for (let i = 0; i < 8; i++) this.puffs.spark(this.pb.x, this.pb.y + 1, this.pb.z, [1.2, 0.8, 0.4], 1.4, 0.7, 0.045); return; }
    if (!it.block || !h) return; const c = this.placeCell(); if (!c || !h.reach) { audio.deny(); this.placeCd = 0.25; return; } const [x, y, z] = c, id = it.block, w = this.w, below = w.get(x, y - 1, z);
    if (BLOCKS[id].plant && below !== B.TURF && below !== B.DIRT) { this.ui.toast('That wants soil beneath it'); audio.deny(); this.placeCd = 0.3; return; } if (id === B.DOOR && w.get(x, y + 1, z)) { audio.deny(); return; }
    // standing where the block goes? hop on top of it
    const p = this.pb; if (SOLID[id]) { const over = p.x + p.r > x && p.x - p.r < x + 1 && p.z + p.r > z && p.z - p.r < z + 1; if (over && p.y < y + 1 && p.y + p.h > y) { if (Math.floor(p.y + 0.3) === y && !SOLID[w.get(x, y + 2, z)] && !SOLID[w.get(x, y + 1, z)]) { p.y = y + 1.02; p.vy = 2.6; p.ground = false; } else { audio.deny(); this.placeCd = 0.2; return; } } for (const b of [...this.folk, ...this.beasts]) if (Math.abs(b.b.x - x - 0.5) < 0.6 && Math.abs(b.b.z - z - 0.5) < 0.6 && b.b.y < y + 1 && b.b.y + b.b.h > y) { audio.deny(); this.placeCd = 0.2; return; } }
    this.inv.takeSel(); w.set(x, y, z, id, this.metaFor(id, it, x, z)); if (id === B.DOOR) w.set(x, y + 1, z, id, w.getMeta(x, y, z)); if (below === B.TURF && OPAQUE[id]) w.set(x, y - 1, z, B.DIRT);
    const at = { x: x + 0.5, y: y + 0.5, z: z + 0.5 }; audio.place(BLOCKS[id].mat, at); if (id === B.LANTERN || id === B.CAMPFIRE) audio.ignite(at); this.pip.strike(); this.puffs.dust(at.x, y, at.z, 4); this.placeCd = 0.17; if (id === B.LANTERN) this.errands.bump('light'); if (id === B.BEACON) this.tryBeacon(x, y, z);
  }
  private tryBeacon(x: number, y: number, z: number) { const s = this.sites.beacon; if (Math.hypot(x - s[0], z - s[2]) > 5 || y < s[1] - 2) { this.ui.toast('It wants to be higher. Try the top of the tall tower'); return; } this.after(0.7, () => { this.w.set(x, y, z, B.BEACON, 1); this.lit = true; audio.ignite(); audio.fanfare(); this.shake = 0.5; this.viewT = 42; this.errands.bump('beacon'); for (let i = 0; i < 26; i++) this.after(0.8 + i * 0.42, () => { const q = this.cam.quaternion, v = new THREE.Vector3((Math.random() - 0.5) * 24, 2 + Math.random() * 11, 0).applyQuaternion(q); this.firework(x + v.x, y + v.y, z + v.z); }); for (const g of this.gloams) g.hp = 0; }); }
  firework(x: number, y: number, z: number) { const c = ([[9, 3.6, 1.0], [1.2, 5, 7], [8, 1.6, 1.4], [4.5, 7, 1.6]] as RGB[])[(Math.random() * 4) | 0]; for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, q = Math.random() * 2 - 1, s = Math.sqrt(1 - q * q) * 4.2; this.puffs.add(x, y, z, { vx: Math.cos(a) * s, vy: q * 4.2 + 0.6, vz: Math.sin(a) * s, s0: 0.3, s1: 0.1, max: 1.2 + Math.random() * 0.5, r: c[0], g: c[1], b: c[2], a: 2.2, add: 1 }); } audio.firework({ x, y, z }); }
  sleep() { this.dead = 1; this.ui.fade(1); this.after(1.1, () => { this.time = 0.275; this.hp = 6; this.ui.hp(); for (const g of this.gloams) g.hp = 0; }); this.after(1.7, () => { this.ui.fade(0); this.dead = 0; this.ui.toast('Morning. The kettle is on'); audio.quest(); this.save(); }); }

  craft(r: Recipe) { if (!this.inv.can(r) || (r.bench && !this.nearBench())) { audio.deny(); return false; } for (const [k, n] of r.need) this.inv.take(k, n); const left = this.inv.add(r.out, r.n); for (let i = 0; i < left; i++) this.spawnDrop(r.out, this.pb.x, this.pb.y + 1, this.pb.z); audio.craft(); this.pip.squash = 0.18; this.ui.pop(r.out); if (r.out === 'plank') this.errands.bump('plank', 4); if (r.out === 'pick1') this.errands.bump('pick'); if (r.out === 'pick2') this.errands.bump('pick2'); return true; }
  nearBench() { const p = this.pb; for (let y = -2; y <= 2; y++) for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) if (this.w.get(Math.floor(p.x) + x, Math.floor(p.y) + y, Math.floor(p.z) + z) === B.BENCH) return true; return false; }
  recipes() { return RECIPES; }

  interact(e: Beast | Folk | Gloam) {
    this.pip.strike(); const p = this.pb; if ('hp' in e) return; this.pyaw = Math.atan2(e.b.x - p.x, e.b.z - p.z);
    if ('f' in e) { e.f.talk = 1.2; e.wait = 3; e.yaw = Math.atan2(p.x - e.b.x, p.z - e.b.z); audio.babble(e.b, e.voice, 6 + ((Math.random() * 4) | 0)); this.ui.bubble(new THREE.Vector3(e.b.x, e.b.y + 1.55, e.b.z), this.errands.cur.talk, this.folk.indexOf(e)); }
    else { if (e.k === 'sheep') { audio.sheep(e.b); const s = e.m as Sheep; if (s.shorn <= 0) { s.shorn = 75; for (let i = 0; i < 1 + ((Math.random() * 2) | 0); i++) this.spawnDrop('wool', e.b.x, e.b.y + 0.6, e.b.z); this.chips.emit(e.b.x, e.b.y + 0.4, e.b.z, [0.85, 0.8, 0.7], 12, { s: 0.08 }); } } else { audio.hen(e.b); e.b.vy = 4; e.scare = 1.4; this.chips.emit(e.b.x, e.b.y + 0.3, e.b.z, [0.9, 0.85, 0.75], 5, { s: 0.05, g: 3 }); } for (let i = 0; i < 3; i++) this.puffs.spark(e.b.x, e.b.y + 0.8, e.b.z, [2, 0.5, 0.5], 0.8, 0.8, 0.055); }
  }
  hit(g: Gloam) { const p = this.pb; this.pip.strike(); audio.swing(); this.pyaw = Math.atan2(g.b.x - p.x, g.b.z - p.z); if (Math.hypot(g.b.x - p.x, g.b.z - p.z) > 2.3) return; g.hp--; g.hurt = 0.18; const l = Math.hypot(g.b.x - p.x, g.b.z - p.z) || 1; g.b.vx = ((g.b.x - p.x) / l) * 6; g.b.vz = ((g.b.z - p.z) / l) * 6; g.b.vy = 4; g.b.ground = false; g.hop = 0.9; if (g.hp > 0) audio.bonk(g.b); else if (Math.random() < 0.55) this.spawnDrop('ember', g.b.x, g.b.y + 0.4, g.b.z); }
  damage(n: number, fx = 0, fz = 0) { if (this.hurtT > 0 || this.dead) return; this.hp -= n; this.hurtT = 1; this.regen = 0; this.shake = 0.3; audio.hurt(); this.ui.hp(); this.pb.vx += fx; this.pb.vz += fz; this.pb.vy = 4; this.pb.ground = false; if (this.hp <= 0) this.faint('You nodded off. Someone carried you home'); }
  faint(msg: string) { if (this.dead) return; this.dead = 1; this.ui.fade(1); this.after(1.0, () => { const s = this.sites.spawn; Object.assign(this.pb, { x: s[0], y: s[1] + 0.2, z: s[2], vx: 0, vy: 0, vz: 0 }); this.pb.vis = this.pb.y; this.focus.set(s[0], s[1] + 1, s[2]); this.hp = 6; this.ui.hp(); for (const g of this.gloams) g.hp = 0; }); this.after(1.5, () => { this.ui.fade(0); this.dead = 0; this.ui.toast(msg); }); }

  /* ---------------------------------------------------------------- frame */
  update(dt: number) {
    this.now += dt; U.uTime.value = this.now; for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].t <= this.now) { const q = this.queue.splice(i, 1)[0]; q.f(); }
    if (!this.freeze && (this.mode === 'play' ? !this.paused : false)) this.time = (this.time + dt / this.dayLen) % 1; applySky(this.mode === 'title' ? 0.712 : this.time); audio.night = skyState.night;
    this.player(dt); this.people(dt); if (!this.paused) this.monsters(dt); this.loot(dt); this.sim.update(dt); this.camera(dt); this.pick(); this.work(dt); this.ambience(dt); this.chips.update(dt); this.puffs.update(dt); this.birds.update(this.now, skyState.night); this.sails.children[0].rotation.y = this.now * 0.55;
    this.chunks.flush(this.pb.x, this.pb.z, 2); this.saveT += dt; if (this.saveT > 12 && this.mode === 'play') { this.saveT = 0; this.save(); }
  }
  private player(dt: number) {
    const b = this.pb, k = this.keys; let ix = 0, iz = 0; if (this.mode === 'play' && !this.paused && !this.dead) { ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x; iz = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.z; }
    const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; } const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); // camera sits at +yaw, so "up" walks away from it
    let mx = -cy * iz + sy * ix, mz = -sy * iz - cy * ix; const run = k.has('ShiftLeft') || k.has('ShiftRight') ? 1.45 : 1, top = (b.water ? 2.2 : 3.7) * run;
    // walk up to something out of reach while the button is held
    if (!l && this.mouse.l && this.hover && !this.hover.reach && this.mode === 'play' && !this.paused && !this.dead) { const dx = this.hover.x + 0.5 - b.x, dz = this.hover.z + 0.5 - b.z, q = Math.hypot(dx, dz); if (q > 1) { mx = dx / q; mz = dz / q; } }
    const acc = b.ground ? 14 : 5; b.vx += (mx * top - b.vx) * damp(acc, dt); b.vz += (mz * top - b.vz) * damp(acc, dt); const moving = Math.hypot(mx, mz) > 0.1; if (moving && !(this.mouse.l && this.hover?.reach)) this.pyaw = turn(this.pyaw, Math.atan2(mx, mz), damp(13, dt));
    this.jumpBuf -= dt; this.coyote = b.ground ? 0.1 : this.coyote - dt; if (this.mode === 'play' && !this.paused && k.has('Space')) this.jumpBuf = 0.08; if (this.dead) this.jumpBuf = 0;
    if (this.jumpBuf > 0 && (this.coyote > 0 || b.water)) { b.vy = b.water ? 4.6 : 7.7; b.ground = false; this.coyote = 0; this.jumpBuf = 0; if (!b.water) { audio.jump(); this.puffs.dust(b.x, b.y, b.z, 3); } }
    const wasW = b.water, vy = b.vy, land = moveBody(this.w, b, dt); if (b.water && !wasW) { audio.splash(1, b); for (let i = 0; i < 10; i++) this.puffs.add(b.x, b.y + 0.5, b.z, { vx: (Math.random() - 0.5) * 2.4, vy: 1.6 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 2.4, s0: 0.05, s1: 0.09, max: 0.5, a: 0.8 }); }
    if (b.blocked && moving && b.ground && b.hitH > 0.6 && b.hitH <= 1.1 && this.mode === 'play') { b.vy = 7.2; b.ground = false; audio.jump(); } // auto-hop
    if (land > 3) { const m = this.matUnder(b); audio.land(m, clamp((land - 3) / 12)); this.pip.squash = clamp(land * 0.022, 0.05, 0.3); this.puffs.dust(b.x, b.y, b.z, 5); if (land > 15.5) this.damage(Math.ceil((land - 14.5) / 2.6)); }
    const sp = Math.hypot(b.vx, b.vz); if (b.ground && sp > 0.8) { this.stepAcc += sp * dt; if (this.stepAcc > 0.62) { this.stepAcc = 0; audio.step(this.matUnder(b)); if (Math.random() < 0.4) this.puffs.dust(b.x, b.y, b.z, 1); this.errands.bump('walk', 1); } } else if (b.water && sp > 0.5) { this.stepAcc += dt; if (this.stepAcc > 0.5) { this.stepAcc = 0; audio.step('water'); } }
    if (b.ground && !b.water && this.w.opaque(Math.floor(b.x), Math.floor(b.y) - 1, Math.floor(b.z))) this.safe = [b.x, b.y, b.z];
    if (b.y < 3 && !this.dead) { const s = this.safe; this.dead = 1; this.ui.fade(1); this.after(0.7, () => { Object.assign(b, { x: Math.floor(s[0]) + 0.5, y: s[1] + 0.3, z: Math.floor(s[2]) + 0.5, vx: 0, vy: 0, vz: 0 }); b.vis = b.y; this.dead = 0; this.ui.fade(0); this.damage(1); this.ui.toast('That was a long way down'); }); }
    const cx = Math.floor(b.x), cyy = Math.floor(b.y + 0.4), cz = Math.floor(b.z); if (this.w.get(cx, cyy, cz) === B.DOOR) audio.door();
    this.hurtT = Math.max(0, this.hurtT - dt * 0.62); this.regen += dt; if (this.regen > 14 && this.hp < 6) { this.regen = 0; this.hp++; this.ui.hp(); }
    this.pip.mat.uniforms.uFlash.value = this.hurtT > 0.88 ? 0.35 : 0; this.pip.root.visible = !(this.hurtT > 0 && this.hurtT < 0.88 && Math.floor(this.now * 14) & 1); this.pip.update(dt, sp, b.ground, b.vy, b.water); this.pip.place(b.x, b.vis, b.z, this.pyaw); void vy;
    // the pack lantern wakes up in the dark
    const sky = this.light.skyAt(cx, cyy + 1, cz); this.cave += ((sky < 0.22 ? 1 : 0) - this.cave) * damp(2, dt); this.lampLevel = Math.max(this.cave, skyState.night * 0.8) * (0.95 + Math.sin(this.now * 9) * 0.05); U.uCarry.value.set(b.x + Math.sin(this.pyaw) * 0.3, b.vis + 1.0, b.z + Math.cos(this.pyaw) * 0.3, this.lampLevel * 1.05);
    const best = this.inv.best(this.hover ? BLOCKS[this.hover.id].tool : null).key; const show = best || (this.inv.tools.has('pick2') ? 'pick2' : this.inv.tools.has('pick1') ? 'pick1' : ''); if (show !== this.toolShown) { this.toolShown = show; const t = show ? toolMesh(show, this.pip.mat) : null; t?.scale.setScalar(1.25); this.pip.setTool(t); }
  }
  /** where the current errand would have you go */
  goal(): number[] | null {
    const s = this.sites, p = this.pb, d = this.errands.cur.id; if (d === 'ember' || d === 'copper') return this.cave > 0.5 ? null : s.mine as unknown as number[]; if (d === 'moonglass') return s.crystal as unknown as number[]; if (d === 'beacon') return s.beacon; if (d === 'pick2' && this.inv.count('copper') >= 4) return this.near(B.BENCH); if (d === 'log') return this.near(B.LOG); void p; return null;
  }
  private nearC = { k: 0, t: -9, v: null as number[] | null };
  private near(id: number): number[] | null { const c = this.nearC; if (c.k === id && this.now - c.t < 1) return c.v; const p = this.pb; let b: number[] | null = null, bd = 1e9; for (let y = Math.max(1, Math.floor(p.y) - 6); y < Math.min(H, p.y + 12); y++) for (let z = 0; z < W; z++) for (let x = 0; x < W; x++) if (this.w.id[idx(x, y, z)] === id) { const d = (x - p.x) ** 2 + (z - p.z) ** 2 + (y - p.y) ** 2 * 3; if (d < bd) { bd = d; b = [x + 0.5, y, z + 0.5]; } } c.k = id; c.t = this.now; c.v = b; return b; }
  matUnder(b: Body) { if (b.water) return 'water' as const; return BLOCKS[this.w.get(Math.floor(b.x), Math.floor(b.y - 0.08), Math.floor(b.z)) || B.TURF].mat; }

  private work(dt: number) {
    const h = this.hover; this.placeCd -= dt; const act = this.mode === 'play' && !this.paused && !this.dead; let show = 0;
    if (h && act && !this.hoverBeast) { this.brackets.visible = true; this.brackets.position.lerp(new THREE.Vector3(h.x + 0.5, h.y + 0.5, h.z + 0.5), this.brackets.position.distanceTo(new THREE.Vector3(h.x + 0.5, h.y + 0.5, h.z + 0.5)) > 4 ? 1 : damp(30, dt)); this.brackets.scale.setScalar(1 + Math.sin(this.now * 5) * 0.012); const m = (this.brackets.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial; m.opacity = h.reach ? 0.95 : 0.22; show = h.reach ? 0.55 : 0.1; } else this.brackets.visible = false; U.uHover.value.set(h?.x ?? 0, h?.y ?? -99, h?.z ?? 0, show);
    // ghost of what would be placed
    const s = this.inv.held(), it = s && ITEMS[s.key], c = act && it?.block && h?.reach && !this.mouse.l && !this.hoverBeast ? this.placeCell() : null;
    if (c && it) { const m = this.metaFor(it.block!, it, c[0], c[2]), key = s!.key + m; if (key !== this.ghostKey) { if (this.ghost) { this.scene.remove(this.ghost); this.ghost.geometry.dispose(); } this.ghostKey = key; this.ghostMat.transparent = true; this.ghostMat.depthWrite = false; this.ghost = blockMesh(it.block!, m, this.ghostMat); this.ghost.layers.set(LAYER.FX); this.ghost.renderOrder = 6; this.scene.add(this.ghost); } this.ghost!.visible = true; this.ghost!.position.set(c[0] + 0.5, c[1] + 0.5, c[2] + 0.5); this.ghost!.scale.setScalar(0.97); this.ghostMat.uniforms.uOpacity.value = 0.34 + Math.sin(this.now * 4) * 0.05; } else if (this.ghost) this.ghost.visible = false;
    if (act && this.mouse.r && this.placeCd <= 0) { this.placeCd = 0.2; this.usePlace(); }
    let mining = false;
    if (act && this.mouse.l) {
      if (this.hoverBeast) { if (this.placeCd <= 0) { this.placeCd = 0.34; 'hp' in this.hoverBeast ? this.hit(this.hoverBeast) : (this.interact(this.hoverBeast), (this.mouse.l = false)); } }
      else if (h?.reach) {
        const d = BLOCKS[h.id], i = idx(h.x, h.y, h.z), t = this.inv.best(d.tool); this.pyaw = turn(this.pyaw, Math.atan2(h.x + 0.5 - this.pb.x, h.z + 0.5 - this.pb.z), damp(16, dt)); if (this.mine.k !== i) { this.mine.k = i; this.mine.p = 0; this.mine.tick = 0; } mining = true;
        const locked = t.tier < d.tier || d.hard > 1e6, rate = d.tool ? (t.key ? t.speed : d.tool === 'pick' ? 0.62 : 0.95) : 1.6; if (!locked) this.mine.p += (dt * rate) / d.hard; this.mine.tick -= dt;
        if (this.mine.tick <= 0) { this.mine.tick = 0.21; this.pip.strike(); audio.dig(d.mat, this.mine.p, { x: h.x + 0.5, y: h.y + 0.5, z: h.z + 0.5 }); this.chips.emit(h.x + 0.5 + h.nx * 0.55, h.y + 0.5 + h.ny * 0.55, h.z + 0.5 + h.nz * 0.55, this.albedo(h.id), locked ? 1 : 3, { spread: 0.22, s: 0.055, sp: 1.2, up: 1.8 }); if (locked && Math.random() < 0.4) { audio.deny(); this.ui.toast(d.hard > 1e6 ? 'The root of the rock will not budge' : d.tier === 1 ? 'Too tough. You need a stone pick' : 'Too tough. You need a copper pick'); } }
        if (this.mine.p >= 1) { this.mine.k = -1; this.breakAt(h.x, h.y, h.z); this.shake = Math.max(this.shake, 0.05); }
      }
    }
    if (!mining) this.mine.k = -1; if (this.mine.k >= 0) U.uMine.value.set(h!.x, h!.y, h!.z, clamp(0.12 + this.mine.p * 0.88)); else U.uMine.value.w = 0;
  }

  private walkTo(e: { b: Body; tx: number; tz: number; yaw: number }, sp: number, dt: number) { const b = e.b, dx = e.tx - b.x, dz = e.tz - b.z, d = Math.hypot(dx, dz); if (d < 0.25) { b.vx *= 0.8; b.vz *= 0.8; return true; } b.vx += ((dx / d) * sp - b.vx) * damp(7, dt); b.vz += ((dz / d) * sp - b.vz) * damp(7, dt); e.yaw = turn(e.yaw, Math.atan2(dx, dz), damp(8, dt)); return false; }
  /** stop critters walking off cliffs or into the pond */
  private wary(b: Body) { const a = Math.hypot(b.vx, b.vz); if (a < 0.1) return false; const x = Math.floor(b.x + (b.vx / a) * 0.7), z = Math.floor(b.z + (b.vz / a) * 0.7), y = Math.floor(b.y + 0.2); if (this.w.get(x, y - 1, z) === B.WATER || this.w.get(x, y, z) === B.WATER) return true; for (let k = 0; k <= 2; k++) if (SOLID[this.w.get(x, y - k, z)]) return false; return true; }
  private people(dt: number) {
    const p = this.pb; for (const f of this.folk) {
      const b = f.b, dp = Math.hypot(p.x - b.x, p.z - b.z), near = dp < 2.4 && Math.abs(p.y - b.y) < 2 && this.mode === 'play'; f.wait -= dt; if (near) { f.wait = Math.max(f.wait, 0.6); f.yaw = turn(f.yaw, Math.atan2(p.x - b.x, p.z - b.z), damp(7, dt)); }
      let sp = 0; if (f.wait > 0) { b.vx *= 1 - damp(9, dt); b.vz *= 1 - damp(9, dt); } else { if (this.walkTo(f, 1.15, dt) || b.blocked && b.hitH > 1.1 || this.wary(b)) { b.vx = b.vz = 0; f.wait = 1.2 + Math.random() * 5; const a = Math.random() * 6.28, r = Math.random() * f.r * (skyState.night > 0.6 ? 0.5 : 1); f.tx = f.home[0] + Math.cos(a) * r; f.tz = f.home[1] + Math.sin(a) * r; } else if (b.blocked && b.ground && b.hitH > 0.6) { b.vy = 6.8; b.ground = false; } sp = Math.hypot(b.vx, b.vz); }
      moveBody(this.w, b, dt); if (b.y < 5) { b.x = f.home[0]; b.z = f.home[1]; b.y = this.groundY(Math.floor(b.x), Math.floor(b.z)); } f.f.update(dt, sp * 1.3, b.ground, b.vy); f.f.place(b.x, b.vis, b.z, f.yaw); f.say -= dt; if (f.say < 0) { f.say = 7 + Math.random() * 18; if (dp < 9 && dp > 2.4) { audio.babble(b, f.voice, 3 + ((Math.random() * 4) | 0)); f.f.talk = 0.6; } }
    }
    for (const e of this.beasts) {
      const b = e.b, dp = Math.hypot(p.x - b.x, p.z - b.z); e.wait -= dt; e.scare -= dt; if (e.k === 'hen' && dp < 1.5 && Math.hypot(p.vx, p.vz) > 2.4 && e.scare < 0) { e.scare = 1; audio.hen(b); } const sheep = e.k === 'sheep'; if (e.scare > 0) { const l = dp || 1; e.tx = b.x + ((b.x - p.x) / l) * 3; e.tz = b.z + ((b.z - p.z) / l) * 3; e.wait = 0; }
      const s = e.m as any; if (e.wait > 0) { b.vx *= 1 - damp(9, dt); b.vz *= 1 - damp(9, dt); if (sheep) s.eat = Math.sin(e.wait * 1.1) > 0 ? 1 : 0; else s.peck = Math.sin(e.wait * 2.6) > 0.35 ? 1 : 0; } else { if (sheep) s.eat = 0; else s.peck = 0; if (this.walkTo(e, e.scare > 0 ? 3 : sheep ? 0.7 : 0.9, dt) || (b.blocked && b.hitH > 1.1) || this.wary(b)) { b.vx = b.vz = 0; e.wait = 1.5 + Math.random() * 6; const a = Math.random() * 6.28, r = 1 + Math.random() * 3.5; e.tx = lerp(b.x, e.hx, 0.4) + Math.cos(a) * r; e.tz = lerp(b.z, e.hz, 0.4) + Math.sin(a) * r; if (Math.random() < 0.3 && dp < 16) sheep ? audio.sheep(b) : audio.hen(b); } else if (b.blocked && b.ground && b.hitH > 0.6) { b.vy = 6.6; b.ground = false; } }
      moveBody(this.w, b, dt); if (b.y < 5) { b.x = e.hx + 0.5; b.z = e.hz + 0.5; b.y = this.groundY(e.hx, e.hz); } s.root.position.set(b.x, b.vis, b.z); s.root.rotation.y = e.yaw; const v = Math.hypot(b.vx, b.vz); if (sheep) { s.shorn -= dt; s.update(dt, v); } else s.update(dt, v, !b.ground);
    }
  }
  private spawnT = 3;
  private monsters(dt: number) {
    const p = this.pb, night = skyState.night > 0.7, w = this.w; this.spawnT -= dt; if (this.spawnT < 0 && this.mode === 'play') { this.spawnT = 2.4; const cave = this.cave > 0.6; if ((night && !this.lit || cave) && this.gloams.length < (cave ? 2 : 3)) { const a = Math.random() * 6.28, r = 8 + Math.random() * 6, x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r); for (let d = 0; d < 7; d++) { const y = Math.floor(p.y) + (d & 1 ? -((d + 1) >> 1) : d >> 1); if (!SOLID[w.get(x, y - 1, z)] || w.get(x, y, z) || w.get(x, y + 1, z) || w.get(x, y - 1, z) === B.TILE) continue; if (this.light.lampAt(x, y, z) > 0.2 || y < 3) break; const m = new GloamModel(); this.scene.add(m.root); this.gloams.push({ m, b: body(x + 0.5, y, z + 0.5, 0.28, 0.7), hp: 2, hop: 1, hurt: 0, fade: 0 }); for (let i = 0; i < 6; i++) this.puffs.add(x + 0.5, y + 0.2, z + 0.5, { vx: (Math.random() - 0.5), vy: 0.5, vz: (Math.random() - 0.5), s0: 0.15, s1: 0.4, max: 0.9, r: 0.3, g: 0.22, b: 0.45, a: 0.7 }); break; } } }
    for (const g of this.gloams) {
      const b = g.b, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), lamp = this.light.lampAt(Math.floor(b.x), Math.floor(b.y + 0.3), Math.floor(b.z)); g.hop -= dt; g.hurt -= dt; if (b.ground) { b.vx *= 1 - damp(10, dt); b.vz *= 1 - damp(10, dt); if (g.hop < 0) { g.hop = 0.65 + Math.random() * 0.6; const flee = lamp > 0.34, s = flee ? -1 : 1; let ux = (dx / (d || 1)) * s, uz = (dz / (d || 1)) * s; const ahead = this.light.lampAt(Math.floor(b.x + ux * 1.3), Math.floor(b.y + 0.3), Math.floor(b.z + uz * 1.3)); if (!flee && (ahead > 0.36 || d > 15)) { const a = Math.random() * 6.28; ux = Math.cos(a) * 0.6; uz = Math.sin(a) * 0.6; } b.vx = ux * 3.1; b.vz = uz * 3.1; b.vy = 5.4; b.ground = false; if (this.wary(b)) { b.vx = b.vz = 0; } audio.gloamHop(b); } }
      moveBody(w, b, dt); if (d < 0.62 && Math.abs(p.y - b.y) < 0.9 && !this.dead && g.hurt < 0 && this.hurtT <= 0 && this.mode === 'play') { this.damage(1, (dx / (d || 1)) * 5, (dz / (d || 1)) * 5); g.hop = 2.2; b.vx = (-dx / (d || 1)) * 3; b.vz = (-dz / (d || 1)) * 3; } if ((!night && this.cave < 0.4) || lamp > 0.6) g.fade += dt * 0.6; if (g.fade > 1 || b.y < 3) g.hp = 0; g.m.root.position.set(b.x, b.vis, b.z); g.m.root.rotation.y = Math.atan2(dx, dz); g.m.mat.uniforms.uFlash.value = g.hurt > 0 ? 0.6 : 0; g.m.update(dt, b.vy, b.ground); g.m.root.scale.setScalar(1 - g.fade * 0.7);
      if (g.hp <= 0) { this.scene.remove(g.m.root); audio.gloamPop(b); for (let i = 0; i < 12; i++) this.puffs.add(b.x, b.y + 0.35, b.z, { vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.6, vz: (Math.random() - 0.5) * 2, s0: 0.16, s1: 0.42, max: 0.8, r: 0.36, g: 0.27, b: 0.52, a: 0.75 }); for (let i = 0; i < 10; i++) this.puffs.spark(b.x, b.y + 0.4, b.z, [0.5, 1.6, 1.2], 2.4, 0.8, 0.05); }
    }
    this.gloams = this.gloams.filter((g) => g.hp > 0);
  }
  private loot(dt: number) {
    const p = this.pb; for (const d of this.drops) { d.age += dt; const b = d.b, dx = p.x - b.x, dy = p.y + 0.5 - b.y, dz = p.z - b.z, r = Math.hypot(dx, dy, dz); if (d.age > 0.45 && r < 2.6 && !this.dead) { const s = Math.min(14, 3 + 9 / Math.max(0.3, r)); b.x += (dx / r) * s * dt; b.y += (dy / r) * s * dt; b.z += (dz / r) * s * dt; b.vis = b.y; if (r < 0.42) { const left = this.inv.add(d.key, 1); if (!left) { d.dead = true; audio.pickup(); this.ui.pop(d.key); this.errands.bump(d.key, 1); } else if (d.age < 4) this.ui.toast('Your pack is full'); } } else { if (b.ground) { b.vx *= 1 - damp(8, dt); b.vz *= 1 - damp(8, dt); } moveBody(this.w, b, dt, 15); } if (d.age > 240 || b.y < 2) d.dead = true; d.m.position.set(b.x, b.vis + 0.2 + Math.sin(this.now * 3 + d.age) * 0.045, b.z); d.m.rotation.y = this.now * 1.6 + b.x; if (d.dead) { this.scene.remove(d.m); d.m.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); } }
    this.drops = this.drops.filter((d) => !d.dead);
  }
  private camera(dt: number) {
    const p = this.pb, c = this.cam; let pitch: number, view: number, yaw: number;
    if (this.mode === 'title') { this.titleT += dt; yaw = Math.PI / 4 + Math.sin(this.titleT * 0.045) * 0.42; view = 62; pitch = 0.55; this.yaw = this.yawT = yaw; this.view = view; { const a = c.aspect > 1 ? 10 : 0; this.focus.set(38 - Math.sin(yaw) * a, 25.5, 39 + Math.cos(yaw) * a); } }
    else { this.yaw += (this.yawT - this.yaw) * damp(9, dt); this.view += (this.viewT - this.view) * damp(8, dt); yaw = this.yaw; view = this.view; pitch = this.pitch; const k = damp(6.5, dt); this.focus.x += (p.x + p.vx * 0.16 - this.focus.x) * k; this.focus.z += (p.z + p.vz * 0.16 - this.focus.z) * k; this.focus.y += (p.vis + 0.9 - this.focus.y) * damp(4.5, dt); }
    this.shake = Math.max(0, this.shake - dt); const sh = this.shake * 0.22, dist = view / 2 / Math.tan((c.fov * Math.PI) / 360); const f = this.focus, ox = Math.sin(this.now * 61) * sh, oy = Math.cos(this.now * 53) * sh; const off = view * 0.02;
    c.position.set(f.x + Math.cos(yaw) * Math.cos(pitch) * dist + ox, f.y + off + Math.sin(pitch) * dist + oy, f.z + Math.sin(yaw) * Math.cos(pitch) * dist); c.lookAt(f.x + ox, f.y + off + oy, f.z); c.updateMatrixWorld(true); audio.listener = f; audio.right = [Math.sin(yaw), -Math.cos(yaw)];
    // look-through when something stands between lens and player
    const hx = p.x, hy = p.vis + 0.75, hz = p.z, d = new THREE.Vector3(c.position.x - hx, c.position.y - hy, c.position.z - hz).normalize(); let hidden = 0; if (this.mode === 'play') for (const o of [0, 0.5]) this.w.ray(hx, hy + o, hz, d.x, d.y, d.z, 46, (x, y, z, t) => { if (y >= H) return true; const b = this.w.get(x, y, z); if (t > 0.5 && (OPAQUE[b] || b === B.TILE || isLeaf(b) || b === B.AWNING)) { hidden++; return true; } return false; }); this.cut += ((hidden ? 1 : 0) - this.cut) * damp(hidden ? 9 : 4, dt); U.uCutPos.value.set(hx, p.vis + 0.55, hz); U.uCutDir.value.copy(d); U.uCut.value = this.cut < 0.02 ? 0 : this.cut * (1 + this.cave * 0.85);
  }
  private ambience(dt: number) {
    this.emitT += dt; const s = this.sites, n = skyState.night, f = this.focus, R = Math.random; if (this.emitT > 0.1) { this.emitT = 0; for (const c of s.chimneys) if (R() < 0.42) this.puffs.smoke(c[0], c[1], c[2]); for (const q of s.falls) if (R() < 0.5) { const top = q[1] > 20 && q[0] < 60; this.puffs.add(q[0] + (R() - 0.5), top ? 19.7 : 9 + R() * 3, q[2] + (R() - 0.5), { vx: (R() - 0.5) * 0.7, vy: 0.4 + R() * 0.4, vz: (R() - 0.5) * 0.7 + 0.2, s0: 0.12, s1: top ? 0.5 : 1.5, max: 1.5, r: 0.95, g: 1, b: 1, a: top ? 0.3 : 0.4 }); }
      const x = f.x + (R() - 0.5) * 24, z = f.z + (R() - 0.5) * 24; const gy = this.w.top(clamp(Math.floor(x), 0, W - 1), clamp(Math.floor(z), 0, W - 1)); if (gy > 10) { const id = this.w.get(Math.floor(x), gy, Math.floor(z)); if (n > 0.55) { if (id === B.TURF || isLeaf(id)) this.puffs.add(x, gy + 1.2 + R() * 1.4, z, { vx: (R() - 0.5) * 0.3, vy: 0.08, vz: (R() - 0.5) * 0.3, s0: 0.075, s1: 0.075, max: 4 + R() * 2, r: 1.5, g: 1.9, b: 0.55, a: 0.95, add: 1, wob: 0.7 }); } else { if (id === B.LEAFGOLD && R() < 0.8) this.leafFall(x, gy, z, true); if (R() < 0.5) this.puffs.add(x, gy + 1 + R() * 4, z, { vx: 0.12, vy: 0.05, vz: 0.05, s0: 0.024, s1: 0.024, max: 5, r: 1.6, g: 1.4, b: 0.9, a: 0.5, add: 1, wob: 0.35 }); } }
      for (const l of this.light.lights.values()) { if (l.win || Math.abs(l.x - f.x) + Math.abs(l.z - f.z) > 24) continue; const b = this.w.get(l.x, l.y, l.z); if (b === B.CAMPFIRE) { if (R() < 0.5) this.puffs.add(l.x + 0.5 + (R() - 0.5) * 0.3, l.y + 0.5, l.z + 0.5 + (R() - 0.5) * 0.3, { vx: 0.2, vy: 1.3 + R(), vz: 0.1, s0: 0.032, s1: 0.012, max: 1.2, r: 3, g: 1.3, b: 0.35, a: 1, add: 1, wob: 0.8 }); if (R() < 0.28) this.puffs.smoke(l.x + 0.5, l.y + 0.8, l.z + 0.5, 0.6); } else if (b === B.BEACON && R() < 0.9) this.puffs.add(l.x + 0.5 + (R() - 0.5) * 0.5, l.y + 1.1, l.z + 0.5 + (R() - 0.5) * 0.5, { vx: 0.4, vy: 2 + R(), vz: 0.2, s0: 0.06, s1: 0.02, max: 1.7, r: 3, g: 1.3, b: 0.35, a: 1, add: 1, wob: 1 }); else if (b === B.LANTERN && n > 0.3 && R() < 0.012) this.puffs.spark(l.x + 0.5, l.y + 0.9, l.z + 0.5, [1.6, 0.9, 0.3], 0.4, 1.2, 0.025); } }
    this.growT += dt; if (this.growT > 0.25) { this.growT = 0; for (let i = 0; i < 90; i++) { const x = (R() * W) | 0, z = (R() * W) | 0, y = 14 + ((R() * 22) | 0), b = this.w.get(x, y, z); if (b === B.WHEAT && this.w.getMeta(x, y, z) && R() < 0.5) this.w.set(x, y, z, B.WHEAT, this.w.getMeta(x, y, z) === 1 ? 2 : 0); else if (b === B.SPROUT && R() < 0.12 && !this.w.get(x, y + 3, z)) this.growTree(x, y, z); else if (b === B.DIRT && !this.w.get(x, y + 1, z) && R() < 0.4 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => [0, 1, -1].some((d) => this.w.get(x + a, y + d, z + c) === B.TURF))) this.w.set(x, y, z, B.TURF); } }
    // nearest running water and fire drive the ambient beds
    let wv: any = null, wd = 1e9; for (const q of [...s.falls.map((v) => ({ x: v[0], y: v[1], z: v[2] })), { x: 57, y: 19, z: 50 }, { x: 51, y: 19, z: 42 }]) { const d = Math.hypot(q.x - f.x, q.y - f.y, q.z - f.z); if (d < wd) { wd = d; wv = q; } } let fv: any = null, fd = 1e9; for (const l of this.light.lights.values()) if (!l.win && l.r > 9) { const d = Math.hypot(l.x - f.x, l.y - f.y, l.z - f.z); if (d < fd) { fd = d; fv = l; } }
    audio.update(dt, { water: wv, fire: fv, height: clamp((this.pb.y - 18) / 26), cave: this.cave, wind: 1 });
  }
  growTree(x: number, y: number, z: number) { const ht = 3 + ((Math.random() * 3) | 0), id = Math.random() < 0.3 ? B.LEAFGOLD : B.LEAF; for (let i = 0; i < ht; i++) this.w.set(x, y + i, z, B.LOG); for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (let q = -2; q <= 2; q++) if (q * q + k * k + j * j * 1.3 < 5.6 + Math.random() && !this.w.get(x + q, y + ht + j, z + k)) this.w.set(x + q, y + ht + j, z + k, id); audio.place('leaf', { x, y, z }); for (let i = 0; i < 12; i++) this.puffs.spark(x + 0.5, y + 1 + Math.random() * 3, z + 0.5, [0.9, 1.4, 0.5], 2, 1, 0.05); }
  render() {
    const p = this.pipe; p.exposure = skyState.exp * (1 + this.cave * 0.25); p.warmth = skyState.warm; const f = this.focus.clone(); if (this.mode === 'title') p.span = 74; else p.span = clamp(this.view * 2.1, 44, 84); p.render(this.scene, this.cam, f);
  }
}
function turn(a: number, b: number, k: number) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
export { QUALITY, TOOLS };
