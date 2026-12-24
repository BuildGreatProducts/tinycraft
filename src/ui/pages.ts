import type { Game } from '../game/game';
import type { Folk } from '../game/life';
import type { Offer } from '../game/realm';
import type { UI } from './ui';
import type { Quest } from '../story/story';
import { HOT, ITEMS, RECIPES, SLOTS, Stack, TOOLS } from '../game/items';
import { STITCHES, THREADS } from '../game/magic';
import { ARCS } from '../game/errands';
import { ECHOES } from '../story/echoes';
import { SCRAPS } from '../story/scraps';
import { TALES } from '../story/tales';
import { person } from '../story/people';
import { picture } from '../story/tapestry';
import { siteById } from '../world/atlas';
import { audio } from '../audio/audio';
import { BUTTON, SPOOL, cap, el, esc } from './dom';
import { KIND } from './hud';
import { icon } from './icons';

const KEYS: [string, [string, string][]][] = [
  ['Getting about', [['W A S D', 'Walk. Hold Shift to run'], ['Space', 'Jump, swim up, or fly up'], ['Q R', 'Turn the view'], ['Wheel', 'Lean in or out'], ['T', 'Get on, get off, or whistle for a horse'], ['Y', 'Whistle for your dragon']]],
  ['Making things', [['E', 'Use what is in front of you, or open the pack'], ['Left mouse', 'Hold to dig. Click people and animals'], ['Right mouse, F', 'Place what you hold, or eat it'], ['1 to 9', 'Choose from your belt']]],
  ['Magic', [['Z X C V B', 'Lay a thread on the needle'], ['G', 'Weave the stitch where you point']]],
  ['Books and pictures', [['Tab', 'Pack'], ['M', 'Map'], ['K', 'Stitches'], ['J', 'Journal'], ['P', 'Take a picture'], ['N', 'Sound on or off'], ['Esc', 'Settings, or back']]],
];
const FINGERS: [string, [string, string][]][] = [['On a touch screen', [['Round stick', 'Walk. Push past the edge to gallop'], ['Hold a finger', 'Dig what you press on'], ['Tap', 'People, animals and the label over a thing'], ['Dig, Build', 'Switch, then tap to place what you hold'], ['Hop', 'Jump, swim up, or fly up'], ['Spools', 'Tap two threads, then the hoop'], ['Two fingers', 'Pinch to lean in or out, slide to turn']]]];

