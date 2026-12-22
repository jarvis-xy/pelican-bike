'use strict';
/* 鹈鹕：参照白鹈鹕（Pelecanus onocrotalus）。身体是一条脊线上的放样面，羽毛钉在面上；翅膀是三段骨骼加逐根飞羽 */

const LOFT = { d: new Float32Array(NS * NLOFT * 12), tex: null };
function loftSet(id, i, C, U, Rr, w, t, b) { const d = LOFT.d, r = NS * 4, o = id * 3 * r + i * 4; d[o] = C[0]; d[o + 1] = C[1]; d[o + 2] = C[2]; d[o + 3] = w; const p = o + r; d[p] = U[0]; d[p + 1] = U[1]; d[p + 2] = U[2]; d[p + 3] = t; const q = p + r; d[q] = Rr[0]; d[q + 1] = Rr[1]; d[q + 2] = Rr[2]; d[q + 3] = b; }
function loftGet(id, u) {
  const x = clamp(u) * (NS - 1), i = Math.min(Math.floor(x), NS - 2), f = x - i, d = LOFT.d, r = NS * 4, o = id * 3 * r + i * 4, g = k => d[k] + (d[k + 4] - d[k]) * f;
  return { C: [g(o), g(o + 1), g(o + 2)], w: g(o + 3), U: [g(o + r), g(o + r + 1), g(o + r + 2)], t: g(o + r + 3), R: [g(o + 2 * r), g(o + 2 * r + 1), g(o + 2 * r + 2)], b: g(o + 2 * r + 3) };
}
function loftPt(id, u, th, off = 0) { const l = loftGet(id, u), c = Math.cos(th), s = Math.sin(th), a = (l.w + off) * c, b = ((s > 0 ? l.t : l.b) + off) * s; return [l.C[0] + l.R[0] * a + l.U[0] * b, l.C[1] + l.R[1] * a + l.U[1] * b, l.C[2] + l.R[2] * a + l.U[2] * b]; }

/* —— 躯干：三种姿态的脊线控制点（车架坐标 x,y），从尾根到枕部 —— */
const SP_U = [0, 0.113, 0.280, 0.445, 0.566, 0.665, 0.759, 0.842, 0.914, 1.0];
const POSE = {
  cruise: [[-0.372, 0.640], [-0.262, 0.690], [-0.088, 0.762], [0.080, 0.866], [0.178, 0.976], [0.212, 1.090], [0.190, 1.197], [0.194, 1.294], [0.234, 1.370]],
  tuck: [[-0.372, 0.676], [-0.258, 0.710], [-0.080, 0.755], [0.096, 0.812], [0.212, 0.882], [0.290, 0.962], [0.332, 1.048], [0.374, 1.124], [0.436, 1.178]],
  fly: [[-0.352, 0.742], [-0.238, 0.760], [-0.058, 0.782], [0.122, 0.812], [0.226, 0.878], [0.250, 0.972], [0.200, 1.052], [0.182, 1.136], [0.226, 1.206]]
};
const PB = profile([[0, .036, .024, .030], [.05, .070, .050, .060], [.113, .104, .078, .096], [.2, .137, .105, .138], [.29, .151, .117, .160], [.38, .150, .113, .162], [.46, .135, .099, .148], [.54, .103, .079, .121], [.61, .071, .061, .087], [.68, .0480, .0495, .0590], [.76, .0385, .0415, .0450], [.84, .0365, .0385, .0400], [.885, .0392, .0395, .0385], [.925, .0425, .0405, .0368], [.96, .0410, .0360, .0322], [.985, .0345, .0275, .0255], [1, .0288, .0205, .0200]]);
const PL = profile([[0, .058, .070, .070], [.10, .054, .062, .066], [.20, .043, .046, .052], [.30, .030, .032, .036], [.38, .0200, .0210, .0235], [.44, .0125, .0130, .0145], [.48, .0100, .0110, .0118], [.52, .0116, .0118, .0146], [.57, .0090, .0106, .0118], [.70, .0072, .0098, .0098], [.90, .0076, .0100, .0098], [1, .0092, .0108, .0104]]);
const PA = profile([[0, .028], [.12, .031], [.28, .0245], [.42, .0195], [.50, .0180], [.65, .0155], [.85, .0122], [.94, .0105], [1, .0060]]);
const BONE = { hum: 0.262, uln: 0.312, man: 0.165, tib: 0.215, tar: 0.196 };
const JAW = [-0.034, -0.011, 0], BILL = 0.44;

const BIRD = {
  // 动画参数，由 85-motion 每帧写入
  A: { tuck: 0, fly: 0, open: 0, roll: 0, yaw: 0, pitch: 0, bob: 0, breathe: 0, look: [0, -0.16, 0], jaw: 0, fill: 0.15, flut: 0, blink: 0, squint: 0.1, ruffle: 0, wind: 0.3, flap: 0, flapV: 0, lag: 0, load: 0, tail: 0.15, brake: 0, kick: 0 },
  head: M.id()
};

