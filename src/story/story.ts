import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Beast, Folk } from '../game/life';
import { Figure } from '../entities/figure';
import { ghostMaterial } from '../render/materials';
import { B, SOLID, isLeaf } from '../world/blocks';
import { fitAt, siteById } from '../world/atlas';
import { ITEMS } from '../game/items';
import { ARCS, Arc } from '../game/errands';
import { THREADS } from '../game/magic';
import { HUE } from '../fx/spells';
import { D, H, P } from '../fx/stage';
import { audio } from '../audio/audio';
import { skyState } from '../render/sky';
import { clamp, damp } from '../core/rng';
import { MARIN, PEOPLE, Person, SPEAK, WIL, person } from './people';
import { ECHOES, Echo } from './echoes';
import { SCRAPS } from './scraps';
import { LOGBOOK, Line, Look, Step, TALES, Tale } from './tales';
import { AFTER_ALL, LAST, MAUD } from './lines';
import { PIECES, Piece, Rope } from './set';
import { First } from './first';

type V3 = [number, number, number];
export interface Speaker { id: string; name: string; title: string; person?: Person; folk?: Folk }
/** what the story needs from the screen */
export interface Teller {
  line(who: Speaker | null, text: string): Promise<void>; ask(who: Speaker | null, text: string, opts: string[]): Promise<number>; hushed(): void;
  scene(on: boolean): void; caption(who: string, text: string): Promise<void>; chapter(kicker: string, title: string, sub: string): void; panel(e: Echo, n: number): Promise<void>;
  /** a remark in passing, that stops nobody */ bark(who: Speaker | null, lines: string[]): void;
  quest(done?: { title: string } | null): void; timer(left: number | null, label?: string): void; tune(seq: number[] | null, at?: number, mode?: 'hear' | 'play'): void; found(title: string, text: string, sub: string): void;
}
export interface Quest { id: string; kind: 'first' | 'arc' | 'echo' | 'tale'; title: string; sum: string; how: string; touch?: string; n: number; goal: number; steps: { t: string; s: 0 | 1 | 2 }[]; place: string; who?: string }
/** a place in the world that can be used */
export interface Spot { id: string; x: number; y: number; z: number; label: string; look: string; use(): void }
const wild = (s: string) => siteById(s)!;
export const NEED = { echoes: 8, hands: 5 };
const RIBBONS: [number, number][] = [[14, 27], [-20, 24], [-31, -4], [-15, -28], [16, -27], [31, 2]];
const RACE = 60;

export class Story {
  /** the world is only opened after the first day */ open = false; tales: Record<string, number> = {}; flags = new Set<string>(); echoes: string[] = []; scraps: number[] = []; got = new Set<string>(); track = 'first'; ended = false; best = 0;
  ui!: Teller; busy = false; spots: Spot[] = []; first: First; folk = new Map<string, Folk>(); private places = new Map<string, V3>(); private pieces = new Map<string, { p: Piece; at: V3 }>(); private t = 0; private fxT = 0; private idle: Record<string, number> = {}; private skip = 0;
  private admiral: Beast | null = null; private race: { i: number; t: number } | null = null; private song: { seq: number[]; at: number; hear: number } | null = null; ghosts: { f: Figure; m: THREE.ShaderMaterial; x: number; y: number; z: number; yaw: number; in: number; to: number; sink: number; back: number }[] = [];
  constructor(public g: Game) { this.first = new First(this); }
  save() { return { open: this.open, tales: this.tales, flags: [...this.flags], echoes: this.echoes, scraps: this.scraps, got: [...this.got], track: this.track, ended: this.ended, best: this.best, num: this.g.errands.num }; }
  load(s: any) {
    if (!s) { this.open = true; this.track = 'threads'; this.g.errands.closeFirst(); return; } // a game from before there was a story: nothing is locked
    this.open = !!s.open; this.tales = s.tales ?? {}; this.flags = new Set(s.flags ?? []); this.echoes = s.echoes ?? []; this.scraps = s.scraps ?? []; this.got = new Set(s.got ?? []); this.track = s.track ?? 'threads'; this.ended = !!s.ended; this.best = s.best ?? 0; Object.assign(this.g.errands.num, s.num ?? {}); this.first.resume();
  }
  get hands() { return TALES.filter((t) => this.over(t)).length; }
  over(t: Tale) { return (this.tales[t.id] ?? -1) >= t.steps.length; }
  step(t: Tale): Step | null { const i = this.tales[t.id]; return i === undefined ? null : t.steps[i] ?? null; }
  wait(t: number) { return new Promise<void>((r) => this.g.after(t, r)); }

