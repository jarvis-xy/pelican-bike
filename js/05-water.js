'use strict';
/* 退潮后的滩涂：沙纹 + 一层薄水。水面跑真实的浅水波动方程，车轮、水滴、落水都往里注入扰动 */

// 地面坐标每 WRAP 米回卷一次，所以沙和水用到的贴图周期都必须整除它
const SIM_N = 512, SIM_L = 12.8, WRAP = 1280, TRK_N = 2048, TRK_D = 0.0125;

const FS_GNOISE = `in vec2 vUV; out vec4 o;` + G_NOISE + `
float fbm(vec2 p,vec2 f,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*pnoise(p*f,f); f*=2.; a*=.5; } return s; }
void main(){ vec2 p=vUV; float w=worley(p*32.,vec2(32.)); o=vec4(fbm(p,vec2(4.),7)*.9+.5,fbm(p+.27,vec2(8.),6)*.9+.5,fbm(p+.63,vec2(32.),4)*.9+.5,w); }`;

const FS_SIM = `out vec4 o; uniform sampler2D tS; uniform vec4 uShift; uniform vec4 uSrc[24]; uniform vec4 uSeg[2]; uniform vec4 uSegA; 
vec4 F(ivec2 p){ if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,ivec2(${SIM_N}))))return vec4(0); return texelFetch(tS,p,0); }
// 沿行进方向用升余弦窗，相邻两步相加恒为 1，尾迹才不会一节一节的
vec2 sg(vec2 p,vec4 s){ vec2 b=s.zw-s.xy; float st=length(b),l=max(st,.09); vec2 d=st>1e-5?b/st:vec2(1,0),q=p-s.zw; float u=dot(q,d)/l; return vec2(abs(dot(q,vec2(-d.y,d.x))),abs(u)<1.?(.5+.5*cos(PI*u))*min(1.,st/l):0.); }
void main(){ ivec2 i=ivec2(gl_FragCoord.xy)+ivec2(uShift.xy); vec4 c=F(i); float h=c.r;
  float l=(F(i+ivec2(1,0)).r+F(i-ivec2(1,0)).r+F(i+ivec2(0,1)).r+F(i-ivec2(0,1)).r)*(2./3.)+(F(i+ivec2(1,1)).r+F(i-ivec2(1,1)).r+F(i+ivec2(1,-1)).r+F(i-ivec2(1,-1)).r)*(1./6.)-h*(10./3.);
  float n=h+(h-c.g)*.986+l*.105; vec2 P=(gl_FragCoord.xy/${SIM_N}.-.5)*${SIM_L};
  float f=c.b*.985;
  for(int k=0;k<2;k++){ vec2 w=sg(P,uSeg[k]); float d=w.x; n-=w.y*uSegA[k]*exp(-d*d/.0011); n+=w.y*uSegA[k]*.42*exp(-(d-.055)*(d-.055)/.0009); f=max(f,w.y*uSegA[k+2]*exp(-d*d/.0016)); }
  for(int k=0;k<24;k++){ vec4 s=uSrc[k]; if(s.w==0.)continue; float d=length(P-s.xy); n+=s.w*(exp(-d*d/(s.z*s.z))-.6*exp(-(d-s.z*1.6)*(d-s.z*1.6)/(s.z*s.z*.5))); f+=abs(s.w)*s.z*3.*exp(-d*d/(s.z*s.z*2.)); }
  vec2 e=min(gl_FragCoord.xy,${SIM_N}.-gl_FragCoord.xy)/30.; float ed=sat(min(e.x,e.y)); n*=mix(.90,1.,ed);
  o=vec4(clamp(n,-6.,6.),h,min(f,1.),1); }`;

const FS_WN = `out vec4 o; uniform sampler2D tS; float H(ivec2 p){ return texelFetch(tS,clamp(p,ivec2(0),ivec2(${SIM_N - 1})),0).r; }
void main(){ ivec2 i=ivec2(gl_FragCoord.xy); float a=H(i+ivec2(1,0)),b=H(i-ivec2(1,0)),c=H(i+ivec2(0,1)),d=H(i-ivec2(0,1)),h=H(i); o=vec4((a-b)*.5,(c-d)*.5,a+b+c+d-4.*h,texelFetch(tS,i,0).b); }`;

