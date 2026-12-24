import type { Game } from './game';
import type { Being } from './life';
import type { Thing } from './props';
import { B } from '../world/blocks';
import { skyState } from '../render/sky';

/** the one thing that E (or a tap) would do right now */
export interface Prompt { id: string; label: string; glyph: string; x: number; y: number; z: number; use(): void }
/** Finds what the player could use from where they stand. What the pointer is on always wins. */
export class Near {
  cur: Prompt | null = null; private t = 0; private cell = ''; private block: Prompt | null = null; private bd = 9;
  constructor(private g: Game) {}
  /** what a creature, person or boat is good for */
  label(e: Being | Thing): [string, string] {
    const T = this.g.travel; if (e.kind === 'folk') return e.role === 'trader' ? [`Trade with ${e.name}`, 'needle'] : e.role === 'stable' ? [`Ask ${e.name} about the horses`, 'horse'] : [`Talk to ${e.name}`, 'talk'];
    if (e.kind === 'horse' || e.kind === 'mossback') return [e.kind === 'horse' ? 'Ride' : 'Climb on', 'horse']; if (e.kind === 'dragon') return [e.tame ? 'Ride' : T.own.dragon === null ? 'Hold out emberstone' : 'Let it sleep', 'dragon']; if (e.kind === 'thing') return e.what === 'balloon' ? ['Take the balloon', 'map'] : ['Board the skiff', 'map'];
    if (e.kind === 'sheep') return e.id === 'admiral' ? ['Salute Admiral', 'hand'] : ['Shear', 'hand']; if (e.kind === 'gloam') return ['', '']; return ['Pet', 'hand'];
  }
  private of(e: Being | Thing): Prompt | null { const [label, glyph] = this.label(e); if (!label) return null; const h = e.kind === 'folk' ? 1.75 : e.kind === 'dragon' ? 2.5 : e.kind === 'horse' ? 2 : e.kind === 'thing' ? 1.6 : e.kind === 'mossback' ? 2.4 : 1; return { id: e.kind + ((e as any).name ?? (e as any).id ?? '') + Math.round((e as any).hx ?? (e as any).home?.[0] ?? e.b.x), label, glyph, x: e.b.x, y: e.b.vis + h, z: e.b.z, use: () => this.g.interact(e) }; }
  private scan() {
    const g = this.g, p = g.pb, w = g.w, X = Math.floor(p.x), Y = Math.floor(p.y + 0.2), Z = Math.floor(p.z); this.block = null; this.bd = 9; for (let y = -1; y <= 2; y++) for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) {
      const id = w.get(X + x, Y + y, Z + z), fire = id === B.CAMPFIRE && skyState.night > 0.6; if (!fire && !g.realm.usable(id)) continue; const label = fire ? 'Sleep until morning' : g.realm.hint(X + x, Y + y, Z + z, id); if (!label) continue; const cx = X + x + 0.5, cz = Z + z + 0.5, d = Math.hypot(cx - p.x, cz - p.z) + Math.abs(y) * 0.15; if (d > 2.6 || d >= this.bd) continue; this.bd = d;
      this.block = { id: `b${X + x},${Y + y},${Z + z}`, label, glyph: id === B.SIGN ? 'book' : id === B.CHEST ? 'pack' : id === B.SPOOL ? 'thread' : id === B.CAMPFIRE ? 'lamp' : 'eye', x: cx, y: Y + y + (id === B.VEIL || id === B.SPOOL ? 1.6 : 1.25), z: cz, use: () => { g.pyaw = Math.atan2(cx - p.x, cz - p.z); if (fire) g.sleep(); else { g.pip.strike(); g.realm.use(X + x, Y + y, Z + z, id); } } };
    }
  }
  update(dt: number) {
    const g = this.g, p = g.pb; if ((this.t -= dt) > 0) return; this.t = 0.07; if (g.mode !== 'play' || g.paused || g.dead || g.travel.ride || g.story.busy) { this.cur = null; return; }
    if (g.hoverSpot) { const s = g.hoverSpot; if (Math.hypot(s.x - p.x, s.z - p.z) < 4.2) { this.cur = { id: s.id, label: s.label, glyph: s.look === 'echo' ? 'thread' : 'eye', x: s.x, y: s.y + 1.5, z: s.z, use: s.use }; return; } }
    if (g.hoverBeast) { const q = this.of(g.hoverBeast); if (q) { this.cur = q; return; } } const key = `${Math.floor(p.x * 2)},${Math.floor(p.y)},${Math.floor(p.z * 2)}`; if (key !== this.cell || g.w.version !== this.ver) { this.cell = key; this.ver = g.w.version; this.scan(); }
    let best: Prompt | null = this.block, bd = best ? this.bd : 9; const fx = Math.sin(g.pyaw), fz = Math.cos(g.pyaw), at = (x: number, z: number, y: number, r: number, w: number, f: () => Prompt | null) => { if (Math.abs(y - p.y) > 3) return; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > r) return; const s = d + w - ((dx * fx + dz * fz) / (d || 1)) * 0.5; if (s < bd) { const q = f(); if (q) { bd = s; best = q; } } };
    for (const s of g.story.spots) at(s.x, s.z, s.y, 2.4, -1.2, () => ({ id: s.id, label: s.label, glyph: s.look === 'echo' ? 'thread' : 'eye', x: s.x, y: s.y + 1.5, z: s.z, use: s.use }));
    for (const f of g.life.folk) at(f.b.x, f.b.z, f.b.y, 2.5, f.who ? -0.8 : f.role ? 0 : 0.7, () => this.of(f)); for (const b of g.life.beasts) if (['horse', 'dragon', 'mossback'].includes(b.kind) || b.id === 'admiral') at(b.b.x, b.b.z, b.b.y, 1.9 + b.b.r, 0.3, () => this.of(b)); for (const t of g.props.things) if (t.id !== g.props.gone) at(t.b.x, t.b.z, t.b.y, 2.9, 0.2, () => this.of(t)); const k = g.travel.parked; if (k) at(k.b.x, k.b.z, k.b.y, 2.9, 0.2, () => this.of(k)); this.cur = best;
  }
  private ver = -1;
}