/* —— 静态几何 —— */
function buildHead() {
  const wB = profile([[0, .0292], [.08, .0268], [.2, .0232], [.4, .0198], [.6, .0188], [.8, .0206], [.9, .0204], [.95, .0170], [.985, .0095], [1, .0030]]), hT = profile([[0, .0215], [.1, .0178], [.25, .0140], [.5, .0108], [.8, .0088], [.93, .0082], [1, .0034]]), hB = profile([[0, .0080], [.2, .0050], [.9, .0040], [1, .0030]]), cy = profile([[0, 0], [.3, .0020], [.7, .0012], [.9, -.0012], [.955, -.0058], [.985, -.0135], [1, -.0195]]), cx = profile([[0, -.006], [.95, .420], [.985, .4285], [1, .4290]]);
  BIRD.wB = a => wB(a)[0]; const c1 = srgb('#DCDAD2'), c2 = srgb('#F6D8A0'), c3 = srgb('#F2A08A'), c4 = srgb('#E0381E'), c0 = srgb('#F5BA84');
  const up = new MB(); up.mat([1, 1, 1], 0.48, 0, 0, 3).grid(72, 36, (a, b) => {
    const th = b * TAU, c = Math.cos(th), s = Math.sin(th), z = wB(a)[0] * Math.sign(c) * Math.pow(Math.abs(c), 0.86), y = s > 0 ? hT(a)[0] * (0.52 * s + 0.48 * Math.pow(s, 7)) : hB(a)[0] * s; const e = Math.abs(c), rd = clamp(s);
    let col = V.mix(c2, c1, sstep(0.35, 0.85, rd)); col = V.mix(col, c3, sstep(0.80, 0.97, e) * 0.9); col = V.mix(c0, col, sstep(0.0, 0.20, a)); col = V.mix(col, V.mix(c1, c3, 0.45), sstep(0.55, 0.9, a) * 0.5); col = V.mix(col, c4, sstep(0.925, 0.958, a)); if (s < -0.2) col = V.mix(col, srgb('#C98B6B'), 0.6);
    return { p: [cx(a)[0], cy(a)[0] + y, z], c: col };
  }, { flip: true });
  const lo = new MB(); const L1 = srgb('#F3DDB8'), L2 = srgb('#F7B68C'), L3 = srgb('#C9D4DB'); lo.mat([1, 1, 1], 0.48, 0, 0, 3);
  BIRD.rail = (a, s) => [a < 0 ? lerp(-.004, -.058, -a) : cx(Math.min(a, .95))[0] - .004, a < 0 ? lerp(-.0108, -.0165, -a) : lerp(-.0108, -.0066, a), s * (a < 0 ? lerp(.0275, .0365, -a) : a > .93 ? lerp(wB(.93)[0] * .92, .0022, sstep(.93, .985, a)) : wB(a)[0] * .95)];
  for (const s of [1, -1]) lo.tube(Array.from({ length: 64 }, (_, i) => BIRD.rail(lerp(-1, .985, i / 63), s)), t => [lerp(.0040, .0032, t), t < .06 ? lerp(.002, .0068, t / .06) : lerp(.0068, .0046, t)], { seg: 12, up: [0, 0, 1], col: t => V.mix(V.mix(L2, L1, sstep(.2, .5, t)), L3, sstep(.6, .95, t)) });
  // 眼
  const skin = (x, y) => { const [w, t, b] = PB(1 + x / 1.14); return w * Math.sqrt(Math.max(0, 1 - Math.pow(y / (y > 0 ? t : b), 2))); };
  const ey = new MB(); for (const s of [1, -1]) { const c = [-.053, .0085, s * .0338]; ey.mat([.02, .008, .005], .10, 0, .7).ball(c, .0114, { nu: 28, nv: 18, col: d => { const k = Math.acos(clamp(d[2] * s, -1, 1)); return k < .46 ? [.003, .002, .002] : k < .98 ? V.mix(srgb('#8A3A1C'), srgb('#35110A'), sstep(.50, .98, k)) : [.010, .006, .006]; } }); for (const [R0, zz, rr, cc] of [[.0101, .0006, .0015, '#8A4426'], [.0124, .0002, .0021, '#E08A5C']]) ey.mat(srgb(cc), .55, 0, .06, 9).tube(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * TAU, x = c[0] + Math.cos(a) * R0, y = c[1] + Math.sin(a) * R0 * .92; return [x, y, s * (skin(x, y) + zz)]; }), rr, { seg: 10, open: true, up: [0, 0, 1] });
    ey.mat([1, 1, 1], .25).ball([c[0] + .0036, c[1] + .0046, c[2] + s * .0098], .0011, { nu: 10, nv: 8 }); }
  const lid = new MB(); lid.mat(srgb('#DB8A55'), .5, 0, .1, 9).grid(20, 9, (a, b) => { const t = a * TAU, p = b * PI * .5; const d = [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)]; return { p: V.mul(d, .01225), n: d }; });
  return { up: up.build(), lo: lo.build(), eye: ey.build(), lid: lid.build() };
}
function buildFoot() {
  // 全蹼足：四趾由膜相连。原点在跗跖末端，x 向前，y 向上，z 朝外侧
  const f = new MB(), col = srgb('#E9803C'), web = srgb('#D9682C'); const toe = (ang, len, k = 16) => Array.from({ length: k + 1 }, (_, i) => { const t = i / k, r = t * len; return [Math.cos(ang) * r, .002 + .010 * Math.sin(Math.min(1, t * 1.6) * PI) * (1 - t) - .0085 * sstep(.05, .5, t) - .012 * sstep(.86, 1, t) * (Math.cos(ang) > .5 ? 1 : .4), Math.sin(ang) * r]; });
  const T = [[-1.42, .046], [-.40, .092], [.02, .118], [.38, .104]].map(q => toe(q[0], q[1]));
  T.forEach((p, i) => { const R0 = i ? .0068 : .0052; f.mat(col, .45, 0, .12, 4).tube(p, t => [R0 * lerp(1, .58, t) * (1 + .10 * Math.sin(t * 19)), R0 * lerp(1.05, .62, t) * (1 + .10 * Math.sin(t * 19))], { seg: 12 }); const e = p[p.length - 1], d = V.norm(V.sub(e, p[p.length - 3])); f.mat(srgb('#5A4A40'), .35, 0, .4).tube(smooth([e, V.add(e, V.add(V.mul(d, .006), [0, -.0004, 0])), V.add(e, V.add(V.mul(d, .0115), [0, -.0042, 0]))], 6), t => lerp(.0030, .0005, t), { seg: 8 }); });
  f.mat(web, .42, 0, .15, 9); for (let i = 0; i < 3; i++) f.grid(12, 12, (a, b) => { const A = T[i], B = T[i + 1], sc = 1 - .20 * Math.sin(b * PI), k = a * sc * .93 * 16, q = (P => { const j = Math.min(15, Math.floor(k)); return V.mix(P[j], P[j + 1], k - j); }), P = V.mix(q(A), q(B), b); P[1] += -.0026 * Math.sin(b * PI) * a + .0006 * Math.sin(b * PI * 5) * a; return { p: P }; });
  f.mat(col, .45, 0, .12, 4).ball([0, .004, 0], [.0125, .0095, .0110], { nu: 18, nv: 10 }); return f.build();
}

/* 羽片网格：s×t */
function featherMesh(ns, nt, attrs, pw = 1) { const p = [], ix = []; for (let i = 0; i <= ns; i++) for (let j = 0; j <= nt; j++) p.push(1 - Math.pow(1 - i / ns, pw), j / nt * 2 - 1); for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) { const a = i * (nt + 1) + j; ix.push(a, a + nt + 1, a + 1, a + 1, a + nt + 1, a + nt + 2); } return new Mesh(Object.assign({ 0: [new Float32Array(p), 2] }, attrs), new Uint16Array(ix)); }