/* 焦散：拿一小片周期性的起伏水面当透镜，把一格一格的阳光折射到沙底；一格光被压小多少，就亮多少 */
const CAU_N = 512, CAU_L = 1.7, /* 与 1280 / hypot(645, 388) 一致 */ CAU_G = 192, CAU_W = 14;
const VS_CAU = `uniform vec4 uW[${CAU_W}]; out vec2 vO; void main(){ const int n=${CAU_G + 1}; vec2 p=vec2(gl_VertexID%n,gl_VertexID/n)/${CAU_G}.*1.2-.1,d=vec2(0);
  for(int k=0;k<${CAU_W};k++){ vec4 w=uW[k]; d-=w.xy*w.z*cos(TAU*dot(w.xy,p)+w.w); } vO=p; gl_Position=vec4((p+d)*2.-1.,0.,1.); }`;
const FS_CAU = `in vec2 vO; out vec4 o; void main(){ vec2 a=dFdx(vO),b=dFdy(vO); o=vec4(min(abs(a.x*b.y-a.y*b.x)*${CAU_N * CAU_N}.,10.)); }`;

const VS_GROUND = `out vec3 vR; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 a=uIVP*vec4(p,1.,1.); vR=a.xyz/a.w-uEye.xyz; gl_Position=vec4(p,1.,1.); }`;

