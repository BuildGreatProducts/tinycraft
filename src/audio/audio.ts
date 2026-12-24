import type { Mat } from '../world/blocks';

/**
 * Every sound in Thimblekeep is synthesised on the fly, scaled down to thimble size:
 * short, high, soft-edged. No samples.
 */
type V3 = { x: number; y: number; z: number };
const PENTA = [0, 2, 4, 7, 9];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class TinyAudio {
  ctx: AudioContext | null = null;
  private out!: GainNode; private sfx!: GainNode; private amb!: GainNode; private mus!: GainNode; private room!: ConvolverNode; private wet!: GainNode;
  private noiseBuf!: AudioBuffer;
  volSfx = 0.9; volMus = 0.55; muted = false;
  listener: V3 = { x: 40, y: 20, z: 40 }; right: [number, number] = [0.7, -0.7];
  private combo = 0; private comboT = 0; private stepN = 0; private last = new Map<string, number>();
  // continuous beds
  private beds: Record<string, { g: GainNode; p?: StereoPannerNode }> = {};
  night = 0; private nextNote = 0; private bar = 0; private beat = 0; private motif: number[] = []; private nextBird = 2; private nextCrackle = 0;

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    let c: AudioContext; try { c = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { return; }
    this.ctx = c; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.003; comp.release.value = 0.18;
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.9; this.out.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.amb = c.createGain(); this.mus = c.createGain(); this.setVolumes();
    // a small wooden-box room
    const n = c.sampleRate, len = Math.floor(n * 1.1), ir = c.createBuffer(2, len, n);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 6.2) * (t < 0.012 ? t / 0.012 : 1); } }
    this.room = c.createConvolver(); this.room.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.2; this.room.connect(this.wet); this.wet.connect(this.out);
    this.sfx.connect(this.out); this.sfx.connect(this.room); this.amb.connect(this.out); this.mus.connect(this.out); this.mus.connect(this.room);
    this.noiseBuf = c.createBuffer(1, n * 2, n); const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.bed('wind', 'lowpass', 520, 0.4); this.bed('water', 'bandpass', 2100, 0.6, true); this.bed('fire', 'lowpass', 900, 0.3, true); this.bed('leaves', 'highpass', 4200, 0.3);
    this.nextNote = c.currentTime + 1.2;
  }
  setVolumes() { if (!this.ctx) return; this.sfx.gain.value = this.volSfx * 1.35; this.amb.gain.value = this.volSfx * 0.55; this.mus.gain.value = this.volMus * 0.5; this.out.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.05); }
  private bed(name: string, type: BiquadFilterType, f: number, q: number, pan = false) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); let p: StereoPannerNode | undefined; if (pan) { p = c.createStereoPanner(); g.connect(p); p.connect(this.amb); } else g.connect(this.amb); s.start(0, Math.random()); this.beds[name] = { g, p };
  }
  /** distance gain and pan for a world position */
  private spot(at?: V3): [number, number] { if (!at) return [1, 0]; const dx = at.x - this.listener.x, dz = at.z - this.listener.z, dy = at.y - this.listener.y; const d = Math.sqrt(dx * dx + dz * dz + dy * dy * 0.6); return [Math.max(0, 1 - d / 24) ** 1.6, Math.max(-0.8, Math.min(0.8, (dx * this.right[0] + dz * this.right[1]) / 14))]; }
  private bus(g: number, pan: number, dest = this.sfx): AudioNode { const c = this.ctx!, a = c.createGain(); a.gain.value = g; if (Math.abs(pan) > 0.02) { const p = c.createStereoPanner(); p.pan.value = pan; a.connect(p); p.connect(dest); } else a.connect(dest); return a; }
  private tone(d: AudioNode, type: OscillatorType, f0: number, f1: number, dur: number, g: number, delay = 0, att = 0.002) {
    const c = this.ctx!, t = c.currentTime + delay, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + att); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(a); a.connect(d); o.start(t); o.stop(t + dur + 0.02);
  }
  private puff(d: AudioNode, type: BiquadFilterType, f0: number, f1: number, dur: number, g: number, delay = 0, q = 1) {
    const c = this.ctx!, t = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + 0.003); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(a); a.connect(d); s.start(t, Math.random() * 1.7, dur + 0.05);
  }
  private chime(d: AudioNode, f: number, g: number, delay = 0, dur = 0.7) { this.tone(d, 'sine', f, f * 0.999, dur, g, delay); this.tone(d, 'sine', f * 2.76, f * 2.75, dur * 0.42, g * 0.32, delay); this.tone(d, 'sine', f * 5.4, f * 5.38, dur * 0.16, g * 0.16, delay); }
  private gate(k: string, ms: number) { const n = performance.now(); if (n - (this.last.get(k) ?? -1e9) < ms) return false; this.last.set(k, n); return true; }

  /** the material voice shared by steps, taps and placing */
  private tap(d: AudioNode, m: Mat, k: number, p: number, dl = 0) {
    switch (m) {
      case 'stone': this.tone(d, 'triangle', 1750 * p, 1250 * p, 0.032, 0.32 * k, dl); this.puff(d, 'bandpass', 4600 * p, 3300 * p, 0.03, 0.5 * k, dl, 2.4); break;
      case 'tile': this.tone(d, 'triangle', 1500 * p, 1150 * p, 0.05, 0.3 * k, dl); this.tone(d, 'sine', 2650 * p, 2500 * p, 0.06, 0.14 * k, dl); this.puff(d, 'bandpass', 3800 * p, 3000 * p, 0.022, 0.32 * k, dl, 2); break;
      case 'wood': this.tone(d, 'triangle', 760 * p, 520 * p, 0.055, 0.5 * k, dl); this.tone(d, 'sine', 1240 * p, 1000 * p, 0.03, 0.2 * k, dl); this.puff(d, 'bandpass', 2100 * p, 1500 * p, 0.022, 0.32 * k, dl, 1.6); break;
      case 'dirt': this.puff(d, 'lowpass', 1500 * p, 620 * p, 0.06, 0.62 * k, dl, 0.8); this.tone(d, 'sine', 330 * p, 210 * p, 0.045, 0.24 * k, dl); break;
      case 'grass': this.puff(d, 'bandpass', 2900 * p, 1500 * p, 0.065, 0.42 * k, dl, 0.7); this.tone(d, 'sine', 380 * p, 250 * p, 0.035, 0.13 * k, dl); break;
      case 'sand': this.puff(d, 'bandpass', 3500 * p, 2300 * p, 0.085, 0.34 * k, dl, 0.6); break;
      case 'leaf': this.puff(d, 'highpass', 4300 * p, 5600 * p, 0.07, 0.3 * k, dl, 0.5); this.puff(d, 'bandpass', 6400 * p, 5200 * p, 0.03, 0.2 * k, dl + 0.035, 2); break;
      case 'glass': this.tone(d, 'sine', 3150 * p, 3100 * p, 0.12, 0.16 * k, dl); this.tone(d, 'sine', 4720 * p, 4650 * p, 0.08, 0.1 * k, dl); break;
      case 'metal': this.tone(d, 'sine', 2150 * p, 2130 * p, 0.16, 0.17 * k, dl); this.tone(d, 'sine', 3390 * p, 3370 * p, 0.1, 0.1 * k, dl); this.puff(d, 'bandpass', 5200, 4600, 0.015, 0.2 * k, dl, 2); break;
      case 'cloth': this.puff(d, 'lowpass', 1100 * p, 520 * p, 0.085, 0.45 * k, dl, 0.4); break;
      case 'crystal': this.chime(d, mtof(88 + PENTA[(Math.random() * 5) | 0]) * p, 0.14 * k, dl, 0.5); break;
      case 'water': this.tone(d, 'sine', 620 * p, 1500 * p, 0.05, 0.22 * k, dl); this.puff(d, 'bandpass', 1900, 900, 0.09, 0.2 * k, dl, 0.8); break;
    }
  }
  step(m: Mat, at?: V3, soft = 1) { if (!this.ctx || !this.gate('step' + (at ? 'e' : ''), 60)) return; const [g, p] = this.spot(at); if (g < 0.02) return; this.stepN++; this.tap(this.bus(0.3 * g * soft, p + (this.stepN & 1 ? 0.07 : -0.07)), m, 1, 1.18 * rnd(0.92, 1.1) * (this.stepN & 1 ? 1 : 1.07)); }
  dig(m: Mat, prog: number, at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at); this.tap(this.bus(0.62 * g, p), m, 1, (0.95 + prog * 0.4) * rnd(0.96, 1.05)); }
  breakBlock(m: Mat, at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at), d = this.bus(0.72 * g, p); for (let i = 0; i < 4; i++) this.tap(d, m, 0.85 - i * 0.17, rnd(0.9, 1.35) * (1 - i * 0.05), i * 0.028 + Math.random() * 0.012); this.tone(d, 'sine', 520, 980, 0.07, 0.24, 0.01); }
  place(m: Mat, at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at), d = this.bus(0.75 * g, p); this.tap(d, m, 1, 0.88 * rnd(0.97, 1.04)); this.tone(d, 'sine', 300, 560, 0.055, 0.3, 0.012); }
  deny() { if (!this.ctx || !this.gate('deny', 220)) return; const d = this.bus(0.4, 0); this.tone(d, 'triangle', 330, 300, 0.06, 0.3); this.tone(d, 'triangle', 262, 240, 0.09, 0.3, 0.075); }
  pickup() { if (!this.ctx) return; const n = performance.now(); this.combo = n - this.comboT < 900 ? Math.min(14, this.combo + 1) : 0; this.comboT = n; const m = 81 + PENTA[this.combo % 5] + 12 * Math.floor(this.combo / 5) * 0.999; const d = this.bus(0.42, 0); this.tone(d, 'sine', mtof(m) * 0.82, mtof(m), 0.055, 0.32); this.tone(d, 'sine', mtof(m + 12), mtof(m + 12), 0.05, 0.1, 0.02); }
  jump() { if (!this.ctx) return; this.tone(this.bus(0.34, 0), 'sine', 430 * rnd(0.95, 1.05), 930, 0.095, 0.4); }
  land(m: Mat, hard = 0.4) { if (!this.ctx) return; const d = this.bus(0.4 + hard * 0.4, 0); this.tap(d, m, 1, 0.8); this.tone(d, 'sine', 240, 130, 0.07, 0.35 * (0.5 + hard)); }
  swing() { if (!this.ctx || !this.gate('swing', 110)) return; this.puff(this.bus(0.2, 0), 'bandpass', 1700, 4200, 0.09, 0.42, 0, 0.9); }
  hurt() { if (!this.ctx) return; const d = this.bus(0.5, 0); this.tone(d, 'triangle', 1320, 1650, 0.05, 0.35); this.tone(d, 'triangle', 1600, 820, 0.15, 0.35, 0.05); }
  splash(big = 1, at?: V3) { if (!this.ctx || !this.gate('splash', 130)) return; const [g, p] = this.spot(at), d = this.bus(0.5 * g * big, p); this.puff(d, 'bandpass', 2600, 900, 0.2, 0.42, 0, 0.7); for (let i = 0; i < 4; i++) this.tone(d, 'sine', rnd(600, 1000), rnd(1300, 2100), 0.045, 0.18, 0.04 + i * 0.045 * Math.random() * 1.5); }
  door(at?: V3) { if (!this.ctx || !this.gate('door', 700)) return; const [g, p] = this.spot(at), d = this.bus(0.4 * g, p); for (let i = 0; i < 5; i++) this.tone(d, 'sawtooth', 640 + i * 60 + rnd(-20, 20), 700 + i * 65, 0.032, 0.05, i * 0.036); this.tap(d, 'wood', 0.7, 0.9, 0.23); }
  ignite(at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at), d = this.bus(0.5 * g, p); this.puff(d, 'bandpass', 900, 3400, 0.16, 0.4, 0, 0.7); this.chime(d, mtof(91), 0.1, 0.1, 0.5); }
  /* the wider world */
  hoof(m: Mat, run: number) { if (!this.ctx) return; this.stepN++; const d = this.bus(0.34, this.stepN & 1 ? 0.06 : -0.06); this.tap(d, m === 'grass' ? 'dirt' : m, 0.9, 0.72 + run * 0.1); this.tone(d, 'triangle', 410 * rnd(0.95, 1.05), 300, 0.03, 0.22); this.tap(d, m === 'grass' ? 'dirt' : m, 0.5, 0.9, 0.05); }
  whinny(at?: V3, k = 1) { if (!this.ctx || !this.gate('whinny', 700)) return; const [g, p] = this.spot(at); if (g < 0.03) return; const d = this.bus(0.3 * g * k, p); for (let i = 0; i < 9; i++) { const f = 1500 - i * 78 + (i & 1 ? 130 : -60); this.tone(d, 'sawtooth', f, f * 0.93, 0.055, 0.1, i * 0.052, 0.012); this.tone(d, 'triangle', f * 0.5, f * 0.48, 0.055, 0.22, i * 0.052, 0.012); } }
  meow(at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at); if (g < 0.03) return; const d = this.bus(0.2 * g, p), f = rnd(1050, 1250); this.tone(d, 'triangle', f * 0.8, f * 1.25, 0.12, 0.35, 0, 0.03); this.tone(d, 'triangle', f * 1.25, f * 0.72, 0.2, 0.35, 0.11, 0.02); }
  roar(at?: V3) { if (!this.ctx || !this.gate('roar', 900)) return; const [g, p] = this.spot(at), d = this.bus(0.5 * Math.max(0.15, g), p); this.tone(d, 'sawtooth', 240, 540, 0.16, 0.2, 0, 0.05); this.tone(d, 'sawtooth', 540, 200, 0.42, 0.2, 0.15, 0.03); this.tone(d, 'triangle', 480, 1050, 0.16, 0.25, 0, 0.05); this.tone(d, 'triangle', 1050, 390, 0.4, 0.25, 0.15, 0.03); this.puff(d, 'bandpass', 1300, 500, 0.55, 0.3, 0.03, 0.8); }
  flap(k = 1) { if (!this.ctx || !this.gate('flap', 130)) return; const d = this.bus(0.26 * k, 0); this.puff(d, 'lowpass', 900, 260, 0.17, 0.6, 0, 0.6); this.puff(d, 'bandpass', 2300, 900, 0.09, 0.16, 0.02, 0.7); }
  coin(n = 1) { if (!this.ctx) return; const d = this.bus(0.4, 0); for (let i = 0; i < Math.min(5, n); i++) { this.tone(d, 'sine', 2300 * rnd(0.96, 1.06), 2250, 0.09, 0.2, i * 0.055); this.tone(d, 'triangle', 3420, 3380, 0.05, 0.09, i * 0.055 + 0.01); } }
  burner() { if (!this.ctx || !this.gate('burner', 900)) return; this.puff(this.bus(0.3, 0), 'bandpass', 700, 1100, 0.9, 0.4, 0, 0.5); }
  /** a thread laid on the needle: ember, dew, gale, root, moon each have a note of their own */
  thread(i: number) { if (!this.ctx) return; const d = this.bus(0.42, 0), n = [74, 78, 81, 69, 85][i] ?? 74; this.chime(d, mtof(n), 0.24, 0, 0.7); this.tone(d, 'triangle', mtof(n - 12), mtof(n - 12) * 1.01, 0.12, 0.14); this.puff(d, 'highpass', 5000, 7000, 0.05, 0.12); }
  cast(a: number, b: number) {
    if (!this.ctx) return; const d = this.bus(0.6, 0), N = [74, 78, 81, 69, 85]; [N[a], N[b], N[a] + 12, N[b] + 12].forEach((n, i) => this.chime(d, mtof(n), 0.17 - i * 0.02, i * 0.05, 1));
    for (const q of a === b ? [a] : [a, b]) { if (q === 0) { this.puff(d, 'bandpass', 700, 2600, 0.3, 0.5, 0.02, 0.6); this.puff(d, 'highpass', 3800, 5200, 0.03, 0.4, 0.12); } else if (q === 1) for (let i = 0; i < 6; i++) this.tone(d, 'sine', rnd(700, 1200), rnd(1500, 2400), 0.05, 0.16, i * 0.045); else if (q === 2) this.puff(d, 'bandpass', 900, 3600, 0.42, 0.55, 0, 0.8); else if (q === 3) { this.tone(d, 'triangle', 130, 260, 0.26, 0.45); for (let i = 0; i < 4; i++) this.tap(d, i & 1 ? 'dirt' : 'wood', 0.6, 0.7 + i * 0.12, i * 0.055); } else for (let i = 0; i < 5; i++) this.chime(d, mtof(93 + PENTA[i]), 0.06, 0.1 + i * 0.06, 0.9); }
  }
  whistle() { if (!this.ctx) return; const d = this.bus(0.4, 0); this.tone(d, 'sine', 1500, 2300, 0.14, 0.3, 0, 0.02); this.tone(d, 'sine', 2300, 1700, 0.09, 0.3, 0.15, 0.01); this.tone(d, 'sine', 1700, 2700, 0.2, 0.32, 0.25, 0.02); }
  fizzle() { if (!this.ctx || !this.gate('fizzle', 260)) return; const d = this.bus(0.4, 0); this.tone(d, 'triangle', 740, 300, 0.16, 0.25); this.puff(d, 'highpass', 5200, 2800, 0.16, 0.18); }
  /** three, and one, from a long way down */
  knock() { if (!this.ctx) return; const d = this.bus(0.9, 0); for (const t of [0, 0.34, 0.68, 1.3]) { this.tone(d, 'sine', 92, 58, 0.24, 0.7, t); this.tone(d, 'triangle', 184, 110, 0.09, 0.22, t); this.puff(d, 'lowpass', 420, 160, 0.09, 0.5, t); } }
  /** the sound of remembering: a held chord that opens, and closes again */
  echo(on: boolean) { if (!this.ctx) return; const d = this.bus(0.34, 0), N = on ? [50, 57, 62, 66, 69, 74] : [74, 69, 62, 57]; N.forEach((n, i) => { this.tone(d, 'sine', mtof(n), mtof(n) * 1.002, on ? 5.5 : 2.2, 0.16, i * 0.12, on ? 0.7 : 0.05); this.chime(d, mtof(n + 12), 0.05, i * 0.14, 1.8); }); this.puff(d, 'bandpass', on ? 300 : 2400, on ? 2600 : 300, 1.4, 0.16, 0, 0.7); }
  gateway() { if (!this.ctx) return; const d = this.bus(0.6, 0); for (let i = 0; i < 12; i++) this.chime(d, mtof(66 + [0, 4, 6, 7, 11, 12, 16, 18, 19, 23, 24, 28][i]), 0.1, i * 0.055, 1.6); this.puff(d, 'bandpass', 400, 4200, 0.8, 0.35, 0, 0.6); }
  /** a new place on the map */
  arrive() { if (!this.ctx) return; const d = this.bus(0.5, 0); [[62, 69], [66, 74], [69, 78], [74, 81, 86]].forEach((c, i) => c.forEach((n) => this.chime(d, mtof(n), 0.14, i * 0.17, 1.6))); }
  /* tiny voices */
  sheep(at?: V3) { this.bleat(at, rnd(700, 820), 0.34, 17); }
  private bleat(at: V3 | undefined, f: number, dur: number, wob: number) { if (!this.ctx) return; const [g, p] = this.spot(at); if (g < 0.03) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), b = c.createBiquadFilter(), a = c.createGain(), am = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.09, t + dur * 0.3); o.frequency.linearRampToValueAtTime(f * 0.86, t + dur); l.frequency.value = wob; lg.gain.value = 0.42; l.connect(lg); lg.connect(am.gain); am.gain.value = 0.58; b.type = 'bandpass'; b.frequency.value = 1750; b.Q.value = 1.7; a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(0.42, t + 0.03); a.gain.setValueAtTime(0.42, t + dur * 0.6); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(b); b.connect(am); am.connect(a); a.connect(this.bus(0.42 * g, p)); o.start(t); l.start(t); o.stop(t + dur + 0.05); l.stop(t + dur + 0.05); }
  hen(at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at); if (g < 0.03) return; const d = this.bus(0.24 * g, p), n = 2 + ((Math.random() * 3) | 0); for (let i = 0; i < n; i++) { const f = i === n - 1 && Math.random() < 0.5 ? 1500 : 1050; this.tone(d, 'triangle', f * rnd(0.95, 1.08), f * 0.74, i === n - 1 ? 0.1 : 0.045, 0.45, i * 0.1 + Math.random() * 0.02); this.puff(d, 'bandpass', 2700, 1900, 0.03, 0.2, i * 0.1, 3); } }
  /** nonsense mumble for villagers */
  babble(at: V3, voice: number, syll = 6) { if (!this.ctx) return; const [g, p] = this.spot(at), d = this.bus(0.32 * g, p); const f = 560 + voice * 95; for (let i = 0; i < syll; i++) { const k = f * Math.pow(2, PENTA[(Math.random() * 5) | 0] / 12) * (i === syll - 1 ? 1.2 : 1), t = i * 0.085 + Math.random() * 0.018; this.tone(d, 'triangle', k, k * rnd(0.88, 1.14), 0.068, 0.34, t, 0.01); this.tone(d, 'sine', k * 2, k * rnd(1.8, 2.3), 0.05, 0.13, t, 0.008); } }
  gloamHop(at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at); if (g < 0.03) return; const d = this.bus(0.3 * g, p); this.tone(d, 'sine', 210, 420, 0.09, 0.4); this.tone(d, 'sine', 318, 250, 0.08, 0.16, 0.05); }
  gloamPop(at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at), d = this.bus(0.6 * g, p); this.tone(d, 'sine', 900, 180, 0.13, 0.4); this.puff(d, 'bandpass', 2400, 600, 0.2, 0.34, 0.02, 0.8); [0, 4, 7].forEach((n, i) => this.chime(d, mtof(84 + n), 0.09, 0.06 + i * 0.05, 0.4)); }
  bonk(at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at), d = this.bus(0.55 * g, p); this.tone(d, 'triangle', 620, 300, 0.07, 0.42); this.puff(d, 'lowpass', 2100, 700, 0.05, 0.4); }
  munch() { if (!this.ctx) return; const d = this.bus(0.45, 0); for (let i = 0; i < 4; i++) { this.puff(d, 'bandpass', rnd(1700, 2700), 1200, 0.045, 0.45, i * 0.11, 1.4); this.tone(d, 'triangle', 420, 330, 0.03, 0.12, i * 0.11); } this.chime(d, mtof(88), 0.09, 0.5, 0.4); }
  ui(k: 'tick' | 'open' | 'close' = 'tick') { if (!this.ctx) return; const d = this.bus(0.26, 0); if (k === 'tick') this.tone(d, 'triangle', 1500, 1300, 0.024, 0.32); else { const u = k === 'open'; this.puff(d, 'bandpass', u ? 1400 : 3000, u ? 3200 : 1300, 0.09, 0.3, 0, 0.8); this.tone(d, 'sine', u ? 700 : 1050, u ? 1050 : 700, 0.07, 0.22, 0.02); } }
  shutter() { if (!this.ctx) return; const d = this.bus(0.5, 0); this.puff(d, 'highpass', 3000, 5200, 0.035, 0.5, 0, 0.8); this.puff(d, 'highpass', 2400, 3600, 0.05, 0.4, 0.09, 0.8); this.tap(d, 'metal', 0.4, 1.4, 0.01); }
  craft() { if (!this.ctx) return; const d = this.bus(0.5, 0); this.tap(d, 'wood', 0.8, 1.2); this.tap(d, 'wood', 0.8, 1.35, 0.09); this.tap(d, 'metal', 0.8, 1.1, 0.18); [79, 83, 86, 91].forEach((n, i) => this.chime(d, mtof(n), 0.15, 0.24 + i * 0.065, 0.55)); }
  quest() { if (!this.ctx) return; const d = this.bus(0.55, 0); [74, 78, 81, 86, 85, 90].forEach((n, i) => this.chime(d, mtof(n), 0.18, i * 0.105 + (i > 3 ? 0.08 : 0), 0.9)); }
  fanfare() { if (!this.ctx) return; const d = this.bus(0.7, 0); [[62, 69, 74], [67, 71, 79], [69, 76, 81], [74, 78, 86, 90]].forEach((ch, i) => ch.forEach((n, j) => { this.chime(d, mtof(n), 0.2, i * 0.34 + j * 0.03, 1.8); this.tone(d, 'triangle', mtof(n - 12), mtof(n - 12), i === 3 ? 2.2 : 0.4, 0.07, i * 0.34, 0.03); })); for (let i = 0; i < 16; i++) this.chime(d, mtof(86 + PENTA[i % 5] + 12 * ((i / 10) | 0)), 0.055, 1.35 + i * 0.07, 0.7); }
  firework(at?: V3) { if (!this.ctx) return; const [g, p] = this.spot(at), d = this.bus(0.35 * Math.max(0.3, g), p); this.puff(d, 'bandpass', 1300, 500, 0.24, 0.5, 0, 0.7); for (let i = 0; i < 7; i++) this.puff(d, 'highpass', 5200, 6400, 0.02, 0.25, 0.1 + Math.random() * 0.35, 1); this.chime(d, mtof(86 + PENTA[(Math.random() * 5) | 0]), 0.09, 0.02, 0.7); }

  /** per-frame: beds, critter chatter and the music box */
  update(dt: number, env: { water: V3 | null; fire: V3 | null; height: number; cave: number; wind: number; rush?: number }) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, set = (n: string, v: number, pan = 0) => { const b = this.beds[n]; b.g.gain.setTargetAtTime(v, t, 0.35); b.p?.pan.setTargetAtTime(pan, t, 0.2); };
    const gust = 0.5 + 0.5 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1); set('wind', (0.035 + env.height * 0.09) * (0.55 + gust) * (1 - env.cave * 0.75) + (env.rush ?? 0) * 0.13); set('leaves', (0.004 + 0.012 * gust) * env.wind * (1 - env.cave));
    const w = env.water ? this.spot(env.water) : [0, 0]; set('water', w[0] * 0.13, w[1]); const f = env.fire ? this.spot(env.fire) : [0, 0]; set('fire', f[0] * 0.05, f[1]);
    if (env.fire && f[0] > 0.1 && t > this.nextCrackle) { this.nextCrackle = t + rnd(0.05, 0.4); this.puff(this.bus(0.3 * f[0], f[1], this.amb), 'bandpass', rnd(2400, 5200), 2000, 0.012, 0.6, 0, 2); }
    this.nextBird -= dt; if (this.nextBird < 0) { this.nextBird = this.night > 0.5 ? rnd(0.5, 1.5) : rnd(1.8, 5.5); if (env.cave > 0.5) { const d = this.bus(0.2, rnd(-0.6, 0.6), this.sfx); this.tone(d, 'sine', rnd(900, 1500), rnd(1700, 2300), 0.05, 0.3); } else if (this.night > 0.5) this.cricket(); else this.bird(); }
    // music
    if (this.volMus > 0.01) while (this.nextNote < t + 0.25) this.musicStep();
  }
  private bird() { const d = this.bus(rnd(0.05, 0.12), rnd(-0.7, 0.7), this.sfx), f = rnd(3000, 4300), n = 2 + ((Math.random() * 4) | 0), k = Math.random(); for (let i = 0; i < n; i++) { if (k < 0.4) this.tone(d, 'sine', f, f * 1.28, 0.05, 0.5, i * 0.11); else if (k < 0.75) this.tone(d, 'sine', f * (1 + i * 0.07), f * (0.86 + i * 0.07), 0.085, 0.5, i * 0.14); else this.tone(d, 'sine', f * (i & 1 ? 1.18 : 1), f * (i & 1 ? 1.12 : 1.05), 0.038, 0.45, i * 0.065); } }
  private cricket() { const d = this.bus(rnd(0.035, 0.07), rnd(-0.8, 0.8), this.amb), f = rnd(4300, 5000); for (let i = 0; i < 3 + ((Math.random() * 3) | 0); i++) this.tone(d, 'triangle', f, f * 0.99, 0.022, 0.5, i * 0.042); }
  private musicStep() {
    // D lydian-ish by day, B minor by night. One bar = 8 eighths, four-bar phrases, rests are part of the tune.
    const c = this.ctx!, night = this.night > 0.5, e = night ? 0.43 : 0.335, at = Math.max(0, this.nextNote - c.currentTime);
    const chords = night ? [[59, 66, 71, 74], [55, 62, 69, 71], [57, 64, 69, 73], [54, 61, 66, 69]] : [[62, 69, 73, 78], [59, 66, 74, 76], [55, 62, 71, 78], [57, 64, 73, 76]];
    const ph = Math.floor(this.bar / 4), rest = ph % 5 === 4, ch = chords[this.bar % 4], b = this.beat, d = this.mus;
    if (b === 0) { if (this.bar % 8 === 0) { this.motif = Array.from({ length: 8 }, () => (Math.random() < (night ? 0.4 : 0.56) ? (Math.random() * 7) | 0 : -1)); this.motif[0] = 2; } this.tone(d, 'triangle', mtof(ch[0] - 12), mtof(ch[0] - 12), e * 7.6, rest ? 0.04 : 0.07, at, 0.12); this.tone(d, 'sine', mtof(ch[1]), mtof(ch[1]), e * 7, 0.035, at + 0.02, 0.4); this.tone(d, 'sine', mtof(ch[2]), mtof(ch[2]), e * 7, 0.022, at + 0.05, 0.6); }
    if (!rest) {
      if (b % 2 === 0 && Math.random() < (night ? 0.5 : 0.8)) this.chime(d, mtof(ch[(b / 2) % 4] + 12), 0.055, at + rnd(0, 0.012), 1.1);
      const sc = night ? [0, 2, 3, 5, 7, 10, 12] : [0, 2, 4, 6, 7, 9, 12], q = this.motif[(b + (this.bar % 2 ? 0 : 0)) % 8]; const alt = this.bar % 4 === 3 && b > 4;
      if (q >= 0 && !alt) this.chime(d, mtof((night ? 71 : 74) + 12 + sc[(q + (this.bar % 4 === 2 ? 2 : 0)) % 7]), 0.1 * rnd(0.75, 1), at + rnd(0, 0.014), 1.4);
    }
    this.nextNote += e * (b % 2 ? 0.96 : 1.04); this.beat++; if (this.beat >= 8) { this.beat = 0; this.bar++; }
  }
}
export const audio = new TinyAudio();