/** The pack: what you have on the left, what you could make on the right, and one card under each that explains whatever you look at. */
export class Pack {
  cat = 'all'; sel = -1; private about = '';
  constructor(private ui: UI, private g: Game, public root: HTMLElement) {
    root.innerHTML = `<div class="col"><h3>In the pack<button class="mini" data-a="tidy">Tidy up</button></h3><div class="wells" id="deep"></div><h4>On your belt</h4><div class="wells" id="near"></div><h4>Tools, always to hand</h4><div id="rack"></div><div class="card" id="about"></div></div><div class="col"><h3>Make</h3><div class="subs" id="cats">${[['all', 'Everything'], ['tools', 'Tools'], ['build', 'Building'], ['home', 'Home']].map(([k, n]) => `<button data-c="${k}">${n}</button>`).join('')}</div><div id="recs"></div><div class="card" id="recipe"></div></div>`;
    const mk = (box: Element, a: number, b: number) => { for (let i = a; i < b; i++) box.append(el(`<button class="well" data-s="${i}"></button>`)); }; mk(root.querySelector('#deep')!, HOT, SLOTS); mk(root.querySelector('#near')!, 0, HOT);
  }
  private q(s: string) { return this.root.querySelector(s) as HTMLElement; }
  /** the best of each kind of tool, or the shape of the one still to be made */
  rack() { const v = this.g.inv; this.q('#rack').innerHTML = [['pick2', 'pick1'], ['axe2', 'axe1'], ['spade1']].map((l) => { const k = l.find((q) => v.tools.has(q)), s = k ?? l[l.length - 1]; return `<button class="well${k ? '' : ' none'}" data-tool="${s}" aria-label="${k ? TOOLS[k].name : `${TOOLS[s].name}, not made yet`}"><img src="${this.g.icon(s)}" alt=""></button>`; }).join(''); }
  open() { this.sel = -1; this.rack(); this.recipes(); const s = this.g.inv.held(); this.look(s?.key ?? null); }
  /** put things of a kind together */
  tidy() { const s = this.g.inv.slots, all: Stack[] = []; for (let i = HOT; i < SLOTS; i++) { const a = s[i]; if (!a) continue; let n = a.n; for (const b of all) if (b.key === a.key && b.n < 99) { const q = Math.min(99 - b.n, n); b.n += q; n -= q; } if (n) all.push({ key: a.key, n }); } const o = { block: 0, stuff: 1, food: 2, tool: 3 }; all.sort((a, b) => o[ITEMS[a.key].kind] - o[ITEMS[b.key].kind] || ITEMS[a.key].name.localeCompare(ITEMS[b.key].name)); for (let i = HOT; i < SLOTS; i++) s[i] = all[i - HOT] ?? null; this.ui.slots(); }
  look(k: string | null) { const v = this.g.inv; if (k === this.about && k) return; this.about = k ?? ''; const c = this.q('#about'); if (!k) { c.innerHTML = `<div class="pic">${icon('pack')}</div><div><b>An empty pocket</b><p>Whatever you dig up or pick lands in here by itself.</p></div>`; return; } const it = ITEMS[k]; c.innerHTML = `<div class="pic"><img src="${this.g.icon(k)}" alt=""></div><div><b>${it.name}</b><p>${it.hint ?? (it.block ? 'For building with.' : '')}</p><small>${it.kind === 'tool' ? (v.tools.has(k) ? 'You use it without having to choose it' : 'You have not made one yet') : `You have ${v.count(k)}`}</small></div>`; }
  /** what the errand in hand asks for */
  private goal() { const q = this.g.story.tracked, id = q && ARCS.find((a) => a.id === q.id) ? this.g.errands.step(ARCS.find((a) => a.id === q.id)!)?.id ?? '' : ''; return ({ plank: 'plank', pick: 'pick1', light: 'lantern', pick2: 'pick2', beacon: 'beacon' } as Record<string, string>)[id] ?? ''; }
  private can(i: number) { const r = RECIPES[i], v = this.g.inv; return v.can(r) && (!r.bench || this.g.nearBench()) && !(TOOLS[r.out] && v.tools.has(r.out)); }
  recipes() {
    const v = this.g.inv, want = this.goal(), list = RECIPES.map((_, i) => i).filter((i) => (this.cat === 'all' || RECIPES[i].cat === this.cat) && !(TOOLS[RECIPES[i].out] && v.tools.has(RECIPES[i].out))); for (const b of this.root.querySelectorAll<HTMLElement>('#cats button')) b.classList.toggle('on', b.dataset.c === this.cat);
    if (!list.includes(this.sel)) this.sel = list.find((i) => RECIPES[i].out === want) ?? list.find((i) => this.can(i)) ?? list[0] ?? -1; const f = document.activeElement as HTMLElement | null, had = f?.dataset?.r; this.q('#recs').innerHTML = list.map((i) => { const r = RECIPES[i], ok = this.can(i); return `<button class="rec tile${ok ? ' ok' : ''}${i === this.sel ? ' on' : ''}" data-r="${i}" data-k="${r.out}" aria-label="${ITEMS[r.out].name}${ok ? '' : ', cannot be made yet'}"><img src="${this.g.icon(r.out)}" alt="">${r.n > 1 ? `<b>${r.n}</b>` : ''}${r.out === want ? icon('star', 'want') : ''}</button>`; }).join(''); if (had) (this.root.querySelector(`[data-r="${had}"]`) as HTMLElement | null)?.focus(); this.card();
  }
  choose(i: number) { if (i === this.sel) return; this.sel = i; for (const b of this.root.querySelectorAll<HTMLElement>('#recs .rec')) b.classList.toggle('on', +b.dataset.r! === i); this.card(); }
  private card() {
    const c = this.q('#recipe'), r = RECIPES[this.sel]; if (!r) { c.innerHTML = '<p>You have made one of everything on this shelf.</p>'; return; } const v = this.g.inv, it = ITEMS[r.out], bench = !r.bench || this.g.nearBench(), ok = this.can(this.sel);
    c.innerHTML = `<div class="pic"><img src="${this.g.icon(r.out)}" alt=""></div><div><b>${it.name}</b><p>${it.hint ?? 'For building with.'}</p><ul>${r.need.map(([k, n]) => `<li class="${v.count(k) >= n ? '' : 'no'}"><img src="${this.g.icon(k)}" alt=""><span>${ITEMS[k].name}</span><i>${n}</i><small>you have ${v.count(k)}</small></li>`).join('')}${bench ? '' : `<li class="no">${icon('pin')}<span>Stand near a workbench</span></li>`}</ul></div><button class="btn" data-make="${this.sel}" ${ok ? '' : 'aria-disabled="true"'}>${r.n > 1 ? `Make ${r.n}` : 'Make it'}</button>`;
  }
}

