import * as THREE from 'three';
import { fbm2, noise2 } from '../core/rng';
import { backdropMaterial } from './materials';

/** the drowned country repeats every so often, so the same mesh can follow the traveller for ever */
const PER = 650, REP = 3, N = 100;
/** Blue, half-lost mountains far beneath the lands. */
export function makeBackdrop() {
  const raw = (x: number, z: number) => { const r = Math.abs(noise2(x * 0.011 + 9, z * 0.011, 3) * 2 - 1), q = Math.abs(noise2(x * 0.027, z * 0.027 + 4, 4) * 2 - 1); return -96 + ((1 - r) ** 2 * 0.65 + (1 - q) ** 2 * 0.25 + fbm2(x * 0.05, z * 0.05, 4, 5) * 0.4) * 56; };
  const s = (t: number) => { t = Math.max(0, Math.min(1, (t - 0.72) / 0.28)); return t * t * (3 - 2 * t); }, h = new Float32Array(N * N); // cross-fade the last quarter into the start so the edges meet
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i / N) * PER, z = (j / N) * PER, a = s(i / N), b = s(j / N); h[j * N + i] = (raw(x, z) * (1 - a) + raw(x - PER, z) * a) * (1 - b) + (raw(x, z - PER) * (1 - a) + raw(x - PER, z - PER) * a) * b; }
  const T = N * REP, pos = new Float32Array((T + 1) ** 2 * 3), nor = new Float32Array((T + 1) ** 2 * 3), ix: number[] = [], e = PER / N, H = (i: number, j: number) => h[(((j % N) + N) % N) * N + (((i % N) + N) % N)];
  for (let j = 0; j <= T; j++) for (let i = 0; i <= T; i++) { const o = (j * (T + 1) + i) * 3; pos[o] = i * e - (PER * REP) / 2; pos[o + 1] = H(i, j); pos[o + 2] = j * e - (PER * REP) / 2; const nx = H(i - 1, j) - H(i + 1, j), nz = H(i, j - 1) - H(i, j + 1), l = Math.hypot(nx, 2 * e, nz); nor[o] = nx / l; nor[o + 1] = (2 * e) / l; nor[o + 2] = nz / l; }
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const a = j * (T + 1) + i; ix.push(a, a + T + 1, a + 1, a + 1, a + T + 1, a + T + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, backdropMaterial()); m.layers.set(2); m.frustumCulled = false; return m;
}
export function moveBackdrop(m: THREE.Object3D, x: number, z: number) { m.position.set(Math.round(x / PER) * PER + PER / 2, 0, Math.round(z / PER) * PER + PER / 2); }
