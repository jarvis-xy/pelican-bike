'use strict';
/* 水花、滴水、雾汽、飘落的绒羽。粒子在 CPU 上积分，落回水面时往波动方程里注入一圈涟漪 */
const FX = { N: 5000, n: 0, p: null, i: 0, em: 0, dripT: 0, hit: [99, 99], hitK: 0, nose: 0 };
const VS_FX = `layout(location=0) in vec2 aV; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; layout(location=3) in vec4 aC; out vec2 vQ; out vec3 vW; out vec4 vC; out float vR;
void main(){ vec3 P=aA.xyz,vl=aB.xyz; float sz=aA.w,ty=aC.x; vec4 c=uVP*vec4(P,1.); float pxs=c.w*uFogC.z; float w=max(sz,pxs*.55); vC=vec4(aB.w*min(1.,sz/w*1.25),ty,aC.yz);
  if(ty<.5){ // 水滴：沿屏幕上的运动方向拉长（快门约 1/400 秒）
    vec4 d=uVP*vec4(P-vl*.0026,1.); vec2 a=c.xy/c.w,b=d.xy/d.w,asp=vec2(uRes.x*uRes.w,1.); vec2 e=(a-b)*asp; float l=length(e); vec2 T=l>1e-5?e/l:vec2(1,0),N=vec2(-T.y,T.x); float hw=w/(pxs/uFogC.z)*uVP_scale(); vec2 q=(a+b)*.5*asp+T*aV.x*(l*.5+hw)+N*aV.y*hw; vC.x*=hw/(hw+l*.35); vR=(l*.5+hw)/hw; gl_Position=vec4(q/asp,c.z/c.w,1.); vQ=vec2(aV.x*vR,aV.y); }
  else { vec3 F=normalize(uEye.xyz-P),R=normalize(cross(vec3(0,1,0),F)),U=cross(F,R); float a=aC.y; vec2 q=vec2(aV.x*cos(a)-aV.y*sin(a),aV.x*sin(a)+aV.y*cos(a)); if(ty>1.5)q.y*=.35+.65*abs(cos(aC.z)); P+=(R*q.x+U*q.y)*sz; vQ=aV; vR=1.; gl_Position=uVP*vec4(P,1.); }
  vW=P; }`.replace('void main', 'float uVP_scale(){ return length(vec3(uVP[0][1],uVP[1][1],uVP[2][1])); }\nvoid main');
const FS_FX = `in vec2 vQ; in vec3 vW; in vec4 vC; in float vR; out vec4 o;` + G_NOISE + G_LIGHT + `
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i+4096.),h21(i+vec2(1,0)+4096.),f.x),mix(h21(i+vec2(0,1)+4096.),h21(i+vec2(1,1)+4096.),f.x),f.y); }
void main(){ if(uEye.w>.5&&vW.y<0.)discard; vec3 V=normalize(uEye.xyz-vW),L=uSun.xyz; float ty=vC.y,a; vec3 c; float vl=sat(dot(-V,L));
  if(ty<.5){ float x=max(abs(vQ.x)-(vR-1.),0.); float r=length(vec2(x,vQ.y)); a=smoothstep(1.,.55,r)*vC.x; if(a<.004)discard; vec3 Y=vec3(0,1,0),R=normalize(cross(Y,V)),U=cross(V,R); vec3 N=normalize(R*vQ.x/vR*.7+U*vQ.y+V*sqrt(max(0.,1.-min(r*r,1.))));
    // 水珠里是倒过来的景：上暗下亮，迎着太阳时中心透出光点
    float inv=smoothstep(.55,-.65,vQ.y); vec3 sky=pref(normalize(vec3(-V.x,.32,-V.z)),.3),gnd=pref(normalize(vec3(-V.x,-.5,-V.z)),.5); c=mix(gnd*.35,sky*1.25,inv)+pref(reflect(-V,N),.12)*(.04+.6*pow5(1.-sat(dot(N,V)))); vec2 q=vec2(vQ.x/vR,vQ.y)-vec2(.0,-.32); c+=uSunC.rgb*(exp(-dot(q,q)*9.)*(.10+1.8*pow(vl,5.)+4.*pow(vl,16.))+pow(sat(dot(reflect(-L,N),V)),50.)*1.2); o=enc(c,a*mix(.62,.95,smoothstep(.3,1.,length(vec2(vQ.x/vR,vQ.y))))); }
  else if(ty<1.5){ float r=length(vQ); float n=vn(vQ*1.7+vC.zw*13.)*.55+vn(vQ*3.7+vC.zw*31.)*.30+vn(vQ*8.1+vC.zw*7.)*.15; a=smoothstep(1.,.0,r)*smoothstep(.10,.90,n+.30*(1.-r))*vC.x; if(a<.003)discard; c=vec3(.92)*(irr(normalize(vec3(0,1,0)+V*.4))*.95+uSunC.rgb/PI*(.18+.7*pow(vl,3.)+4.6*pow(vl,14.))); o=enc(c,a); }
  else { vec2 q=vQ; q.y+=q.x*q.x*.35; float w=sqrt(max(0.,1.-q.x*q.x))*.42*(.8+.3*vn(vec2(q.x*16.,3.+vC.z))); a=smoothstep(w,w-.16,abs(q.y))*vC.x; if(a<.01)discard; c=vec3(.88,.85,.80)*(irr(vec3(0,1,0))*.8+irr(-V)*.3+uSunC.rgb/PI*(.25+.7*vl)); o=enc(c,a*.92); } }`;