const FS_GROUND = `in vec3 vR; out vec4 o; uniform sampler2D tGN,tWN,tRefl,tTrk,tCau; uniform float uCau; uniform vec4 uTrk; uniform float uDebug;
` + G_SKY_T0 + G_SKY + G_LIGHT + `
float rip(vec2 q,float fd){ if(fd<=0.)return 0.; float w=(texture(tGN,q/8.).r-.5)*1.5+(texture(tGN,q/32.).g-.5)*4.2; float ph=(dot(q,vec2(6.8,3.4))+w)*TAU; float s=.5+.5*sin(ph+.55*sin(ph)); return (s*s*.65+s*.35)*fd; }
float sand(vec2 q,float fd){ float a=(texture(tGN,q/64.).r-.5)*.085+(texture(tGN,q/20.).g-.5)*.030; float k=texture(tGN,q/32.+.4).r; return a+rip(q,fd)*.0062*smoothstep(.28,.55,k)*(.35+1.1*texture(tGN,q/6.4+.7).g)+(texture(tGN,q/2.).b-.5)*.0030; }
// 车道附近总有一层水，两岸弯弯曲曲
float level(vec2 P,float qx){ float a=texture(tGN,vec2(qx/160.,.37)).r,b=texture(tGN,vec2(qx/160.+.5,.81)).r; float eR=1.6+15.*sat(a*1.7-.45),eL=1.6+15.*sat(b*1.7-.45); return mix(-.004,.034,smoothstep(eR+2.4,eR*.5,P.y)*smoothstep(eL+2.4,eL*.5,-P.y)); }
vec2 wind(vec2 q,float t,float lod){ vec2 g=vec2(0); vec2 a=q/4.+vec2(t*.055,t*.018),b=q/1.+vec2(-t*.14,t*.10),c=q/16.+vec2(t*.012,-t*.02); const float e=1./512.;
  #define DN(p,ch) vec2(texture(tGN,p+vec2(e,0)).ch-texture(tGN,p-vec2(e,0)).ch,texture(tGN,p+vec2(0,e)).ch-texture(tGN,p-vec2(0,e)).ch)
  g+=DN(a,g)*.34; g+=DN(b,g)*.13; g+=DN(c,r)*.42; return g; }
void main(){
  vec3 rd=normalize(vR); if(rd.y>=-1e-5)discard; vec3 E=uEye.xyz; float t=-E.y/rd.y; vec3 P=E+rd*t; vec4 cp=uVP*vec4(P,1.); gl_FragDepth=clamp(cp.z/cp.w*.5+.5,0.,.9999999);
  float px=t*uFogC.z,gz=-rd.y,pl=px/max(gz,.02); // 像素在地面的宽与长
  vec2 q=P.xz+vec2(uScroll.x,0.); float fdR=1.-smoothstep(.022,.060,max(px,pl*.5));
  // 水深
  float hs=sand(q,fdR),lv=level(P.xz,q.x),dep=lv-hs;
  vec2 rf=rd.xz/max(gz,.16)*clamp(dep,0.,.05)*.72; vec2 qs=q+rf*fdR; hs=sand(qs,fdR); // 不能放进分支：分支里取样没有可靠的导数，水线会冒黑点
  float e=max(.007,pl*.6); vec2 gs=vec2(sand(qs+vec2(e,0.),fdR)-hs,sand(qs+vec2(0.,e),fdR)-hs)/e;
  float wet=smoothstep(0.,.0035+pl*.0006,dep);
  // 水面法线：微风 + 波动方程
  float wfd=1./(1.+pl*3.5); vec2 g=wind(q,uT.x,0.)*.42*(.35+.65*sat(dep*40.))*wfd*(1.+uT.w*.5);
  vec2 su=(P.xz-uSim.xy)/uSim.z+.5; vec4 wn=vec4(0); vec2 ed=abs(su-.5); if(max(ed.x,ed.y)<.5){ wn=texture(tWN,su); float f=smoothstep(.5,.44,max(ed.x,ed.y))/(1.+pl*2.); g+=wn.xy*.17*f; wn.zw*=f; }
  vec3 N=normalize(vec3(-g.x,1.,-g.y)),V=-rd; vec3 L=uSun.xyz;
  // 倒影：天空解析求值，骑手取镜像通道
  float nv=max(dot(N,V),.012); vec3 R=reflect(rd,N); R.y=abs(R.y)+.0006; R=normalize(R);
  float sprd=.0025+.022*sat(pl*.8); vec3 sky=skyFull(R,max(uFogC.z*1.4,sprd*.42),0.);
  vec3 rr=vec3(0); float ra=0.; { const int K=5; for(int k=0;k<K;k++){ float j=(float(k)-2.)*.010*(1.+pl*2.); vec3 r2=normalize(vec3(R.x,max(R.y+j*.45,.0005),R.z)); float hd=1.25; vec4 c=uMVP*vec4(P+r2*hd,1.); vec2 uv=c.xy/c.w*.5+.5; vec4 s=texture(tRefl,uv); float w=k==2?2.:1.; rr+=s.rgb*w; ra+=s.a*w; } rr/=6.; ra/=6.; }
  vec3 refl=sky*(1.-ra)+(ra>.001?dec(rr/ra)/uExpo*ra:vec3(0));
  // 沙
  float gr=texture(tGN,qs*2.).b,g2=texture(tGN,qs/4.).g,sp=texture(tGN,qs/1.+.3).a; vec3 dry=mix(vec3(.205,.165,.122),vec3(.285,.235,.178),g2)*(.72+.56*mix(.5,gr,fdR)); float dn=smoothstep(.20,.56,gz); vec3 wetc=dry*mix(vec3(.38,.36,.35),vec3(1.58,1.40,1.17),dn); dry*=mix(1.,1.5,dn); // 掠射看是镜子，俯看是清水，底下的沙要亮
  float shell=smoothstep(.075,.045,sp)*step(.66,texture(tGN,qs/2.+.13).r)*fdR; dry=mix(dry,vec3(.62,.56,.50),shell*.8); wetc=mix(wetc,vec3(.40,.36,.32),shell*.7);
  vec3 Ns=normalize(vec3(-gs.x,1.,-gs.y)); float sh=shadow(P,vec3(0,1,0),16.);
  // 车辙
  float tr=0.,tb=0.; { float x=(P.x-uTrk.x+rf.x*fdR)/${TRK_D}; if(x<0.&&x>-${TRK_N - 40}.){ float u=(uTrk.y+x)/${TRK_N}.; vec4 z=texture(tTrk,vec2(u,.5)); float age=-x*${TRK_D}; float fa=exp(-age*.055); float w=.0085+pl*.25; for(int k=0;k<2;k++){ float zc=k==0?z.r:z.g,a=k==0?z.b:z.a; float d=(P.z+rf.y*fdR-zc); float m=smoothstep(w+px,w-px*.5,abs(d))*a*fa*min(1.,.0085/w*1.6); tr=max(tr,m); float cd=fract((q.x+rf.x)*42.+abs(d)*70.); tb+=m*(cd-.5)*fdR; } } }
  Ns=normalize(Ns+vec3(tb*.5,0.,0.));
  vec3 sc=mix(dry*mix(1.,.62,smoothstep(-.010,.0,dep)),wetc,wet); sc*=1.-tr*.42;
  vec3 Ea=irr(Ns); float nl=sat(dot(Ns,L)); vec2 cw=(textureLod(tGN,qs/20.,4.).rg-.5)*.5+wn.xy*.05; float cu=mix(1.,texture(tCau,mat2(645,388,-388,645)*qs/${WRAP}.+cw).r*.62+texture(tCau,mat2(900,-520,520,900)*qs/${WRAP}.+cw.yx+.31).r*.38,uCau*mix(.35,1.,dn)*mix(.42,1.05,smoothstep(.36,.62,texture(tGN,q/10.+uT.x*.006).r))*sat(dep*48.)*smoothstep(.06,.36,L.y)); // 焦散光网：两层错开看不出重复，再随阵风时浓时淡；矩阵取整数，地面回卷时才接得上
  float ca=(1.+clamp(-wn.z*1.9,-.45,2.2)*wet)*cu; vec3 sl=sc*(Ea+uSunC.rgb/PI*nl*sh*ca);
  if(uLamp.w>0.){ vec3 l=uLamp.xyz-P; float d2=dot(l,l); l/=sqrt(d2); float cone=LAMPC(dot(-l,uLampD.xyz)); vec3 lc=uLamp.w*LAMPT*cone/(d2+1.4); sl+=(sc+.012)/PI*lc*sat(dot(Ns,l)*.8+.12)*ca; }
  // 菲涅尔。薄水下是深色湿沙，掠射时几乎全镜面
  float F=.02+.98*pow(1.-nv,4.2); float FB=sat(F*1.12+.05);
  vec3 water=sl*(1.-FB)*exp(-max(dep,0.)*mix(vec3(14.4,6.4,4.8),vec3(4.,1.4,1.3),dn))+refl*FB;
  // 日光、月光的闪烁
  { float a=mix(.0022,.030,sat(pl*.55)); vec3 H=normalize(L+V); float nh=sat(dot(N,H)),lh=sat(dot(L,H)); vec3 gl=uSunC.rgb*min(D_G(nh,a),1400.)*V_S(sat(dot(N,L)),nv,a)*(.02+.98*pow5(1.-lh))*sat(dot(N,L))*sh; water+=gl/(1.+max(gl.r,max(gl.g,gl.b))*uExpo*.075); } // 压住峰值，留住太阳的颜色
  // 湿沙的钝光泽
  vec3 Nd=normalize(mix(vec3(0,1,0),Ns,.75)); float nvd=max(dot(Nd,V),.03); vec3 Rd=reflect(rd,Nd); Rd.y=abs(Rd.y)+.02; vec3 damp=sl+pref(normalize(Rd),.34)*(.04+.75*pow(1.-nvd,5.))*(.35+.65*smoothstep(-.02,0.,dep)); damp=mix(damp,refl,ra*.35*pow(1.-nvd,4.));
  vec3 c=mix(damp,water,wet);
  // 泡沫与水线
  float fm=wn.w*smoothstep(.30,.62,texture(tGN,q/1.).a*.6+texture(tGN,q*2.).b*.55+wn.w*.35-.05)*wet; vec3 fc=vec3(.86)*(irr(vec3(0,1,0))+uSunC.rgb/PI*sat(L.y+.12)*sh); c=mix(c,fc,sat(fm*.75));
  // 大气透视：地平线融进天光
  vec3 hz=skyBase(normalize(vec3(rd.x,.004,rd.z))); float fg=1.-exp(-pow(t/3600.,1.15)); c=mix(c,hz,fg);
  o=enc(c,1.); }`;

