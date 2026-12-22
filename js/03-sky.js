'use strict';
/* 天空：预计算的大气散射（透射率、多次散射、天空视图三张表）、两层云、日月星辰，以及由天空生成的环境光 */

const G_NOISE = `
uint hu(uvec2 q){ q*=uvec2(1597334673U,3812015801U); uint n=(q.x^q.y)*1597334673U; n^=n>>15; n*=2246822519U; n^=n>>13; return n; }
float h21(vec2 p){ return float(hu(uvec2(ivec2(p))))*(1./4294967295.); }
vec2 h22(vec2 p){ uint n=hu(uvec2(ivec2(p))); return vec2(float(n&0xffffU),float(n>>16))/65535.; }
vec3 h23(vec2 p){ uint n=hu(uvec2(ivec2(p))); uint m=n*3266489917U; return vec3(float(n&0xffffU)/65535.,float(n>>16)/65535.,float(m>>16)/65535.); }
float pnoise(vec2 x,vec2 per){ vec2 i=floor(x),f=x-i,u=f*f*f*(f*(f*6.-15.)+10.);
  #define GR(o) dot(normalize(h22(mod(i+o,per))*2.-1.+1e-4),f-o)
  return mix(mix(GR(vec2(0,0)),GR(vec2(1,0)),u.x),mix(GR(vec2(0,1)),GR(vec2(1,1)),u.x),u.y); }
float worley(vec2 x,vec2 per){ vec2 i=floor(x),f=x-i; float d=9.; for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){ vec2 o=vec2(a,b),r=o+h22(mod(i+o,per))-f; d=min(d,dot(r,r)); } return sqrt(d); }
`;

const G_ATMO = `
const float Rg=6360.,Rt=6460.;
uniform sampler2D tTrans;
void medium(float h,out vec3 sc,out vec3 ex,out vec3 rs,out float ms){
  rs=vec3(5.802,13.558,33.1)*1e-3*exp(-h/8.); ms=HAZE*3.996e-3*exp(-h/1.2);
  vec3 oz=vec3(.650,1.881,.085)*1e-3*max(0.,1.-abs(h-25.)/15.);
  sc=rs+ms; ex=rs+ms*1.11+oz; }
vec3 trans(float r,float mu){ float H=sqrt(Rt*Rt-Rg*Rg),rho=sqrt(max(0.,r*r-Rg*Rg)),disc=r*r*(mu*mu-1.)+Rt*Rt,d=max(0.,-r*mu+sqrt(max(disc,0.))),a=Rt-r,b=rho+H; return texture(tTrans,vec2((d-a)/(b-a),rho/H)).rgb; }
vec3 sunT(float r,float mu){ float mh=-sqrt(max(0.,1.-(Rg/r)*(Rg/r))); return trans(r,mu)*smoothstep(-.0047,.0047,mu-mh); }
float pRay(float c){ return 3./(16.*PI)*(1.+c*c); }
float pMie(float c){ const float g=.8; float g2=g*g; return 3./(8.*PI)*((1.-g2)*(1.+c*c))/((2.+g2)*pow(1.+g2-2.*g*c,1.5)); }
float raySphere(float r,float mu,float R){ float d=r*r*(mu*mu-1.)+R*R; if(d<0.)return -1.; d=sqrt(d); float a=-r*mu-d,b=-r*mu+d; return a>0.?a:(b>0.?b:-1.); }
`;

const FS_TRANS = `in vec2 vUV; out vec4 o;` + G_ATMO + `
void main(){ float H=sqrt(Rt*Rt-Rg*Rg),rho=H*vUV.y,r=sqrt(rho*rho+Rg*Rg),a=Rt-r,b=rho+H,d=a+vUV.x*(b-a),mu=d<=0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
  vec3 od=vec3(0),s,e,rs; float ms,dt=d/80.; for(int i=0;i<80;i++){ float t=(float(i)+.5)*dt; medium(sqrt(r*r+t*t+2.*r*mu*t)-Rg,s,e,rs,ms); od+=e*dt; } o=vec4(exp(-od),1); }`;