/** Five threads in a ring; every pair of them makes a stitch, and the stitch sits on the line between. */
export class Stitches {
  sel = -1; constructor(private ui: UI, private g: Game, public root: HTMLElement) { root.innerHTML = '<div id="ring"></div><div class="card tall" id="spell"></div>'; }
  private at(i: number, r: number): [number, number] { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; return [50 + Math.cos(a) * r, 51.5 + Math.sin(a) * r]; }
  open() {
    const M = this.g.magic, R = 33, P = (x: number, y: number) => `left:${x.toFixed(2)}%;top:${y.toFixed(2)}%`; if (this.sel < 0) { const s = STITCHES.findIndex((q) => M.needle.length === 2 && ((q.a === M.needle[0] && q.b === M.needle[1]) || (q.a === M.needle[1] && q.b === M.needle[0]))); this.sel = s >= 0 ? s : Math.max(0, STITCHES.findIndex((q) => M.has(q))); }
    const line = (s: typeof STITCHES[0], i: number) => { const a = this.at(s.a, R), b = this.at(s.b, R), on = M.has(s); return `<g class="${on ? 'on' : ''}${i === this.sel ? ' sel' : ''}" data-l="${i}"><path d="M${a[0]} ${a[1]}L${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}" stroke="${THREADS[s.a].css}"/><path d="M${b[0]} ${b[1]}L${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2}" stroke="${THREADS[s.b].css}"/></g>`; };
    this.root.querySelector('#ring')!.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="51.5" r="48" class="frame"/><circle cx="50" cy="51.5" r="46.4" class="stitch"/>${STITCHES.map((s, i) => (s.a === s.b ? (() => { const a = this.at(s.a, R), b = this.at(s.a, 43); return `<g class="${M.has(s) ? 'on' : ''}" data-l="${i}"><path d="M${a}L${b}" stroke="${THREADS[s.a].css}"/></g>`; })() : line(s, i))).join('')}</svg>` + THREADS.map((t, i) => `<button class="thr${M.lv[i] ? '' : ' no'}${i === 2 || i === 3 ? ' up' : ''}" data-thr="${i}" style="${P(...this.at(i, R))};--c:${t.css}">${SPOOL(M.lv[i] ? t.css : '#5b5a70')}<span>${t.name}</span></button>`).join('') + STITCHES.map((s, i) => { const [x, y] = s.a === s.b ? this.at(s.a, 44.5) : (() => { const a = this.at(s.a, R), b = this.at(s.b, R); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; })(); return `<button class="med${M.has(s) ? '' : ' no'}${i === this.sel ? ' on' : ''}" data-st="${i}" style="${P(x, y)};--a:${THREADS[s.a].css};--b:${THREADS[s.b].css}" aria-label="${s.name}">${icon(s.name)}</button>`; }).join(''); this.card();
  }
  choose(i: number) { if (i === this.sel) return; this.sel = i; for (const b of this.root.querySelectorAll<HTMLElement>('.med')) b.classList.toggle('on', +b.dataset.st! === i); for (const b of this.root.querySelectorAll<SVGElement>('[data-l]')) b.classList.toggle('sel', +b.dataset.l! === i); this.card(); }
  private card() {
    const s = STITCHES[this.sel], M = this.g.magic, ok = M.has(s), a = THREADS[s.a], b = THREADS[s.b], lack = [...new Set([s.a, s.b])].filter((i) => !M.lv[i]).map((i) => THREADS[i].name), lv = Math.min(M.lv[s.a], M.lv[s.b]);
    this.root.querySelector('#spell')!.innerHTML = `<div class="hoop big${ok ? '' : ' no'}" style="--a:${a.css};--b:${b.css}">${icon(s.name)}</div><h2>${s.name}</h2><p class="mix"><i style="background:${a.css}"></i>${a.name}<em>and</em><i style="background:${b.css}"></i>${s.a === s.b ? 'more ' + b.name : b.name}</p><p>${s.what}.</p>${ok ? `<dl><dt>Thread used</dt><dd>${s.cost} of your ${M.max}</dd><dt>Strength</dt><dd>${['', 'As learned', 'Deeper', 'Deepest'][lv] ?? 'Deepest'}</dd></dl><button class="btn" data-lay="${this.sel}">Lay it on the needle</button>${this.g.touchy ? '' : `<small class="how">Or press ${cap(a.key)}${cap(b.key)} then ${cap('G')} while playing</small>`}` : `<p class="warn">You have not found ${lack.join(' or ')} yet. ${M.known ? 'The big towns keep a spool each.' : 'The first spool is close to home.'}</p>`}`;
  }
  thread(i: number) { const M = this.g.magic, t = THREADS[i]; this.root.querySelector('#spell')!.innerHTML = `<div class="hoop big${M.lv[i] ? '' : ' no'}" style="--a:${t.css};--b:${t.css}">${icon(t.name)}</div><h2>${t.name}</h2><p>The thread of ${t.blurb}.</p><p>${M.lv[i] ? `It goes into ${STITCHES.filter((s) => (s.a === i || s.b === i) && M.has(s)).length} of the stitches you know.` : 'You have not found its spool yet.'}</p>`; }
}

/** The journal: what to do, what has been found, and what it all seems to be about. */
export class Journal {
  sub: 'todo' | 'cloth' | 'pages' = 'todo'; sel = ''; private pics = new Map<string, string>();
  constructor(private ui: UI, private g: Game, public root: HTMLElement) { root.innerHTML = '<div class="subs" id="subs"></div><div id="leaf"></div>'; }
  open(sub?: Journal['sub']) { const s = this.g.story; if (sub) this.sub = sub; const n = [s.quests().length, s.echoes.length, s.scraps.length]; this.root.querySelector('#subs')!.innerHTML = ([['todo', 'To do', `${n[0]}`], ['cloth', 'The tapestry', `${n[1]} of ${ECHOES.length}`], ['pages', 'Found pages', `${n[2]} of ${SCRAPS.length * 4}`]] as const).map(([k, t, c]) => `<button data-sub="${k}" class="${k === this.sub ? 'on' : ''}">${t}<small>${c}</small></button>`).join(''); this.leaf(); }
  private leaf() { const L = this.root.querySelector('#leaf') as HTMLElement; L.className = this.sub; if (this.sub === 'todo') this.todo(L); else if (this.sub === 'cloth') this.cloth(L); else this.pages(L); }
  private ended() { return TALES.filter((t) => this.g.story.over(t)); }
  private todo(L: HTMLElement) {
    const s = this.g.story, q = s.quests(), t = s.tracked, done = this.ended(), arcs = ARCS.filter((a) => a.id !== 'first' && !this.g.errands.step(a)); if (!q.some((x) => x.id === this.sel) && !done.some((x) => x.id === this.sel)) this.sel = t?.id ?? done[0]?.id ?? ''; const row = (x: Quest) => `<button class="li${x.id === this.sel ? ' on' : ''}" data-q="${x.id}">${icon(KIND[x.kind])}<span><b>${esc(x.kind === 'tale' || x.kind === 'first' ? x.title : x.place)}</b><small>${esc(x.kind === 'tale' ? `${person(x.who!).name}, ${x.place}` : x.kind === 'first' ? 'Your first day' : x.title)}</small></span>${x.id === t?.id ? icon('needle', 'trk') : ''}</button>`;
    const A = q.filter((x) => x.kind !== 'tale'), B = q.filter((x) => x.kind === 'tale'); L.innerHTML = `<div class="list">${A.length ? `<h4>The realm</h4>${A.map(row).join('')}` : ''}<h4>People</h4>${B.map(row).join('') || `<p class="none">${s.open ? 'Nobody has asked you for anything. Look for a speech mark over a head in any town.' : 'You have only met Nan so far.'}</p>`}${done.length + arcs.length ? `<h4>Finished</h4>${arcs.map((a) => `<div class="li fin">${icon('tick')}<span><b>${a.title}</b></span></div>`).join('')}${done.map((d) => `<button class="li fin${d.id === this.sel ? ' on' : ''}" data-q="${d.id}">${icon('tick')}<span><b>${d.title}</b><small>${d.who ? person(d.who).name + ', ' : ''}${siteById(d.site)!.name}</small></span></button>`).join('')}` : ''}</div><div class="card tall" id="task"></div>`; this.task();
  }
  private task() {
    const c = this.root.querySelector('#task') as HTMLElement | null; if (!c) return; const s = this.g.story, x = s.quests().find((q) => q.id === this.sel), d = this.ended().find((q) => q.id === this.sel); if (!x && !d) { c.innerHTML = '<p>Nothing to do. That is allowed.</p>'; return; } const who = x?.who ?? d?.who, p = who ? person(who) : null, face = p ? this.g.portrait(p.id, p.look) : '';
    if (d && !x) { c.innerHTML = `${face ? `<div class="hoop face"><img src="${face}" alt=""></div>` : ''}<h2>${d.title}</h2><p class="by">${p ? `${p.name}, ${siteById(d.site)!.name}` : siteById(d.site)!.name}</p><p>${d.sum}</p><p>${esc(d.end)}</p>`; return; }
    const q = x!, on = s.tracked?.id === q.id; c.innerHTML = `${face ? `<div class="hoop face"><img src="${face}" alt=""></div>` : `<div class="hoop face ic">${icon(KIND[q.kind])}</div>`}<h2>${esc(q.title)}</h2><p class="by">${esc(p ? `${p.name}, ${q.place}` : q.place)}</p><p>${esc(q.sum)}</p><ul class="steps">${q.steps.map((t) => `<li class="s${t.s}">${icon(t.s === 2 ? 'tick' : t.s === 1 ? 'star' : 'hoop')}<span>${esc(t.t)}${t.s === 1 && q.goal > 1 ? ` <i>${q.n} of ${q.goal}</i>` : ''}${t.s === 1 && q.kind !== 'tale' ? `<small>${esc((this.g.touchy && q.touch) || q.how)}</small>` : ''}</span></li>`).join('')}</ul><div class="acts">${on ? `<span class="flw">${icon('needle')} The needle points here</span>` : `<button class="btn" data-follow="${q.id}">Point the needle here</button>`}${s.open ? '<button class="btn dim" data-a="qmap">Show on the map</button>' : ''}</div>`;
  }
  private pic(id: string, s: number) { const k = id + s; let u = this.pics.get(k); if (!u) this.pics.set(k, (u = picture(id, s).toDataURL())); return u; }
  private cloth(L: HTMLElement) {
    const s = this.g.story; if (!ECHOES.some((e) => e.id === this.sel)) this.sel = s.echoes[s.echoes.length - 1] ?? ECHOES[0].id; L.innerHTML = `<div class="frames">${ECHOES.map((e) => `<button data-e="${e.id}" class="${s.echoes.includes(e.id) ? 'got' : ''}${e.id === this.sel ? ' on' : ''}" aria-label="${s.echoes.includes(e.id) ? e.title : 'Not found yet'}">${s.echoes.includes(e.id) ? `<img src="${this.pic(e.id, 5)}" alt="">` : icon('thread')}</button>`).join('')}</div><div class="card tall" id="scene1"></div>`; this.echo();
  }
  private echo() { const e = ECHOES.find((q) => q.id === this.sel)!, got = this.g.story.echoes.includes(e.id), c = this.root.querySelector('#scene1') as HTMLElement; c.innerHTML = got ? `<img class="big" src="${this.pic(e.id, 12)}" alt=""><h2>${e.title}</h2><p class="by">${e.when}</p><p><b>${e.moral}</b></p><div class="tell">${e.beats.map((b) => (b.who ? `<p><i class="${b.who}">${b.who === 'm' ? 'Marin' : 'Wil'}</i> ${esc(b.t)}</p>` : `<p class="n">${esc(b.t)}</p>`)).join('')}</div>` : `<div class="hoop big no">${icon('thread')}</div><h2>A gap in the cloth</h2><p>${e.hint}.</p><p class="by">Loose threads hum when you are close. Pull one, and it shows you what it remembers.</p>`; }
  private pages(L: HTMLElement) { const s = this.g.story; if (!s.scraps.length) { L.innerHTML = `<div class="empty">${icon('page')}<h2>No pages yet</h2><p>Lost boxes are tucked away all over the realm, and people leave the oddest things in them.</p></div>`; return; } L.innerHTML = SCRAPS.map((q, i) => { const n = [0, 1, 2, 3].filter((k) => s.scraps.includes(i * 4 + k)); return n.length ? `<article class="paper"><h3>${q.t}</h3>${[0, 1, 2, 3].map((k) => (n.includes(k) ? `<p>${esc(q.p[k])}</p>` : '<p class="gap" aria-label="A missing page"></p>')).join('')}</article>` : ''; }).join(''); }
  choose(id: string) { if (id === this.sel) return; this.sel = id; for (const b of this.root.querySelectorAll<HTMLElement>('[data-q],[data-e]')) b.classList.toggle('on', (b.dataset.q ?? b.dataset.e) === id); if (this.sub === 'cloth') this.echo(); else this.task(); }
}

/** Settings, in five short lists. */
export class Settings {
  sub = 'picture'; constructor(private ui: UI, private g: Game, public root: HTMLElement) {
    const seg = (p: string, o: [string, string][]) => `<div class="seg" data-p="${p}" role="radiogroup">${o.map(([v, n]) => `<button value="${v}">${n}</button>`).join('')}</div>`, row = (t: string, s: string, c: string) => `<div class="r"><span><b>${t}</b><small>${s}</small></span>${c}</div>`, range = (p: string, a: number, b: number) => `<input type="range" min="${a}" max="${b}" step="0.05" data-p="${p}" aria-label="${p}">`, yes: [string, string][] = [['1', 'On'], ['0', 'Off']], keys = (l: typeof KEYS) => l.map(([h, k]) => `<h4>${h}</h4><dl class="keys">${k.map(([a, b]) => `<dt>${/^[A-Z0-9 ]+$/.test(a) && a !== 'E' ? a.split(' ').map(cap).join('') : cap(a)}</dt><dd>${b}</dd>`).join('')}</dl>`).join('');
    root.innerHTML = `<nav class="list" id="secs">${[['picture', 'Picture', 'photo'], ['sound', 'Sound', 'sound'], ['reading', 'Reading and motion', 'eye'], ['keys', 'Controls', 'hand'], ['game', 'This game', 'home']].map(([k, n, i]) => `<button class="li" data-sec="${k}">${icon(i)}<span><b>${n}</b></span></button>`).join('')}</nav><div class="secs">
      <section data-for="picture">${row('Detail', 'Automatic keeps it smooth on this machine', seg('quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]))}${row('Lens blur', 'How much like a model it looks', range('blur', 0, 1.6))}${row('Magic and sparks', 'Fewer is easier on the eyes, and on old machines', seg('fx', [['0', 'A few'], ['0.6', 'Some'], ['1', 'All of them']]))}${row('Time of day', 'Let it pass, or hold an hour you like', seg('time', [['flow', 'Passes'], ['morning', 'Dawn'], ['noon', 'Noon'], ['dusk', 'Dusk'], ['night', 'Night']]))}</section>
      <section data-for="sound">${row('Sounds', 'Footsteps, creatures, magic', range('sfx', 0, 1))}${row('Music box', 'Plays now and then', range('mus', 0, 1))}</section>
      <section data-for="reading">${row('Size of the words', 'Everywhere', seg('size', [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']]))}${row('Speed of talk', 'You can always skip ahead', seg('text', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]))}${row('Quiet the errand', 'It fades once you have read it', seg('hush', yes))}${row('Shaking', 'When things go bang', seg('shake', yes))}${row('Less motion', 'Pages and labels appear without sliding', seg('calm', yes))}</section>
      <section data-for="keys"><div class="mouse">${keys(KEYS)}</div><div class="fingers">${keys(FINGERS)}</div></section>
      <section data-for="game"><p>The game saves itself on this device, every few moments and whenever you leave.</p><div class="acts"><button class="btn dim" data-a="title">Back to the title</button><button class="btn dim" data-a="wipe">Start over</button><claude-share></claude-share></div></section></div>`;
  }
  open(sub?: string) { if (sub) this.sub = sub; for (const b of this.root.querySelectorAll<HTMLElement>('[data-sec]')) b.classList.toggle('on', b.dataset.sec === this.sub); for (const s of this.root.querySelectorAll<HTMLElement>('[data-for]')) s.hidden = s.dataset.for !== this.sub; const l = this.root.querySelector<HTMLElement>('#secs')!, on = l.querySelector<HTMLElement>('.on'); if (on) l.scrollLeft = on.offsetLeft - l.offsetLeft - 24; }
}

/** A trader's stall, which is a conversation with prices on. */
export class Stall {
  who: Folk | null = null; constructor(private ui: UI, private g: Game, public root: HTMLElement) { root.innerHTML = `<header><div class="hoop face"><img alt=""></div><div><h2></h2><p></p></div><span class="purse">${BUTTON}<b></b></span></header><div class="cols"><section><h3>For sale</h3><div class="goods" data-g="sell"></div></section><section><h3>Will buy from you</h3><div class="goods" data-g="buy"></div></section></div>`; }
  open() {
    const f = this.who, g = this.g; if (!f) return; const st = g.realm.place?.style ?? 'thatch', o = g.realm.offers(st), R = this.root, y = [...R.querySelectorAll('.goods')].map((q) => q.scrollTop), at = document.activeElement as HTMLElement | null, had = at?.closest('.goods') ? [at.closest<HTMLElement>('.goods')!.dataset.g, at.dataset.k] : null; (R.querySelector('img') as HTMLImageElement).src = g.portrait('look' + f.look, f.f.look); R.querySelector('h2')!.textContent = `${f.name}'s stall`; R.querySelector('header p')!.textContent = `“I pay best for ${g.realm.wants(st).join(', ')}.”`; this.ui.coins();
    for (const [k, l] of [['sell', o.sells], ['buy', o.buys]] as [string, Offer[]][]) R.querySelector(`[data-g=${k}]`)!.innerHTML = l.map((q) => `<button class="rec${k === 'sell' && q.price > g.realm.coins ? '' : ' ok'}" data-k="${q.key}" data-o='${JSON.stringify({ ...q, buy: k === 'sell' })}'><img src="${g.icon(q.key)}" alt=""><span><strong>${ITEMS[q.key].name}</strong><small>${k === 'sell' ? `You have ${g.inv.count(q.key)}` : `${g.inv.count(q.key)} in your pack`}</small></span><span class="q">${q.price}${BUTTON}</span></button>`).join('') || '<p class="none">Nothing you carry, sorry.</p>'; R.querySelectorAll('.goods').forEach((q, i) => (q.scrollTop = y[i])); if (had) (R.querySelector(`[data-g=${had[0]}] [data-k="${had[1]}"]`) as HTMLElement | null)?.focus();
  }
}
