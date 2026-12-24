import * as THREE from 'three';
import type { Game } from '../game/game';
import type { Quest } from '../story/story';
import { ITEMS } from '../game/items';
import { STITCHES, THREADS, stitchOf } from '../game/magic';
import { audio } from '../audio/audio';
import { SPOOL, again, cap, el } from './dom';
import { icon } from './icons';

export const KIND: Record<string, string> = { first: 'needle', arc: 'map', echo: 'thread', tale: 'talk' };
const NEEDLE = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3L37 40a5 5 0 0 1-10 0Z" fill="#fbf3dc" stroke="#121524" stroke-width="2"/><path d="M32 3L37 40a5 5 0 0 1-5 5Z" fill="#cbb98c"/><ellipse cx="32" cy="38.500" rx="1.500" ry="3.500" fill="#121524"/><path d="M32 40C22 46 42 51 32 61" fill="none" stroke="#f0bf5c" stroke-width="3" stroke-linecap="round"/></svg>`;
/** What is on the screen while playing: as little as will do, and all of it out of the way of the world. */
export class Hud {
  private $: Record<string, HTMLElement> = {}; private v = new THREE.Vector3(); private sig = ''; private fresh = 0; private pops = new Map<string, { e: HTMLElement; n: number; t: number }>(); private signs = new Map<string, HTMLElement>(); private wayA = 0; private charge = -1; private pid = ''; private held = 0; private low = 0;
  constructor(private g: Game, private root: HTMLElement) {
    const add = (id: string, h: string) => { const e = el<HTMLElement>(h); root.append(e); this.$[id] = e; return e; };
    add('tag', `<button id="tag" class="hud" data-a="journal" aria-label="What you are doing. Opens the journal"><span class="ico"></span><span class="tx"><strong></strong><span class="how" aria-live="polite"></span><span class="pips"></span></span></button>`);
    add('way', `<div id="way" class="hud" aria-hidden="true" hidden><div class="n">${NEEDLE}</div><b></b></div>`); add('goal', `<div id="goal" class="hud" aria-hidden="true" hidden>${icon('needle')}</div>`);
    add('prompt', `<button id="prompt" class="hud" tabindex="-1" hidden>${cap('E')}<span class="g"></span><span class="l"></span></button>`); add('signs', `<div id="signs" class="hud" aria-hidden="true"></div>`); add('feed', `<div id="feed" class="hud" aria-live="polite"></div>`);
    add('hoop', `<div id="hoop" class="hud" hidden><div class="dial"><button class="hoop" data-a="weave" aria-label="Weave the stitch"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="45"/><circle class="fg" cx="50" cy="50" r="45" pathLength="100"/></svg><span class="cloth"></span></button><kbd>G</kbd></div><div class="side"><b id="stitch"></b><div id="spools">${THREADS.map((t, i) => `<button data-th="${i}" title="${t.name}" style="--c:${t.css}">${SPOOL(t.css)}${cap(t.key)}</button>`).join('')}</div></div></div>`);
    // the label often floats over the very thing one wants to dig: a short press uses it, a long one goes through to the world behind
    const P = this.$.prompt, M = this.g.mouse, at = (e: PointerEvent) => { M.x = e.clientX; M.y = e.clientY; M.on = true; };
    P.addEventListener('pointerdown', (e) => { e.preventDefault(); at(e); if (e.button === 2) this.through(true); else if (!e.button) { this.press = 0.2; this.pressR = this.g.touchBuild && e.pointerType === 'touch'; } }); P.addEventListener('pointermove', at); P.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointerup', () => { P.classList.remove('aside'); if (this.press > 0) { this.press = 0; this.use(); } }); addEventListener('pointercancel', () => { P.classList.remove('aside'); this.press = 0; });
  }
  private press = 0; private pressR = false;
  private through(right: boolean) { this.press = 0; this.$.prompt.classList.add('aside'); if (right) { this.g.mouse.r = true; this.g.placeCd = 0; } else this.g.mouse.l = true; }
  use() { const p = this.g.prompts.cur; if (!p) return false; again(this.$.prompt, 'hit'); p.use(); return true; }

