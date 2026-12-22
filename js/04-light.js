'use strict';
/* 所有实体共用的光照：GGX 高光、软阴影、环境光、躯干大面积遮蔽，以及静态网格的通用着色器 */

const G_LIGHT = `
uniform samplerCube tPref,tIrr; uniform sampler2DShadow tShad; uniform float uExpo;
float pow5(float x){ float y=x*x; return y*y*x; }
vec3 irr(vec3 n){ return textureLod(tIrr,n,0.).rgb; }
vec3 pref(vec3 r,float k){ return textureLod(tPref,r,k*5.).rgb; }
const vec2 VD[14]=vec2[14](vec2(.189,0.),vec2(-.241,.221),vec2(.037,-.421),vec2(.304,.396),vec2(-.558,-.099),vec2(.505,-.322),vec2(-.177,.658),vec2(-.296,-.669),vec2(.655,.392),vec2(-.777,.226),vec2(.462,-.732),vec2(.168,.891),vec2(-.747,-.581),vec2(.973,-.138));
float shadow(vec3 P,vec3 N,float rad){
#ifdef NOSHADOW
  return 1.;
#else
  vec3 c=(uSVP*vec4(P+N*.005,1.)).xyz*.5+.5; vec2 e=abs(c.xy-.5); if(max(e.x,e.y)>.495||c.z<0.)return 1.; c.z=min(c.z,.9995)-.0011;
  float s=0.; vec2 r=vec2(rad/2048.); for(int i=0;i<14;i++)s+=texture(tShad,vec3(c.xy+VD[i]*r,c.z)); return s/14.;
#endif
}
float D_G(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_S(float nl,float nv,float a){ return .5/max(mix(2.*nl*nv,nl+nv,a),1e-4); }
vec2 eb(float r,float nv){ vec4 k=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y; return vec2(-1.04,1.04)*a+k.zw; }
// 躯干对车架、腿的遮蔽
float bodyAO(vec3 P,vec3 N){ vec3 q=(uBodyM*vec4(P,1.)).xyz; float d2=max(dot(q,q),1.); vec3 g=-normalize(transpose(mat3(uBodyM))*q); float k=sat(dot(N,g)*.6+.4); return 1.-.92*k/(d2*sqrt(sqrt(d2))); }
vec3 surf(vec3 alb,float metal,float rough,float coat,float ao,vec3 P,vec3 N,vec3 V,float sh){
  vec3 L=uSun.xyz,H=normalize(L+V); float nl=sat(dot(N,L)),nv=abs(dot(N,V))+1e-3,nh=sat(dot(N,H)),lh=sat(dot(L,H)); float a=max(rough*rough,.0025);
  vec3 f0=mix(vec3(.04),alb,metal),dc=alb*(1.-metal); vec3 F=f0+(1.-f0)*pow5(1.-lh);
  vec3 d=dc/PI*(1.-F)+min(D_G(nh,a),900.)*V_S(nl,nv,a)*F; vec3 c=d*uSunC.rgb*nl*sh;
  vec3 R=reflect(-V,N); vec2 e=eb(rough,nv); float so=sat(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao);
  c+=dc*irr(N)*ao+pref(R,rough)*(f0*e.x+e.y)*so;
  if(coat>0.){ float ca=.0045,Fc=(.04+.96*pow5(1.-lh))*coat,Fe=(.04+.96*pow5(1.-nv))*coat; c=c*(1.-Fe)+uSunC.rgb*nl*sh*min(D_G(nh,ca),900.)*V_S(nl,nv,ca)*Fc+pref(R,.05)*Fe*so; }
  // 车灯照到的东西
  if(uLamp.w>0.){ vec3 l=uLamp.xyz-P; float d2=dot(l,l); l/=sqrt(d2); float cone=LAMPC(dot(-l,uLampD.xyz)); c+=dc/PI*uLamp.w*LAMPT*cone*sat(dot(N,l))/(d2+1.4); }
  return c; }
// 多重采样前先压缩亮度，边缘才干净；合成时再还原
vec4 enc(vec3 c,float a){ c=max(c*uExpo,0.); return vec4(c/(1.+max(c.r,max(c.g,c.b))),1.)*a; }
vec3 dec(vec3 y){ return y/max(1.-max(y.r,max(y.g,y.b)),4e-4); }
`;

