'use strict';
/* 鹈鹕的着色器：放样皮肤、贴体羽、翼羽、喉囊 */
const NS = 128, NLOFT = 5; // 0 躯干+颈+头  1/2 右左腿  3/4 右左前臂

const G_LOFT = `
uniform sampler2D tLoft;
struct LF{ vec3 C,U,R; float w,t,b; };
LF loftAt(float id,float u){ float x=clamp(u,0.,1.)*${(NS - 1).toFixed(1)}; int i=min(int(x),${NS - 2}); float f=x-float(i); int r=int(id)*3;
  vec4 a=mix(texelFetch(tLoft,ivec2(i,r),0),texelFetch(tLoft,ivec2(i+1,r),0),f),b=mix(texelFetch(tLoft,ivec2(i,r+1),0),texelFetch(tLoft,ivec2(i+1,r+1),0),f),c=mix(texelFetch(tLoft,ivec2(i,r+2),0),texelFetch(tLoft,ivec2(i+1,r+2),0),f);
  if(u<0.)a.xyz+=(texelFetch(tLoft,ivec2(0,r),0).xyz-texelFetch(tLoft,ivec2(3,r),0).xyz)*(-u)*${((NS - 1) / 3).toFixed(3)};
  LF l; l.C=a.xyz; l.w=a.w; l.U=b.xyz; l.t=b.w; l.R=c.xyz; l.b=c.w; return l; }
vec3 loftPos(float id,float u,float th,float o){ LF l=loftAt(id,u); float c=cos(th),s=sin(th); return l.C+l.R*((l.w+o)*c)+l.U*(((s>0.?l.t:l.b)+o)*s); }
`;

const VS_LOFT = `layout(location=0) in vec2 aP; uniform float uId; uniform vec2 uR; out vec3 vW,vN; out vec2 vU;` + G_LOFT + `
void main(){ float u=mix(uR.x,uR.y,aP.x),th=aP.y*TAU-PI*.5; vec3 P=loftPos(uId,u,th,0.); float e=${(1 / (NS - 1)).toFixed(6)}; vec3 du=loftPos(uId,u+e,th,0.)-loftPos(uId,u-e,th,0.),dt=loftPos(uId,u,th+.06,0.)-loftPos(uId,u,th-.06,0.); vec3 n=cross(du,dt); vW=P; vN=length(n)>1e-10?normalize(n):vec3(0,1,0); vU=vec2(u,th); gl_Position=uVP*vec4(P,1.); }`;

// 羽毛受光：白羽是强散射体，用包裹漫射 + 透光 + 掠射绒光
const G_PLUME = `
vec3 plume(vec3 alb,vec3 N,vec3 Ng,vec3 V,vec3 P,float ao,float tr,float gloss,float shOff){
  vec3 L=uSun.xyz; float s1=shadow(P+Ng*shOff,vec3(0),5.); float nl=dot(N,L),w=.32; float d=sat((nl+w)/(1.+w))/(1.+w*.5); vec3 Lc=uSunC.rgb;
  vec3 aoC=pow(vec3(ao),1.-alb*.62); vec3 c=alb/PI*Lc*d*s1*mix(vec3(1),aoC,.55);
  c+=alb*irr(normalize(mix(N,Ng,.35)))*aoC;
  float bk=sat(dot(-N,L)*.75+.25); vec3 tint=alb*alb*vec3(1.,.93,.82); c+=tint/PI*Lc*bk*tr*mix(s1,1.,.12);
  float nv=sat(abs(dot(N,V))); c+=alb*irr(-V)*pow(1.-nv,3.)*.22*ao;                                  // 绒边
  float rim=pow(1.-nv,2.2)*pow(sat(dot(-V,L)*.5+.5),3.); c+=alb*vec3(1.,.95,.86)*Lc/PI*rim*2.1*s1*sat(nl+.62);          // 逆光轮廓
  vec3 H=normalize(L+V); float nh=sat(dot(N,H)); c+=Lc*sat(nl)*s1*D_G(nh,.22)*.010*gloss+pref(reflect(-V,N),.45)*.028*gloss*ao;
  if(uLamp.w>0.){ vec3 l=uLamp.xyz-P; float q=dot(l,l); l/=sqrt(q); c+=alb/PI*uLamp.w*LAMPT*LAMPC(dot(-l,uLampD.xyz))*sat(dot(N,l))/(q+1.4); }
  return c; }
`;