function buildPlumage() {
  const r = rng(20261222), A = [], B = [], C = [], D = [], N = []; const white = srgb('#F6F3ED'), apri = srgb('#F6DEC6'), yel = srgb('#F2D092'), pink = srgb('#F6E8DD'), out = [];
  const add = (id, u, th, L, W, lift, col, ty, skew = 0, curl = 0, fl = 1, up = 0) => { const e = .004, a = loftPt(id, u - e, th), b = loftPt(id, u + e, th), c = loftPt(id, u, th - .05), d = loftPt(id, u, th + .05), pu = V.dist(a, b) / (2 * e) || 1, pt = Math.max(V.dist(c, d) / .1, .004); out.push([id, u, th, r(), L / pu, W / pt, L, lift, col[0], col[1], col[2], ty, skew, curl, fl, up]); };
  // 尺寸随部位变：头上绒短，胸前披针，腹背宽圆
  const dim = profile([[0, .060, .0165, .0050], [.12, .060, .0170, .0055], [.30, .058, .0165, .0055], [.46, .055, .0150, .0055], [.56, .050, .0110, .0055], [.64, .040, .0075, .0045], [.72, .029, .0054, .0034], [.80, .022, .0046, .0028], [.86, .018, .0042, .0025], [.90, .0135, .0036, .0018], [.96, .0100, .0030, .0012], [1, .0080, .0026, .0010]]);
  let u = .992, row = 0; while (u > .012) {
    const [L, W, lift] = dim(u), l = loftGet(0, u), cir = TAU * Math.sqrt((l.w * l.w + ((l.t + l.b) / 2) ** 2) / 2), n = Math.max(8, Math.ceil(cir / (W * 1.30))), st = L * .30 / 1.15;
    for (let i = 0; i < n; i++) {
      const th = ((i + (row & 1) * .5 + (r() - .5) * .5) / n) * TAU - PI / 2, uu = u + (r() - .5) * st * .8, s = Math.sin(th), c = Math.cos(th);
      // 面部裸皮：眼周到嘴角
      if (uu > .884) { const x = (uu - 1) * 1.14, y = (s > 0 ? l.t : l.b) * s; const lim = lerp(.030, .022, sstep(-.13, 0, x)) - sstep(-.060, 0.0, x) * .010; if (y < lim && x > -.108 + sstep(.0, .035, y) * .012 + (s < -.5 ? .0 : 0)) continue; }
      // 喉囊附着处不长羽
      if (uu > .80 && s < 0 && Math.abs(c) < Math.sin(lerp(.10, 1.12, sstep(0, 1, clamp((uu - .80) / .152)))) - .05) continue;
      const breast = sstep(.42, .56, uu) * (1 - sstep(.66, .80, uu)) * sstep(.1, -.8, s); let col = V.mix(white, pink, .35 + .35 * r()); col = V.mix(col, apri, breast * .55 * (.6 + .8 * r())); col = V.mix(col, yel, breast * sstep(.50, .56, uu) * (1 - sstep(.58, .64, uu)) * .5); col = V.mul(col, .94 + .08 * r());
      const nk = sstep(.50, .62, uu) * (1 - sstep(.78, .86, uu)); add(0, uu, th, L * (.85 + .35 * r()) * (1 + breast * .35), W * (.88 + .24 * r()) * (1 - breast * .25), lift * (.6 + .9 * r()), col, nk > .5 ? 5 : 0, (r() - .5) * .16, 0, lerp(.6, 1.3, sstep(.5, .7, uu)));
    }
    u -= st; row++;
  }
  // 肩羽：长披针，盖住翅根
  for (let k = 0; k < 7; k++) for (const s of [1, -1]) { const n = 12; for (let i = 0; i < n; i++) { const th = PI / 2 - s * lerp(8, 82, (i + (k & 1) * .5) / n) * RAD; add(0, .545 - k * .027 + (r() - .5) * .008, th, lerp(.080, .135, k / 6) * (.85 + .3 * r()), lerp(.0105, .0135, k / 6), .010 + .004 * r(), V.mul(V.mix(white, pink, .3 * r()), .96 + .05 * r()), 5, s * .05 * (r() - .3), 0, .8); } }
  // 枕冠：蓬乱的长羽
  for (let i = 0; i < 90; i++) { const a = (r() + r() - 1); add(0, .915 - r() * .060, PI / 2 + a * .80, (.045 + .060 * r()) * (1 - Math.abs(a) * .35), .0022 + .0014 * r(), .004, V.mul(V.mix(white, yel, .35), .97), 6, (r() - .5) * .3, .6, 2.4, .012 + .028 * r()); }
  // 腿上的"灯笼裤"
  for (const id of [1, 2]) { let v = .40, q = 0; while (v > .02) { const L = lerp(.044, .021, sstep(.15, .42, v)), W = lerp(.0125, .0060, sstep(.15, .42, v)), l = loftGet(id, v), cir = TAU * (l.w + l.t) / 2, n = Math.max(7, Math.ceil(cir / (W * 1.35))); for (let i = 0; i < n; i++) out.push(null), out.pop(), addLeg(id, v + (r() - .5) * .012, ((i + (q & 1) * .5 + (r() - .5) * .4) / n) * TAU, L * (.85 + .3 * r()), W, .004 * (.6 + r())); v -= L * .30 / .72; q++; } }
  function addLeg(id, uu, th, L, W, lift) { const e = .004, pu = V.dist(loftPt(id, uu - e, th), loftPt(id, uu + e, th)) / (2 * e) || 1, pt = Math.max(V.dist(loftPt(id, uu, th - .05), loftPt(id, uu, th + .05)) / .1, .004), c = V.mul(V.mix(white, pink, .3 + .3 * r()), .93 + .08 * r()); out.push([id, uu, th, r(), -L / pu, W / pt, L, lift, c[0], c[1], c[2], 0, (r() - .5) * .2, 0, .5, 0]); }
  // 打乱顺序，便于按比例减量
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t; }
  for (const o of out) { A.push(o[0], o[1], o[2], o[3]); B.push(o[4], o[5], o[6], o[7]); C.push(o[8], o[9], o[10], o[11]); D.push(o[12], o[13], o[14], o[15]); }
  BIRD.nBody = out.length; const at = { 1: [new Float32Array(A), 4, 1], 2: [new Float32Array(B), 4, 1], 3: [new Float32Array(C), 4, 1], 4: [new Float32Array(D), 4, 1] };
  BIRD.fBody = featherMesh(6, 2, at, 1.5);
}

/* —— 翅膀的羽毛清单（静态属性），根与朝向每帧填 —— */
const WL = [];
function buildWingList() {
  const r = rng(99), W = srgb('#F5F2EC'), P = srgb('#F5E7DC'), K = [.0115, .0105, .0105], G = srgb('#CFCBC6'); const c = (m = .3) => V.mul(V.mix(W, P, m * r()), .95 + .06 * r());
  const put = (g, k, ty, L, hw, col, o = {}) => WL.push(Object.assign({ g, k, ty, L, hw, col, sd: r(), sw: 0, em: 0, blk: 0, bend: .10, j: (r() - .5) }, o));
  for (let i = 0; i < 24; i++) { const k = i / 23; put('sec', k, 2, lerp(.262, .226, k), .0205, V.mix(K, [.12, .115, .11], sstep(18, 24, i) * .8), { blk: 1, i }); }
  for (let i = 0; i < 8; i++) { const k = i / 7; put('ter', k, 1, lerp(.236, .150, Math.pow(k, 1.3)), .0200, c(), { i }); }
  const PL_ = [.262, .285, .310, .338, .366, .395, .420, .436, .436, .408]; for (let i = 0; i < 10; i++) put('pri', i / 9, 3, PL_[i], lerp(.0205, .0190, i / 9), K, { blk: 1, i, em: sstep(4.5, 8, i), sw: lerp(-.02, .05, i / 9) });
  const rows = [['gsc', 32, .122, .0150, 1], ['msc', 36, .090, .0126, 1], ['ls1', 40, .068, .0108, 1], ['ls2', 44, .053, .0094, 1], ['ls3', 48, .041, .0082, 1], ['mrg', 56, .031, .0068, 1], ['mru', 40, .032, .0080, 1], ['guc', 28, .100, .0158, 1], ['muc', 28, .066, .0142, 1], ['ul1', 28, .052, .0128, 1], ['ul2', 28, .042, .0110, 1]];
  for (const [g, n, L, hw, ty] of rows) for (let i = 0; i < n; i++) put(g, i / (n - 1), ty, L * (.90 + .20 * r()), hw, c(), { i });
  for (let i = 0; i < 10; i++) { put('gpc', i / 9, 1, lerp(.110, .135, i / 9), .0120, c(.1), { i }); put('mpc', i / 9, 1, .066, .0115, c(.1), { i }); put('lpc', i / 9, 0, .044, .0105, c(.1), { i }); put('mpg', i / 9, 0, .030, .0085, c(.1), { i }); put('gup', i / 9, 1, .118, .0135, c(.1), { i }); put('mup', i / 9, 0, .060, .0115, c(.1), { i }); }
  for (let i = 0; i < 5; i++) put('alu', i / 4, 1, lerp(.060, .098, i / 4), .0098, i > 2 ? G : c(.1), { i });
}
const WN = () => WL.length * 2 + 22;
function buildWingMesh() {
  const n = WN(), big = WL.map((w, i) => i).filter(i => WL[i].ty >= 2 || WL[i].g === 'ter'), all = [];
  // 两套细分：飞羽细，覆羽粗。按实例排序，飞羽与尾羽在前
  BIRD.ord = []; for (const s of [0, 1]) for (const i of big) BIRD.ord.push([s, i]); for (let i = 0; i < 22; i++) BIRD.ord.push([2, i]); BIRD.nBig = BIRD.ord.length; for (const s of [0, 1]) for (let i = 0; i < WL.length; i++) if (!big.includes(i)) BIRD.ord.push([s, i]);
  const D = new Float32Array(n * 4), E = new Float32Array(n * 4), r = rng(5); BIRD.wA = new Float32Array(n * 4); BIRD.wB4 = new Float32Array(n * 4); BIRD.wC = new Float32Array(n * 4);
  BIRD.slot = [new Int32Array(WL.length), new Int32Array(WL.length), new Int32Array(22)];
  BIRD.ord.forEach(([s, i], k) => { BIRD.slot[s][i] = k; if (s < 2) { const w = WL[i]; D.set([w.ty * (s ? -1 : 1) || (s ? -1e-4 : 1e-4), w.sd, w.sw, w.em], k * 4); E.set([...w.col, w.blk], k * 4); } else { const c = V.mix(srgb('#F0ECE6'), srgb('#DAD5CF'), r()); D.set([4 * (i < 11 ? -1 : 1), r(), 0, 0], k * 4); E.set([...c, 0], k * 4); } });
  const sub = (o, m) => ({ 1: [BIRD.wA.subarray(o * 4, (o + m) * 4), 4, 2], 2: [BIRD.wB4.subarray(o * 4, (o + m) * 4), 4, 2], 3: [BIRD.wC.subarray(o * 4, (o + m) * 4), 4, 2], 4: [D.subarray(o * 4, (o + m) * 4), 4, 1], 5: [E.subarray(o * 4, (o + m) * 4), 4, 1] });
  BIRD.fBig = featherMesh(14, 4, sub(0, BIRD.nBig)); BIRD.fSml = featherMesh(8, 2, sub(BIRD.nBig, n - BIRD.nBig), 1.6); BIRD.nSml = n - BIRD.nBig;
}