const FS_SKYBG = `in vec3 vR; out vec4 o;` + G_SKY_T0 + G_SKY + G_LIGHT + `void main(){ vec3 d=normalize(vR); d.y=max(d.y,0.); o=enc(skyFull(normalize(d),uFogC.z,1.),1.); }`;

const Water = {
  src: [], tracks: new Float32Array(TRK_N * 4), ix: 0, acc: 0,
  init() {
    this.pN = new Prog('地面噪声', VS_FULL, FS_GNOISE); this.pS = new Prog('水波', VS_FULL, FS_SIM); this.pWN = new Prog('水波法线', VS_FULL, FS_WN);
    this.pC = new Prog('焦散', VS_CAU, FS_CAU); this.pG = new Prog('滩涂', VS_GROUND, FS_GROUND); this.pB = new Prog('天空背景', VS_GROUND, FS_SKYBG);
  },
  build() {
    this.gn = target(512, 512, 'rgba8', { mips: true, wrap: 'repeat', aniso: 8 }); bindT(this.gn); this.pN.use(); fullscreen(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.gn.t); gl.generateMipmap(gl.TEXTURE_2D);
    this.a = target(SIM_N, SIM_N, 'rgba16f', { near: true }); this.b = target(SIM_N, SIM_N, 'rgba16f', { near: true }); this.wn = target(SIM_N, SIM_N, 'rgba16f');
    // 焦散用的网格和波：波数取整数，贴图才能无缝平铺；频率按浅水的重力—毛细波色散关系算
    { const g = CAU_G, n = g + 1, id = new Uint32Array(g * g * 6); let k = 0; for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) { const a = j * n + i; id.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], k); k += 6; } this.cm = new Mesh({}, id); this.cau = target(CAU_N, CAU_N, 'rgba16f', { mips: true, wrap: 'repeat', aniso: 8 }); gl.bindTexture(gl.TEXTURE_2D, this.cau.t); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MIN_LOD, .8); }
    { let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; r(); r(); this.cw = []; for (let i = 0; i < CAU_W; i++) { const m = 3.2 * Math.pow(6.2, i / (CAU_W - 1)), an = i * 2.39996 + (r() - .5) * .7, x = Math.round(m * Math.cos(an)), y = Math.round(m * Math.sin(an)) || 1, n2 = x * x + y * y, K = TAU * Math.sqrt(n2) / CAU_L; this.cw.push([x, y, .36 * Math.pow(Math.sqrt(n2) / 8, -.3) / (TAU * n2), r() * TAU, Math.sqrt((9.81 * K + 7.4e-5 * K * K * K) * Math.tanh(K * .034)) * .62]); } }
    for (const t of [this.a, this.b, this.wn]) { bindT(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.trk = texture(TRK_N, 1, 'rgba32f', { near: !GLX.flin, wrap: 'repeat', data: this.tracks }); this.seg = [[0, 0, 0, 0], [0, 0, 0, 0]];
  },
  /* 只有太阳够高、镜头看得到水底时才画 */
  caustics(on) {
    this.cOn = on && App.lod > .8 ? 1 : 0; if (!this.cOn) return; const U = this.cu || (this.cu = new Float32Array(CAU_W * 4)); this.cw.forEach((w, i) => U.set([w[0], w[1], w[2], mod(w[3] - w[4] * App.t, TAU)], i * 4));
    bindT(this.cau); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.pC.use({ uW: U }); this.cm.draw(); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.cau.t); gl.generateMipmap(gl.TEXTURE_2D);
  },
  // 注入一个环形扰动：x,z 为局部坐标（以车为原点）
  drop(x, z, r, a) { if (this.src.length < 200) this.src.push([x, z, r, a]); },
  /* dist: 行进距离；wheels: [[x,z,强度,泡沫], ...] 前后轮触地点（局部坐标） */
  step(dt, dist, wheels) {
    const dx = SIM_L / SIM_N; this.acc = Math.min(this.acc + dt, 0.05); const cxW = Math.floor((dist - 3.1) / dx) * dx; // 网格中心（世界），略偏车后
    this.cx = cxW - dist; let first = true;
    const nsub = Math.floor(this.acc * 60 + 0.001); this.acc -= nsub / 60; if (this.lastC === undefined) this.lastC = cxW;
    if (nsub < 1) return;
    const shift = Math.round((cxW - this.lastC) / dx); this.lastC = cxW; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const U = new Float32Array(24 * 4); let k = 0; while (k < 24 && this.src.length) { const s = this.src.shift(); U.set([s[0] - this.cx, s[1], s[2], s[3]], k * 4); k++; }
    const S = new Float32Array(8), A = [0, 0, 0, 0]; for (let i = 0; i < 2; i++) { const w = wheels[i], x = w[0] - this.cx, p = this.seg[i]; const ox = p[4] !== undefined ? p[4] - cxW : x; S.set([Math.abs(ox - x) < 1 ? ox : x, p[5] === undefined ? w[1] : p[5], x, w[1]], i * 4); A[i] = w[2]; A[i + 2] = w[3]; p[4] = cxW + x; p[5] = w[1]; }
    this.pS.use();
    for (let i = 0; i < Math.min(nsub, 3); i++) { bindT(this.b); this.pS.set({ tS: this.a, uShift: [first ? shift : 0, 0, 0, 0], uSrc: first ? U : new Float32Array(96), uSeg: S, uSegA: A }); fullscreen(); const t = this.a; this.a = this.b; this.b = t; first = false; }
    bindT(this.wn); this.pWN.use({ tS: this.a }); fullscreen();
  },
  // 记录车辙（世界 x 方向的环形一维贴图）
  track(dist, front, rear) {
    const w = (x, c, z, a) => { const i = Math.floor(x / TRK_D); let last = this['l' + c]; if (last === undefined || i - last > 400 || i < last) last = i - 1; for (let k = last + 1; k <= i; k++) { const j = mod(k, TRK_N); this.tracks[j * 4 + c] = z; this.tracks[j * 4 + 2 + c] = a; if (c === 0) { const g = mod(k + 40, TRK_N); this.tracks[g * 4 + 2] = 0; } } if (c === 1) { const g = mod(i + 60, TRK_N); for (let q = 0; q < 60; q++) this.tracks[mod(i + 1 + q, TRK_N) * 4 + 3] = 0; } this['l' + c] = i; return i; };
    this.tf = w(dist + front[0], 0, front[1], front[2]); w(dist + rear[0], 1, rear[1], rear[2]); this.tfx = front[0];
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.trk.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TRK_N, 1, gl.RGBA, gl.FLOAT, this.tracks);
  }
};
