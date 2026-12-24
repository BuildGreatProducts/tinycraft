/** Block registry for Thimblekeep. */
export const B = {
  AIR: 0, TURF: 1, DIRT: 2, ROCK: 3, COBBLE: 4, BRICK: 5, MOSSBRICK: 6, SAND: 7, PATH: 8,
  LOG: 9, LEAF: 10, LEAFGOLD: 11, PLANK: 12, TIMBER: 13, TILE: 14, WINDOW: 15, DOOR: 16, STEPS: 17,
  LANTERN: 18, CAMPFIRE: 19, FENCE: 20, CRATE: 21, BARREL: 22, AWNING: 23, EMBER: 24, COPPER: 25, MOONGLASS: 26,
  CRAG: 27, FLOWER: 28, MUSHROOM: 29, FERN: 30, WHEAT: 31, WATER: 32, FLAG: 33, BEACON: 34, DEEPROCK: 35,
  BENCH: 36, HAY: 37, SLATE: 38, PINE: 39, BUSH: 40, SPROUT: 41, BOULDER: 42, POT: 43,
  SNOW: 44, ICE: 45, BLOSSOM: 46, SILVERLEAF: 47, GLOWCAP: 48, STALK: 49, SEAM: 50, CHEST: 51, RUNE: 52, VEIL: 53, SPOOL: 54, SPIRE: 55, CORE: 56, DOME: 57,
  REED: 58, LILY: 59, SPIKE: 60, VINE: 61, FROST: 62, SIGN: 63, STATUE: 64, BERTH: 65, EGG: 66,
} as const;
export type BlockId = number;

export type Mat = 'grass' | 'dirt' | 'stone' | 'wood' | 'leaf' | 'sand' | 'glass' | 'cloth' | 'metal' | 'water' | 'crystal' | 'tile';
export type Tool = 'pick' | 'axe' | 'spade' | null;

