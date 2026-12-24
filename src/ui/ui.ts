import * as THREE from 'three';
import './style.css';
import { Game } from '../game/game';
import { HOT, ITEMS, RECIPES, SLOTS, Stack } from '../game/items';
import { ARCS } from '../game/errands';
import { audio } from '../audio/audio';
import { Folk } from '../game/life';
import { STITCHES, THREADS } from '../game/magic';
import { Offer } from '../game/realm';
import { hanging } from '../story/tapestry';
import { Chart } from './chart';
import { BUTTON, CANDLE, SPOOL, again, cap, el } from './dom';
import { Hud } from './hud';
import { icon } from './icons';
import { Journal, Pack, Settings, Stall, Stitches } from './pages';
import { Talk } from './talk';

/** pages of the one book, in the order of its tabs */
const TABS: [Tab, string, string, string][] = [['pack', 'Pack', 'pack', 'Tab'], ['chart', 'Map', 'map', 'M'], ['book', 'Stitches', 'hoop', 'K'], ['journal', 'Journal', 'journal', 'J'], ['menu', 'Settings', 'gear', 'Esc']];
type Tab = 'pack' | 'chart' | 'book' | 'journal' | 'menu';
export type Panel = Tab | 'help' | 'shop' | 'travel';
export interface Prefs { quality: 'auto' | 'low' | 'medium' | 'high'; sfx: number; mus: number; blur: number; time: 'flow' | 'morning' | 'noon' | 'dusk' | 'night'; text: 'slow' | 'normal' | 'fast'; size: 'small' | 'normal' | 'large'; fx: string; hush: string; shake: string; calm: string | boolean }
export const HOLD = { morning: 0.33, noon: 0.5, dusk: 0.732, night: 0.94 };
/** cloth is drawn once, when the game starts: short fibres for the felt, crossed threads for the linen */
function cloth(kind: 'felt' | 'linen') { const n = 160, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d')!; let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); if (kind === 'felt') for (let i = 0; i < 2600; i++) { const x = r() * n, y = r() * n, a = r() * 6.28, l = 3 + r() * 8; c.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.012 + r() * 0.03})` : `rgba(0,0,0,${0.03 + r() * 0.07})`; c.lineWidth = 0.6 + r() * 0.6; for (const [u, v] of [[0, 0], [n, 0], [0, n], [-n, 0], [0, -n]]) { c.beginPath(); c.moveTo(x + u, y + v); c.quadraticCurveTo(x + u + Math.cos(a) * l * 0.5 + r() * 2, y + v + Math.sin(a) * l * 0.5, x + u + Math.cos(a) * l, y + v + Math.sin(a) * l); c.stroke(); } } else for (let y = 0; y < n; y += 4) for (let x = 0; x < n; x += 4) { const k = (x + y) / 4, v = r() * 0.05; c.fillStyle = k & 1 ? `rgba(120,84,40,${0.03 + v})` : `rgba(255,250,232,${0.05 + v})`; c.fillRect(x, y, 4, 4); c.fillStyle = 'rgba(90,60,30,.07)'; if (k & 1) c.fillRect(x, y + 3, 4, 1); else c.fillRect(x + 3, y, 1, 4); } return `url(${cv.toDataURL()})`; }

export class UI {
  root = document.getElementById('ui')!; body = document.body.classList; open: '' | Panel = ''; chart!: Chart; hud: Hud; talk: Talk; pack: Pack; stitches: Stitches; journal: Journal; settings: Settings; stall: Stall; cur: Stack | null = null; prefs: Prefs; onQuality: () => void = () => {}; wiped = false;
  private $: Record<string, HTMLElement> = {}; private says = new Map<Folk, { e: HTMLElement; p: THREE.Vector3; t: number }>(); private v = new THREE.Vector3(); private toastT = new Map<string, number>(); private touchy = false; private heldT = 0; private bannerT = 0; private learnT = 0; private purse = -1; private coinT = 0; private feed = new Map<string, number>();
  constructor(public g: Game) {
    let p: Partial<Prefs> = {}; try { p = JSON.parse(localStorage.getItem('thimblekeep.prefs') ?? '{}'); } catch { /* storage may be unavailable */ } this.prefs = { quality: 'auto', sfx: 0.9, mus: 0.55, blur: 0.85, time: 'flow', text: 'normal', size: 'normal', fx: '1', hush: '1', shake: '1', calm: matchMedia('(prefers-reduced-motion:reduce)').matches ? '1' : '0', ...p };
    document.documentElement.style.setProperty('--felt', cloth('felt')); document.documentElement.style.setProperty('--linen', cloth('linen'));
    const add = (id: string, h: string) => { const e = el<HTMLElement>(h); this.root.append(e); this.$[id] = e; return e; };
    this.hud = new Hud(g, this.root);
    add('corner', `<div id="corner" class="hud"><div id="purse" class="purse" title="Buttons, which is what people here use for money">${BUTTON}<b>0</b></div>${([['journal', 'Journal', 'J'], ['pack', 'Pack', 'Tab'], ['chart', 'Map', 'M'], ['photo', 'Picture', 'P'], ['menu', 'Settings', 'Esc']] as const).map(([a, n, k]) => `<button class="tool" data-a="${a}" aria-label="${n}">${icon(a === 'chart' ? 'map' : a === 'menu' ? 'gear' : a)}<span>${n}${cap(k)}</span></button>`).join('')}</div>`);
    add('belt', `<div id="belt" class="hud"><div id="row"><div id="candles" role="img" aria-label="Health"></div><div id="held"></div></div><div class="strip"><div class="wells"></div></div></div>`); add('toasts', `<div id="toasts" aria-live="polite"></div>`);
    add('stick', `<div id="stick" class="touch"><i></i></div>`); add('pads', `<div id="pads" class="touch">${([['jump', 'Hop'], ['build', 'Dig'], ['turn', 'Turn'], ['ride', 'Ride'], ['sink', 'Sink'], ['whistle', 'Whistle']] as const).map(([k, n]) => `<button class="pad p-${k}" data-t="${k}">${n}</button>`).join('')}</div>`);
    add('banner', `<div id="banner" class="hud" aria-live="polite"><h2></h2><svg viewBox="0 0 400 12" aria-hidden="true"><path d="M4 6H396"/></svg><p></p></div>`); add('learn', `<div id="learn" class="hud" aria-live="polite"><div class="hoop big"></div><h2></h2><p></p></div>`); add('veil', `<div id="veil"></div>`);
    add('shell', `<div class="shade" id="shell" hidden><div class="felt" id="tome" role="dialog" aria-modal="true" aria-label="Your things"><nav role="tablist"><kbd class="flip">Q</kbd>${TABS.map(([k, n, i]) => `<button role="tab" data-tab="${k}">${icon(i)}<span>${n}</span></button>`).join('')}<kbd class="flip">R</kbd><button class="x" data-a="close" aria-label="Close">${icon('tick')}</button></nav><main>${TABS.map(([k]) => `<section id="${k}" role="tabpanel" hidden></section>`).join('')}</main><footer></footer></div></div>`); this.q('.x').innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
    this.pack = new Pack(this, g, this.q('#pack')); this.stitches = new Stitches(this, g, this.q('#book')); this.journal = new Journal(this, g, this.q('#journal')); this.settings = new Settings(this, g, this.q('#menu'));
    add('shop', `<div class="shade" hidden><div class="felt" id="shop" role="dialog" aria-modal="true"></div></div>`); this.stall = new Stall(this, g, this.q('#shop')); this.q('#shop').insertAdjacentHTML('beforeend', '<footer></footer>');
    this.q('#chart').innerHTML = `<canvas></canvas><div id="key"></div><div class="card" id="where" hidden></div><ul id="stops"></ul><div id="zoom"><button data-a="zoomin" aria-label="Closer">+</button><button data-a="zoomout" aria-label="Further">−</button><button data-a="me" aria-label="Where I am">${icon('home')}</button></div>`;
    add('cur', `<div id="cur" hidden></div>`);
    add('title', `<div id="title"><h1>Thimblekeep</h1><p>A castle small enough to sit on your desk, and past it a whole realm, sewn together long ago by somebody everybody remembers. And by somebody nobody does.</p><div class="acts"><button class="btn big" data-a="play"></button><button class="btn dim" data-a="fresh" hidden>New game</button><button class="btn dim" data-a="menu">Settings</button><button class="btn dim" data-a="help">Controls</button></div></div>`);
    add('photo', `<div id="photo" class="felt"><label>Time of day<input type="range" min="0.24" max="1.2" step="0.004" data-f="time"></label><label>Lens blur<input type="range" min="0" max="2" step="0.02" data-f="blur"></label><label>Distance<input type="range" min="7" max="60" step="0.2" data-f="view"></label><label>Angle<input type="range" min="0.16" max="1.35" step="0.01" data-f="pitch"></label><button class="btn" data-a="snap">Take it</button><button class="btn dim" data-a="unphoto">Done</button></div>`); add('flash', `<div id="flash"></div>`);
    this.talk = new Talk(g, this.root, () => this.prefs); add('print', `<div class="shade over" id="print" hidden><figure><img alt="Your picture of the keep"><figcaption>${matchMedia('(pointer:coarse)').matches ? 'Press and hold' : 'Right click'} the picture to save it</figcaption><button class="btn" data-a="unprint">Done</button></figure></div>`); this.findSaver();
    const w = this.$.belt.querySelector('.wells')!; for (let i = 0; i < HOT; i++) w.append(el(`<button class="well" data-s="${i}"></button>`)); this.wire();
  }
  private q(s: string) { return this.root.querySelector(s) as HTMLElement; }
  private wire() {
    const g = this.g, inv = g.inv, T = this.talk; inv.onChange = () => this.slots(); g.errands.onChange = (d, a) => { const mine = !a || a.id === g.story.track || a.id === 'first'; if (d && !mine) this.toast(`${d.title}: done`); this.quest(d && mine ? d : null); if (d) { audio.quest(); g.save(); } if (d && a && !g.errands.step(a) && a.id !== 'first') T.chapter('All done', a.title, a.id === 'keep' ? 'The tower is lit, and you could see it from the road' : a.id === 'wings' ? 'The realm is smaller from up there' : 'Five threads, and one needle'); };
    g.ui = { toast: (s) => this.toast(s), hp: () => this.hp(), bubble: (p, s, f) => this.bubble(p, s, f), pop: (k) => this.pop(k), fade: (v) => (this.$.veil.style.opacity = String(v)), ride: (k) => this.ride(k), map: (m, from) => this.map(m, from), needle: (dry) => this.hud.needle(dry), cast: () => this.hud.cast(), coins: () => this.coins(), banner: (t, s) => this.banner(t, s), learn: (t, s) => this.learn(t, s), shop: (f) => { this.stall.who = f; this.show('shop'); } };
    this.chart = new Chart(g, this.q('#chart canvas') as HTMLCanvasElement, this.q('#where'), this.q('#key')); this.chart.onPick = (id) => this.go(id);
    this.root.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest('button'); if (!t) { const s = e.target as HTMLElement; if (s.classList.contains('shade')) { if (s.classList.contains('over')) T.go(); else this.close(); } return; } audio.start(); this.press(t, e.shiftKey, e.detail === 0); });
    this.root.addEventListener('pointerdown', (e) => { const t = (e.target as HTMLElement).closest('.well[data-s]') as HTMLElement | null; if (!t) return; e.preventDefault(); const i = +t.dataset.s!; if (this.open !== 'pack') { this.select(i); return; } this.slotClick(i, e.button === 2, e.shiftKey); }); this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.dataset.p) { (this.prefs as any)[t.dataset.p] = +t.value; this.apply(); } const f = t.dataset.f; if (f === 'time') { g.time = +t.value % 1; } else if (f === 'blur') g.blur = +t.value; else if (f === 'view') g.viewT = +t.value; else if (f === 'pitch') g.pitch = +t.value; });
    // looking at a thing, by pointer or by keyboard, explains it
    const see = (e: Event) => { const t = (e.target as HTMLElement).closest?.('button') as HTMLElement | null; if (!t || !this.open) return; const D = t.dataset; if (this.open === 'pack') { if (D.r) this.pack.choose(+D.r); else if (D.tool) this.pack.look(D.tool); else if (D.s && !this.cur) { const k = inv.slots[+D.s]?.key; if (k || e.type === 'focusin') this.pack.look(k ?? null); } } else if (this.open === 'book') { if (D.st) this.stitches.choose(+D.st); else if (D.thr) this.stitches.thread(+D.thr); } }; this.root.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') see(e); }); this.root.addEventListener('focusin', see);
    addEventListener('pointermove', (e) => { this.$.cur.style.transform = `translate(${e.clientX - 28}px,${e.clientY - 28}px)`; });
    // touch
    const st = this.$.stick, knob = st.firstElementChild as HTMLElement; let id = -1; const mv = (e: PointerEvent) => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const l = Math.hypot(x, y); g.runLock = l > 1.05 && !!g.travel.ride; if (l > 1) { x /= l; y /= l; } g.stick.x = Math.abs(x) < 0.12 ? 0 : x; g.stick.z = Math.abs(y) < 0.12 ? 0 : -y; knob.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
    st.addEventListener('pointerdown', (e) => { id = e.pointerId; st.setPointerCapture(id); mv(e); e.preventDefault(); }); st.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); }); const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; g.stick.x = g.stick.z = 0; knob.style.transform = ''; }; st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    this.$.pads.addEventListener('pointerdown', (e) => { const t = (e.target as HTMLElement).closest('button'); if (!t) return; e.preventDefault(); const hold = (k: string) => { g.keys.add(k); const up = () => { g.keys.delete(k); removeEventListener('pointerup', up); }; addEventListener('pointerup', up); }, k = t.dataset.t; if (k === 'jump') hold('Space'); else if (k === 'sink') hold('Sink'); else if (k === 'ride') g.travel.toggle(); else if (k === 'whistle') { const T = g.travel; if (T.ride) T.toggle(); else T.whistle(T.last === 'horse' && T.own.dragon !== null && T.own.horse !== null && g.life.beasts.some((b) => b.kind === 'horse' && b.tame) ? 'dragon' : T.last); } else if (k === 'turn') { g.yawT += Math.PI / 2; audio.ui('tick'); } else { g.touchBuild = !g.touchBuild; t.textContent = g.touchBuild ? 'Build' : 'Dig'; t.classList.toggle('on', g.touchBuild); audio.ui('tick'); } });
  }
  /** everything a button can do */
  private press(t: HTMLElement, shift = false, keyed = false) {
    const g = this.g, D = t.dataset, a = D.a, sure = (f: () => void, ask: string) => { if (D.sure) { f(); return; } const was = t.textContent; D.sure = '1'; t.textContent = ask; t.classList.add('warn'); setTimeout(() => { delete D.sure; t.textContent = was; t.classList.remove('warn'); }, 3500); };
    if (a) {
      if (a !== 'play') audio.ui('tick'); if (a === 'close') this.close(); else if (a === 'chart') this.map('look'); else if (a === 'weave') g.magic.cast(); else if (a === 'zoomin') this.chart.zoom(1.5); else if (a === 'zoomout') this.chart.zoom(1 / 1.5); else if (a === 'me') this.chart.home(); else if (a === 'pack' || a === 'menu' || a === 'help' || a === 'book' || a === 'journal') this.show(a); else if (a === 'play') this.play(); else if (a === 'photo') this.photo(true); else if (a === 'unphoto') this.photo(false); else if (a === 'snap') this.snap(); else if (a === 'unprint') this.$.print.hidden = true; else if (a === 'next') this.talk.go(); else if (a === 'tidy') { this.pack.tidy(); audio.pickup(); } else if (a === 'pin') this.chart.point(); else if (a === 'qmap') { const q = this.journal.sel, at = g.story.goal(q); this.map('look'); if (at) this.chart.center(at[0], at[2]); } else if (a === 'title') { g.save(); location.reload(); }
      else if (a === 'wipe' || a === 'fresh') sure(() => { g.wipe(); this.wiped = true; location.reload(); }, 'Really lose everything?'); return;
    }
    if (D.tab) { this.turn(D.tab as Tab); return; } if (D.c) { this.pack.cat = D.c; audio.ui('tick'); this.pack.recipes(); return; } if (D.r) { const i = +D.r; if (t.classList.contains('on') || !this.touchy) { this.pack.choose(i); this.make(i, shift); } else this.pack.choose(i); return; } if (D.make) { this.make(+D.make, shift); return; }
    if (D.th) { g.magic.pick(+D.th); return; } if (D.go) { this.go(D.go); return; } if (D.st) { this.stitches.choose(+D.st); audio.ui('tick'); return; } if (D.thr) { this.stitches.thread(+D.thr); audio.ui('tick'); return; } if (D.lay) { const s = STITCHES[+D.lay]; if (g.magic.has(s)) { this.close(true); g.magic.load(s); } else audio.deny(); return; }
    if (D.o) { const o = JSON.parse(D.o) as Offer & { buy: boolean }; for (let i = 0; i < (shift ? 5 : 1); i++) if (o.buy) g.realm.buy(o); else g.realm.sell(o); this.stall.open(); return; }
    if (D.sub) { audio.ui('tick'); this.journal.sel = ''; this.journal.open(D.sub as Journal['sub']); return; } if (D.q || D.e) { audio.ui('tick'); this.journal.choose((D.q ?? D.e)!); return; } if (D.follow) { audio.thread(3); g.story.follow(D.follow); this.journal.open(); return; } if (D.sec) { audio.ui('tick'); this.settings.open(D.sec); return; }
    const seg = t.closest('.seg') as HTMLElement | null; if (seg) { (this.prefs as any)[seg.dataset.p!] = t.getAttribute('value'); audio.ui('tick'); this.apply(); return; } if (D.s && keyed && this.open === 'pack') this.slotClick(+D.s, false, shift);
  }
  private make(i: number, many: boolean) { for (let k = 0; k < (many ? 8 : 1); k++) if (!this.g.craft(RECIPES[i])) break; this.pack.recipes(); this.pack.rack(); again(this.q('#recipe'), 'made'); }

  /* ---------------------------------------------------------------- starting and stopping */
  ready() {
    const g = this.g, T = this.talk; g.story.ui = { line: (w, s) => T.line(w, s), ask: (w, s, o) => T.ask(w, s, o), hushed: () => T.hushed(), scene: (on) => T.scene(on), caption: (w, s) => T.caption(w, s), chapter: (k, t, s) => { this.bannerT = 0; this.learnT = 0; this.body.remove('learned'); this.$.banner.classList.remove('on'); this.$.learn.classList.remove('on'); T.chapter(k, t, s); }, panel: (e, n) => T.panel(e, n), bark: (w, l) => T.bark(w, l), timer: (l, s) => T.timer(l, s), tune: (s, a, m) => T.tune(s, a, m), found: (t, s, u) => T.found(t, s, u), quest: (d) => { this.quest(d ?? null); if (d) audio.quest(); } }; g.story.weave = hanging;
    this.body.remove('load'); this.body.add('title'); const l = document.getElementById('load'); if (l) { l.style.opacity = '0'; setTimeout(() => l.remove(), 900); } const had = this.g.hasSave(); this.q('#title [data-a=play]').textContent = had ? 'Carry on' : 'Begin'; this.q('[data-a=fresh]').hidden = !had; this.slots(); this.hp(); this.quest(null); this.coins(); this.hud.needle(); this.apply(); }
  touch() { if (!this.touchy) { this.touchy = true; this.g.touchy = true; this.body.add('touch'); this.quest(null); } }
  play() { const g = this.g; if (g.mode === 'play') return; audio.start(); audio.ui('open'); this.body.remove('title'); g.mode = 'play'; g.view = 40; g.yawT = Math.PI / 4; this.close(); (document.activeElement as HTMLElement)?.blur?.(); if (!g.hasSave()) void g.story.first.begin(); else { this.quest(null); if (g.realm.place === null) g.realm.update(1); } }

  /* ---------------------------------------------------------------- the book */
  show(w: Panel, sub?: string) {
    const g = this.g; if (g.story.busy || (g.mode === 'title' && w !== 'menu' && w !== 'help')) return; const was = this.open; if (was) this.close(true, true); this.open = w; g.paused = true; g.keys.clear(); g.mouse.l = g.mouse.r = false; this.body.add('panel'); const tome = this.q('#tome'); if (!was) audio.ui('open'); if (w === 'shop') { this.$.shop.hidden = false; this.stall.open(); this.legend(); return; }
    this.$.shell.hidden = false; if (!was) again(tome, 'in'); const tab: Tab = w === 'help' ? 'menu' : w === 'travel' ? 'chart' : w; tome.classList.toggle('plain', w === 'travel' || g.mode === 'title'); for (const [k] of TABS) { this.q('#' + k).hidden = k !== tab; const b = this.q(`[data-tab=${k}]`); b.classList.toggle('on', k === tab); b.setAttribute('aria-selected', String(k === tab)); }
    if (tab === 'pack') { this.slots(); this.pack.open(); } else if (tab === 'book') this.stitches.open(); else if (tab === 'journal') this.journal.open(sub as Journal['sub']); else if (tab === 'menu') { this.apply(); this.settings.open(w === 'help' ? 'keys' : this.settings.sub === 'keys' && w === 'menu' && !sub ? 'picture' : sub); } this.legend();
  }
  /** turn to another page */
  turn(t: Tab | 1 | -1) { if (!this.open || this.open === 'shop' || this.open === 'travel' || this.g.mode === 'title') return; const now = this.open === 'help' ? 'menu' : this.open; let k: Tab; if (typeof t === 'number') k = TABS[(TABS.findIndex((q) => q[0] === now) + t + TABS.length) % TABS.length][0]; else k = t; if (k === now) return; audio.ui('tick'); if (k === 'chart') this.map('look'); else this.show(k); }
  close(quiet = false, turning = false) { if (!this.open) return; if (this.cur) { this.g.inv.add(this.cur.key, this.cur.n); this.cur = null; this.cursor(); } (this.open === 'shop' ? this.$.shop : this.$.shell).hidden = true; this.open = ''; if (turning) return; this.body.remove('panel'); if (this.g.mode === 'play') this.g.paused = false; (document.activeElement as HTMLElement)?.blur?.(); if (!quiet) audio.ui('close'); }
  private legend() { const w = this.open, k = (l: [string, string][]) => l.map(([a, b]) => `<span>${a.split(' ').map(cap).join('')}${b}</span>`).join(''); const L: Record<string, [string, string][]> = { pack: [['W A S D', 'Look about'], ['Space', 'Make, or pick up'], ['Shift', 'Make several, or send to the belt']], chart: [['Drag', 'Move'], ['Wheel', 'Closer, further'], ['Click', 'Choose a place']], travel: [['Click', 'Choose where to go']], book: [['W A S D', 'Look about'], ['Space', 'Choose']], journal: [['W A S D', 'Look about'], ['Space', 'Choose']], menu: [['W A S D', 'Look about'], ['Space', 'Choose']], shop: [['Click', 'Buy or sell one'], ['Shift', 'Five at a time']] }; (w === 'shop' ? this.q('#shop footer') : this.q('#tome footer')).innerHTML = k([...(L[w === 'help' ? 'menu' : w] ?? []), ['Esc', w === 'shop' ? 'Good day' : 'Close']]); }
  /** walk about a page with the keys. True if the key was used */
  steer(c: string, shift: boolean): boolean {
    const box = this.open === 'shop' ? this.q('#shop') : this.q('#tome main'), dir = ({ KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[c]; const at = document.activeElement as HTMLElement | null, here = at && box.contains(at) ? at : null;
    if (!dir) { if ((c === 'Space' || c === 'Enter') && here) { if (here.tagName === 'BUTTON') this.press(here, shift, true); return true; } return c === 'Space'; } if (this.open === 'chart' || (this.open === 'travel' && dir[0])) { this.chart.pan(dir[0], dir[1]); return true; }
    if (here?.tagName === 'INPUT' && dir[0]) { const i = here as HTMLInputElement; i.value = String(+i.value + dir[0] * +i.step * 2); i.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    const all = [...box.querySelectorAll<HTMLElement>('button,input')].filter((e) => e.offsetParent !== null && !e.classList.contains('x')); if (!here) { const f = box.querySelector<HTMLElement>('.well,.li.on,.med.on,.rec') ?? all[0]; f?.focus({ preventScroll: false }); audio.ui('tick'); return true; }
    const r = here.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2; let best: HTMLElement | null = null, bd = 1e9; for (const e of all) { if (e === here) continue; const q = e.getBoundingClientRect(), dx = Math.max(q.x - r.right, r.x - q.right, 0) * Math.sign(q.x + q.width / 2 - cx) || (q.x + q.width / 2 - cx) * 0.02, dy = Math.max(q.y - r.bottom, r.y - q.bottom, 0) * Math.sign(q.y + q.height / 2 - cy) || (q.y + q.height / 2 - cy) * 0.02, along = dir[0] * (q.x + q.width / 2 - cx) + dir[1] * (q.y + q.height / 2 - cy), side = Math.abs(dir[0] ? dy : dx); if (along < 6) continue; const d = along + side * 3 + Math.abs(dir[0] ? q.y + q.height / 2 - cy : q.x + q.width / 2 - cx) * 0.4; if (d < bd) { bd = d; best = e; } } if (best) { best.focus({ preventScroll: false }); audio.ui('tick'); if (best.dataset.q || best.dataset.e || best.dataset.sec) this.press(best, false, true); } return true;
  }

  /* ---------------------------------------------------------------- travel and trade */
  map(mode: 'look' | 'gate' | 'balloon', from = '') { this.show(mode === 'look' ? 'chart' : 'travel'); if (!this.open) return; this.chart.open(mode, from); const l = mode === 'look' ? [] : this.chart.names(); this.q('#stops').innerHTML = mode === 'look' ? '' : `<li><h3>${mode === 'gate' ? "Through the needle's eye" : 'Where to?'}</h3><p>${mode === 'gate' ? 'You can step out of any eye you have already found.' : 'The aeronaut says the wind is fair for all of these.'}</p></li>` + l.map((s) => `<li><button class="li" data-go="${s.id}"><span><b>${s.name}</b><small>${s.sub}</small></span></button></li>`).join(''); }
  private go(id: string) { const m = this.chart.mode, f = this.chart.from; if (m === 'look') return; this.close(true); if (m === 'gate') this.g.realm.go(id); else this.g.travel.fly(f, id); }
  private ride(k: string) { this.body.toggle('riding', !!k); this.body.toggle('flying', k === 'dragon'); const P = (s: string) => this.$.pads.querySelector(`[data-t=${s}]`) as HTMLElement; P('ride').hidden = !!k; P('whistle').textContent = k ? 'Off' : 'Whistle'; P('sink').hidden = k !== 'dragon'; P('jump').textContent = k === 'dragon' ? 'Rise' : 'Hop'; }
  coins() { const n = this.g.realm?.coins ?? 0; for (const b of this.root.querySelectorAll('.purse b')) b.textContent = String(n); if (n !== this.purse && this.purse >= 0) { again(this.q('#purse'), 'beat'); this.coinT = 5; } this.purse = n; }

  /* ---------------------------------------------------------------- announcements */
  private banner(t: string, s: string) { if (this.body.contains('chaptered') || this.g.story.busy) return; const e = this.$.banner; e.querySelector('h2')!.textContent = t; e.querySelector('p')!.textContent = s; again(e, 'on'); this.bannerT = 4.2; }
  private learn(t: string, s: string) { const e = this.$.learn, th = THREADS.filter((q) => t.includes(q.name)); this.bannerT = 0; this.$.banner.classList.remove('on'); (e.firstElementChild as HTMLElement).innerHTML = th.length ? th.map((q) => SPOOL(q.css)).join('') : icon('star'); e.querySelector('h2')!.textContent = t; e.querySelector('p')!.textContent = s; again(e, 'on'); this.learnT = 5.5; this.body.add('learned'); }
  toast(s: string) { const now = performance.now(); if ((this.toastT.get(s) ?? -1e9) > now - 2600) return; this.toastT.set(s, now); const b = this.$.toasts, e = el<HTMLElement>(`<div class="toast"></div>`); e.textContent = s; b.append(e); while (b.childElementCount > 2) b.firstElementChild!.remove(); setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 300); }, 1900 + s.length * 28); }
  bubble(p: THREE.Vector3, s: string, id: Folk) { this.says.get(id)?.e.remove(); const e = el<HTMLElement>(`<div class="say"><span></span></div>`); e.firstElementChild!.textContent = s; this.root.prepend(e); this.says.set(id, { e, p, t: 3.2 + s.length * 0.035 }); }
  quest(done: { title: string } | null) { this.hud.quest(this.g.story.tracked, done, this.touchy); if (this.open === 'pack') this.pack.recipes(); void ARCS; }
  hp() { const c = this.q('#candles'); if (!c.childElementCount) c.innerHTML = CANDLE.repeat(6); [...c.children].forEach((e, i) => { const o = i >= this.g.hp; if (o && !e.classList.contains('out') && this.g.mode === 'play') again(e, 'snuff'); e.classList.toggle('out', o); }); c.classList.toggle('few', this.g.hp <= 2); c.setAttribute('aria-label', `Health ${this.g.hp} of 6`); }

  /* ---------------------------------------------------------------- the belt and the pack */
  select(i: number) { const v = this.g.inv; v.sel = (i + HOT) % HOT; audio.ui('tick'); this.slots(); this.heldT = 1.6; }
  private slotClick(i: number, right: boolean, shift: boolean) {
    const s = this.g.inv.slots, a = s[i]; audio.ui('tick');
    if (shift && a && !this.cur) { const r = i < HOT ? [HOT, SLOTS] : [0, HOT]; for (let j = r[0]; j < r[1]; j++) if (!s[j]) { s[j] = a; s[i] = null; break; } }
    else if (!this.cur) { if (a) { if (right && a.n > 1) { const h = a.n >> 1; this.cur = { key: a.key, n: h }; a.n -= h; } else { this.cur = a; s[i] = null; } } }
    else if (!a) { if (right && this.cur.n > 1) { s[i] = { key: this.cur.key, n: 1 }; this.cur.n--; } else { s[i] = this.cur; this.cur = null; } }
    else if (a.key === this.cur.key) { const m = Math.min(right ? 1 : 99, 99 - a.n, this.cur.n); a.n += m; this.cur.n -= m; if (!this.cur.n) this.cur = null; } else { s[i] = this.cur; this.cur = a; }
    this.cursor(); this.slots(); this.pack.recipes(); if (this.cur) this.pack.look(this.cur.key);
  }
  private cursor() { const c = this.$.cur; c.hidden = !this.cur; if (this.cur) c.innerHTML = `<img src="${this.g.icon(this.cur.key)}" alt=""><b>${this.cur.n > 1 ? this.cur.n : ''}</b>`; }
  slots() {
    const v = this.g.inv; for (const b of this.root.querySelectorAll<HTMLElement>('.well[data-s]')) { const i = +b.dataset.s!, s = v.slots[i], sig = s ? s.key + s.n : '', hot = !!b.closest('#belt'); if (hot) b.classList.toggle('on', i === v.sel); if (b.dataset.sig === sig) continue; b.dataset.sig = sig; b.setAttribute('aria-label', s ? `${ITEMS[s.key].name}, ${s.n}` : 'Empty'); b.innerHTML = (hot ? `<i>${i + 1}</i>` : '') + (s ? `<img src="${this.g.icon(s.key)}" alt="">${s.n > 1 ? `<b>${s.n}</b>` : ''}` : ''); }
    const h = this.q('#held'), s = v.held(); h.textContent = s ? ITEMS[s.key].name : '';
    // a tale that wants things brought keeps count by itself
    const t = this.g.story?.tracked; if (t?.kind === 'tale' && t.goal > 1 && this.g.mode === 'play') this.hud.quest(t, null, this.touchy);
  }
  pop(k: string) { if (ITEMS[k]) this.hud.pop(k); this.slots(); const i = this.g.inv.slots.findIndex((s) => s?.key === k), w = i >= 0 && i < HOT ? this.$.belt.querySelector(`[data-s="${i}"]`) : null; if (w) again(w, 'pop'); }
  recipes() { this.pack.recipes(); }

  /* ---------------------------------------------------------------- pictures */
  photo(on: boolean) { if (on && this.g.story.busy) return; if (on && this.open) this.close(true); const g = this.g; this.body.toggle('photo', on); g.paused = on; g.photo = on; g.mouse.l = g.mouse.r = false; if (on) { this.keep = [g.time, g.viewT, g.pitch]; const set = (k: string, v: number) => ((this.q(`[data-f=${k}]`) as HTMLInputElement).value = String(v)); set('time', g.time < 0.22 ? g.time + 1 : g.time); set('blur', g.blur); set('view', g.viewT); set('pitch', g.pitch); } else { [g.time, g.viewT, g.pitch] = this.keep; this.apply(); } }
  private keep = [0, 25, 0.62];
  /** saving files is handled by claude.ai when the game is hosted there, where plain downloads are blocked */
  private saver: { save(f: { filename: string; data: Blob }): Promise<unknown> } | null = null;
  private findSaver() { const c = (window as any).claude; c?.use?.('downloads').then((d: any) => (this.saver = d), () => {}); }
  snap() {
    const g = this.g; audio.shutter(); this.$.flash.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }); g.render(); const filename = 'thimblekeep.png';
    g.r.domElement.toBlob((data) => {
      if (!data) { this.toast('The picture could not be made'); return; }
      if (this.saver) { this.saver.save({ filename, data }).catch((e) => { if (e?.code !== 'declined') this.print(data); }); return; }
      if (window.top !== window) { this.print(data); return; }
      const a = document.createElement('a'), url = URL.createObjectURL(data); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    }, 'image/png');
  }
  /** where no download is possible, hand over the picture itself */
  private print(b: Blob) { const img = this.q('#print img') as HTMLImageElement; if (img.src) URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(b); this.$.print.hidden = false; }

  /* ---------------------------------------------------------------- settings, and every frame */
  apply() {
    const p = this.prefs, g = this.g; for (const s of this.root.querySelectorAll<HTMLElement>('.seg')) for (const b of s.querySelectorAll('button')) { const on = b.getAttribute('value') === String((p as any)[s.dataset.p!]); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } for (const i of this.root.querySelectorAll<HTMLInputElement>('input[data-p]')) { i.value = String((p as any)[i.dataset.p!]); i.style.setProperty('--v', `${((+i.value - +i.min) / (+i.max - +i.min)) * 100}%`); }
    this.body.toggle('calm', p.calm === '1'); document.documentElement.dataset.size = p.size; g.fx.s.amount = +p.fx; g.shaky = p.shake !== '0' && p.calm !== '1' ? 1 : 0; audio.volSfx = p.sfx; audio.volMus = p.mus; audio.setVolumes(); g.blur = p.blur; g.freeze = p.time !== 'flow'; if (p.time !== 'flow') g.time = HOLD[p.time]; this.onQuality(); try { localStorage.setItem('thimblekeep.prefs', JSON.stringify(p)); } catch { /* ignore */ }
  }
  private padT = 0;
  /** only offer what can be done here */
  private pads() { const T = this.g.travel, P = this.$.pads, on = (k: string, v: boolean) => ((P.querySelector(`[data-t=${k}]`) as HTMLElement).hidden = !v), r = !!T.ride; on('ride', !r && !!T.within); on('whistle', r || T.own.horse !== null || T.own.dragon !== null); on('sink', T.flying); }
  frame(dt: number) {
    const g = this.g; if (this.touchy && (this.padT -= dt) < 0) { this.padT = 0.25; this.pads(); } this.heldT -= dt; this.q('#held').classList.toggle('show', this.heldT > 0); if (this.coinT > 0 && (this.coinT -= dt) <= 0) this.q('#purse').classList.remove('beat');
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.$.banner.classList.remove('on'); if (this.learnT > 0 && (this.learnT -= dt) <= 0) { this.$.learn.classList.remove('on'); this.body.remove('learned'); } if (this.open === 'chart' || this.open === 'travel') this.chart.draw(g.now); this.body.toggle('talking', g.story.busy); this.talk.frame(dt); this.hud.frame(dt, !this.open && g.mode === 'play' && !g.photo && !g.story.busy, this.prefs.hush !== '0');
    for (const [f, s] of this.says) { s.t -= dt; s.p.set(f.b.x, f.b.vis + 1.62 * (f.f.look.scale ?? 1), f.b.z); this.v.copy(s.p).project(g.cam); s.e.style.transform = `translate(${((this.v.x + 1) / 2) * innerWidth - s.e.offsetWidth / 2}px,${((1 - this.v.y) / 2) * innerHeight - s.e.offsetHeight - 10}px)`; if (s.t < 0.35) s.e.style.opacity = '0'; if (s.t < 0) { s.e.remove(); this.says.delete(f); } }
  }
}
