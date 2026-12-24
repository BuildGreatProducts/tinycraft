import * as THREE from 'three';
import { Geo, K, RGB } from '../mesh/geo';
import { flat } from '../entities/figure';
import { LAYER } from '../render/pipeline';
import { U } from '../render/globals';
import { World } from '../world/world';

const RN = 5;
/** A dashed ring of stitches that opens on the ground when a spell is cast. */
export class Rings {
  group = new THREE.Group(); private r: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; max: number; size: number; spin: number }[] = []; private head = 0;
  constructor() {
    const pos: number[] = [], ix: number[] = []; const bar = (cx: number, cz: number, ax: number, az: number, l: number, w: number) => { const i = pos.length / 3, px = -az * w, pz = ax * w; pos.push(cx - ax * l + px, 0, cz - az * l + pz, cx + ax * l + px, 0, cz + az * l + pz, cx + ax * l - px, 0, cz + az * l - pz, cx - ax * l - px, 0, cz - az * l - pz); ix.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    for (const [rad, n, l, w] of [[1, 26, 0.075, 0.016], [0.62, 16, 0.075, 0.013]]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, c = Math.cos(a), s = Math.sin(a); if (rad === 1 && i % 2) { const t = 0.7; bar(c * rad, s * rad, -s * t + c * t, c * t + s * t, l, w); bar(c * rad, s * rad, -s * t - c * t, c * t - s * t, l, w); } else bar(c * rad, s * rad, -s, c, l, w); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.2832, b = ((i + 2) / 5) * 6.2832, x = (Math.cos(a) + Math.cos(b)) * 0.31, z = (Math.sin(a) + Math.sin(b)) * 0.31, dx = Math.cos(b) - Math.cos(a), dz = Math.sin(b) - Math.sin(a), q = Math.hypot(dx, dz); bar(x, z, dx / q, dz / q, q * 0.3, 0.01); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
    for (let i = 0; i < RN; i++) { const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), m = new THREE.Mesh(g, mat); m.layers.set(LAYER.FX); m.visible = false; m.renderOrder = 8; m.frustumCulled = false; this.group.add(m); this.r.push({ m, mat, t: 0, max: 1, size: 1, spin: 1 }); }
  }
  cast(x: number, y: number, z: number, c: RGB, size = 1.6, max = 1) { const r = this.r[(this.head = (this.head + 1) % RN)]; r.m.position.set(x, y + 0.06, z); r.t = r.max = max; r.size = size; r.spin = this.head & 1 ? 1 : -1; r.mat.color.setRGB(c[0], c[1], c[2]); r.m.visible = true; }
  update(dt: number) { for (const r of this.r) { if (r.t <= 0) continue; r.t -= dt; const k = 1 - r.t / r.max, s = r.size * (1 - (1 - k) ** 4); r.m.scale.set(s, 1, s); r.m.rotation.y += dt * r.spin * 1.6; r.mat.opacity = Math.min(1, k * 8) * (1 - k) * 1.5; if (r.t <= 0) r.m.visible = false; } }
}

const N = 420;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; s: number; life: number; max: number; g: number }
/** Little tumbling chips. */
export class Chips {
  mesh: THREE.InstancedMesh; private bits: Bit[] = []; private o = new THREE.Object3D(); private c = new THREE.Color(); private head = 0;
  constructor(private w: World) { const g = new Geo(); g.pen(K.STONE, 0.1); g.box(0, 0, 0, 0.5, 0.42, 0.5, 0.16, [1, 1, 1]); this.mesh = new THREE.InstancedMesh(g.build()!, flat(), N); this.mesh.layers.set(LAYER.DYN); this.mesh.frustumCulled = false; for (let i = 0; i < N; i++) { this.bits.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, s: 0, life: 0, max: 1, g: 14 }); this.mesh.setColorAt(i, this.c.setRGB(1, 1, 1)); } this.mesh.count = N; }
  emit(x: number, y: number, z: number, c: RGB, n: number, o: { sp?: number; up?: number; s?: number; g?: number; life?: number; spread?: number } = {}) {
    for (let k = 0; k < n; k++) { const i = (this.head = (this.head + 1) % N), b = this.bits[i], q = o.spread ?? 0.35, sp = o.sp ?? 1.6; b.x = x + (Math.random() * 2 - 1) * q; b.y = y + (Math.random() * 2 - 1) * q; b.z = z + (Math.random() * 2 - 1) * q; const a = Math.random() * 6.28; b.vx = Math.cos(a) * sp * Math.random(); b.vz = Math.sin(a) * sp * Math.random(); b.vy = (o.up ?? 2.6) * (0.4 + Math.random() * 0.8); b.s = (o.s ?? 0.09) * (0.5 + Math.random()); b.life = b.max = (o.life ?? 0.75) * (0.6 + Math.random() * 0.7); b.g = o.g ?? 13; b.rx = Math.random() * 6; b.ry = Math.random() * 6; const v = 0.8 + Math.random() * 0.45; this.mesh.setColorAt(i, this.c.setRGB(Math.sqrt(c[0]) * v, Math.sqrt(c[1]) * v, Math.sqrt(c[2]) * v)); }
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number) { const o = this.o; for (let i = 0; i < N; i++) { const b = this.bits[i]; if (b.life > 0) { b.life -= dt; b.vy -= b.g * dt; const ny = b.y + b.vy * dt; if (b.vy < 0 && this.w.opaque(Math.floor(b.x), Math.floor(ny - 0.02), Math.floor(b.z))) { b.vy *= -0.32; b.vx *= 0.6; b.vz *= 0.6; } else b.y = ny; b.x += b.vx * dt; b.z += b.vz * dt; b.rx += b.vx * dt * 5; b.ry += dt * 3; } const s = b.life > 0 ? b.s * Math.min(1, (b.life / b.max) * 2.6) : 0; o.position.set(b.x, b.y, b.z); o.rotation.set(b.rx, b.ry, 0); o.scale.setScalar(s); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); } this.mesh.instanceMatrix.needsUpdate = true; }
}