export interface BlockDef {
  id: number; key: string; name: string;
  /** fully fills its cell and hides neighbour faces */
  opaque: boolean;
  /** collides */
  solid: boolean;
  /** collision height for non-full solids */
  h: number;
  hard: number; tool: Tool; tier: number; mat: Mat;
  drop?: string; dropN?: number;
  light?: [number, number, number, number]; // r,g,b,radius
  /** needs support underneath */
  plant?: boolean;
  albedo: [number, number, number];
  hint?: string;
}
const defs: BlockDef[] = [];
function def(id: number, key: string, name: string, o: Partial<BlockDef>) {
  defs[id] = { id, key, name, opaque: true, solid: true, h: 1, hard: 1, tool: null, tier: 0, mat: 'stone', albedo: [0.4, 0.36, 0.3], drop: key, dropN: 1, ...o };
}
def(B.AIR, 'air', 'Air', { opaque: false, solid: false, hard: 0, drop: undefined });
def(B.TURF, 'turf', 'Turf', { mat: 'grass', tool: 'spade', hard: 0.5, albedo: [0.3, 0.33, 0.1], drop: 'dirt' });
def(B.DIRT, 'dirt', 'Loam', { mat: 'dirt', tool: 'spade', hard: 0.45, albedo: [0.3, 0.2, 0.12] });
def(B.ROCK, 'rock', 'Fieldstone', { tool: 'pick', hard: 1.3, albedo: [0.36, 0.33, 0.29], drop: 'cobble' });
def(B.COBBLE, 'cobble', 'Cobbles', { tool: 'pick', hard: 1.2, albedo: [0.36, 0.33, 0.29] });
def(B.BRICK, 'brick', 'Keepstone', { tool: 'pick', hard: 1.4, albedo: [0.42, 0.36, 0.28] });
def(B.MOSSBRICK, 'mossbrick', 'Mossy keepstone', { tool: 'pick', hard: 1.4, albedo: [0.34, 0.34, 0.2] });
def(B.SAND, 'sand', 'Sand', { mat: 'sand', tool: 'spade', hard: 0.4, albedo: [0.62, 0.5, 0.33] });
def(B.PATH, 'path', 'Trodden earth', { mat: 'dirt', tool: 'spade', hard: 0.5, albedo: [0.45, 0.35, 0.23], drop: 'dirt' });
def(B.LOG, 'log', 'Oak log', { mat: 'wood', tool: 'axe', hard: 0.9, albedo: [0.28, 0.19, 0.12] });
def(B.LEAF, 'leaf', 'Leaves', { mat: 'leaf', hard: 0.18, opaque: false, albedo: [0.2, 0.28, 0.08] });
def(B.LEAFGOLD, 'leafgold', 'Amber leaves', { mat: 'leaf', hard: 0.18, opaque: false, albedo: [0.55, 0.32, 0.08] });
def(B.PINE, 'pine', 'Pine boughs', { mat: 'leaf', hard: 0.18, opaque: false, albedo: [0.12, 0.2, 0.1] });
def(B.PLANK, 'plank', 'Planks', { mat: 'wood', tool: 'axe', hard: 0.8, albedo: [0.45, 0.3, 0.17] });
def(B.TIMBER, 'timber', 'Timber frame', { mat: 'wood', tool: 'axe', hard: 0.8, albedo: [0.6, 0.5, 0.36] });
def(B.TILE, 'tile', 'Roof tiles', { mat: 'tile', tool: 'pick', hard: 0.8, opaque: false, albedo: [0.5, 0.14, 0.08], hint: 'Stacks into sloped roofs on its own' });
def(B.WINDOW, 'window', 'Leaded window', { mat: 'glass', hard: 0.4, opaque: true, albedo: [0.5, 0.4, 0.2], light: [1, 0.62, 0.26, 4] });
def(B.DOOR, 'door', 'Oak door', { mat: 'wood', tool: 'axe', hard: 0.7, opaque: false, solid: false, albedo: [0.3, 0.2, 0.12], hint: 'Walk right through' });
def(B.STEPS, 'steps', 'Stone steps', { tool: 'pick', hard: 1.1, opaque: false, h: 0.5, albedo: [0.42, 0.37, 0.3], hint: 'Turns to face you' });
def(B.LANTERN, 'lantern', 'Lantern', { mat: 'metal', hard: 0.2, opaque: false, solid: false, albedo: [0.8, 0.5, 0.2], light: [1, 0.55, 0.2, 9], hint: 'Keeps the gloom away' });
def(B.CAMPFIRE, 'campfire', 'Campfire', { mat: 'wood', hard: 0.4, opaque: false, solid: false, albedo: [0.8, 0.4, 0.1], light: [1, 0.45, 0.13, 10] });
def(B.FENCE, 'fence', 'Fence', { mat: 'wood', tool: 'axe', hard: 0.5, opaque: false, albedo: [0.3, 0.2, 0.12] });
def(B.CRATE, 'crate', 'Crate', { mat: 'wood', tool: 'axe', hard: 0.5, opaque: false, albedo: [0.4, 0.27, 0.15] });
def(B.BARREL, 'barrel', 'Barrel', { mat: 'wood', tool: 'axe', hard: 0.5, opaque: false, albedo: [0.38, 0.23, 0.12] });
def(B.AWNING, 'awning', 'Red awning', { mat: 'cloth', hard: 0.2, opaque: false, albedo: [0.55, 0.1, 0.06] });
def(B.EMBER, 'emberore', 'Emberstone', { tool: 'pick', hard: 1.5, albedo: [0.3, 0.2, 0.16], drop: 'ember', light: [1, 0.35, 0.1, 3] });
def(B.COPPER, 'copperore', 'Copper seam', { tool: 'pick', tier: 1, hard: 1.8, albedo: [0.36, 0.33, 0.29], drop: 'copper' });
def(B.MOONGLASS, 'moonglass', 'Moonglass', { mat: 'crystal', tool: 'pick', tier: 2, hard: 2, opaque: false, albedo: [0.3, 0.6, 0.7], light: [0.25, 0.75, 1, 7], hint: 'Glows with old moonlight' });
def(B.CRAG, 'crag', 'Standing stone', { tool: 'pick', hard: 1.2, opaque: false, albedo: [0.38, 0.35, 0.3], drop: 'cobble' });
def(B.BOULDER, 'boulder', 'Boulder', { tool: 'pick', hard: 1.0, opaque: false, h: 0.6, albedo: [0.38, 0.35, 0.3], drop: 'cobble' });
def(B.FLOWER, 'flower', 'Wildflowers', { mat: 'leaf', hard: 0.05, opaque: false, solid: false, plant: true, albedo: [0.6, 0.4, 0.4] });
def(B.MUSHROOM, 'mushroom', 'Redcaps', { mat: 'leaf', hard: 0.05, opaque: false, solid: false, plant: true, albedo: [0.6, 0.2, 0.1] });
def(B.FERN, 'fern', 'Fern', { mat: 'leaf', hard: 0.05, opaque: false, solid: false, plant: true, albedo: [0.25, 0.3, 0.1] });
def(B.BUSH, 'bush', 'Berry bush', { mat: 'leaf', hard: 0.2, opaque: false, h: 0.8, plant: true, albedo: [0.2, 0.28, 0.1], drop: 'berry', dropN: 2 });
def(B.WHEAT, 'wheat', 'Barley', { mat: 'leaf', hard: 0.05, opaque: false, solid: false, plant: true, albedo: [0.65, 0.48, 0.2], drop: 'grain' });
def(B.SPROUT, 'sprout', 'Sapling', { mat: 'leaf', hard: 0.05, opaque: false, solid: false, plant: true, albedo: [0.25, 0.35, 0.1], hint: 'Grows into an oak in a little while' });
def(B.WATER, 'water', 'Water', { mat: 'water', hard: 1e9, opaque: false, solid: false, albedo: [0.1, 0.25, 0.28], drop: undefined });
def(B.FLAG, 'flag', 'Pennant', { mat: 'cloth', hard: 0.2, opaque: false, solid: false, albedo: [0.55, 0.12, 0.08] });
def(B.BEACON, 'beacon', 'Beacon brazier', { mat: 'metal', tool: 'pick', hard: 1.5, opaque: false, h: 0.9, albedo: [0.5, 0.35, 0.15], hint: 'Belongs on top of the tall tower' });
def(B.DEEPROCK, 'deeprock', 'Rootstone', { tool: 'pick', hard: 1e9, albedo: [0.18, 0.17, 0.18], drop: undefined });
def(B.BENCH, 'bench', 'Workbench', { mat: 'wood', tool: 'axe', hard: 0.8, opaque: false, h: 0.9, albedo: [0.42, 0.28, 0.16], hint: 'Stand close to craft fancier things' });
def(B.HAY, 'hay', 'Straw bale', { mat: 'leaf', hard: 0.4, opaque: false, albedo: [0.68, 0.5, 0.2] });
def(B.SLATE, 'slate', 'Slate', { tool: 'pick', hard: 1.6, albedo: [0.2, 0.2, 0.23], drop: 'slate' });
def(B.POT, 'pot', 'Flower pot', { mat: 'tile', hard: 0.1, opaque: false, solid: false, albedo: [0.55, 0.25, 0.14] });
def(B.SNOW, 'snow', 'Snow', { mat: 'sand', tool: 'spade', hard: 0.35, albedo: [0.74, 0.79, 0.86] });
def(B.ICE, 'ice', 'Old ice', { mat: 'glass', tool: 'pick', hard: 0.7, albedo: [0.42, 0.62, 0.72] });
def(B.BLOSSOM, 'blossom', 'Blossom', { mat: 'leaf', hard: 0.18, opaque: false, albedo: [0.72, 0.38, 0.42] });
def(B.SILVERLEAF, 'silverleaf', 'Silverleaf', { mat: 'leaf', hard: 0.18, opaque: false, albedo: [0.36, 0.36, 0.6] });
def(B.GLOWCAP, 'glowcap', 'Glowcap', { mat: 'leaf', hard: 0.4, albedo: [0.5, 0.2, 0.24], light: [0.75, 0.5, 0.42, 4], hint: 'Soft, springy and faintly lit from inside' });
def(B.STALK, 'stalk', 'Glowcap stalk', { opaque: false, mat: 'wood', tool: 'axe', hard: 0.6, albedo: [0.68, 0.6, 0.46] });
def(B.SEAM, 'seam', 'Seam', { mat: 'crystal', hard: 1e9, opaque: false, solid: false, albedo: [0.4, 0.8, 0.8], drop: undefined, light: [0.16, 0.42, 0.4, 4], hint: 'The stitching that holds the land together' });
def(B.CHEST, 'chest', 'Keepsake box', { mat: 'wood', hard: 1e9, opaque: false, h: 0.7, albedo: [0.45, 0.25, 0.13], drop: undefined });
def(B.RUNE, 'rune', 'Runestone', { tool: 'pick', tier: 1, hard: 1.8, albedo: [0.3, 0.29, 0.32], light: [0.4, 0.8, 1, 7], drop: 'rune', hint: 'Still humming' });
def(B.VEIL, 'veil', "Needle's eye", { mat: 'crystal', hard: 1e9, opaque: false, solid: false, albedo: [0.4, 0.5, 0.9], drop: undefined, light: [0.6, 0.5, 1.2, 8] });
def(B.SPOOL, 'spool', 'Great spool', { mat: 'wood', hard: 1e9, opaque: false, albedo: [0.5, 0.36, 0.22], drop: undefined, light: [1, 0.8, 0.5, 8] });
def(B.SPIRE, 'spire', 'Witch-hat roof', { mat: 'tile', hard: 1e9, opaque: false, solid: false, albedo: [0.3, 0.2, 0.4], drop: undefined });
def(B.CORE, 'core', 'Roof', { mat: 'tile', hard: 1e9, opaque: false, albedo: [0.3, 0.2, 0.4], drop: undefined });
def(B.DOME, 'dome', 'Dome', { mat: 'tile', hard: 1e9, opaque: false, solid: false, albedo: [0.5, 0.4, 0.2], drop: undefined });
def(B.REED, 'reed', 'Reeds', { mat: 'leaf', hard: 0.05, opaque: false, solid: false, albedo: [0.4, 0.38, 0.16] });
def(B.LILY, 'lily', 'Lily pads', { mat: 'leaf', hard: 0.05, opaque: false, solid: false, albedo: [0.2, 0.32, 0.14] });
def(B.SPIKE, 'spike', 'Spikeplum', { mat: 'leaf', hard: 0.4, opaque: false, albedo: [0.25, 0.34, 0.18], drop: 'berry', dropN: 2 });
def(B.VINE, 'vine', 'Woven bridge', { mat: 'leaf', hard: 0.2, opaque: false, albedo: [0.3, 0.32, 0.12], drop: undefined, hint: 'Grown from Gale and Root' });
def(B.FROST, 'frost', 'Frost', { mat: 'glass', hard: 0.15, opaque: false, albedo: [0.6, 0.78, 0.9], drop: undefined });
def(B.SIGN, 'sign', 'Signpost', { mat: 'wood', tool: 'axe', hard: 0.5, opaque: false, solid: false, albedo: [0.42, 0.28, 0.16] });
def(B.STATUE, 'statue', 'Old statue', { hard: 1e9, opaque: false, albedo: [0.45, 0.42, 0.38], drop: undefined });
def(B.BERTH, 'berth', 'Mooring post', { mat: 'wood', hard: 1e9, opaque: false, solid: false, albedo: [0.4, 0.28, 0.17], drop: undefined });
def(B.EGG, 'egg', 'Dragon egg', { mat: 'crystal', hard: 1e9, opaque: false, albedo: [0.6, 0.4, 0.3], drop: undefined, light: [0.8, 0.45, 0.2, 4], hint: 'Warm. Better left with its mother' });

