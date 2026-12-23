import * as THREE from 'three';
import { fbm2, noise2 } from '../core/rng';
import { backdropMaterial } from './materials';

/** Blue, half-lost mountains far beneath the diorama. */
export function makeBackdrop() {
  const N = 240, S = 1300, pos = new Float32Array((N + 1) ** 2 * 3), ix: number[] = [];
  const hf = (x: number, z: number) => { const r = Math.abs(noise2(x * 0.011 + 9, z * 0.011, 3) * 2 - 1), q = Math.abs(noise2(x * 0.027, z * 0.027 + 4, 4) * 2 - 1); const ridge = (1 - r) ** 2 * 0.65 + (1 - q) ** 2 * 0.25 + fbm2(x * 0.05, z * 0.05, 4, 5) * 0.4; const d = Math.hypot(x - 40, z - 40); return -96 + ridge * (34 + Math.min(1, Math.max(0, (d - 90) / 260)) * 42); };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i / N - 0.5) * S + 40, z = (j / N - 0.5) * S + 40, o = (j * (N + 1) + i) * 3; pos[o] = x; pos[o + 1] = hf(x, z); pos[o + 2] = z; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; ix.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, backdropMaterial()); m.layers.set(2); m.frustumCulled = false; return m;
}