const M = 900;
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; s0: number; s1: number; life: number; max: number; r: number; g: number; b: number; a: number; add: number; wob: number }
/** Camera-facing soft sprites: smoke, spray, sparks, fireflies, motes. */
export class Puffs {
  mesh: THREE.Mesh; private p: Puff[] = []; private pos: THREE.InstancedBufferAttribute; private col: THREE.InstancedBufferAttribute; private ex: THREE.InstancedBufferAttribute; private head = 0;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(M * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.pos = at(4); this.col = at(4); this.ex = at(1); g.setAttribute('iPos', this.pos); g.setAttribute('iCol', this.col); g.setAttribute('iAdd', this.ex); g.instanceCount = M; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uSunCol: U.uSunCol, uSky: U.uSky, uNight: U.uNight },
      vertexShader: 'attribute vec4 iPos,iCol; attribute float iAdd; varying vec2 vQ; varying vec4 vCc; varying float vAd; void main(){ vQ=position.xy; vCc=iCol; vAd=iAdd; vec4 mv=viewMatrix*vec4(iPos.xyz,1.0); mv.xy+=position.xy*iPos.w; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uSunCol,uSky; varying vec2 vQ; varying vec4 vCc; varying float vAd; void main(){ float d=dot(vQ,vQ); if(d>1.0) discard; float k=1.0-d; k*=k; if(vAd>0.5){ gl_FragColor=vec4(vCc.rgb*vCc.a*k*k,0.0); } else { float n=0.7+0.3*vQ.y; vec3 c=vCc.rgb*(uSunCol*0.28*n+uSky*0.8); gl_FragColor=vec4(c*vCc.a*k,vCc.a*k); } }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.layers.set(LAYER.FX); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; for (let i = 0; i < M; i++) this.p.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0, life: 0, max: 1, r: 1, g: 1, b: 1, a: 0, add: 0, wob: 0 });
  }
  add(x: number, y: number, z: number, o: Partial<Puff>) { const p = this.p[(this.head = (this.head + 1) % M)]; Object.assign(p, { vx: 0, vy: 0, vz: 0, s0: 0.1, s1: 0.3, max: 1, r: 1, g: 1, b: 1, a: 0.5, add: 0, wob: 0 }, o, { x, y, z }); p.life = p.max; }
  smoke(x: number, y: number, z: number, big = 1) { this.add(x + (Math.random() - 0.5) * 0.15, y, z + (Math.random() - 0.5) * 0.15, { vx: 0.28 + Math.random() * 0.12, vy: 0.62, vz: 0.12, s0: 0.14 * big, s1: 0.85 * big, max: 4.5, r: 0.78, g: 0.78, b: 0.8, a: 0.34, wob: 0.25 }); }
  dust(x: number, y: number, z: number, n = 4, c: RGB = [0.75, 0.66, 0.5]) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; this.add(x + Math.cos(a) * 0.14, y + 0.06, z + Math.sin(a) * 0.14, { vx: Math.cos(a) * 0.75, vy: 0.35 + Math.random() * 0.3, vz: Math.sin(a) * 0.75, s0: 0.05, s1: 0.2, max: 0.5 + Math.random() * 0.25, r: c[0], g: c[1], b: c[2], a: 0.42 }); } }
  spark(x: number, y: number, z: number, c: RGB, v = 1, life = 0.7, s = 0.05) { this.add(x, y, z, { vx: (Math.random() - 0.5) * v, vy: Math.random() * v, vz: (Math.random() - 0.5) * v, s0: s, s1: s * 0.4, max: life, r: c[0], g: c[1], b: c[2], a: 1, add: 1 }); }
  update(dt: number) { const t = performance.now() * 0.001, P = this.pos.array as Float32Array, C = this.col.array as Float32Array, E = this.ex.array as Float32Array; for (let i = 0; i < M; i++) { const p = this.p[i], o = i * 4; if (p.life <= 0) { P[o + 3] = 0; P[o + 1] = -99; continue; } p.life -= dt; p.x += (p.vx + Math.sin(t * 1.7 + i) * p.wob) * dt; p.y += (p.vy + Math.sin(t * 1.1 + i * 2.1) * p.wob * 0.5) * dt; p.z += (p.vz + Math.cos(t * 1.4 + i * 1.3) * p.wob) * dt; const k = 1 - Math.max(0, p.life) / p.max; P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(k); const f = Math.min(1, k * 7) * (1 - k); C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; C[o + 3] = p.a * (p.add ? Math.min(1, k * 6) * Math.min(1, (1 - k) * 3) : f * 1.3); E[i] = p.add; } this.pos.needsUpdate = this.col.needsUpdate = this.ex.needsUpdate = true; }
}

