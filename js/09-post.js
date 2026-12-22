'use strict';
/* 后期：泛光、曝光、AgX 色调映射、颗粒与暗角 */
const FS_DOWN = `in vec2 vUV; out vec4 o; uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst; ` + `
vec3 S(vec2 d){ vec3 c=textureLod(tA,vUV+d*uPx,0.).rgb; if(uFirst>.5){ c=c/max(1.-max(c.r,max(c.g,c.b)),4e-4); c=min(c,vec3(60.)); } return c; }
vec3 K(vec3 a,vec3 b,vec3 c,vec3 d){ if(uFirst>.5){ vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b)))); return (a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1)); } return (a+b+c+d)*.25; }
void main(){ vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
  o=vec4(K(j,k,l,m)*.5+(K(a,b,d,e)+K(b,c,e,f)+K(d,e,g,h)+K(e,f,h,i))*.125,1); }`;
const FS_UP = `in vec2 vUV; out vec4 o; uniform sampler2D tA; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=textureLod(tA,vUV+vec2(x,y)*uPx,0.).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(c/16.*uK,1); }`;
const FS_COMP = `in vec2 vUV; out vec4 o; uniform sampler2D tA,tB; uniform vec4 uG; uniform vec3 uLift,uGain; uniform vec2 uPx;
vec3 dec(vec3 y){ return y/max(1.-max(y.r,max(y.g,y.b)),4e-4); }
vec3 agx(vec3 v){
  const mat3 mi=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  const mat3 mo=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  v=mi*max(v,1e-10); v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.);
  vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
  float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(uG.x)); v=l+(v-l)*uG.y; 
  return mo*v; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
#ifdef SHARP
// 降分辨率渲染时用 Catmull-Rom 放大（借双线性把 16 次取样并成 5 次），斜边比双线性干净；在压缩后的亮度上做，避免白边
vec3 big(vec2 uv){ vec2 p=uv/uPx,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),v=w1+w2,a=(c-1.)*uPx,b=(c+2.)*uPx,m=(c+w2/v)*uPx;
  #define TP(x,y,k) vec4(textureLod(tA,vec2(x,y),0.).rgb,1.)*(k)
  vec4 s=TP(m.x,m.y,v.x*v.y)+TP(m.x,a.y,v.x*w0.y)+TP(a.x,m.y,w0.x*v.y)+TP(b.x,m.y,w3.x*v.y)+TP(m.x,b.y,v.x*w3.y); return clamp(s.rgb/s.a,0.,.9995); }
#else
vec3 big(vec2 uv){ return textureLod(tA,uv,0.).rgb; }
#endif
void main(){ vec3 e=big(vUV);
  vec3 c=dec(e); c+=textureLod(tB,vUV,0.).rgb*uG.z; vec2 q=vUV-.5; c*=1.-dot(q,q)*uG.w; c=agx(c*uGain+uLift); c=clamp(c,0.,1.);
  c+=(ign(gl_FragCoord.xy+fract(uT.x*7.)*61.)-.5)*(1.5/255.+.010*(1.-c.g)); o=vec4(pow(max(c,0.),vec3(1.)),1); }`;

const Post = {
  init() { this.pD = new Prog('降采样', VS_FULL, FS_DOWN); this.pU = new Prog('升采样', VS_FULL, FS_UP); this.pC = new Prog('合成', VS_FULL, FS_COMP); this.pCs = new Prog('合成放大', VS_FULL, FS_COMP, 'SHARP'); },
  size(w, h) { if (this.b) this.b.forEach(freeT); this.b = []; let a = Math.max(2, w >> 1), c = Math.max(2, h >> 1); for (let i = 0; i < 7 && Math.min(a, c) > 6; i++) { this.b.push(target(a, c, 'rgba16f')); a = Math.max(2, a >> 1); c = Math.max(2, c >> 1); } },
  bloom(src) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); let s = src;
    this.b.forEach((t, i) => { bindT(t); this.pD.use({ tA: s, uPx: [1 / s.w, 1 / s.h], uFirst: i ? 0 : 1 }); fullscreen(); s = t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.b.length - 2; i >= 0; i--) { const t = this.b[i], u = this.b[i + 1]; bindT(t); this.pU.use({ tA: u, uPx: [1 / u.w, 1 / u.h], uK: 0.86 }); fullscreen(); } gl.disable(gl.BLEND);
  },
  comp(src, out, w, h, L) { bindT(out, w, h); (src.w < w * 0.95 ? this.pCs : this.pC).use({ tA: src, tB: this.b[0], uG: [L.gam, L.sat, L.bloom, L.vig], uLift: L.lift, uGain: L.gain, uPx: [1 / src.w, 1 / src.h] }); fullscreen(); }
};