const FS_LOFT = `in vec3 vW,vN; in vec2 vU; out vec4 o; uniform float uId; uniform vec3 uSkin;` + G_NOISE + G_LIGHT + G_PLUME + `
float vn2(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i+4096.),h21(i+vec2(1,0)+4096.),f.x),mix(h21(i+vec2(0,1)+4096.),h21(i+vec2(1,1)+4096.),f.x),f.y); }
void main(){ if(uEye.w>.5&&vW.y<0.)discard; vec3 V=normalize(uEye.xyz-vW),N=normalize(vN); if(!gl_FrontFacing)N=-N; float sh=shadow(vW,N,5.); vec3 c;
  if(uId<.5){ // 躯干、颈，头部露出面部裸皮
    float h=smoothstep(.885,.905,vU.x); vec3 wh=vec3(.86,.83,.79); float n=vn2(vU*vec2(420.,26.)),n2=vn2(vU*vec2(1100.,60.)); vec3 sk=mix(vec3(.86,.42,.20),vec3(.90,.52,.30),n)*(.80+.32*n2); vec3 a=mix(wh*.8,sk,h);
    c=mix(plume(a,N,N,V,vW,.75,0.,.3,.006),surf(a,0.,.46,0.,1.,vW,N,V,sh)+a*vec3(1.,.4,.2)*uSunC.rgb*.05*sat(dot(-N,uSun.xyz)+.4),h); }
  else if(uId<2.5){ // 腿：上段覆羽，下段橙粉色鳞皮
    float k=smoothstep(.43,.47,vU.x); vec2 q=vec2(vU.x*95.,vU.y*3.2); q.y+=step(1.,mod(q.x,2.))*.5; vec2 f=fract(q)-.5; float e=smoothstep(.5,.30,max(abs(f.x),abs(f.y))),fd=sat(1.-length(fwidth(q))*1.2); vec3 sk=uSkin*mix(1.,.70+.36*e,fd)*(.86+.28*vn2(vU*vec2(60.,3.)));
    vec3 a=mix(vec3(.85,.82,.78),sk,k); c=mix(plume(a,N,N,V,vW,.7*bodyAO(vW,N),0.,.2,.006),surf(a,0.,.42,.15,bodyAO(vW,N),vW,N,V,sh)+a*vec3(1.,.4,.2)*uSunC.rgb*.07*sat(dot(-N,uSun.xyz)+.3)*mix(sh,1.,.4),k); }
  else c=plume(vec3(.89,.85,.78),N,N,V,vW,.82,.40,.4,.006);
  o=enc(c,1.); }`;

// 羽片外形：s 根→尖，t 横向。type: 0 体羽 1 覆羽 2 次级 3 初级 4 尾羽 5 长披针 6 冠羽
const G_FSHAPE = `
float fsh(float s,float ty){ 
  if(ty<.5)return pow(sin(PI*pow(s*.93+.05,.80)),.72);
  if(ty<1.5)return pow(sat(s*7.),.5)*pow(sat(1.-pow(s,3.4)),.58);
  if(ty<2.5)return pow(sat(s*9.),.6)*(.72+.28*smoothstep(0.,.5,s))*pow(sat(1.-pow(s,9.)),.5);
  if(ty<3.5)return pow(sat(s*9.),.6)*(.80+.20*smoothstep(0.,.35,s))*pow(sat(1.-pow(s,6.)),.62);
  if(ty<4.5)return pow(sat(s*8.),.6)*(.70+.30*smoothstep(0.,.6,s))*pow(sat(1.-pow(s,8.)),.5);
  if(ty<5.5)return pow(sin(PI*pow(s*.95+.03,.66)),.95);
  return pow(sat(s*6.),.7)*pow(1.-s*.97,.62); }
`;

// 贴体羽：根部钉在放样面的 (u,θ) 上，整片沿曲面铺开，颈子怎么弯都不会穿帮
const VS_BODYF = `layout(location=0) in vec2 aV; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; layout(location=3) in vec4 aC; layout(location=4) in vec4 aD;
uniform vec4 uFl; // 起伏幅度, 相位, 蓬松, 细节倍率
out vec3 vW,vN,vG; out vec4 vC; out vec4 vS;` + G_LOFT + G_FSHAPE + `
void main(){ float s=aV.x,t=aV.y,ty=aC.w,id=aA.x; float w=fsh(s,ty)*uFl.w; float sd=aA.w*TAU;
  float wv=uFl.x*aD.z; float fl=wv*(sin(uT.x*(9.+aA.w*5.)+sd+aA.y*30.)*.6+sin(uT.x*17.+sd*3.)*.4);
  float u=aA.y-aB.x*s*(1.-.10*aD.y*s),th=aA.z+aB.y*w*t+aD.x*s+fl*s*s*.35/max(aB.z*40.,.6);
  float lift=aB.w*(1.+uFl.z*2.2); float off=.0010+lift*pow(s,1.5)+(1.-t*t)*w*aB.z*.045+wv*.012*s*s*(.5+.5*sin(uT.x*13.+sd));
  vec3 P=loftPos(id,u,th,off); float e=${(1.5 / (NS - 1)).toFixed(6)}; vec3 pu=loftPos(id,u+e,th,off)-loftPos(id,u-e,th,off),pt=loftPos(id,u,th+.08,off)-loftPos(id,u,th-.08,off);
  vec3 G=normalize(cross(pu,pt)),Tu=normalize(pu),Tt=normalize(pt); float sl=lift*1.5*sqrt(s+.02)/max(aB.z,.004);
  if(aD.w>0.){ P+=(G*.72-Tu*.25)*aD.w*s*s+normalize(mix(-Tu,vec3(-1.,.15,0.),.6))*aD.w*.6*uT.w*s*s; }
  vW=P; vG=G; vN=normalize(G+Tu*min(sl,.55)+Tt*t*w*.30); vC=vec4(aC.rgb,ty); vS=vec4(s,t,aA.w,aB.z); gl_Position=uVP*vec4(P,1.); }`;

