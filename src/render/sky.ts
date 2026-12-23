import * as THREE from 'three';
import { U } from './globals';
import { lerp, smooth } from '../core/rng';

interface Key { t: number; sun: number[]; sky: number[]; gnd: number[]; fog: number[]; low: number[]; exp: number; night: number; warm: number }
/** Day palette. t in 0..1, 0.25 sunrise, 0.5 noon, 0.75 sunset. */
const KEYS: Key[] = [
  { t: 0.0, sun: [0.30, 0.42, 0.72], sky: [0.085, 0.13, 0.235], gnd: [0.04, 0.05, 0.075], fog: [0.045, 0.075, 0.13], low: [0.03, 0.055, 0.10], exp: 1.35, night: 1, warm: 0 },
  { t: 0.2, sun: [0.30, 0.40, 0.68], sky: [0.10, 0.145, 0.25], gnd: [0.05, 0.055, 0.08], fog: [0.07, 0.10, 0.16], low: [0.05, 0.075, 0.12], exp: 1.3, night: 1, warm: 0 },
  { t: 0.265, sun: [3.0, 1.55, 0.75], sky: [0.42, 0.42, 0.55], gnd: [0.22, 0.17, 0.15], fog: [0.62, 0.50, 0.46], low: [0.44, 0.42, 0.47], exp: 1.05, night: 0.35, warm: 0.7 },
  { t: 0.35, sun: [3.9, 3.0, 1.95], sky: [0.50, 0.60, 0.74], gnd: [0.27, 0.23, 0.18], fog: [0.39, 0.49, 0.57], low: [0.25, 0.36, 0.45], exp: 1.0, night: 0, warm: 0.25 },
  { t: 0.5, sun: [4.0, 3.5, 2.8], sky: [0.52, 0.64, 0.80], gnd: [0.29, 0.25, 0.20], fog: [0.36, 0.49, 0.60], low: [0.22, 0.35, 0.46], exp: 1.0, night: 0, warm: 0 },
  { t: 0.64, sun: [3.9, 3.05, 2.1], sky: [0.50, 0.60, 0.78], gnd: [0.28, 0.23, 0.18], fog: [0.36, 0.47, 0.56], low: [0.22, 0.33, 0.43], exp: 1.0, night: 0, warm: 0.1 },
  { t: 0.735, sun: [3.6, 1.7, 0.7], sky: [0.42, 0.40, 0.55], gnd: [0.22, 0.16, 0.14], fog: [0.60, 0.44, 0.40], low: [0.36, 0.34, 0.43], exp: 1.05, night: 0.4, warm: 0.9 },
  { t: 0.80, sun: [0.42, 0.42, 0.66], sky: [0.15, 0.18, 0.32], gnd: [0.07, 0.07, 0.10], fog: [0.13, 0.15, 0.24], low: [0.09, 0.115, 0.19], exp: 1.25, night: 0.95, warm: 0.2 },
  { t: 1.0, sun: [0.30, 0.42, 0.72], sky: [0.085, 0.13, 0.235], gnd: [0.04, 0.05, 0.075], fog: [0.045, 0.075, 0.13], low: [0.03, 0.055, 0.10], exp: 1.35, night: 1, warm: 0 },
];
export const skyState = { exp: 1, warm: 0, night: 0 };
const tmp = new THREE.Vector3();
export function applySky(t: number) {
  t = ((t % 1) + 1) % 1; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = smooth(a.t, b.t, t); const set = (c: { value: THREE.Color }, x: number[], y: number[]) => c.value.setRGB(lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k), THREE.LinearSRGBColorSpace);
  set(U.uSunCol, a.sun, b.sun); set(U.uSky, a.sky, b.sky); set(U.uGnd, a.gnd, b.gnd); set(U.uFog, a.fog, b.fog); set(U.uFogLow, a.low, b.low); U.uNight.value = lerp(a.night, b.night, k); skyState.exp = lerp(a.exp, b.exp, k) * 0.44; skyState.warm = lerp(a.warm, b.warm, k); skyState.night = U.uNight.value;
  // the sun rises over the woods, swings past the viewer's left shoulder and sets behind the crag; the moon takes the night shift
  const day = t > 0.235 && t < 0.775; const f = day ? (t - 0.235) / 0.54 : ((t + 1 - 0.775) % 1) / 0.46; const az = day ? lerp(0.25, 2.75, f) : lerp(0.7, 2.3, f); const el = day ? 0.26 + Math.sin(f * Math.PI) * 0.62 : 0.55 + Math.sin(f * Math.PI) * 0.35;
  tmp.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); U.uSunDir.value.copy(tmp).normalize();
}
