import * as THREE from 'three';
import { U } from './globals';
import { H, LW } from '../world/world';

const COMMON = /* glsl */ `
precision highp sampler3D;
uniform float uTime, uNight, uShadowTexel, uShadowSpan, uFocusDist, uCut, uSoft, uClear;
uniform vec3 uSunDir, uSunCol, uSky, uGnd, uFog, uFogLow, uCutPos, uCutDir;
uniform vec4 uCarry; uniform vec4 uPulse[4]; uniform vec3 uPulseC[4];
/* spells light what is round them */
vec3 pulses(vec3 p, vec3 n){ vec3 o=vec3(0.0); for(int i=0;i<4;i++){ float R=uPulse[i].w; if(R>0.0){ vec3 d=uPulse[i].xyz-p; float q=length(d); if(q<R){ float k=1.0-q/R; o+=uPulseC[i]*(0.30+0.70*clamp(dot(n,d/max(q,0.05)),0.0,1.0))*k*k; } } } return o; }
uniform sampler3D uVolA, uVolB;
uniform sampler2D uShadow, uShadowDyn, uDetail, uCover;
uniform vec4 uWin;
uniform mat4 uShadowM;
const vec3 DIM = vec3(${LW}.0, ${LW}.0, ${H}.0);
/* 1 where a chunk of full detail stands, 0 where only the far skin is drawn; the two dither into each other */
float cover(vec2 p){ vec2 d=abs(p-uWin.xy); return max(d.x,d.y)>63.0 ? 0.0 : texture2D(uCover,p/${LW}.0).r; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec4 volA(vec3 p){ return texture(uVolA, p.xzy/DIM); }
vec4 volB(vec3 p){ vec4 v = texture(uVolB, p.xzy/DIM); return v*v*4.0; }
/* contact-hardening soft shadow */
float shadow(vec3 wp, vec3 n){
  vec3 q = wp + n*0.055 + uSunDir*0.03;
  vec4 s = uShadowM*vec4(q,1.0); vec3 p = s.xyz*0.5+0.5;
  if(p.x<0.0||p.y<0.0||p.x>1.0||p.y>1.0||p.z>1.0) return 1.0;
  float a = ign(gl_FragCoord.xy)*6.2831853, px = uShadowTexel;
  float bias = 0.00021;
  float bl=0.0, bn=0.0;
  for(int i=0;i<6;i++){ float r=sqrt((float(i)+0.5)/6.0)*0.55/uShadowSpan, t=a+float(i)*2.39996; float d=texture2D(uShadow,p.xy+vec2(cos(t),sin(t))*r).x; if(d<p.z-bias){bl+=d;bn+=1.0;} }
  float pen = bn>0.0 ? clamp((p.z-bl/bn)*5.4, 0.0, 1.0) : 0.12;
  float rad = mix(0.035, 0.62, pen)/uShadowSpan; rad=max(rad, px*1.4);
  float v=0.0, vd=0.0;
  int N=int(uSoft);
  for(int i=0;i<N;i++){ float r=sqrt((float(i)+0.5)/uSoft)*rad, t=a+float(i)*2.39996; vec2 o=vec2(cos(t),sin(t))*r; v+=step(p.z-bias,texture2D(uShadow,p.xy+o).x); }
  for(int i=0;i<6;i++){ float r=sqrt((float(i)+0.5)/6.0)*max(0.075/uShadowSpan,px*1.5), t=a+float(i)*2.39996; vd+=step(p.z-bias,texture2D(uShadowDyn,p.xy+vec2(cos(t),sin(t))*r).x); }
  vec2 e=smoothstep(0.5,0.46,abs(p.xy-0.5));
  return mix(1.0, (v/uSoft)*(vd/6.0), e.x*e.y);
}
vec3 fogged(vec3 c, vec3 wp, float vd){
  float lw = max(0.0, 12.5-wp.y+(texture2D(uDetail,wp.xz*0.013+vec2(uTime*0.002,0.0)).g-0.5)*7.0); float low = 1.0-exp(-lw*lw*0.021);
  float f = 1.0-exp(-max(0.0, vd-uFocusDist+4.0)*0.0085*(1.0-uClear));
  c = mix(c, uFog, f*0.85);
  return mix(c, uFogLow, clamp(low,0.0,1.0));
}
`;