/* —— 骨架求解：每帧写放样贴图、翼羽实例、喉囊网格 —— */
function solveBird(dt) {
  const A = BIRD.A, Mb = SC.Mb, T = POSE, sad = [-0.10, 0.60, 0];
  const Bs = M.chain(M.trans(sad[0], sad[1] + A.bob, sad[2] + (A.shift || 0)), M.rot([0, 1, 0], A.yaw), M.rot([1, 0, 0], A.roll), M.rot([0, 0, 1], A.pitch), M.trans(-sad[0], -sad[1], 0));
  const Mt = M.mul(Mb, Bs), hs = M.chain(M.trans(0, SC.y, SC.z || 0), M.rot([1, 0, 0], SC.lean * .25), M.trans(SC.pivX || 0, SC.pivY || 0, 0), M.rot([0, 0, 1], SC.pitch * .45), M.trans(-(SC.pivX || 0), -(SC.pivY || 0), 0));
  const mixP = i => { const a = T.cruise[i], b = T.tuck[i], c = T.fly[i]; return [lerp(lerp(a[0], b[0], A.tuck), c[0], A.fly), lerp(lerp(a[1], b[1], A.tuck), c[1], A.fly), 0]; };
  const hw = [0, 0, 0, 0, .10, .38, .66, .88, 1], P = []; for (let i = 0; i < 9; i++) { const p = mixP(i); if (i > 4) { p[0] += (A.reach || 0) * hw[i]; p[1] += (A.dip || 0) * hw[i]; } const q = M.pt(Mt, p); P.push(hw[i] ? V.mix(q, M.pt(hs, p), hw[i] * .85) : q); }
  // 头：稳定在空间里，和真鸟一样
  const [ly, lp, lr] = A.look; let Fh = V.norm([Math.cos(ly) * Math.cos(lp), Math.sin(lp), Math.sin(ly) * Math.cos(lp)]), Rh = V.norm([-Math.sin(ly), 0, Math.cos(ly)]), Uh = V.cross(Rh, Fh); if (lr) { Rh = V.rot(Rh, Fh, lr); Uh = V.rot(Uh, Fh, lr); }
  P[8] = V.add(P[8], V.mul(V.sub(Fh, [1, 0, 0]), .018)); P.push(V.mad(P[8], Fh, .098));
  const f = curve(P, SP_U), Rb = V.norm(M.dir(Mt, [0, 0, 1])), br = 1 + A.breathe * .012; let pv = f(0);
  for (let i = 0; i < NS; i++) {
    const u = i / (NS - 1), C = i ? pv : f(0), nx = f(Math.min(1, (i + 1) / (NS - 1))), pr = f(Math.max(0, (i - 1) / (NS - 1))); const Tn = V.norm(V.sub(nx, pr)), k = sstep(.50, .90, u), Rr = V.norm(V.mix(Rb, Rh, k)), U = V.norm(V.cross(Rr, Tn)), Rf = V.cross(Tn, U), [w, t, b] = PB(u), bd = 1 - sstep(.45, .6, u), q = lerp(1, br, bd);
    const flat = 1 + A.fly * .06 * bd; loftSet(0, i, C, U, Rf, w * q * flat, t * q, b * q * (1 - A.fly * .08 * bd)); pv = nx;
  }
  const Tb = V.norm(V.sub(loftGet(0, .42).C, loftGet(0, .22).C)), Ub = V.norm(V.cross(Rb, Tb)); BIRD.Tb = Tb; BIRD.Ub = Ub; BIRD.Rb = Rb;
  // 躯干遮蔽椭球
  { const c = V.mad(loftGet(0, .30).C, Ub, -.02), a = [.34, .150, .150]; App.bodyM = M.inv(M.chain(M.basis(Tb, Ub, Rb, c), M.scale(...a))); }
  BIRD.head = M.basis(Fh, Uh, Rh, P[9]); BIRD.Fh = Fh; BIRD.Uh = Uh; BIRD.Rh = Rh;

  // 腿：大腿藏在羽下，看得见的"反向膝盖"其实是踝
  BIRD.foot = [];
  for (let s = 0; s < 2; s++) {
    const sg = s ? -1 : 1, pd = SC.ped[s], pm = M.chain(Mb, M.trans(pd.p[0], pd.p[1], pd.p[2]), M.rot([0, 0, 1], pd.tilt)), F = M.pt(pm, [-.024, .0225, sg * .002]), off = [pd.p[0] - BK.bb[0], pd.p[1] - BK.bb[1]];
    const Kb = [.006 + off[0] * .22 + A.fly * .01, .578 + off[1] * .20 + A.fly * .02, sg * .082], K = V.mix(M.pt(Mb, Kb), M.pt(Mt, Kb), .6), back = M.dir(Mb, [-1, .05, sg * .10]), An = ik2(K, F, BONE.tib, BONE.tar, back), H = loftPt(0, .285, sg > 0 ? -.62 : PI + .62, -.075);
    const pts = [H, K, V.mix(K, An, .36), V.mix(K, An, .80), V.mix(K, An, .92), An, V.mix(An, F, .10), V.mix(An, F, .5), F], us = [0, .16, .27, .425, .475, .52, .565, .77, 1], g = curve(pts, us); let q = g(0); const Rl = V.norm(M.dir(Mb, [0, 0, 1]));
    for (let i = 0; i < NS; i++) { const u = i / (NS - 1), n2 = g(Math.min(1, (i + 1) / (NS - 1))), p0 = g(Math.max(0, (i - 1) / (NS - 1))), Tn = V.norm(V.sub(n2, p0)), U = V.norm(V.cross(Rl, Tn)), Rf = V.cross(Tn, U), [w, t, b] = PL(u); loftSet(1 + s, i, q, U, Rf, w, t, b); q = n2; }
    const tx = M.dir(pm, [1, 0, 0]), ty = M.dir(pm, [0, 1, 0]), yw = sg * .10, x2 = V.norm(V.add(V.mul(tx, Math.cos(yw)), V.mul(M.dir(pm, [0, 0, 1]), Math.sin(yw)))), z2 = V.cross(x2, ty); BIRD.foot.push(M.mul(M.basis(x2, ty, z2, F), M.scale(1, 1, sg)));
  }
  solveWings(A, Mt); solvePouch(A, dt);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, LOFT.tex.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NS, NLOFT * 3, gl.RGBA, gl.FLOAT, LOFT.d);
}

