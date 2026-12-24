import * as THREE from 'three';

/** Uniforms shared by every material. */
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() },
  uSunCol: { value: new THREE.Color(3, 2.6, 2.0) },
  uSky: { value: new THREE.Color(0.55, 0.65, 0.8) },
  uGnd: { value: new THREE.Color(0.3, 0.26, 0.2) },
  uFog: { value: new THREE.Color(0.5, 0.6, 0.68) },
  uFogLow: { value: new THREE.Color(0.4, 0.5, 0.58) },
  uNight: { value: 0 },
  uVolA: { value: null as THREE.Texture | null },
  uVolB: { value: null as THREE.Texture | null },
  uShadow: { value: null as THREE.Texture | null },
  uShadowDyn: { value: null as THREE.Texture | null },
  uShadowM: { value: new THREE.Matrix4() },
  uShadowTexel: { value: 1 / 2048 },
  uShadowSpan: { value: 60 },
  uDetail: { value: null as THREE.Texture | null },
  uFocusDist: { value: 60 },
  uCutPos: { value: new THREE.Vector3() },
  uCutDir: { value: new THREE.Vector3(0, 1, 0) },
  uCut: { value: 0 },
  uWind: { value: 1 },
  /** small light carried by the player: xyz + strength */
  uCarry: { value: new THREE.Vector4(0, -99, 0, 0) },
  /** up to four spell lights: where and how far, and what colour */
  uPulse: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -99, 0, 0)) }, uPulseC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  uSoft: { value: 16 }, uClear: { value: 0 },
  /** where there is rock below (256 blocks, repeating), which chunks have full detail (128, repeating), and the window both slide in: centre x,z, half size, far radius */
  uLand: { value: null as THREE.Texture | null }, uCover: { value: null as THREE.Texture | null }, uWin: { value: new THREE.Vector4(0, 0, 60, 160) }, uFoc: { value: new THREE.Vector3() },
  /** block being worked on: xyz + progress; hovered block: xyz + strength */
  uMine: { value: new THREE.Vector4(0, -99, 0, 0) },
  uHover: { value: new THREE.Vector4(0, -99, 0, 0) },
};

/** Tiling detail map: r grain, g blotch, b streaks, a height. Generated once on the CPU. */
export function makeDetailTexture(size = 512) {
  const lat = (n: number, seed: number) => { const a = new Float32Array(n * n); let s = seed * 7919 + 1; for (let i = 0; i < a.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; a[i] = ((s >>> 8) & 0xffff) / 65535; } return a; };
  const sample = (g: Float32Array, n: number, u: number, v: number) => { const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const q = (i: number, j: number) => g[(((yi + j) % n) + n) % n * n + ((((xi + i) % n) + n) % n)]; return (q(0, 0) * (1 - fx) + q(1, 0) * fx) * (1 - fy) + (q(0, 1) * (1 - fx) + q(1, 1) * fx) * fy; };
  const G = [8, 16, 32, 64, 128, 256].map((n, i) => ({ n, g: lat(n, i + 3) })), F = [6, 12, 24, 48].map((n, i) => ({ n, g: lat(n, i + 30) })), S = [4, 12, 40].map((n, i) => ({ n, g: lat(n * 8, i + 60) }));
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, o = (y * size + x) * 4;
    let grain = 0, a = 0.5, t = 0; for (let i = 2; i < 6; i++) { grain += sample(G[i].g, G[i].n, u, v) * a; t += a; a *= 0.72; } grain /= t;
    let bl = 0; a = 0.5; t = 0; for (const f of F) { bl += sample(f.g, f.n, u, v) * a; t += a; a *= 0.55; } bl /= t;
    let ridge = 0; a = 0.6; t = 0; for (let i = 0; i < 4; i++) { const r = 1 - Math.abs(sample(G[i].g, G[i].n, u, v) * 2 - 1); ridge += r * r * a; t += a; a *= 0.6; } ridge /= t;
    const h = grain * 0.55 + (1 - ridge) * 0.45;
    d[o] = grain * 255; d[o + 1] = bl * 255; d[o + 2] = ridge * 255; d[o + 3] = h * 255;
  }
  void S;
  const tex = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}
