import * as THREE from 'three';
import { Game } from './game/game';
import { HOT, ITEMS } from './game/items';
import { UI } from './ui/ui';
import { QUALITY } from './render/pipeline';
import { audio } from './audio/audio';
import { THREADS } from './game/magic';

const canvas = document.getElementById('world') as HTMLCanvasElement, qs = new URLSearchParams(location.search);
const loadText = document.querySelector('#load span')!, loadBar = document.querySelector('#load i') as HTMLElement;
let r: THREE.WebGLRenderer;
try { r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { loadText.textContent = 'This browser could not start WebGL, which the game needs. Try another browser, or turn on hardware acceleration.'; throw e; }
r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
const g = new Game(r), ui = new UI(g);

/* ------------------------------------------------------------ detail levels */
const LADDER: [string, number][] = [['high', 1.5], ['high', 1], ['medium', 1], ['medium', 0.8], ['low', 0.75], ['low', 0.55]]; let rung = devicePixelRatio > 1.2 ? 0 : 1, active = '', scale = 1; if (matchMedia('(pointer:coarse)').matches) rung = 3;
{ const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|basic render/i.test(n)) rung = 5; else if (/intel(?!.*arc)|mali|adreno|powervr/i.test(n)) rung = Math.max(rung, 2); if (qs.has('dev')) rung = 1; }
function applyQuality() { const p = ui.prefs.quality; let q: string; if (p === 'auto') [q, scale] = LADDER[rung]; else { q = p; scale = p === 'high' ? 1.5 : p === 'medium' ? 1 : 0.75; } if (q !== active) { active = q; g.pipe.setQuality(QUALITY[q]); } const S = g.stream; if (S) { if (q === 'high') S.setDetail(1, 54, 176); else if (q === 'medium') S.setDetail(0.72, 48, 150, 20); else S.setDetail(0.45, 38, 120, 0); } size(); }
function size() { const dpr = Math.min(devicePixelRatio, scale > 1 ? scale : 1) * Math.min(1, scale); const w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr)); r.setSize(w, h, false); g.pipe.resize(w, h); g.cam.aspect = innerWidth / innerHeight; g.cam.updateProjectionMatrix(); }
ui.onQuality = applyQuality; addEventListener('resize', size);