/* 水膜：轮子劈开水面，两侧各掀起一片。网格的两个方向是“离开轮子多久”和“出射角”，
   每一点都按抛体运动走，所以是真的一片连续水幕，越老越薄，最后破成水珠 */
const SH_T = .60, VS_SHEET = `layout(location=0) in vec2 aV; uniform vec4 uW; uniform vec4 uH[16]; uniform float uK; out vec3 vW; out vec4 vS;` + G_NOISE + `
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i+4096.),h21(i+vec2(1,0)+4096.),f.x),mix(h21(i+vec2(0,1)+4096.),h21(i+vec2(1,1)+4096.),f.x),f.y); }
void main(){ float age=aV.x*aV.x*${SH_T.toFixed(2)},a=aV.y,te=mod(uW.w-age,97.); float x=age/${SH_T.toFixed(2)}*15.; int i=min(int(x),14); vec4 h=mix(uH[i],uH[i+1],x-float(i)); float I=uK>.5?h.y:h.x,v=h.z;
  float n1=vn(vec2(te*15.+uW.z*7.+uK*31.,a*2.3)),n2=vn(vec2(te*47.+uW.z*3.,a*6.+9.)); float el=mix(.10,1.18,a)+(n1-.5)*.35; float s0=(.42+.150*v)*sqrt(I)*(.62+.75*a*(1.25-a))*(.62+.62*n1+.22*n2);
  vec3 vl=vec3(-v*(.94-.30*a*(1.-aV.x)),s0*sin(el),uW.z*s0*cos(el)*.78); vec3 P=vec3(uW.x,.002,uW.y+uW.z*.012)+vl*age; P.y-=4.9*age*age; P.x-=.02*a; vW=P; vS=vec4(aV.x,a,te,I); gl_Position=uVP*vec4(P,1.); }`;