const VERT_FX = /* glsl */ `
uniform float uTime, uWind;
vec3 windy(vec3 wp, float kind, float sway){
  if(sway<=0.001) return wp;
  if(kind>7.5 && kind<8.5){ float s=sway*sway; wp.x+=sin(uTime*9.0+wp.y*7.0+wp.z*3.0)*0.07*s; wp.z+=cos(uTime*7.3+wp.y*6.0+wp.x*3.0)*0.06*s; wp.y+=sin(uTime*13.0+wp.x*9.0)*0.05*s; return wp; }
  if(kind>3.5 && kind<4.5 && sway>0.13){ float p=uTime*4.2-sway*5.0; wp.y+=sin(p)*0.10*sway*uWind; wp.x+=cos(p*0.8)*0.07*sway; wp.z+=sin(p+0.6)*0.14*sway*uWind; return wp; }
  float g = sin(uTime*0.9+wp.x*0.28+wp.z*0.22)*0.5+0.5; g=0.35+g*g;
  vec2 w = vec2(sin(uTime*2.1+wp.x*1.7+wp.y), cos(uTime*1.7+wp.z*1.9+wp.y*0.7));
  wp.xz += (w*0.045+vec2(0.05,0.03)*g)*sway*uWind*g; return wp;
}`;

const FRAG_WORLD = /* glsl */ `
${COMMON}
varying vec3 vW, vN; varying vec4 vC, vE; varying float vD;
uniform vec4 uTint, uMine, uHover; uniform float uFlash; uniform float uOpacity;
#ifdef GHOST
uniform vec4 uGhost;
#endif
void main(){
  int k = int(vE.x+0.5);
  float glow = vE.y/255.0, gloss = vE.w/255.0;
  #ifdef CUTAWAY
  { float cv=cover(vW.xz-normalize(vN).xz*0.06); if(cv<0.995 && ign(gl_FragCoord.xy)>=cv) discard; }
  if(uCut>0.001){
    vec3 r = vW-uCutPos; float t = dot(r,uCutDir); vec3 pr = r-uCutDir*t; float d = length(pr*vec3(1.0,0.85,1.0));
    float rad = (2.3+max(t,0.0)*0.14)*uCut;
    float a = smoothstep(rad, rad-0.4, d)*(k==3 ? smoothstep(-0.5,0.0,t)*smoothstep(-0.9,-0.6,r.y) : smoothstep(0.25,0.7,t)*smoothstep(0.45,0.58,r.y));
    if(a > 0.02+ign(gl_FragCoord.xy)*0.96) discard;
  }
  #endif
  vec3 Ng = normalize(vN); vec3 V = normalize(cameraPosition-vW);
  #ifdef CUTAWAY
  if(!gl_FrontFacing && k!=11 && k!=3 && k!=4 && k!=8 && glow<0.45){ // the cut face of the diorama: packed earth in layers
    vec4 e1=texture2D(uDetail,vec2(vW.x+vW.z,vW.y*2.2)*0.05), e2=texture2D(uDetail,vec2(vW.x-vW.z,vW.y)*0.21); float st=smoothstep(0.42,0.6,fract(vW.y*0.23+e1.g*0.9));
    vec3 ec=mix(vec3(0.030,0.021,0.016),vec3(0.062,0.043,0.030),st)*(0.45+e2.r*0.9); ec=mix(ec*0.35,ec,smoothstep(0.0,14.0,vW.y)); gl_FragColor = vec4(ec*(dot(uSky,vec3(0.33))*1.9+0.12),1.0); return; }
  #endif
  if(!gl_FrontFacing && k!=11 && k!=3) Ng = -Ng;
  vec3 an = abs(Ng); vec2 uv = an.y>0.62 ? vW.xz : (an.x>an.z ? vW.zy : vW.xy);
  bool soft = k==11||k==3||k==8||k==7||k==9;
  vec4 det = texture2D(uDetail, uv*0.42 + (k==2? vec2(0.0):vec2(0.13)));
  vec4 det2 = texture2D(uDetail, uv*0.071+0.37);
  vec3 alb = vC.rgb*vC.rgb*(vC.rgb*0.3+0.7);
  vec3 N = Ng;
  // dry-brushed edges, the way a painted miniature catches the light
  float curv = clamp(length(fwidth(vN))/max(length(fwidth(vW)),1e-5)*0.055, 0.0, 1.0);
  if(!soft){
    float bs = (k==0||k==5) ? 0.055 : (k==2 ? 0.03 : (k==1 ? 0.04 : 0.012));
    vec3 dx=dFdx(vW), dy=dFdy(vW); float hx=dFdx(det.a), hy=dFdy(det.a);
    vec3 r1=cross(dy,Ng), r2=cross(Ng,dx); float dd=dot(dx,r1);
    vec3 g=sign(dd)*(hx*r1+hy*r2); N=normalize(abs(dd)*Ng-g*bs*1.0);
    if(any(isnan(N))) N=Ng;
    float m = (k==6||k==10)?0.25:1.0;
    alb *= mix(1.0, 0.62+det.r*0.78, 0.75*m); alb *= mix(1.0, 0.72+det2.g*0.56, 0.7*m);
    if(k==0) { alb = mix(alb, alb*vec3(1.12,1.0,0.84), (det2.r-0.4)*0.9); }
    float e = curv*(0.35+det.r);
    alb = mix(alb, alb*1.55+0.035, clamp(e,0.0,1.0)*((k==0||k==5||k==2)?0.62:0.2));
  }
  if(k==3 && gloss>0.4){ vec4 fl=texture2D(uDetail,uv*0.95+0.21), f2=texture2D(uDetail,uv*0.37); float h=fl.r*0.65+f2.r*0.5; alb*=0.30+1.25*smoothstep(0.36,0.80,h); alb*=mix(0.34,1.08,smoothstep(-0.55,0.75,Ng.y))*(0.72+0.28*smoothstep(0.05,0.6,dot(Ng,V))); vec3 dx=dFdx(vW),dy=dFdy(vW); float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(dy,Ng),r2=cross(Ng,dx); float dd=dot(dx,r1); vec3 q=normalize(abs(dd)*Ng-sign(dd)*(hx*r1+hy*r2)*0.10); if(!any(isnan(q))) N=q; gloss=0.05; }
  else if(k==3) alb*=0.8+det2.g*0.4;
  #ifdef CUTAWAY
  if(uMine.w>0.0){ vec3 q=vW-uMine.xyz; if(all(greaterThan(q,vec3(-0.12)))&&all(lessThan(q,vec3(1.12)))){ float c1=texture2D(uDetail,uv*0.21+uMine.xz*0.13).b, c2=texture2D(uDetail,uv*0.47+0.3).b; float r=length(q-0.5); float cr=smoothstep(0.985-uMine.w*0.36,1.0,max(c1,c2*0.97)+0.06*(1.0-r)); alb*=1.0-0.88*cr; alb*=1.0-uMine.w*0.12; } }
  #endif
  float NoL = dot(N,uSunDir);
  float sh = shadow(vW, Ng);
  vec3 sp = vW+Ng*0.52;
  vec4 A = volA(sp), Bl = volB(sp);
  float ao = A.a; vec3 bounce = A.rgb*0.4;
  float wrap = soft||k==10 ? 0.35 : (k==1||k==4 ? 0.16 : 0.03);
  float dif = clamp((NoL+wrap)/(1.0+wrap),0.0,1.0);
  vec3 sun = uSunCol*sh;
  vec3 amb = mix(uGnd, uSky, N.y*0.5+0.5)*(ao*ao*0.8+ao*0.2)*0.86 + bounce*(uSunCol*0.34+uSky*0.18);
  // lamps, with a cheap directional term from the volume gradient
  vec3 l2 = volB(vW+Ng*1.35).rgb; vec3 lamp = (Bl.rgb*0.72+l2*0.5)*1.25;
  lamp += vec3(1.0,0.56,0.2)*(Bl.a*0.9)*uNight;
  lamp *= mix(1.0, 0.42, (1.0-uNight)*smoothstep(0.25,0.7,ao)); // lamps fade against daylight
  float cd = length(uCarry.xyz-vW); vec3 cl=(uCarry.xyz-vW)/max(cd,0.01);
  lamp += vec3(1.0,0.62,0.3)*uCarry.w*(0.35+0.65*clamp(dot(N,cl),0.0,1.0))*max(0.0,1.0-cd/6.5)/(0.6+cd*cd*0.22);
  lamp += pulses(vW,N);
  vec3 col = alb*(sun*dif + amb + lamp);
  if(k==11||k==3){ float bk=pow(clamp(dot(-V,uSunDir)*0.5+0.5,0.0,1.0),2.0); col += alb*vec3(1.05,1.0,0.45)*sun*(0.20+0.55*bk)*(k==3?0.55:0.45); }
  // speculars
  vec3 Hh = normalize(uSunDir+V); float NoH=clamp(dot(N,Hh),0.0,1.0), fr=pow(1.0-clamp(dot(N,V),0.0,1.0),4.0);
  float sm = gloss*(soft?1.0:(0.55+det.r*0.9)); float pw = mix(6.0,160.0,sm*sm);
  vec3 sc = k==6 ? alb*2.4 : vec3(1.0);
  col += sc*sun*max(NoL,0.0)*pow(NoH,pw)*(pw+8.0)*0.0125*sm*0.9;
  vec3 Rr = reflect(-V,N); vec3 env = mix(uGnd*0.6,uSky*1.25,smoothstep(-0.3,0.6,Rr.y))*ao + lamp*0.5;
  col += env*sc*(k==6?0.55:0.0+fr*0.55)*sm;
  if(k==7){ // leaded glass: dark and reflective by day, glowing at dusk
    float fl=0.88+0.12*sin(uTime*1.3+floor(vW.x)*3.1+floor(vW.z)*5.3+floor(vW.y));
    vec3 day = vec3(0.05,0.075,0.085)+env*(0.25+fr)+sun*pow(NoH,60.0)*0.8; vec3 lit = alb*vec3(1.0,0.72,0.38);
    col = mix(day + lit*0.9, lit*5.2*fl, uNight);
  }
  if(k==8){ float fl=0.8+0.25*sin(uTime*11.0+vW.x*4.0)+0.12*sin(uTime*23.0+vW.z*5.0); col = alb*(1.2+5.5*glow*fl)*vec3(1.05,0.86,0.62)*(0.75+uNight*0.35); }
  if(k==9){ float pu=0.75+0.25*sin(uTime*0.9+vW.x+vW.z*1.3); col = alb*(sun*(dif*0.6+0.25)+amb*1.2+lamp*0.4) + alb*alb*vec3(0.5,0.95,1.15)*(0.75+fr*2.4)*pu*1.5 + sun*pow(NoH,120.0)*1.5; }
  #ifdef CUTAWAY
  if(uHover.w>0.0){ vec3 q=vW-uHover.xyz; if(all(greaterThan(q,vec3(-0.14)))&&all(lessThan(q,vec3(1.14)))){ vec3 e=abs(q-0.5); float m1=max(e.x,max(e.y,e.z)), m3=min(e.x,min(e.y,e.z)), m2=e.x+e.y+e.z-m1-m3; col+=(vec3(0.30,0.26,0.17)*(uSunCol.g*0.12+0.25)+col*0.12)*uHover.w*(0.35+1.7*smoothstep(0.38,0.52,m2)); } }
  #endif
  #ifdef GHOST
  { // somebody remembered: wound out of thread, brighter at the edges, never quite all there
    float row=fract(vW.y*13.0+sin((vW.x+vW.z)*7.0)*0.12); if(ign(gl_FragCoord.xy)>uGhost.w*(0.55+0.45*smoothstep(0.05,0.35,row))) discard;
    float l=dot(alb,vec3(0.3,0.6,0.1)); col=uGhost.rgb*(0.22+l*1.5+fr*2.6)*(0.72+0.4*smoothstep(0.1,0.5,row))*(0.94+0.06*sin(uTime*5.0+vW.y*9.0)); if(k==8) col*=0.4; }
  #endif
  col = mix(col, uTint.rgb, uTint.a); col += uFlash;
  col = fogged(col, vW, vD);
  if(!(dot(col,col)<1.0e6)) col = uFog*0.5;
  gl_FragColor = vec4(max(col,vec3(0.0)), uOpacity);
}`;