  /* what to do */
  quest(q: Quest | null, done: { title: string } | null, touchy: boolean) {
    const T = this.$.tag; T.hidden = !q; if (!q) return; const how = (touchy && q.touch) || q.how, sig = q.id + q.title + how; const put = () => { T.dataset.kind = q.kind; T.querySelector('.ico')!.innerHTML = icon(KIND[q.kind]); T.querySelector('strong')!.textContent = q.title; T.querySelector('.how')!.textContent = how; };
    const pips = () => (T.querySelector('.pips')!.innerHTML = q.goal <= 1 ? '' : q.goal <= 8 ? Array.from({ length: q.goal }, (_, i) => `<i class="${i < q.n ? 'd' : ''}"></i>`).join('') : `<span class="line"><i style="width:${(q.n / q.goal) * 100}%"></i></span>`); if (sig === this.sig) { pips(); if (done) again(T, 'tick'); return; } this.sig = sig; this.fresh = 9; T.classList.add('fresh');
    if (done) { again(T, 'tick'); T.querySelector('strong')!.textContent = done.title; T.querySelector('.ico')!.innerHTML = icon('tick'); T.querySelector('.pips')!.innerHTML = ''; T.querySelector('.how')!.textContent = 'Done'; this.g.after(1.15, () => { T.classList.remove('tick'); put(); pips(); again(T, 'new'); }); } else { put(); pips(); again(T, 'new'); }
  }
  /* what is on the needle */
  needle(dry = false) {
    const M = this.g.magic, e = this.$.hoop; if (!M) return; if (e.hidden && M.known) again(e, 'in'); e.hidden = !M.known; document.body.classList.toggle('woven', !!M.known); for (const b of e.querySelectorAll<HTMLElement>('[data-th]')) { const i = +b.dataset.th!; b.hidden = !M.lv[i]; b.classList.toggle('on', M.needle.includes(i)); b.classList.toggle('two', M.needle.length === 2 && M.needle[0] === i && M.needle[1] === i); b.setAttribute('aria-label', THREADS[i].name); }
    const [a, b] = M.needle, s = a !== undefined && b !== undefined ? stitchOf(a, b) : null, C = e.querySelector('.cloth') as HTMLElement; e.style.setProperty('--a', a === undefined ? '#8f8a9c' : THREADS[a].css); e.style.setProperty('--b', a === undefined ? '#8f8a9c' : THREADS[b ?? a].css); C.innerHTML = s ? icon(s.name, 'big') : a !== undefined ? icon(THREADS[a].name, 'half') : ''; e.classList.toggle('ready', !!s); e.classList.toggle('hum', M.humming); this.g && (e.querySelector('#stitch')!.textContent = s ? s.name : a !== undefined ? `${THREADS[a].name} and…` : ''); if (s) again(C, 'in'); if (dry) again(e, 'dry');
  }
  cast() { again(this.$.hoop, 'cast'); }
  /* what went into the pack */
  pop(k: string, n = 1) { const o = this.pops.get(k); if (o) { o.n += n; o.t = 3; o.e.querySelector('b')!.textContent = `+${o.n}`; again(o.e, 'bump'); return; } const e = el<HTMLElement>(`<div class="got"><img src="${this.g.icon(k)}" alt=""><b>+${n}</b><span>${ITEMS[k].name}</span></div>`); this.$.feed.prepend(e); while (this.$.feed.childElementCount > 5) { const l = this.$.feed.lastElementChild!; for (const [q, v] of this.pops) if (v.e === l) this.pops.delete(q); l.remove(); } this.pops.set(k, { e, n, t: 3 }); }

