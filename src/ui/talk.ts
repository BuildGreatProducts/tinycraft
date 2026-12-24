import type { Game } from '../game/game';
import type { Echo } from '../story/echoes';
import type { Speaker, Teller } from '../story/story';
import type { Prefs } from './ui';
import { ECHOES } from '../story/echoes';
import { TH, TW, cloth, work } from '../story/tapestry';
import { THREADS } from '../game/magic';
import { audio } from '../audio/audio';
import { SPOOL, again, cap, el, esc } from './dom';

const RATE = { slow: 26, normal: 46, fast: 110 };
/** Everything people say, and everything the story shows. One box, low down, never over the people who are speaking. */
export class Talk implements Omit<Teller, 'quest'> {
  private $: Record<string, HTMLElement> = {}; private done: ((v: number) => void) | null = null; private mode: '' | 'line' | 'ask' | 'caption' | 'panel' | 'found' = ''; private text = ''; private shown = 0; private box!: HTMLElement; private t = 0; private auto = 0; private n = 0; private sel = 0; private fast = false; private skipping = false; private weave: { c: CanvasRenderingContext2D; id: string; k: number } | null = null; private barks: { who: Speaker | null; text: string }[] = []; private barkT = 0; private chapT = 0; private rest = 0; private lastWho = '';
  constructor(private g: Game, private root: HTMLElement, private prefs: () => Prefs) {
    const add = (id: string, h: string) => { const e = el<HTMLElement>(h); root.append(e); this.$[id] = e; return e; };
    add('scene', `<div id="scene" aria-live="polite"><i class="bar up"></i><div class="bar low"><p><b></b><span></span></p><small>${cap('Space')} to go on, ${cap('Esc')} to skip</small></div></div>`);
    add('talk', `<div id="talk" class="felt" role="dialog" aria-live="polite" hidden><div class="hoop face"><img alt=""></div><header><h3></h3><small></small></header><p><span></span><em></em></p><ol></ol><footer></footer></div>`);
    add('bark', `<div id="bark" class="felt" aria-live="polite" hidden><div class="hoop face"><img alt=""></div><div><b></b><p></p></div></div>`);
    add('chapter', `<div id="chapter" aria-live="polite" hidden><small></small><h2></h2><svg viewBox="0 0 400 12" aria-hidden="true"><path d="M4 6H396" /></svg><p></p></div>`);
    add('panel', `<div class="shade over" id="panel" hidden><div class="felt"><canvas width="${TW * 14}" height="${TH * 14}"></canvas><h2></h2><p></p><div class="count"></div><button class="btn" data-a="next">Carry on ${cap('Space')}</button></div></div>`);
    add('found', `<div class="shade over" id="found" hidden><div class="paper"><h3></h3><p></p><small></small></div><button class="btn" data-a="next">Fold it up ${cap('Space')}</button></div>`);
    add('timer', `<div id="timer" hidden><b></b><span></span></div>`); add('tune', `<div id="tune" class="felt" hidden><p></p><div></div><ol></ol></div>`);
    this.$.talk.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('li'); if (b) { this.sel = +b.dataset.i!; this.choose(); } else this.go(); }); this.$.talk.addEventListener('pointermove', (e) => { const b = (e.target as HTMLElement).closest('li'); if (b && +b.dataset.i! !== this.sel) { this.sel = +b.dataset.i!; this.mark(); } }); this.$.scene.addEventListener('click', () => this.go());
  }
  get active() { return this.mode !== ''; }
  private wait() { return new Promise<number>((r) => { this.done = r; }); }
  private end(v = 0) { const f = this.done; this.done = null; this.mode = ''; f?.(v); }
  /** where the voice comes from */
  private voice(w: Speaker | null, s: string) { if (!w || w.id === this.lastWho + '!') return; const n = Math.min(12, 2 + (s.length >> 3)); if (w.folk) { w.folk.f.talk = Math.min(4, s.length * 0.04); audio.babble(w.folk.b, w.person!.voice, n); } else audio.babble(this.g.pb, w.id === 'tree' ? 21 : w.person?.voice ?? 3, n); }
  private say(w: Speaker | null, s: string) {
    this.barks = []; // a real conversation outranks anything still waiting to be called across the green
    const T = this.$.talk, fresh = T.hidden; T.hidden = false; T.classList.toggle('narr', !w); if (fresh) again(T, 'in'); T.querySelector('h3')!.textContent = w?.name ?? ''; T.querySelector('header small')!.textContent = w?.title ?? ''; const im = T.querySelector('img')!; const src = w ? this.g.portrait(w.id, w.person?.look ?? null) : ''; if (src && im.getAttribute('src') !== src) { im.src = src; again(im.parentElement!, 'in'); } this.lastWho = w?.id ?? ''; this.type(T.querySelector('p')!, s); this.voice(w, s); T.querySelector('ol')!.innerHTML = ''; T.querySelector('footer')!.innerHTML = this.g.touchy ? 'Tap to go on' : `${cap('Space')} to go on`;
  }
  /** the words that are still to come keep their place, so that nothing jumps about */
  private type(box: HTMLElement, s: string) { this.box = box; this.text = s; this.shown = this.fast ? s.length : 0; this.paint(); }
  private paint() { const k = Math.min(this.text.length, Math.floor(this.shown)); this.box.querySelector('span')!.textContent = this.text.slice(0, k); const e = this.box.querySelector('em'); if (e) e.textContent = this.text.slice(k); }
  /** narration inside a letterboxed scene goes in the letterbox */
  async line(w: Speaker | null, s: string) { if (!w && document.body.classList.contains('scene')) { this.$.talk.hidden = true; if (!this.fast) await this.caption('', s); return; } this.say(w, s); if (this.fast) return; this.mode = 'line'; await this.wait(); }
  async ask(w: Speaker | null, s: string, o: string[]) {
    this.fast = false; this.say(w, s); this.mode = 'ask'; this.n = o.length; this.sel = 0; const T = this.$.talk; T.querySelector('ol')!.innerHTML = o.map((q, i) => `<li data-i="${i}">${this.g.touchy ? '' : cap(String(i + 1))}<button tabindex="-1">${esc(q)}</button></li>`).join(''); T.classList.add('wait'); T.querySelector('footer')!.innerHTML = this.g.touchy ? '' : `${cap('W')}${cap('S')} to choose, ${cap('Space')} to say it`; this.mark(); const r = await this.wait(); return r;
  }
  private mark() { this.$.talk.querySelectorAll('li').forEach((l, i) => l.classList.toggle('on', i === this.sel)); }
  private choose() { if (this.mode !== 'ask') return; if (this.shown < this.text.length) { this.shown = this.text.length; this.paint(); return; } audio.ui('tick'); this.end(this.sel); }
  hushed() { this.$.talk.hidden = true; this.fast = false; this.lastWho = ''; }
  scene(on: boolean) { this.$.scene.classList.toggle('on', on); document.body.classList.toggle('scene', on); if (!on) { this.skipping = false; this.$.scene.querySelector('.low')!.classList.remove('speak'); } }
  async caption(who: string, s: string) { if (this.skipping) return; const L = this.$.scene.querySelector('.low') as HTMLElement; const b = L.querySelector('b')!; b.textContent = who; b.className = who === 'Marin' ? 'm' : who === 'Wil' ? 'w' : ''; L.querySelector('small')!.hidden = this.g.touchy; again(L, 'speak'); this.type(L.querySelector('p')!, s); this.shown = s.length; this.paint(); this.auto = (2.3 + s.length * 0.062) * (this.prefs().text === 'slow' ? 1.5 : this.prefs().text === 'fast' ? 0.8 : 1); this.mode = 'caption'; await this.wait(); L.classList.remove('speak'); }
  chapter(k: string, t: string, s: string) { const c = this.$.chapter; c.querySelector('small')!.textContent = k; c.querySelector('h2')!.textContent = t; c.querySelector('p')!.textContent = s; c.hidden = false; again(c, 'on'); this.chapT = 5.2 + s.length * 0.025; document.body.classList.add('chaptered'); }
  async panel(e: Echo, n: number) {
    const p = this.$.panel; p.hidden = false; again(p, 'in'); const c = (p.querySelector('canvas') as HTMLCanvasElement).getContext('2d')!; cloth(c, TW * 14, TH * 14, 14); this.weave = { c, id: e.id, k: 0 }; p.querySelector('h2')!.textContent = e.title; p.querySelector('p')!.textContent = e.moral; p.querySelector('.count')!.innerHTML = `${ECHOES.map((_, i) => `<i class="${i < n ? 'd' : ''}"></i>`).join('')}<span>${n} of ${ECHOES.length} loose threads</span>`; this.mode = 'panel'; this.t = 0; await this.wait(); p.hidden = true; this.weave = null;
  }
  found(t: string, s: string, sub: string) { const f = this.$.found; this.g.paused = true; this.g.keys.clear(); f.hidden = false; again(f, 'in'); f.querySelector('h3')!.textContent = t; f.querySelector('p')!.textContent = s; f.querySelector('small')!.textContent = `${sub}. It is in your journal`; audio.pickup(); this.mode = 'found'; this.t = 0; void this.wait().then(() => { f.hidden = true; if (!this.g.story.busy) this.g.paused = false; }); }
  /** what is new pushes out what was still waiting to be said */
  bark(w: Speaker | null, l: string[]) { this.barks = []; this.barkT = Math.min(this.barkT, 0.9); for (const text of l) this.barks.push({ who: w, text }); }
  timer(left: number | null, label = '') { const t = this.$.timer; t.hidden = left === null; if (left !== null) { t.querySelector('b')!.textContent = left.toFixed(1); t.querySelector('span')!.textContent = label; t.classList.toggle('hot', left < 12); } }
  tune(seq: number[] | null, at = -1, mode: 'hear' | 'play' = 'hear') { const t = this.$.tune; t.hidden = !seq; if (!seq) return; t.querySelector('p')!.textContent = at === -2 ? 'Not quite. Listen again' : mode === 'hear' ? 'Gorse hums' : 'Now you'; t.querySelector('div')!.innerHTML = THREADS.map((h, i) => (this.g.magic.lv[i] ? `<button data-th="${i}" class="${mode === 'hear' && at >= 0 && seq[at] === i ? 'on' : ''}" style="--c:${h.css}">${SPOOL(h.css)}${cap(h.key)}</button>` : '')).join(''); t.querySelector('ol')!.innerHTML = seq.map((q, i) => `<li class="${(mode === 'play' && i < at) || (mode === 'hear' && i <= at) ? 'd' : ''}" style="--c:${THREADS[q].css}"></li>`).join(''); t.classList.toggle('bad', at === -2); }
  /** space, a click or a tap */
  go() {
    if (this.mode === 'line') { if (this.shown < this.text.length) { this.shown = this.text.length; this.paint(); } else { audio.ui('tick'); this.end(); } } else if (this.mode === 'ask') this.choose(); else if (this.mode === 'caption') { if (this.t > 0.25) this.end(); } else if ((this.mode === 'panel' || this.mode === 'found') && this.t > 0.5) { if (this.weave && this.weave.k < 1) { this.sew(1); return; } audio.ui('close'); this.end(); }
  }
  /** true if the key was meant for the conversation */
  key(c: string): boolean {
    if (!this.mode) return false; if (c === 'Space' || c === 'Enter' || c === 'KeyE') this.go(); else if (c === 'Escape') { if (this.mode === 'line') { this.fast = true; this.end(); } else if (this.mode === 'caption') { this.skipping = true; this.end(); } else if (this.mode !== 'ask') { this.t = 9; this.go(); } } else if (this.mode === 'ask') { const d = /^(Digit|Numpad)([1-9])$/.exec(c); if (d && +d[2] <= this.n) { this.sel = +d[2] - 1; this.mark(); this.choose(); } else if (c === 'KeyS' || c === 'ArrowDown') { this.sel = (this.sel + 1) % this.n; this.mark(); audio.ui('tick'); } else if (c === 'KeyW' || c === 'ArrowUp') { this.sel = (this.sel + this.n - 1) % this.n; this.mark(); audio.ui('tick'); } } return true;
  }
  private sew(k: number) { const w = this.weave!; work(w.c, w.id, w.k, k, 14); w.k = k; }
  frame(dt: number) {
    this.t = this.mode === 'line' || this.mode === 'ask' ? 0 : this.t + dt; if ((this.mode === 'line' || this.mode === 'ask') && this.shown < this.text.length) { const c = this.text[Math.floor(this.shown)]; this.shown += dt * RATE[this.prefs().text] * (c === '.' || c === '?' ? 0.35 : c === ',' ? 0.6 : 1); this.paint(); } if (this.mode === 'line' || this.mode === 'ask') this.$.talk.classList.toggle('wait', this.shown >= this.text.length);
    if (this.mode === 'caption' && (this.auto -= dt) < 0) this.end(); if (this.mode !== 'caption' && this.$.scene.classList.contains('on')) { this.rest += dt; if (this.rest > 0.5) this.$.scene.querySelector('.low')!.classList.remove('speak'); } else this.rest = 0;
    if (this.weave && this.weave.k < 1) { const was = this.weave.k; this.sew(Math.min(1, was + dt / (this.prefs().calm === '1' ? 0.4 : 2.6))); if (Math.floor(was * 22) !== Math.floor(this.weave.k * 22)) audio.ui('tick'); if (this.weave.k >= 1) audio.quest(); }
    if (this.chapT > 0 && (this.chapT -= dt) <= 0) { this.$.chapter.hidden = true; document.body.classList.remove('chaptered'); }
    const B = this.$.bark; if (this.barkT > 0) { this.barkT -= dt; if (this.barkT <= 0 || this.g.story.busy) { this.barkT = 0; B.hidden = true; } } else if (this.barks.length && !this.g.story.busy && !this.g.paused && !document.body.classList.contains('learned')) { const b = this.barks.shift()!; if (B.hidden) again(B, 'in'); B.hidden = false; const src = b.who ? this.g.portrait(b.who.id, b.who.person?.look ?? null) : ''; const im = B.querySelector('img')!; if (im.getAttribute('src') !== src) im.src = src; B.querySelector('b')!.textContent = b.who?.name ?? ''; B.querySelector('p')!.textContent = b.text; this.barkT = 1.7 + b.text.length * 0.058; this.voice(b.who, b.text); }
  }
  /** drop anything half said, for leaving to the title */
  clear() { this.barks = []; this.$.bark.hidden = true; this.barkT = 0; }
}