const VERT_WORLD = /* glsl */ `
attribute vec4 color; attribute vec4 ext;
varying vec3 vW, vN; varying vec4 vC, vE; varying float vD;
${VERT_FX}
void main(){
  vec4 p = vec4(position,1.0); vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix*p; n = mat3(instanceMatrix)*n;
  #endif
  vec4 wp = modelMatrix*p; wp.xyz = windy(wp.xyz, ext.x, ext.z/255.0);
  vW = wp.xyz; vN = mat3(modelMatrix)*n; vN = dot(vN,vN)>1e-6 ? normalize(vN) : vec3(0.0,1.0,0.0); vC = color; vE = ext;
  #ifdef USE_INSTANCING_COLOR
  vC.rgb *= instanceColor;
  #endif
  vec4 mv = viewMatrix*wp; vD = -mv.z; gl_Position = projectionMatrix*mv;
}`;

export function worldMaterial(cut = false) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT_WORLD, fragmentShader: FRAG_WORLD, defines: cut ? { CUTAWAY: 1 } : {},
    uniforms: { ...U, uTint: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlash: { value: 0 }, uOpacity: { value: 1 } }, side: THREE.DoubleSide,
  });
}
/** people who are only remembered */
export function ghostMaterial(c: [number, number, number]) { const m = worldMaterial(false); m.defines = { GHOST: 1 }; m.uniforms.uGhost = { value: new THREE.Vector4(c[0], c[1], c[2], 0) }; return m; }
/** The far skin: same light, no volumes, no fine carving. */
const FRAG_FAR = /* glsl */ `
${COMMON}
varying vec3 vW, vN; varying vec4 vC, vE; varying float vD;
void main(){
  int k = int(vE.x+0.5)-32; float dn=ign(gl_FragCoord.xy); vec3 Ng=normalize(vN);
  if(dn<cover(vW.xz-Ng.xz*0.06)) discard; if(dn<smoothstep(uWin.w*0.84,uWin.w,length(vW.xz-uWin.xy))) discard;
  if(!gl_FrontFacing) Ng=-Ng; vec3 V=normalize(cameraPosition-vW), an=abs(Ng); vec2 uv = an.y>0.62 ? vW.xz : (an.x>an.z ? vW.zy : vW.xy);
  vec4 det=texture2D(uDetail,uv*0.42+0.13), det2=texture2D(uDetail,uv*0.071+0.37), d3=texture2D(uDetail,uv*0.19+0.61); float ao=vC.a; vec3 alb=vC.rgb*vC.rgb*(vC.rgb*0.3+0.7); vec3 N=Ng;
  float bs = k==3 ? 0.9 : k==11 ? 0.22 : k==0 ? 0.5 : 0.18; N=normalize(Ng+vec3(det.r-0.5,(d3.g-0.5)*0.4,det.g-0.5)*bs+vec3(d3.r-0.5,0.0,d3.b-0.5)*bs*0.8);
  if(k==3){ alb*=0.35+1.25*smoothstep(0.3,0.75,det.r*0.6+d3.r*0.5); alb*=mix(0.45,1.05,smoothstep(-0.3,0.8,Ng.y)); } else if(k==5){ float r=fract((an.y>0.5? vW.y*1.0+0.1 : vW.y)*3.0+det2.r*0.4); alb*=0.72+0.5*det.r+0.18*r; } else { alb*=mix(1.0,0.6+det.r*0.8,0.8); alb*=mix(1.0,0.7+det2.g*0.6,0.75); }
  if(k==0&&an.y<0.62){ float cr=smoothstep(0.55,0.95,d3.b); alb*=1.0-0.45*cr; }
  float NoL=dot(N,uSunDir), sh=shadow(vW,Ng), wrap=(k==3||k==11)?0.3:0.05, dif=clamp((NoL+wrap)/(1.0+wrap),0.0,1.0); vec3 sun=uSunCol*sh, amb=mix(uGnd,uSky,N.y*0.5+0.5)*(ao*ao*0.8+ao*0.2)*0.86+alb*(1.0-ao)*0.4*uSunCol*0.3+pulses(vW,N);
  vec3 col=alb*(sun*dif*mix(0.6,1.0,ao)+amb+vec3(1.0,0.56,0.2)*0.05*uNight); float fr=pow(1.0-clamp(dot(N,V),0.0,1.0),4.0); vec3 Hh=normalize(uSunDir+V);
  if(k==7){ vec2 w=abs(fract(vec2(uv.x,uv.y))-0.5); float pane=step(w.x,0.32)*step(w.y,0.38); float fl=0.88+0.12*sin(uTime*1.3+floor(vW.x)*3.1+floor(vW.z)*5.3); vec3 wall=vec3(0.20,0.15,0.10)*(sun*dif+amb); vec3 day=vec3(0.05,0.075,0.085)+uSky*0.2; col=mix(wall,mix(day,vec3(0.75,0.36,0.10)*5.0*fl,uNight),pane); }
  if(k==8){ col=vec3(1.0,0.42,0.10)*(0.7+4.5*uNight); } if(k==9){ col=alb*(1.0+2.6*uNight)+alb*(sun*dif+amb)*0.5; } if(k==6) col+=alb*sun*pow(clamp(dot(N,Hh),0.0,1.0),24.0)*2.5;
  if(k==12){ vec2 q=vW.xz; float n1=texture2D(uDetail,q*0.17+vec2(uTime*0.01,uTime*0.007)).g, n2=texture2D(uDetail,q*0.31-uTime*0.013).g; N=normalize(vec3((n1-0.5)*0.35,1.0,(n2-0.5)*0.35)); fr=0.03+0.97*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0); bool icy=vC.b*vC.b>0.5; vec3 b=an.y>0.5?(icy?vec3(0.25,0.42,0.5):vec3(0.035,0.12,0.13)):vec3(0.35,0.5,0.52); col=b*(uSunCol*sh*0.8+uSky*0.8)+mix(uFog,uSky,0.6)*(fr*1.1+0.05)+uSunCol*sh*pow(clamp(dot(N,Hh),0.0,1.0),200.0)*2.5; }
  col=fogged(col,vW,vD); if(!(dot(col,col)<1.0e6)) col=uFog*0.5; gl_FragColor=vec4(max(col,vec3(0.0)),1.0);
}`;
export const farMaterial = () => new THREE.ShaderMaterial({ vertexShader: VERT_WORLD, fragmentShader: FRAG_FAR, uniforms: { ...U }, side: THREE.DoubleSide });
export const shadowMaterial = () => new THREE.ShaderMaterial({
  vertexShader: /* glsl */ `attribute vec4 ext; varying float vK; varying vec2 vP; ${VERT_FX}
  void main(){ vec4 p=vec4(position,1.0);
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;
  #endif
  vec4 wp=modelMatrix*p; vK=ext.x; vP=wp.xz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: /* glsl */ `varying float vK; varying vec2 vP; uniform sampler2D uCover; uniform vec4 uWin; void main(){ float k=mod(vK+0.5,32.0); if(k>8.0&&k<9.0) discard; if(vK>31.5){ vec2 d=abs(vP-uWin.xy); if(max(d.x,d.y)<63.0&&texture2D(uCover,vP/${LW}.0).r>0.5) discard; } gl_FragColor=vec4(1.0); }`,
  uniforms: { uTime: U.uTime, uWind: U.uWind, uCover: U.uCover, uWin: U.uWin }, side: THREE.DoubleSide, colorWrite: false,
});

/** Pond, stream and waterfalls. */
export const waterMaterial = () => new THREE.ShaderMaterial({
  transparent: true, side: THREE.DoubleSide, uniforms: { ...U },
  vertexShader: /* glsl */ `attribute vec4 wat; varying vec3 vW, vN; varying vec4 vA; varying float vD; uniform float uTime;
  void main(){ vec3 p=position; if(wat.y<0.5){ p.y+=sin(uTime*1.4+p.x*1.3+p.z*0.9)*0.018+sin(uTime*2.2-p.z*2.3)*0.012; } vW=p; vN=normal; vA=wat; vec4 mv=viewMatrix*vec4(p,1.0); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vW, vN; varying vec4 vA; varying float vD;
  float h(vec2 p){ return texture2D(uDetail,p).g; }
  void main(){
    { float cv=cover(vW.xz); if(cv<0.995 && ign(gl_FragCoord.xy)>=cv) discard; }
    vec3 V=normalize(cameraPosition-vW); float t=uTime; bool fall=vA.y>0.5;
    vec3 N; float foam; vec3 base; float al;
    vec2 fl = vA.zw*2.0-1.0;
    if(fall){
      vec2 q = vec2((abs(vN.x)>abs(vN.z)?vW.z:vW.x), vW.y);
      float s = texture2D(uDetail, vec2(q.x*0.55, q.y*0.05+t*0.16)).r, s2=texture2D(uDetail, vec2(q.x*0.23+0.3, q.y*0.028+t*0.105)).g;
      foam = smoothstep(0.42,0.72,s*0.62+s2*0.5); N=normalize(vN+vec3(s-0.5,0.25,s2-0.5)*0.7); base=vec3(0.075,0.20,0.23); al=0.72+foam*0.28;
      foam=max(foam*0.95, vA.x*0.8);
    } else {
      vec2 q=vW.xz; vec2 m=fl*t*0.16;
      float e=0.02; vec2 a1=q*0.17-m+vec2(t*0.010,t*0.007), a2=q*0.31-m*1.3-vec2(t*0.013,-t*0.009);
      float c=h(a1)+h(a2)*0.6; float dx=h(a1+vec2(e,0.0))+h(a2+vec2(e,0.0))*0.6-c, dz=h(a1+vec2(0.0,e))+h(a2+vec2(0.0,e))*0.6-c;
      N=normalize(vec3(-dx*1.5,1.0,-dz*1.5));
      float edge=vA.x; float fn=h(q*0.55-m*1.8+vec2(0.0,t*0.02));
      foam=smoothstep(0.62,0.9,edge+fn*0.42-0.13+sin(t*1.6+edge*9.0)*0.03)*0.85;
      base=mix(vec3(0.03,0.115,0.125), vec3(0.12,0.24,0.20), smoothstep(0.0,0.9,edge)); al=0.80+0.18*foam;
    }
    float sh=shadow(vW+vec3(0.0,0.05,0.0),vec3(0.0,1.0,0.0)); vec4 A=volA(vW+vec3(0.0,0.4,0.0)); vec4 Bl=volB(vW+vec3(0.0,0.45,0.0));
    vec3 lamp=Bl.rgb*1.2+vec3(1.0,0.56,0.2)*Bl.a*uNight+pulses(vW,N)*0.8;
    vec3 R=reflect(-V,N); float fr=0.03+0.97*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0);
    vec3 amb=mix(uGnd,uSky,0.8)*A.a;
    vec3 col=base*(uSunCol*sh*(0.35+0.65*clamp(dot(N,uSunDir),0.0,1.0))+amb+lamp);
    col+=(mix(uFog,uSky,0.6)*1.1*A.a)*(fr*1.2+0.05); vec3 Hh=normalize(uSunDir+V);
    col+=uSunCol*sh*pow(clamp(dot(N,Hh),0.0,1.0),260.0)*3.5; col+=lamp*pow(clamp(N.y,0.0,1.0),30.0)*0.12;
    vec3 fc=vec3(0.82,0.88,0.88)*(uSunCol*sh*0.55+amb*1.1+lamp); col=mix(col,fc,foam);
    col=fogged(col,vW,vD); float low=1.0-exp(-pow(max(0.0,12.5-vW.y),2.0)*0.021);
    gl_FragColor=vec4(col, al*(1.0-smoothstep(0.75,1.0,low)));
  }`,
});

/** Distant misty mountains far below the diorama. */
export const backdropMaterial = () => new THREE.ShaderMaterial({
  side: THREE.DoubleSide, uniforms: { ...U },
  vertexShader: /* glsl */ `varying vec3 vW, vN; varying float vD; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normal; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vW, vN; varying float vD; uniform sampler2D uLand;
  void main(){
    if(uCut>0.001){ vec3 o=cameraPosition, d=normalize(vW-o); if(d.y<-0.05){ float t0=(16.0-o.y)/d.y, t1=(0.0-o.y)/d.y; for(int i=0;i<28;i++){ vec3 q=o+d*mix(t0,t1,(float(i)+0.5)/28.0); if(texture2D(uLand,q.xz/256.0).r>0.72){ vec4 e2=texture2D(uDetail,vec2(q.x-q.z,q.y)*0.11); gl_FragColor=vec4(vec3(0.040,0.029,0.022)*(0.5+e2.r*0.8)*(dot(uSky,vec3(0.33))*1.9+0.12)*mix(0.45,1.0,q.y/16.0),1.0); return; } } } }
    vec3 N=normalize(vN); float y=(vW.y+92.0)/62.0; float d=clamp(dot(N,uSunDir),0.0,1.0);
    float n=texture2D(uDetail,vW.xz*0.006).g, n2=texture2D(uDetail,vW.xz*0.021).r;
    float trees=smoothstep(0.35,0.65,texture2D(uDetail,vW.xz*0.05).r);
    vec3 rock=mix(vec3(0.035,0.070,0.072),vec3(0.10,0.125,0.12),n2*0.6+trees*0.4)*(uSunCol*d*0.5+uSky*0.6);
    float mist=smoothstep(0.60,0.10,y+(n-0.5)*0.5+sin(uTime*0.03+vW.x*0.013)*0.03);
    vec3 c=mix(rock, uFogLow, 0.14); c=mix(c, mix(uFogLow,uFog,0.7)*1.08, mist);
    float far=smoothstep(190.0,560.0,vD); c=mix(c,uFog*1.08,far*0.8);
    gl_FragColor=vec4(c,1.0);
  }`,
});