export const BLOCKS = defs;
export const OPAQUE = new Uint8Array(256), SOLID = new Uint8Array(256);
defs.forEach((d) => { OPAQUE[d.id] = d.opaque ? 1 : 0; SOLID[d.id] = d.solid ? 1 : 0; });
export const LIGHTS = new Uint8Array(256); defs.forEach((d) => { LIGHTS[d.id] = d.light || d.id === B.BEACON ? 1 : 0; });
export const byKey: Record<string, BlockDef> = Object.fromEntries(defs.map((d) => [d.key, d]));
export const isBrick = (b: number) => b === B.BRICK || b === B.MOSSBRICK;
export const isRocky = (b: number) => b === B.ROCK || b === B.EMBER || b === B.COPPER || b === B.SLATE || b === B.DEEPROCK;
export const isLeaf = (b: number) => b === B.LEAF || b === B.LEAFGOLD || b === B.PINE || b === B.BLOSSOM || b === B.SILVERLEAF;
/** shades of stone and plaster picked by a block's meta */
export const STONE_TINT: [number, number, number][] = [[1, 1, 1], [1.2, 1.25, 1.3], [1.3, 1.02, 0.78], [0.6, 0.64, 0.76], [0.86, 0.82, 1.14], [0.95, 1.08, 0.98], /* whitewash */ [1.72, 1.66, 1.5], /* rose */ [1.52, 0.95, 0.76]];
export const PLASTER_TINT: [number, number, number][] = [[1, 1, 1], [1.12, 1.2, 1.36], [1.1, 0.86, 0.8], [1.12, 0.92, 0.6], [0.8, 0.94, 1.16], [0.62, 0.56, 0.54]];
