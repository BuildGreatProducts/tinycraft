import * as THREE from 'three';
import { B, BLOCKS, OPAQUE, SOLID, isLeaf } from '../world/blocks';
import { H, World, pk } from '../world/world';
import { Stream } from '../world/stream';
import { G as GROUND, HOME, nearest, placeAt } from '../world/atlas';
import { RGB, hex, mixc } from '../mesh/geo';
import { U, makeDetailTexture } from '../render/globals';
import { farMaterial, waterMaterial, worldMaterial } from '../render/materials';
import { LAYER, Pipeline, QUALITY } from '../render/pipeline';
import { makeBackdrop, moveBackdrop } from '../render/backdrop';
import { applySky, skyState } from '../render/sky';
import { Figure, Look, Sheep, blockMesh, flat, stuffMesh, toolMesh } from '../entities/figure';
import { Body, body, moveBody } from '../entities/physics';
import { Birds, Chips, Puffs } from '../fx/fx';
import { D, P } from '../fx/stage';
import { HUE, Spells } from '../fx/spells';
import { audio } from '../audio/audio';
import { ITEMS, Inventory, RECIPES, Recipe, TOOLS } from './items';
import { WaterSim } from './watersim';
import { Errands } from './errands';
import { Being, Beast, Folk, Gloam, Life, turn } from './life';
import { Props, Thing } from './props';
import { Travel } from './travel';
import { Magic, THREADS } from './magic';
import { Realm } from './realm';
import { Near } from './near';
import { Spot, Story } from '../story/story';
import { picture } from '../story/tapestry';
import { clamp, damp, lerp, smooth } from '../core/rng';

interface Drop { m: THREE.Mesh; b: Body; key: string; age: number; dead: boolean }
export interface Hit { x: number; y: number; z: number; nx: number; ny: number; nz: number; id: number; reach: boolean }

const PIP: Look = { skin: 0, coat: hex(0xb9781f), under: hex(0x5a6b58), trim: hex(0x2f7d80), hat: 'hood', hair: hex(0x7a4a2c), scale: 1.12 };
export const REACH = 5.6; const SAVE = 'thimblekeep.save.v2', SAVE1 = 'thimblekeep.save.v1';

export class Game {
  w = new World(); stream!: Stream; life!: Life; props!: Props; travel!: Travel; magic!: Magic; realm!: Realm; story!: Story; /** what E would do */ prompts!: Near; private backdrop!: THREE.Object3D; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(20, 1, 5, 1300); pipe: Pipeline; inv = new Inventory(); errands = new Errands(); sim!: WaterSim;
  chips!: Chips; /** every spell, spark and splash */ fx: Spells = new Spells(this); puffs = new Puffs(this.fx.s); birds = new Birds();
  pip!: Figure; pb!: Body; pyaw = 0; hp = 6; hurtT = 0; safe: [number, number, number] = [0, 0, 0]; stepAcc = 0; toolShown = ''; dead = 0; best = 0; regen = 0;
  drops: Drop[] = []; told = new Set<string>(); touchy = false; hint = ''; private warping = false; private land0 = { x: 0, z: 0 };
  // camera
  /** look here instead of at the player, while somebody is talking */ shot: { x: number; y: number; z: number; view: number; k?: number; yaw?: number; pitch?: number } | null = null; private tip = 0;
  yaw = Math.PI / 4; yawT = Math.PI / 4; view = 25; viewT = 25; pitch = 0.62; focus = new THREE.Vector3(); shake = 0; /** 0 keeps the camera still */ shaky = 1; mode: 'title' | 'play' = 'title'; titleT = 0; cut = 0;
  // input
  keys = new Set<string>(); mouse = { x: 0, y: 0, l: false, r: false, on: false }; stick = { x: 0, z: 0 }; jumpBuf = 0; coyote = 0; paused = false; touchBuild = false;
  hover: Hit | null = null; hoverBeast: Being | Thing | null = null; hoverSpot: Spot | null = null; hold: null = null; mine = { k: -1, p: 0, tick: 0 }; placeCd = 0; brackets!: THREE.Group; ghost: THREE.Mesh | null = null; ghostKey = ''; ghostMat = worldMaterial(false);
  photo = false; time = 0.31; dayLen = 780; freeze = false; now = 0; private queue: { t: number; f: () => void }[] = []; private emitT = 0; private growT = 0; private saveT = 0; private lampLevel = 1; cave = 0; lit = false;
  ui: { toast(s: string): void; hp(): void; bubble(o: THREE.Vector3, s: string, f: Folk): void; pop(key: string): void; fade(v: number): void; ride(k: string): void; map(mode: 'look' | 'gate' | 'balloon', from?: string): void; needle(dry?: boolean): void; cast(n: string): void; coins(n: number): void; banner(t: string, s: string): void; learn(t: string, s: string): void; shop(f: Folk): void } = { toast() {}, hp() {}, bubble() {}, pop() {}, fade() {}, ride() {}, map() {}, needle() {}, cast() {}, coins() {}, banner() {}, learn() {}, shop() {} };
  dropMat = flat(); private icons = new Map<string, string>(); flashMat: Figure | null = null;

  constructor(public r: THREE.WebGLRenderer) { this.pipe = new Pipeline(r); this.pipe.stage = this.fx.s; }

