import type { Game } from './game';
import type { Folk } from './life';
import { B } from '../world/blocks';
import { FITS, HOME, LINES, PLACES, Site, WCELL, dockSites, fitAt, landName, nearest, placeAt, siteById, wildIn } from '../world/atlas';
import { ITEMS } from './items';
import { THREADS } from './magic';
import { audio } from '../audio/audio';
import { h01 } from '../core/rng';

/** what things are worth, in buttons */
const WORTH: Record<string, number> = { log: 2, plank: 1, cobble: 1, brick: 2, sand: 1, ember: 7, copper: 6, moonglass: 14, rune: 18, wool: 4, grain: 1, berry: 1, loaf: 6, trout: 8, honey: 8, lantern: 6, mushroom: 2, fern: 1, flower: 1, sprout: 2, hay: 3, glowcap: 3, blossom: 2, silverleaf: 2, window: 5, awning: 5, flag: 6, tile: 2, tileteal: 2, thatch: 2, barrel: 7, crate: 4, pot: 2, ice: 2, slate: 2 };
interface Trade { sells: string[]; wants: string[] }
const TRADE: Record<string, Trade> = {
  keep: { sells: ['loaf', 'sprout', 'lantern'], wants: ['trout', 'honey', 'moonglass'] }, thatch: { sells: ['loaf', 'honey', 'hay', 'thatch', 'sprout', 'wool'], wants: ['ember', 'lantern', 'trout'] }, royal: { sells: ['lantern', 'window', 'flag', 'awning', 'brick', 'loaf', 'tile'], wants: ['moonglass', 'glowcap', 'honey', 'blossom', 'rune'] },
  river: { sells: ['trout', 'barrel', 'tileteal', 'plank'], wants: ['loaf', 'wool', 'copper'] }, forest: { sells: ['mushroom', 'glowcap', 'honey', 'log', 'sprout'], wants: ['lantern', 'window', 'trout'] }, snow: { sells: ['ember', 'copper', 'wool', 'slate', 'ice'], wants: ['loaf', 'honey', 'hay', 'awning'] },
  sand: { sells: ['ember', 'awning', 'lantern', 'sand', 'pot'], wants: ['ice', 'trout', 'moonglass', 'blossom'] }, moon: { sells: ['moonglass', 'rune', 'silverleaf', 'glowcap'], wants: ['ember', 'flower', 'loaf', 'copper'] }, blossom: { sells: ['blossom', 'flower', 'trout', 'honey', 'pot'], wants: ['ember', 'rune', 'glowcap', 'wool'] },
};
const GOSSIP: Record<string, string[]> = {
  home: ['The rock is small, but it is ours.', 'If you hear the mist creak, that is only the seams.'],
  brindlewick: ['The barley is nearly ready. It is always nearly ready.', 'Bees like Bloom. So do I.', 'Follow the road south and you cannot miss Candlemarch. Many have tried.'],
  candlemarch: ['Ten thousand candles, and I trim four hundred of them.', 'The Great Loom stands in the cathedral. It has not turned since the seams went dull.', 'Balloons leave from the meadow by the east gate. Bring a hat you do not love.', 'They say the seams are stitches, and that somebody put them there.'],
  otterford: ['Trout in the morning, trout at night.', 'The river runs clean off the edge of the world. We tie the boats up well.', 'You can sail the mist, if you mind your bow.'],
  thistledown: ['Two hundred sheep and one opinion between them.', 'The skiff at the point will take you all the way round.'],
  mossbeck: ['The oldest tree is a little way west. Speak nicely to it.', 'Glowcaps are springy. That is not advice.', 'Mossbacks look like hills until you stand on one.'],
  rimeholt: ['Close the door!', 'Frostwalk was made here. By accident. In a bath.', 'There is a dragon on Snowdrop who has not woken in years.'],
  cinderford: ['The deep seams hum if you put your ear to them.', 'Emberstone pays better in the south.'],
  sunspindle: ['Mind the shade. It belongs to someone.', 'The Ember spool is under the great dome. Go on, it is warm.', 'You have not seen a night until you have seen it from the Reach.', 'Ice fetches a silly price here.'],
  dapplewell: ['A horse will forgive you anything for barley.', 'The wild ones run on the flats to the north.'],
  moonwick: ['Two threads make a stitch. Five make a loom turn.', 'We sleep in the day. It is quieter.', 'Moon and Root together. Say it kindly and anything will come.', 'Every rune ring has a wisp or two that knows you by now.'],
  petalmere: ['It was spring yesterday as well.', 'Throw a button in the lake. No, do.', 'Dew and Moon will mend most things.'],
  '': ['Long way from anywhere, this.', 'Seen any dragons? No? Look up more.', 'Seams this way run bright after rain.'],
};
export interface Offer { key: string; price: number }
export class Realm {
  place: Site | null = null; land = ''; seen = new Set<string>(['home']); gates = new Set<string>(['home']); explored = new Set<number>(); coins = 0; mark: [number, number] | null = null; private t = 0; private gossip = 0; private hid: { x: number; z: number; id: string } | null = null; private hidT = -9;
  constructor(private g: Game) {}
  static cell(x: number, z: number) { return (Math.floor(x / 48) + 512) * 1024 + Math.floor(z / 48) + 512; }
  earn(n: number, quiet = false) { this.coins += n; this.g.ui.coins(n); if (!quiet) audio.coin(Math.min(5, Math.ceil(n / 4))); }
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = 0.4; const G = this.g, p = G.pb; if (G.mode !== 'play') return; const R = G.travel.flying || G.travel.ride?.kind === 'balloon' ? 2 : 1; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) this.explored.add(Realm.cell(p.x + i * 40, p.z + j * 40));
    const pl = placeAt(p.x, p.z, -4), low = !G.travel.flying && G.travel.ride?.kind !== 'balloon'; if (pl !== this.place && (!pl || low)) { this.place = pl; if (pl) { const first = !this.seen.has(pl.id); this.seen.add(pl.id); if (FITS[pl.id]?.gate) this.gates.add(pl.id); G.ui.banner(pl.name, pl.id === 'home' ? 'Home, on its own rock' : first && pl.blurb ? pl.blurb : landName(pl.x, pl.z) === pl.name ? 'Hardly anyone comes here' : landName(pl.x, pl.z)); if (first && pl.id !== 'home') { audio.arrive(); G.magic.gain(50); this.earn(5, true); } if (pl.id === 'brindlewick') G.errands.bump('road'); if (pl.id === 'candlemarch') G.errands.bump('capital'); } }
    const ln = landName(p.x, p.z); if (ln && ln !== this.land) { this.land = ln; if (!pl && ln !== 'The Mist') G.ui.banner(ln, ''); } if (this.mark && Math.hypot(this.mark[0] - p.x, this.mark[1] - p.z) < 9) { this.mark = null; G.ui.toast('You are here'); }
  }
  bearing(x: number, z: number) { const p = this.g.pb, dx = x - p.x, dz = z - p.z, a = Math.atan2(dx, -dz); return ['north', 'north east', 'east', 'south east', 'south', 'south west', 'west', 'north west'][Math.round((a / (Math.PI * 2)) * 8 + 8) % 8]; }
  /** the nearest place or box the player has not found yet */
  secret(): { x: number; z: number; id: string } | null {
    if (this.g.now - this.hidT < 4) return this.hid; this.hidT = this.g.now; const p = this.g.pb; let best: any = null, bd = 420; const ci = Math.floor(p.x / WCELL), cj = Math.floor(p.z / WCELL); const test = (s: Site) => { if (this.seen.has(s.id)) return; const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < 14 && s.kind === 'wild') { this.seen.add(s.id); return; } if (d < bd) { bd = d; best = { x: s.x, z: s.z, id: s.id }; } }; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const s = wildIn(ci + i, cj + j); if (s) test(s); } for (const s of PLACES) test(s); return (this.hid = best);
  }

  /* ---------------------------------------------------------------- things you can use */
  usable(id: number) { return id === B.CHEST || id === B.SPOOL || id === B.VEIL || id === B.SIGN || id === B.STATUE; }
  hint(x: number, y: number, z: number, id: number): string { const w = this.g.w; if (id === B.CHEST) return w.getMeta(x, y, z) & 4 ? '' : 'Open the box'; if (id === B.SPOOL) return this.loom(x, z) ? 'The Great Loom' : 'Pull a thread'; if (id === B.VEIL) return "Needle's eye"; if (id === B.SIGN) return 'Read'; return ''; }
  private spoolAt(x: number, z: number) { for (const k of Object.keys(FITS)) { const q = fitAt(k, 'spool'); if (q && Math.hypot(q[0] - x, q[1] - z) < 4) return { id: k, t: FITS[k].thread! }; } return null; }
  private loom(x: number, z: number) { return this.spoolAt(x, z)?.t === 5; }
  use(x: number, y: number, z: number, id: number) {
    const G = this.g, w = G.w, at = { x: x + 0.5, y: y + 0.5, z: z + 0.5 };
    if (id === B.CHEST) { const m = w.getMeta(x, y, z); if (m & 4) return; w.set(x, y, z, B.CHEST, m | 4); audio.door(at); const r = h01(x, y, z, 5), n = 8 + Math.floor(r * 26); G.after(0.25, () => { this.earn(n); const L = ['ember', 'moonglass', 'rune', 'honey', 'copper', 'trout', 'lantern', 'glowcap'], k = L[Math.floor(h01(x, y, z, 6) * L.length)]; for (let i = 0; i < 1 + Math.floor(h01(x, y, z, 7) * 3); i++) G.spawnDrop(k, at.x, at.y + 0.5, at.z); for (let i = 0; i < 22; i++) G.puffs.spark(at.x, at.y + 0.4, at.z, [2.8, 2, 0.7], 2.6, 1, 0.06); G.ui.toast(`${n} buttons, and something for the pack`); }); return; }
    if (id === B.VEIL) { this.through(); return; }
    if (id === B.SIGN) { G.ui.toast(this.sign(x, z)); audio.ui('tick'); return; }
    if (id === B.STATUE) { G.ui.toast(['A weaver, holding up a needle. The face has worn away', 'A dragon in stone. Somebody has polished its nose', 'Letters all the way round. They might be a tune', 'Cool, clear water'][w.getMeta(x, y, z) & 3]); return; }
    if (id === B.SPOOL) this.spool(x, y, z);
  }
  private spool(x: number, y: number, z: number) {
    const G = this.g, s = this.spoolAt(x, z), M = G.magic; if (!s) return; const glow = (c: number) => { for (let i = 0; i < 46; i++) G.after(i * 0.03, () => { const a = i * 0.55, r = 1.9 * (1 - i / 60); G.puffs.add(x + 0.5 + Math.cos(a) * r, y + 0.4 + i * 0.045, z + 0.5 + Math.sin(a) * r, { vx: (G.pb.x - x) * 0.4, vy: 0.4, vz: (G.pb.z - z) * 0.4, s0: 0.11, s1: 0.03, max: 1.4, r: THREADS[c].c[0], g: THREADS[c].c[1], b: THREADS[c].c[2], a: 1, add: 1 }); }); G.rings.cast(G.pb.x, G.pb.vis, G.pb.z, THREADS[c].c, 2.6, 2.2); };
    if (s.t === 5) { if (M.loomed) { G.ui.toast('The Loom turns. It sounds like rain on a roof'); return; } if (M.known < 5) { G.ui.toast(`The Great Loom is slack. It wants all five threads, and you have ${['none', 'one', 'two', 'three', 'four'][M.known]}`); audio.deny(); return; } this.finale(x, y, z); return; }
    const key = 'spool:' + s.id; if (this.seen.has(key)) { G.ui.toast('The thread hums. You have all it can give'); M.gain(100); audio.thread(s.t > 4 ? 2 : s.t); return; } this.seen.add(key); audio.fanfare(); G.shake = 0.3;
    if (s.t === 6) { M.learn(2); M.learn(3); glow(2); G.after(0.6, () => glow(3)); G.ui.learn('Gale and Root', 'Two threads run onto your needle. Press two thread keys, then G, to weave a stitch'); G.errands.bump('thread'); return; }
    const had = M.lv[s.t] > 0; M.learn(s.t); glow(s.t); G.ui.learn(had ? `${THREADS[s.t].name} runs deeper` : THREADS[s.t].name, had ? 'Its stitches reach further, and your thimble holds more thread' : `The thread of ${THREADS[s.t].blurb}. ${M.lv.filter((l) => l).length} of 5`); const e = ['embers', 'dews', '', '', 'moons'][s.t]; if (e) G.errands.bump(e);
  }
  private finale(x: number, y: number, z: number) { const G = this.g, M = G.magic; M.loomed = true; G.shake = 1; audio.fanfare(); G.viewT = 48; for (let k = 0; k < 5; k++) G.after(k * 0.5, () => { audio.thread(k); G.rings.cast(x + 0.5, y, z + 0.5, THREADS[k].c, 5 + k, 3); for (let i = 0; i < 40; i++) { const a = i * 0.5; G.puffs.add(x + 0.5 + Math.cos(a) * 2.2, y + i * 0.18, z + 0.5 + Math.sin(a) * 2.2, { vy: 2.4, s0: 0.2, s1: 0.04, max: 2.2, r: THREADS[k].c[0], g: THREADS[k].c[1], b: THREADS[k].c[2], a: 1, add: 1 }); } }); G.after(2.6, () => { audio.fanfare(); G.ui.learn('The seams are bright again', 'All over the realm, the stitching glows. Your thimble will never run dry for long'); G.errands.bump('loom'); for (let i = 0; i < 24; i++) G.after(i * 0.35, () => G.firework(x + (Math.random() - 0.5) * 30, y + 12 + Math.random() * 12, z + (Math.random() - 0.5) * 30)); }); }
  through() { const G = this.g; if (G.travel.ride?.kind === 'dragon') { G.ui.toast('A dragon will not fit through that'); return; } if (this.gates.size < 2) { G.ui.toast("The veil is thin here, but you know nowhere else to step out. Find another town's needle's eye"); audio.fizzle(); return; } G.ui.map('gate', this.place?.id ?? 'home'); }
  go(id: string) { const G = this.g, q = fitAt(id, 'gate'); if (!q) return; audio.gateway(); if (G.travel.ride) G.travel.hopOff(true); G.warp(q[0] + 1.5, q[1] + 2.6, () => G.errands.bump('gate')); }
  sign(x: number, z: number): string { const r = nearest(x, z, 0), here = placeAt(x, z); const L = r ? LINES[r.n] : null, ids = L ? [L.from, L.to].filter((i): i is string => !!i && i !== here?.id) : []; if (!ids.length) { const near = PLACES.filter((p) => p !== here && p.kind !== 'wild').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; ids.push(near.id); } return ids.map((i) => { const s = siteById(i)!; return `${s.name}, ${this.bearing(s.x, s.z)}, ${Math.round(Math.hypot(s.x - x, s.z - z) / 10) * 10} paces`; }).join('. '); }

  /* ---------------------------------------------------------------- talk and trade */
  talk(f: Folk): string {
    const G = this.g, e = G.errands.cur, home = this.place?.id === 'home', id = this.place?.id ?? ''; if (f.role === 'weaver') return THREADS.map((t, i) => (G.magic.lv[i] ? '' : `You have no ${t.name} yet. ${['Sunspindle keeps it', 'Petalmere keeps it', 'Start at home', 'Start at home', 'It is here, up in the tower'][i]}.`)).find((s) => s) ?? 'Five threads. Then what are you waiting for? Candlemarch, the Loom!'; const L = GOSSIP[id] ?? GOSSIP['']; this.gossip++; if (home || e.to === id || this.gossip % 3 === 1) return e.talk; return L[this.gossip % L.length];
  }
  offers(style: string): { sells: Offer[]; buys: Offer[] } { const t = TRADE[style] ?? TRADE.thatch, inv = this.g.inv, have = new Set(inv.slots.filter((s) => s).map((s) => s!.key)); return { sells: t.sells.map((k) => ({ key: k, price: Math.ceil((WORTH[k] ?? 2) * 1.6) })), buys: [...have].filter((k) => WORTH[k] && !t.sells.includes(k)).map((k) => ({ key: k, price: t.wants.includes(k) ? Math.ceil(WORTH[k] * 1.9) : WORTH[k] })).sort((a, b) => b.price - a.price) }; }
  wants(style: string) { return (TRADE[style] ?? TRADE.thatch).wants.map((k) => ITEMS[k].name.toLowerCase()); }
  buy(o: Offer) { const G = this.g; if (this.coins < o.price) { audio.deny(); G.ui.toast('Not enough buttons'); return; } if (G.inv.add(o.key, 1)) { G.ui.toast('Your pack is full'); return; } this.coins -= o.price; audio.coin(3); G.ui.coins(-o.price); G.ui.pop(o.key); }
  sell(o: Offer) { if (!this.g.inv.take(o.key, 1)) { audio.deny(); return; } this.earn(o.price); }

  /** where the compass should point */
  goal(): number[] | null {
    if (this.mark) return [this.mark[0], 0, this.mark[1]]; const G = this.g, e = G.errands.cur, d = e.id, near = (id: number) => G.near(id); if (d === 'thread') { const q = fitAt('home', 'spool')!; return [q[0], 0, q[1]]; } if (d === 'embers' || d === 'dews' || d === 'moons' || d === 'loom') { const q = fitAt(e.to!, 'spool')!; return [q[0], 0, q[1]]; } if (d === 'gate') { const q = fitAt(this.place && FITS[this.place.id]?.gate ? this.place.id : 'candlemarch', 'gate')!; return [q[0], 0, q[1]]; }
    if (d === 'horse' && this.place?.id === 'brindlewick') { const b = G.life.beasts.find((b) => b.kind === 'horse'); if (b) return [b.b.x, 0, b.b.z]; } if (d === 'dragon' && this.place?.id === 'cradle') { const b = G.life.beasts.find((b) => b.kind === 'dragon'); if (b) return [b.b.x, 0, b.b.z]; }
    if (e.to) { const s = siteById(e.to)!; return [s.x, 0, s.z]; } if (d === 'ember' || d === 'copper') return G.cave > 0.5 ? null : HOME.mine; if (d === 'moonglass') return HOME.crystal; if (d === 'beacon') return HOME.beacon; if (d === 'pick2' && G.inv.count('copper') >= 4) return near(B.BENCH); if (d === 'log') return near(B.LOG); return null;
  }
}
void dockSites;