  private at(x: number, y: number, z: number): [number, number, boolean] { this.v.set(x, y, z).project(this.g.cam); return [((this.v.x + 1) / 2) * innerWidth, ((1 - this.v.y) / 2) * innerHeight, this.v.z < 1]; }
  frame(dt: number, show: boolean, hints: boolean) {
    if (this.press > 0 && (this.press -= dt) <= 0) this.through(this.pressR);
    const g = this.g, p = g.pb; if (this.fresh > 0 && (this.fresh -= dt) <= 0 && g.story.open && hints) this.$.tag.classList.remove('fresh'); if (!g.story.open && !this.$.tag.classList.contains('fresh')) this.$.tag.classList.add('fresh');
    for (const [k, v] of this.pops) if ((v.t -= dt) < 0) { v.e.classList.add('out'); const e = v.e; setTimeout(() => e.remove(), 260); this.pops.delete(k); }
    // thread left in the thimble, as a ring round the hoop
    const M = g.magic; if (M.known) { const c = Math.round((M.charge / M.max) * 200) / 2; if (c !== this.charge) { this.charge = c; (this.$.hoop.querySelector('.fg') as SVGElement).style.strokeDasharray = `${c} 200`; this.$.hoop.classList.toggle('low', c < 18); } }
    const q = show ? g.prompts.cur : null, P = this.$.prompt; if (!q) { if (!P.hidden) P.hidden = true; this.pid = ''; } else { if (P.hidden || this.pid !== q.id + q.label) { this.pid = q.id + q.label; P.hidden = false; P.querySelector('.g')!.innerHTML = icon(q.glyph); P.querySelector('.l')!.textContent = q.label; again(P, 'in'); } const [x, y] = this.at(q.x, q.y, q.z); P.style.transform = `translate(${Math.max(8, Math.min(innerWidth - P.offsetWidth - 8, x - P.offsetWidth / 2))}px,${Math.max(70, y - P.offsetHeight)}px)`; }
    // who has something to say
    const seen = new Set<string>(); if (show) for (const [id, f] of g.story.folk) { const s = g.story.sign(id); if (!s || (q && q.id.startsWith('folk') && q.label.endsWith(f.name))) continue; const [x, y] = this.at(f.b.x, f.b.vis + 1.75 * (f.f.look.scale ?? 1), f.b.z); if (x < -20 || y < -20 || x > innerWidth + 20 || y > innerHeight + 20) continue; seen.add(id); let e = this.signs.get(id); if (!e) { e = el<HTMLElement>('<i></i>'); this.$.signs.append(e); this.signs.set(id, e); } if (e.dataset.s !== s) { e.dataset.s = s; e.innerHTML = icon(s === 'new' ? 'talk' : 'star'); e.className = s; } e.style.transform = `translate(${x - 17}px,${y - 40 + Math.sin(g.now * 3) * 3}px)`; } for (const [id, e] of this.signs) if (!seen.has(id)) { e.remove(); this.signs.delete(id); }
    // the needle at the edge of the screen, or a stitch over the thing itself once it is in view
    const w = show ? g.realm.goal() : null, W = this.$.way, G = this.$.goal; const d = w ? Math.hypot(w[0] - p.x, w[2] - p.z) : 0; if (!w || d < 2.6) { W.hidden = G.hidden = true; return; } const [x, y] = this.at(w[0], (w[1] || p.y) + (d < 40 ? 1.9 : 1), w[2]), mx = Math.max(90, innerWidth * 0.1), my = 96, inside = d < 60 && x > mx * 0.6 && y > my && x < innerWidth - mx * 0.6 && y < innerHeight - my - 30; G.hidden = !inside; W.hidden = inside; if (inside) { G.style.transform = `translate(${x - 15}px,${y - 34 + Math.sin(g.now * 3.2) * 4}px)`; const sg = [...g.story.folk.values()].some((f) => Math.hypot(f.b.x - w[0], f.b.z - w[2]) < 1.5); if (sg) G.hidden = true; return; }
    const [px, py] = this.at(p.x, p.vis + 0.8, p.z), a = Math.atan2(y - py, x - px), cx = innerWidth / 2, cy = innerHeight / 2 - 8, rx = cx - mx * 0.72, ry = cy - my; const X = cx + Math.cos(a) * rx, Y = cy + Math.sin(a) * ry; let da = a - this.wayA; da = Math.atan2(Math.sin(da), Math.cos(da)); this.wayA += da * Math.min(1, dt * 12); W.style.transform = `translate(${X - 22}px,${Y - 22}px)`; (W.firstElementChild as HTMLElement).style.transform = `rotate(${(this.wayA * 180) / Math.PI + 90}deg)`; const t = d < 1000 ? `${Math.round(d / 5) * 5}` : `${(d / 1000).toFixed(1)}k`; const b = W.querySelector('b')!; if (b.textContent !== t) b.textContent = t;
  }
}
void audio; void STITCHES;