/** Ambient life: falling leaves, birds, sails, smoke, fireflies. */
export class Birds {
  group = new THREE.Group(); private b: { m: THREE.Group; l: THREE.Object3D; r: THREE.Object3D; a: number; rad: number; h: number; sp: number; f: number }[] = [];
  constructor(n = 7) { const mat = flat(); for (let i = 0; i < n; i++) { const m = new THREE.Group(); const g = new Geo(); g.pen(K.CLOTH, 0.05); g.ball(0, 0, 0, 0.055, 0.05, 0.16, [0.93, 0.9, 0.85], 7, 5); g.ball(0, 0.02, 0.15, 0.045, 0.04, 0.05, [0.95, 0.92, 0.88], 6, 4); g.box(0, 0, 0.21, 0.01, 0.01, 0.03, 0.004, [0.85, 0.55, 0.2]); const bm = new THREE.Mesh(g.build()!, mat); bm.layers.set(LAYER.DYN); m.add(bm); const wing = (s: number) => { const p = new THREE.Group(); const q = new Geo(); q.pen(K.CLOTH, 0.05); q.quad([0, 0, 0.07], [s * 0.3, 0.01, 0.03], [s * 0.34, 0, -0.05], [0, 0, -0.08], [0.88, 0.85, 0.8]); q.quad([0, -0.004, -0.08], [s * 0.34, -0.004, -0.05], [s * 0.3, 0.006, 0.03], [0, -0.004, 0.07], [0.7, 0.68, 0.66]); const wm = new THREE.Mesh(q.build()!, mat); wm.layers.set(LAYER.DYN); p.add(wm); m.add(p); return p; }; const l = wing(-1), r = wing(1); this.group.add(m); this.b.push({ m, l, r, a: i * 0.32 + Math.random() * 0.2, rad: 15 + Math.random() * 5, h: 47 + Math.random() * 3, sp: 0.2, f: Math.random() * 6 }); } }
  update(t: number, night: number, x = 33, z = 33) { this.group.visible = night < 0.7; for (const b of this.b) { const a = b.a + t * b.sp, r = b.rad + Math.sin(t * 0.21 + b.f) * 3; b.m.position.set(x + Math.cos(a) * r, b.h + Math.sin(t * 0.4 + b.f) * 1.4 - 3, z + Math.sin(a) * r); b.m.rotation.set(0, -a, -0.35); const glide = Math.sin(t * 0.6 + b.f) > 0.2, w = glide ? 0.18 : Math.sin(t * 11 + b.f) * 0.75; b.l.rotation.z = -w; b.r.rotation.z = w; } }
}
export function makeSails(mat: THREE.Material) {
  const g = new Geo(), wood: RGB = [0.42, 0.28, 0.18], cloth: RGB = [0.92, 0.85, 0.7]; g.pen(K.WOOD, 0.1); g.lathe(0, 0, 0, [[0.2, -0.1], [0.26, 0.05], [0.2, 0.2], [0.03, 0.27]], 8, wood);
  // built flat around local y then tipped to face +z
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2, m = new THREE.Matrix4().makeRotationY(a); g.m = m; g.pen(K.WOOD, 0.1); g.box(1.75, 0.1, 0, 1.75, 0.05, 0.05, 0.02, wood); for (let i = 0; i < 6; i++) g.box(1.05 + i * 0.46, 0.12, 0.3, 0.022, 0.018, 0.34, 0.008, wood); g.box(2.2, 0.12, 0.64, 1.2, 0.018, 0.022, 0.008, wood); g.pen(K.CLOTH, 0.05); for (let i = 0; i < 5; i++) { const x0 = 1.07 + i * 0.46, x1 = x0 + 0.42, y = 0.155; g.quad([x0, y, 0.6], [x1, y, 0.6], [x1, y + 0.05, 0.06], [x0, y + 0.05, 0.06], cloth, 1, 1, 0.92, 0.92); } g.m = null; }
  const mesh = new THREE.Mesh(g.build()!, mat); mesh.rotation.x = Math.PI / 2; mesh.layers.set(LAYER.DYN); const spin = new THREE.Group(); spin.add(mesh); return spin;
}