// 翼羽与尾羽：根、方向、法线每帧由骨架算出
const VS_WINGF = `layout(location=0) in vec2 aV; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; layout(location=3) in vec4 aC; layout(location=4) in vec4 aD; layout(location=5) in vec4 aE;
uniform vec4 uFl; out vec3 vW,vN,vG; out vec4 vC; out vec4 vS;` + G_FSHAPE + `
void main(){ float s=aV.x,t=aV.y,ty=abs(aD.x),sg=sign(aD.x),L=aA.w; vec3 D=normalize(aB.xyz),N=normalize(aC.xyz-D*dot(aC.xyz,D)),B=cross(N,D)*sg; float w=fsh(s,ty),h=aB.w; float sd=aD.y*TAU;
  // 初级飞羽：前缘羽片窄，外侧几根有缺刻，翼尖张开成"手指"
  float as=1.; if(ty>2.5&&ty<3.5){ as=t<0.?.42:1.; float em=aD.w; w*=mix(1.,t<0.?mix(1.,.45,smoothstep(.42,.60,s)):mix(1.,.50,smoothstep(.40,.62,s)),em); } else if(ty>1.5&&ty<2.5)as=t<0.?.68:1.;
  float fl=uFl.x*(sin(uT.x*(11.+aD.y*6.)+sd+s*3.)*.6+sin(uT.x*23.+sd*2.7)*.4); float bd=aC.w+fl*.05*s;
  float a=bd*s; // 弯曲
  vec3 P=aA.xyz+D*(L*s*(1.-.16*a*a))+N*(L*s*a*.5)+B*(h*as*w*t+aD.z*L*s*s); P+=N*((1.-t*t)*w*h*.10); 
  vec3 Ds=normalize(D+N*a+B*aD.z*2.*s); vec3 Nn=normalize(cross(Ds,B)); if(dot(Nn,N)<0.)Nn=-Nn; Nn=normalize(Nn+B*t*w*.34);
  vW=P; vG=N; vN=Nn; vC=vec4(aE.rgb,ty); vS=vec4(s,t*as,aD.y,L*sign(aE.w+.5)); vC.a=ty+(aE.w>0.5?10.:0.); gl_Position=uVP*vec4(P,1.); }`;

const FS_FEATHER = `in vec3 vW,vN,vG; in vec4 vC,vS; out vec4 o;` + G_NOISE + G_LIGHT + G_PLUME + `
void main(){ if(uEye.w>.5&&vW.y<0.)discard; float ty=vC.w; bool blk=ty>9.5; if(blk)ty-=10.; float s=vS.x,t=vS.y,L=abs(vS.w),sd=vS.z; vec3 V=normalize(uEye.xyz-vW),N=normalize(vN),G=normalize(vG);
  float px=length(fwidth(vS.xy*vec2(L,L*.25))); bool big=ty>1.5&&ty<4.5;
  // 羽枝
  float x=s*L-abs(t)*L*(big?.085:.16); float fd=sat(1.4-px*(big?900.:1500.)); float ba=sin(x*(big?5200.:7400.))*.5+.5; float st=h21(vec2(floor(x*(big?260.:420.)),floor(sd*977.)+(t>0.?13.:0.))+4096.);
  if(big&&s>.12){ float g=h21(vec2(floor(x*34.),floor(sd*611.)+(t>0.?7.:3.))+4096.); float cx=abs(fract(x*34.)-.5); if(g<.13&&fd>.35&&cx<.09*sat((abs(t)-.35)*2.2)*fd)discard; }
  float ra=smoothstep(.055+px*3.,.02,abs(t)*(big?1.:1.6))*step(s,.97);
  vec3 a=vC.rgb; float ao,tr,gl,so;
  if(blk){ a=mix(a,a*1.7+.006,smoothstep(.72,1.,abs(t))*.5); a*=.80+.45*st*fd+.12*ba*fd; a=mix(a,mix(vec3(.62,.58,.52),vec3(.07,.06,.055),smoothstep(.10,.62,s)),ra*.85); ao=mix(.55,1.,smoothstep(.0,.35,s)); tr=.10; gl=1.0; so=.004; N+=(st-.5)*fd*.10*normalize(cross(N,V)+1e-4); }
  else { a*=.955+.045*ba*fd+.05*(st-.5)*fd; a=mix(a,a*vec3(.93,.90,.86),ra*.6); ao=mix(ty<.5?.40:mix(.78,.38,smoothstep(.034,.075,L)),1.,smoothstep(.0,.66,s))*mix(1.,.90,smoothstep(.55,1.,abs(t))); tr=big?.75:(ty<1.5?.42:.30); gl=1.; so=ty<.5||ty>5.5?.010:.006; }
  float gv=dot(G,V); if(big||(ty>.5&&ty<1.5)?gv<0.:gv<-.35){ N=-N; G=-G; }
  N=normalize(mix(G,N,blk?.85:.62));
  vec3 c=plume(a,normalize(N),G,V,vW,ao,tr,gl,so); o=enc(c,1.); }`;