const FS_MS = `in vec2 vUV; out vec4 o;` + G_ATMO + `
void main(){ float mus=vUV.x*2.-1.,r=Rg+.01+vUV.y*(Rt-Rg-.02); vec3 L=vec3(0),F=vec3(0); vec3 sd=vec3(sqrt(1.-mus*mus),mus,0); const int D=8;
  for(int i=0;i<D;i++)for(int j=0;j<D;j++){ float th=(float(i)+.5)/float(D)*TAU,ph=acos(1.-2.*(float(j)+.5)/float(D)); vec3 d=vec3(sin(ph)*cos(th),cos(ph),sin(ph)*sin(th));
    float tg=raySphere(r,d.y,Rg),tt=raySphere(r,d.y,Rt),tm=tg>0.?tg:tt,dt=tm/20.; vec3 T=vec3(1),l=vec3(0),f=vec3(0),s,e,rs; float ms;
    for(int k=0;k<20;k++){ float t=(float(k)+.5)*dt; vec3 p=vec3(0,r,0)+d*t; float R=length(p); medium(R-Rg,s,e,rs,ms); vec3 st=exp(-e*dt),is=(s-s*st)/max(e,vec3(1e-7)); f+=T*is; l+=T*is*sunT(R,dot(p,sd)/R)/(4.*PI); T*=st; }
    if(tg>0.){ vec3 p=vec3(0,r,0)+d*tg,n=normalize(p); l+=T*sunT(Rg,dot(n,sd))*sat(dot(n,sd))*.25/PI; }
    L+=l/float(D*D); F+=f/float(D*D); }
  o=vec4(L/(1.-F),1); }`;

// 天空视图：横轴是与光源的方位差，纵轴是仰角（近地平线更密）
const FS_SKYV = `in vec2 vUV; out vec4 o; uniform sampler2D tMS; uniform vec3 uL;` + G_ATMO + `
void main(){ float phi=vUV.x*PI,el=vUV.y*vUV.y*PI*.5; vec3 sd=normalize(vec3(sqrt(max(0.,1.-uL.y*uL.y)),uL.y,0)),d=vec3(cos(el)*cos(phi),sin(el),cos(el)*sin(phi)); float r=Rg+.02,c=dot(d,sd),pr=pRay(c),pm=pMie(c);
  float tm=raySphere(r,d.y,Rt); vec3 T=vec3(1),L=vec3(0),s,e,rs; float ms; const int N=48; float t0=0.;
  for(int k=0;k<N;k++){ float x=(float(k)+1.)/float(N),t1=tm*x*x*1.0,dt=t1-t0,t=t0+dt*.4; vec3 p=vec3(0,r,0)+d*t; float R=length(p),mu=dot(p,sd)/R; medium(R-Rg,s,e,rs,ms);
    vec3 st=exp(-e*dt),S=sunT(R,mu)*(rs*pr+ms*pm)+texture(tMS,vec2(mu*.5+.5,(R-Rg)/(Rt-Rg))).rgb*s; L+=T*(S-S*st)/max(e,vec3(1e-7)); T*=st; t0=t1; }
  o=vec4(L,1); }`;

// 云噪声：R 团块 G 柔噪 B 细节 A 卷云丝
const FS_CNOISE = `in vec2 vUV; out vec4 o;` + G_NOISE + `
float fbm(vec2 p,vec2 f,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*pnoise(p*f,f); f*=2.; a*=.5; } return s; }
void main(){ vec2 p=vUV; vec2 w=vec2(fbm(p,vec2(5.),4),fbm(p+.37,vec2(5.),4))*.035;
  vec2 q=p+w; float a=1.-worley(q*22.,vec2(22.)),b=1.-worley(q*46.,vec2(46.)),c=1.-worley(q*98.,vec2(98.)),d=1.-worley(q*200.,vec2(200.));
  float R=a*.5+b*.28+c*.14+d*.08; float G=fbm(p,vec2(4.),8)*.9+.5; float B=fbm(p+.61,vec2(48.),4)*.9+.5;
  vec2 k=p+vec2(fbm(p,vec2(3.),3),fbm(p+.5,vec2(3.),3))*vec2(.05,.10); float A=0.,am=.5; vec2 f=vec2(3.,16.); for(int i=0;i<6;i++){ A+=am*(1.-abs(pnoise(k*f,f))*2.2); f*=vec2(2.,1.8); f=floor(f); am*=.5; }
  o=vec4(R,G,B,A); }`;

