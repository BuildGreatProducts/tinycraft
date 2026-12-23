import * as THREE from 'three';
import './style.css';
import { Game } from '../game/game';
import { HOT, ITEMS, RECIPES, SLOTS, Stack, TOOLS } from '../game/items';
import { ERRANDS, Errand } from '../game/errands';
import { audio } from '../audio/audio';

const el = <T extends HTMLElement>(h: string) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild as T; };
const CANDLE = `<svg viewBox="0 0 15 34"><path d="M2.5 16.5q5 2.6 10 0V32q-5 2.4-10 0z" fill="#efe2c4"/><path d="M2.5 16.5q5 2.6 10 0V21q-1.4 3-2.4 0-2 2-3.2-.4-1.800 3.6-4.400 0z" fill="#fffaea"/><path d="M7.500 17v-4" stroke="#33271c" stroke-width="1.300"/><g class="f"><path d="M7.500 1c3 5 4 7 4 9a4 4 0 0 1-8 0c0-2 1-4 4-9z" fill="#ff9a2e"/><path d="M7.500 6c1.600 2.500 2 3.600 2 4.700a2 2 0 0 1-4 0c0-1.100.4-2.200 2-4.700z" fill="#fff0b0"/></g></svg>`;

export interface Prefs { quality: 'auto' | 'low' | 'medium' | 'high'; sfx: number; mus: number; blur: number; time: 'flow' | 'morning' | 'noon' | 'dusk' | 'night' }
export const HOLD = { morning: 0.33, noon: 0.5, dusk: 0.732, night: 0.94 };