const VS_STD = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aM;
#ifdef INST
layout(location=4) in vec4 aI0; layout(location=5) in vec4 aI1;
#endif
uniform mat4 uM; out vec3 vW,vN,vO; out vec4 vC,vM;
void main(){ vec3 p=aP,n=aN;
#ifdef INST
  float ca=cos(aI1.x),sa=sin(aI1.x); p*=aI1.yzy; p.x+=p.y*aI1.w; p=vec3(p.x*ca-p.z*sa,p.y,p.x*sa+p.z*ca)+aI0.xyz; n=normalize(vec3(n.x*ca-n.z*sa,n.y,n.x*sa+n.z*ca)); vO=vec3(aP.x,aP.y*aI1.z,aP.z)+aI0.w*7.;
#else
  vO=aP;
#endif
  vec4 w=uM*vec4(p,1.); vW=w.xyz; vN=mat3(uM)*n; vC=aC; vM=aM; gl_Position=uVP*w; }`;

const FS_SHADOW = `void main(){}`;

const FS_STD = `in vec3 vW,vN,vO; in vec4 vC,vM; out vec4 o;
#ifdef FOG
` + G_SKY_T0 + G_SKY + `
#else
` + G_NOISE + `
#endif
` + G_LIGHT + `
uniform float uBlur; // 轮上花纹的运动模糊
float vn(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); vec2 a=i.xy+i.z*vec2(37,17)+4096.; 
  #define K(x,y,z) h21(a+vec2(x,y)+float(z)*vec2(37,17))
  return mix(mix(mix(K(0,0,0),K(1,0,0),f.x),mix(K(0,1,0),K(1,1,0),f.x),f.y),mix(mix(K(0,0,1),K(1,0,1),f.x),mix(K(0,1,1),K(1,1,1),f.x),f.y),f.z); }