const G_SKY = G_NOISE + `
uniform sampler2D tSkyS,tSkyM,tCloud; uniform vec4 uCl;   // uCl: 覆盖率, 卷云, 时间(km), 地平线剪影
uniform vec3 uClS,uClM;                                    // 云高度处的日光、月光
vec3 lut(sampler2D t,vec3 d,vec3 L){ float v=sqrt(asin(clamp(d.y,0.,1.))/(PI*.5)),c=dot(normalize(d.xz+1e-6),normalize(L.xz+1e-6)); return texture(t,vec2(acos(clamp(c,-1.,1.))/PI*(255./256.)+.5/256.,v*(127./128.)+.5/128.)).rgb; }
vec3 skyBase(vec3 d){ vec3 mc=lut(tSkyM,d,uMoon.xyz)*uMoon.w; mc=mix(mc,dot(mc,vec3(.30,.50,.20))*vec3(.56,.86,1.42),.80); vec3 c=lut(tSkyS,d,uSunS.xyz)*uSunS.w+mc; float n=uSun.w,s=uSunS.y,tw=smoothstep(.02,-.10,s)*smoothstep(-.33,-.13,s); return c+n*vec3(.0011,.0017,.0034)*(1.+.8*exp(-max(d.y,0.)*5.))+tw*vec3(.0150,.0265,.0600)*(.62+.30*sat(d.y*1.6))*(1.-.86*exp(-max(d.y,0.)*5.5)*pow(sat(dot(normalize(d.xz+1e-5),normalize(uSunS.xz+1e-5))*.5+.5),5.)); }
float hg(float c,float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(max(1.+g2-2.*g*c,1e-4),1.5)); }
float shell(float y,float H){ const float R=6360.; float b=R*y; return -b+sqrt(b*b+2.*R*H+H*H); }
float cd(vec2 p){ vec4 a=texture(tCloud,p*(1./30.)); float big=texture(tCloud,p*(1./210.)+vec2(.31,.12)).g,det=texture(tCloud,p*(1./7.)).b; return sat((a.r*.62+a.g*.42+(big-.5)*1.35+(det-.5)*.16-uCl.x)*2.4); }
// 返回预乘的云色与不透明度
vec4 clouds(vec3 d,vec3 sky){
  float y=max(d.y,.0008); vec4 o=vec4(0); vec3 S=uSunS.xyz,Mn=uMoon.xyz; float cs=dot(d,S),cm=dot(d,Mn); vec3 L=uClS,LM=uClM,A=skyBase(normalize(vec3(-S.x*.5,.7,-S.z*.5)))*1.25;
  // 卷云
  { float t=shell(y,9.); vec2 p=d.xz*t+vec2(uCl.z*1.4,0.); float c=texture(tCloud,p.yx*vec2(1./95.,1./140.)).a,m=texture(tCloud,p*(1./260.)+.5).g; float a=smoothstep(.52,.95,c*.75+(m-.5)*1.5+uCl.y); a*=.55*exp(-t/260.);
    vec3 col=L*(hg(cs,.72)*1.5+.10)+LM*(hg(cm,.72)*1.5+.1)+A*.9; col=mix(sky,col,exp(-t/200.)); o=vec4(col*a,a); }
  // 高积云
  { float t=shell(y,2.9); vec2 p=d.xz*t+vec2(uCl.z,uCl.z*.2); float n=cd(p); if(n>.001){ vec2 sd=normalize((S.y>-.12?S.xz:Mn.xz)+1e-5); float el=max(S.y>-.12?S.y:Mn.y,.0),k=mix(1.,.35,sat(el*2.)); float s=cd(p+sd*.16*k)*.9+cd(p+sd*.42*k)*.7+cd(p+sd*.95*k)*.5;
      float sh=exp(-s*1.25),a=1.-exp(-n*n*4.2-n*.5); float edge=1.-exp(-n*3.); vec3 col=L*((hg(cs,.8)*.7+hg(cs,.35)*.9)*sh*1.35+.045*sh+.02)+LM*((hg(cm,.8)*.7+hg(cm,.35)*.9)*sh*1.35+.045*sh+.02)+A*(.55+.5*(1.-n)); col*=mix(1.,.86,edge*n);
      float f=exp(-t/62.); col=mix(sky,col,f); a*=mix(.0,1.,smoothstep(0.,.22,f)); o=vec4(col*a+o.rgb*(1.-a),a+o.a*(1.-a)); } }
  return o; }
// 星空：立方体面上划格，每格最多一颗
vec3 stars(vec3 d,float px){ vec3 a=abs(d); vec2 uv; float f; if(a.x>a.y&&a.x>a.z){uv=d.yz/a.x;f=d.x>0.?0.:1.;}else if(a.y>a.z){uv=d.xz/a.y;f=d.y>0.?2.:3.;}else{uv=d.xy/a.z;f=d.z>0.?4.:5.;}
  vec3 s=vec3(0); for(int k=0;k<2;k++){ float K=k==0?46.:120.; vec2 g=uv*K,i=floor(g); vec3 h=h23(i+f*977.+float(k)*3571.+4096.); if(h.z>(k==0?.42:.55))continue; vec2 c=(h.xy*.6+.2)-(g-i); float r=length(c)/K; float m=pow(fract(h.z*91.7),k==0?13.:5.)*(k==0?1.:.22)+.012; float w=max(px*.75,.00045); float tw=.75+.25*sin(uT.x*(3.+h.x*5.)+h.y*40.); s+=mix(vec3(1.,.82,.62),vec3(.66,.8,1.),fract(h.x*17.3))*m*tw*exp(-r*r/(w*w))*min(1.,.0000018/(w*w)); }
  return s; }
vec3 milky(vec3 d){ vec3 n=normalize(vec3(.62,.36,-.70)),c=normalize(cross(n,vec3(.2,1.,.1))); float b=dot(d,n),l=atan(dot(d,cross(n,c)),dot(d,c)); vec2 u=vec2(l*.16,b*.55); float n1=texture(tCloud,u).g,n2=texture(tCloud,u*3.1+.2).g,n3=texture(tCloud,u*1.7+.6).r; float core=exp(-b*b*16.)*(.45+.55*exp(-l*l*.5)); float dust=smoothstep(.38,.72,n3*.75+n1*.42)*exp(-b*b*90.); return (vec3(.72,.80,1.)*.55+vec3(1.,.78,.55)*.6*exp(-b*b*40.))*core*(.35+n2*1.3)*(1.-dust*.85); }
// 月面：月海按真实的经纬度摆（东在右，北偏左上，刚升起来的样子），边缘用噪声咬碎；第谷、哥白尼、开普勒带辐射纹
const vec4 MARE[13]=vec4[13](vec4(-.226,.542,.325,.29),vec4(.266,.470,.205,.19),vec4(.500,.150,.255,.20),vec4(.820,.292,.070,.115),vec4(.765,-.120,.125,.22),vec4(.560,-.262,.090,.09),vec4(-.266,-.350,.215,.17),vec4(-.568,-.413,.100,.11),vec4(-.690,.200,.215,.46),vec4(.00,.829,.42,.045),vec4(.061,.230,.075,.07),vec4(-.470,.090,.17,.15),vec4(-.386,-.165,.13,.11));
const vec3 RAY[4]=vec3[4](vec3(-.141,-.686,.030),vec3(-.339,.167,.034),vec3(-.610,.141,.020),vec3(-.675,.402,.018));
vec3 moonDisc(vec3 d,vec3 M,float R,out float mask){ vec3 x=normalize(cross(M,vec3(0,1,0))),y=cross(x,M); vec2 q=vec2(dot(d,x),dot(d,y))/R; float r2=dot(q,q),r=sqrt(r2); float w=max(fwidth(r),1e-4); mask=dot(d,M)>0.?1.-smoothstep(1.-w,1.+w,r):0.; if(mask<=0.)return vec3(0);
  float z=sqrt(max(0.,1.-r2)); q=mat2(.921,.390,-.390,.921)*q; vec2 s=q/(1.+z)*1.0; // 球面展开，越靠边越挤
  float L0=log2(max(1.,w*256.)); vec4 n1=textureLod(tCloud,s*.16+vec2(.13,.71),L0-1.6),n2=textureLod(tCloud,s*.52+vec2(.43,.21),L0),n3=textureLod(tCloud,s*1.6+.37,L0+1.6);
  vec2 qw=q+(vec2(n1.g,n1.r)-.5)*.20+(vec2(n2.r,n2.g)-.5)*.13+(vec2(n3.g,n3.r)-.5)*.05; float m=0.; for(int i=0;i<13;i++){ vec4 e=MARE[i]; vec2 v=(qw-e.xy)/e.zw; m=1.-(1.-m)*(1.-smoothstep(1.32,.62,length(v))*(i==3||i==1?1.:.88)); }
  float hi=.86+.34*(n2.g-.5)+.42*(n3.r-.5)+.30*(n1.r-.5); float ray=0.; for(int i=0;i<4;i++){ vec2 v=q-RAY[i].xy; float l=length(v),a=atan(v.y,v.x),k=RAY[i].z; float sp=textureLod(tCloud,vec2(a/TAU*3.+float(i)*.31,.17+float(i)*.23),2.).g; ray+=smoothstep(k*1.6,k*.4,l)*.55+smoothstep(.44,.70,sp)*exp(-l/(k*(i==0?13.:5.)))*(i==0?.42:.34); }
  vec3 c=mix(vec3(1.,.965,.90)*hi,vec3(.235,.250,.290)*(.70+.75*n2.r),clamp(m,0.,1.)*.92); c+=vec3(.30,.29,.27)*min(ray,1.); return c*(.62+.38*pow(z,.45)); }
// 地平线远处的低矮陆地
float ridge(float az,float k,float r){ return textureLod(tCloud,vec2(az*k/TAU,r),0.).g; }
vec3 skyFull(vec3 d,float px,float disc){
  vec3 base=skyBase(d),c=base; float night=uSun.w;
  vec4 cl=clouds(d,base);
  if(night>.01){ float ext=exp(-.06/max(d.y+.02,.01)); c+=(stars(d,px)*.62+milky(d)*.036)*night*night*ext; }
  if(uMoon.w>0.){ float mk; vec3 mc=moonDisc(d,uMoon.xyz,uFogC.w,mk); c=mix(c,mc*uFogC.x*mix(vec3(1.,.74,.48),vec3(1.),smoothstep(.0,.16,uMoon.y)),mk*disc); float a=max(dot(d,uMoon.xyz),0.); c+=uFogC.x*vec3(.66,.84,1.)*(.030*pow(a,2600.)+.0090*pow(a,420.)+.0024*pow(a,60.)); }
  if(uSunS.w>0.&&disc>0.){ float a=dot(d,uSunS.xyz),Rs=max(uSunC.w,.0052),kS=sat(log(Rs/.0052)/2.9); vec3 T0=trans0(uSunS.y);
    float r=length(d-uSunS.xyz)/Rs,w=max(fwidth(r),1e-4),m=a>0.?1.-smoothstep(1.-max(w,.06),1.+max(w,.06),r):0.;
    if(m>0.){ vec3 hot=uSunS.w*42.*T0; if(kS>0.){ // 长焦下的大太阳：临边昏暗，越贴地平线越红
        float mu=sqrt(max(0.,1.-r*r)); vec3 Tl=trans0(max(d.y,.004)); Tl/=dot(Tl,vec3(.45,.50,.05)); vec3 big=Tl*vec3(1.,.80,.42)*(.34+.66*pow(vec3(mu),vec3(.35,.60,.95)))*uFogC.x; hot=exp(mix(log(hot+1e-4),log(big+1e-4),smoothstep(0.,1.,kS))); }
      c=mix(c,c*(1.-kS)+hot,m*disc); }
    if(a>.95)c+=disc*uSunS.w*T0*((.55*pow(a,9000.)+.10*pow(a,900.))*(1.-kS)+.022*pow(a,110.)*(1.-.45*kS)); }
  c=c*(1.-cl.a)+cl.rgb;
  // 远岸剪影
  if(uCl.w>0.&&d.y<.05){ float az=atan(d.z,d.x),w=max(px,.0002); 
    float h1=max(0.,(ridge(az,2.,.37)-.47)*.085+(ridge(az,7.,.71)-.5)*.016+(ridge(az,31.,.13)-.5)*.0032),h2=max(0.,(ridge(az,3.,.83)-.55)*.060+(ridge(az,13.,.29)-.5)*.010+(ridge(az,67.,.57)-.5)*.0030);
    float hz=exp(-d.y*70.); c=mix(c,mix(base*.62,base,.52+.30*hz),(1.-smoothstep(-w,w,d.y-h1))*step(.0004,h1)); c=mix(c,mix(base*.36,base,.34+.34*hz),(1.-smoothstep(-w,w,d.y-h2))*step(.0004,h2));
    if(night>.01&&d.y<.012){ float q=az*(900./TAU),i=floor(q); vec3 r=h23(vec2(i+5000.,17.)); if(r.x<.30){ vec2 p=vec2((q-i-.2-.6*r.y)*TAU/900.,d.y-.0012-.0030*r.z*r.z); float s=max(px*.8,.00042); c+=night*mix(vec3(1.,.62,.28),vec3(.8,.9,1.),step(.82,r.y))*(.010+.05*r.z*r.z)*exp(-dot(p,p)/(s*s))*min(1.,.0000006/(s*s)+.25); } } }
  return c; }
`;
// 太阳盘透射率由外部给出，避免每处都带大气函数
const G_SKY_T0 = `uniform vec3 uDiscT; vec3 trans0(float y){ return uDiscT; }`;