export class UI {
  root = document.getElementById('ui')!; body = document.body.classList; open: '' | 'pack' | 'menu' | 'help' = ''; cat = 'all'; cur: Stack | null = null; prefs: Prefs; onQuality: () => void = () => {};
  private says = new Map<number, { e: HTMLElement; p: THREE.Vector3; t: number }>(); private heldT = 0; private $: Record<string, HTMLElement> = {}; private v = new THREE.Vector3(); private toastT = new Map<string, number>(); private touchy = false;
  constructor(public g: Game) {
    let p: Partial<Prefs> = {}; try { p = JSON.parse(localStorage.getItem('thimblekeep.prefs') ?? '{}'); } catch { /* storage may be unavailable */ } this.prefs = { quality: 'auto', sfx: 0.9, mus: 0.55, blur: 0.85, time: 'flow', ...p };
    const add = (id: string, h: string) => { const e = el(h); this.root.append(e); this.$[id] = e; return e; };
    add('tagw', `<div id="tagw" class="play"><div id="tag" aria-live="polite"><h2></h2><p></p><div class="c"></div><div id="compass" title="Points to where you need to go"></div></div></div>`);
    add('corner', `<div id="corner" class="play"><button class="tool" data-a="pack">Pack</button><button class="tool" data-a="photo">Photo</button><button class="tool" data-a="menu">Menu</button></div>`);
    add('toasts', `<div id="toasts"></div>`); add('belt', `<div id="belt" class="play"><div id="row"><div id="candles" role="img" aria-label="Health"></div><div id="held"></div></div><div class="case"><div class="wells"></div></div></div>`);
    add('stick', `<div id="stick" class="touch"><i></i></div>`); add('pads', `<div id="pads" class="touch"><button class="pad" style="right:0;bottom:0" data-t="jump">Hop</button><button class="pad" style="right:78px;bottom:22px" data-t="build">Dig</button><button class="pad" style="right:14px;bottom:78px;width:54px;height:54px" data-t="turn">Turn</button></div>`);
    add('veil', `<div id="veil"></div>`);
    add('pack', `<div class="shade" hidden><div id="pack"><section class="case" id="bag"><h3>Pack</h3><div class="wells"></div><div class="wells"></div><div id="rack"></div></section><section class="case" id="make"><h3>Make</h3><div id="cats"></div><div id="recs"></div></section></div></div>`);
    add('menu', `<div class="shade" hidden><div class="case sheet"><h3>Menu</h3><div class="r"><span>Detail</span><div class="seg" data-p="quality"><button value="auto">Auto</button><button value="low">Low</button><button value="medium">Medium</button><button value="high">High</button></div></div><div class="r"><span>Time of day</span><div class="seg" data-p="time"><button value="flow">Passes</button><button value="morning">Dawn</button><button value="noon">Noon</button><button value="dusk">Dusk</button><button value="night">Night</button></div></div><div class="r"><label for="s1">Lens blur</label><input id="s1" type="range" min="0" max="1.6" step="0.05" data-p="blur"></div><div class="r"><label for="s2">Sounds</label><input id="s2" type="range" min="0" max="1" step="0.05" data-p="sfx"></div><div class="r"><label for="s3">Music box</label><input id="s3" type="range" min="0" max="1" step="0.05" data-p="mus"></div><div class="acts"><button class="btn" data-a="close">Back to the keep</button><button class="btn dim" data-a="help">Controls</button><button class="btn dim" data-a="wipe">Start over</button><claude-share></claude-share></div></div></div>`);
    add('help', `<div class="shade" hidden><div class="case sheet"><h3>Controls</h3><dl class="keys fingers"><dt>Round stick</dt><dd>Walk</dd><dt>Hold</dt><dd>Dig what you press on. Tap people and animals</dd><dt>Dig / Build</dt><dd>Switch, then tap to place what you hold</dd><dt>Hop</dt><dd>Jump, or swim up</dd><dt>Two fingers</dt><dd>Pinch to lean in or out, drag to turn</dd><dt>Belt</dt><dd>Tap a slot to hold it</dd></dl><dl class="keys mouse"><dt>W A S D</dt><dd>Walk (hold Shift to run)</dd><dt>Space</dt><dd>Jump, or swim up</dd><dt>Left mouse</dt><dd>Hold to dig. Click people and animals</dd><dt>Right mouse, F</dt><dd>Place what you hold, or eat it</dd><dt>1 to 9</dt><dd>Choose from your belt</dd><dt>E</dt><dd>Pack and crafting</dd><dt>Q, R</dt><dd>Turn the view</dd><dt>Wheel</dt><dd>Lean in or out</dd><dt>P</dt><dd>Photo mode</dd><dt>Esc</dt><dd>Menu</dd></dl><div class="acts"><button class="btn" data-a="close">Got it</button></div></div></div>`);
    add('cur', `<div id="cur" hidden></div>`); add('tip', `<div id="tip" hidden></div>`);
    add('title', `<div id="title"><h1>Thimblekeep</h1><p>A whole castle small enough to sit on your desk. Dig it, build on it, and relight the beacon on its tallest tower.</p><div class="acts"><button class="btn" data-a="play"></button><button class="btn dim" data-a="help">Controls</button></div></div>`);
    add('photo', `<div id="photo" class="case"><label>Time of day<input type="range" min="0.24" max="1.2" step="0.004" data-f="time"></label><label>Lens blur<input type="range" min="0" max="2" step="0.02" data-f="blur"></label><label>Distance<input type="range" min="7" max="60" step="0.2" data-f="view"></label><label>Angle<input type="range" min="0.16" max="1.35" step="0.01" data-f="pitch"></label><button class="btn" data-a="snap">Save picture</button><button class="btn dim" data-a="unphoto">Done</button></div>`); add('flash', `<div id="flash"></div>`);
    add('print', `<div class="shade" id="print" hidden><figure><img alt="Your picture of the keep"><figcaption>${matchMedia('(pointer:coarse)').matches ? 'Press and hold' : 'Right click'} the picture to save it</figcaption><button class="btn" data-a="unprint">Done</button></figure></div>`); this.findSaver();
    this.build(); this.wire();
  }
  private q(s: string) { return this.root.querySelector(s) as HTMLElement; }
  private build() {
    const mk = (box: Element, from: number, to: number, keys: boolean) => { for (let i = from; i < to; i++) { const b = el<HTMLButtonElement>(`<button class="well" data-s="${i}" tabindex="${keys ? 0 : -1}">${keys ? `<i>${i + 1}</i>` : ''}</button>`); box.append(b); } };
    mk(this.$.belt.querySelector('.wells')!, 0, HOT, true); const w = this.$.pack.querySelectorAll('.wells'); mk(w[0], HOT, SLOTS, false); mk(w[1], 0, HOT, false);
    this.q('#cats').innerHTML = [['all', 'All'], ['tools', 'Tools'], ['build', 'Building'], ['home', 'Home']].map(([k, n]) => `<button data-c="${k}">${n}</button>`).join('');
  }
  private wire() {
    const g = this.g; const inv = g.inv; inv.onChange = () => this.slots(); g.errands.onChange = (d) => this.quest(d); g.ui = { toast: (s) => this.toast(s), hp: () => this.hp(), bubble: (p, s, id) => this.bubble(p, s, id), quest: () => {}, pop: (k) => this.pop(k), fade: (v) => (this.$.veil.style.opacity = String(v)) };
    this.root.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('button'); if (!t) { if ((e.target as HTMLElement).classList.contains('shade')) this.close(); return; } audio.start(); const a = t.dataset.a;
      if (a) { if (a !== 'play') audio.ui('tick'); if (a === 'close') this.close(); else if (a === 'pack' || a === 'menu' || a === 'help') this.show(a); else if (a === 'play') this.play(); else if (a === 'photo') this.photo(true); else if (a === 'unphoto') this.photo(false); else if (a === 'snap') this.snap(); else if (a === 'unprint') this.$.print.hidden = true; else if (a === 'wipe') { if (t.dataset.sure) { g.wipe(); this.wiped = true; location.reload(); } else { t.dataset.sure = '1'; t.textContent = 'Lose everything?'; setTimeout(() => { delete t.dataset.sure; t.textContent = 'Start over'; }, 3500); } } return; }
      if (t.dataset.c) { this.cat = t.dataset.c; audio.ui('tick'); this.recipes(); return; } if (t.dataset.r) { const n = e.shiftKey ? 8 : 1; for (let i = 0; i < n; i++) if (!g.craft(RECIPES[+t.dataset.r])) break; this.recipes(); return; }
      const seg = t.closest('.seg') as HTMLElement | null; if (seg) { (this.prefs as any)[seg.dataset.p!] = t.getAttribute('value'); audio.ui('tick'); this.apply(); }
    });
    this.root.addEventListener('pointerdown', (e) => { const t = (e.target as HTMLElement).closest('.well') as HTMLElement | null; if (!t?.dataset.s) return; e.preventDefault(); const i = +t.dataset.s; if (this.open !== 'pack') { this.select(i); return; } this.slotClick(i, e.button === 2, e.shiftKey); });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.dataset.p) { (this.prefs as any)[t.dataset.p] = +t.value; this.apply(); } const f = t.dataset.f; if (f === 'time') { g.time = +t.value % 1; } else if (f === 'blur') g.pipe.aperture = g.pipe.tilt = +t.value; else if (f === 'view') g.viewT = +t.value; else if (f === 'pitch') g.pitch = +t.value; });
    addEventListener('pointermove', (e) => { const c = this.$.cur; c.style.transform = `translate(${e.clientX - 28}px,${e.clientY - 28}px)`; const t = (e.target as HTMLElement).closest?.('[data-s],[data-k]') as HTMLElement | null, tip = this.$.tip; const k = this.open === 'pack' && e.pointerType === 'mouse' && t && !this.cur ? t.dataset.k ?? inv.slots[+t.dataset.s!]?.key : null; if (k) { const it = ITEMS[k]; tip.innerHTML = `<strong>${it.name}</strong>${it.hint ? `<span>${it.hint}</span>` : ''}`; tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - w - 8)}px,${Math.min(e.clientY + 18, innerHeight - h - 8)}px)`; } else tip.hidden = true; });
    // touch pads
    const st = this.$.stick, knob = st.firstElementChild as HTMLElement; let id = -1; const mv = (e: PointerEvent) => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } g.stick.x = Math.abs(x) < 0.12 ? 0 : x; g.stick.z = Math.abs(y) < 0.12 ? 0 : -y; knob.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
    st.addEventListener('pointerdown', (e) => { id = e.pointerId; st.setPointerCapture(id); mv(e); e.preventDefault(); }); st.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); }); const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; g.stick.x = g.stick.z = 0; knob.style.transform = ''; }; st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
    this.$.pads.addEventListener('pointerdown', (e) => { const t = (e.target as HTMLElement).closest('button'); if (!t) return; e.preventDefault(); if (t.dataset.t === 'jump') { g.keys.add('Space'); const up = () => { g.keys.delete('Space'); removeEventListener('pointerup', up); }; addEventListener('pointerup', up); } else if (t.dataset.t === 'turn') { g.yawT += Math.PI / 2; audio.ui('tick'); } else { g.touchBuild = !g.touchBuild; t.textContent = g.touchBuild ? 'Build' : 'Dig'; t.classList.toggle('on', g.touchBuild); audio.ui('tick'); } });
  }
  wiped = false;
  ready() { this.body.remove('load'); this.body.add('title'); const l = document.getElementById('load')!; l.style.opacity = '0'; setTimeout(() => l.remove(), 900); this.q('[data-a=play]').textContent = this.g.hasSave() ? 'Carry on' : 'Step inside'; this.slots(); this.hp(); this.quest(null); this.apply(); }
  touch() { if (!this.touchy) { this.touchy = true; this.body.add('touch'); this.quest(null); } }
  play() { audio.start(); audio.ui('open'); this.body.remove('title'); this.g.mode = 'play'; this.g.view = 40; this.g.yawT = Math.PI / 4; this.close(); const first = !this.g.hasSave(); if (first) setTimeout(() => this.toast(this.touchy ? 'Drag the ring to walk' : 'W A S D to walk. Hold the left button to dig'), 900); (document.activeElement as HTMLElement)?.blur?.(); }
  show(w: 'pack' | 'menu' | 'help') { if (this.open) this.close(true); this.open = w; this.g.paused = true; this.g.keys.clear(); this.g.mouse.l = this.g.mouse.r = false; this.$[w].hidden = false; audio.ui('open'); if (w === 'pack') { this.slots(); this.recipes(); } if (w === 'menu') this.apply(); }
  close(quiet = false) { if (!this.open) return; if (this.cur) { this.g.inv.add(this.cur.key, this.cur.n); this.cur = null; this.cursor(); } this.$[this.open].hidden = true; this.$.tip.hidden = true; this.open = ''; this.g.paused = false; if (!quiet) audio.ui('close'); }
  photo(on: boolean) { if (on && this.open) this.close(true); const g = this.g; this.body.toggle('photo', on); g.paused = on; g.photo = on; g.mouse.l = g.mouse.r = false; if (on) { this.keep = [g.time, g.viewT, g.pitch]; const set = (k: string, v: number) => ((this.q(`[data-f=${k}]`) as HTMLInputElement).value = String(v)); set('time', g.time < 0.22 ? g.time + 1 : g.time); set('blur', g.pipe.aperture); set('view', g.viewT); set('pitch', g.pitch); } else { [g.time, g.viewT, g.pitch] = this.keep; this.apply(); } }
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
  select(i: number) { const v = this.g.inv; v.sel = (i + HOT) % HOT; audio.ui('tick'); this.slots(); this.heldT = 1.6; }
  private slotClick(i: number, right: boolean, shift: boolean) {
    const s = this.g.inv.slots, a = s[i]; audio.ui('tick');
    if (shift && a && !this.cur) { const r = i < HOT ? [HOT, SLOTS] : [0, HOT]; for (let j = r[0]; j < r[1]; j++) if (!s[j]) { s[j] = a; s[i] = null; break; } }
    else if (!this.cur) { if (a) { if (right && a.n > 1) { const h = a.n >> 1; this.cur = { key: a.key, n: h }; a.n -= h; } else { this.cur = a; s[i] = null; } } }
    else if (!a) { if (right && this.cur.n > 1) { s[i] = { key: this.cur.key, n: 1 }; this.cur.n--; } else { s[i] = this.cur; this.cur = null; } }
    else if (a.key === this.cur.key) { const m = Math.min(right ? 1 : 99, 99 - a.n, this.cur.n); a.n += m; this.cur.n -= m; if (!this.cur.n) this.cur = null; } else { s[i] = this.cur; this.cur = a; }
    this.cursor(); this.slots(); this.recipes();
  }
  private cursor() { const c = this.$.cur; c.hidden = !this.cur; if (this.cur) c.innerHTML = `<img src="${this.g.icon(this.cur.key)}" alt=""><b>${this.cur.n > 1 ? this.cur.n : ''}</b>`; }
  slots() {
    const v = this.g.inv; for (const b of this.root.querySelectorAll<HTMLElement>('.well[data-s]')) { const i = +b.dataset.s!, s = v.slots[i], sig = s ? s.key + s.n : ''; const hot = !!b.closest('#belt'); if (hot) b.classList.toggle('on', i === v.sel); if (b.dataset.sig === sig) continue; b.dataset.sig = sig; b.setAttribute('aria-label', s ? `${ITEMS[s.key].name}, ${s.n}` : 'Empty'); b.innerHTML = (hot ? `<i>${i + 1}</i>` : '') + (s ? `<img src="${this.g.icon(s.key)}" alt="">${s.n > 1 ? `<b>${s.n}</b>` : ''}` : ''); }
    const r = this.q('#rack'), sig = [...v.tools].join(); if (r.dataset.sig !== sig || !r.innerHTML) { r.dataset.sig = sig; r.innerHTML = v.tools.size ? [...v.tools].map((k) => `<div class="well" data-k="${k}"><img src="${this.g.icon(k)}" alt="${TOOLS[k].name}"></div>`).join('') : '<em>Tools you make hang here. You always use the right one.</em>'; }
    const h = this.$.belt.querySelector('#held')!, s = v.held(); h.textContent = s ? ITEMS[s.key].name : '';
  }
  recipes() {
    if (this.open !== 'pack') return; const v = this.g.inv, bench = this.g.nearBench(); for (const b of this.root.querySelectorAll<HTMLElement>('#cats button')) b.classList.toggle('on', b.dataset.c === this.cat);
    const list = RECIPES.map((r, i) => ({ r, i, ok: v.can(r) && (!r.bench || bench) && !(TOOLS[r.out] && v.tools.has(r.out)) })).filter((o) => (this.cat === 'all' || o.r.cat === this.cat) && !(TOOLS[o.r.out] && v.tools.has(o.r.out))); const goal = ({ plank: 'plank', pick: 'pick1', light: 'lantern', pick2: 'pick2', beacon: 'beacon' } as Record<string, string>)[this.g.errands.cur.id]; list.sort((a, b) => +(b.r.out === goal) - +(a.r.out === goal) || +b.ok - +a.ok);
    const box = this.q('#recs'), y = box.scrollTop; box.innerHTML = list.map(({ r, i, ok }) => `<button class="rec${ok ? ' ok' : ''}" data-r="${i}" data-k="${r.out}"${ok ? '' : ' aria-disabled="true"'}><img src="${this.g.icon(r.out)}" alt=""><span><strong>${ITEMS[r.out].name}</strong><small>${r.need.map(([k, n]) => `<span class="${v.count(k) >= n ? '' : 'no'}">${ITEMS[k].name} ${Math.min(v.count(k), 99)}/${n}</span>`).join('')}${r.bench && !bench ? '<span class="no">Needs a workbench nearby</span>' : ''}</small></span><span class="q">${r.n > 1 ? '×' + r.n : ''}</span></button>`).join(''); box.scrollTop = y;
  }
  hp() { const c = this.q('#candles'); if (!c.childElementCount) c.innerHTML = CANDLE.repeat(6); [...c.children].forEach((e, i) => e.classList.toggle('out', i >= this.g.hp)); c.setAttribute('aria-label', `Health ${this.g.hp} of 6`); }
  quest(done: Errand | null) {
    const e = this.g.errands, c = e.cur, t = this.$.tagw; t.querySelector('h2')!.textContent = c.title; t.querySelector('p')!.textContent = (this.touchy && c.touch) || c.how; const last = e.i >= ERRANDS.length - 1; (t.querySelector('.c') as HTMLElement).innerHTML = last ? '' : c.goal > 8 ? `<div class="bar"><i style="width:${(e.n / c.goal) * 100}%"></i></div>` : c.goal > 1 ? `<div class="n">${Array.from({ length: c.goal }, (_, i) => `<span class="${i < e.n ? 'd' : ''}"></span>`).join('')}</div>` : '';
    if (done) { t.classList.remove('done'); void t.offsetWidth; t.classList.add('done'); audio.quest(); this.toast(`${done.title}: done`); this.recipes(); this.g.save(); }
  }
  toast(s: string) { const now = performance.now(); if ((this.toastT.get(s) ?? -1e9) > now - 2600) return; this.toastT.set(s, now); const b = this.$.toasts, e = el(`<div class="toast"></div>`); e.textContent = s; b.append(e); while (b.childElementCount > 2) b.firstElementChild!.remove(); setTimeout(() => { e.style.opacity = '0'; setTimeout(() => e.remove(), 400); }, 2600); }
  bubble(p: THREE.Vector3, s: string, id: number) { this.says.get(id)?.e.remove(); const e = el(`<div class="say"><span></span></div>`); e.firstElementChild!.textContent = s; this.root.prepend(e); this.says.set(id, { e, p, t: 4.6 }); }
  pop(k: string) { this.slots(); const i = this.g.inv.slots.findIndex((s) => s?.key === k); const w = i >= 0 && i < HOT ? this.$.belt.querySelector(`[data-s="${i}"]`) : null; if (w) { w.classList.remove('pop'); void (w as HTMLElement).offsetWidth; w.classList.add('pop'); } }
  apply() {
    const p = this.prefs, g = this.g; for (const s of this.root.querySelectorAll<HTMLElement>('.seg')) for (const b of s.querySelectorAll('button')) { const on = b.getAttribute('value') === (p as any)[s.dataset.p!]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } for (const i of this.root.querySelectorAll<HTMLInputElement>('input[data-p]')) i.value = String((p as any)[i.dataset.p!]);
    audio.volSfx = p.sfx; audio.volMus = p.mus; audio.setVolumes(); g.pipe.aperture = g.pipe.tilt = p.blur; g.freeze = p.time !== 'flow'; if (p.time !== 'flow') g.time = HOLD[p.time]; this.onQuality(); try { localStorage.setItem('thimblekeep.prefs', JSON.stringify(p)); } catch { /* ignore */ }
  }
  frame(dt: number) {
    this.heldT -= dt; this.q('#held').classList.toggle('show', this.heldT > 0); const g = this.g;
    const w = g.goal(); const c = this.q('#compass'); c.hidden = !w; if (w) { this.v.set(w[0], g.pb.y + 1, w[2]).project(g.cam); const x = this.v.x; const y = this.v.y; this.v.set(g.pb.x, g.pb.y + 1, g.pb.z).project(g.cam); c.style.setProperty('--a', `${(Math.atan2((x - this.v.x) * g.cam.aspect, y - this.v.y) * 180) / Math.PI}deg`); }
    for (const [id, s] of this.says) { s.t -= dt; const f = g.folk[id]; if (f) s.p.set(f.b.x, f.b.vis + 1.62 * (f.f.look.scale ?? 1), f.b.z); this.v.copy(s.p).project(g.cam); s.e.style.transform = `translate(${((this.v.x + 1) / 2) * innerWidth - s.e.offsetWidth / 2}px,${((1 - this.v.y) / 2) * innerHeight - s.e.offsetHeight - 10}px)`; if (s.t < 0.35) s.e.style.opacity = '0'; if (s.t < 0) { s.e.remove(); this.says.delete(id); } }
  }
}