function solveWings(A, Mt) {
  const Rb = BIRD.Rb, Tb = BIRD.Tb, Ub = BIRD.Ub, op = A.open, eH = sstep(0, .72, op), eU = sstep(.10, .85, op), eM = sstep(.22, 1, op), fo = sstep(.15, 1, op), wa = BIRD.wA, wb = BIRD.wB4, wc = BIRD.wC;
  // 飞行时翅膀以水平身体轴为准
  const Ff = V.norm(V.mix(Tb, [Tb[0], Tb[1] * .4, Tb[2]], .7)), Uf = V.norm(V.cross(Rb, Ff));
  for (let s = 0; s < 2; s++) {
    const sd = s ? -1 : 1, O = V.mul(Rb, sd), S = V.mix(loftPt(0, .462, sd > 0 ? .30 : PI - .30, -.034), loftPt(0, .455, sd > 0 ? .86 : PI - .86, -.030), eH);
    // 骑行：翅腕搭在刹把握套上
    const W0 = M.pt(SC.Mf, [.486 - A.tuck * .004, .7845, sd * .1750]), pole = V.norm(V.add(V.mul(O, .42), V.add(V.mul(Ub, -.82), V.mul(Tb, -.46)))), E0 = ik2(S, W0, BONE.hum, BONE.uln, pole);
    const mid = V.mix(S, W0, .5), aw = V.sub(E0, mid), bh0 = V.norm(V.sub(E0, S)), bu0 = V.norm(V.sub(W0, E0)), th0 = V.orth(aw, bh0), tu0 = V.orth(aw, bu0), fr = (b, t) => Q.basis(b, t, V.cross(b, t));
    const cs = Math.cos(2.96), sn = Math.sin(2.96), bm0 = V.norm(V.add(V.mul(bu0, cs), V.mul(tu0, sn))), tm0 = V.norm(V.add(V.mul(bu0, -sn), V.mul(tu0, cs)));
    // 飞行：三段依次滞后，翼尖最晚
    const f1 = A.flap, f2 = A.flap * .82 + A.lag * .34, f3 = A.flap * .55 + A.lag * .95 - A.flapV * .10, dirF = (ph, sw) => { const c = Math.cos(ph); return V.norm(V.add(V.mul(V.add(V.mul(O, Math.cos(sw)), V.mul(Ff, Math.sin(sw))), c), V.mul(Uf, Math.sin(ph)))); };
    const fold = clamp(A.flapV * .5, 0, 1) * .30, bh1 = dirF(.12 + f1, -.10 - fold * .8), bu1 = dirF(.06 + f2, .30 + fold * .5), bm1 = dirF(-.02 + f3, -.20 - fold * 1.6), tr = (b, tw) => { const t = V.orth(V.neg(Ff), b); return V.norm(V.rot(t, b, -sd * tw)); };
    const tw = A.flapV * -.16 + A.brake * .30, qh = Q.slerp(fr(bh0, th0), fr(bh1, tr(bh1, tw * .4)), eH), qu = Q.slerp(fr(bu0, tu0), fr(bu1, tr(bu1, tw * .8)), eU), qm = Q.slerp(fr(bm0, tm0), fr(bm1, tr(bm1, tw * 1.2)), eM);
    const X = [1, 0, 0], Y = [0, 1, 0], bh = Q.rot(qh, X), th = Q.rot(qh, Y), bu = Q.rot(qu, X), tu = Q.rot(qu, Y), bm = Q.rot(qm, X), tm = Q.rot(qm, Y), nh = V.mul(V.cross(th, bh), sd), nu = V.mul(V.cross(tu, bu), sd), nm = V.mul(V.cross(tm, bm), sd);
    const E = V.mad(S, bh, BONE.hum), Wr = V.mad(E, bu, BONE.uln), H = V.mad(Wr, bm, BONE.man); if (!s) { BIRD.wr = Wr; }
    // 内翼参数 p: 0 肩 → 1 腕
    const pe = BONE.hum / (BONE.hum + BONE.uln), bone = p => { const a = p < pe ? V.mad(S, bh, p / pe * BONE.hum) : V.mad(E, bu, (p - pe) / (1 - pe) * BONE.uln); const w = .13, d = Math.abs(p - pe); if (d < w) { const c0 = V.mad(E, bh, -w / pe * BONE.hum), c1 = V.mad(E, bu, w / (1 - pe) * BONE.uln), t = (p - pe + w) / (2 * w); return V.mix(V.mix(c0, E, t), V.mix(E, c1, t), t); } return a; };
    const thick = p => PA(p < pe ? lerp(.10, .47, p / pe) : lerp(.47, .90, (p - pe) / (1 - pe)))[0], kf = p => sstep(pe - .20, pe + .20, p), nr = p => V.norm(V.mix(nh, nu, kf(p))), tt = p => V.norm(V.mix(th, tu, kf(p))), le = p => { const a = V.mix(S, Wr, p), b = bone(p); return V.mix(a, b, lerp(.42, .20, fo) + .55 * Math.pow(Math.abs(2 * p - 1), 5)); };
    // 翼肉放样：肩内一小段 → 上臂前臂（截面跨到前缘）→ 折回的手部
    const crd = p => V.dist(bone(p), le(p)), hgt = (p, q) => { const c = crd(p), r = thick(p); return r * 1.05 * Math.sqrt(Math.max(0, 1 - Math.pow((q - .5) * c / (c * .5 + r), 2))); };
    { const cen = u => { if (u < .08) return V.mad(S, bh, -.055 * (1 - u / .08)); if (u < .90) { const p = (u - .08) / .82; return V.mix(bone(p), le(p), .5); } return V.mad(Wr, bm, .085 * (u - .90) / .10); };
      for (let i = 0; i < NS; i++) { const u = i / (NS - 1), C = cen(u), Tn = V.norm(V.sub(cen(Math.min(1, u + .012)), cen(Math.max(0, u - .012)))), p = clamp((u - .08) / .82), k2 = sstep(.88, .97, u), nn = V.orth(V.mix(nr(p), nm, k2), Tn), c = u > .08 && u < .90 ? crd(p) : 0, r = u < .90 ? thick(p) : lerp(thick(1), .0055, (u - .90) / .10), dl = V.orth(V.mul(V.sub(le(p), bone(p)), -sd), nn), R0 = V.cross(Tn, nn), kr = sstep(.004, .022, c); loftSet(3 + s, i, C, nn, V.orth(V.mix(R0, dl, kr), nn), c * .5 + r * .55, r * .78, r * .60); } }
    // 羽向：骑行时顺着体侧向后垂，飞行时朝正后方微微扇开
    const Os = V.orth(V.sub(Wr, S), Ff), back = V.neg(Ff), dn = V.neg(Ub), dRide = p => V.norm(V.add(V.add(V.mul(Tb, -.95), V.mul(dn, lerp(-.02, -.10, p))), V.mul(O, lerp(-.16, -.26, p)))), dF = p => { const a = lerp(-.10, .16, p); return V.add(V.mul(back, Math.cos(a)), V.mul(Os, Math.sin(a))); };
    const dirI = (p, n) => V.orth(V.norm(V.mix(dRide(p), dF(p), fo)), n), ld = A.load * op;
    const setF = (w, i, root, d, n, L, hw, bend) => { const k = BIRD.slot[s][i] * 4; wa[k] = root[0]; wa[k + 1] = root[1]; wa[k + 2] = root[2]; wa[k + 3] = L; wb[k] = d[0]; wb[k + 1] = d[1]; wb[k + 2] = d[2]; wb[k + 3] = hw; wc[k] = n[0]; wc[k + 1] = n[1]; wc[k + 2] = n[2]; wc[k + 3] = bend; };
    const J = .035, dP1 = V.add(V.mul(bm, Math.cos(1.32)), V.mul(tm, Math.sin(1.32)));
    for (let i = 0; i < WL.length; i++) {
      const w = WL[i], k = w.k; let p, n, d, r0, L = w.L, hw = w.hw, bend;
      switch (w.g) {
        case 'sec': p = lerp(.985, pe + .02, k); n = nr(p); d = dirI(p, n); d = V.orth(V.mix(d, dP1, .62 * sstep(.62, 1, p) * eM), n); L *= 1 + .06 * sstep(.75, 1, p) * eM; r0 = V.add(bone(p), V.add(V.mul(tt(p), .004), V.mul(n, -.0065 + w.i * .00022))); bend = lerp(-.10, -.16 + ld * .55, fo); n = V.mad(n, V.cross(n, d), sd * -.13); break;
        case 'ter': p = lerp(pe - .01, .10, k); n = nr(p); d = dirI(p, n); r0 = V.add(bone(p), V.add(V.mul(tt(p), .004), V.mul(n, -.001 + w.i * .0005))); bend = lerp(-.12, -.12 + ld * .3, fo); n = V.mad(n, V.cross(n, d), sd * -.12); break;
        case 'pri': { const a = lerp(lerp(.26, .02, k), lerp(1.32, .10, Math.pow(k, .92)) - A.flapV * .05, eM); n = nm; d = V.add(V.mul(bm, Math.cos(a)), V.mul(tm, Math.sin(a))); r0 = V.add(V.mad(Wr, bm, BONE.man * lerp(.06, 1, k)), V.mul(nm, lerp(-.0100, -.0040, eM) - w.i * .0007)); bend = lerp(-.08, ld * lerp(.24, .64, k) - .06, eM); d = V.norm(V.mad(d, nm, -.03 * (1 - k) + ld * .10 * k * eM)); n = V.mad(n, V.cross(n, d), sd * -.10); break; }
        case 'gsc': case 'msc': case 'ls1': case 'ls2': case 'ls3': {
          const q = { gsc: [.0, .0010, -.06, .42], msc: [.16, .0026, -.10, .34], ls1: [.36, .0036, -.14, .26], ls2: [.58, .0040, -.20, .16], ls3: [.80, .0040, -.30, .02] }[w.g]; p = clamp(lerp(1.0, -.07, k) + w.j * J, -.1, 1); n = nr(p); d = dirI(p, n);
          const of = hgt(p, q[0]) + q[1] + (w.sd - .5) * .0010 + w.i * .00005; r0 = V.add(V.mix(bone(p), le(p), q[0]), V.add(V.mul(n, of), V.mul(d, -.004))); d = V.norm(V.mad(d, n, -of / L * q[3])); bend = q[2]; n = V.mad(n, V.cross(n, d), sd * -.07); break; }
        case 'mrg': case 'mru': { p = clamp(lerp(1.0, -.05, k) + w.j * J, -.1, 1); const o = w.g === 'mrg' ? 1 : -1, r = thick(p), c = crd(p), fw = c > .006 ? V.norm(V.sub(le(p), bone(p))) : V.neg(tt(p)), a = .30 + .16 * w.sd; n = nr(p); d = dirI(p, n); r0 = V.add(V.mix(bone(p), le(p), .5), V.add(V.mul(fw, (c * .5 + r * .62) * Math.cos(a)), V.mul(n, o * r * (o > 0 ? .80 : .62) * Math.sin(a) + o * .0012))); d = V.norm(V.mad(d, n, o * .24)); n = V.norm(V.mad(V.mul(n, o), fw, .5)); bend = -.42; break; }
        case 'guc': case 'muc': case 'ul1': case 'ul2': {
          const q = { guc: [.0, .0018, .05, .55], muc: [.18, .0030, .08, .45], ul1: [.46, .0032, .12, .35], ul2: [.76, .0028, .18, .26] }[w.g]; p = clamp(lerp(.99, -.04, k) + w.j * J, -.1, 1); n = V.neg(nr(p)); d = dirI(p, n); const of = hgt(p, q[0]) * .72 + q[1]; r0 = V.add(V.mix(bone(p), le(p), q[0]), V.mul(n, of)); d = V.norm(V.mad(d, n, -of / L * q[3])); bend = -q[2]; n = V.mad(n, V.cross(n, d), sd * .06); break; }
        case 'gpc': case 'mpc': case 'lpc': case 'mpg': case 'gup': case 'mup': {
          const q = { gpc: [.004, .0100, 0], mpc: [-.002, .0125, .10], lpc: [-.007, .0120, .22], mpg: [-.011, .0085, .30], gup: [.002, -.0120, 0], mup: [-.006, -.0125, .15] }[w.g], a = lerp(lerp(.26, .02, k), lerp(1.32, .10, Math.pow(k, .92)), eM) + q[2] * eM, o = q[1] < 0 ? -1 : 1; n = V.mul(nm, o); d = V.add(V.mul(bm, Math.cos(a)), V.mul(tm, Math.sin(a))); r0 = V.add(V.mad(Wr, bm, BONE.man * lerp(-.02, .97, k)), V.add(V.mul(tm, q[0]), V.mul(nm, q[1] - w.i * .0003 * o + (1 - eM) * .002))); bend = -.10; break; }
        case 'alu': { // 拇翼：骑行时像手指一样扣住握套
          const a0 = lerp(-.30, .42, k), g = V.norm(V.add(V.mul(M.dir(SC.Mf, [.42, -.86, 0]), Math.cos(a0)), V.add(V.mul(M.dir(SC.Mf, [.70, .42, 0]), Math.sin(a0) * .9), M.dir(SC.Mf, [0, 0, -sd * .34])))), fd = V.norm(V.add(V.mul(bm, .97), V.mul(tm, lerp(-.10, .12, k)))); d = V.norm(V.mix(g, fd, eM)); n = V.norm(V.mix(M.dir(SC.Mf, [.62, .40, sd * .62]), nm, eM)); r0 = V.add(V.add(Wr, V.mul(M.dir(SC.Mf, [.010 + .010 * k, .008 - .008 * k, sd * .010]), 1 - eM)), V.mul(V.add(V.mul(bm, .012 + .02 * k), V.mul(tm, -.012)), eM)); r0 = V.mad(r0, n, .006); bend = lerp(-1.25, -.10, eM); L *= lerp(.78, 1, eM); break; }
      }
      setF(w, i, r0, d, n, L, hw, bend);
    }
  }
  // 尾羽
  const l0 = loftGet(0, .03), l1 = loftGet(0, .10), bk = V.norm(V.sub(l0.C, l1.C)), Rr = l0.R, U = V.norm(V.cross(Rr, V.neg(bk))), drop = A.brake * .5 - A.fly * .06 + .10;
  for (let i = 0; i < 22; i++) { const x = (i - 10.5) / 10.5, a = x * lerp(.34, .86, A.tail), d0 = V.norm(V.add(V.mul(bk, Math.cos(a)), V.mul(Rr, Math.sin(a)))), d = V.norm(V.mad(d0, U, -drop * (1 - .3 * x * x))), root = V.add(V.mad(l0.C, bk, .012), V.add(V.mul(Rr, x * .026), V.mul(U, .010 - Math.abs(x) * .010 - Math.abs(i - 10.5) * .0007))), k = BIRD.slot[2][i] * 4, n = V.mad(U, Rr, x * .22 + (x > 0 ? .10 : -.10)); wa.set([root[0], root[1], root[2], .225 - .040 * x * x], k); wb.set([d[0], d[1], d[2], .0195], k); wc.set([n[0], n[1], n[2], -.10 + A.brake * .1], k); }
  const o = BIRD.nBig * 4; BIRD.fBig.update(1, wa.subarray(0, o)); BIRD.fBig.update(2, wb.subarray(0, o)); BIRD.fBig.update(3, wc.subarray(0, o)); BIRD.fSml.update(1, wa.subarray(o)); BIRD.fSml.update(2, wb.subarray(o)); BIRD.fSml.update(3, wc.subarray(o));
}