  async load(progress: (v: number, s: string) => void) {
    const tick = (ms = 0) => new Promise<void>((f) => setTimeout(f, ms)); progress(0.04, 'Unrolling the map'); await tick(); const saved = this.readSave(); U.uDetail.value = makeDetailTexture(); progress(0.1, 'Mixing paint'); await tick();
    const st = (this.stream = new Stream(this.w, this.r, worldMaterial(true), farMaterial(), waterMaterial())); U.uVolA.value = st.light.texA; U.uVolB.value = st.light.texB; U.uCover.value = st.coverTex; U.uLand.value = st.landTex; this.life = new Life(this); this.props = new Props(this); this.travel = new Travel(this); this.magic = new Magic(this); this.realm = new Realm(this); this.story = new Story(this); this.prompts = new Near(this); this.sim = new WaterSim(this.w);
    if (saved) { if (saved.v === 2) this.w.unpack(saved.edits); else this.w.unpackV1(saved.edits); }
    st.onTile = (tx, tz, e) => { this.life.arrive(tx, tz, e); this.props.arrive(tx, tz, e); }; st.onGone = (tx, tz) => { this.life.leave(tx, tz); this.props.leave(tx, tz); }; st.onRebuilt = () => { this.fixLayers(); this.pipe.staticSoon = true; };
    this.w.listeners.push((x, y, z, was, now) => { st.mark(x, z); if (was !== B.WATER || now !== B.WATER) this.sim.wake(x, y, z); this.pipe.staticSoon = true; });
    this.backdrop = makeBackdrop(); this.scene.add(st.group, st.waterGroup, st.farGroup, this.backdrop); this.populate(saved); this.makeBrackets(); const words = ['Raising the lands out of the mist', 'Laying bricks, one by one', 'Lighting the lamps', 'Waking the hens'];
    const t0 = performance.now(); for (;;) { st.update(this.pb.x, this.pb.z, 0.5, 40); const k = st.ready(this.pb.x, this.pb.z, 36); progress(0.12 + k * 0.8, words[Math.min(3, Math.floor(k * 4))]); if (k >= 1 || performance.now() - t0 > 60000) break; await tick(12); }
    if (this.dropIn) { this.settle(); } this.fixLayers(); progress(0.95, 'Threading the needle'); await tick(); this.makeIcons(); this.stream.update(this.pb.x, this.pb.z, 0.5, 40); progress(1, 'Ready');
  }
  private dropIn = false;
  /** make sure the player is not inside something that has since been built */
  private settle() { const p = this.pb; if (SOLID[this.w.get(Math.floor(p.x), Math.floor(p.y + 0.6), Math.floor(p.z))]) { p.y = this.life.groundY(p.x, p.z, p.y); p.vis = p.y; } }
  private fixLayers() { this.stream.waterGroup.children.forEach((o) => o.layers.set(LAYER.FX)); }
  private populate(saved: any) {
    const sp: number[] = saved?.pos ?? HOME.spawn; this.pip = new Figure(PIP); this.pb = body(sp[0], sp[1] + 0.05, sp[2]); this.safe = [sp[0], sp[1], sp[2]]; this.dropIn = !!saved; this.scene.add(this.pip.root); this.pyaw = 0.8; const T = this.travel, M = this.magic, R = this.realm;
    if (saved) {
      this.inv.slots = saved.slots; this.inv.tools = new Set(saved.tools); this.time = saved.time; this.lit = !!saved.lit; this.hp = saved.hp ?? 6;
      if (saved.v === 2) { this.errands.done = new Set(saved.done); R.seen = new Set(saved.seen); R.gates = new Set(saved.gates); R.explored = new Set(saved.expl); R.coins = saved.coins; R.mark = saved.mark ?? null; M.lv = saved.lv; M.charge = saved.charge; M.needle = saved.needle ?? []; M.loomed = !!saved.loomed; T.own = saved.own; T.last = saved.last ?? 'horse'; T.boat = saved.boat ?? null; T.restore(); this.told = new Set(saved.told ?? []); for (const t of saved.tmp ?? []) this.w.set(t.x, t.y, t.z, t.id, t.meta); }
      else this.errands.fromV1(saved.err?.[0] ?? 0, saved.err?.[1] ?? 0); this.story.load(saved.story);
    }
    this.errands.already = (id) => (id === 'road' ? R.seen.has('brindlewick') : id === 'capital' ? R.seen.has('candlemarch') : id === 'horse' ? T.own.horse !== null : id === 'dragon' ? T.own.dragon !== null : id === 'thread' ? M.lv[2] > 0 : id === 'embers' ? M.lv[0] > 0 : id === 'dews' ? M.lv[1] > 0 : id === 'moons' ? M.lv[4] > 0 : id === 'beacon' ? this.lit : id === 'log' ? this.inv.count('log') >= 3 : id === 'plank' ? this.inv.count('plank') >= 4 : false);
    this.chips = new Chips(this.w); this.scene.add(this.chips.mesh, this.birds.group); this.focus.set(this.pb.x, this.pb.y + 1, this.pb.z); this.land0 = { x: this.pb.x, z: this.pb.z };
  }
  /** a fade, a long jump, and a fade back once the new ground is there */
  warp(x: number, z: number, then: () => void = () => {}) {
    if (this.warping) return; this.warping = true; this.dead = 1; this.ui.fade(1); this.after(0.55, () => {
      const p = this.pb; Object.assign(p, { x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, y: 60, vx: 0, vy: 0, vz: 0 }); p.vis = 60; for (const d of this.drops) d.dead = true; if (Math.hypot(this.focus.x - x, this.focus.z - z) > 150) this.stream.jump(); this.focus.set(p.x, GROUND + 2, p.z); let t = 0; const wait = () => { if (this.stream.ready(p.x, p.z, 30) >= 1 || (t += 0.1) > 25) { p.y = this.life.groundY(p.x, p.z, placeAt(p.x, p.z)?.lvl ?? GROUND + 1); p.vis = p.y; this.safe = [p.x, p.y, p.z]; this.focus.set(p.x, p.y + 1, p.z); this.warping = false; this.dead = 0; then(); this.ui.fade(0); } else { p.y = p.vis = 60; p.vy = 0; this.after(0.1, wait); } }; this.after(0.1, wait);
    });
  }
  private makeBrackets() { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.6, 1.05), transparent: true, opacity: 0.9 }); const g = new THREE.Group(), a = 0.545, l = 0.17, t = 0.016; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let k = 0; k < 3; k++) { const s = [t, t, t]; s[k] = l; const p = [x * a, y * a, z * a]; p[k] -= [x, y, z][k] * (l / 2 - t / 2); const c = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), m); c.position.set(p[0], p[1], p[2]); c.layers.set(LAYER.FX); g.add(c); } g.visible = false; this.brackets = g; this.scene.add(g); }

  /* ---------------------------------------------------------------- icons */
  icon(key: string) { return this.icons.get(key) ?? ''; }
  itemMesh(key: string, mat: THREE.Material): THREE.Object3D { const it = ITEMS[key]; if (it.kind === 'tool') { const t = toolMesh(key, mat); return t; } return it.block ? blockMesh(it.block, it.meta ?? 0, mat) : stuffMesh(key, mat); }
  private makeIcons() {
    const S = 112, r = this.r, rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.86, 0.86, 0.86, -0.86, 0.1, 30), mat = worldMaterial(false), cv = document.createElement('canvas'), cx = cv.getContext('2d')!; cv.width = cv.height = S; const buf = new Uint8Array(S * S * 4);
    applySky(0.5); const sun = U.uSunDir.value.clone(); U.uSunDir.value.set(-0.25, 0.8, 0.62).normalize(); U.uFocusDist.value = 100; const keepS = U.uShadowM.value.clone(); U.uShadowM.value.makeTranslation(9, 9, 9); cam.layers.enableAll(); const O = new THREE.Vector3(Math.floor(this.pb.x), 70.5, Math.floor(this.pb.z)); cam.position.set(O.x + 7, O.y + 6, O.z + 7); cam.lookAt(O); cam.updateMatrixWorld();
    const f = (v: number) => { v = v / 255; v = v * 0.98; return 255 * Math.min(1, Math.pow(v, 1 / 2.05)); };
    for (const k of Object.keys(ITEMS)) { const m = this.itemMesh(k, mat); const g = new THREE.Group(); g.add(m); if (ITEMS[k].kind === 'tool') { const R = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), Up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), Bk = new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Bk, R.clone().sub(Up).multiplyScalar(Math.SQRT1_2), R.clone().add(Up).multiplyScalar(Math.SQRT1_2))); m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(Up, k.startsWith('spade') ? 1.1 : 0.4)); } g.updateMatrixWorld(true);
      { const inv = new THREE.Quaternion().copy(cam.quaternion).invert(), v = new THREE.Vector3(), lo = new THREE.Vector3(9, 9, 9), hi = new THREE.Vector3(-9, -9, -9); g.traverse((o) => { const ge = (o as THREE.Mesh).geometry; if (!ge) return; const q = ge.getAttribute('position'); for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q as THREE.BufferAttribute, i).applyMatrix4(o.matrixWorld).applyQuaternion(inv); lo.min(v); hi.max(v); } }); const ext = Math.max(hi.x - lo.x, hi.y - lo.y), f = Math.min(2.6, 1.6 / ext); g.scale.setScalar(f); v.addVectors(lo, hi).multiplyScalar(-0.5 * f); v.z = 0; g.position.copy(v.applyQuaternion(cam.quaternion)); }
      g.position.add(O); sc.add(g); const bright = U.uSunCol.value.clone(); U.uSunCol.value.multiplyScalar(0.42); const sky = U.uSky.value.clone(); U.uSky.value.multiplyScalar(0.62);
      r.setRenderTarget(rt); r.setClearColor(0, 0); r.autoClear = true; r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, buf); const im = cx.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4; im.data[b] = f(buf[a]); im.data[b + 1] = f(buf[a + 1]); im.data[b + 2] = f(buf[a + 2]); im.data[b + 3] = buf[a + 3]; } cx.putImageData(im, 0, 0); this.icons.set(k, cv.toDataURL('image/png')); sc.remove(g); U.uSunCol.value.copy(bright); U.uSky.value.copy(sky); }
    r.setRenderTarget(null); r.autoClear = false; rt.dispose(); U.uSunDir.value.copy(sun); U.uShadowM.value.copy(keepS); this.pipe.staticDirty = true;
  }

  private faces = new Map<string, string>();
  /** a likeness of somebody, for when they speak */
  portrait(id: string, look: Look | null): string {
    const had = this.faces.get(id); if (had !== undefined) return had; if (!look) { let q = ''; if (id === 'tree') { const p = picture('elder', 14), c = document.createElement('canvas'); c.width = c.height = 14 * 13; c.getContext('2d')!.drawImage(p, 14 * 5, 0, 14 * 13, 14 * 13, 0, 0, 14 * 13, 14 * 13); q = c.toDataURL(); } this.faces.set(id, q); return q; }
    const S = 208, r = this.r, rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }), sc = new THREE.Scene(), f = new Figure({ ...look, scale: 1 }), O = new THREE.Vector3(Math.floor(this.pb.x), 70, Math.floor(this.pb.z)), buf = new Uint8Array(S * S * 4), cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d')!, im = cx.createImageData(S, S);
    applySky(0.42); const keep = [U.uFocusDist.value, U.uShadowM.value.clone()] as const; U.uSunDir.value.set(-0.62, 0.55, 0.56).normalize(); U.uFocusDist.value = 100; U.uShadowM.value.makeTranslation(9, 9, 9); U.uSunCol.value.multiplyScalar(0.5); U.uSky.value.multiplyScalar(0.62); f.root.position.copy(O); f.root.rotation.y = -0.34; f.head.rotation.y = 0.12; sc.add(f.root); f.root.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(f.head), top = Math.max(1.12, bb.max.y - O.y), low = 0.44, h = (top - low) / 2 + 0.05, cam = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 20); cam.position.set(O.x, O.y + (top + low) / 2 + 0.75, O.z + 5); cam.lookAt(O.x, O.y + (top + low) / 2, O.z); cam.layers.enableAll(); cam.updateMatrixWorld();
    r.setRenderTarget(rt); r.setClearColor(0, 0); const ac = r.autoClear; r.autoClear = true; r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, S, S, buf); r.setRenderTarget(null); r.autoClear = ac; rt.dispose(); U.uFocusDist.value = keep[0]; U.uShadowM.value.copy(keep[1]); applySky(this.time);
    const g = (v: number) => 255 * Math.min(1, Math.pow(v / 255, 1 / 2.05)); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4; im.data[b] = g(buf[a]); im.data[b + 1] = g(buf[a + 1]); im.data[b + 2] = g(buf[a + 2]); im.data[b + 3] = buf[a + 3]; } cx.putImageData(im, 0, 0); const q = cv.toDataURL('image/png'); this.faces.set(id, q); return q;
  }

  /* ---------------------------------------------------------------- saving */
  private readSave(): any { for (const k of [SAVE, SAVE1]) try { const s = localStorage.getItem(k); const v = s && JSON.parse(s); if (v && Array.isArray(v.pos) && Array.isArray(v.slots) && v.edits) return v; } catch { /* damaged or unavailable: try the older one */ } return null; }
  save() {
    if (this.warping) return; const T = this.travel, M = this.magic, R = this.realm, grounded = !T.ride || (T.ride.kind !== 'skiff' && T.ride.kind !== 'balloon' && !T.flying); void grounded;
    try { localStorage.setItem(SAVE, JSON.stringify({ v: 2, edits: this.w.pack(), pos: this.safe.map((v) => Math.round(v * 100) / 100), slots: this.inv.slots, tools: [...this.inv.tools], done: [...this.errands.done], story: this.story.save(), time: this.time, lit: this.lit, hp: this.hp, seen: [...R.seen], gates: [...R.gates], expl: [...R.explored], coins: R.coins, mark: R.mark, lv: M.lv, charge: M.charge, needle: M.needle, loomed: M.loomed, own: T.own, last: T.last, boat: T.boat, told: [...this.told], tmp: M.tmp.map(({ x, y, z, id, meta }) => ({ x, y, z, id, meta })) })); } catch { /* storage may be unavailable */ }
  }
  hasSave() { return !!this.readSave(); }
  wipe() { try { localStorage.removeItem(SAVE); localStorage.removeItem(SAVE1); } catch { /* ignore */ } }

  after(t: number, f: () => void) { this.queue.push({ t: this.now + t, f }); }
  albedo(id: number): RGB { return BLOCKS[id].albedo; }

  /* ---------------------------------------------------------------- picking */
  private ray = new THREE.Raycaster(); private v2 = new THREE.Vector2();
  private inCut(x: number, y: number, z: number, leaf = false) { if (this.cut < 0.5) return false; const c = U.uCutPos.value, d = U.uCutDir.value, rx = x + 0.5 - c.x, ry = y + 0.5 - c.y, rz = z + 0.5 - c.z, t = rx * d.x + ry * d.y + rz * d.z; if (t < 0.45 || ry < (leaf ? -0.9 : 0.5)) return false; const px = rx - d.x * t, py = (ry - d.y * t) * 0.85, pz = rz - d.z * t; return Math.hypot(px, py, pz) < (2.0 + t * 0.14) * U.uCut.value; }
  pick() {
    this.hover = null; this.hoverBeast = null; this.hoverSpot = null; this.hint = ''; if (!this.mouse.on || this.mode !== 'play' || this.paused) return; this.v2.set((this.mouse.x / innerWidth) * 2 - 1, 1 - (this.mouse.y / innerHeight) * 2); this.ray.setFromCamera(this.v2, this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction; const w = this.w;
    // creatures first
    let bd = 0.42; const test = (e: any, y: number, rad: number) => { const px = e.b.x - o.x, py = e.b.vis + y - o.y, pz = e.b.z - o.z, t = px * d.x + py * d.y + pz * d.z, q = Math.hypot(px - d.x * t, py - d.y * t, pz - d.z * t) / rad; if (q < 1 && q * 0.42 < bd && Math.hypot(e.b.x - this.pb.x, e.b.z - this.pb.z) < 4.2 + rad) { bd = q * 0.42; this.hoverBeast = e; } };
    const L = this.life, sz0: Record<string, [number, number]> = { sheep: [0.4, 0.5], hen: [0.25, 0.3], horse: [0.8, 0.95], deer: [0.6, 0.6], cat: [0.2, 0.3], mossback: [1, 1.5], dragon: [1.2, 1.7] }; for (const g of L.gloams) test(g, 0.35, 0.6); for (const b of L.beasts) if (!this.travel.on(b)) test(b, ...sz0[b.kind]); for (const f of L.folk) test(f, 0.6, 0.45); for (const t of this.props.things) if (t.id !== this.props.gone) test(t, t.hy, t.rad); if (this.travel.parked) test(this.travel.parked, 0.5, 1.1);
    if (!this.hoverBeast) for (const s of this.story.spots) { const px = s.x - o.x, py = s.y + 0.6 - o.y, pz = s.z - o.z, t = px * d.x + py * d.y + pz * d.z; if (Math.hypot(px - d.x * t, py - d.y * t, pz - d.z * t) < 0.75) this.hoverSpot = s; }
    const e = this.hoverBeast as Being | Thing | null; if (e) this.hint = this.prompts.label(e)[0]; if (this.hoverSpot) this.hint = this.hoverSpot.label;
    const start = d.y < 0 ? Math.max(0, (H - o.y) / Math.min(-0.05, d.y)) : 0; const sx = o.x + d.x * start, sy = o.y + d.y * start - 0.001, sz = o.z + d.z * start;
    w.ray(sx, sy, sz, d.x, d.y, d.z, 190, (x, y, z, t, nx, ny, nz) => {
      const id = w.get(x, y, z); if (!id || id === B.WATER || y < 1) return false; if (this.inCut(x, y, z, isLeaf(id))) return false; const df = BLOCKS[id];
      if (!df.opaque && (df.plant || df.h < 1 || id === B.LANTERN || id === B.FENCE || id === B.FLAG || id === B.CAMPFIRE)) { const hh = df.plant ? 0.55 : id === B.CAMPFIRE ? 0.5 : id === B.LANTERN ? 1.1 : df.h, m = id === B.LANTERN || id === B.FENCE || id === B.FLAG ? 0.28 : 0.08; const lo = [x + m, y, z + m], hi = [x + 1 - m, y + hh, z + 1 - m], S = [sx, sy, sz], D = [d.x, d.y, d.z]; let t0 = 0, t1 = 1e9; for (let k = 0; k < 3; k++) { const a = (lo[k] - S[k]) / D[k], b = (hi[k] - S[k]) / D[k]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 > t1) return false; if (nx === 0 && nz === 0) ny = 1; }
      const p = this.pb, dist = Math.hypot(x + 0.5 - p.x, (y + 0.5 - p.y - 0.6) * 0.85, z + 0.5 - p.z); this.hover = { x, y, z, nx, ny, nz, id, reach: dist < REACH }; if (dist < REACH && !e && !this.hoverSpot) this.hint = this.realm.hint(x, y, z, id); return true;
    });
    // somewhere a block is wanted: pointing roughly at it is enough
    for (const [x, y, z] of this.story.first.wish()) { const S = [o.x, o.y, o.z], D = [d.x, d.y, d.z], c = [x, y, z], m = 0.16; let a = 0, b = 1e9; for (let k = 0; k < 3; k++) { const u = (c[k] - m - S[k]) / D[k], v = (c[k] + 1 + m - S[k]) / D[k]; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); } if (a > b) continue; const p = this.pb; this.hover = { x, y, z, nx: 0, ny: 0, nz: 0, id: 0, reach: Math.hypot(x + 0.5 - p.x, y - p.y - 0.1, z + 0.5 - p.z) < REACH }; break; }
  }

  /* ---------------------------------------------------------------- blocks */
  spawnDrop(key: string, x: number, y: number, z: number, pop = 1) { const m = this.itemMesh(key, this.dropMat) as THREE.Mesh; const it = ITEMS[key]; m.scale.setScalar(it.block ? 0.27 : 0.42); const g = m; g.traverse((o) => o.layers.set(LAYER.DYN)); this.scene.add(g); const b = body(x, y, z, 0.1, 0.2); b.vx = (Math.random() - 0.5) * 2 * pop; b.vz = (Math.random() - 0.5) * 2 * pop; b.vy = 3.2 * pop; this.drops.push({ m: g, b, key, age: Math.random() * 0.1, dead: false }); if (this.drops.length > 160) this.drops[0].dead = true; }
  dropsOf(id: number, m: number): [string, number][] {
    if (id === B.TILE) return [[['tile', 'tileteal', 'thatch'][(m & 7) % 3], 1]]; if (id === B.WHEAT) return m === 0 ? [['grain', 1 + ((Math.random() * 2) | 0)]] : []; if (isLeaf(id)) return Math.random() < 0.1 ? [['sprout', 1]] : Math.random() < 0.18 ? [[BLOCKS[id].drop!, 1]] : []; if (id === B.SPROUT) return [['sprout', 1]];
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
    while (st.length && out.length < 40) { const [a, b, c] = st.pop()!; if (b < y || !w.inside(a, b, c)) continue; const i = pk(a, b, c); if (seen.has(i)) continue; seen.add(i); if (w.get(a, b, c) !== B.LOG || (w.getMeta(a, b, c) & 3) !== 0) continue; out.push([a, b, c]); for (let j = 0; j <= 1; j++) for (let k = -1; k <= 1; k++) for (let q = -1; q <= 1; q++) { if (isLeaf(w.get(a + q, b + j, c + k))) leafy = true; st.push([a + q, b + j, c + k]); } }
    if (!leafy) return; out.sort((a, b) => a[1] - b[1]); out.forEach(([a, b, c], i) => this.after(0.09 + i * 0.07, () => { if (w.get(a, b, c) === B.LOG) this.breakAt(a, b, c, false, i % 2 === 1), this.spawnDrop('log', a + 0.5, b + 0.5, c + 0.5, 0.6), this.errands.bump('log', 0); }));
    const lv: [number, number, number][] = []; const top = out[out.length - 1] ?? [x, y, z]; for (let b = y; b <= top[1] + 5; b++) for (let c = z - 4; c <= z + 4; c++) for (let a = x - 4; a <= x + 4; a++) if (isLeaf(w.get(a, b, c))) { let held = false; for (let q = -3; q <= 3 && !held; q++) for (let k = -3; k <= 3 && !held; k++) for (let j = -2; j <= 2; j++) { const i = pk(a + q, b + j, c + k); if (w.get(a + q, b + j, c + k) === B.LOG && !seen.has(i) && Math.abs(q) + Math.abs(k) + Math.abs(j) < 5) { held = true; break; } } if (!held) lv.push([a, b, c]); }
    lv.sort((a, b) => a[1] - b[1]); const T = 0.25 + out.length * 0.07; lv.forEach(([a, b, c], i) => this.after(T + (i / lv.length) * 0.9 + Math.random() * 0.12, () => { const id = w.get(a, b, c); if (!isLeaf(id)) return; if (Math.random() < 0.16) for (const [k] of this.dropsOf(id, 0)) this.spawnDrop(k, a + 0.5, b + 0.5, c + 0.5, 0.5); this.breakAt(a, b, c, false, i % 5 !== 0); }));
  }
  private leafFall(x: number, y: number, z: number, gold: boolean) { this.fx.s.bit({ k: P.PETAL, x, y, z, vx: 0.25, vy: -0.75, vz: 0.1, life: 3.4, c: gold ? [0.95, 0.62, 0.22] : [0.45, 0.58, 0.24], s0: 0.07, s1: 0.07, curl: 0.5, spin: 1.5 + Math.random() * 3 }); }

  placeCell(): [number, number, number] | null { const h = this.hover; if (!h) return null; const d = BLOCKS[h.id]; if (d.plant) return [h.x, h.y, h.z]; const x = h.x + h.nx, y = h.y + h.ny, z = h.z + h.nz; const at = this.w.get(x, y, z); if (at && at !== B.WATER && !BLOCKS[at].plant) return null; if (!this.w.inside(x, y, z) || y < 1 || y > H - 3) return null; return [x, y, z]; }
  private facing(x: number, z: number) { const dx = this.pb.x - x - 0.5, dz = this.pb.z - z - 0.5; return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2; }
  metaFor(id: number, it: { meta?: number }, x: number, z: number) { const h = this.hover!; if (id === B.LOG) return h.nx ? 1 : h.nz ? 2 : 0; if (id === B.STEPS || id === B.DOOR || id === B.BENCH) return this.facing(x, z); return it.meta ?? 0; }
  usePlace() {
    const s = this.inv.held(), h = this.hover;
    if (h?.reach && h.id === B.CAMPFIRE && U.uNight.value > 0.6 && !s) return this.sleep(); if (!s) { if (h?.reach) this.ui.toast('Pick something from your belt first'); return; } const it = ITEMS[s.key];
    if (it.food) { if (this.hp >= 6) { this.ui.toast('You are quite full'); return audio.deny(); } this.inv.takeSel(); this.hp = Math.min(6, this.hp + it.food); this.ui.hp(); audio.munch(); this.placeCd = 0.5; this.fx.crosses(this.pb.x, this.pb.y + 1, this.pb.z, HUE.gold, 8, 1.4); return; }
    if (!it.block || !h) return; const c = this.placeCell(); if (!c || !h.reach) { audio.deny(); this.placeCd = 0.25; return; } const [x, y, z] = c, id = it.block, w = this.w, below = w.get(x, y - 1, z);
    if (BLOCKS[id].plant && below !== B.TURF && below !== B.DIRT) { this.ui.toast('That wants soil beneath it'); audio.deny(); this.placeCd = 0.3; return; } if (id === B.DOOR && w.get(x, y + 1, z)) { audio.deny(); return; }
    // standing where the block goes? hop on top of it
    const p = this.pb; if (SOLID[id]) { const over = p.x + p.r > x && p.x - p.r < x + 1 && p.z + p.r > z && p.z - p.r < z + 1; if (over && p.y < y + 1 && p.y + p.h > y) { if (Math.floor(p.y + 0.3) === y && !SOLID[w.get(x, y + 2, z)] && !SOLID[w.get(x, y + 1, z)]) { p.y = y + 1.02; p.vy = 2.6; p.ground = false; } else { audio.deny(); this.placeCd = 0.2; return; } } for (const b of [...this.life.folk, ...this.life.beasts]) if (Math.abs(b.b.x - x - 0.5) < 0.6 && Math.abs(b.b.z - z - 0.5) < 0.6 && b.b.y < y + 1 && b.b.y + b.b.h > y) { audio.deny(); this.placeCd = 0.2; return; } }
    this.inv.takeSel(); w.set(x, y, z, id, this.metaFor(id, it, x, z)); if (id === B.DOOR) w.set(x, y + 1, z, id, w.getMeta(x, y, z)); if (below === B.TURF && OPAQUE[id]) w.set(x, y - 1, z, B.DIRT);
    const at = { x: x + 0.5, y: y + 0.5, z: z + 0.5 }; audio.place(BLOCKS[id].mat, at); if (id === B.LANTERN || id === B.CAMPFIRE) audio.ignite(at); this.pip.strike(); this.puffs.dust(at.x, y, at.z, 4); this.placeCd = 0.17; if (id === B.LANTERN) this.errands.bump('light'); if (id === B.BEACON) this.tryBeacon(x, y, z);
  }
  private tryBeacon(x: number, y: number, z: number) { const s = HOME.beacon; if (Math.hypot(x - s[0], z - s[2]) > 5 || y < s[1] - 2) { this.ui.toast('It wants to be higher. Try the top of the tall tower'); return; } this.after(0.7, () => { this.w.set(x, y, z, B.BEACON, 1); this.lit = true; audio.ignite(); audio.fanfare(); this.shake = 0.5; this.viewT = 42; this.errands.bump('beacon'); for (let i = 0; i < 26; i++) this.after(0.8 + i * 0.42, () => { const q = this.cam.quaternion, v = new THREE.Vector3((Math.random() - 0.5) * 24, 2 + Math.random() * 11, 0).applyQuaternion(q); this.firework(x + v.x, y + v.y, z + v.z); }); for (const g of this.life.gloams) g.hp = 0; }); }
  firework(x: number, y: number, z: number) { const c = ([[9, 3.6, 1.0], [1.2, 5, 7], [8, 1.6, 1.4], [4.5, 7, 1.6]] as RGB[])[(Math.random() * 4) | 0]; this.fx.firework(x, y, z, c.map((v) => v * 0.62) as RGB); audio.firework({ x, y, z }); }
  sleep() { this.dead = 1; this.ui.fade(1); this.after(1.1, () => { this.time = 0.275; this.hp = 6; this.ui.hp(); for (const g of this.life.gloams) g.hp = 0; }); this.after(1.7, () => { this.ui.fade(0); this.dead = 0; this.ui.toast('Morning. The kettle is on'); audio.quest(); this.save(); }); }

  craft(r: Recipe) { if (!this.inv.can(r) || (r.bench && !this.nearBench())) { audio.deny(); return false; } for (const [k, n] of r.need) this.inv.take(k, n); const left = this.inv.add(r.out, r.n); for (let i = 0; i < left; i++) this.spawnDrop(r.out, this.pb.x, this.pb.y + 1, this.pb.z); audio.craft(); this.fx.crafted(this.pb); this.pip.squash = 0.18; this.ui.pop(r.out); if (r.out === 'plank') this.errands.bump('plank', 4); if (r.out === 'pick1') this.errands.bump('pick'); if (r.out === 'pick2') this.errands.bump('pick2'); return true; }
  nearBench() { const p = this.pb; for (let y = -2; y <= 2; y++) for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) if (this.w.get(Math.floor(p.x) + x, Math.floor(p.y) + y, Math.floor(p.z) + z) === B.BENCH) return true; return false; }
  recipes() { return RECIPES; }

  interact(e: Being | Thing) {
    this.pip.strike(); const p = this.pb; if (e.kind === 'gloam') return; this.pyaw = Math.atan2(e.b.x - p.x, e.b.z - p.z); if (e.kind === 'thing') { this.travel.board(e); return; }
    if (e.kind === 'folk' && e.who) { void this.story.talk(e); return; } if (e.kind === 'folk') { e.f.talk = 1.2; e.wait = 3; e.yaw = Math.atan2(p.x - e.b.x, p.z - e.b.z); audio.babble(e.b, e.voice, 6 + ((Math.random() * 4) | 0)); if (e.role === 'trader') { this.ui.shop(e); return; } if (e.role === 'stable' && this.travel.own.horse === null) { this.ui.bubble(new THREE.Vector3(), 'Any with a saddle on. Bring it back or do not, they know the way.', e); return; } this.ui.bubble(new THREE.Vector3(e.b.x, e.b.y + 1.55, e.b.z), this.realm.talk(e), e); return; }
    const k = e.kind; if (k === 'horse' || k === 'dragon' || k === 'mossback') { this.travel.mount(e); return; }
    if (e.id === 'admiral') { audio.sheep(e.b); e.follow = 60; e.wait = 0; this.fx.hearts(e.b.x, e.b.y + 0.8, e.b.z, 3); this.ui.toast('Admiral inspects you, and falls in behind'); return; }
    if (k === 'sheep') { audio.sheep(e.b); const s = e.m as Sheep; if (s.shorn <= 0) { s.shorn = 75; for (let i = 0; i < 1 + ((Math.random() * 2) | 0); i++) this.spawnDrop('wool', e.b.x, e.b.y + 0.6, e.b.z); this.chips.emit(e.b.x, e.b.y + 0.4, e.b.z, [0.85, 0.8, 0.7], 12, { s: 0.08 }); } } else if (k === 'hen') { audio.hen(e.b); e.b.vy = 4; e.scare = 1.4; this.chips.emit(e.b.x, e.b.y + 0.3, e.b.z, [0.9, 0.85, 0.75], 5, { s: 0.05, g: 3 }); } else if (k === 'cat') audio.meow(e.b); else { audio.sheep(e.b); e.follow = 8; }
    this.fx.hearts(e.b.x, e.b.y + 0.8, e.b.z, 3);
  }
  hit(g: Gloam) { const p = this.pb; this.pip.strike(); audio.swing(); this.pyaw = Math.atan2(g.b.x - p.x, g.b.z - p.z); if (Math.hypot(g.b.x - p.x, g.b.z - p.z) > 2.3) return; g.hp--; g.hurt = 0.18; this.fx.hit(g.b.x, g.b.y + 0.45, g.b.z); const l = Math.hypot(g.b.x - p.x, g.b.z - p.z) || 1; g.b.vx = ((g.b.x - p.x) / l) * 6; g.b.vz = ((g.b.z - p.z) / l) * 6; g.b.vy = 4; g.b.ground = false; g.hop = 0.9; if (g.hp > 0) audio.bonk(g.b); else if (Math.random() < 0.55) this.spawnDrop('ember', g.b.x, g.b.y + 0.4, g.b.z); }
  damage(n: number, fx = 0, fz = 0) { if (this.hurtT > 0 || this.dead) return; this.hp -= n; this.hurtT = 1; this.regen = 0; this.shake = 0.3; audio.hurt(); this.fx.hurt(this.pb); this.ui.hp(); this.pb.vx += fx; this.pb.vz += fz; this.pb.vy = 4; this.pb.ground = false; if (this.hp <= 0) this.faint('You nodded off. Someone carried you home'); }
  faint(msg: string) { if (this.dead) return; const pl = this.realm.place, g = pl && this.realm.gates.has(pl.id) ? pl.id : 'home'; this.travel.hopOff(true); const to = g === 'home' ? [HOME.spawn[0], HOME.spawn[2]] : [pl!.x + 1.5, pl!.z + 2.5]; this.warp(to[0], to[1], () => { this.hp = 6; this.ui.hp(); for (const g of this.life.gloams) g.hp = 0; this.ui.toast(msg); }); }

  /* ---------------------------------------------------------------- frame */
  update(dt: number) {
    this.now += dt; U.uTime.value = this.now; for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].t <= this.now) { const q = this.queue.splice(i, 1)[0]; q.f(); }
    if (!this.freeze && (this.mode === 'play' ? !this.paused : false)) this.time = (this.time + dt / this.dayLen) % 1; applySky(this.mode === 'title' ? 0.712 : this.time); audio.night = skyState.night;
    if (!this.warping) this.player(dt); this.life.update(dt); this.travel.parked?.m.update(dt, 0, 0); this.props.update(dt); this.magic.update(dt); this.fx.s.update(dt, this.now); this.realm.update(dt); this.story.update(dt); this.loot(dt); this.sim.update(dt); this.camera(dt); this.pick(); this.prompts.update(dt); this.work(dt); this.ambience(dt); this.chips.update(dt); this.birds.update(this.now, skyState.night, this.focus.x - 7, this.focus.z - 7);
    this.stream.fast = this.travel.flying; const lead = this.travel.ride ? 0.9 : 0, sx = this.mode === 'title' ? this.focus.x : this.pb.x + this.pb.vx * lead, sz = this.mode === 'title' ? this.focus.z : this.pb.z + this.pb.vz * lead; this.stream.update(sx, sz, dt, 3); U.uWin.value.set(sx, sz, this.stream.near, this.stream.far); moveBackdrop(this.backdrop, this.focus.x, this.focus.z);
    this.saveT += dt; if (this.saveT > 12 && this.mode === 'play') { this.saveT = 0; this.save(); }
  }
  private player(dt: number) {
    const b = this.pb, k = this.keys; let ix = 0, iz = 0; if (this.mode === 'play' && !this.paused && !this.dead) { ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.stick.x; iz = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.stick.z; }
    const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; } const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); // camera sits at +yaw, so "up" walks away from it
    let mx = -cy * iz + sy * ix, mz = -sy * iz - cy * ix; const shift = k.has('ShiftLeft') || k.has('ShiftRight') || this.runLock, run = shift ? 1.5 : 1, top = (b.water ? 2.2 : 3.7) * run, M = this.magic; if (!this.w.loaded(b.x, b.z)) return;
    if (this.travel.ride) { const on = this.mode === 'play' && !this.paused && !this.dead; this.travel.drive(dt, on ? mx : 0, on ? mz : 0, shift, on && k.has('Space'), on && (this.travel.flying ? k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Sink') : false)); this.seated(dt); return; }
    // walk up to something out of reach while the button is held
    if (!l && this.mouse.l && this.hover && !this.hover.reach && this.mode === 'play' && !this.paused && !this.dead) { const dx = this.hover.x + 0.5 - b.x, dz = this.hover.z + 0.5 - b.z, q = Math.hypot(dx, dz); if (q > 1) { mx = dx / q; mz = dz / q; } }
    const acc = M.push > 0 ? 0.9 : b.ground ? 14 : 5; if (M.dash > 0) { b.vx = M.dashX; b.vz = M.dashZ; b.vy = Math.max(b.vy, 0.6); } else { b.vx += (mx * top - b.vx) * damp(acc, dt); b.vz += (mz * top - b.vz) * damp(acc, dt); } const moving = Math.hypot(mx, mz) > 0.1; if (moving && !(this.mouse.l && this.hover?.reach)) this.pyaw = turn(this.pyaw, Math.atan2(mx, mz), damp(13, dt));
    this.jumpBuf -= dt; this.coyote = b.ground ? 0.1 : this.coyote - dt; if (this.mode === 'play' && !this.paused && k.has('Space')) this.jumpBuf = 0.08; if (this.dead) this.jumpBuf = 0;
    if (this.jumpBuf > 0 && (this.coyote > 0 || b.water)) { b.vy = b.water ? 4.6 : 7.7; b.ground = false; this.coyote = 0; this.jumpBuf = 0; if (!b.water) { audio.jump(); this.puffs.dust(b.x, b.y, b.z, 3); } }
    if (M.hover > 0) b.vy += (2.5 - b.vy) * damp(6, dt); else if (M.feather && b.vy < -1.5) b.vy = -1.5; const wasW = b.water, vy = b.vy, land = moveBody(this.w, b, dt, M.hover > 0 ? 0 : 24); if (b.water && !wasW) { audio.splash(1, b); this.fx.splash(b.x, Math.ceil(b.y) - 0.12, b.z, 0.9); }
    if (b.blocked && moving && b.ground && b.hitH > 0.6 && b.hitH <= 1.1 && this.mode === 'play') { b.vy = 7.2; b.ground = false; audio.jump(); } // auto-hop
    if (land > 3) { const m = this.matUnder(b); audio.land(m, clamp((land - 3) / 12)); this.pip.squash = clamp(land * 0.022, 0.05, 0.3); this.puffs.dust(b.x, b.y, b.z, 5); if (land > 16.5) this.damage(Math.ceil((land - 15.5) / 2.6)); }
    const sp = Math.hypot(b.vx, b.vz); if (b.ground && sp > 0.8) { this.stepAcc += sp * dt; if (this.stepAcc > 0.62) { this.stepAcc = 0; audio.step(this.matUnder(b)); if (Math.random() < 0.4) this.puffs.dust(b.x, b.y, b.z, 1); this.errands.bump('walk', 1); } } else if (b.water && sp > 0.5) { this.stepAcc += dt; if (this.stepAcc > 0.5) { this.stepAcc = 0; audio.step('water'); } }
    if (b.ground && !b.water && this.w.opaque(Math.floor(b.x), Math.floor(b.y) - 1, Math.floor(b.z))) if (this.w.get(Math.floor(b.x), Math.floor(b.y) - 1, Math.floor(b.z)) !== B.FROST) this.safe = [b.x, b.y, b.z];
    if (b.y < 3 && !this.dead) { const s = this.safe; if (!this.w.loaded(s[0], s[2])) { this.warp(s[0], s[2]); return; } this.dead = 1; this.ui.fade(1); this.after(0.7, () => { Object.assign(b, { x: Math.floor(s[0]) + 0.5, y: s[1] + 0.3, z: Math.floor(s[2]) + 0.5, vx: 0, vy: 0, vz: 0 }); b.vis = b.y; this.dead = 0; this.ui.fade(0); this.damage(1); this.ui.toast('That was a long way down'); }); }
    const cx = Math.floor(b.x), cyy = Math.floor(b.y + 0.4), cz = Math.floor(b.z); if (this.w.get(cx, cyy, cz) === B.DOOR) audio.door();
    this.hurtT = Math.max(0, this.hurtT - dt * 0.62); this.regen += dt; if (this.regen > 14 && this.hp < 6) { this.regen = 0; this.hp++; this.ui.hp(); }
    this.pip.mat.uniforms.uFlash.value = this.hurtT > 0.88 ? 0.35 : 0; this.pip.root.visible = !(this.hurtT > 0 && this.hurtT < 0.88 && Math.floor(this.now * 14) & 1); this.pip.update(dt, sp, b.ground, b.vy, b.water); this.pip.place(b.x, b.vis, b.z, this.pyaw); void vy;
    // the pack lantern wakes up in the dark
    this.lamp(dt);
    const best = this.inv.best(this.hover ? BLOCKS[this.hover.id].tool : null).key; const show = best || (this.inv.tools.has('pick2') ? 'pick2' : this.inv.tools.has('pick1') ? 'pick1' : ''); if (show !== this.toolShown) { this.toolShown = show; const t = show ? toolMesh(show, this.pip.mat) : null; t?.scale.setScalar(1.25); this.pip.setTool(t); }
  }
  runLock = false;
  /** the rider goes where the saddle goes */
  private seated(dt: number) { const p = this.pb, T = this.travel, r = T.ride; this.hurtT = Math.max(0, this.hurtT - dt * 0.62); if (!r) return; this.pip.root.visible = true; this.pip.update(dt, 0, true, 0, false); const s = r.kind === 'balloon' ? 0.06 : T.seatY - (r.kind === 'skiff' ? 0.12 : 0.36), back = r.kind === 'skiff' ? -0.5 : r.kind === 'dragon' ? 0.1 : r.kind === 'horse' ? -0.05 : 0; this.pip.place(p.x + Math.sin(this.pyaw) * back, p.vis + s, p.z + Math.cos(this.pyaw) * back, this.pyaw); if (r.kind === 'dragon' && T.flying) this.pip.root.rotation.z = -(r.m.bank ?? 0) * 0.55; else this.pip.root.rotation.z = 0; if (p.ground && r.beast) this.safe = [p.x, p.y, p.z]; if (p.y < 3 && r.beast && !this.dead) { const q = this.safe; T.hopOff(true); this.warp(q[0], q[2], () => this.ui.toast('That was a long way down')); } this.lamp(dt); }
  private lamp(dt: number) {
    const b = this.pb, cx = Math.floor(b.x), cyy = Math.floor(b.y + 0.4), cz = Math.floor(b.z), sky = this.stream.light.skyAt(cx, cyy + 1, cz); this.cave += ((sky < 0.22 && this.w.top(cx, cz) > b.y + 1.5 ? 1 : 0) - this.cave) * damp(2, dt); this.lampLevel = Math.max(this.cave, skyState.night * 0.8) * (0.95 + Math.sin(this.now * 9) * 0.05); U.uCarry.value.set(b.x + Math.sin(this.pyaw) * 0.3, b.vis + 1.0, b.z + Math.cos(this.pyaw) * 0.3, (this.lampLevel + (this.magic.moth > 0 ? 0.55 : 0)) * 1.05);
  }
  private nearC = { k: 0, t: -9, v: null as number[] | null };
  near(id: number): number[] | null { const c = this.nearC; if (c.k === id && this.now - c.t < 1) return c.v; const p = this.pb; let b: number[] | null = null, bd = 1e9; for (let y = Math.max(1, Math.floor(p.y) - 6); y < Math.min(H, p.y + 12); y++) for (let z = Math.floor(p.z) - 40; z < p.z + 40; z++) for (let x = Math.floor(p.x) - 40; x < p.x + 40; x++) if (this.w.get(x, y, z) === id) { const d = (x - p.x) ** 2 + (z - p.z) ** 2 + (y - p.y) ** 2 * 3; if (d < bd) { bd = d; b = [x + 0.5, y, z + 0.5]; } } c.k = id; c.t = this.now; c.v = b; return b; }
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
      if (this.hoverBeast) { if (this.placeCd <= 0) { this.placeCd = 0.34; this.hoverBeast.kind === 'gloam' ? this.hit(this.hoverBeast) : (this.interact(this.hoverBeast), (this.mouse.l = false)); } }
      else if (h?.reach && this.realm.usable(h.id)) { if (this.placeCd <= 0) { this.placeCd = 0.4; this.pip.strike(); this.pyaw = Math.atan2(h.x + 0.5 - this.pb.x, h.z + 0.5 - this.pb.z); if (h.id !== B.SIGN || !this.inv.tools.size) { this.mouse.l = false; } this.realm.use(h.x, h.y, h.z, h.id); this.mouse.l = false; } }
      else if (this.hoverSpot) { if (this.placeCd <= 0 && Math.hypot(this.hoverSpot.x - this.pb.x, this.hoverSpot.z - this.pb.z) < 4.2) { this.placeCd = 0.4; this.mouse.l = false; this.hoverSpot.use(); } }
      else if (h?.reach && h.id) {
        const d = BLOCKS[h.id], i = pk(h.x, h.y, h.z), t = this.inv.best(d.tool); this.pyaw = turn(this.pyaw, Math.atan2(h.x + 0.5 - this.pb.x, h.z + 0.5 - this.pb.z), damp(16, dt)); if (this.mine.k !== i) { this.mine.k = i; this.mine.p = 0; this.mine.tick = 0; } mining = true;
        const locked = t.tier < d.tier || d.hard > 1e6, rate = d.tool ? (t.key ? t.speed : d.tool === 'pick' ? 0.62 : 0.95) : 1.6; if (!locked) this.mine.p += (dt * rate) / d.hard; this.mine.tick -= dt;
        if (this.mine.tick <= 0) { this.mine.tick = 0.21; this.pip.strike(); audio.dig(d.mat, this.mine.p, { x: h.x + 0.5, y: h.y + 0.5, z: h.z + 0.5 }); this.chips.emit(h.x + 0.5 + h.nx * 0.55, h.y + 0.5 + h.ny * 0.55, h.z + 0.5 + h.nz * 0.55, this.albedo(h.id), locked ? 1 : 3, { spread: 0.22, s: 0.055, sp: 1.2, up: 1.8 }); if (locked && Math.random() < 0.4) { audio.deny(); this.ui.toast(d.hard > 1e6 ? 'The root of the rock will not budge' : d.tier === 1 ? 'Too tough. You need a stone pick' : 'Too tough. You need a copper pick'); } }
        if (this.mine.p >= 1) { this.mine.k = -1; this.breakAt(h.x, h.y, h.z); this.shake = Math.max(this.shake, 0.05); }
      }
    }
    if (!mining) this.mine.k = -1; if (this.mine.k >= 0) U.uMine.value.set(h!.x, h!.y, h!.z, clamp(0.12 + this.mine.p * 0.88)); else U.uMine.value.w = 0;
  }

  private loot(dt: number) {
    const p = this.pb; for (const d of this.drops) { d.age += dt; const b = d.b, dx = p.x - b.x, dy = p.y + 0.5 - b.y, dz = p.z - b.z, r = Math.hypot(dx, dy, dz); if (d.age > 0.45 && r < 2.6 && !this.dead) { const s = Math.min(14, 3 + 9 / Math.max(0.3, r)); b.x += (dx / r) * s * dt; b.y += (dy / r) * s * dt; b.z += (dz / r) * s * dt; b.vis = b.y; if (r < 0.42) { const left = this.inv.add(d.key, 1); if (!left) { d.dead = true; audio.pickup(); this.fx.pickup(b.x - dx * 1.2, b.y + 0.2, b.z - dz * 1.2, p); this.ui.pop(d.key); this.errands.bump(d.key, 1); } else if (d.age < 4) this.ui.toast('Your pack is full'); } } else { if (b.ground) { b.vx *= 1 - damp(8, dt); b.vz *= 1 - damp(8, dt); } moveBody(this.w, b, dt, 15); } if (d.age > 240 || b.y < 2 || Math.abs(dx) > 90 || Math.abs(dz) > 90) d.dead = true; d.m.position.set(b.x, b.vis + 0.2 + Math.sin(this.now * 3 + d.age) * 0.045, b.z); d.m.rotation.y = this.now * 1.6 + b.x; if (d.dead) { this.scene.remove(d.m); d.m.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); } }
    this.drops = this.drops.filter((d) => !d.dead);
  }
  private wasRide = 0;
  /** how strong the tilt-shift is, from the menu or photo mode */
  blur = 1;
  /** height above whatever is below, when flying */
  private alt = 0;
  private camera(dt: number) {
    const p = this.pb, c = this.cam, sh0 = this.shot; let pitch: number, view: number, yaw: number;
    if (this.mode === 'title') { const home = placeAt(this.pb.x, this.pb.z), at = !home || home.kind === 'home' ? (home ? [38, 25.5, 39] : [p.x, p.y + 2, p.z]) : [home.x - 4, home.lvl + 5, home.z - 4]; this.titleT += dt; yaw = Math.PI / 4 + Math.sin(this.titleT * 0.045) * 0.42; view = 62; pitch = 0.55; this.yaw = this.yawT = yaw; this.view = view; { const a = c.aspect > 1 ? 10 : 0; this.focus.set(at[0] - Math.sin(yaw) * a, at[1], at[2] + Math.cos(yaw) * a); } }
    else if (sh0) { this.yaw += ((sh0.yaw ?? this.yawT) - this.yaw) * damp(sh0.yaw === undefined ? 9 : 2.4, dt); yaw = this.yaw; this.tip += ((sh0.pitch ?? this.pitch) - this.pitch - this.tip) * damp(2.4, dt); pitch = this.pitch + this.tip; const k = damp(sh0.k ?? 3.2, dt); this.view += (sh0.view - this.view) * k; view = this.view; this.wasRide = this.now + 1.2; const lift = sh0.view * 0.07; this.focus.x += (sh0.x - this.focus.x) * k; this.focus.y += (sh0.y - lift - this.focus.y) * k; this.focus.z += (sh0.z - this.focus.z) * k; }
    else { this.yaw += (this.yawT - this.yaw) * damp(9, dt); const rv = this.photo ? 0 : this.travel.view, vt = rv ? (rv * this.viewT) / 25 : this.viewT; this.view += (Math.min(this.travel.flying || this.travel.ride?.kind === 'balloon' ? 74 : 60, vt) - this.view) * damp(rv || this.wasRide > this.now ? 1.6 : 8, dt); if (rv) this.wasRide = this.now + 2; yaw = this.yaw; view = this.view; this.tip *= 1 - damp(3, dt); pitch = this.pitch + this.tip; const k = damp(6.5, dt); const ld = this.travel.flying ? 0.55 : this.travel.ride ? 0.3 : 0.16; this.focus.x += (p.x + p.vx * ld - this.focus.x) * k; this.focus.z += (p.z + p.vz * ld - this.focus.z) * k; this.focus.y += (p.vis + 0.9 - this.focus.y) * damp(4.5, dt); }
    { const T = this.travel, up = T.flying || T.ride?.kind === 'balloon' ? clamp(p.vis - Math.max(19, this.w.top(Math.floor(p.x), Math.floor(p.z)) + 1), 0, 50) : 0; this.alt += (up - this.alt) * damp(2, dt); }
    this.shake = Math.max(0, this.shake - dt); const sh = this.shake * 0.22 * this.shaky, dist = view / 2 / Math.tan((c.fov * Math.PI) / 360); const f = this.focus, ox = Math.sin(this.now * 61) * sh, oy = Math.cos(this.now * 53) * sh; const off = view * 0.02;
    c.position.set(f.x + Math.cos(yaw) * Math.cos(pitch) * dist + ox, f.y + off + Math.sin(pitch) * dist + oy, f.z + Math.sin(yaw) * Math.cos(pitch) * dist); c.lookAt(f.x + ox, f.y + off + oy, f.z); c.updateMatrixWorld(true); audio.listener = f; audio.right = [Math.sin(yaw), -Math.cos(yaw)];
    // look-through when something stands between lens and player
    const hx = p.x, hy = p.vis + 0.75, hz = p.z, d = new THREE.Vector3(c.position.x - hx, c.position.y - hy, c.position.z - hz).normalize(); let hidden = 0; if (this.mode === 'play' && !this.travel.flying) for (const o of [0, 0.5]) this.w.ray(hx, hy + o, hz, d.x, d.y, d.z, 46, (x, y, z, t) => { if (y >= H) return true; const b = this.w.get(x, y, z); if (t > 0.5 && (OPAQUE[b] || b === B.TILE || isLeaf(b) || b === B.AWNING || b === B.CORE)) { hidden++; return true; } return false; }); this.cut += ((hidden ? 1 : 0) - this.cut) * damp(hidden ? 9 : 4, dt); U.uCutPos.value.set(hx, p.vis + 0.55, hz); U.uCutDir.value.copy(d); U.uCut.value = this.cut < 0.02 ? 0 : this.cut * (1 + this.cave * 0.85);
  }
  private ambience(dt: number) {
    this.emitT += dt; const n = skyState.night, f = this.focus, R = Math.random, far = this.view > 40 ? 60 : 38; if (this.emitT > 0.1) {
      this.emitT = 0; for (const c of this.props.near('smoke', f.x, f.z, far)) if (R() < 0.4) this.puffs.smoke(c.x, c.y, c.z); for (const q of this.props.near('falls', f.x, f.z, 46)) if (R() < 0.6) { const top = q.x > 0 && q.x < 60 && q.z > 0 && q.z < 80 && q.y > 20, y = top ? 19.7 : 9 + R() * 3, S = this.fx.s; S.bit({ k: P.SMOKE, x: q.x + (R() - 0.5), y, z: q.z + (R() - 0.5), vx: (R() - 0.5) * 0.7, vy: 0.4 + R() * 0.4, vz: (R() - 0.5) * 0.7 + 0.2, life: 1.6, c: [0.95, 1, 1], a: top ? 0.35 : 0.42, s0: 0.14, s1: top ? 0.55 : 1.5, curl: 0.15, spin: R() - 0.5 }); if (top) for (let i = 0; i < 3; i++) S.bit({ k: P.DROP, x: q.x + (R() - 0.5) * 1.1, y, z: q.z + (R() - 0.5), vx: (R() - 0.5) * 1.8, vy: 1 + R() * 1.8, vz: (R() - 0.5) * 1.8, life: 0.5 + R() * 0.3, c: [0.8, 0.95, 1.05], s0: 0.045, s1: 0.02, g: -9, stretch: 0.1 }); }
      const x = f.x + (R() - 0.5) * 24, z = f.z + (R() - 0.5) * 24; const gy = this.w.top(Math.floor(x), Math.floor(z)); if (gy > 10) { const id = this.w.get(Math.floor(x), gy, Math.floor(z)); if (n > 0.55) { if (id === B.TURF || isLeaf(id)) this.fx.s.bit({ k: P.MOTE, x, y: gy + 1.2 + R() * 1.4, z, vx: (R() - 0.5) * 0.3, vy: 0.06, vz: (R() - 0.5) * 0.3, life: 5 + R() * 3, c: [1.7, 2.2, 0.55], s0: 0.17, s1: 0.17, curl: 0.55 }); } else { if (id === B.LEAFGOLD && R() < 0.8) this.leafFall(x, gy, z, true); else if (id === B.BLOSSOM) this.fx.s.bit({ k: P.PETAL, x, y: gy, z, vx: 0.35, vy: -0.6, vz: 0.15, life: 4, c: [1, 0.62, 0.72], s0: 0.06, s1: 0.06, curl: 0.6, spin: 2 + R() * 3 }); else if (id === B.SNOW && R() < 0.5) for (let i = 0; i < 3; i++) this.fx.s.bit({ k: P.GLOW, x: x + (R() - 0.5) * 8, y: gy + 5 + R() * 4, z: z + (R() - 0.5) * 8, vx: 0.3, vy: -0.8, vz: 0.1, life: 6, c: [0.95, 1.0, 1.05], s0: 0.06, s1: 0.06, curl: 0.45 }); if (id === B.GLOWCAP || id === B.SILVERLEAF) this.fx.s.bit({ k: P.MOTE, x, y: gy + 0.5, z, vy: 0.2, life: 4, c: [1.4, 1, 2.2], s0: 0.12, s1: 0.06, curl: 0.35 }); if (R() < 0.5) this.puffs.add(x, gy + 1 + R() * 4, z, { vx: 0.12, vy: 0.05, vz: 0.05, s0: 0.024, s1: 0.024, max: 5, r: 1.6, g: 1.4, b: 0.9, a: 0.5, add: 1, wob: 0.35 }); } }
      for (const li of this.stream.lamps.values()) { if (!li.length || Math.abs(li[0].x - f.x) + Math.abs(li[0].z - f.z) > 40) continue; for (const l of li) { if (l.win || Math.abs(l.x - f.x) + Math.abs(l.z - f.z) > 24) continue; const b = this.w.get(l.x, l.y, l.z); const S = this.fx.s, X = l.x + 0.5, Y = l.y, Z = l.z + 0.5; if (b === B.CAMPFIRE) { for (let i = 0; i < 2; i++) S.bit({ k: P.FLAME, x: X + (R() - 0.5) * 0.24, y: Y + 0.22, z: Z + (R() - 0.5) * 0.24, vy: 0.9 + R() * 0.6, life: 0.5 + R() * 0.3, c: HUE.fire, s0: 0.26, s1: 0.06, curl: 0.08, spin: R() - 0.5 }); if (R() < 0.45) S.bit({ k: P.SPARK, x: X, y: Y + 0.5, z: Z, vx: 0.2, vy: 1.4 + R(), vz: 0.1, life: 1.3, c: HUE.fire, s0: 0.03, s1: 0.01, curl: 0.4, stretch: 0.12 }); if (R() < 0.22) this.puffs.smoke(X, Y + 0.9, Z, 0.6); } else if (b === B.BEACON) { if (this.w.getMeta(l.x, l.y, l.z)) { for (let i = 0; i < 3; i++) S.bit({ k: P.FLAME, x: X + (R() - 0.5) * 0.4, y: Y + 0.75, z: Z + (R() - 0.5) * 0.4, vy: 1.5 + R(), life: 0.6 + R() * 0.4, c: HUE.hot, s0: 0.42, s1: 0.1, curl: 0.12, spin: R() - 0.5 }); S.bit({ k: P.SPARK, x: X, y: Y + 1.1, z: Z, vx: 0.4, vy: 2 + R(), vz: 0.2, life: 1.8, c: HUE.fire, s0: 0.05, s1: 0.015, curl: 0.6, stretch: 0.12 }); } } else if (b === B.LANTERN && n > 0.3 && R() < 0.05) S.bit({ k: P.MOTE, x: X, y: Y + 0.9, z: Z, life: 2.5, c: [1.6, 1, 0.4], s0: 0.09, s1: 0.06, round: [X + 0.15, Z, 0.4 + R() * 0.4, 1.8], curl: 0.2 }); else if (b === B.SEAM && R() < 0.05) S.bit({ k: P.STITCH, x: X, y: Y + 0.2, z: Z, vy: 0.5, s0: 0.08, s1: 0.02, life: 1.6, c: [0.8, 1.9, 2.2], curl: 0.25, spin: 2 }); else if (b === B.VEIL && R() < 0.3) { const a = R() * 6.28; S.bit({ k: R() < 0.5 ? P.LINT : P.STITCH, x: X + Math.cos(a) * 0.9, y: Y + R(), z: Z + Math.sin(a) * 0.9, s0: 0.09, s1: 0.03, life: 1.4, c: R() < 0.5 ? HUE.moon : HUE.water, spin: 3, round: [X, Z, 0.5, 0.1] }); } else if ((b === B.RUNE || b === B.SPOOL) && R() < 0.14) S.bit({ k: P.STITCH, x: X + (R() - 0.5) * 1.2, y: Y + R(), z: Z + (R() - 0.5) * 1.2, vy: 0.4, s0: 0.09, s1: 0.02, life: 1.6, c: b === B.RUNE ? HUE.pale : HUE.gold, curl: 0.2, spin: 2 }); } }
      if (this.now > this.seamT) this.seams(f);  }
    this.growT += dt; if (this.growT > 0.25) { this.growT = 0; for (let i = 0; i < 90; i++) { const x = Math.floor(this.pb.x + (R() - 0.5) * 80), z = Math.floor(this.pb.z + (R() - 0.5) * 80), y = 14 + ((R() * 22) | 0), b = this.w.get(x, y, z); if (b === B.WHEAT && this.w.getMeta(x, y, z) && R() < 0.5) this.w.set(x, y, z, B.WHEAT, this.w.getMeta(x, y, z) === 1 ? 2 : 0); else if (b === B.SPROUT && R() < 0.12 && !this.w.get(x, y + 3, z)) this.growTree(x, y, z); else if (b === B.DIRT && !this.w.get(x, y + 1, z) && R() < 0.4 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => [0, 1, -1].some((d) => this.w.get(x + a, y + d, z + c) === B.TURF))) this.w.set(x, y, z, B.TURF); } }
    // nearest running water and fire drive the ambient beds
    let wv: any = null, wd = 1e9; for (const q of this.props.near('falls', f.x, f.z, 30)) { const d = Math.hypot(q.x - f.x, q.y - f.y, q.z - f.z); if (d < wd) { wd = d; wv = q; } } let fv: any = null, fd = 1e9; for (const li of this.stream.lamps.values()) { if (!li.length || Math.abs(li[0].x - f.x) + Math.abs(li[0].z - f.z) > 40) continue; for (const l of li) if (l.id === B.CAMPFIRE || l.id === B.BEACON) { const d = Math.hypot(l.x - f.x, l.y - f.y, l.z - f.z); if (d < fd) { fd = d; fv = l; } } }
    audio.update(dt, { water: wv, fire: fv, height: clamp((this.pb.y - 18) / 26), cave: this.cave, wind: 1, rush: this.travel.ride ? clamp(this.travel.speed / 24) : 0 });
  }
  private seamT = 0;
  /** now and then a thread of light runs along the nearest seam, dipping in and out of the turf */
  private seams(f: THREE.Vector3) {
    this.seamT = this.now + 1.6 + Math.random() * 1.6; const R = Math.random; let x = f.x + (R() - 0.5) * 22, z = f.z + (R() - 0.5) * 22; const s0 = nearest(x, z, 2); if (!s0) return; const on = (a: number, b: number): [number, number, number, number] | null => { const s = nearest(a, b, 2); if (!s) return null; for (const g of [1, -1]) { const u = a - s.uz * s.d * g, v = b + s.ux * s.d * g, t = nearest(u, v, 2); if (t && t.d < 0.4) return [u, v, s.ux, s.uz]; } return null; };
    let q = on(x, z); if (!q) return; const dir = R() < 0.5 ? 1 : -1, pts: [number, number, number][] = []; let y = this.life.groundY(q[0], q[1], f.y); for (let i = 0; i < 34 && q; i++) { const g = this.life.groundY(q[0], q[1], y); if (Math.abs(g - y) > 4) break; y = g; pts.push([q[0], y, q[1]]); x = q[0] + q[2] * 0.5 * dir; z = q[1] + q[3] * 0.5 * dir; q = on(x, z) ?? null; } if (pts.length < 10) return; const c = THREADS[(R() * 5) | 0].c; this.fx.seam(pts, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6]);
  }
  growTree(x: number, y: number, z: number) { const ht = 3 + ((Math.random() * 3) | 0), id = Math.random() < 0.3 ? B.LEAFGOLD : B.LEAF; for (let i = 0; i < ht; i++) this.w.set(x, y + i, z, B.LOG); for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (let q = -2; q <= 2; q++) if (q * q + k * k + j * j * 1.3 < 5.6 + Math.random() && !this.w.get(x + q, y + ht + j, z + k)) this.w.set(x + q, y + ht + j, z + k, id); audio.place('leaf', { x, y, z }); this.fx.crosses(x + 0.5, y + 1.5, z + 0.5, HUE.leaf, 12, 2.2); }
  render() {
    const p = this.pipe; p.exposure = skyState.exp * (1 + this.cave * 0.25); p.warmth = skyState.warm; const f = this.focus.clone(); if (this.mode === 'title') p.span = 74; else p.span = clamp(this.view * 2.1, 44, 130); { const w = this.mode === 'title' || this.photo ? 0 : smooth(30, 62, this.view); p.aperture = this.blur * lerp(1, 0.42, w); p.tilt = this.blur * lerp(1, 0.8, w); U.uClear.value = Math.max(w * 0.55, smooth(4, 28, this.alt) * 0.72); p.band = 0.046 + (this.alt * 0.95) / Math.sin(this.pitch) / (this.view / 2 / Math.tan((this.cam.fov * Math.PI) / 360)); } p.render(this.scene, this.cam, f);
  }
}
export { QUALITY, TOOLS, THREADS };
