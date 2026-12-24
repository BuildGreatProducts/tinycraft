import * as THREE from 'three';
import type { RGB } from '../mesh/geo';
import { U } from '../render/globals';
import { spellSheet } from '../ui/icons';

/**
 * Everything that glows, puffs, sews or bursts is drawn here, in a pass of its own after the solid world.
 * Because the world is finished by then, every effect can look at how far away the ground is: particles melt into it instead of cutting it,
 * sigils drape over steps and grass, and thread that dips below the turf really disappears.
 */
type V3 = [number, number, number];
const S = { uNow: { value: 0 }, tDepth: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 1 }, uFwd: { value: new THREE.Vector3() }, uDetail: U.uDetail, uSunCol: U.uSunCol, uSky: U.uSky, uNight: U.uNight, tGlyph: { value: null as THREE.Texture | null } };
const HEAD = /* glsl */ `precision highp float; uniform float uNow, uNear, uFar, uNight; uniform vec2 uRes; uniform sampler2D tDepth, uDetail; uniform vec3 uSunCol, uSky;
float ground(){ float d=texture2D(tDepth,gl_FragCoord.xy/uRes).x; return uNear*uFar/(uFar-d*(uFar-uNear)); }
float hsh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
`;
const BLEND = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation } as const;

/* ================================================================ particles, moved by the graphics card */
export const P = { GLOW: 0, SPARK: 1, SMOKE: 2, STITCH: 3, FLAME: 4, PETAL: 5, SHARD: 6, DROP: 7, RING: 8, STAR: 9, MOTE: 10, HEART: 11, LINT: 12 } as const;
/** one particle. Colours above 1 bloom. `drag` below 0 speeds up instead, for things being pulled in */
export interface Bit { x: number; y: number; z: number; vx?: number; vy?: number; vz?: number; k?: number; life?: number; wait?: number; c?: RGB; c1?: RGB; a?: number; s0?: number; s1?: number; g?: number; drag?: number; curl?: number; spin?: number; stretch?: number; /** circle round x,z at this many turns a second, closing to `shut` times the distance */ round?: [number, number, number, number] }
const N = 6000, F = 28;
class Particles {
  mesh: THREE.Mesh; private buf: THREE.InstancedInterleavedBuffer; private a: Float32Array; private head = 0; private lo = 1e9; private hi = -1;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new Float32Array(N * F); for (let i = 0; i < N; i++) { this.a[i * F + 3] = -99; this.a[i * F + 7] = 0.01; } this.buf = new THREE.InstancedInterleavedBuffer(this.a, F, 1); this.buf.setUsage(THREE.DynamicDrawUsage); 'ABCDEFG'.split('').forEach((n, i) => g.setAttribute('a' + n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); g.instanceCount = N;
    const m = new THREE.ShaderMaterial({ ...BLEND, uniforms: S, vertexShader: /* glsl */ `precision highp float; attribute vec4 aA,aB,aC,aD,aE,aF,aG; uniform float uNow; uniform vec2 uRes; varying vec2 vQ; varying vec4 vC; varying vec4 vI; varying float vZ, vS;
      vec3 swirl(vec3 p,float t){ return vec3(sin(p.y*1.7+t*1.3)+cos(p.z*1.3-t*0.9),(sin(p.z*1.9+t*1.1)+cos(p.x*1.5-t*1.2))*0.7,sin(p.x*1.6+t*0.8)+cos(p.y*1.2-t*1.4))*0.5; }
      void main(){
        float t=uNow-aA.w, life=aB.w, k=t/life; if(t<0.0||k>=1.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
        float dr=aE.w, g=aE.z; vec3 p, v;
        if(abs(dr)<0.01){ p=aA.xyz+aB.xyz*t; p.y+=0.5*g*t*t; v=aB.xyz+vec3(0.0,g*t,0.0); }
        else { float e=exp(-dr*t), d=(1.0-e)/dr, gt=g/dr; p=aA.xyz+aB.xyz*d; p.y+=gt*(t-d); v=aB.xyz*e; v.y+=gt*(1.0-e); }
        if(aG.z!=0.0||aG.w!=1.0){ vec2 r=p.xz-aG.xy; float an=aG.z*6.2832*t, c=cos(an), s=sin(an), q=mix(1.0,aG.w,k*k*(3.0-2.0*k)); vec2 n=vec2(r.x*c-r.y*s,r.x*s+r.y*c)*q; v.xz+=vec2(-n.y,n.x)*aG.z*6.2832+n*(aG.w-1.0)/life; p.xz=aG.xy+n; }
        if(aF.x>0.0){ vec3 o=aA.xyz*0.8+aF.w*9.0; vec3 w=swirl(o,t*1.6)-swirl(o,0.0); p+=w*aF.x; v+=(swirl(o,t*1.6+0.1)-swirl(o,t*1.6))*aF.x*10.0; }
        float s=mix(aE.x,aE.y,1.0-(1.0-k)*(1.0-k)), a=1.0; vec4 mv=viewMatrix*vec4(p,1.0); float px=s*projectionMatrix[1][1]*uRes.y*0.5/max(-mv.z,0.1); if(px<0.85){ a=max(px/0.85,0.15); s*=0.85/max(px,0.01); }
        vec2 q=position.xy; vec2 dir;
        if(aF.z>0.0){ vec3 w=(viewMatrix*vec4(v,0.0)).xyz; float l=length(w.xy); dir=l>0.001?w.xy/l:vec2(0.0,1.0); q=dir*position.y*s*(1.0+aF.z*l)+vec2(dir.y,-dir.x)*position.x*s; }
        else { float an=aF.w*6.2832+aF.y*t, c=cos(an), sn=sin(an); vec2 b=position.xy; if(aD.w>4.5&&aD.w<5.5){ b.x*=0.25+0.75*abs(cos(aF.y*1.7*t+aF.w*9.0)); } q=vec2(b.x*c-b.y*sn,b.x*sn+b.y*c)*s; }
        mv.xy+=q; vZ=-mv.z; vS=s; vQ=position.xy; float en=min(1.0,k*9.0), ex=min(1.0,(1.0-k)*2.2); vC=vec4(mix(aC.rgb,aD.rgb,k),aC.a*a*en*ex); vI=vec4(aD.w,k,aF.w,t); gl_Position=projectionMatrix*mv;
      }`, fragmentShader: /* glsl */ `${HEAD} varying vec2 vQ; varying vec4 vC; varying vec4 vI; varying float vZ, vS;
      float heart(vec2 p){ p.y=-p.y*0.9+0.18; p.x=abs(p.x); return p.x+p.y>1.0? length(p-vec2(0.25,0.75))-0.3536 : min(length(p-vec2(0.0,1.0)),length(p-0.5*max(p.x+p.y,0.0)))*sign(p.x-p.y); }
      void main(){ float near=clamp((ground()-vZ)/max(vS*0.8,0.03),0.0,1.0); if(near<=0.0) discard; float d2=dot(vQ,vQ), k=vI.y; int K=int(vI.x+0.5); vec3 c=vC.rgb; float a=vC.a*near;
        if(K==0){ if(d2>1.0) discard; float e=1.0-d2; gl_FragColor=vec4(c*a*(e*e*e*0.55+exp(-d2*14.0)*1.1),0.0); }
        else if(K==1){ float w=max(0.0,1.0-abs(vQ.x)), l=1.0-abs(vQ.y); float e=w*w*smoothstep(0.0,0.7,l); gl_FragColor=vec4((c+dot(c,vec3(0.33))*pow(w,5.0)*0.7)*a*e*1.5,0.0); }
        else if(K==2){ if(d2>1.0) discard; vec2 u=vQ*0.13+vI.z*vec2(3.7,7.1); float n=texture2D(uDetail,u+k*0.03).g*0.65+texture2D(uDetail,u*2.7-k*0.05).r*0.5; float body=(1.0-d2)*(0.35+n*1.35); float e=smoothstep(k*0.55,k*0.55+0.42,body); vec2 g=vec2(texture2D(uDetail,u+vec2(0.012,0.0)).g-n,0.0); float lit=0.62+0.38*clamp(vQ.y*0.8-vQ.x*0.35+(n-0.55)*1.6,-1.0,1.0); vec3 l=c*(uSunCol*0.30*lit+uSky*0.85*(0.7+0.3*lit)); a*=e; gl_FragColor=vec4(l*a,a); }
        else if(K==3){ vec2 q=abs(vQ); float x=abs(q.x-q.y), l=max(q.x,q.y); float e=smoothstep(0.34,0.10,x)*smoothstep(0.95,0.78,l); float tw=0.75+0.25*sin((vQ.x+vQ.y)*22.0); gl_FragColor=vec4(c*a*(e*tw*1.25+(1.0-min(1.0,d2))*0.12),0.0); }
        else if(K==4){ float n=texture2D(uDetail,vec2(vQ.x*0.10+vI.z*5.0,vQ.y*0.08-uNow*0.30+vI.z)).r*0.7+texture2D(uDetail,vec2(vQ.x*0.22-vI.z*3.0,vQ.y*0.16-uNow*0.55)).g*0.5; float r=length(vQ*vec2(1.0+0.45*max(vQ.y,0.0),1.0)); float h=(1.0-r)*1.5+(n-0.62)*1.5-k*0.9; float e=smoothstep(0.0,0.28,h); vec3 f=mix(vec3(0.55,0.05,0.01),c,smoothstep(0.02,0.32,h)); f=mix(f,c*1.15+vec3(0.7,0.5,0.10),smoothstep(0.42,1.0,h)); gl_FragColor=vec4(f*a*e,a*e*0.35); }
        else if(K==5){ float r=length(vQ*vec2(1.5,1.0)); float e=smoothstep(1.0,0.86,r+0.22*vQ.y*abs(vQ.x)); if(e<=0.0) discard; float v=smoothstep(0.10,0.0,abs(vQ.x))*0.22; vec3 l=(c-c*v)*(uSunCol*0.27*(0.8+0.3*vQ.y)+uSky*0.8); a*=e; gl_FragColor=vec4(l*a,a); }
        else if(K==6){ float r=abs(vQ.x)*2.1+abs(vQ.y); if(r>1.0) discard; float f=step(0.0,vQ.x)*0.45+step(0.0,vQ.y)*0.2+0.45; float ed=smoothstep(0.72,1.0,r); gl_FragColor=vec4(c*a*(f+ed*0.9),a*0.35); }
        else if(K==7){ float r=length(vQ*vec2(1.25,1.0)+vec2(0.0,0.18*vQ.y)); if(r>1.0) discard; float rim=smoothstep(0.45,1.0,r)*0.9+0.18, hl=smoothstep(0.34,0.10,length(vQ-vec2(-0.25,0.35))); vec3 l=c*(uSunCol*0.24+uSky*0.8); a*=smoothstep(1.0,0.86,r); gl_FragColor=vec4((l*rim+(uSunCol*0.3+uSky*0.5+0.12)*hl)*a,a*0.55); }
        else if(K==8){ float r=sqrt(d2); float e=smoothstep(0.16,0.0,abs(r-0.8)); gl_FragColor=vec4(c*a*e,0.0); }
        else if(K==9){ vec2 q=abs(vQ); float e=max(0.0,1.0-q.x*9.0-q.y*0.95)+max(0.0,1.0-q.y*9.0-q.x*0.95)+exp(-d2*18.0)*0.9; float tw=0.65+0.35*sin(vI.w*19.0+vI.z*40.0); gl_FragColor=vec4(c*a*e*tw,0.0); }
        else if(K==10){ if(d2>1.0) discard; float pu=0.35+0.65*pow(0.5+0.5*sin(vI.w*2.6+vI.z*40.0),2.0); float e=1.0-d2; gl_FragColor=vec4(c*a*pu*(e*e*e*0.35+exp(-d2*22.0)*1.6),0.0); }
        else if(K==11){ float h=heart(vQ); float e=smoothstep(0.06,-0.06,h); gl_FragColor=vec4(c*a*(e*0.85+smoothstep(0.5,0.0,h)*0.18),a*e*0.4); }
        else { float w=sin(vQ.y*3.2+vI.z*20.0+vI.w*2.0)*0.45; float e=smoothstep(0.24,0.06,abs(vQ.x-w))*smoothstep(1.0,0.75,abs(vQ.y)); gl_FragColor=vec4(c*a*e*(0.7+0.3*sin(vQ.y*26.0)),0.0); }
      }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  put(o: Bit, now: number) {
    const i = this.head, a = this.a, b = i * F; this.head = (i + 1) % N; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; const c = o.c ?? [1, 1, 1], e = o.c1 ?? c, r = o.round;
    a[b] = o.x; a[b + 1] = o.y; a[b + 2] = o.z; a[b + 3] = now + (o.wait ?? 0); a[b + 4] = o.vx ?? 0; a[b + 5] = o.vy ?? 0; a[b + 6] = o.vz ?? 0; a[b + 7] = Math.max(0.02, o.life ?? 1); a[b + 8] = c[0]; a[b + 9] = c[1]; a[b + 10] = c[2]; a[b + 11] = o.a ?? 1; a[b + 12] = e[0]; a[b + 13] = e[1]; a[b + 14] = e[2]; a[b + 15] = o.k ?? 0; a[b + 16] = o.s0 ?? 0.1; a[b + 17] = o.s1 ?? o.s0 ?? 0.1; a[b + 18] = o.g ?? 0; a[b + 19] = o.drag ?? 0; a[b + 20] = o.curl ?? 0; a[b + 21] = o.spin ?? 0; a[b + 22] = o.stretch ?? 0; a[b + 23] = Math.random(); if (r) { a[b + 24] = r[0]; a[b + 25] = r[1]; a[b + 26] = r[2]; a[b + 27] = r[3]; } else { a[b + 24] = a[b + 25] = a[b + 26] = 0; a[b + 27] = 1; }
  }
  flush() { if (this.hi < 0) return; this.buf.addUpdateRange(this.lo * F, (this.hi - this.lo + 1) * F); this.buf.needsUpdate = true; this.lo = 1e9; this.hi = -1; }
}

/* ================================================================ thread, wind and fire trails */
export const T = { YARN: 0, WIND: 1, FIRE: 2, LIGHT: 3, VINE: 4 } as const;
export interface Sew { c: RGB; c1?: RGB; w?: number; k?: number; /** seconds to pull through, to hold, and to slip away */ draw?: number; hold?: number; out?: number; wait?: number; a?: number }
const RN = 56, RS = 44;
/** a trail that follows something */
export interface Trail { push(x: number, y: number, z: number): void; end(): void }
class Ribbons {
  mesh: THREE.Mesh; private a: Float32Array; private buf: THREE.InterleavedBuffer; private until = new Float64Array(RN); private busy: boolean[] = Array(RN).fill(false); private ranges = new Set<number>(); private live = new Set<{ i: number; p: V3[]; o: Sew; t: number; len: number; done: boolean; keep: number }>();
  constructor() {
    const F2 = 20, V = RN * RS * 2; this.a = new Float32Array(V * F2); const g = new THREE.BufferGeometry(); this.buf = new THREE.InterleavedBuffer(this.a, F2); this.buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0)); ['aT', 'aC', 'aL', 'aW'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, 4 + i * 4))); g.setAttribute('aU', new THREE.InterleavedBufferAttribute(this.buf, 1, 3));
    const ix: number[] = []; for (let r = 0; r < RN; r++) for (let i = 0; i < RS - 1; i++) { const q = (r * RS + i) * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } g.setIndex(ix); for (let i = 0; i < V; i++) { this.a[i * F2 + 12] = -99; this.a[i * F2 + 13] = 0.01; }
    const m = new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, uniforms: S, vertexShader: /* glsl */ `precision highp float; attribute float aU; attribute vec4 aT,aC,aL,aW; uniform float uNow; uniform vec2 uRes; varying vec4 vC; varying vec4 vP; varying float vZ, vK, vA;
      void main(){ float t=uNow-aL.x; float tot=aL.y+aL.z+aL.w; if(t<0.0||t>tot){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
        float h=aL.y>0.0?clamp(t/aL.y,0.0,1.0):1.0; h=1.0-(1.0-h)*(1.0-h)*(1.0-h); float o=aL.w>0.0?clamp((t-aL.y-aL.z)/aL.w,0.0,1.0):0.0; o=o*o*(3.0-2.0*o);
        vec3 vd=normalize(cameraPosition-position); vec3 s=cross(normalize(aT.xyz+vec3(0.0001)),vd); s/=max(length(s),0.05); float head=h-aU, tail=aU-o; float tp=smoothstep(0.0,0.05,head)*smoothstep(0.0,0.10,tail); float w=aW.x*(aW.z>0.5&&aW.z<2.5? smoothstep(0.0,0.35,aU)*(0.35+0.65*aU) : 1.0)*(0.25+0.75*tp);
        vec4 mv=viewMatrix*vec4(position+s*aT.w*w,1.0); float px=w*projectionMatrix[1][1]*uRes.y*0.5/max(-mv.z,0.1); vA=aW.w*min(1.0,px/0.8+0.2)*(head>0.0&&tail>=0.0?1.0:0.0); if(px<0.8){ mv=viewMatrix*vec4(position+s*aT.w*w*0.8/max(px,0.02),1.0); }
        vC=aC; vP=vec4(aU,aT.w,aW.y,h); vK=aW.z; vZ=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `${HEAD} varying vec4 vC; varying vec4 vP; varying float vZ, vK, vA; void main(){ float near=clamp((ground()-vZ)*9.0,0.0,1.0); if(near<=0.0||vA<=0.0) discard; float s=clamp(vP.y,-1.0,1.0), l=vP.x*vP.z, e=max(0.0,1.0-s*s); int K=int(vK+0.5); vec3 c=vC.rgb; float a=vA*near;
        if(K==0){ float ply=sin(l*26.0+s*3.6); float sh=0.45+0.55*smoothstep(-0.7,0.6,ply); float fuzz=0.75+0.25*hsh(floor(vec2(l*60.0,s*3.0))); float tip=smoothstep(0.09,0.0,vP.w-vP.x)*step(vP.w,0.999); c*=sqrt(e)*sh*fuzz+tip*2.2; gl_FragColor=vec4(c*a,a*0.55); }
        else if(K==1){ float n=texture2D(uDetail,vec2(l*0.10-uNow*0.35,s*0.09+vC.a)).r; float q=smoothstep(0.30,0.72,n*(0.5+e*0.7)); a*=q*e*vP.x*0.8; gl_FragColor=vec4(c*a,a*0.25); }
        else if(K==2){ float n=texture2D(uDetail,vec2(l*0.13+uNow*0.8,s*0.11)).r*0.6+texture2D(uDetail,vec2(l*0.31+uNow*1.3,s*0.2)).g*0.5; float h=e*vP.x*1.5+(n-0.6)*1.2*(1.15-vP.x); float q=smoothstep(0.12,0.45,h); vec3 f=mix(vec3(0.6,0.05,0.01),c,smoothstep(0.15,0.55,h)); f=mix(f,c*1.1+vec3(0.6,0.45,0.10),smoothstep(0.85,1.5,h)); gl_FragColor=vec4(f*a*q,a*q*0.3); }
        else if(K==3){ gl_FragColor=vec4(c*a*(pow(e,3.0)*0.7+pow(e,18.0)*1.6),0.0); }
        else { float ply=sin(l*13.0+s*2.4); vec3 q=c*(uSunCol*0.26*(0.6+0.4*s)+uSky*0.75)*(0.6+0.4*ply)*sqrt(e)+c*0.35*smoothstep(0.10,0.0,vP.w-vP.x)*step(vP.w,0.999)*4.0; gl_FragColor=vec4(q*a,a); } }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  private slot(now: number) { let b = -1, bt = 1e18; for (let i = 0; i < RN; i++) { if (this.busy[i]) continue; if (this.until[i] < bt) { bt = this.until[i]; b = i; } } return b; }
  private write(i: number, p: V3[], o: Sew, birth: number, times: [number, number, number]) {
    const a = this.a, n = p.length, k = o.k ?? 0, w = o.w ?? 0.05, c0 = o.c, c1 = o.c1 ?? o.c; let len = 0; const cum = [0]; for (let j = 1; j < n; j++) cum.push((len += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1], p[j][2] - p[j - 1][2]))); len = len || 0.001; let j = 0; const at: V3[] = []; for (let s = 0; s < RS; s++) { const d = (s / (RS - 1)) * len; while (j < n - 2 && cum[j + 1] < d) j++; const f = n < 2 ? 0 : Math.min(1, Math.max(0, (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]))), q = p[Math.min(j + 1, n - 1)]; at.push([p[j][0] + (q[0] - p[j][0]) * f, p[j][1] + (q[1] - p[j][1]) * f, p[j][2] + (q[2] - p[j][2]) * f]); }
    const sd = Math.random(); for (let s = 0; s < RS; s++) { const q = at[s], u = s / (RS - 1), A = at[Math.max(0, s - 1)], B = at[Math.min(RS - 1, s + 1)]; for (let e = 0; e < 2; e++) { const v = ((i * RS + s) * 2 + e) * 20; a[v] = q[0]; a[v + 1] = q[1]; a[v + 2] = q[2]; a[v + 3] = u; a[v + 4] = B[0] - A[0]; a[v + 5] = B[1] - A[1]; a[v + 6] = B[2] - A[2]; a[v + 7] = e ? 1 : -1; a[v + 8] = c0[0] + (c1[0] - c0[0]) * u; a[v + 9] = c0[1] + (c1[1] - c0[1]) * u; a[v + 10] = c0[2] + (c1[2] - c0[2]) * u; a[v + 11] = sd; a[v + 12] = birth; a[v + 13] = times[0]; a[v + 14] = times[1]; a[v + 15] = times[2]; a[v + 16] = w; a[v + 17] = len; a[v + 18] = k; a[v + 19] = o.a ?? 1; } } this.ranges.add(i);
  }
  /** pull a thread along a line of points */
  sew(p: V3[], o: Sew, now: number) { const i = this.slot(now); if (i < 0 || p.length < 2) return; const t: [number, number, number] = [o.draw ?? 0.3, o.hold ?? 0.2, o.out ?? 0.5], b = now + (o.wait ?? 0); this.until[i] = b + t[0] + t[1] + t[2]; this.write(i, p, o, b, t); }
  trail(o: Sew & { keep?: number }, now: number): Trail { const i = this.slot(now); if (i < 0) return { push() {}, end() {} }; this.busy[i] = true; const q = { i, p: [] as V3[], o, t: 0, len: 0, done: false, keep: o.keep ?? 16 }; this.live.add(q); return { push: (x, y, z) => { q.p.push([x, y, z]); if (q.p.length > q.keep) q.p.shift(); }, end: () => { q.done = true; } }; }
  update(now: number) { for (const q of this.live) { if (q.done) { q.p.splice(0, 2); if (q.p.length < 2) { this.live.delete(q); this.busy[q.i] = false; this.until[q.i] = now; this.write(q.i, [[0, -99, 0], [0, -99, 1]], q.o, -99, [0.01, 0, 0]); continue; } } if (q.p.length > 1) this.write(q.i, q.p, q.o, now - 1, [0.001, 1e6, 0]); } for (const i of this.ranges) this.buf.addUpdateRange(i * RS * 40, RS * 40); if (this.ranges.size) this.buf.needsUpdate = true; this.ranges.clear(); }
}

/* ================================================================ marks laid over the ground */
export const D = { SIGIL: 0, SHOCK: 1, SCORCH: 2, FROST: 3, POOL: 4, DIAL: 5, RIPPLE: 6, BLOOM: 7, CRACK: 8, AIM: 9, SPOT: 10 } as const;
export interface Mark { k: number; x: number; y: number; z: number; r: number; c: RGB; c1?: RGB; life?: number; wait?: number; /** which spell drawing */ glyph?: number; turn?: number; /** how far up and down it reaches */ tall?: number; a?: number }
const DN = 40, DF = 20;
class Marks {
  mesh: THREE.Mesh; private buf: THREE.InstancedInterleavedBuffer; private a = new Float32Array(DN * DF); private until = new Float64Array(DN); private dirty = false;
  constructor() {
    const b = new THREE.BoxGeometry(2, 2, 2), g = new THREE.InstancedBufferGeometry(); g.index = b.index; g.setAttribute('position', b.getAttribute('position')); for (let i = 0; i < DN; i++) { this.a[i * DF + 12] = -99; this.a[i * DF + 13] = 0.01; } this.buf = new THREE.InstancedInterleavedBuffer(this.a, DF, 1); this.buf.setUsage(THREE.DynamicDrawUsage); 'ABCDE'.split('').forEach((n, i) => g.setAttribute('a' + n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); g.instanceCount = DN;
    const m = new THREE.ShaderMaterial({ ...BLEND, side: THREE.BackSide, uniforms: S, vertexShader: /* glsl */ `precision highp float; attribute vec4 aA,aB,aC,aD,aE; uniform float uNow; varying vec3 vR; varying vec4 vA,vB,vC,vD; varying float vH,vE;
      void main(){ float t=uNow-aD.x; if(t<0.0||t>aD.y){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; } vec3 w=aA.xyz+position*vec3(aA.w,aD.w,aA.w)*1.04; vR=w-cameraPosition; vA=aA; vB=aB; vC=aC; vD=vec4(t,t/aD.y,aD.z,aD.w); vH=-(viewMatrix*vec4(w,1.0)).z; vE=aE.x; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0); }`,
      fragmentShader: /* glsl */ `${HEAD} uniform sampler2D tGlyph; varying vec3 vR; varying vec4 vA,vB,vC,vD; varying float vH,vE;
      float glyph(vec2 u,float g){ if(u.x<0.0||u.y<0.0||u.x>1.0||u.y>1.0) return 0.0; vec2 c=vec2(mod(g,4.0),floor(g/4.0+0.01)); return texture2D(tGlyph,vec2((c.x+u.x)/4.0,1.0-(c.y+u.y)/4.0)).r; }
      vec2 vor(vec2 p){ vec2 n=floor(p), f=fract(p); float a=9.0,b=9.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 o=vec2(hsh(n+g),hsh(n+g+17.3)); float d=length(g+o-f); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return vec2(a,b); }
      void main(){ vec3 w=cameraPosition+vR*(ground()/vH); vec3 l=w-vA.xyz; float up=1.0-smoothstep(0.55,1.0,abs(l.y)/vD.w); if(up<=0.0) discard; float cs=cos(vD.z), sn=sin(vD.z); vec2 p=vec2(l.x*cs-l.z*sn,l.x*sn+l.z*cs)/vA.w; float r=length(p); if(r>1.0) discard; int K=int(vB.w+0.5); float t=vD.x, k=vD.y, a=vE*up; vec3 c=vB.rgb, c1=vC.rgb; vec3 o=vec3(0.0); float al=0.0; float an=atan(p.y,p.x);
        if(K==0){ // a sigil in cross stitch, sewn round from one side, with a hooped border of running stitch
          float G=11.5; vec2 q=p*G, i=floor(q)+0.5, f=q-i; float ri=length(i)/G; float ord=fract(atan(i.y,i.x)/6.2832+0.25); float sewn=smoothstep(ord*0.6,ord*0.6+0.12,min(t*2.6,1.0)); float gone=smoothstep(1.0,0.72,k+hsh(i)*0.18); vec2 e=abs(f); float x=smoothstep(0.24,0.10,abs(e.x-e.y))*step(max(e.x,e.y),0.46); float tw=0.72+0.28*sin((f.x*sign(f.y*f.x)+f.y)*24.0);
          float m=glyph((i/G)*0.72+0.5,vC.w); float isg=step(0.5,m); float bor=step(abs(ri-0.87),0.045); float pop=1.0+2.2*smoothstep(0.16,0.0,abs(min(t*2.6,1.0)-ord*0.6-0.06)); o=(mix(c1*0.5*bor,c*1.35,isg)*x*tw)*pop; float dash=smoothstep(0.022,0.008,abs(r-0.965))*step(0.32,fract(an*8.2)); o+=c1*dash*0.8; o*=sewn*gone; o+=c*0.05*(1.0-r*r)*smoothstep(0.0,0.2,t)*(1.0-k); al=(isg*0.55+0.25*bor)*x*sewn*gone; }
        else if(K==1){ float R=1.0-pow(max(0.0,1.0-k),3.0); float n=texture2D(uDetail,vec2(an*0.6,r*0.18)).r; float ring=smoothstep(0.075*(1.0-k)+0.012,0.0,abs(r-R*0.93))*(0.35+0.65*smoothstep(0.30,0.62,n)); ring+=0.8*smoothstep(0.016,0.006,abs(r-R*0.80))*step(0.4,fract(an*7.0)); float dust=smoothstep(R*0.93,R*0.55,r)*smoothstep(R*0.30,R*0.90,r)*smoothstep(0.35,0.75,n); o=c*(ring*1.1+dust*0.35)*(1.0-k)*(1.0-k); al=dust*0.18*(1.0-k); }
        else if(K==2){ float n=texture2D(uDetail,w.xz*0.11).r*0.5+texture2D(uDetail,w.xz*0.29).b*0.6; float e=smoothstep(1.0,0.35,r+(n-0.5)*0.9); float cr=smoothstep(0.62,0.80,texture2D(uDetail,w.xz*0.17+0.3).b)*smoothstep(0.95,0.2,r); float hot=exp(-t*1.5); al=e*0.72*smoothstep(1.0,0.6,k); o=c*cr*hot*1.6*e+c*0.35*e*exp(-t*7.0); }
        else if(K==3){ float R=min(1.0,t*2.4); R=1.0-(1.0-R)*(1.0-R); vec2 v=vor(w.xz*2.6), v2=vor(w.xz*7.0+3.0); float ed=smoothstep(0.10,0.0,v.y-v.x), e2=smoothstep(0.14,0.0,v2.y-v2.x); float n=texture2D(uDetail,w.xz*0.13).r; float in1=smoothstep(R,R-0.22,r+(n-0.5)*0.5); float lead=smoothstep(0.12,0.0,abs(r+(n-0.5)*0.5-R+0.05))*(1.0-smoothstep(0.7,1.0,min(1.0,t*2.4))); float out1=smoothstep(1.0,0.7,k); vec3 ice=(uSunCol*0.18+uSky*0.55)*vec3(0.75,0.95,1.1); al=in1*out1*(0.20+0.42*ed+0.20*e2); o=ice*al+c*(ed*0.22+e2*0.10)*in1*out1+c*lead*1.4; }
        else if(K==4){ float e=1.0-r; o=c*e*e*sin(min(k*1.15,1.0)*3.1416)*0.8; }
        else if(K==5){ float R=smoothstep(0.0,0.10,k)*smoothstep(1.0,0.86,k); float h=fract(an/6.2832+0.25)*24.0; float tick=smoothstep(0.10,0.04,abs(fract(h)-0.5))*step(0.80,r)*step(r,mod(floor(h),6.0)<0.5?0.98:0.91); float ring=smoothstep(0.012,0.004,abs(r-0.78))+smoothstep(0.012,0.004,abs(r-0.985)); float spin=k*6.2832*1.35; float ha=fract((an+spin)/6.2832); float hand=smoothstep(0.022,0.010,abs(p.x*sin(-spin)-p.y*cos(-spin)))*step(0.0,p.x*cos(-spin)+p.y*sin(-spin))*step(r,0.74); float sweep=pow(ha,3.0)*step(r,0.78)*0.38; float sg=glyph(p*0.95+0.5,vC.w)*step(r,0.5)*0.35; o=(c*(tick+ring*0.8+hand*1.5)+c*sweep*0.45*step(0.4,fract(r*13.0))+c1*sg)*R; }
        else if(K==6){ float s=0.0; for(int i=0;i<4;i++){ float q=k*1.45-float(i)*0.15; if(q>0.0&&q<1.0) s+=smoothstep(0.035,0.0,abs(r-q))*(1.0-q)*(1.0-q); } float dash=0.45+0.55*step(0.35,fract(an*10.0+r*3.0)); o=mix(c,c1,r)*s*dash*1.5; }
        else if(K==7){ float R=1.0-pow(1.0-min(1.0,k*1.6),2.0); float n=texture2D(uDetail,w.xz*0.12).r; float ring=smoothstep(0.045,0.0,abs(r+(n-0.5)*0.16-R))*(0.4+0.6*step(0.35,fract(an*9.0+r*2.0))); float G2=vA.w*3.0; vec2 q=mat2(0.7071,-0.7071,0.7071,0.7071)*p*G2, i=floor(q)+0.5, f=abs(q-i); float x=smoothstep(0.16,0.06,abs(f.x-f.y))*step(max(f.x,f.y),0.4); float seed=step(0.62,hsh(i+3.0)); float lit=smoothstep(R,R-0.05,length(i)/G2)*smoothstep(R-0.6,R-0.05,length(i)/G2); o=c*ring*0.8*(1.0-k)+mix(c,c1,hsh(i))*x*seed*lit*1.2*(1.0-k); }
        else if(K==8){ vec2 v=vor(w.xz*1.5); float ed=smoothstep(0.09,0.01,v.y-v.x)*smoothstep(1.0,0.3,r); float g=exp(-t*1.8); o=c*ed*g*1.8; al=ed*0.6*smoothstep(1.0,0.5,k); }
        else if(K==9){ float dash=step(0.36,fract(an*2.3873*2.0+uNow*0.35)); float ring=smoothstep(0.07,0.03,abs(r-0.84))*dash; float cr=(smoothstep(0.05,0.02,abs(p.x))*step(abs(p.y),0.22)+smoothstep(0.05,0.02,abs(p.y))*step(abs(p.x),0.22)); o=mix(c,c1,0.5+0.5*sin(an+uNow))*(ring+cr*0.8)*0.75; }
        else { float e=smoothstep(1.0,0.0,r); al=e*e*0.5*smoothstep(1.0,0.7,k)*smoothstep(0.0,0.1,k); o=c*e*0.05; }
        gl_FragColor=vec4(o*a,clamp(al*a,0.0,1.0)); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  lay(o: Mark, now: number, into = -1): number { let i = into; if (i < 0) { let bt = 1e18; for (let q = 1; q < DN; q++) if (this.until[q] < bt) { bt = this.until[q]; i = q; } } const a = this.a, b = i * DF, c1 = o.c1 ?? o.c, birth = now + (o.wait ?? 0), life = o.life ?? 1; if (into < 0) this.until[i] = birth + life; a.set([o.x, o.y, o.z, o.r, o.c[0], o.c[1], o.c[2], o.k, c1[0], c1[1], c1[2], o.glyph ?? 0, birth, life, o.turn ?? 0, o.tall ?? 1.1, o.a ?? 1, 0, 0, 0], b); this.dirty = true; return i; }
  /** the aiming mark has a place of its own */
  aim(o: Mark | null, now: number) { if (o) this.lay({ ...o, life: 1e6, wait: -1 }, now, 0); else if (this.a[12] > -90) { this.a[12] = -99; this.a[13] = 0.01; this.dirty = true; } }
  flush() { if (this.dirty) { this.buf.needsUpdate = true; this.dirty = false; } }
}

/* ================================================================ shapes with their own shaders */
export const H = { COLUMN: 0, WHIRL: 1, SHELL: 2, SLIT: 3, WATER: 4, FIRE: 5, CAGE: 6, WING: 7, RAYS: 8 } as const;
export interface Shape { k: number; x: number; y: number; z: number; /** width and height, from and to */ w: [number, number]; h: [number, number]; c: RGB; c1?: RGB; life?: number; wait?: number; turn?: number; a?: number; /** keeps running until it is let go */ hold?: boolean; follow?: { x: number; y: number; z: number; vis?: number } ; dy?: number; dir?: V3 }
interface Live { o: Shape; m: THREE.Mesh; t: number; off: number }
class Shapes {
  group = new THREE.Group(); private pool: THREE.Mesh[] = []; private live: Live[] = []; private geo: THREE.BufferGeometry[] = [];
  constructor() {
    const tube = new THREE.CylinderGeometry(1, 1, 1, 40, 12, true); tube.translate(0, 0.5, 0); const cone = new THREE.CylinderGeometry(1, 0.32, 1, 40, 16, true); cone.translate(0, 0.5, 0); const ball = new THREE.SphereGeometry(1, 36, 24), card = new THREE.PlaneGeometry(2, 2), box = new THREE.BoxGeometry(1, 1, 1), well = new THREE.CylinderGeometry(0.5, 1, 1, 32, 16, true); well.translate(0, 0.5, 0); this.geo = [tube, cone, ball, card, well, ball, box, card, cone];
  }
  private make() { const m = new THREE.Mesh(this.geo[0], new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, uniforms: { ...S, uK: { value: 0 }, uP: { value: 0 }, uT: { value: 0 }, uA: { value: 1 }, uC: { value: new THREE.Vector3() }, uC1: { value: new THREE.Vector3() }, uBill: { value: 0 } }, vertexShader: /* glsl */ `precision highp float; uniform float uBill,uK,uT; varying vec2 vU; varying vec3 vN,vV,vL; varying float vZ; void main(){ vU=uv; vL=position; vec4 mv; if(uBill>0.5){ vec4 c=modelMatrix*vec4(0.0,0.0,0.0,1.0); vec2 sc=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz)); mv=viewMatrix*c; mv.xy+=position.xy*sc; if(uBill<1.5){ vec3 u=(viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz; mv=viewMatrix*c; mv.xyz+=vec3(1.0,0.0,0.0)*position.x*sc.x+u*position.y*sc.y; } vN=vec3(0.0,0.0,1.0); vV=vN; }
          else { vec3 p=position; if(uK>4.5&&uK<5.5){ p*=1.0+0.10*sin(p.y*7.0-uT*14.0+p.x*4.0); } vec4 w=modelMatrix*vec4(p,1.0); mv=viewMatrix*w; vN=normalize(mat3(viewMatrix)*mat3(modelMatrix)*normal); vV=normalize(-mv.xyz); } vZ=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `${HEAD} uniform float uK,uP,uT,uA; uniform vec3 uC,uC1; varying vec2 vU; varying vec3 vN,vV,vL; varying float vZ;
      void main(){ float near=clamp((ground()-vZ)*3.0,0.0,1.0); if(near<=0.0) discard; int K=int(uK+0.5); float f=min(1.0,abs(dot(normalize(vN),normalize(vV)))), a=uA*near; vec3 o=vec3(0.0); float al=0.0, y=vU.y;
        if(K==0){ float n=texture2D(uDetail,vec2(vU.x*0.7,y*0.10-uT*0.16)).r, n2=texture2D(uDetail,vec2(vU.x*1.6+0.3,y*0.07-uT*0.29)).b; float e=pow(f,1.6)*(0.35+1.1*smoothstep(0.35,0.8,n*0.7+n2*0.45)); o=mix(uC,uC1,y)*e*pow(max(0.0,1.0-y),1.35); }
        else if(K==1){ float tw=vU.x*3.0-y*1.6+uT*1.9; float s=texture2D(uDetail,vec2(tw*0.16,y*0.16-uT*0.12)).r; float str=smoothstep(0.50,0.72,s+0.13*sin(tw*12.566)); float e=str*smoothstep(0.0,0.18,y)*smoothstep(1.0,0.5,y)*(0.35+0.65*(1.0-f)); o=mix(uC,uC1,y)*e; al=e*0.35; }
        else if(K==2){ float n=texture2D(uDetail,vU*vec2(0.9,0.45)+uT*0.05).r; float rim=pow(max(0.0,1.0-f),2.6); vec2 g=abs(fract(vU*vec2(30.0,15.0))-0.5); float st=smoothstep(0.12,0.04,abs(g.x-g.y))*step(max(g.x,g.y),0.4)*smoothstep(0.55,0.75,n+rim*0.3); o=uC*(rim*1.25*(0.6+n*0.7))+uC1*st*0.55*(0.35+rim); o*=1.0-uP*uP; }
        else if(K==3){ vec2 q=vec2(vU.x*2.0-1.0,vU.y*2.0-1.0); float hw=(1.0-q.y*q.y)*0.46; float d=abs(q.x)-hw; vec2 sp=vec2(q.x*0.21,q.y*0.35); float st=step(0.965,hsh(floor((q+vec2(0.0,uT*0.03))*vec2(16.0,40.0))))*(0.5+0.5*sin(uT*9.0+q.y*31.0)); float neb=texture2D(uDetail,sp+vec2(uT*0.03,0.0)).g*texture2D(uDetail,sp*2.1-uT*0.02).r; float in1=smoothstep(0.02,-0.03,d); o=(uC1*(0.10+neb*1.1)+vec3(2.2)*st)*in1; float ed=exp(-abs(d)*22.0); o+=uC*ed*1.7; float ly=fract(q.y*9.0+0.5)-0.5; float sl=smoothstep(0.17,0.07,abs(ly+sign(q.x)*(abs(q.x)-hw)*1.1))*smoothstep(0.30,0.22,abs(q.x)-hw)*smoothstep(-0.05,0.02,d)*step(abs(q.y),0.93); o+=uC*sl*1.6; al=max(in1*0.93,sl*0.5); }
        else if(K==4){ float s=texture2D(uDetail,vec2(vU.x*0.75,y*0.13+uT*-0.42)).r, s2=texture2D(uDetail,vec2(vU.x*0.4+0.3,y*0.08-uT*0.27)).g; float foam=smoothstep(0.42,0.70,s*0.65+s2*0.45+y*0.16); float ed=pow(max(0.0,1.0-f),2.0); vec3 lit=uSunCol*0.25+uSky*0.75+0.08; vec3 w=mix(vec3(0.05,0.26,0.32),vec3(0.80,0.93,0.95),foam)*lit; al=(0.42+0.5*foam+0.3*ed)*smoothstep(1.0,0.72,y+(1.0-s)*0.25); o=w*al+uC*(ed*0.35+foam*0.10)*al; }
        else if(K==5){ float n=texture2D(uDetail,vec2(vU.x*0.8,vU.y*0.35-uT*0.75)).r*0.65+texture2D(uDetail,vec2(vU.x*1.5+0.2,vU.y*0.6-uT*1.2)).g*0.5; float h=f*1.05+(n-0.6)*1.1; float e=smoothstep(0.12,0.5,h); o=mix(uC1,uC,smoothstep(0.2,0.6,h)); o=mix(o,uC*1.1+vec3(0.9,0.75,0.25),smoothstep(0.80,1.3,h)); o*=e; al=e*0.4; }
        else if(K==6){ vec3 q=abs(vL); float m1=max(q.x,max(q.y,q.z)), m3=min(q.x,min(q.y,q.z)), m2=q.x+q.y+q.z-m1-m3; float ed=smoothstep(0.40,0.47,m2); vec2 u=q.x>=m1-0.001?vL.zy:(q.y>=m1-0.001?vL.xz:vL.xy); vec2 g=u*13.0, i=floor(g)+0.5, ff=abs(g-i); float x=smoothstep(0.18,0.07,abs(ff.x-ff.y))*step(max(ff.x,ff.y),0.42); float on=step(abs(length(i/13.0)-0.27),0.05); o=uC*(ed*1.3+x*on*1.2+0.05)+uC1*x*step(m2,0.42)*0.10; }
        else if(K==7){ vec2 q=vU*2.0-1.0; q.x=abs(q.x); vec2 u=q-vec2(0.46,0.22), l=q-vec2(0.36,-0.42); float w1=1.0-length(u*vec2(1.75,2.05)*mat2(0.86,-0.5,0.5,0.86)), w2=1.0-length(l*vec2(2.5,2.2)); float w=max(w1,w2); if(w<0.0&&length(q*vec2(9.0,2.2))>1.0) discard; float vein=0.6+0.4*sin(atan(q.y,q.x)*18.0); float eye=smoothstep(0.10,0.04,abs(length(q-vec2(0.55,0.28))-0.13)); o=mix(uC1,uC,smoothstep(0.0,0.5,w))*(0.35+vein*0.5)+uC*eye*1.4+uC*smoothstep(0.14,0.0,abs(w-0.06))*1.2; o+=uC1*2.0*smoothstep(1.0,0.5,length(q*vec2(9.0,2.2))); al=0.5; }
        else { float an=vU.x*6.2832; float r=0.5+0.5*sin(an*7.0+uT*0.7)*sin(an*3.0-uT*0.43+1.0); o=mix(uC,uC1,y)*smoothstep(0.35,0.95,r)*pow(max(0.0,1.0-y),1.2)*smoothstep(0.0,0.1,y)*f*0.9; }
        gl_FragColor=vec4(o*a,clamp(al*a,0.0,1.0)); }` })); m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); return m; }
  show(o: Shape): { stop(): void; o: Shape } { const m = this.pool.pop() ?? this.make(), u = (m.material as THREE.ShaderMaterial).uniforms; m.geometry = this.geo[o.k]; m.visible = false; u.uK.value = o.k; u.uC.value.set(...o.c); u.uC1.value.set(...(o.c1 ?? o.c)); u.uBill.value = o.k === H.SLIT ? 1 : o.k === H.WING ? 2 : 0; const l: Live = { o, m, t: -(o.wait ?? 0), off: 0 }; this.live.push(l); return { o, stop: () => { if (!l.off) l.off = 0.001; } }; }
  update(dt: number) {
    for (const l of this.live) { l.t += dt; const { o, m } = l, u = (m.material as THREE.ShaderMaterial).uniforms, life = o.life ?? 1; if (l.t < 0) continue; if (l.off) l.off += dt; const k = o.hold ? Math.min(1, l.t / life) : l.t / life; if ((!o.hold && k >= 1) || l.off > 0.4) { m.visible = false; l.off = 9; continue; } m.visible = true; const e = 1 - (1 - k) ** 3, W = o.w[0] + (o.w[1] - o.w[0]) * e, Hh = o.h[0] + (o.h[1] - o.h[0]) * e, f = o.follow; m.position.set(f ? f.x : o.x, (f ? (f.vis ?? f.y) : o.y) + (o.dy ?? 0), f ? f.z : o.z); m.scale.set(W, Hh, W); if (o.dir) m.quaternion.setFromUnitVectors(UP, DIR.set(...o.dir).normalize()); else m.rotation.set(0, o.turn ?? 0, 0); u.uP.value = k; u.uT.value = l.t; u.uA.value = (o.a ?? 1) * Math.min(1, l.t * 14) * (o.hold ? 1 : Math.min(1, (1 - k) * 3)) * (l.off ? Math.max(0, 1 - l.off / 0.4) : 1); }
    this.live = this.live.filter((l) => { if (l.off < 5) return true; this.pool.push(l.m); return false; });
  }
}
const UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3();

/* ================================================================ the whole stage */
interface Flash { x: number; y: number; z: number; r: number; c: RGB; t: number; life: number; wait: number; follow?: { x: number; y: number; z: number; vis?: number }; on?: boolean }
interface Wave { x: number; y: number; z: number; r: number; t: number; life: number; s: number }
export class Stage {
  scene = new THREE.Scene(); private bits = new Particles(); private rib = new Ribbons(); private marks = new Marks(); private shapes = new Shapes(); private flashes: Flash[] = []; private waves: Wave[] = []; private v = new THREE.Vector3(); now = 0; /** how far the world is dimmed behind a big moment, and how far it is on the way to */ hush = 0; private hushT = 0; private hushTo = 0; dim(k: number, t: number) { this.hushTo = Math.max(this.hushTo, k); this.hushT = Math.max(this.hushT, t); }
  /** 0 is calm, 1 is everything */ amount = 1; kick = 0;
  constructor() { this.scene.add(this.marks.mesh, this.shapes.group, this.rib.mesh, this.bits.mesh); this.scene.matrixWorldAutoUpdate = true; const t = new THREE.CanvasTexture(spellSheet()); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; S.tGlyph.value = t; }
  bit(o: Bit) { this.bits.put(o, this.now); }
  /** many at once: `f` says how each differs */
  burst(n: number, f: (i: number, n: number) => Bit) { n = Math.max(1, Math.round(n * (0.45 + 0.55 * this.amount))); for (let i = 0; i < n; i++) this.bits.put(f(i, n), this.now); }
  sew(p: V3[], o: Sew) { this.rib.sew(p, o, this.now); }
  trail(o: Sew & { keep?: number }) { return this.rib.trail(o, this.now); }
  mark(o: Mark) { this.marks.lay(o, this.now); }
  aim(o: Mark | null) { this.marks.aim(o, this.now); }
  shape(o: Shape) { return this.shapes.show(o); }
  /** a light that flares and dies, or stays with something until it is let go */
  flash(x: number, y: number, z: number, c: RGB, r = 6, life = 0.5, wait = 0) { this.flashes.push({ x, y, z, c, r, life, t: -wait, wait }); if (this.flashes.length > 40) this.flashes.shift(); }
  lamp(follow: { x: number; y: number; z: number; vis?: number }, c: RGB, r = 6) { const f: Flash = { x: 0, y: 0, z: 0, c, r, life: 0.3, t: 0, wait: 0, follow, on: true }; this.flashes.push(f); return { stop: () => { f.on = false; f.t = 0; } }; }
  /** a ripple through the air itself */
  wave(x: number, y: number, z: number, r = 5, s = 1, life = 0.55, wait = 0) { this.waves.push({ x, y, z, r, s: s * this.amount, life, t: -wait }); if (this.waves.length > 8) this.waves.shift(); }
  update(dt: number, now: number) {
    this.now = now; S.uNow.value = now; this.kick = Math.max(0, this.kick - dt * 2.4); if ((this.hushT -= dt) < 0) this.hushTo = 0; this.hush += (this.hushTo - this.hush) * Math.min(1, dt * (this.hushTo > this.hush ? 7 : 1.8)); this.shapes.update(dt); this.rib.update(now); for (const f of this.flashes) if (!f.on) f.t += dt; for (const w of this.waves) w.t += dt; this.flashes = this.flashes.filter((f) => f.on || f.t < f.life); this.waves = this.waves.filter((w) => w.t < w.life);
    const lit = this.flashes.filter((f) => f.t >= 0).map((f) => { const k = f.on ? 1 : 1 - f.t / f.life; return { f, v: k * k * (f.c[0] + f.c[1] + f.c[2]) * f.r, k: k * k }; }).sort((a, b) => b.v - a.v); for (let i = 0; i < 4; i++) { const q = lit[i], p = U.uPulse.value[i], c = U.uPulseC.value[i]; if (!q) { p.w = 0; continue; } const { f, k } = q, o = f.follow; p.set(o ? o.x : f.x, o ? (o.vis ?? o.y) + 0.8 : f.y, o ? o.z : f.z, f.r); c.set(f.c[0] * k, f.c[1] * k, f.c[2] * k); }
  }
  /** called by the pipeline once the solid world is on its canvas */
  ready(cam: THREE.PerspectiveCamera, depth: THREE.Texture, w: number, h: number) { this.bits.flush(); this.marks.flush(); S.tDepth.value = depth; S.uRes.value.set(w, h); S.uNear.value = cam.near; S.uFar.value = cam.far; }
  /** air ripples as the final pass wants them: middle x,y, how far out, how strong */
  ripples(cam: THREE.PerspectiveCamera, out: THREE.Vector4[]) { const L = this.waves.filter((w) => w.t >= 0); for (let i = 0; i < 3; i++) { const w = L[L.length - 1 - i]; if (!w) { out[i].w = 0; continue; } const k = w.t / w.life; this.v.set(w.x, w.y, w.z).applyMatrix4(cam.matrixWorldInverse); const d = -this.v.z; this.v.applyMatrix4(cam.projectionMatrix); const px = cam.projectionMatrix.elements[5] * 0.5 / Math.max(d, 1); out[i].set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5, w.r * (1 - (1 - k) ** 2) * px, w.s * (1 - k) * (1 - k) * 0.016); } }
}