const FS_SHEET = `in vec3 vW; in vec4 vS; out vec4 o;` + G_NOISE + G_LIGHT + `
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i+4096.),h21(i+vec2(1,0)+4096.),f.x),mix(h21(i+vec2(0,1)+4096.),h21(i+vec2(1,1)+4096.),f.x),f.y); }
void main(){ if(vW.y<.0005)discard; float ag=vS.x,a=vS.y,te=vS.z,I=vS.w; if(I<.01)discard; float big=sat((I-1.1)*.32); vec2 q=vec2(te*70.,a*11.); float n=vn(q)*.5+vn(q*2.3+5.)*.3+vn(q*5.1+11.)*.2;
  // 落水那种猛水：碎成一根根朝外的水丝，而不是一块块的膜
  if(big>.0){ float bend=(vn(vec2(te*24.,a*3.))-.5)*.9; vec2 r=vec2(te*210.+bend*9.,a*5.); float m=vn(r)*.42+vn(r*vec2(2.1,2.6)+5.)*.30+vn(r*vec2(4.3,7.)+11.)*.28; n=mix(n,m,big); q=mix(q,r*vec2(.6,2.2),big); }
  // 破膜：孔洞随时间长大
  float th=mix(-.15,.92,smoothstep(.08,mix(1.,.80,big),ag))+(.25-.25*sat(I))-big*.07; float al=smoothstep(th,th+mix(.16,.34,big),n); float ed=(1.-smoothstep(th+.02,th+.20,n))*(1.-.75*big); al*=smoothstep(0.,.06,a)*smoothstep(1.,mix(.90,.30,big),a+mix(.08,.42,big)*(n-.25*big))*smoothstep(1.,.80,ag)*smoothstep(.0,.05,ag); if(al<.01)discard;
  vec3 V=normalize(uEye.xyz-vW),N=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(N,V)<0.)N=-N; float e=.35; N=normalize(N+(vec3(vn(q*1.6+vec2(e,0)),vn(q*1.6+vec2(0,e)),vn(q*1.6+3.))-vn(q*1.6))*.9); vec3 L=uSun.xyz; float nv=sat(abs(dot(N,V)));
  float F=min(.03+.97*pow5(1.-nv),.42),vl=sat(dot(-V,L)); vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 c=pref(R,.10)*F; vec3 wh=irr(vec3(0,1,0))*.75+uSunC.rgb/PI*(.22+1.3*pow(vl,4.)+5.5*pow(vl,16.)); float foam=sat(.10+.55*ag+.55*ed*step(.05,ag)+.34*sat((I-1.2)*.30)); vec3 H=normalize(L+V); float sp=pow(sat(dot(N,H)),120.); c+=uSunC.rgb*(sp*2.2+pow(sat(dot(reflect(V,N),L)),24.)*.5*(1.-F));
  float op=sat(F+foam*.62+.07); c+=wh*foam*.62+pref(refract(-V,N,.8),.3)*.07; o=enc(c/op,op*al); }`;
function drawSheets(LU, refl) {
  if (!FX.shOn) return; const p = refl ? FX.pShR : FX.pSh; p.use(LU); p.set({ uH: FX.hist });
  for (const [x, k] of [[-.345 + .03, 0], [.535 + .03, 1]]) for (const s of [1, -1]) { p.set({ uW: [x, Mo.z, s, mod(App.t, 97)], uK: k }); FX.sheet.draw(); }
}
function sheetStep(dt) {
  const m = Mo, on = m.air ? 0 : 1, down = on && m.th < .02, base = on * (.10 + .90 * sstep(2, 12, m.v)), H = FX.hit; H[0] += dt; H[1] += dt;
  if (down && FX.nose) { FX.nose = 0; H[1] = 0; waterHit(.535, .8, FX.hitK); m.emit('nose', FX.hitK); }
  FX.log.unshift([App.t, on * (base + 6.2 * Math.exp(-H[0] * 2.5)), down ? base + 4.6 * Math.exp(-H[1] * 2.7) : 0, m.v]); while (FX.log.length > 90) FX.log.pop();
  let j = 0, any = 0; for (let i = 0; i < 16; i++) { const t = App.t - i / 15 * SH_T; while (j < FX.log.length - 1 && FX.log[j + 1][0] > t) j++; const q = FX.log[j]; FX.hist.set([q[1], q[2], q[3], 0], i * 4); any += q[1]; } FX.shOn = any > .02;
}

