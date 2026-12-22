'use strict';
/* 滩涂上的东西：蚵架、标旗、搁浅的舢板、远处的风机，还有一队列队飞行的同类 */
const WD = { W: 480, FW: 9000, flock: { x: -140, z: -58, y: 11, on: true }, blades: 0 };

/* 旗：沿旗面传播的波，越靠外摆得越大 */
const VS_FLAG = `layout(location=0) in vec2 aV; layout(location=4) in vec4 aI0; layout(location=5) in vec4 aI1; uniform mat4 uM; out vec3 vW,vN,vO; out vec4 vC,vM;
vec3 fp(vec2 v){ float s=v.x,ph=uT.x*(7.+uT.w*5.)+aI0.w*20.-s*7.; float a=s*(.10+.10*uT.w); return vec3(-s*.62*(.92+.08*sin(ph*.5)),aI1.z-.05-v.y*.40-s*s*.10*(1.2-uT.w)+sin(ph*.7+v.y*2.)*a*.25,sin(ph)*a+sin(ph*1.7+v.y*3.)*a*.35); }
void main(){ vec3 p=fp(aV),du=fp(aV+vec2(.02,0))-p,dv=fp(aV+vec2(0,.02))-p; vec4 w=uM*vec4(p+aI0.xyz,1.); vW=w.xyz; vN=normalize(cross(du,dv)); vO=p; vC=vec4(aI1.y<.5?vec3(.80,.18,.11):aI1.y<1.5?vec3(.86,.66,.20):vec3(.80,.78,.74),0.); vM=vec4(.8,0.,0.,0.); gl_Position=uVP*w; }`;
/* 飞鸟：翼面绕肩转动，外翼滞后；整队的扇翅从头鸟往后一只只传下去 */
const VS_FLOCK = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aM; layout(location=4) in vec4 aI0; uniform mat4 uM; out vec3 vW,vN,vO; out vec4 vC,vM;
float ang(float r){ float act=smoothstep(-.35,.25,sin(uT.x*.55-aI0.w*.42)); return .13-.10*r+act*.50*sin(uT.x*TAU*1.32-aI0.w*1.3-r*1.25)*(1.+.25*r); }
void main(){ vec3 p=aP,n=aN; float s=p.z<0.?-1.:1.,a=abs(p.z),l=max(a-.10,0.); if(aM.z>.5/255.){ float r=l/1.36,th=ang(r*.6),y=0.,z=.10; y=sin(th)*l; z+=cos(th)*l; p.x-=l*l*.10+max(0.,sin(th))*.0; p=vec3(p.x,p.y+y+.05,s*(l>0.?z:a)); float c=cos(th),q=sin(th); n=vec3(n.x,n.y*c-abs(n.z)*q*0.,-s*n.y*q); n=normalize(n); }
  p.y+=.05*sin(uT.x*TAU*1.32-aI0.w*1.3+1.4); vec4 w=uM*vec4(p+aI0.xyz,1.); vW=w.xyz; vN=n; vO=aP; vC=aC; vM=vec4(aM.xy,0.,0.); gl_Position=uVP*w; }`;

function initWorld() {
  const D = 'INST FOG FAR NOSHADOW'; WD.pI = new Prog('滩涂物件', VS_STD, FS_STD, D); WD.pF = new Prog('标旗', VS_FLAG, FS_STD, 'FOG FAR NOSHADOW'); WD.pB = new Prog('飞鸟', VS_FLOCK, FS_STD, 'FOG FAR NOSHADOW'); WD.pS = new Prog('风机', VS_STD, FS_STD, 'FOG FAR NOSHADOW');
}
function buildWorld() {
  const r = rng(2026), R = (a, b) => lerp(a, b, r()), inst = a => ({ 4: [new Float32Array(a.flatMap(q => q.slice(0, 4))), 4, 1], 5: [new Float32Array(a.flatMap(q => q.slice(4, 8))), 4, 1] });
  // 蚵架：竹桩插在泥里，上面横着绑竹竿，挂一串串蚵壳
  const bam = () => V.mul(V.mix(srgb('#8D7B5C'), srgb('#5F5341'), r()), .9), racks = [0, 1, 2].map(() => {
    const m = new MB(), L = 6; for (let j = 0; j < 3; j++) { const z = j * 1.5 - 1.5; for (let i = 0; i <= 5; i++) { if (r() < .08) continue; const x = i * L / 5 - L / 2 + R(-.12, .12), h = R(.72, 1.02), dx = R(-.07, .07), dz = R(-.06, .06); m.mat(bam(), .8, 0, 0, 6).tube([[x, -.05, z], [x + dx, h, z + dz]], t => lerp(.030, .022, t), { seg: 6 }); }
      m.mat(bam(), .8, 0, 0, 6).tube([[-L / 2 - R(.1, .5), R(.60, .68), z + .04], [0, R(.60, .66), z], [L / 2 + R(.1, .5), R(.60, .68), z - .03]], .021, { seg: 6, up: [0, 1, 0] });
      for (let k = 0; k < 9; k++) if (r() < .72) { const x = R(-L / 2, L / 2), n = 3 + Math.floor(r() * 3); for (let q = 0; q < n; q++) m.mat(V.mul(srgb('#7D7A72'), R(.5, 1)), .85).ball([x + R(-.02, .02), .55 - q * .085, z + R(-.02, .02)], [R(.028, .045), R(.030, .05), R(.022, .036)], { nu: 6, nv: 4 }); } }
    return m; });
  const fields = [[], [], []]; for (let f = 0; f < 15; f++) { const side = f < 10 ? -1 : 1, z0 = side * (f % 5 === 0 ? R(11, 15) : R(17, 74)), x0 = (f + R(.1, .9)) / 15 * WD.W * (f < 10 ? 1.5 : 3) % WD.W, nx = 2 + Math.floor(r() * 4), nz = 1 + Math.floor(r() * 3), yw = R(-.10, .10); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (r() > .12) fields[Math.floor(r() * 3)].push([x0 + i * 7.1, 0, z0 + side * j * 5.4 + i * yw, r(), yw + (r() < .5 ? PI : 0), 1, R(.86, 1.12), R(-.03, .03)]); }
  WD.racks = racks.map((m, i) => ({ m: m.build(inst(fields[i])), n: fields[i].length }));
  // 标杆与旗
  const poles = []; for (let i = 0; i < 22; i++) { const s = r() < .7 ? -1 : 1; poles.push([r() * WD.W, 0, s * (i % 4 ? R(12, 60) : R(6.5, 10)), r(), 0, Math.floor(r() * 3), R(2.3, 3.5), 0]); } const pm = new MB(); pm.mat(srgb('#8D7B5C'), .8, 0, 0, 6).tube([[0, -.05, 0], [0, .5, 0], [0, 1.02, 0]], t => lerp(.024, .013, t), { seg: 7 }); WD.poles = { m: pm.build(inst(poles.map(p => [p[0], p[1], p[2], p[3], 0, 1, p[6], 0]))), n: poles.length };
  { const p = [], ix = [], a = 12, b = 4; for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) p.push(i / a, j / b); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = i * (b + 1) + j; ix.push(k, k + b + 1, k + 1, k + 1, k + b + 1, k + b + 2); } WD.flags = { m: new Mesh(Object.assign({ 0: [new Float32Array(p), 2] }, inst(poles)), new Uint16Array(ix)), n: poles.length }; }
  // 舢板
  const bt = new MB(), bw = profile([[0, .30], [.12, .50], [.35, .66], [.6, .66], [.85, .46], [1, .06]]), gy = u => .40 + .10 * Math.pow(1 - u, 3) + .42 * Math.pow(u, 3.2), hull = (u, v, k) => { const a = (v - .5) * PI, s = Math.sin(a), c = Math.cos(a), w = bw(u)[0] * k, top = gy(u), bot = .02 + .30 * Math.pow(u, 6) + (1 - k) * .6; return [lerp(-2.3, 2.5, u) + .25 * Math.pow(u, 4) * (1 - c), top - (top - bot) * Math.pow(c, .55), w * Math.sign(s) * Math.pow(Math.abs(s), .6)]; };
  const h1 = srgb('#2F6C86'), h2 = srgb('#D9D3C4'), h3 = srgb('#8E3B2C'), h4 = srgb('#7A6A52'); bt.mat([1, 1, 1], .62, 0, .1).grid(36, 20, (u, v) => { const p = hull(u, v, 1), y = (p[1] - .02) / (gy(u) - .02); return { p, c: y < .30 ? h3 : y > .80 ? h2 : h1 }; }).mat(h4, .85).grid(30, 14, (u, v) => ({ p: hull(lerp(.02, .96, u), v, .93) }), { flip: true }); for (const s of [0, 1]) bt.mat(srgb('#B7A98C'), .7).tube(Array.from({ length: 24 }, (_, i) => { const p = hull(i / 23, s, 1); return [p[0], p[1] + .01, p[2]]; }), .028, { seg: 7, up: [0, 1, 0] }); for (const x of [-1.4, -.2, 1.0]) bt.mat(h4, .85).box([x, .30, 0], [.22, .03, 1.02], .005); bt.mat(srgb('#9A8458'), .8).tube([[-1.9, .42, .25], [1.5, .55, -.12]], .02, { seg: 6 });
  const boats = [[70, .0, -23, r(), .5, 1, 1, 0], [238, 0, -41, r(), 2.7, 1.1, 1.1, 0], [251, 0, -45, r(), 2.4, 1, 1, 0], [395, 0, -30, r(), -.35, 1, 1, 0], [330, 0, 26, r(), 1.2, 1, 1, 0]]; WD.boats = { m: bt.build(inst(boats)), n: boats.length };
  // 风机
  const tw = new MB(); tw.mat(srgb('#D8D9D8'), .55).lathe([[2.3, -2], [2.0, 30], [1.35, 84]], [0, 0, 0], [0, 1, 0], { seg: 14, smooth: true }).box([0, 85.6, 1.5], [3.6, 3.6, 9], .6); WD.tower = tw.build(); const ro = new MB(); ro.mat(srgb('#DCDCDA'), .5).ball([0, 0, 0], [1.9, 1.9, 2.2], { nu: 14, nv: 8 }); const ch = profile([[0, 1.0], [.06, 1.1], [.2, 2.0], [.5, 1.35], [.85, .75], [1, .15]]); for (let b = 0; b < 3; b++) { ro.push(M.rot([0, 0, 1], b * TAU / 3)); ro.grid(16, 10, (u, v) => { const a = v * TAU, c = ch(u)[0], tw2 = lerp(.45, .05, Math.sqrt(u)), x = Math.cos(a) * c + c * .35, z = Math.sin(a) * lerp(.9, .10, Math.pow(u, .5)); return { p: [x * Math.cos(tw2) - z * Math.sin(tw2), 1 + u * 47, x * Math.sin(tw2) + z * Math.cos(tw2)] }; }); ro.pop(); } WD.rotor = ro.build(); const li = new MB(); li.mat([1, .05, .02], .5, 0, 0, 0, 1).ball([0, 88.6, 2.5], 2.1, { nu: 10, nv: 6 }); WD.light = li.build();
  WD.turb = []; for (let i = 0; i < 17; i++) { const far = i % 3 === 2; WD.turb.push({ x: i * WD.FW / 17 + R(-110, 110), z: -(far ? R(2500, 3100) : R(1450, 1950)), y: R(-.55, -.15), sp: R(.95, 1.25), ph: r() * TAU, s: R(.92, 1.08) }); } for (let i = 0; i < 9; i++) WD.turb.push({ x: i * 1000 + R(-200, 200), z: R(1900, 2900), y: PI + R(-.3, .3), sp: R(.95, 1.25), ph: r() * TAU, s: 1 });
  // 飞鸟：身、颈、喙是实体，翅膀是两片弧面（材质编号借来标记翼面）
  const fb = new MB(), wh = srgb('#F2EEE8'), bk = srgb('#1E1C1B'); fb.mat(wh, .8).grid(16, 10, (u, v) => { const w = profile([[0, .015], [.10, .055], [.35, .135], [.62, .125], [.78, .070], [.90, .055], [1, .028]])(u)[0], a = v * TAU; return { p: [lerp(-.58, .50, u), Math.sin(a) * w * .92 + .07 * sstep(.68, .92, u), Math.cos(a) * w] }; }); fb.mat(srgb('#E8963C'), .5).tube([[.47, .055, 0], [.62, .035, 0], [.90, .005, 0]], t => [lerp(.022, .006, t), lerp(.034, .008, t)], { seg: 8 });
  for (const s of [1, -1]) for (const o of [1, -1]) fb.mat(wh, .85, 0, 0, 1).grid(18, 6, (u, v) => { const z = .06 + u * 1.40, c = lerp(.40, .30, u) * Math.pow(1 - Math.pow(u, 7), .5), le = .17 + .10 * Math.sin(u * PI * .9) - .10 * u; return { p: [le - v * c - u * u * .04, .035 * Math.sin(v * PI) * (1 - u * .6) + o * .004, s * z], n: [0, o, 0], c: v > lerp(.52, .34, sstep(.45, .8, u)) || u > .82 ? bk : wh }; }, { flip: s * o > 0 });
  const fl = []; for (let i = 0; i < 13; i++) { const s = i % 2 ? 1 : -1, k = Math.ceil(i / 2); fl.push([-k * 1.75 + R(-.2, .2), k * .12 + R(-.15, .15), s * k * 1.9 + R(-.2, .2), i === 0 ? 0 : k + (s > 0 ? .3 : 0), 0, 0, 0, 0]); } WD.birds = { m: fb.build(inst(fl)), n: fl.length };
  Mo.on('sprint', () => { const F = WD.flock; if (F.x < -95 || F.x > 45) { F.x = -78; F.z = -46 - 22 * Math.random(); F.y = 7 + 7 * Math.random(); } });
}
function worldStep(dt) { const F = WD.flock; F.x += (VLIFT + .25 - Mo.v) * dt; if (F.x > 330) { F.x = -330 - 500 * Math.random(); F.z = -48 - 60 * Math.random(); F.y = 8 + 16 * Math.random(); } WD.blades += dt; }

function drawWorld(mode, LU) {
  if (mode === 'shadow') return; const W = WD.W, o = mod(App.dist, W); gl.disable(gl.CULL_FACE); WD.pI.use(LU);
  const tiles = [-1, 0, 1]; // 每 480 米重复一次
  for (const t of tiles) { WD.pI.set({ uM: M.trans(t * W - o, 0, 0) }); for (const q of WD.racks) q.m.draw(q.n); WD.poles.m.draw(WD.poles.n); WD.boats.m.draw(WD.boats.n); }
  WD.pF.use(LU); for (const t of tiles) { WD.pF.set({ uM: M.trans(t * W - o, 0, 0) }); WD.flags.m.draw(WD.flags.n); }
  const F = WD.flock; if (Math.abs(F.x) < 320) { WD.pB.use(LU); WD.pB.set({ uM: M.trans(F.x, F.y + .6 * Math.sin(App.t * .3), F.z) }); WD.birds.m.draw(WD.birds.n); }
  WD.pS.use(LU); const FW = WD.FW, blink = sstep(.55, .8, Math.sin(App.t * 2.1)) * (App.L ? App.L.night : 0);
  for (const q of WD.turb) { const x = mod(q.x - App.dist + FW / 2, FW) - FW / 2, sink = -130 * sstep(.86, .98, Math.abs(x) / (FW / 2)); if (Math.abs(x) > 4300) continue; const m = M.chain(M.trans(x, sink, q.z), M.rot([0, 1, 0], q.y), M.scale(q.s, q.s, q.s)); WD.pS.set({ uM: m }); WD.tower.draw(); if (blink > .02) WD.light.draw(); WD.pS.set({ uM: M.chain(m, M.trans(0, 85.6, 7.4), M.rot([0, 0, 1], -(q.ph + WD.blades * q.sp))) }); WD.rotor.draw(); }
}