/* ------------------------------------------------------------ input */
const typing = (e: Event) => (e.target as HTMLElement).tagName === 'INPUT';
const PAGE: Record<string, 'pack' | 'book' | 'journal'> = { Tab: 'pack', KeyI: 'pack', KeyK: 'book', KeyJ: 'journal' };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const c = e.code; if (typing(e) && !['Escape', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(c)) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(c) && !(g.mode === 'title' && !ui.open)) e.preventDefault(); if (e.repeat && !(ui.open && /^(Arrow|Key[WASD]$)/.test(c))) return; audio.start();
  if (ui.talk.active) { ui.talk.key(c); return; } if (g.story.busy) return; // somebody is speaking
  if (g.mode === 'title' && !ui.open) return;
  if (ui.open) {
    if (c === 'Escape' || (c === 'KeyE' && ui.open !== 'chart')) return ui.close(); if ((c === 'KeyM' && ui.open === 'chart') || PAGE[c] === ui.open) return ui.close(); if (ui.steer(c, e.shiftKey)) { e.preventDefault(); return; } if (c === 'KeyQ' || c === 'KeyR') return ui.turn(c === 'KeyQ' ? -1 : 1); if (g.mode !== 'title' && ui.open !== 'shop' && ui.open !== 'travel') { if (PAGE[c]) return ui.turn(PAGE[c]); if (c === 'KeyM') return ui.turn('chart'); } return;
  }
  if (g.photo) { if (c === 'Escape' || c === 'KeyP') ui.photo(false); else if (c === 'KeyQ') g.yawT -= Math.PI / 8; else if (c === 'KeyR') g.yawT += Math.PI / 8; else if (c === 'Space') ui.snap(); return; }
  if (c === 'Escape') return ui.show('menu'); if (c === 'KeyE') { if (!ui.hud.use()) ui.show('pack'); return; } if (PAGE[c]) return ui.show(PAGE[c]); if (c === 'KeyH') return ui.show('help');
  if (c === 'KeyP') return ui.photo(true); if (c === 'KeyM') return ui.map('look'); if (c === 'KeyN') { audio.muted = !audio.muted; audio.setVolumes(); ui.toast(audio.muted ? 'Sound off' : 'Sound on'); return; } if (c === 'KeyT') return g.travel.toggle(); if (c === 'KeyY') { if (g.travel.ride) g.travel.toggle(); else g.travel.whistle('dragon'); return; } if (c === 'KeyG') { g.magic.cast(); return; } { const i = THREADS.findIndex((t) => t.code === c); if (i >= 0) return g.magic.pick(i); } if (c === 'KeyQ') { g.yawT -= Math.PI / 4; audio.ui('tick'); return; } if (c === 'KeyR') { g.yawT += Math.PI / 4; audio.ui('tick'); return; } if (c === 'KeyF') { g.mouse.r = true; g.placeCd = 0; return; } if (/^Digit[1-9]$/.test(c)) return ui.select(+c[5] - 1); g.keys.add(c);
});
addEventListener('keyup', (e) => { g.keys.delete(e.code); if (e.code === 'KeyF') g.mouse.r = false; });
addEventListener('blur', () => { g.keys.clear(); g.mouse.l = g.mouse.r = false; });
let turning = -1, lx = 0, ly = 0, pinch = 0; const touches = new Map<number, { x: number; y: number; t: number }>(); const at = (e: PointerEvent) => { g.mouse.x = e.clientX; g.mouse.y = e.clientY; g.mouse.on = true; };
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') ui.touch(); }, true);
canvas.addEventListener('pointerdown', (e) => {
  audio.start(); if (e.pointerType === 'touch') { touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() }); if (touches.size === 2) { g.mouse.l = g.mouse.r = false; const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); lx = (a.x + b.x) / 2; return; } }
  at(e); if (g.photo || e.button === 1) { turning = e.pointerId; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); e.preventDefault(); return; } if (e.pointerType === 'touch') { g.pick(); if (g.touchBuild) { g.mouse.r = true; g.placeCd = 0; } else g.mouse.l = true; } else if (e.button === 0) g.mouse.l = true; else if (e.button === 2) { g.mouse.r = true; g.placeCd = 0; }
});
canvas.addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId); if (t) { t.x = e.clientX; t.y = e.clientY; if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = (a.x + b.x) / 2; zoom(pinch / Math.max(20, d)); pinch = d; g.yawT += (m - lx) * 0.006; lx = m; return; } }
  if (e.pointerId === turning) { g.yawT += (e.clientX - lx) * 0.006; if (g.photo) g.pitch = Math.min(1.35, Math.max(0.16, g.pitch + (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY; } at(e);
});
const up = (e: PointerEvent) => { touches.delete(e.pointerId); if (e.pointerId === turning) turning = -1; if (e.pointerType === 'touch') { g.mouse.l = g.mouse.r = false; if (!touches.size) g.mouse.on = false; } else if (e.button === 0) g.mouse.l = false; else if (e.button === 2) g.mouse.r = false; };
addEventListener('pointerup', up); addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !e.buttons) g.mouse.on = false; }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const zoom = (k: number) => { g.viewT = Math.min(g.photo ? 60 : 44, Math.max(g.photo ? 7 : 11, g.viewT * k)); };
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (g.mode === 'title') return; if (e.shiftKey) ui.select(g.inv.sel + (e.deltaY + e.deltaX > 0 ? 1 : -1)); else zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false });
addEventListener('pagehide', () => { if (g.mode === 'play' && !ui.wiped) g.save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && g.mode === 'play' && !ui.wiped) g.save(); });
void HOT; void ITEMS;

/* ------------------------------------------------------------ frame loop with a gentle quality governor */
let last = 0, acc = 0, n = 0, calm = 0, dropped = false;
function frame(t: number) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; const dt = Math.min(0.05, Math.max(0.001, raw)); step(dt); r.info.reset();
  if (ui.prefs.quality === 'auto' && raw < 0.4 && !document.hidden) { acc += raw; if (++n >= 45) { const ms = (acc / n) * 1000; acc = 0; n = 0; if (ms > 24 && rung < LADDER.length - 1) { rung++; dropped = true; calm = 0; applyQuality(); } else if (ms < 9 && rung > 1 && !dropped && ++calm > 5) { rung--; calm = 0; applyQuality(); } } }
}
function step(dt: number, draw = true) { g.update(dt); if (draw) g.render(); ui.frame(dt); }

(async () => {
  document.body.classList.add('load'); await g.load((v, s) => { loadBar.style.width = `${v * 100}%`; loadText.textContent = s; }); applyQuality(); step(0.016); ui.ready();
  if (qs.has('dev')) { Object.assign(window, { G: g, UIX: ui, step, THREE, audio }); (window as any).READY = true; } else requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
})();