vec3 bump(vec3 N,vec3 P,float h){ vec3 dx=dFdx(P),dy=dFdy(P); vec3 r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-g); }
void main(){
  if(uEye.w>.5&&vW.y<0.)discard;
  vec3 V=normalize(uEye.xyz-vW),N=normalize(vN); if(!gl_FrontFacing)N=-N; vec3 alb=vC.rgb*vC.rgb; float metal=vC.a,rough=vM.x,coat=vM.y,em=vM.w; int id=int(vM.z*255.+.5); float ao=1.;
  float px=length(fwidth(vO));
  if(id==1){ // 车把缠带：斜绕的皮带
    float s=fract(vC.a); metal=0.; float e=smoothstep(.0,.10,s)*smoothstep(1.,.86,s); alb*=mix(.45,1.,e); N=bump(N,vW,e*.0012); float g=vn(vO.yzx*vec3(9.,9.,9.)); alb*=.86+.28*g; }
  else if(id==2){ // 皮革
    float g=vn(vO*420.),g2=vn(vO*60.); if(px<.004)N=bump(N,vW,g*.00028); alb*=.78+.34*g2; rough+=(g2-.5)*.18; }
  else if(id==3){ // 喙：角质的纵向细槽
    float g=vn(vO*vec3(26.,340.,340.)),g2=vn(vO*vec3(14.,60.,60.)); if(px<.003)N=bump(N,vW,g*.00022); alb*=.86+.22*g2; rough+=(g-.5)*.12; }
  else if(id==4){ // 腿脚的鳞
    vec2 q=vec2(vO.x*190.,vO.y*150.); vec2 c=fract(q+vec2(step(1.,mod(q.y,2.))*.5,0.))-.5; float e=smoothstep(.5,.30,max(abs(c.x),abs(c.y))); float fd=sat(1.-px*140.); N=bump(N,vW,e*.0005*fd); alb*=mix(1.,.72+.32*e,fd); alb*=.88+.24*vn(vO*70.); }
  else if(id==5){ // 轮胎
    rough+=.12*vn(vO*240.); }
  else if(id==6){ // 竹竿：下半截湿、长藻
    float h=vW.y; float g=vn(vO*vec3(60.,7.,60.)),g2=vn(vO*vec3(24.,24.,24.)); float wet=smoothstep(.34,.10,h+(g2-.5)*.18); alb*=.6+.7*g; alb=mix(alb,vec3(.030,.040,.018)*(.5+g2),wet*.85); rough=mix(rough,.32,wet); ao=mix(1.,.6,wet); }
  else if(id==7){ // 鱼鳞
    vec2 q=vO.xy*vec2(210.,260.); q.x+=step(1.,mod(q.y,2.))*.5; vec2 c=fract(q)-.5; float e=length(c-vec2(-.1,0.)); N=bump(N,vW,smoothstep(.55,.2,e)*.0004); alb*=.72+.5*smoothstep(.6,.1,e); alb=mix(alb,alb*vec3(.86,.97,1.10),.5+.5*sin(dot(N,V)*9.)); }
  else if(id==9){ // 膜蹼
    float g=vn(vO*vec3(80.,80.,80.)); alb*=.85+.3*g; }
  float sh=shadow(vW,N,4.5); float bo=1.;
#ifndef FAR
  bo=bodyAO(vW,N); 
#endif
  vec3 c=surf(alb,metal,clamp(rough,.03,1.),coat,ao*bo,vW,N,V,sh);
  if(id==9||id==4){ float bk=sat(dot(-N,uSun.xyz)); c+=alb*vec3(1.,.45,.22)*uSunC.rgb*bk*.10*mix(sh,1.,.3); }
  if(em>0.)c+=alb*em*uFogC.y;
#ifdef FOG
  { float d=length(vW-uEye.xyz); vec3 rd=(vW-uEye.xyz)/d; vec3 h=skyBase(normalize(vec3(rd.x,max(rd.y,.004),rd.z))); c=mix(h,c,exp(-pow(d/4200.,1.1))); }
#endif
  o=enc(c,1.); }`;

/* 网格搭建器：顶点带颜色和材质，整辆车只要几次绘制 */
class MB {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.st = [M.id()]; this.mat([1, 1, 1], 0.5); }
  get v() { return this.p.length / 3; }
  // 颜色为线性值；rough 粗糙, metal 金属, coat 清漆, id 特殊材质, em 自发光
  mat(c, rough = 0.5, metal = 0, coat = 0, id = 0, em = 0) { this.cc = [c[0], c[1], c[2], metal]; this.cm = [rough * 255, coat * 255, id, em * 255]; return this; }
  push(m) { this.st.push(M.mul(this.st[this.st.length - 1], m)); return this; }
  pop() { this.st.pop(); return this; }
  vert(p, n, col) {
    const T = this.st[this.st.length - 1], a = M.pt(T, p), b = V.norm(M.dir(T, n)), c = col || this.cc;
    this.p.push(a[0], a[1], a[2]); this.n.push(b[0], b[1], b[2]);
    this.c.push(Math.sqrt(Math.max(0, c[0])), Math.sqrt(Math.max(0, c[1])), Math.sqrt(Math.max(0, c[2])), c.length > 3 ? c[3] : this.cc[3]); this.m.push(...this.cm); return this.v - 1;
  }
  // 规则网格：f(u,v) → {p, c?, n?}，法线 = dP/du × dP/dv
  grid(nu, nv, f, o = {}) {
    const b = this.v, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, w = j / nv, a = f(u, w); let n = a.n;
      if (!n) { const pu = V.sub(f(Math.min(1, u + e), w).p, f(Math.max(0, u - e), w).p), pv = V.sub(f(u, Math.min(1, w + e)).p, f(u, Math.max(0, w - e)).p); n = V.cross(pu, pv); n = V.len(n) < 1e-14 ? [0, 1, 0] : V.norm(n); if (o.flip) n = V.neg(n); }
      this.vert(a.p, n, a.c);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = b + j * (nu + 1) + i; o.flip ? this.i.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2) : this.i.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
    return this;
  }
  // 沿路径扫掠椭圆截面。r: 数字 | t=>r | t=>[rx,ry]；wrap: 每米缠绕圈数
  tube(path, r, o = {}) {
    const ns = o.seg || 14, n = path.length, R = typeof r === 'function' ? r : () => r, b = this.v, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + V.dist(path[i], path[i - 1])); const tot = L[n - 1];
    const two = q => Array.isArray(q) ? q : [q, q]; let up = o.up || [0, 0, 1];
    for (let i = 0; i < n; i++) {
      const t = L[i] / tot, T = V.norm(V.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])); if (V.len(V.cross(up, T)) < 0.05) up = Math.abs(T[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0];
      const U = V.orth(up, T), W = V.cross(T, U); up = U;
      const [rx, ry] = two(R(t)), sl = (two(R(Math.min(1, t + 0.004)))[0] - two(R(Math.max(0, t - 0.004)))[0]) / ((Math.min(1, t + 0.004) - Math.max(0, t - 0.004)) * tot);
      for (let k = 0; k <= ns; k++) {
        const a = k / ns * TAU, c = Math.cos(a), s = Math.sin(a), P = V.add(path[i], V.add(V.mul(U, c * rx), V.mul(W, s * ry))), N = V.norm(V.mad(V.norm(V.add(V.mul(U, c * ry), V.mul(W, s * rx))), T, -sl));
        this.vert(P, N, o.wrap ? [this.cc[0], this.cc[1], this.cc[2], L[i] * o.wrap + k / ns] : o.col && o.col(t, a));
      }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < ns; k++) { const a = b + i * (ns + 1) + k; this.i.push(a, a + 1, a + ns + 1, a + 1, a + ns + 2, a + ns + 1); }
    if (!o.open) for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
      const T = V.mul(V.norm(V.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])), sg), src = b + i * (ns + 1), b0 = this.vert(path[i], T), nn = V.norm(M.dir(this.st[this.st.length - 1], T));
      for (let k = 0; k <= ns; k++) { const s = (src + k) * 3, q = (src + k) * 4; this.p.push(this.p[s], this.p[s + 1], this.p[s + 2]); this.n.push(...nn); this.c.push(this.c[q], this.c[q + 1], this.c[q + 2], this.c[q + 3]); this.m.push(...this.cm); }
      for (let k = 0; k < ns; k++) sg > 0 ? this.i.push(b0, b0 + 1 + k, b0 + 2 + k) : this.i.push(b0, b0 + 2 + k, b0 + 1 + k);
    }
    return this;
  }
  cyl(a, b, r, o) { return this.tube([a, V.mix(a, b, 0.5), b], r, o); }
  // 旋转体：prof = [[半径, 轴向], ...]，轴 ax，过点 c
  lathe(prof, c, ax, o = {}) {
    const ns = o.seg || 28, U = V.orth(Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], ax), W = V.cross(ax, U), np = prof.length;
    const nrm = j => { if (j < 0 || j >= np - 1) return null; const dr = prof[j + 1][0] - prof[j][0], dh = prof[j + 1][1] - prof[j][1], d = Math.hypot(dr, dh); return d < 1e-7 ? null : [dh / d, -dr / d]; };
    for (let i = 0; i < np - 1; i++) {
      const n = nrm(i); if (!n) continue; const b = this.v, bl = m => o.smooth && m && m[0] * n[0] + m[1] * n[1] > 0.5 ? [n[0] + m[0], n[1] + m[1]] : n, A = bl(nrm(i - 1)), B = bl(nrm(i + 1));
      for (const [[r, h], q] of [[prof[i], A], [prof[i + 1], B]]) for (let k = 0; k <= ns; k++) { const a = k / ns * TAU, d = V.add(V.mul(U, Math.cos(a)), V.mul(W, Math.sin(a))); this.vert(V.add(c, V.add(V.mul(d, r), V.mul(ax, h))), V.norm(V.add(V.mul(d, q[0]), V.mul(ax, q[1]))), o.col && o.col(i, a)); }
      for (let k = 0; k < ns; k++) this.i.push(b + k, b + k + 1, b + k + ns + 1, b + k + 1, b + k + ns + 2, b + k + ns + 1);
    }
    return this;
  }
  ball(c, r, o = {}) {
    const a = Array.isArray(r) ? r : [r, r, r];
    return this.grid(o.nu || 20, o.nv || 12, (u, v) => { const t = u * TAU, p = v * PI, d = [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)]; return { p: [c[0] + d[0] * a[0], c[1] + d[1] * a[1], c[2] + d[2] * a[2]], n: V.norm([d[0] / a[0], d[1] / a[1], d[2] / a[2]]), c: o.col && o.col(d) }; });
  }
  // 倒角长方体
  box(c, s, r = 0.002) {
    const h = [s[0] / 2, s[1] / 2, s[2] / 2];
    for (let d = 0; d < 3; d++) for (const g of [1, -1]) {
      const u = (d + 1) % 3, w = (d + 2) % 3, b = this.v;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const eu = i === 0 ? -1 : i === 3 ? 1 : 0, ew = j === 0 ? -1 : j === 3 ? 1 : 0, k = eu && ew ? 0.42 * r : eu || ew ? 0.3 * r : 0, p = [0, 0, 0], n = [0, 0, 0];
        p[d] = g * (h[d] - k); p[u] = eu ? eu * (h[u] - k) : (i === 1 ? -1 : 1) * (h[u] - r); p[w] = ew ? ew * (h[w] - k) : (j === 1 ? -1 : 1) * (h[w] - r); n[d] = g; n[u] = eu; n[w] = ew; this.vert(V.add(c, p), V.norm(n));
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const k = b + j * 4 + i; g > 0 ? this.i.push(k, k + 1, k + 4, k + 1, k + 5, k + 4) : this.i.push(k, k + 4, k + 1, k + 1, k + 4, k + 5); }
    }
    return this;
  }
  build(extra) {
    return new Mesh(Object.assign({ 0: [new Float32Array(this.p), 3], 1: [new Float32Array(this.n), 3], 2: [new Float32Array(this.c), 4], 3: [new Uint8Array(this.m.map(x => clamp(Math.round(x), 0, 255))), 4, 0, gl.UNSIGNED_BYTE, true] }, extra || {}), new Uint32Array(this.i));
  }
}