  /* ================================================================ where things are */
  /** the nearest open bit of ground to a rough idea of a place, remembered once found */
  place(id: string, site: string, off: [number, number]): V3 {
    const c = this.places.get(id); if (c) return c; const s = wild(site), x = s.x + off[0], z = s.z + off[1], w = this.g.w, rough: V3 = [x + 0.5, s.lvl + 1, z + 0.5]; if (!w.loaded(x, z)) return rough; const taken = [...this.places.values()];
    for (const look of [2, 1, 0]) for (let r = 0; r < (look === 2 ? 8 : 12); r++) for (let k = -r; k <= r; k++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(k)) !== r) continue; const X = Math.floor(x + i), Z = Math.floor(z + k); if (!w.loaded(X, Z)) continue; const y = this.g.life.groundY(X, Z, s.lvl + 1); if (!this.fair(X, y, Z, !look) || (look === 2 && !this.seen(X, y, Z)) || Math.abs(y - s.lvl - 1) > 5 || taken.some((q) => Math.hypot(q[0] - X - 0.5, q[2] - Z - 0.5) < 1.9)) continue; let ok = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.fair(X + a, y, Z + b, !look)) ok++; if (ok < 3) continue; const v: V3 = [X + 0.5, y, Z + 0.5]; this.places.set(id, v); return v; }
    return rough;
  }
  /** nothing tall between here and the usual place of the camera, south and east */
  private seen(x: number, y: number, z: number) { const w = this.g.w; for (let j = 1; j < 9; j++) for (let k = Math.floor(j * 0.95) + 1; k < 16; k++) if (SOLID[w.get(x + j, y + k, z + j)]) return false; return true; }
  /** open ground, under open sky: a second look allows for leaves overhead */
  private fair(x: number, y: number, z: number, leafy: boolean) { const w = this.g.w, b = w.get(x, y - 1, z); if (!SOLID[b] || b === B.TILE || b === B.AWNING || isLeaf(b) || b === B.CHEST || SOLID[w.get(x, y, z)] || SOLID[w.get(x, y + 1, z)] || w.get(x, y, z) === B.WATER) return false; for (let j = 2; j < 9; j++) { const q = w.get(x, y + j, z); if (SOLID[q] && !(leafy && isLeaf(q))) return false; } return true; }
  /** who lives at a place, now */
  folkAt(site: string) { return PEOPLE.filter((p) => (p.moves && this.flags.has(p.moves.when) ? p.moves.site : p.site) === site); }
  home(p: Person): V3 { const m = p.moves && this.flags.has(p.moves.when) ? p.moves : null; return this.place('who:' + p.id + (m ? ':then' : ''), m?.site ?? p.site, m?.off ?? p.off); }

  /** where somebody is standing this minute, or where they live if they are too far off to see */
  private whereabouts(p: Person): V3 { const f = this.folk.get(p.id); return f ? [f.b.x, f.b.y, f.b.z] : this.home(p); }

  /* ================================================================ what there is to do */
  private arcQuest(a: Arc): Quest | null { const E = this.g.errands, c = E.step(a); if (!c) return null; const i = a.steps.indexOf(c); return { id: a.id, kind: a.id === 'first' ? 'first' : 'arc', title: c.title, sum: a.sum, how: c.how, touch: c.touch, n: E.count(c.id), goal: c.goal, steps: a.steps.map((s, k) => ({ t: s.title, s: E.done.has(s.id) ? 2 : k === i ? 1 : 0 })), place: a.title }; }
  private other(): Quest | null {
    if (!this.echoes.length || this.ended || !this.open) return null; const n = this.echoes.length, M = this.g.magic, st = [{ t: `Follow ${NEED.echoes} loose threads`, d: n >= NEED.echoes }, { t: 'Show Maud Ravel, in Candlemarch, what you found', d: this.flags.has('maud-many') }, { t: 'Wind the Great Loom with all five threads', d: M.loomed }, { t: `Lend a hand to ${NEED.hands} people`, d: this.hands >= NEED.hands }, { t: 'Pull, all together, at the Great Loom', d: false }], i = st.findIndex((s) => !s.d);
    const how = i === 0 ? 'They lie about in places that remember something' : i === 1 ? 'She mends the great tapestry, beside the Loom' : i === 2 ? 'Ember, Dew, Gale, Root and Moon' : i === 3 ? 'Somebody in almost every town could use one' : 'Speak to Maud Ravel when you are ready';
    return { id: 'other', kind: 'echo', title: i === 0 ? 'Follow the loose threads' : st[i].t, sum: 'Everybody knows that Marin Selvedge sewed the realm together. Nobody has ever mentioned anyone else. The loose threads do.', how, n: i === 0 ? n : i === 3 ? this.hands : 0, goal: i === 0 ? NEED.echoes : i === 3 ? NEED.hands : 1, steps: st.map((s, k) => ({ t: s.t, s: s.d ? 2 : k === i ? 1 : 0 })), place: 'The other weaver' };
  }
  private taleQuest(t: Tale): Quest | null { const i = this.tales[t.id]; if (i === undefined || i >= t.steps.length) return null; const s = t.steps[i], L = s.look && !s.bring ? s.look : null, b = s.bring; return { id: t.id, kind: 'tale', title: t.title, sum: t.sum, how: s.how, n: L ? L.filter((l) => this.got.has(this.lid(t, l))).length : b ? Math.min(b[0][1], this.g.inv.count(b[0][0])) : 0, goal: L ? L.length : b ? b[0][1] : 1, steps: t.steps.map((q, k) => ({ t: q.how, s: k < i ? 2 : k === i ? 1 : 0 } as { t: string; s: 0 | 1 | 2 })).filter((q) => q.s), place: wild(t.site).name, who: t.who }; }
  quests(): Quest[] { const o: (Quest | null)[] = []; if (!this.open) o.push(this.arcQuest(ARCS[0])); else { o.push(this.other()); for (const a of ARCS.slice(1)) o.push(this.arcQuest(a)); for (const t of TALES) o.push(this.taleQuest(t)); } return o.filter((q): q is Quest => !!q); }
  get tracked(): Quest | null { const q = this.quests(); return q.find((x) => x.id === this.track) ?? q.find((x) => x.kind !== 'tale') ?? q[0] ?? null; }
  follow(id: string) { this.track = id; this.g.realm.mark = null; this.ui.quest(); }
  /** the next thing somebody finished on a line of errands */
  goal(id = this.tracked?.id): number[] | null {
    if (!id) return null; const g = this.g; if (id === 'first') return this.first.goal(); const a = ARCS.find((q) => q.id === id); if (a) { const e = g.errands.step(a); return e ? g.realm.where(e) : null; }
    if (id === 'other') { if (this.echoes.length < NEED.echoes) { let b: V3 | null = null, bd = 1e9; for (const e of ECHOES) { if (this.echoes.includes(e.id)) continue; const s = wild(e.site), d = Math.hypot(s.x - g.pb.x, s.z - g.pb.z); if (d < bd) { bd = d; b = this.place('echo:' + e.id, e.site, e.off); } } return b; } if (g.magic.loomed && this.flags.has('maud-many') && this.hands < NEED.hands) { const t = this.wanting(); return t ? this.whereabouts(person(t.who)) : null; } if (this.flags.has('maud-many') && !g.magic.loomed) return this.goal('threads'); return this.whereabouts(person('maud')); }
    const t = TALES.find((q) => q.id === id), s = t && this.step(t); if (!t || !s) return null; if (s.look) { const l = s.look.filter((q) => !this.got.has(this.lid(t, q))).map((q) => this.place(this.lid(t, q), q.site, q.off)).sort((p, q) => Math.hypot(p[0] - g.pb.x, p[2] - g.pb.z) - Math.hypot(q[0] - g.pb.x, q[2] - g.pb.z))[0]; if (l) return l; }
    if (s.play === 'admiral') { if (this.admiral && this.admiral.follow > 0) return this.whereabouts(person('dol')); return this.place('admiral', 'thistledown', [4, 34]); } if (s.play === 'race') { const i = this.race?.i ?? 0; return this.place('ribbon' + i, 'dapplewell', RIBBONS[i]); }
    const w = s.to ?? t.who; return w ? this.whereabouts(person(w)) : null;
  }
  /** somebody near who has a story and has not been asked */
  private wanting(): Tale | null { const p = this.g.pb; return TALES.filter((t) => t.who && this.tales[t.id] === undefined).sort((a, b) => Math.hypot(wild(a.site).x - p.x, wild(a.site).z - p.z) - Math.hypot(wild(b.site).x - p.x, wild(b.site).z - p.z))[0] ?? null; }
  lid(t: Tale, l: Look) { return l.id ?? `${t.id}:${t.steps.findIndex((s) => s.look?.includes(l))}:${l.off}`; }
  /** what floats over a head: something new, something to hand in, or nothing */
  sign(id: string): '' | 'new' | 'go' {
    if (id === 'nan') return this.first.wants() ? 'go' : ''; if (!this.open) return ''; if (id === 'maud') return this.maudKey() ? (this.maudKey() === 'last' ? 'go' : 'new') : '';
    for (const t of TALES) { const s = this.step(t); if (s && (s.to ?? t.who) === id && !(s.look && !s.say.length)) { if (s.play && s.play !== 'tune') continue; if (!s.bring || this.has(s)) return 'go'; } } return TALES.some((t) => t.who === id && this.tales[t.id] === undefined) ? 'new' : '';
  }
  private has(s: Step) { return (s.bring ?? []).every(([k, n]) => this.g.inv.count(k) >= n); }

  /* ================================================================ talking */
  who(id: string): Speaker | null { if (!id) return null; if (id === 'tree') return { id, name: 'The old tree', title: 'Four hundred and six' }; const p = person(id); return { id, name: p.name, title: p.title, person: p, folk: this.folk.get(id) }; }
  /** play some lines. False if the player walked away from it */
  async run(lines: Line[]): Promise<boolean> {
    for (const l of lines) {
      if ('run' in l) { await this.event(l.run); continue; }
      if (Array.isArray(l)) { await this.ui.line(this.who(l[0]), this.fill(l[1])); continue; }
      const o = l.opts[await this.ui.ask(this.who(l.who), this.fill(l.t), l.opts.map((q) => q.t))]; if (o.set) this.flags.add(o.set); if (o.then) await this.run(o.then); if (o.stop) return false;
    } return true;
  }
  private fill(s: string) { return s.replace('Fifty-something! Fifty-something!', `${Math.ceil(this.best)} seconds! ${Math.ceil(this.best)} seconds!`); }
  private async event(k: string) { const g = this.g; if (k === 'leaves') { const p = this.places.get('tree:0:-20,17'); if (p) { this.flags.add('leaves'); g.fx.bloom({ x: p[0], y: p[1], z: p[2] }, g.fx.look('Bloom', THREADS[1].c, THREADS[3].c), 5); audio.fanfare(); await this.wait(1.4); } } else if (k === 'knock') { audio.knock(); g.shake = 0.12; g.fx.s.mark({ k: D.RIPPLE, x: g.focus.x, y: g.pb.y, z: g.focus.z, r: 5, c: [0.5, 0.9, 2], life: 1.6, tall: 2 }); await this.wait(0.35); } else if (k === 'pull') { this.pull(); await this.wait(1.5); } else if (k === 'rise') { await this.rise(); } else this.flags.add(k); }
  /** hold everything still, lean in, and let somebody speak */
  async scene(f: () => Promise<void>, at?: { x: number; y: number; z: number }, view = 15) {
    if (this.busy) return; const g = this.g; this.busy = true; g.paused = true; g.keys.clear(); g.mouse.l = g.mouse.r = false; if (at) g.shot = { x: at.x, y: at.y, z: at.z, view };
    try { await f(); } finally { this.ui.hushed(); g.shot = null; g.paused = false; this.busy = false; g.keys.clear(); this.ui.quest(); g.save(); }
  }
  async talk(f: Folk) {
    const g = this.g, p = g.pb, id = f.who!; g.pyaw = Math.atan2(f.b.x - p.x, f.b.z - p.z); f.wait = 4; f.tx = f.b.x; f.tz = f.b.z;
    await this.scene(async () => { if (id === 'nan' && (await this.first.talk())) return; if (id === 'maud') return this.maud(); await this.matters(id); }, { x: (p.x + f.b.x) / 2, y: p.y + 0.9, z: (p.z + f.b.z) / 2 });
  }
  private async matters(id: string) {
    for (const t of TALES) { const s = this.step(t); if (!s) continue; const to = s.to ?? t.who, mine = to === id;
      if (mine && s.play === 'tune') return this.tune(t); if (mine && !s.play && !(s.look && !s.say.length) && this.has(s)) { for (const [k, n] of s.bring ?? []) this.g.inv.take(k, n); if (await this.run(s.say)) this.next(t); return; }
      if (mine || t.who === id) { const L = mine ? s.wait : t.who === id ? s.wait : ''; await this.ui.line(this.who(id), L || s.how); return; } }
    const t = TALES.find((q) => q.who === id && this.tales[q.id] === undefined); if (t) { audio.babble(this.folk.get(id)!.b, person(id).voice, 5); if (await this.run(t.offer)) { this.tales[t.id] = 0; this.track = t.id; audio.quest(); this.g.after(0.2, () => this.ui.chapter('A small story', t.title, wild(t.site).name)); } return; }
    const p = person(id), L = (TALES.some((q) => (q.who === id || q.steps.some((s) => s.to === id)) && this.over(q)) || (this.ended && id === 'nan') || (id === 'sena' && this.over(TALES.find((q) => q.id === 'ice')!))) && p.after ? p.after : p.idle; const i = (this.idle[id] = (this.idle[id] ?? -1) + 1); await this.ui.line(this.who(id), L[i % L.length]);
  }
  /** one more step of a small story is behind us */
  next(t: Tale) {
    const g = this.g; this.tales[t.id]++; if (!this.over(t)) { audio.quest(); this.ui.quest({ title: t.title }); return; }
    g.realm.earn(t.coins); for (const [k, n] of t.gift ?? []) { const left = g.inv.add(k, n); for (let i = 0; i < left; i++) g.spawnDrop(k, g.pb.x, g.pb.y + 1, g.pb.z); } g.fx.cheer(g.pb); audio.fanfare(); g.magic.gain(60); if (this.track === t.id) this.track = this.echoes.length ? 'other' : 'threads';
    g.after(0.5, () => { this.ui.chapter('The end of a small story', t.title, t.end); this.ui.quest(); }); g.save();
  }
  /** the tapestry, and the one who mends it */
  private maudKey(): string { const F = this.flags, n = this.echoes.length, M = this.g.magic; if (this.ended) return ''; if (!F.has('maud-first')) return 'first'; if (n >= 3 && !F.has('maud-few')) return 'few'; if (n >= NEED.echoes && !F.has('maud-many')) return 'many'; if (M.loomed && !F.has('maud-loom')) return 'loom'; if (M.loomed && F.has('maud-many')) { if (this.hands >= NEED.hands) return 'last'; if (!F.has('maud-hands')) return 'hands'; } return ''; }
  private async maud() {
    const k = this.maudKey(); if (k === 'last') { const i = await this.ui.ask(this.who('maud'), 'Everybody is here. Are you ready to pull?', ['Now', 'Not quite yet']); if (i === 0) this.g.after(0.1, () => void this.finale()); else await this.ui.line(this.who('maud'), 'Take your time. It has kept for a hundred years.'); return; }
    if (k) { await this.run(MAUD[k]); this.flags.add('maud-' + k); if (k === 'first' || k === 'many') this.track = this.echoes.length ? 'other' : this.track; if (this.maudKey()) await this.maud(); return; } const n = this.echoes.length, L = this.ended ? person('maud').after! : n < NEED.echoes ? [`${n ? ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][n - 1] : 'Nothing'} so far. ${NEED.echoes} would very nearly fill the hole.`, this.hintAt()] : !this.g.magic.loomed ? ['Now all it wants is thread. All five kinds, on the Loom.'] : [`${this.hands} of them will come. ${NEED.hands} would be enough to hold it, I think.`]; const i = (this.idle.maud = (this.idle.maud ?? -1) + 1); await this.ui.line(this.who('maud'), L[i % L.length]);
  }
  /** the Loom has been wound, and it is not enough */
  wound() { void this.scene(async () => { this.ui.scene(true); await this.ui.caption('', 'The Loom turns once, all the way round, and every seam in the realm shines.'); audio.knock(); this.g.shake = 0.5; await this.ui.caption('', 'Then, somewhere under the floor, something lets go.'); this.ui.scene(false); }); }
  private hintAt() { const e = ECHOES.filter((q) => !this.echoes.includes(q.id)); const q = e[(this.idle.maud ?? 0) % Math.max(1, e.length)]; return q ? `There ought to be one ${q.hint.charAt(0).toLowerCase() + q.hint.slice(1)}.` : ''; }

  /* ================================================================ loose threads */
  async echo(e: Echo) {
    if (this.busy) return; const g = this.g, at = this.place('echo:' + e.id, e.site, e.off), first = !this.echoes.includes(e.id);
    await this.scene(async () => {
      this.ui.scene(true); audio.echo(true); const hold = () => { if (this.ghosts.length || !this.ghostsDone) { g.fx.s.dim(0.58, 0.25); g.after(0.15, hold); } }; this.ghostsDone = false; hold(); g.fx.tugged(at, g.pb); await this.wait(0.7);
      const rx = -Math.sin(g.yaw), rz = Math.cos(g.yaw); this.raise(MARIN, [2.3, 1.05, 0.42], at, -rx * -0.85, -rz * -0.85); this.raise(WIL, [0.45, 1.05, 2.5], at, rx * -0.85, rz * -0.85); for (const q of this.ghosts) q.yaw = Math.atan2(at[0] - q.x, at[2] - q.z); await this.wait(0.8); await this.ui.caption('', e.when);
      for (const b of e.beats) { const q = b.who ? this.ghosts[b.who === 'm' ? 0 : 1] : null; if (b.do === 'raise') (q ?? this.ghosts[1]).f.cast(2.6); if (b.do === 'sink') { this.ghosts[1].sink = 1; g.fx.s.mark({ k: D.RIPPLE, x: this.ghosts[1].x, y: at[1], z: this.ghosts[1].z, r: 2.4, c: [0.4, 1, 2.2], life: 2.6, tall: 1.5 }); } if (b.do === 'back') for (const x of this.ghosts) x.back = 1; if (q) { q.f.talk = Math.min(3, b.t.length * 0.045); audio.babble({ x: q.x, y: q.y, z: q.z }, b.who === 'm' ? 5 : 2, Math.min(9, 3 + (b.t.length >> 3))); } await this.ui.caption(b.who ? SPEAK[b.who] : '', b.t); }
      for (const q of this.ghosts) { q.to = 0; g.fx.unspool(q.x, q.y, q.z, q === this.ghosts[0] ? [2.3, 1.05, 0.42] : [0.45, 1.05, 2.5]); } audio.echo(false); this.ghostsDone = true; await this.wait(0.9); this.ui.scene(false);
      if (first) { this.echoes.push(e.id); g.magic.gain(100); g.realm.earn(8, true); } await this.ui.panel(e, this.echoes.length);
      if (first && this.echoes.length === 2) this.g.after(0.6, () => this.ui.chapter('The other weaver', 'There were two of them', 'Loose threads lie all over the realm. Any of them, in any order'));
    }, { x: at[0], y: at[1] + 0.75, z: at[2] }, 9.5); if (e.id === 'home' && first) this.first.echoed();
  }
  private ghostsDone = true;
  private raise(look: any, c: V3, at: V3, dx: number, dz: number) { const f = new Figure(look), m = ghostMaterial(c); f.mat = m; f.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = m; }); this.g.scene.add(f.root); const x = at[0] + dx, z = at[2] + dz; this.ghosts.push({ f, m, x, y: at[1], z, yaw: 0, in: 0, to: 1, sink: 0, back: 0 }); this.g.fx.unspool(x, at[1], z, c); }
  private haunt(dt: number) { for (const q of this.ghosts) { q.in += (q.to - q.in) * damp(q.to ? 2.4 : 4, dt); (q.m.uniforms.uGhost.value as THREE.Vector4).w = q.in; const s = q.back > 0 ? 1 : 0; if (q.back > 0) { q.back -= dt; const a = q.yaw + Math.PI; q.x += Math.sin(a) * dt * 0.7; q.z += Math.cos(a) * dt * 0.7; } if (q.sink) { q.sink += dt; q.y -= dt * 0.55; if (q.sink > 3.2) q.to = 0; } q.f.update(dt, s, true); q.f.place(q.x, q.y, q.z, q.yaw); if (Math.random() < dt * 9) this.g.fx.s.bit({ k: P.MOTE, x: q.x + (Math.random() - 0.5) * 0.6, y: q.y + Math.random() * 1.1, z: q.z + (Math.random() - 0.5) * 0.6, vy: 0.35, life: 1.5, c: [q.m.uniforms.uGhost.value.x, q.m.uniforms.uGhost.value.y, q.m.uniforms.uGhost.value.z], s0: 0.07, s1: 0.02, curl: 0.2 }); } const gone = this.ghosts.filter((q) => !q.to && q.in < 0.03); if (gone.length) { this.ghosts = this.ghosts.filter((q) => !gone.includes(q)); for (const q of gone) { this.g.scene.remove(q.f.root); q.f.dispose(); } } }

  /* ================================================================ the last stitch */
  private pull() { const g = this.g, q = fitAt('candlemarch', 'spool')!, y = this.loomY; audio.fanfare(); g.shake = 0.7; if (this.rope) { this.rope.pull = 0.001; this.dusk = 0.79; } for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + Math.random() * 0.3, x = q[0] + Math.cos(a) * 30, z = q[1] + Math.sin(a) * 30; g.fx.s.sew(g.fx.arc([x, y + 3, z], [q[0], y + 1.6, q[1]], 2.4, 40), { c: THREADS[i % 5].c, w: 0.075, draw: 0.8, hold: 0.7, out: 0.7, wait: i * 0.03 }); } g.fx.s.wave(q[0], y + 1, q[1], 8, 0.5, 0.9, 0); g.fx.s.flash(q[0], y + 2, q[1], [2.4, 1.8, 1.0], 12, 1.4); g.pip.strike(); for (const f of this.folk.values()) f.f.strike(); }
  private loomY = 21;
  private async rise() { const g = this.g, q = fitAt('candlemarch', 'spool')!, y = this.loomY, S = g.fx.s; audio.gateway(); S.shape({ k: H.RAYS, x: q[0], y: y - 0.4, z: q[1] + 1.8, w: [0.6, 2.2], h: [2, 8], c: [0.7, 1.2, 2.6], c1: HUE.gold, life: 5 }); S.mark({ k: D.BLOOM, x: q[0], y, z: q[1] + 1.8, r: 6, c: [0.5, 1.1, 2.6], c1: HUE.gold, life: 4, tall: 3 }); this.flags.add('wil-up'); const f = this.call('wil', [q[0], y, q[1] + 2.4]); f.b.y = y - 1.6; f.r = 0; this.climb = { f, y, t: 0 }; await this.wait(3.2); this.climb = null; f.b.y = y; audio.fanfare(); }
  private climb: { f: Folk; y: number; t: number } | null = null;
  private rope: Rope | null = null; private dusk = 0;
  /** everybody you helped, one thread, and somebody underneath it who has been pushing for a hundred years */
  async finale() {
    if (this.busy) return; const g = this.g, q = fitAt('candlemarch', 'spool')!; await this.scene(async () => {
      g.ui.fade(1); await this.wait(0.9); this.ui.scene(true); this.loomY = g.life.groundY(q[0], q[1] + 3, 21); const friends = [...TALES.filter((t) => this.over(t) && t.who).map((t) => t.who), 'nan', 'maud'], ring = [friends[0], '', ...friends.slice(1)], hands: THREE.Vector3[] = [new THREE.Vector3(q[0], this.loomY + 1.5, q[1])];
      // the thread leaves by whichever side is open street
      let out = 0, best = 1e9; for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.283, c = [5, 7, 9, 11, 13].reduce((n, r) => n + Math.abs(g.life.groundY(q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r, this.loomY + 8) - this.loomY), 0); if (c < best) { best = c; out = a; } }
      ring.forEach((id, i) => { const a = out + 0.5 + ((i + 0.5) / ring.length) * 5.5, x = q[0] + Math.cos(a) * 3.7, z = q[1] + Math.sin(a) * 3.7, y = g.life.groundY(x, z, this.loomY), yaw = Math.atan2(q[0] - x, q[1] - z); hands.push(new THREE.Vector3(x + Math.sin(yaw) * 0.26, y + 0.78, z + Math.cos(yaw) * 0.26)); if (id) { const f = this.call(id, [x, y, z]); f.yaw = yaw; f.r = 0; f.hold = true; } else { Object.assign(g.pb, { x, y, z, vx: 0, vy: 0, vz: 0 }); g.pb.vis = y; g.pyaw = yaw; } });
      for (const r of [6, 9.5, 13]) { const x = q[0] + Math.cos(out) * r, z = q[1] + Math.sin(out) * r; hands.push(new THREE.Vector3(x, g.life.groundY(x, z, this.loomY) + (r > 12 ? 0.1 : 0.6), z)); }
      this.rope = new Rope(hands); g.scene.add(this.rope.m); g.time = 0.69; this.dusk = 0.745; g.shot = { x: q[0], y: 22.4, z: q[1] + 0.6, view: 18, yaw: 1.2, pitch: 0.84 }; g.focus.set(q[0], this.loomY + 1, q[1]); g.yaw = 0.8; g.view = 30; g.after(1.1, () => g.ui.fade(0)); await this.ui.caption('', 'They come by road and gate and balloon, and one of them by horse, very fast.'); await this.run(LAST);
      this.ended = true; this.flags.add('peace'); this.dusk = 0.83; g.viewT = 48; for (let i = 0; i < 26; i++) g.after(i * 0.3, () => g.firework(q[0] + (Math.random() - 0.5) * 34, this.loomY + 12 + Math.random() * 12, q[1] + (Math.random() - 0.5) * 34)); this.ui.hushed(); if (g.shot) { g.shot.view = 40; g.shot.k = 0.9; } for (const l of AFTER_ALL) await this.ui.caption('', l);
      this.ui.scene(false); this.ui.chapter('The Last Stitch', 'Many hands', friends.map((f) => person(f).name).concat('Wil Thrum').join(', ')); await this.wait(3); this.rope?.dispose(); this.rope = null; this.dusk = 0;
    }, { x: q[0], y: 22.4, z: q[1] + 1 }, 19); for (const f of this.folk.values()) this.g.scene.remove(f.f.root); g.life.folk = g.life.folk.filter((f) => !f.who); this.folk.clear();
  }

  /* ================================================================ scraps */
  /** what else is in the box */
  scrap() { const n = SCRAPS.length * 4, left = Array.from({ length: n }, (_, i) => i).filter((i) => !this.scraps.includes(i)); if (!left.length) return; const s = Math.min(...left.map((i) => i >> 2)); // stories come in order, one from each of two at a time
    const open = [...new Set(left.map((i) => i >> 2))].slice(0, 2), k = open[Math.floor(Math.random() * open.length)] ?? s, i = left.find((q) => q >> 2 === k)!; this.scraps.push(i); const S = SCRAPS[i >> 2]; this.ui.found(S.t, S.p[i & 3], `${(i & 3) + 1} of 4`); }

  /* ================================================================ games people play */
  private async tune(t: Tale) { const G = this.g, th = [0, 1, 2, 3, 4].filter((i) => G.magic.lv[i] > 0); if (th.length < 2) { await this.ui.line(this.who('gorse'), 'You want at least two threads for this. Come back when you have them.'); return; } await this.ui.line(this.who('gorse'), 'Ready? Listen.'); this.g.after(0.3, () => this.hum([0, 1, 0].map((i) => th[i % th.length]))); void t; }
  private hum(seq: number[]) { this.song = { seq, at: -1, hear: 0.5 }; this.ui.tune(seq, -1, 'hear'); }
  /** a thread was plucked. True if somebody was listening for it */
  plucked(i: number): boolean {
    const s = this.song; if (!s) return false; if (s.at < 0) return true; const f = this.folk.get('gorse'); audio.thread(i); this.g.fx.laid(this.g.pb, THREADS[i].c, true); if (s.seq[s.at] !== i) { audio.fizzle(); this.ui.tune(s.seq, -2, 'play'); this.g.after(0.9, () => this.song && this.hum(s.seq)); s.at = -1; s.hear = 99; return true; }
    s.at++; this.ui.tune(s.seq, s.at, 'play'); if (s.at < s.seq.length) return true; const n = s.seq.length; s.at = -1; s.hear = 99; if (n >= 6) { this.song = null; this.g.after(0.8, () => { this.ui.tune(null); for (let k = 0; k < 6; k++) this.g.after(k * 0.32, () => { audio.thread(s.seq[k]); if (f) this.g.fx.s.mark({ k: D.RIPPLE, x: f.b.x, y: f.b.y, z: f.b.z, r: 5, c: THREADS[s.seq[k]].c, life: 1.6, tall: 2 }); }); this.g.after(2.2, () => { const T = TALES.find((q) => q.id === 'song')!; void this.scene(async () => { audio.knock(); await this.run(T.steps[0].say); this.next(T); }); }); }); } else { const th = [0, 1, 2, 3, 4].filter((q) => this.g.magic.lv[q] > 0); this.g.after(0.9, () => this.song && this.hum([...s.seq, ...Array.from({ length: n === 3 ? 1 : 2 }, () => th[(Math.random() * th.length) | 0])])); } return true;
  }
  private sing(dt: number) { const s = this.song; if (!s) return; const f = this.folk.get('gorse'), p = this.g.pb; if (!f || Math.hypot(f.b.x - p.x, f.b.z - p.z) > 12) { this.song = null; this.ui.tune(null); return; } if (s.at >= 0 || s.hear > 50) return; const was = s.hear; s.hear += dt; for (let i = 0; i < s.seq.length; i++) { const t = 1 + i * 0.62; if (was < t && s.hear >= t) { audio.thread(s.seq[i]); this.ui.tune(s.seq, i, 'hear'); f.f.talk = 0.4; this.g.fx.crosses(f.b.x, f.b.y + 1.3, f.b.z, THREADS[s.seq[i]].c, 8, 1.6); } } if (s.hear > 1 + s.seq.length * 0.62) { s.at = 0; this.ui.tune(s.seq, 0, 'play'); } }
  private ride(dt: number) {
    const t = TALES.find((q) => q.id === 'race')!, s = this.step(t), g = this.g, p = g.pb; if (!s) { this.race = null; return; } const i = this.race?.i ?? 0, q = this.place('ribbon' + i, 'dapplewell', RIBBONS[i]), near = Math.hypot(q[0] - p.x, q[2] - p.z) < 2.5 && g.travel.ride?.beast?.kind === 'horse';
    if (this.race) { this.race.t += dt; this.ui.timer(RACE - this.race.t, `Ribbon ${this.race.i} of 6`); if (this.race.t > RACE) { this.race = null; this.ui.timer(null); audio.fizzle(); g.ui.toast('Too slow, but it was a lovely ride. Go through the first ribbon to try again'); return; } }
    if (!near) return; if (!this.race) this.race = { i: 0, t: 0 }; this.race.i++; audio.thread(this.race.i % 5); g.fx.cheer({ x: q[0], y: q[1] + 0.6, z: q[2] }); if (this.race.i >= 6) { this.best = this.race.t; this.race = null; this.ui.timer(null); audio.fanfare(); g.after(1.2, () => { g.travel.hopOff(true); void this.scene(async () => { await this.run(s.say); this.next(t); }); }); }
  }
  private herd() {
    const t = TALES.find((q) => q.id === 'admiral')!, s = this.step(t), g = this.g, L = g.life; if (!s || !this.near('thistledown', 90)) { if (this.admiral && Math.hypot(this.admiral.b.x - g.pb.x, this.admiral.b.z - g.pb.z) > 50) { L.drop(this.admiral); L.beasts = L.beasts.filter((b) => b !== this.admiral); this.admiral = null; } return; }
    const at = this.place('admiral', 'thistledown', [4, 34]); if (!this.admiral) { if (!this.places.has('admiral')) return; this.admiral = L.add('sheep', at[0], at[1], at[2], 1, -1, 'admiral'); this.admiral.wait = 1e9; this.admiral.name = 'Admiral'; return; }
    const d = this.folk.get('dol'), a = this.admiral; if (a.follow > 0) { a.follow = 60; if (d && Math.hypot(d.b.x - a.b.x, d.b.z - a.b.z) < 5.5 && !this.busy) { a.follow = 0; a.tx = d.b.x; a.tz = d.b.z; void this.scene(async () => { await this.run(s.say); this.next(t); }, { x: d.b.x, y: d.b.y + 0.7, z: d.b.z }); } }
  }

  /* ================================================================ every frame */
  near(site: string, r: number) { const s = wild(site), p = this.g.pb; return Math.hypot(s.x - p.x, s.z - p.z) < r; }
  /** put somebody somewhere, bringing them into the world if need be */
  call(id: string, at: V3): Folk { let f = this.folk.get(id); if (!f) { const p = person(id); f = this.g.life.join(p.name, p.look, p.voice, at, p.r ?? 2, id); this.folk.set(id, f); } Object.assign(f.b, { x: at[0], y: at[1], z: at[2], vx: 0, vz: 0, vy: 0 }); f.b.vis = at[1]; f.home = [at[0], at[2]]; f.tx = at[0]; f.tz = at[2]; return f; }
  private cast() {
    const g = this.g, p = g.pb; for (const q of PEOPLE) { if (q.id === 'wil' && !(this.ended || this.flags.has('wil-up'))) continue; if (this.busy) break; const at = this.home(q), d = Math.hypot(at[0] - p.x, at[2] - p.z), f = this.folk.get(q.id); if (!f && d < 58 && this.places.has('who:' + q.id + (q.moves && this.flags.has(q.moves.when) ? ':then' : ''))) this.call(q.id, at); else if (f && (d > 76 || Math.hypot(f.home[0] - at[0], f.home[1] - at[2]) > 2)) { g.scene.remove(f.f.root); f.f.dispose(); g.life.folk = g.life.folk.filter((o) => o !== f); this.folk.delete(q.id); } }
  }
  private dress() {
    const want: [string, string, string, [number, number], number?][] = []; for (const [i, l] of TALES[0].steps[0].look!.entries()) want.push([this.lid(TALES[0], l), 'hive', l.site, l.off, i]); want.push(['smudge', 'candle', 'candlemarch', [15, 31]], ['tree:0:-20,17', 'bare', 'mossbeck', [-20, 17]], ['lamp:0:3,7', 'book', 'lanternrock', [3, 7]], ['tapestry', 'frame', 'candlemarch', [-12, -15]], ['stall-z', 'stall', 'sunspindle', [8, 20]], ['stall-s', 'stall', 'sunspindle', [13, 20]]); RIBBONS.forEach((o, i) => want.push(['ribbon' + i, 'ribbon', 'dapplewell', o])); if ((this.tales.candle ?? -1) >= 0) want.push(['smudge-is', 'smudge', 'candlemarch', [16, 32]]);
    for (const [id, k, site, off, turn] of want) { const has = this.pieces.get(id), s = wild(site), d = Math.hypot(s.x + off[0] - this.g.pb.x, s.z + off[1] - this.g.pb.z); if (has && d > 90) { this.g.scene.remove(has.p.root); has.p.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); this.pieces.delete(id); } else if (!has && d < 72) { const at = id === 'smudge-is' ? (this.places.get('smudge') ? ([this.places.get('smudge')![0] + 0.42, this.places.get('smudge')![1], this.places.get('smudge')![2] + 0.36] as V3) : null) : (this.place(id, site, off), this.places.get(id)); if (!at) continue; const p = PIECES[k](); p.root.position.set(at[0], at[1], at[2]); p.root.rotation.y = k === 'ribbon' ? Math.atan2(off[0], off[1]) + Math.PI / 2 : k === 'smudge' ? 0.7 : (turn ?? 0) * 0.5; if (k === 'frame') { p.root.rotation.y = Math.PI / 4; this.hang(p.root); } this.g.scene.add(p.root); this.pieces.set(id, { p, at }); } }
  }
  /** the painted cloth on the tapestry, set by the screen side, which knows how to draw it */
  weave: ((n: string[]) => HTMLCanvasElement) | null = null; private cloth: { m: THREE.MeshBasicMaterial; n: number } | null = null;
  private hang(r: THREE.Object3D) { if (!this.weave) return; const tex = new THREE.CanvasTexture(this.weave(this.echoes)); tex.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: tex }), q = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.12), m); q.position.set(0, 1.47, 0.012); q.layers.set(1); r.add(q); this.cloth = { m, n: this.echoes.length }; }
  /** everything that can be looked at, right now */
  private look() {
    const g = this.g, o: Spot[] = [], add = (id: string, at: V3, label: string, look: string, use: () => void) => { if (this.places.has(id) && Math.hypot(at[0] - g.pb.x, at[2] - g.pb.z) < 48) o.push({ id, x: at[0], y: at[1], z: at[2], label, look, use }); };
    for (const e of ECHOES) { const id = 'echo:' + e.id, done = this.echoes.includes(e.id); if (done || !this.near(e.site, 90)) continue; if (e.id === 'home' && !this.open && !this.first.loose) continue; add(id, this.place(id, e.site, e.off), 'Pull the loose thread', 'echo', () => void this.echo(e)); }
    for (const t of TALES) { const s = this.step(t); if (!s?.look) continue; for (const l of s.look) { const id = this.lid(t, l); if (this.got.has(id) || !this.near(l.site, 90)) continue; add(id, this.place(id, l.site, l.off), l.label, l.look ?? 'glint', () => void this.inspect(t, s, l, id)); } }
    if (this.tales.lamp === undefined && this.near('lanternrock', 60)) add('lamp:0:3,7', this.place('lamp:0:3,7', 'lanternrock', [3, 7]), 'Read the logbook', 'glint', () => void this.scene(async () => { await this.run(LOGBOOK); this.tales.lamp = 0; this.track = 'lamp'; audio.quest(); this.g.after(0.2, () => this.ui.chapter('A small story', 'Anyone out late', 'Lantern Rock')); })); this.spots = o;
  }
  private async inspect(t: Tale, s: Step, l: Look, id: string) {
    const at = this.places.get(id)!; await this.scene(async () => { if (s.bring && !this.has(s)) { await this.ui.line(null, `It needs ${s.bring.map(([k, n]) => `${n} ${ITEMS[k].name.toLowerCase()}`).join(' and ')}.`); return; } for (const [k, n] of s.bring ?? []) this.g.inv.take(k, n); this.got.add(id); if (l.look === 'wisp') { this.g.fx.wispCaught(this.g.pb, at[0], at[1] + 0.9, at[2], THREADS[4].c); audio.thread(4); } await this.run(l.say); }, { x: at[0], y: at[1] + 0.8, z: at[2] }, 13);
    if (!this.got.has(id)) return; if (l.look === 'warm') { this.g.fx.cheer({ x: at[0], y: at[1], z: at[2] }); } if (s.look!.every((q) => this.got.has(this.lid(t, q)))) this.next(t); else { audio.thread(this.got.size % 5); this.ui.quest(); }
  }
  /** threads that wave, glints that glint */
  private gleam() {
    const g = this.g, S = g.fx.s, R = Math.random; for (const s of this.spots) { const d = Math.hypot(s.x - g.pb.x, s.z - g.pb.z); if (d > 40) continue;
      if (s.look === 'echo') g.fx.loose(s.x, s.y, s.z); else if (s.look === 'wisp') g.fx.wisp(s.x + Math.sin(g.now * 1.3) * 0.5, s.y + 0.9 + Math.sin(g.now * 2.1) * 0.25, s.z + Math.cos(g.now * 1.1) * 0.5); else if (s.look !== 'hive' || R() < 0.7) { S.bit({ k: P.STAR, x: s.x + (R() - 0.5) * 0.6, y: s.y + 0.5 + R() * 0.8, z: s.z + (R() - 0.5) * 0.6, life: 0.6, c: HUE.gold, s0: 0.04, s1: 0.26 }); if (R() < 0.4) S.mark({ k: D.SPOT, x: s.x, y: s.y, z: s.z, r: 0.9, c: [1.6, 1.0, 0.35], life: 1.4, tall: 1 }); } }
    if (this.over(TALES[0]) && this.near('brindlewick', 60)) for (const l of TALES[0].steps[0].look!) { const q = this.places.get(this.lid(TALES[0], l)); if (q) S.bit({ k: P.SPARK, x: q[0] + (R() - 0.5), y: q[1] + 0.6 + R() * 0.5, z: q[2] + (R() - 0.5), vx: R() - 0.5, vz: R() - 0.5, life: 1.2, c: [0.9, 0.6, 0.1], s0: 0.035, s1: 0.03, curl: 0.9 }); }
  }
  update(dt: number) {
    const g = this.g; this.haunt(dt); if (this.rope) { this.rope.update(dt, g.now); if (g.time < this.dusk) g.time = Math.min(this.dusk, g.time + dt * 0.02); for (const f of this.folk.values()) if (f.who !== 'wil') f.f.cast(0.3); g.pip.cast(0.3); } if (this.climb) { const c = this.climb; c.t += dt; c.f.b.y = c.y - 1.6 * (1 - clamp(c.t / 2.8)); c.f.b.vis = c.f.b.y; c.f.b.vy = 0; c.f.f.cast(0.3); } for (const q of this.pieces.values()) q.p.update?.(dt, g.now);
    if (this.cloth) { this.cloth.m.color.setScalar(clamp(0.16 + (1 - skyState.night) * 0.55)); if (this.cloth.n !== this.echoes.length) { this.cloth = null; const f = this.pieces.get('tapestry'); if (f) { this.g.scene.remove(f.p.root); this.pieces.delete('tapestry'); } } }
    if (g.mode !== 'play') return; if (this.flags.has('leaves') && (this.skip -= dt) < 0 && this.near('mossbeck', 60)) { this.skip = 0.25; const q = this.places.get('tree:0:-20,17'); if (q) for (let i = 0; i < 3; i++) g.fx.s.bit({ k: P.PETAL, x: q[0] + (Math.random() - 0.5) * 4, y: q[1] + 3 + Math.random() * 2, z: q[2] + (Math.random() - 0.5) * 4, vy: -0.5, vx: 0.2, life: 5, c: [0.5, 0.75, 0.25], s0: 0.12, s1: 0.1, curl: 0.5, spin: 2 }); }
    this.first.update(dt); this.sing(dt); if (this.race || this.tales.race !== undefined) this.ride(dt); if ((this.fxT -= dt) < 0) { this.fxT = 0.12; this.gleam(); } if ((this.t -= dt) > 0) return; this.t = 0.3; this.cast(); this.dress(); this.look(); this.herd();
  }
}
