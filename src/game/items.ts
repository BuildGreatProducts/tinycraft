import { B, BLOCKS, byKey } from '../world/blocks';

export interface Item { key: string; name: string; block?: number; meta?: number; food?: number; hint?: string; kind: 'block' | 'stuff' | 'food' | 'tool' }
const items: Record<string, Item> = {};
const placeable = [B.DIRT, B.COBBLE, B.BRICK, B.MOSSBRICK, B.SAND, B.LOG, B.LEAF, B.LEAFGOLD, B.PINE, B.PLANK, B.TIMBER, B.TILE, B.WINDOW, B.DOOR, B.STEPS, B.LANTERN, B.CAMPFIRE, B.FENCE, B.CRATE, B.BARREL, B.AWNING, B.FLAG, B.BEACON, B.BENCH, B.HAY, B.SLATE, B.POT, B.FLOWER, B.MUSHROOM, B.FERN, B.SPROUT, B.MOONGLASS, B.SNOW, B.ICE, B.BLOSSOM, B.SILVERLEAF, B.GLOWCAP, B.STALK, B.RUNE, B.SIGN];
for (const b of placeable) { const d = BLOCKS[b]; items[d.key] = { key: d.key, name: d.name, block: b, meta: 0, kind: 'block', hint: d.hint }; }
items.tile.name = 'Clay tiles';
items.tileteal = { key: 'tileteal', name: 'Slate tiles', block: B.TILE, meta: 1, kind: 'block', hint: byKey.tile.hint };
items.thatch = { key: 'thatch', name: 'Thatch', block: B.TILE, meta: 2, kind: 'block', hint: byKey.tile.hint };
items.turf = { key: 'turf', name: 'Turf', block: B.TURF, meta: 0, kind: 'block' };
const stuff = (key: string, name: string, hint: string) => { items[key] = { key, name, kind: 'stuff', hint }; };
stuff('ember', 'Emberstone', 'Warm to the touch. Burns for ages'); stuff('copper', 'Copper nugget', 'Soft, shiny, useful'); stuff('grain', 'Barley', 'Bakes into loaves, bundles into bales'); stuff('wool', 'Wool', 'A gift from a patient sheep');
items.berry = { key: 'berry', name: 'Berries', kind: 'food', food: 1, hint: 'Right-click to eat' }; items.loaf = { key: 'loaf', name: 'Barley loaf', kind: 'food', food: 3, hint: 'Right-click to eat' };
items.trout = { key: 'trout', name: 'Smoked trout', kind: 'food', food: 4, hint: 'Right-click to eat' }; items.honey = { key: 'honey', name: 'Heather honey', kind: 'food', food: 2, hint: 'Right-click to eat. Fills the thimble too' };
export const TOOLS: Record<string, { name: string; tool: 'pick' | 'axe' | 'spade'; tier: number; speed: number; hint: string }> = {
  pick1: { name: 'Stone pick', tool: 'pick', tier: 1, speed: 3, hint: 'Cracks stone, reaches copper' }, axe1: { name: 'Stone axe', tool: 'axe', tier: 1, speed: 3, hint: 'Fells trees quickly' }, spade1: { name: 'Spade', tool: 'spade', tier: 1, speed: 3.2, hint: 'Moves earth and sand' },
  pick2: { name: 'Copper pick', tool: 'pick', tier: 2, speed: 5.5, hint: 'Hard enough for moonglass' }, axe2: { name: 'Copper axe', tool: 'axe', tier: 2, speed: 6, hint: 'A tree in a blink' },
};
for (const [k, t] of Object.entries(TOOLS)) items[k] = { key: k, name: t.name, kind: 'tool', hint: t.hint };
export const ITEMS = items;