/* 血管：主干沿下颌走，一路往囊底分叉，越分越细。画在二维画布上再传进显卡 */
function veinTexture() {
  const W = 1024, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true }), r = rng(4711); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.lineCap = c.lineJoin = 'round'; c.globalCompositeOperation = 'lighten';
  const line = (P, w0, w1, a) => { for (const [k, al] of [[3.2, .16], [1.9, .38], [1, 1]]) for (let i = 1; i < P.length; i++) { const t = i / P.length, w = lerp(w0, w1, t) * k; const v = Math.round(255 * a * al * lerp(1, .8, t)); c.strokeStyle = `rgb(${v},${v},${v})`; c.lineWidth = w; c.beginPath(); c.moveTo(...P[i - 1]); c.lineTo(...P[i]); c.stroke(); } };
  const grow = (x, y, an, len, w, d, a) => { const P = [[x, y]], n = Math.max(5, Math.round(len / 9)); let ca = an, dr = (r() - .5) * .05; for (let i = 0; i < n; i++) { dr = dr * .86 + (r() - .5) * .16; ca += dr; ca = lerp(ca, an, .05); x += Math.cos(ca) * len / n; y += Math.sin(ca) * len / n; P.push([x, y]); if (d > 0 && i > 1 && r() < (d > 2 ? .13 : .10)) grow(x, y, ca + (r() < .5 ? -1 : 1) * (.45 + .55 * r()), len * (.34 + .34 * r()) * (1 - i / n * .5), lerp(w, w * .45, i / n) * .68, d - 1, a * .86); } line(P, w, w * .40, a); };
  for (const s of [0, 1]) { const Y = y => s ? H - y : y, sg = s ? -1 : 1; const P = []; for (let i = 0; i <= 60; i++) P.push([lerp(30, W * .97, i / 60), Y(34 + 10 * Math.sin(i * .35 + s * 2) + 6 * Math.sin(i * .9))]); line(P, 3.4, 1.4, .50); for (let i = 0; i < 19; i++) { const f = (i + r() * .8) / 19 * .92 + .05, q = P[Math.round(f * 60)]; grow(q[0], q[1], sg * (PI / 2 + (r() - .35) * .50), lerp(400, 190, f) * (.70 + .5 * r()), lerp(2.9, 1.7, f) * (.65 + .5 * r()), 4, .66); } }
  for (let i = 0; i < 150; i++) grow(r() * W, r() * H, r() * TAU, 26 + 50 * r(), .7, 1, .12 + .10 * r());
  const T = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T); gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, W, H); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (GLX.aniso) gl.texParameterf(gl.TEXTURE_2D, GLX.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, GLX.maxAniso)); return { t: T };
}

