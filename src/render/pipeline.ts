import * as THREE from 'three';
import { U } from './globals';
import { shadowMaterial } from './materials';
import type { Stage } from '../fx/stage';

export interface Quality { name: string; scale: number; msaa: number; shadow: number; soft: number; ao: boolean; dof: number; shafts: boolean }
export const QUALITY: Record<string, Quality> = {
  low: { name: 'low', scale: 0.75, msaa: 0, shadow: 1024, soft: 6, ao: false, dof: 22, shafts: false },
  medium: { name: 'medium', scale: 1, msaa: 2, shadow: 2048, soft: 10, ao: true, dof: 34, shafts: false },
  high: { name: 'high', scale: 1, msaa: 4, shadow: 4096, soft: 16, ao: true, dof: 56, shafts: true },
};
/** render layers: 0 static world, 1 moving things, 2 no-shadow extras */
export const LAYER = { STATIC: 0, DYN: 1, FX: 2 };

const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;
const pass = (fs: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, any> = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `precision highp float; varying vec2 vUv;\n${fs}`, uniforms, defines, depthTest: false, depthWrite: false });
const LIN = /* glsl */ `uniform float uNear, uFar; float lin(float d){ return uNear*uFar/(uFar-d*(uFar-uNear)); }`;

export class Pipeline {
  q: Quality = QUALITY.high;
  w = 1; h = 1;
  scene!: THREE.WebGLRenderTarget; half!: THREE.WebGLRenderTarget; dof!: THREE.WebGLRenderTarget; ao!: THREE.WebGLRenderTarget; aoB!: THREE.WebGLRenderTarget; comp!: THREE.WebGLRenderTarget; ldr!: THREE.WebGLRenderTarget; shaft!: THREE.WebGLRenderTarget; /** spells and smoke, drawn over the finished world */ glow!: THREE.WebGLRenderTarget; stage: Stage | null = null;
  bloom: THREE.WebGLRenderTarget[] = [];
  shS!: THREE.WebGLRenderTarget; shD!: THREE.WebGLRenderTarget;
  shCam = new THREE.OrthographicCamera(-30, 30, 30, -30, 1, 260);
  shMat = shadowMaterial();
  private fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private fsScene = new THREE.Scene(); private fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  staticDirty = true; /** new ground arrived: refresh shadows soon, but not every frame */ staticSoon = false; private lastStatic = -9; private lastSun = new THREE.Vector3(); private lastFocus = new THREE.Vector3(1e9, 0, 0);
  span = 62;
  // look controls
  aperture = 1; tilt = 1; focusY = 0.5; /** how far behind the subject things stay sharp, as a share of its distance */ band = 0.046; bloomK = 1; vignette = 1; exposure = 1; warmth = 0; fade = 0; sat = 1;

  mAO: THREE.ShaderMaterial; mBlur: THREE.ShaderMaterial; mPre: THREE.ShaderMaterial; mDof: THREE.ShaderMaterial; mComp: THREE.ShaderMaterial; mDown: THREE.ShaderMaterial; mUp: THREE.ShaderMaterial; mFinal: THREE.ShaderMaterial; mAA: THREE.ShaderMaterial; mShaft: THREE.ShaderMaterial;