// 喉囊：薄皮。逆光时透出橙红，血管更暗
const VS_POUCH = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; out vec3 vW,vN; out vec2 vU; void main(){ vW=aP; vN=aN; vU=aU; gl_Position=uVP*vec4(aP,1.); }`;
const FS_POUCH = `in vec3 vW,vN; in vec2 vU; out vec4 o; uniform float uFill; uniform sampler2D tVein;` + G_NOISE + G_LIGHT + `
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h21(i+4096.),h21(i+vec2(1,0)+4096.),f.x),mix(h21(i+vec2(0,1)+4096.),h21(i+vec2(1,1)+4096.),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.5+vn(p*2.1+3.)*.27+vn(p*4.3+7.)*.15+vn(p*8.7)*.08; }
void main(){ if(uEye.w>.5&&vW.y<0.)discard; vec3 V=normalize(uEye.xyz-vW),N0=normalize(vN),N=N0; if(dot(N,V)<0.)N=-N; vec3 Ns=N,L=uSun.xyz; float x=vU.x,y=vU.y; // x: 颈→喙尖, y: 左右
  float k=sin(y*PI); vec2 q=vec2(x*9.,(y-.5)*5.2); float pw=length(fwidth(q)); float v=texture(tVein,vU).r*smoothstep(1.,.90,x)*smoothstep(0.,.10,x); float g=fb(q*3.2);
  // 褶子：囊瘪的时候顺着喙的方向起皱
  float hy=(y*30.+fb(q*vec2(.55,1.1))*7.5),wr=sin(hy)*.5+.5,w2=sin(hy*2.7+fb(q*1.7)*6.)*.5+.5; float pl=(1.-uFill*.8)*smoothstep(0.,.30,k)*sat(1.3-pw*2.2);
  vec3 T1=normalize(cross(N,vec3(0,1,0)+N.yzx*.1)),T2=cross(N,T1); float e=.02; N=normalize(N+(T1*(fb(q*3.2+vec2(e,0))-g)+T2*(fb(q*3.2+vec2(0,e))-g))*1.5*sat(1.3-pw*3.)+T2*((wr-.5)*.34+(w2-.5)*.18)*pl);
  float jaw=smoothstep(.34,.0,k); vec3 a=mix(vec3(.93,.50,.10),vec3(.96,.64,.22),g); a=mix(a,vec3(.88,.36,.17),jaw*.75); a=mix(a,vec3(.90,.44,.22),smoothstep(.22,.0,x)*.6); a=mix(a,vec3(.82,.36,.16),smoothstep(.72,1.,x)*.6); a*=1.-v*vec3(.10,.36,.34); a*=.84+.22*wr*pl+.08*w2;
  float sh=shadow(vW+N*.004,N,6.); float ao=mix(.55,1.,smoothstep(0.,.5,k)); vec3 c=surf(a,0.,.36+.12*g,.10,ao,vW,N,V,sh);
  // 透射：光先穿过背面那层膜，再穿过眼前这层，越靠近下颌越厚
  float nv=sat(abs(dot(Ns,V))); float th=mix(1.7,.72,smoothstep(.0,.75,k))*(1.12-uFill*.45)*(.90+.25*g)*(1.+.55*pow(1.-nv,2.))*(1.+v*1.15)*(1.+.22*(.5-wr)*pl);
  vec3 tc=exp(-vec3(.36,1.32,4.6)*th); float bl=sat(dot(-Ns,L)*.80+.20),vl=pow(sat(dot(-V,L)),4.); c+=tc*uSunC.rgb/PI*(bl*.42+vl*bl*.75)*mix(shadow(vW+L*.05,vec3(0),8.),1.,.10); c+=tc*irr(-Ns)*.42*ao;
  o=enc(c,1.); }`;