/* —— 喉囊：左右下颌支为边，底线垂下来，随头的动作晃 —— */
const PK = 56, PT = 22;
function buildPouch() {
  const uv = [], ix = []; for (let i = 0; i < PK; i++) for (let j = 0; j <= PT; j++) uv.push(i / (PK - 1), j / PT); for (let i = 0; i < PK - 1; i++) for (let j = 0; j < PT; j++) { const a = i * (PT + 1) + j; ix.push(a, a + 1, a + PT + 1, a + 1, a + PT + 2, a + PT + 1); }
  BIRD.pP = new Float32Array(PK * (PT + 1) * 3); BIRD.pN = new Float32Array(PK * (PT + 1) * 3); BIRD.pouch = new Mesh({ 0: [BIRD.pP, 3, 3], 1: [BIRD.pN, 3, 3], 2: [new Float32Array(uv), 2] }, new Uint16Array(ix));
  BIRD.kp = Array.from({ length: PK }, () => [0, 0, 0]); BIRD.kInit = false;
}
const DEP = profile([[0, .001], [.10, .012], [.22, .038], [.30, .058], [.38, .074], [.48, .078], [.60, .064], [.74, .040], [.88, .016], [.96, .004], [1, 0]]), DEPX = profile([[0, 0], [.10, .012], [.22, .050], [.30, .085], [.38, .115], [.48, .125], [.60, .104], [.74, .064], [.88, .024], [.96, .004], [1, 0]]);
function solvePouch(A, dt) {
  const Hm = BIRD.head, jm = M.mul(Hm, M.rotAt(JAW, [0, 0, 1], -A.jaw)), g = .30, F = BIRD.Fh, U = BIRD.Uh, wind = A.wind; const Ls = [], Rs = [], Ks = [];
  for (let i = 0; i < PK; i++) {
    const x = i / (PK - 1); let l, r, dn; const d = lerp(DEP(x)[0], DEPX(x)[0], clamp(A.fill));
    if (x < g) { const k = x / g, u = lerp(.812, .952, k), an = lerp(.08, 1.12, Math.pow(k, .55)), a = loftPt(0, u, -PI / 2 + an, .0010), b = loftPt(0, u, -PI / 2 - an, .0010); const jr = M.pt(jm, BIRD.rail(-(1 - (k)) * 1.0 + 0, 1)), jl = M.pt(jm, BIRD.rail(-(1 - k), -1)), m = sstep(.55, 1, k); r = V.mix(a, jr, m); l = V.mix(b, jl, m); const lg = loftGet(0, u); dn = V.norm(V.mix(V.neg(lg.U), V.norm(V.add(V.neg(U), V.mul(F, -.12))), k * k * .8)); }
    else { const k = (x - g) / (1 - g); r = M.pt(jm, BIRD.rail(k * .985, 1)); l = M.pt(jm, BIRD.rail(k * .985, -1)); dn = V.neg(U); }
    Ls.push(l); Rs.push(r); const c = V.mix(l, r, .5); Ks.push(V.mad(c, dn, d + .002));
  }
  { // 从颈前附着点兜到最深处：直线加一点下垂，始终外凸，再把接头抹圆
    const j = Math.round(.48 * (PK - 1)), A0 = Ks[2].slice(), B0 = Ks[j].slice(), dn = V.norm(V.add(V.neg(U), V.mul(F, .25))), sag = .010 + .040 * clamp(A.fill);
    for (let i = 3; i < j; i++) { const t = (i - 2) / (j - 2); Ks[i] = V.mad(V.mix(A0, B0, t), dn, sag * Math.sin(PI * t) * (1 - .35 * t)); }
    for (let k = 0; k < 10; k++) { let pr = Ks[j - 9]; for (let i = j - 8; i <= j + 10; i++) { const c = Ks[i]; Ks[i] = V.mix(c, V.mix(pr, Ks[i + 1], .5), .6); pr = c; } }
  }
  // 摆动只取两个低阶模态：整体晃，加一点前后不对称；隐式积分，帧率再低也不会发散
  const B = BIRD, T = Ks[Math.round(.44 * (PK - 1))], kp = B.kp; if (!B.kInit) { B.q1 = { p: T.slice(), v: [0, 0, 0] }; B.q2 = { p: T.slice(), v: [0, 0, 0] }; B.kInit = true; }
  const spr = (s, w, z, h) => { const q = 1 + 2 * z * w * h + w * w * h * h; for (let c = 0; c < 3; c++) { s.v[c] = (s.v[c] + h * w * w * (T[c] - s.p[c])) / q; s.p[c] += s.v[c] * h; } };
  if (dt > 0) { const n = Math.max(1, Math.ceil(dt / .006)), h = dt / n; for (let i = 0; i < n; i++) { spr(B.q1, 17, .20, h); spr(B.q2, 31, .24, h); } }
  const t = App.t, lim = (v, m) => { const l = V.len(v); return l > m ? V.mul(v, m / l) : v; }, side = B.Rh || [0, 0, 1];
  let q1 = lim(V.mul(V.sub(B.q1.p, T), .9), .040), q2 = lim(V.mul(V.sub(B.q2.p, T), .6), .014); const up = V.dot(q1, U); if (up > .016) q1 = V.mad(q1, U, .016 - up);
  q1 = V.mad(V.mad(V.mad(q1, F, -wind * .012), side, wind * wind * .0055 * Math.sin(t * 15)), U, -.0016 * wind * Math.sin(t * 19)); q1 = V.mad(q1, U, .0050 * A.flut * Math.sin(t * 46)); q2 = V.mad(V.mad(q2, side, wind * wind * .0040 * Math.sin(t * 23 + 1)), U, .0022 * A.flut * Math.sin(t * 46 + 1.6));
  for (let i = 0; i < PK; i++) { const s = Math.pow(i / (PK - 1), .85), e1 = Math.pow(Math.sin(PI * s), 1.3), e2 = Math.sin(TAU * s) * Math.sin(PI * s); kp[i] = V.mad(V.mad(Ks[i], q1, e1), q2, e2); }
  const P = BIRD.pP, N = BIRD.pN, st = (PT + 1) * 3;
  for (let i = 0; i < PK; i++) { const l = Ls[i], r = Rs[i], k = kp[i], c = V.mix(l, r, .5), hf = V.mul(V.sub(r, l), .5), dn = V.sub(k, c), dp = V.len(dn), wd = V.len(hf), bl = clamp((dp - wd * .8) / .06) * lerp(.30, .85, clamp(A.fill)); for (let j = 0; j <= PT; j++) { const a = j / PT * PI, ca = Math.cos(a), sa = Math.sin(a), e = Math.pow(sa, .78), w = -ca * (1 + bl * sa * (1.15 - .3 * sa)); const o = i * st + j * 3; for (let q = 0; q < 3; q++) P[o + q] = c[q] + hf[q] * w + dn[q] * e; } }
  for (let i = 0; i < PK; i++) for (let j = 0; j <= PT; j++) { const o = i * st + j * 3, i0 = Math.max(0, i - 1) * st + j * 3, i1 = Math.min(PK - 1, i + 1) * st + j * 3, j0 = i * st + Math.max(0, j - 1) * 3, j1 = i * st + Math.min(PT, j + 1) * 3; const ax = P[i1] - P[i0], ay = P[i1 + 1] - P[i0 + 1], az = P[i1 + 2] - P[i0 + 2], bx = P[j1] - P[j0], by = P[j1 + 1] - P[j0 + 1], bz = P[j1 + 2] - P[j0 + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; N[o] = -x / l; N[o + 1] = -y / l; N[o + 2] = -z / l; }
  BIRD.pouch.update(0, P); BIRD.pouch.update(1, N); BIRD.jm = jm;
}

/* —— 编译、构建、绘制 —— */
function initBird() {
  const B = BIRD; for (const [k, d] of [['', ''], ['R', 'NOSHADOW']]) { B['pLoft' + k] = new Prog('放样' + k, VS_LOFT, FS_LOFT, d); B['pBody' + k] = new Prog('体羽' + k, VS_BODYF, FS_FEATHER, d); B['pWing' + k] = new Prog('翼羽' + k, VS_WINGF, FS_FEATHER, d); B['pPou' + k] = new Prog('喉囊' + k, VS_POUCH, FS_POUCH, d); }
  B.pLoftS = new Prog('放样影', VS_LOFT, FS_SHADOW); B.pWingS = new Prog('翼羽影', VS_WINGF, FS_SHADOW); B.pPouS = new Prog('喉囊影', VS_POUCH, FS_SHADOW);
}
function buildBird() {
  LOFT.tex = texture(NS, NLOFT * 3, 'rgba32f', { near: true }); const b = [], ix = [], nu = 150, nt = 40; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nt; j++) b.push(i / nu, j / nt); for (let i = 0; i < nu; i++) for (let j = 0; j < nt; j++) { const a = i * (nt + 1) + j; ix.push(a, a + nt + 1, a + 1, a + 1, a + nt + 1, a + nt + 2); } BIRD.skin = new Mesh({ 0: [new Float32Array(b), 2] }, new Uint16Array(ix));
  BIRD.hd = buildHead(); BIRD.ft = buildFoot(); buildWingList(); buildWingMesh(); buildPouch(); BIRD.vein = veinTexture(); bikeMatrices(); solveBird(0); buildPlumage();
}
function drawBird(mode, LU) {
  const B = BIRD, A = B.A, sh = mode === 'shadow', sfx = mode === 'refl' ? 'R' : '', lod = mode === 'refl' ? .55 : 1, q = App.lod || 1;
  const fl = [A.wind * .010 + .0006, 0, A.ruffle, 1 / Math.sqrt(lod * q)], pl = sh ? B.pLoftS : B['pLoft' + sfx]; gl.disable(gl.CULL_FACE);
  pl.use(LU); pl.set({ tLoft: LOFT.tex, uSkin: [.76, .26, .080] }); for (let i = 0; i < NLOFT; i++) { pl.set({ uId: i, uR: i > 2 ? [.02, 1] : [0, 1] }); B.skin.draw(); }
  const pw = sh ? B.pWingS : B['pWing' + sfx]; pw.use(LU); pw.set({ uFl: [A.wind * .35 + .02, 0, A.ruffle, 1] }); B.fBig.draw(B.nBig); B.fSml.draw(B.nSml);
  if (!sh) { const pb = B['pBody' + sfx]; pb.use(LU); pb.set({ tLoft: LOFT.tex, uFl: fl }); B.fBody.draw(Math.floor(B.nBody * lod * q)); }
  const pp = sh ? B.pPouS : B['pPou' + sfx]; pp.use(LU); pp.set({ uFill: clamp(A.fill), tVein: B.vein }); B.pouch.draw();
  const ps = sh ? SC.pStdS : sfx ? SC.pStdR : SC.pStd; ps.use(LU); ps.set({ uM: B.head }); B.hd.up.draw(); B.hd.eye.draw(); ps.set({ uM: B.jm }); B.hd.lo.draw(); for (const m of B.foot) { ps.set({ uM: m }); B.ft.draw(); }
  if (!sh) for (const s of [1, -1]) { const c = [-.053, .0085, s * .0338], bl = clamp(Math.max(A.blink, 0)), up = lerp(lerp(.92, .50, A.squint), -.12, bl), lo = lerp(lerp(.80, .45, A.squint), .14, bl); ps.set({ uM: M.chain(B.head, M.trans(...c), M.rot([0, 0, 1], A.squint * -.22), M.rot([1, 0, 0], -s * up)) }); B.hd.lid.draw(); ps.set({ uM: M.chain(B.head, M.trans(...c), M.rot([1, 0, 0], s * lo), M.scale(1, -1, 1)) }); B.hd.lid.draw(); }
}