  constructor(public r: THREE.WebGLRenderer) {
    this.fsScene.add(this.fsq); this.fsq.frustumCulled = false;
    const cam = { uNear: { value: 1 }, uFar: { value: 1 } };
    this.mAO = pass(/* glsl */ `${LIN} uniform sampler2D tD; uniform vec2 uPx, uTan; uniform float uTime;
      vec3 vp(vec2 uv){ float z=lin(texture2D(tD,uv).x); return vec3((uv*2.0-1.0)*uTan*z,-z); }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
      void main(){
        vec3 p=vp(vUv); if(-p.z>uFar*0.9){ gl_FragColor=vec4(1.0); return; }
        vec3 a=vp(vUv+vec2(uPx.x,0.0))-p, b=p-vp(vUv-vec2(uPx.x,0.0)), c=vp(vUv+vec2(0.0,uPx.y))-p, d=p-vp(vUv-vec2(0.0,uPx.y));
        vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b, abs(c.z)<abs(d.z)?c:d));
        float s=0.0, s2=0.0, ph=ign(gl_FragCoord.xy)*6.2831;
        for(int i=0;i<14;i++){ float f=(float(i)+0.5)/14.0, t=ph+float(i)*2.39996; vec2 o=vec2(cos(t),sin(t));
          vec2 r1=o*f*0.62/(uTan*-p.z)*0.5; vec3 q=vp(vUv+r1)-p; float l=dot(q,q); s+=max(0.0,dot(q,n)-0.012)/(l+0.012)*step(l,0.9);
          vec2 r2=o.yx*f*2.4/(uTan*-p.z)*0.5; q=vp(vUv+r2)-p; l=dot(q,q); s2+=max(0.0,dot(q,n)-0.05)/(l+0.15)*step(l,9.0); }
        float ao=max(0.0,1.0-s/14.0*0.36)*max(0.0,1.0-s2/14.0*0.62); gl_FragColor=vec4(ao,ao,ao,1.0);
      }`, { tD: { value: null }, uPx: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uTime: U.uTime, ...cam });
    this.mBlur = pass(/* glsl */ `${LIN} uniform sampler2D tA,tD; uniform vec2 uPx;
      void main(){ float z=lin(texture2D(tD,vUv).x), s=0.0, w=0.0; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 u=vUv+vec2(x,y)*uPx; float k=max(0.0,1.0-abs(lin(texture2D(tD,u).x)-z)*2.2)+0.001; s+=texture2D(tA,u).x*k; w+=k; } gl_FragColor=vec4(s/w); }`, { tA: { value: null }, tD: { value: null }, uPx: { value: new THREE.Vector2() }, ...cam });
    /** light laid over a sunny field washes out to white, so bright effects hold back what is behind them and keep their hue as they get brighter */
const LAY = 'uniform float uHush; vec3 lay(vec3 c, vec4 g){ c*=1.0-uHush; if(!(g.r+g.g+g.b+g.a<1e6)) return c; g.rgb=max(g.rgb,vec3(0.0)); float m=max(g.r,max(g.g,g.b)); return c*(1.0-g.a)*(1.0-0.62*m/(m+0.55))+g.rgb/(1.0+m*0.42); }';
const COC = /* glsl */ `uniform float uFocus, uAper, uTilt, uFocusY, uBand; 
      float coc(vec2 uv, float z){ float d=(z-uFocus)/uFocus; float s=sign(d); float a=max(0.0,abs(d)-(d>0.0?uBand:0.046))*5.0; float t=(uv.y-uFocusY); float tl=max(0.0,abs(t)-0.17)*1.0*uTilt; tl*=mix(1.0,0.35,smoothstep(0.09,0.0,abs(d))); return clamp(s*(a*uAper)+sign(t)*tl*uAper*0.9*step(0.001,abs(t)),-1.0,1.0); }`;
    const foc = { uFocus: { value: 60 }, uAper: { value: 1 }, uTilt: { value: 1 }, uFocusY: { value: 0.5 }, uBand: { value: 0.046 } };
    this.mPre = pass(/* glsl */ `${LIN} ${COC} uniform sampler2D tC,tD,tAO,tSh,tG; ${LAY} uniform vec2 uPx; uniform float uAOk;
      void main(){ vec3 c=vec3(0.0); float w=0.0, m=0.0, zz=0.0; vec4 g=texture2D(tG,vUv); if(!(g.r+g.g+g.b+g.a<1e6)) g=vec4(0.0); float gk=clamp(g.a+dot(g.rgb,vec3(0.5)),0.0,1.0); for(int i=0;i<4;i++){ vec2 u=vUv+(vec2(i&1,i>>1)-0.5)*uPx; vec3 s=min(texture2D(tC,u).rgb,vec3(40.0)); float z=lin(texture2D(tD,u).x), k=mix(coc(u,z),coc(u,uFocus),gk); float q=1.0/(1.0+max(s.r,max(s.g,s.b))*0.12); c+=s*q; w+=q; if(abs(k)>abs(m)||i==0) m=k; zz+=z; }
        float ao=mix(1.0,texture2D(tAO,vUv).x,uAOk); c=c/w; float l=dot(c,vec3(0.3,0.5,0.2)); ao=mix(ao,1.0,smoothstep(1.5,5.0,l)); c*=mix(vec3(ao),vec3(1.0),0.0); c=lay(c,g); gl_FragColor=vec4(c+texture2D(tSh,vUv).rgb,m); }`, { uHush: { value: 0 }, tG: { value: null }, tC: { value: null }, tD: { value: null }, tAO: { value: null }, tSh: { value: null }, uPx: { value: new THREE.Vector2() }, uAOk: { value: 1 }, ...cam, ...foc });
    // golden-angle gather; larger discs win over sharp neighbours so near blur spills over focus
    this.mDof = pass(/* glsl */ `uniform sampler2D tC; uniform vec2 uPx; uniform float uMax;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
      void main(){ vec4 c0=texture2D(tC,vUv); float r0=abs(c0.a)*uMax; vec3 acc=c0.rgb; float tot=1.0, near=0.0; float ph=ign(gl_FragCoord.xy)*0.9;
        for(int i=1;i<TAPS;i++){ float f=sqrt(float(i)/float(TAPS)), r=f*uMax, t=float(i)*2.39996+ph; vec2 u=vUv+vec2(cos(t),sin(t))*r*uPx; vec4 s=texture2D(tC,u); float rs=abs(s.a)*uMax; if(s.a>=c0.a) rs=min(rs,r0*1.6+0.6); float m=smoothstep(r-1.2,r+0.8,rs); acc+=mix(acc/tot,s.rgb,m); tot+=1.0; if(s.a<0.0) near+=m*smoothstep(0.05,0.25,-s.a); }
        gl_FragColor=vec4(acc/tot, clamp(near/float(TAPS)*2.6,0.0,1.0)); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uMax: { value: 12 } }, { TAPS: 56 });
    this.mComp = pass(/* glsl */ `${LIN} ${COC} uniform sampler2D tC,tD,tB,tAO,tSh,tG; ${LAY} uniform float uAOk, uMax; uniform vec2 uPxB;
      void main(){ vec3 c=min(texture2D(tC,vUv).rgb,vec3(40.0)); float z=lin(texture2D(tD,vUv).x); float ao=mix(1.0,texture2D(tAO,vUv).x,uAOk); float l=dot(c,vec3(0.3,0.5,0.2)); ao=mix(ao,1.0,smoothstep(1.5,5.0,l)); c*=ao; vec4 g=texture2D(tG,vUv); if(!(g.r+g.g+g.b+g.a<1e6)) g=vec4(0.0); float gk=clamp(g.a+dot(g.rgb,vec3(0.5)),0.0,1.0); c=lay(c,g); c+=texture2D(tSh,vUv).rgb;
        vec2 o=uPxB; vec4 b=(texture2D(tB,vUv+vec2(o.x,o.y))+texture2D(tB,vUv+vec2(-o.x,o.y))+texture2D(tB,vUv+vec2(o.x,-o.y))+texture2D(tB,vUv-o))*0.25; float k=abs(mix(coc(vUv,z),coc(vUv,uFocus),gk))*uMax; float m=max(smoothstep(0.35,1.5,k),b.a); gl_FragColor=vec4(mix(c,b.rgb,m),1.0); }`, { uHush: { value: 0 }, tG: { value: null }, tC: { value: null }, tD: { value: null }, tB: { value: null }, tAO: { value: null }, tSh: { value: null }, uPxB: { value: new THREE.Vector2() }, uAOk: { value: 1 }, uMax: { value: 12 }, ...cam, ...foc });
    this.mDown = pass(/* glsl */ `uniform sampler2D tC; uniform vec2 uPx; uniform float uTh;
      vec3 s(vec2 o){ vec3 c=min(texture2D(tC,vUv+o*uPx).rgb,vec3(30.0)); float l=max(c.r,max(c.g,c.b)); return c*(uTh>0.0? max(0.0,l-uTh)/(l+0.001):1.0); }
      void main(){ vec3 c=s(vec2(0.0))*0.125+(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*0.125+(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*0.0625+(s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)))*0.03125; gl_FragColor=vec4(c,1.0); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uTh: { value: 0 } });
    this.mUp = pass(/* glsl */ `uniform sampler2D tC; uniform vec2 uPx; uniform float uK; void main(){ vec3 c=texture2D(tC,vUv).rgb*4.0; for(int i=0;i<4;i++){ vec2 a=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.); vec2 b=i==0?vec2(1.,1.):i==1?vec2(-1.,1.):i==2?vec2(1.,-1.):vec2(-1.,-1.); c+=texture2D(tC,vUv+a*uPx).rgb*2.0+texture2D(tC,vUv+b*uPx).rgb; } gl_FragColor=vec4(c/16.0*uK,1.0); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } });
    this.mUp.blending = THREE.AdditiveBlending; this.mUp.transparent = true;
    // dusty light shafts marched through the shadow map
    this.mShaft = pass(/* glsl */ `${LIN} uniform sampler2D tD,uShadow; uniform mat4 uShadowM,uInv; uniform vec3 uCam,uSunCol,uSunDir,uFoc; uniform float uTime,uNight;
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
      void main(){ float dz=texture2D(tD,vUv).x; vec4 w=uInv*vec4(vUv*2.0-1.0,dz*2.0-1.0,1.0); vec3 P=w.xyz/w.w, D=P-uCam; float L=length(D); D/=L; float t0=max(0.0,(uFoc.y+30.0-uCam.y)/min(D.y,-0.05)); float t1=min(L,(uFoc.y-8.0-uCam.y)/min(D.y,-0.05)); float s=0.0; const int N=22; float st=(t1-t0)/float(N), j=ign(gl_FragCoord.xy);
        for(int i=0;i<N;i++){ vec3 q=uCam+D*(t0+st*(float(i)+j)); vec4 h=uShadowM*vec4(q,1.0); vec3 p=h.xyz*0.5+0.5; float v=1.0; if(p.x>0.0&&p.y>0.0&&p.x<1.0&&p.y<1.0) v=step(p.z-0.0004,texture2D(uShadow,p.xy).x); s+=v*mix(0.35,1.0,smoothstep(28.0,0.0,q.y-uFoc.y))*smoothstep(42.0,24.0,length(q.xz-uFoc.xz))*smoothstep(-7.0,-2.0,q.y-uFoc.y); }
        s*=max(st,0.0); float ph=pow(clamp(dot(D,uSunDir)*0.5+0.5,0.0,1.0),2.0)*0.8+0.35; gl_FragColor=vec4(uSunCol*vec3(1.0,0.93,0.8)*s*0.00011*ph,1.0); }`, { tD: { value: null }, uShadow: U.uShadow, uShadowM: U.uShadowM, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSunCol: U.uSunCol, uSunDir: U.uSunDir, uFoc: U.uFoc, uTime: U.uTime, uNight: U.uNight, ...cam });
    this.mFinal = pass(/* glsl */ `uniform sampler2D tC,tB; uniform vec2 uRes; uniform float uTime,uBloom,uVig,uExp,uWarm,uFade,uNight,uSat,uKick,uAsp; uniform vec4 uWave[3];
      vec3 film(vec3 x){ x=max(vec3(0.0),x-0.002); return (x*(5.9*x+0.62))/(x*(5.6*x+1.85)+0.12); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 q=vUv-0.5; float r2=dot(q,q); vec2 uv=vUv; for(int i=0;i<3;i++) if(uWave[i].w>0.0){ vec2 d=(vUv-uWave[i].xy)*vec2(uAsp,1.35); float l=length(d), x=(l-uWave[i].z)/(uWave[i].z*0.22+0.012); uv-=d/max(l,0.001)*vec2(1.0/uAsp,0.75)*exp(-x*x)*uWave[i].w; }
        vec2 ca=q*r2*0.0055+q*uKick*0.010; vec3 c=vec3(texture2D(tC,uv+ca).r,texture2D(tC,uv).g,texture2D(tC,uv-ca).b);
        c+=texture2D(tB,uv).rgb*uBloom*(1.0+uKick*0.6); c*=uExp; 
        float l=dot(c,vec3(0.26,0.62,0.12)); c=mix(vec3(l),c,1.02*uSat);
        c=film(c);
        float y=dot(c,vec3(0.3,0.59,0.11)); // split tone: teal shadows, honeyed highlights
        c+=mix(vec3(-0.012,0.001,0.018),vec3(0.026,0.006,-0.030),smoothstep(0.05,0.75,y))*(1.0-0.4*uNight)*(1.0+uWarm);
        c=mix(c,c*c*(3.0-2.0*c),0.62*(1.0-smoothstep(0.25,0.75,y)))*0.985;
        float v=smoothstep(1.05,0.25,length(q*vec2(1.0,1.12))*1.18); c*=mix(1.0,0.36+0.64*v,uVig);
        c=pow(max(c,0.0),vec3(1.0/2.2)); c+=(h(vUv*uRes+fract(uTime)*61.0)-0.5)*0.016; c*=1.0-uFade; gl_FragColor=vec4(c,1.0); }`, { tC: { value: null }, tB: { value: null }, uRes: { value: new THREE.Vector2() }, uTime: U.uTime, uBloom: { value: 1 }, uVig: { value: 1 }, uExp: { value: 1 }, uWarm: { value: 0 }, uFade: { value: 0 }, uNight: U.uNight, uSat: { value: 1 }, uKick: { value: 0 }, uAsp: { value: 1 }, uWave: { value: [0, 1, 2].map(() => new THREE.Vector4()) } });
    // light sharpen + edge smoothing at output
    this.mAA = pass(/* glsl */ `uniform sampler2D tC; uniform vec2 uPx; uniform float uSharp, uFx; float L(vec3 c){ return dot(c,vec3(0.3,0.59,0.11)); }
      void main(){ vec3 m=texture2D(tC,vUv).rgb, n=texture2D(tC,vUv+vec2(0.,uPx.y)).rgb, s=texture2D(tC,vUv-vec2(0.,uPx.y)).rgb, e=texture2D(tC,vUv+vec2(uPx.x,0.)).rgb, w=texture2D(tC,vUv-vec2(uPx.x,0.)).rgb;
        vec3 c=m; if(uFx>0.5){ float ln=L(n),ls=L(s),le=L(e),lw=L(w),lm=L(m); float a=max(max(ln,ls),max(le,lw)),b=min(min(ln,ls),min(le,lw)),g=max(a,lm)-min(b,lm); if(g>0.07){ vec2 d=vec2(-(ln-ls),le-lw); d=d/(length(d)+1e-4); c=0.5*(texture2D(tC,vUv+d.yx*vec2(1.,1.)*uPx*0.5).rgb+texture2D(tC,vUv-d.yx*uPx*0.5).rgb); c=mix(m,(n+s+e+w+m)*0.2,0.5); } }
        else { vec3 mn=min(m,min(min(n,s),min(e,w))), mx=max(m,max(max(n,s),max(e,w))); vec3 a=sqrt(clamp(min(mn,1.0-mx)/max(mx,1e-3),0.0,1.0)); vec3 k=-a*uSharp*0.2; c=(m+(n+s+e+w)*k)/(1.0+4.0*k); }
        gl_FragColor=vec4(clamp(c,0.0,1.0),1.0); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() }, uSharp: { value: 0.65 }, uFx: { value: 0 } });
    this.setQuality(QUALITY.high);
  }
  private rt(w: number, h: number, type: THREE.TextureDataType = THREE.HalfFloatType, o: any = {}) { return new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o }); }
  setQuality(q: Quality) {
    this.q = q; U.uSoft.value = q.soft; this.mDof.defines.TAPS = q.dof; this.mDof.needsUpdate = true;
    for (const t of [this.shS, this.shD]) t?.dispose();
    const mk = (n: number) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; return t; };
    this.shS = mk(q.shadow); this.shD = mk(Math.min(2048, q.shadow)); U.uShadow.value = this.shS.depthTexture; U.uShadowDyn.value = this.shD.depthTexture; U.uShadowTexel.value = 1 / q.shadow; this.staticDirty = true;
    if (this.w > 1) this.resize(this.w, this.h, true);
  }
  resize(w: number, h: number, force = false) {
    if (!force && w === this.w && h === this.h && this.scene) return; this.w = w; this.h = h;
    for (const t of [this.scene, this.half, this.dof, this.ao, this.aoB, this.comp, this.ldr, this.shaft, this.glow, ...this.bloom]) t?.dispose();
    this.scene = this.rt(w, h, THREE.HalfFloatType, { depthBuffer: true, samples: this.q.msaa }); this.scene.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    this.half = this.rt(hw, hh); this.dof = this.rt(hw, hh); this.ao = this.rt(hw, hh, THREE.UnsignedByteType); this.aoB = this.rt(hw, hh, THREE.UnsignedByteType); this.comp = this.rt(w, h); this.ldr = this.rt(w, h, THREE.UnsignedByteType); this.shaft = this.rt(Math.ceil(w / 4), Math.ceil(h / 4)); this.glow = this.rt(w, h);
    this.bloom = []; let bw = hw, bh = hh; for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); this.bloom.push(this.rt(bw, bh)); }
  }
  blit(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) { this.fsq.material = m; this.r.setRenderTarget(t); this.r.render(this.fsScene, this.fsCam); }

  private shadows(scene: THREE.Scene, focus: THREE.Vector3) {
    const r = this.r, c = this.shCam, sun = U.uSunDir.value;
    const moved = focus.distanceTo(this.lastFocus) > this.span * 0.09, turned = sun.distanceTo(this.lastSun) > 0.006;
    const now = U.uTime.value; if (this.staticDirty || moved || turned || (this.staticSoon && now - this.lastStatic > 0.4)) { this.staticSoon = false; this.lastStatic = now;
      this.lastFocus.copy(focus); this.lastSun.copy(sun); const s = this.span / 2;
      c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 260; c.position.copy(focus).addScaledVector(sun, 125); c.up.set(0, 1, 0); if (Math.abs(sun.y) > 0.99) c.up.set(0, 0, 1); c.lookAt(focus);
      c.updateMatrixWorld(true);
      // snap to texels so edges stay calm
      const t = this.span / this.q.shadow, e = new THREE.Vector3(1, 0, 0).applyQuaternion(c.quaternion), f = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion), a = focus.dot(e), b = focus.dot(f);
      c.position.addScaledVector(e, Math.round(a / t) * t - a).addScaledVector(f, Math.round(b / t) * t - b);
      c.updateMatrixWorld(true); c.updateProjectionMatrix(); U.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); U.uShadowSpan.value = this.span;
      c.layers.set(LAYER.STATIC); scene.overrideMaterial = this.shMat; r.setRenderTarget(this.shS); r.clear(true, true, false); r.render(scene, c); this.staticDirty = false;
    }
    c.layers.set(LAYER.DYN); scene.overrideMaterial = this.shMat; r.setRenderTarget(this.shD); r.clear(true, true, false); r.render(scene, c); scene.overrideMaterial = null;
  }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, focus: THREE.Vector3, target: THREE.WebGLRenderTarget | null = null) {
    const r = this.r, q = this.q; r.autoClear = false;
    const bg = scene.background; scene.background = null;
    U.uFoc.value.copy(focus); this.shadows(scene, focus);
    const fd = focus.clone().applyMatrix4(cam.matrixWorldInverse).z * -1; U.uFocusDist.value = fd;
    r.setRenderTarget(this.scene); const f = U.uFog.value; r.setClearColor(f, 1); r.clear(true, true, false); cam.layers.enableAll(); r.render(scene, cam);
    const hw = this.half.width, hh = this.half.height, tn = Math.tan((cam.fov * Math.PI) / 360), D = this.scene.depthTexture;
    for (const m of [this.mAO, this.mBlur, this.mPre, this.mComp, this.mShaft]) { m.uniforms.uNear.value = cam.near; m.uniforms.uFar.value = cam.far; }
    const G = this.stage; if (G) { G.ready(cam, D!, this.w, this.h); r.setRenderTarget(this.glow); r.setClearColor(0, 0); r.clear(true, false, false); r.render(G.scene, cam); }
    const aok = q.ao ? 1 : 0;
    if (q.ao) { const u = this.mAO.uniforms; u.tD.value = D; u.uPx.value.set(1 / this.w, 1 / this.h); u.uTan.value.set(tn * cam.aspect, tn); this.blit(this.mAO, this.ao); const b = this.mBlur.uniforms; b.tA.value = this.ao.texture; b.tD.value = D; b.uPx.value.set(1 / hw, 1 / hh); this.blit(this.mBlur, this.aoB); }
    r.setRenderTarget(this.shaft); r.setClearColor(0, 1); r.clear(true, false, false);
    if (q.shafts) { const u = this.mShaft.uniforms; u.tD.value = D; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uCam.value.copy(cam.position); this.blit(this.mShaft, this.shaft); }
    const max = this.h * 0.0105;
    for (const m of [this.mPre, this.mComp]) { const u = m.uniforms; u.uFocus.value = fd; u.uAper.value = this.aperture; u.uTilt.value = this.tilt; u.uFocusY.value = this.focusY; u.uBand.value = this.band; u.tC.value = this.scene.texture; u.tD.value = D; u.tAO.value = this.aoB.texture; u.tSh.value = this.shaft.texture; u.uAOk.value = aok; u.tG.value = this.glow.texture; u.uHush.value = G?.hush ?? 0; }
    this.mPre.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.blit(this.mPre, this.half);
    this.mDof.uniforms.tC.value = this.half.texture; this.mDof.uniforms.uPx.value.set(1 / hw, 1 / hh); this.mDof.uniforms.uMax.value = max; this.blit(this.mDof, this.dof);
    this.mComp.uniforms.tB.value = this.dof.texture; this.mComp.uniforms.uPxB.value.set(1.1 / hw, 1.1 / hh); this.mComp.uniforms.uMax.value = max; this.blit(this.mComp, this.comp);
    // bloom
    let src: THREE.WebGLRenderTarget = this.dof; for (let i = 0; i < this.bloom.length; i++) { const u = this.mDown.uniforms; u.tC.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uTh.value = i === 0 ? 0.95 : 0; this.blit(this.mDown, this.bloom[i]); src = this.bloom[i]; }
    for (let i = this.bloom.length - 1; i > 0; i--) { const u = this.mUp.uniforms; u.tC.value = this.bloom[i].texture; u.uPx.value.set(1 / this.bloom[i].width, 1 / this.bloom[i].height); u.uK.value = 0.85; this.blit(this.mUp, this.bloom[i - 1]); }
    const u = this.mFinal.uniforms; u.tC.value = this.comp.texture; u.tB.value = this.bloom[0].texture; u.uRes.value.set(this.w, this.h); u.uBloom.value = 0.11 * this.bloomK; u.uVig.value = this.vignette; u.uExp.value = this.exposure; u.uWarm.value = this.warmth; u.uFade.value = this.fade; u.uSat.value = this.sat; u.uAsp.value = this.w / this.h; if (G) { u.uKick.value = G.kick; G.ripples(cam, u.uWave.value); } this.blit(this.mFinal, this.ldr);
    this.mAA.uniforms.tC.value = this.ldr.texture; this.mAA.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.mAA.uniforms.uFx.value = q.msaa ? 0 : 1; this.blit(this.mAA, target);
    scene.background = bg; r.setRenderTarget(null);
  }
}