function initWorldFx() { FX.pSh = new Prog('水膜', VS_SHEET, FS_SHEET); FX.pShR = new Prog('水膜倒影', VS_SHEET, FS_SHEET, 'NOSHADOW');  FX.prog = new Prog('水花', VS_FX, FS_FX); }
function buildFx() {
  FX.hist = new Float32Array(64); FX.log = [[-9, 0, 0, 4]]; { const p = [], ix = [], a = 56, b = 18; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) p.push(i / a, j / b); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = i * (b + 1) + j; ix.push(k, k + b + 1, k + 1, k + 1, k + b + 1, k + b + 2); } FX.sheet = new Mesh({ 0: [new Float32Array(p), 2] }, new Uint16Array(ix)); }
  const n = FX.N; FX.a = new Float32Array(n * 4); FX.b = new Float32Array(n * 4); FX.c = new Float32Array(n * 4); FX.p = Array.from({ length: n }, () => ({ t: 0 }));
  FX.mesh = new Mesh({ 0: [new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2], 1: [FX.a, 4, 2], 2: [FX.b, 4, 2], 3: [FX.c, 4, 2] }, new Uint16Array([0, 1, 2, 0, 2, 3]));
  Mo.on('takeoff', () => { FX.dripT = 3.2; for (let i = 0; i < 9; i++) fxAdd(2, [(Math.random() - .6) * .5, .72 + Math.random() * .25 + SC.y, (Math.random() - .5) * .5], [-1.2 - 3 * Math.random(), .5 * Math.random(), (Math.random() - .5) * 1.4], .013 + .010 * Math.random(), 5 + 3 * Math.random(), .95); });
  // 后轮先砸进水里，车头落下时前轮再砸一次
  Mo.on('land', k => { FX.hitK = k; FX.hit = [0, 99]; FX.nose = 1; waterHit(-.345, 1, k); });
  Mo.on('shake', () => { FX.shake = .85; });
  Mo.on('flap', () => { FX.tip = .10; });
}
function waterHit(x, w, k) {
  const r = Math.random, q = App.fxq === undefined ? 1 : App.fxq, n = Math.round(2300 * w * (.55 + .6 * k) * q);
  for (let i = 0; i < n; i++) { const s = r() < .5 ? -1 : 1, a = .22 + 1.12 * r(), sp = (1.2 + 4.6 * Math.pow(r(), 1.4)) * (.72 + .40 * k) * (.75 + .25 * w); fxAdd(0, [x + (r() - .5) * .30, .01, Mo.z + s * (.01 + .04 * r())], [-Mo.v * (.01 + .66 * Math.pow(r(), 1.25)), sp * Math.sin(a), s * sp * Math.cos(a) * .82], .0013 + .0042 * Math.pow(r(), 3), 1.7, .95); }
  for (let i = 0; i < 15 * w; i++) fxAdd(1, [x - .16 * r(), .07, Mo.z + (r() - .5) * .34], [-Mo.v * (.22 + .4 * r()), .7 + 1.3 * r(), (r() - .5) * 2.1], .09 + .10 * r(), .75 + .5 * r(), .40);
  Water.drop(x - .05, Mo.z, .12, -2.2 * w * (.6 + k)); Water.drop(x - .1, Mo.z + .10, .05, 1.2 * w); Water.drop(x - .1, Mo.z - .10, .05, 1.2 * w);
}
function fxAdd(ty, p, v, size, life, al) { const o = FX.p[FX.i]; FX.i = (FX.i + 1) % FX.N; o.ty = ty; o.x = p[0]; o.y = p[1]; o.z = p[2]; o.vx = v[0]; o.vy = v[1]; o.vz = v[2]; o.s = size; o.t = o.T = life; o.al = al; o.r = Math.random() * TAU; o.w = (Math.random() - .5) * 5; o.q = Math.random() * TAU; }