const FS_ENV = `in vec2 vUV; out vec4 o; uniform mat4 uFace; uniform vec3 uSandA;` + G_SKY_T0 + G_SKY + `
void main(){ vec3 d=normalize((uFace*vec4(vUV*2.-1.,1.,0.)).xyz); vec3 c; if(d.y>=0.)c=skyFull(d,.02,0.); else { vec3 r=vec3(d.x,-d.y,d.z); float F=.04+.96*pow(1.-r.y,4.); c=mix(uSandA,skyFull(r,.02,0.),F); } o=vec4(min(c,vec3(200.)),1); }`;

const FS_PREF = `in vec2 vUV; out vec4 o; uniform mat4 uFace; uniform samplerCube tEnv; uniform float uRough;
float vdc(uint b){ b=(b<<16)|(b>>16); b=((b&0x55555555U)<<1)|((b&0xAAAAAAAAU)>>1); b=((b&0x33333333U)<<2)|((b&0xCCCCCCCCU)>>2); b=((b&0x0F0F0F0FU)<<4)|((b&0xF0F0F0F0U)>>4); b=((b&0x00FF00FFU)<<8)|((b&0xFF00FF00U)>>8); return float(b)*2.3283064365386963e-10; }
void main(){ vec3 N=normalize((uFace*vec4(vUV*2.-1.,1.,0.)).xyz),up=abs(N.y)<.99?vec3(0,1,0):vec3(1,0,0),T=normalize(cross(up,N)),B=cross(N,T); vec3 s=vec3(0); float w=0.;
#ifdef IRR
  const int n=128; for(int i=0;i<n;i++){ float u=(float(i)+.5)/float(n),v=vdc(uint(i)),r=sqrt(u),p=TAU*v; vec3 L=T*(r*cos(p))+B*(r*sin(p))+N*sqrt(1.-u); s+=textureLod(tEnv,L,4.).rgb; w+=1.; }
#else
  if(uRough<.02){ o=vec4(textureLod(tEnv,N,0.).rgb,1); return; }
  float a=uRough*uRough; const int n=40; for(int i=0;i<n;i++){ float u=(float(i)+.5)/float(n),p=TAU*vdc(uint(i)); float c=sqrt((1.-u)/(1.+(a*a-1.)*u)),q=sqrt(1.-c*c); vec3 H=T*(q*cos(p))+B*(q*sin(p))+N*c,L=2.*dot(N,H)*H-N; float nl=dot(N,L); if(nl>0.){ float D=a*a/(PI*pow(c*c*(a*a-1.)+1.,2.)),pdf=D*.25+1e-4,lod=.5*log2(6.*128.*128./(float(n)*pdf*4.*PI)); s+=textureLod(tEnv,L,clamp(lod+.6,0.,6.)).rgb*nl; w+=nl; } }
#endif
  o=vec4(s/w,1); }`;