export interface Recipe { out: string; n: number; need: [string, number][]; bench?: boolean; cat: 'tools' | 'build' | 'home' }
export const RECIPES: Recipe[] = [
  { out: 'plank', n: 4, need: [['log', 1]], cat: 'build' }, { out: 'bench', n: 1, need: [['plank', 4]], cat: 'home' }, { out: 'campfire', n: 1, need: [['log', 2], ['cobble', 1]], cat: 'home' }, { out: 'lantern', n: 2, need: [['ember', 1], ['plank', 1]], cat: 'home' },
  { out: 'pick1', n: 1, need: [['plank', 2], ['cobble', 3]], cat: 'tools' }, { out: 'axe1', n: 1, need: [['plank', 2], ['cobble', 2]], cat: 'tools' }, { out: 'spade1', n: 1, need: [['plank', 1], ['cobble', 1]], cat: 'tools' },
  { out: 'pick2', n: 1, need: [['plank', 2], ['copper', 4], ['ember', 1]], bench: true, cat: 'tools' }, { out: 'axe2', n: 1, need: [['plank', 2], ['copper', 3], ['ember', 1]], bench: true, cat: 'tools' },
  { out: 'beacon', n: 1, need: [['copper', 4], ['moonglass', 3], ['ember', 2]], bench: true, cat: 'home' },
  { out: 'rune', n: 2, need: [['cobble', 4], ['moonglass', 1]], bench: true, cat: 'home' }, { out: 'sign', n: 1, need: [['plank', 2]], cat: 'home' },
  { out: 'fence', n: 3, need: [['plank', 2]], cat: 'build' }, { out: 'steps', n: 2, need: [['cobble', 2]], cat: 'build' }, { out: 'brick', n: 4, need: [['cobble', 4]], bench: true, cat: 'build' }, { out: 'mossbrick', n: 2, need: [['brick', 2], ['fern', 1]], bench: true, cat: 'build' },
  { out: 'timber', n: 3, need: [['plank', 2], ['log', 1]], bench: true, cat: 'build' }, { out: 'tile', n: 4, need: [['sand', 1], ['dirt', 1]], bench: true, cat: 'build' }, { out: 'tileteal', n: 4, need: [['slate', 1], ['cobble', 1]], bench: true, cat: 'build' }, { out: 'thatch', n: 4, need: [['grain', 2]], bench: true, cat: 'build' },
  { out: 'window', n: 2, need: [['sand', 2], ['ember', 1]], bench: true, cat: 'build' }, { out: 'door', n: 1, need: [['plank', 3]], bench: true, cat: 'build' },
  { out: 'loaf', n: 1, need: [['grain', 3]], cat: 'home' }, { out: 'hay', n: 1, need: [['grain', 3]], cat: 'home' }, { out: 'crate', n: 1, need: [['plank', 3]], cat: 'home' }, { out: 'barrel', n: 1, need: [['plank', 3], ['copper', 1]], bench: true, cat: 'home' }, { out: 'pot', n: 1, need: [['dirt', 1], ['flower', 1]], cat: 'home' }, { out: 'awning', n: 3, need: [['wool', 1], ['plank', 1]], bench: true, cat: 'home' }, { out: 'flag', n: 1, need: [['wool', 1], ['plank', 1]], bench: true, cat: 'home' },
];

export interface Stack { key: string; n: number }
export const SLOTS = 27, HOT = 9;
export class Inventory {
  slots: (Stack | null)[] = Array(SLOTS).fill(null); tools = new Set<string>(); sel = 0; onChange: () => void = () => {};
  count(k: string) { let n = 0; for (const s of this.slots) if (s?.key === k) n += s.n; return n; }
  add(k: string, n = 1): number { if (TOOLS[k]) { this.tools.add(k); this.onChange(); return 0; } for (const s of this.slots) if (n && s?.key === k && s.n < 99) { const q = Math.min(99 - s.n, n); s.n += q; n -= q; } for (let i = 0; i < SLOTS && n; i++) if (!this.slots[i]) { const q = Math.min(99, n); this.slots[i] = { key: k, n: q }; n -= q; } this.onChange(); return n; }
  take(k: string, n = 1): boolean { if (this.count(k) < n) return false; for (let i = SLOTS - 1; i >= 0 && n; i--) { const s = this.slots[i]; if (s?.key === k) { const q = Math.min(s.n, n); s.n -= q; n -= q; if (!s.n) this.slots[i] = null; } } this.onChange(); return true; }
  takeSel(): Stack | null { const s = this.slots[this.sel]; if (!s) return null; s.n--; if (!s.n) this.slots[this.sel] = null; this.onChange(); return s; }
  held() { return this.slots[this.sel]; }
  can(r: Recipe) { return r.need.every(([k, n]) => this.count(k) >= n); }
  best(tool: 'pick' | 'axe' | 'spade' | null) { let b = { tier: 0, speed: 1, key: '' }; if (tool) for (const k of this.tools) { const t = TOOLS[k]; if (t.tool === tool && t.speed > b.speed) b = { tier: t.tier, speed: t.speed, key: k }; } return b; }
}