function fxStep(dt) {
  sheetStep(dt); const m = Mo, v = m.v, R = BK.R, rnd = Math.random, q = App.fxq === undefined ? 1 : App.fxq; let rip = 0;
  if (!m.air) {
    // 轮胎甩水：贴着胎面切线飞出去；触地处向两侧挤出水片
    FX.em += dt * q * (40 + 26 * v + 5.2 * v * v) * (1 + 2 * Math.exp(-m.landT * 3)); let n = Math.min(90, Math.floor(FX.em)); FX.em -= Math.floor(FX.em);
    while (n-- > 0) {
      const rear = rnd() < .56, x = rear ? -.345 : .535; if (!rear && m.th > .02) continue; const k = clamp(v / 13);
      if (rnd() < .46) { const a = .10 + (rear ? 1.25 : .75) * Math.pow(rnd(), 1.7), sp = v * (.80 + .22 * rnd()), sd = (rnd() - .5); fxAdd(0, [x - R * Math.sin(a), R * (1 - Math.cos(a)) + .003 + SC.y, m.z + sd * .026], [-Math.cos(a) * sp, Math.sin(a) * sp * .62, sd * (.5 + v * .06)], .0014 + .0032 * Math.pow(rnd(), 3) * (.6 + k), 1.1, .85); }
      else { const s = rnd() < .5 ? -1 : 1, u = rnd(); fxAdd(0, [x + .02 - .05 * rnd(), .003, m.z + s * .014], [-v * (.35 + .55 * rnd()), (.25 + .9 * u) * (.35 + .75 * k), s * (.18 + .95 * rnd()) * (.35 + .85 * k)], .0014 + .0036 * Math.pow(rnd(), 3), .9, .8); }
      if (rnd() < .055 * k * k) fxAdd(1, [x - .12, .05, m.z + (rnd() - .5) * .08], [-v * (.55 + .2 * rnd()), .25 + .5 * rnd(), (rnd() - .5) * .8], .035 + .05 * rnd(), .5 + .3 * rnd(), .16 * k);
    }
  }
  // 离地后，轮子和脚还在滴水
  if (FX.dripT > 0 && m.air) { FX.dripT -= dt; FX.dr = (FX.dr || 0) + dt * 34 * clamp(FX.dripT / 2.2); while (FX.dr > 1) { FX.dr--; const o = M.pt(SC.Mb, [[-.345, 0, 0], [.535, 0, 0], [-.345, 0, 0], [.02, .16, .09]][Math.floor(rnd() * 4)]); fxAdd(0, [o[0] + (rnd() - .5) * .06, o[1] + .004, o[2] + (rnd() - .5) * .02], [-.6 * rnd() - .3, m.vy * .5 - .1, (rnd() - .5) * .15], .0034 + .0026 * rnd(), 2.4, .95); } }
  // 抖水
  if (FX.shake > 0) { FX.shake -= dt; const n = Math.round(420 * dt); for (let i = 0; i < n; i++) { const u = lerp(.15, .92, rnd()), th = rnd() * TAU, p = loftPt(0, u, th, .015), c = loftGet(0, u).C, d = V.norm(V.sub(p, c)); fxAdd(0, p, V.add(V.mul(d, 1 + 1.9 * rnd()), [-1.2 * rnd(), .5 * rnd(), 0]), .0022 + .0032 * rnd() * rnd(), 1.2, .9); } }
  // 贴水扇翅：翼尖点出涟漪
  if (FX.tip > -1) { FX.tip -= dt; if (FX.tip <= 0) { FX.tip = -2; if (SC.y < .55 && m.open > .7) for (const s of [1, -1]) { const z = m.z + s * 1.18; Water.drop(-.18, z, .10, -.8); for (let i = 0; i < 10; i++) fxAdd(0, [-.18 + (rnd() - .5) * .3, .02, z + (rnd() - .5) * .2], [-2.5 * rnd(), .5 + rnd(), s * rnd() * .8], .003 + .004 * rnd(), .8, .8); } } }
  const a = FX.a, b = FX.b, c = FX.c; let k = 0; const wx = -v; // 空气相对车向后流
  for (let i = 0; i < FX.N; i++) {
    const o = FX.p[i]; if (o.t <= 0) continue; o.t -= dt; const g = o.ty === 0 ? 9.8 : o.ty === 1 ? .9 : .55, dr = o.ty === 0 ? .35 + .0011 / o.s * .55 : o.ty === 1 ? 3.2 : 1.9; o.vy -= g * dt; const e = Math.exp(-dr * dt); o.vx = wx + (o.vx - wx) * e; o.vy *= o.ty === 2 ? Math.exp(-2.4 * dt) : e; o.vz *= e;
    if (o.ty === 2) { o.vx += Math.sin(o.q + App.t * 2.1) * .5 * dt; o.vz += Math.cos(o.q + App.t * 1.7) * .6 * dt; o.r += o.w * dt * .5; o.q += dt * 2; }
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
    if (o.y < 0) { if (o.ty === 0 && o.x > -6 && rip < 7 && rnd() < (o.s > .0052 ? .7 : .05)) { Water.drop(o.x, o.z, .020 + o.s * 2.6, -.12 - o.s * 45); rip++; } if (o.ty !== 1) { o.t = 0; continue; } o.y = 0; }
    const f = o.t / o.T; let al = o.al, s = o.s; if (o.ty === 1) { s *= 1 + 2.6 * (1 - f); al *= f * f * sstep(0, .12, 1 - f + .06); } else al *= clamp(f * 6);
    const j = k * 4; a[j] = o.x; a[j + 1] = o.y; a[j + 2] = o.z; a[j + 3] = s; b[j] = o.vx; b[j + 1] = o.vy; b[j + 2] = o.vz; b[j + 3] = al; c[j] = o.ty; c[j + 1] = o.r; c[j + 2] = o.q; k++;
  }
  FX.n = k; if (k) { FX.mesh.update(1, a, k * 4); FX.mesh.update(2, b, k * 4); FX.mesh.update(3, c, k * 4); }
}
function drawFx(LU, refl) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE); drawSheets(LU, refl); if (FX.n && !refl) { FX.prog.use(LU); FX.mesh.draw(FX.n); } gl.depthMask(true); gl.disable(gl.BLEND); }