const FACES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]].map(f => M.basis(f[0], f[1], f[2], [0, 0, 0]));

function cubeTarget(n, lv) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, lv, gl.RGBA16F, n, n);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, lv > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { t, n, lv, fb: gl.createFramebuffer() };
}

const Sky = {
  HAZE: 2.2, last: null, frame: 0,
  init() {
    const D = 'HAZE=' + this.HAZE.toFixed(2);
    this.pT = new Prog('透射率', VS_FULL, FS_TRANS, D); this.pMS = new Prog('多次散射', VS_FULL, FS_MS, D); this.pV = new Prog('天空视图', VS_FULL, FS_SKYV, D);
    this.pN = new Prog('云噪声', VS_FULL, FS_CNOISE); this.pE = new Prog('环境', VS_FULL, FS_ENV); this.pP = new Prog('预滤波', VS_FULL, FS_PREF); this.pI = new Prog('辐照度', VS_FULL, FS_PREF, 'IRR');
  },
  build() {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.trans = target(256, 64, 'rgba16f'); bindT(this.trans); this.pT.use(); fullscreen();
    this.ms = target(32, 32, 'rgba16f'); bindT(this.ms); this.pMS.use({ tTrans: this.trans }); fullscreen();
    this.vs = target(256, 128, 'rgba16f'); this.vm = target(256, 128, 'rgba16f');
    this.cn = target(1024, 1024, 'rgba8', { mips: true, wrap: 'repeat', aniso: 8 }); bindT(this.cn); this.pN.use(); fullscreen(); gl.bindTexture(gl.TEXTURE_2D, this.cn.t); gl.generateMipmap(gl.TEXTURE_2D);
    this.env = cubeTarget(128, 8); this.pref = cubeTarget(64, 6); this.irr = cubeTarget(16, 1);
    this.cpuT = this.cpuTrans();
  },
  // CPU 版透射率，主光颜色和云照明用
  cpuTrans() {
    const Rg = 6360, Rt = 6460, HZ = this.HAZE;
    return (h, mu) => {
      const r = Rg + h, mh = -Math.sqrt(Math.max(0, 1 - (Rg / r) ** 2)), d = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + Rt * Rt)), od = [0, 0, 0]; const N = 60;
      if (mu < mh - 0.0047) return [0, 0, 0];
      for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, t = d * ((a * a + b * b) / 2), dt = d * (b * b - a * a), H = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * mu * t) - Rg), R = Math.exp(-H / 8), m = HZ * 3.996e-3 * 1.11 * Math.exp(-H / 1.2), oz = Math.max(0, 1 - Math.abs(H - 25) / 15); od[0] += (5.802e-3 * R + m + .65e-3 * oz) * dt; od[1] += (13.558e-3 * R + m + 1.881e-3 * oz) * dt; od[2] += (33.1e-3 * R + m + .085e-3 * oz) * dt; }
      const v = sstep(-0.0047, 0.0047, mu - mh); return od.map(x => Math.exp(-x) * v);
    };
  },
  uniforms(S) { return { tSkyS: this.vs, tSkyM: this.vm, tCloud: this.cn, uCl: S.cl, uClS: S.clS, uClM: S.clM, uDiscT: S.discT }; },
  update(S, force) {
    const key = [S.sunDir[1], S.moonDir[1]], d = this.last ? Math.abs(key[0] - this.last[0]) + Math.abs(key[1] - this.last[1]) : 9;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    if (d > 3e-4 || force) { this.last = key; bindT(this.vs); this.pV.use({ tTrans: this.trans, tMS: this.ms, uL: S.sunDir }); fullscreen(); bindT(this.vm); this.pV.use({ uL: S.moonDir }); fullscreen(); }
    if (force) { this.envFaces(S, 0, 6); this.prefAll(0, 6); this.irrAll(); return; }
    // 云在动、时间在走：环境贴图分摊到 12 帧里滚动更新；拖时间轴时加快
    for (let k = d > .004 ? 4 : 1; k > 0; k--) { const j = this.frame = (this.frame + 1) % 12; if (j < 6) this.envFaces(S, j, j + 1); else if (j === 6) this.prefAll(0, 1); else if (j === 7) this.prefAll(1, 6); else if (j === 8) this.irrAll(); }
  },
  envFaces(S, a, b) {
    const E = this.env; gl.bindFramebuffer(gl.FRAMEBUFFER, E.fb); gl.viewport(0, 0, E.n, E.n); this.pE.use(Object.assign(this.uniforms(S), { uSandA: S.sandA }));
    for (let f = a; f < b; f++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, E.t, 0); this.pE.set({ uFace: FACES[f] }); fullscreen(); }
    if (b === 6) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, E.t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); }
  },
  prefAll(a, b) {
    const P = this.pref; gl.bindFramebuffer(gl.FRAMEBUFFER, P.fb); this.pP.use({ tEnv: this.env });
    for (let m = a; m < Math.min(b, P.lv); m++) { const s = Math.max(1, P.n >> m); gl.viewport(0, 0, s, s); this.pP.set({ uRough: m / (P.lv - 1) }); for (let f = 0; f < 6; f++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, P.t, m); this.pP.set({ uFace: FACES[f] }); fullscreen(); } }
  },
  irrAll() {
    const I = this.irr; gl.bindFramebuffer(gl.FRAMEBUFFER, I.fb); gl.viewport(0, 0, I.n, I.n); this.pI.use({ tEnv: this.env });
    for (let f = 0; f < 6; f++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, I.t, 0); this.pI.set({ uFace: FACES[f] }); fullscreen(); }
  }
};
