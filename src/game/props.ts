import * as THREE from 'three';
import type { Game } from './game';
import { Ent } from '../world/terrain';
import { tkey } from '../world/world';
import { Balloon, Skiff } from '../entities/crafts';
import { flat } from '../entities/figure';
import { makeSails } from '../fx/fx';

/** something that is neither a block nor a creature, but can be clicked */
export interface Thing { kind: 'thing'; what: 'balloon' | 'skiff'; tile: number; id: string; b: { x: number; y: number; z: number; vis: number }; hy: number; rad: number; root: THREE.Object3D; m: any }
/** Smoke, waterfalls, windmills, moored boats and waiting balloons. */
export class Props {
  things: Thing[] = []; private tiles = new Map<number, Ent[]>(); private mills = new Map<Ent, THREE.Group>(); /** taken by the player just now */ gone = '';
  constructor(private g: Game) {}
  arrive(tx: number, tz: number, ents: Ent[]) {
    const tile = tkey(tx, tz), keep: Ent[] = []; for (const e of ents) {
      if (e.k === 'smoke' || e.k === 'falls') keep.push(e); else if (e.k === 'mill') { keep.push(e); const s = makeSails(flat()); s.position.set(e.x, e.y + 0.1, e.z + (e.r ?? 2.95)); if (e.a) { const o = new THREE.Group(); s.position.set(0, 0, e.r ?? 2.95); o.position.set(e.x, e.y + 0.1, e.z); o.rotation.y = e.a; o.add(s); this.g.scene.add(o); this.mills.set(e, o); } else { this.g.scene.add(s); this.mills.set(e, s); } }
      else if (e.k === 'balloon' || e.k === 'skiff') { const m = e.k === 'balloon' ? new Balloon(e.a) : new Skiff(); m.root.position.set(e.x, e.y, e.z); m.root.rotation.y = e.r ?? 0; this.g.scene.add(m.root); this.things.push({ kind: 'thing', what: e.k, tile, id: e.s ?? '', b: { x: e.x, y: e.y, z: e.z, vis: e.y }, hy: e.k === 'balloon' ? 0.9 : 0.5, rad: e.k === 'balloon' ? 1.2 : 1.1, root: m.root, m }); }
    } if (keep.length) this.tiles.set(tile, keep);
  }
  leave(tx: number, tz: number) { const k = tkey(tx, tz); for (const e of this.tiles.get(k) ?? []) { const m = this.mills.get(e); if (m) { this.g.scene.remove(m); m.traverse((o: any) => o.geometry?.dispose()); this.mills.delete(e); } } this.tiles.delete(k); this.things = this.things.filter((t) => { if (t.tile !== k) return true; this.g.scene.remove(t.root); t.root.traverse((o: any) => o.geometry?.dispose()); return false; }); }
  update(dt: number) { const t = this.g.now, p = this.g.pb; for (const m of this.mills.values()) (m.children[0].type === 'Group' ? m.children[0].children[0] : m.children[0]).rotation.y = t * 0.55; for (const q of this.things) { q.root.visible = q.id !== this.gone; if (Math.hypot(q.b.x - p.x, q.b.z - p.z) < 60) q.m.update(dt, 0, 0); } }
  *near(k: string, x: number, z: number, r: number) { for (const l of this.tiles.values()) { if (Math.hypot(l[0].x - x, l[0].z - z) > r + 24) continue; for (const e of l) if (e.k === k && Math.hypot(e.x - x, e.z - z) < r) yield e; } }
}
