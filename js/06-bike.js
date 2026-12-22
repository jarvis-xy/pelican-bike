'use strict';
/* 自行车：按真实几何搭建。原点在五通正下方的地面，单位米。 */
const BK = (() => {
  const h = 72 * RAD, u = [-Math.cos(h), Math.sin(h), 0], n = [Math.sin(h), Math.cos(h), 0], R = 0.285, rake = 0.042;
  const bb = [0, 0.235, 0], ra = [-0.345, R, 0], fa = [0.535, R, 0], A0 = V.mad(fa, n, -rake), ax = t => V.mad(A0, u, t), sd = [-Math.cos(73 * RAD), Math.sin(73 * RAD), 0];
  return { R, rt: 0.0135, rake, u, n, bb, ra, fa, A0, ax, sd, crown: ax(0.312), htB: ax(0.326), htT: ax(0.440), stem: ax(0.505), clamp: V.add(ax(0.505), [0.070, 0.004, 0]), st: V.mad(bb, sd, 0.300), sad: [-0.118, 0.600, 0], crank: 0.085, zc: 0.088, zl: 0.038, N1: 44, N2: 14, pitch: 0.0085, r1: 44 * 0.0085 / TAU, r2: 14 * 0.0085 / TAU, ratio: 44 / 14 };
})();

const COL = {
  paint: srgb('#2FA79B'), paint2: srgb('#EFE9DA'), chrome: [0.80, 0.81, 0.82], alu: [0.78, 0.78, 0.79], steel: [0.56, 0.56, 0.57], dark: [0.035, 0.035, 0.038], honey: srgb('#9A5E30'), honeyD: srgb('#6E3F1E'), rubber: [0.022, 0.022, 0.024], tan: srgb('#C79A62'), brass: [0.90, 0.66, 0.30], copper: [0.86, 0.45, 0.28], cable: srgb('#D9C9A8')
};

const smooth = (pts, n = 40) => { const us = [0]; for (let i = 1; i < pts.length; i++) us.push(us[i - 1] + Math.sqrt(V.dist(pts[i], pts[i - 1]))); const f = curve(pts, us), L = us[us.length - 1]; return Array.from({ length: n + 1 }, (_, i) => f(L * i / n)); };
// 车把中线（右侧），鹈鹕的翅腕握在上面，动画也要用
const BAR = smooth([[0.409, 0.756, 0], [0.409, 0.756, 0.062], [0.409, 0.756, 0.128], [0.417, 0.756, 0.155], [0.440, 0.755, 0.170], [0.472, 0.750, 0.175], [0.499, 0.734, 0.176], [0.511, 0.706, 0.177], [0.503, 0.675, 0.179], [0.476, 0.655, 0.181], [0.432, 0.647, 0.183], [0.388, 0.644, 0.185]], 90);

function buildBike() {
  const P = () => { }, paint = m => m.mat(COL.paint, 0.38, 0.0, 1), cream = m => m.mat(COL.paint2, 0.4, 0, 1), chrome = m => m.mat(COL.chrome, 0.07, 1), alu = m => m.mat(COL.alu, 0.22, 1), steel = m => m.mat(COL.steel, 0.32, 1), lt = m => m.mat(COL.honey, 0.42, 0, 0.12, 2), rub = m => m.mat(COL.rubber, 0.55);
  const { bb, ra, fa, u, n, ax, sd, st } = BK, z = (p, k) => [p[0], p[1], p[2] + k];

  /* —— 车架 —— */
  const f = new MB(); const line = (a, b, k = 8) => Array.from({ length: k + 1 }, (_, i) => V.mix(a, b, i / k));
  const lug = (a, b, r, len, pt = 0.4) => { const d = V.norm(V.sub(b, a)); chrome(f).tube(line(a, V.mad(a, d, len), 6), t => r + 0.0017 * (t < 0.86 ? 1 : 1 - (t - 0.86) / 0.14 * 0.9), { seg: 22, open: true }); };
  const ttA = V.mad(st, sd, -0.012), ttB = V.mad(BK.htT, u, -0.020), dtA = V.add(bb, [0.004, 0.003, 0]), dtB = V.mad(BK.htB, u, 0.020);
  paint(f).tube(line(ttA, ttB), 0.0112, { seg: 22, open: true }).tube(line(dtA, dtB), 0.0136, { seg: 22, open: true }).tube(line(bb, V.mad(st, sd, 0.010)), 0.0126, { seg: 22 }).tube(line(V.mad(BK.htB, u, -0.004), V.mad(BK.htT, u, 0.004)), 0.0163, { seg: 26 });
  // 头管标与奶油色饰带
  cream(f).tube(line(V.mad(bb, sd, 0.150), V.mad(bb, sd, 0.215)), 0.01275, { seg: 22, open: true });
  for (const t of [0.142, 0.223]) f.tube(line(V.mad(bb, sd, t), V.mad(bb, sd, t + 0.0035), 2), 0.0128, { seg: 22, open: true });
  { const d = V.norm(V.sub(dtB, dtA)); for (const [a, b] of [[0.20, 0.36], [0.187, 0.191], [0.369, 0.373]]) f.tube(line(V.mad(dtA, d, a), V.mad(dtA, d, b), 6), 0.01375, { seg: 22, open: true }); }
  f.mat(COL.brass, 0.18, 1).ball(V.add(V.mix(BK.htB, BK.htT, 0.5), V.mul(n, 0.0158)), [0.0022, 0.016, 0.0095], { nu: 16, nv: 10 });
  lug(ttB, ttA, 0.0112, 0.040); lug(ttA, ttB, 0.0112, 0.034); lug(dtB, dtA, 0.0136, 0.046); lug(dtA, dtB, 0.0136, 0.040); lug(V.mad(st, sd, 0.012), bb, 0.0126, 0.036); lug(bb, st, 0.0126, 0.040);
  chrome(f).tube(line(V.mad(BK.htB, u, -0.005), V.mad(BK.htB, u, 0.034), 4), t => 0.0178, { seg: 26, open: true }).tube(line(V.mad(BK.htT, u, -0.034), V.mad(BK.htT, u, 0.005), 4), 0.0178, { seg: 26, open: true });
  // 五通、后叉
  paint(f).cyl(z(bb, -0.031), z(bb, 0.031), 0.0205, { seg: 30 }); alu(f).cyl(z(bb, 0.029), z(bb, 0.0345), 0.0215, { seg: 30 }).cyl(z(bb, -0.0345), z(bb, -0.029), 0.0215, { seg: 30 });
  for (const s of [1, -1]) {
    const cs = smooth([[-0.008, 0.236, s * 0.019], [-0.07, 0.2425, s * 0.0245], [-0.15, 0.256, s * 0.036], [-0.326, 0.2826, s * 0.0505]], 24), ss = smooth([[-0.083, 0.510, s * 0.0125], [-0.108, 0.4885, s * 0.0235], [-0.20, 0.408, s * 0.036], [-0.332, 0.2985, s * 0.0505]], 24);
    (s > 0 ? chrome(f) : paint(f)).tube(cs, t => [lerp(0.0100, 0.0062, t), lerp(0.0082, 0.0062, t)], { seg: 16, up: [0, 1, 0] }); paint(f).tube(ss, t => lerp(0.0066, 0.0050, t), { seg: 14 });
    chrome(f).tube(ss.slice(17), t => lerp(0.0060, 0.0056, t), { seg: 14 }); // 镀铬叉尾
    steel(f).box([-0.341, 0.2875, s * 0.0505], [0.034, 0.030, 0.005], 0.002);
    f.cyl([-0.345, 0.285, s * 0.052], [-0.345, 0.285, s * 0.060], 0.0082, { seg: 6 }).cyl([-0.345, 0.285, s * 0.060], [-0.345, 0.285, s * 0.066], 0.0042, { seg: 12 });
  }
  paint(f).cyl([-0.1105, 0.4885, -0.024], [-0.1105, 0.4885, 0.024], 0.0052).cyl([-0.066, 0.2425, -0.022], [-0.066, 0.2425, 0.022], 0.0052);
  // 座管与皮座
  chrome(f).tube(line(V.mad(bb, sd, 0.292), V.mad(bb, sd, 0.352)), 0.0104, { seg: 20 }).tube(line(V.mad(bb, sd, 0.300), V.mad(bb, sd, 0.313), 3), 0.0150, { seg: 22 }); steel(f).cyl([-0.108, 0.531, -0.016], [-0.108, 0.531, 0.016], 0.0036).box([-0.106, 0.5715, 0], [0.030, 0.014, 0.050], 0.004);
  {
    const [sx, sy] = BK.sad, w = profile([[0, 0.044], [0.03, 0.060], [0.08, 0.068], [0.16, 0.071], [0.32, 0.055], [0.5, 0.034], [0.68, 0.0215], [0.86, 0.0165], [0.94, 0.0145], [0.985, 0.0090], [1, 0.0006]]), y = profile([[0, -0.030], [0.02, -0.010], [0.06, 0.001], [0.12, 0.004], [0.3, -0.001], [0.55, -0.006], [0.8, -0.001], [0.94, 0.002], [0.985, -0.004], [1, -0.018]]), sk = profile([[0, 0.006], [0.03, 0.022], [0.12, 0.034], [0.45, 0.032], [0.7, 0.030], [0.93, 0.026], [1, 0.010]]);
    const S = (a, b) => { const p = (b * 2 - 1) * 108 * RAD, W = w(a)[0], c = Math.cos(p), s = Math.sin(p); return { p: [sx - 0.112 + a * 0.222, sy + y(a)[0] - sk(a)[0] * (1 - Math.sign(c) * Math.pow(Math.abs(c), 0.62)) * 0.72, W * Math.sign(s) * Math.pow(Math.abs(s), 0.82)] }; };
    lt(f).grid(40, 34, S, { flip: true });
    f.mat(COL.honeyD, 0.6, 0, 0, 2).grid(40, 34, (a, b) => { const q = S(a, b).p, r = S(a, 0.5).p; return { p: [lerp(q[0], sx, 0.015), q[1] - 0.0028, q[2] * 0.965] }; });
    f.mat(COL.copper, 0.22, 1); for (const a of [-0.9, -0.5, 0, 0.5, 0.9]) f.ball([sx - 0.1085 + Math.abs(a) * 0.006, sy - 0.0105 - Math.abs(a) * 0.005, a * 0.050], [0.0022, 0.0052, 0.0052], { nu: 12, nv: 8 }); for (const s of [1, -1]) f.ball([sx + 0.094, sy - 0.009, s * 0.0142], [0.0040, 0.0040, 0.002], { nu: 10, nv: 8 });
    chrome(f); for (const s of [1, -1]) f.tube(smooth([[sx + 0.100, sy - 0.018, s * 0.006], [sx + 0.062, sy - 0.033, s * 0.014], [sx + 0.012, sy - 0.0305, s * 0.022], [sx - 0.05, sy - 0.0295, s * 0.0225], [sx - 0.098, sy - 0.016, s * 0.036]], 20), 0.0034, { seg: 10 });
  }
  // 后刹
  const caliper = (m, c, dn, fw) => {
    const at = (a, b, q) => V.add(c, V.add(V.mul(dn, a), V.add(V.mul(fw, b), [0, 0, q])));
    alu(m).cyl(at(0, -0.012, 0), at(0, 0.016, 0), 0.0050, { seg: 12 }).cyl(at(0, 0.010, 0), at(0, 0.015, 0), 0.0085, { seg: 6 });
    for (const s of [1, -1]) { m.tube(smooth([at(-0.010, 0.006 + s * 0.002, -s * 0.017), at(-0.004, 0.006 + s * 0.002, 0), at(0.006, 0.006 + s * 0.002, s * 0.020), at(0.026, 0.006, s * 0.0275), at(0.046, 0.004, s * 0.0235)], 18), t => [0.0036, 0.0062 - 0.002 * t], { seg: 10 }); }
    rub(m); for (const s of [1, -1]) m.push(M.basis(fw, V.neg(dn), V.cross(fw, V.neg(dn)), at(0.047, 0.002, s * 0.0165))).box([0, 0, 0], [0.034, 0.0085, 0.0085], 0.002).pop();
  };
  { const bw = V.norm(V.sub([-0.083, 0.510, 0], [-0.332, 0.2985, 0])), dn = V.neg(bw), fw = [-dn[1], dn[0], 0]; caliper(f, [-0.1105, 0.4885, 0], dn, V.mul(fw, -1)); }
  // 后刹车线沿上管走
  { const d = V.norm(V.sub(ttA, ttB)), nn = [-d[1], d[0], 0], a = t => V.add(V.mad(ttB, d, t), [nn[0] * -0.0, 0.0145, 0]); f.mat(COL.cable, 0.4, 0, 0.3); f.tube(smooth([a(0.03), a(0.10), a(0.22), a(0.34), V.add(a(0.42), [0, 0.001, 0.004]), [-0.105, 0.545, 0.016], [-0.132, 0.520, 0.018], [-0.126, 0.498, 0.016]], 50), 0.0023, { seg: 8 }); chrome(f); for (const t of [0.06, 0.20, 0.34]) f.tube(line(V.mad(ttB, d, t), V.mad(ttB, d, t + 0.004), 1), 0.0128, { seg: 20 }).ball(a(t + 0.002), 0.0042, { nu: 10, nv: 8 }); }
  // 水壶架：里面插着一条鱼
  {
    const d = V.norm(V.sub(dtB, dtA)), up = [-d[1], d[0], 0], O = V.add(V.mad(dtA, d, 0.125), V.mul(up, 0.0455)), at = (t, a, b) => V.add(V.mad(O, d, t), V.add(V.mul(up, a), [0, 0, b])), r = 0.0275;
    chrome(f); const ring = (t, a0, a1, k = 26) => Array.from({ length: k + 1 }, (_, i) => { const a = lerp(a0, a1, i / k) * RAD; return at(t + 0.0, Math.cos(a) * r, Math.sin(a) * r); });
    f.tube(ring(0.004, 0, 360), 0.0019, { seg: 8, open: true }).tube(ring(0.098, 40, 320), 0.0019, { seg: 8 });
    for (const a of [40, 320, 150, 210]) { const c = Math.cos(a * RAD) * r, s = Math.sin(a * RAD) * r; f.tube(smooth([at(0.098, c, s), at(0.05, c * 1.02, s * 1.02), at(0.004, c, s), at(-0.004, c * 0.6, s * 0.6), at(-0.005, 0, 0)], 16), 0.0019, { seg: 8 }); }
    f.box(at(0.05, -0.030, 0), [0.012, 0.006, 0.012], 0.002);
    // 鱼：头朝下，尾巴翘在外面
    const F = profile([[0, 0.0015, 0.002], [0.04, 0.0085, 0.0075], [0.14, 0.0185, 0.0125], [0.30, 0.0240, 0.0145], [0.50, 0.0215, 0.0125], [0.70, 0.0130, 0.0075], [0.86, 0.0058, 0.0035], [0.93, 0.0062, 0.0022], [1, 0.0075, 0.0012]]), ln = 0.178, cx = t => at(0.002 + t * ln, 0.004 * Math.sin(t * 4), 0.003 * Math.sin(t * 5));
    f.mat([0.7, 0.74, 0.78], 0.30, 0.18, 0.7, 7).tube(Array.from({ length: 45 }, (_, i) => cx(i / 44)), t => F(t), { seg: 24, up, col: (t, a) => { const k = Math.cos(a), bl = srgb('#29475C'), be = srgb('#E8E4DA'), si = srgb('#A9B8BF'); const c = k > 0.1 ? V.mix(si, bl, sstep(0.1, 0.62, k)) : V.mix(si, be, sstep(0.0, -0.7, k)); return [...(t < 0.13 ? V.mix(c, srgb('#6B6A5E'), 0.35) : c), 0.18]; } });
    const T = at(0.180, 0.0, 0); f.mat(srgb('#4F6673'), 0.35, 0.2, 0.4); for (const s of [1, -1]) f.grid(8, 5, (a, b) => { const sp = lerp(0.004, 0.030, a) * (0.5 + 0.5 * b); return { p: V.add(T, V.add(V.mul(d, -0.004 + a * 0.034 - (1 - Math.abs(b - 0.0)) * a * 0.012), V.add(V.mul(up, s * sp * (0.35 + b * 0.65)), [0, 0, 0.0008 * Math.sin(b * 18)]))) }; });
    f.grid(10, 3, (a, b) => { const t = 0.36 + a * 0.24, c = cx(t); return { p: V.add(c, V.mul(up, F(t)[0] * 0.95 + b * 0.014 * Math.sin(Math.min(1, a * 1.6 + 0.2) * 2.2))) }; });
    f.mat([0.85, 0.80, 0.55], 0.1, 0, 1); for (const s of [1, -1]) f.ball(V.add(cx(0.095), V.add(V.mul(up, 0.004), [0, 0, s * 0.0098])), 0.0042, { nu: 12, nv: 8 }); f.mat([0.01, 0.01, 0.01], 0.05, 0, 1); for (const s of [1, -1]) f.ball(V.add(cx(0.095), V.add(V.mul(up, 0.004), [0, 0, s * 0.0118])), 0.0028, { nu: 10, nv: 8 });
  }

  /* —— 前叉、把立、车把 —— */
  const g = new MB();
  chrome(g).lathe([[0.0165, 0], [0.0205, 0.001], [0.0205, 0.006], [0.0185, 0.009], [0.0185, 0.012]], ax(0.311), u, { seg: 30 }).lathe([[0.0185, 0], [0.0205, 0.002], [0.0205, 0.008], [0.0170, 0.0115], [0.0150, 0.015], [0.0098, 0.016]], ax(0.444), u, { seg: 30 });
  g.tube(line(ax(0.452), ax(0.512), 6), 0.0096, { seg: 20 }); alu(g).tube(smooth([ax(0.497), V.add(ax(0.505), [0.014, 0.002, 0]), V.add(ax(0.505), [0.045, 0.004, 0]), BK.clamp], 16), t => [lerp(0.0125, 0.0105, t), lerp(0.0105, 0.0095, t)], { seg: 18 }).cyl(z(BK.clamp, -0.0195), z(BK.clamp, 0.0195), 0.0162, { seg: 26 }); steel(g).cyl(V.mad(ax(0.512), u, 0), V.mad(ax(0.512), u, 0.006), 0.0055, { seg: 6 });
  // 叉冠与叉腿，下半段镀铬
  chrome(g).tube(smooth([z(ax(0.303), -0.030), z(ax(0.310), -0.018), ax(0.312), z(ax(0.310), 0.018), z(ax(0.303), 0.030)], 16), t => [0.0125, 0.0115], { seg: 18, up: u });
  const leg = (s, a, b, k = 20) => Array.from({ length: k + 1 }, (_, i) => { const t = lerp(a, b, i / k), q = t < 0.19 ? BK.rake * Math.pow(1 - t / 0.19, 2.1) : 0; return V.add(V.mad(ax(t), n, q), [0, 0, s * lerp(0.0425, 0.0290, clamp(t / 0.305))]); });
  for (const s of [1, -1]) { const r = a => [lerp(0.0056, 0.0108, clamp(a / 0.26)), lerp(0.0050, 0.0076, clamp(a / 0.26))]; paint(g).tube(leg(s, 0.306, 0.150), t => r(lerp(0.306, 0.150, t)), { seg: 18, up: n }); chrome(g).tube(leg(s, 0.152, 0.004, 26), t => r(lerp(0.152, 0.004, t)).map(x => x + 0.0003), { seg: 18, up: n }); steel(g).box(V.add(fa, [0, 0, s * 0.0425]), [0.020, 0.024, 0.005], 0.002).cyl(z(fa, s * 0.044), z(fa, s * 0.0505), 0.0078, { seg: 6 }).cyl(z(fa, s * 0.050), z(fa, s * 0.056), 0.004, { seg: 12 }); }
  caliper(g, V.mad(ax(0.309), n, 0.0085), V.neg(u), n);
  // 把：中段抛光铝，其余蜂蜜色皮带缠绕
  const bar = BAR, k0 = bar.findIndex(p => p[2] > 0.052), mz = p => [p[0], p[1], -p[2]];
  alu(g).tube([...bar.slice(1, k0 + 2).reverse().map(mz), ...bar.slice(0, k0 + 2)], t => 0.0096, { seg: 18 });
  for (const m of [p => p, mz]) { g.mat(COL.honey, 0.55, 0, 0, 1).tube(bar.slice(k0).map(m), t => 0.0126 + 0.0006 * sstep(0.03, 0, t), { seg: 20, wrap: 82 }); const e = m(bar[bar.length - 1]), e1 = m(bar[bar.length - 3]); g.mat(COL.brass, 0.2, 1).lathe([[0.0126, 0], [0.0134, 0.002], [0.010, 0.0045], [0.0005, 0.0055]], e, V.norm(V.sub(e, e1)), { seg: 20, smooth: true }); }
  for (const s of [1, -1]) {
    // 刹把：橡胶握套 + 刹车柄 + 外露线弧
    g.mat(COL.honeyD, 0.6, 0, 0, 2).tube(smooth([[0.466, 0.7515, s * 0.1752], [0.482, 0.766, s * 0.1752], [0.500, 0.783, s * 0.1752], [0.5145, 0.7975, s * 0.1752], [0.522, 0.806, s * 0.1752]], 26), t => { const q = (0.0140 - 0.0022 * Math.sin(t * PI) + 0.001 * t) * (t > 0.8 ? Math.sqrt(Math.max(0.05, 1 - ((t - 0.8) / 0.205) ** 2)) : 1); return [q, q * 0.92]; }, { seg: 18 });
    chrome(g).tube(smooth([[0.512, 0.786, s * 0.1752], [0.531, 0.772, s * 0.1752], [0.540, 0.740, s * 0.1762], [0.537, 0.704, s * 0.1782], [0.543, 0.678, s * 0.1800]], 20), t => [0.0026, lerp(0.0062, 0.0050, t)], { seg: 12, up: [1, 0.3, 0] });
    g.mat(COL.cable, 0.4, 0, 0.3); g.tube(smooth(s < 0 ? [[0.516, 0.802, s * 0.1752], [0.512, 0.842, s * 0.160], [0.484, 0.874, s * 0.112], [0.446, 0.846, s * 0.058], [0.424, 0.775, s * 0.027], [0.409, 0.692, s * 0.0205], [0.4125, 0.626, s * 0.0195], [0.4185, 0.590, s * 0.0205]] : [[0.516, 0.802, s * 0.1752], [0.512, 0.846, s * 0.158], [0.476, 0.884, s * 0.104], [0.428, 0.858, s * 0.046], [0.392, 0.792, s * 0.020], [0.362, 0.722, s * 0.017], [0.336, 0.692, s * 0.008]], 44), 0.0023, { seg: 8 });
  }
  // 铜铃
  { const c = [0.409, 0.7685, 0.040]; steel(g).cyl([0.409, 0.7655, 0.040], [0.409, 0.775, 0.040], 0.006); g.mat(COL.brass, 0.12, 1).lathe([[0.0188, 0.0], [0.0192, 0.002], [0.0184, 0.0075], [0.0150, 0.0135], [0.0085, 0.0175], [0.0018, 0.0190], [0.0018, 0.0215], [0.0001, 0.0222]], [c[0], c[1] + 0.006, c[2]], [0, 1, 0], { seg: 30, smooth: true }); steel(g).tube([[0.424, 0.774, 0.028], [0.432, 0.779, 0.024], [0.438, 0.786, 0.021]], 0.0016, { seg: 8 }).ball([0.4385, 0.787, 0.0205], 0.0034, { nu: 10, nv: 8 }); }
  // 车灯
  const lc = V.add(ax(0.300), [0.050, 0.060, 0]); BK.lamp = V.add(lc, [0.040, 0.002, 0]);
  { const d = V.norm([1, 0.03, 0]); steel(g).tube(smooth([V.mad(ax(0.309), n, 0.016), V.add(lc, [-0.016, -0.034, 0]), V.add(lc, [0.002, -0.021, 0])], 10), 0.0035, { seg: 8 }); chrome(g).lathe([[0.0002, -0.022], [0.0075, -0.0205], [0.0160, -0.0130], [0.0225, 0.0], [0.0258, 0.018], [0.0272, 0.0245], [0.0272, 0.0285], [0.0248, 0.0290]], lc, d, { seg: 32, smooth: true }); g.mat([1, 0.93, 0.78], 0.06, 0, 1, 0, 1).lathe([[0.0250, 0.0285], [0.0190, 0.0318], [0.0100, 0.0335], [0.0001, 0.0340]], lc, d, { seg: 28, smooth: true }); }

  /* —— 车轮 —— */
  const w = new MB(), Rc = BK.R - BK.rt, tz = [0, 0, 1];
  { const tr = COL.rubber, tn = COL.tan, ks = [-180, -140, -118, -96, -76, -58, -52, -36, -18, 0, 18, 36, 52, 58, 76, 96, 118, 140, 180], ns = 96, b = w.v; w.mat(tr, 0.42, 0, 0, 5); for (let i = 0; i <= ns; i++) for (const k of ks) { const a = i / ns * TAU, p = k * RAD, rr = BK.rt * (Math.abs(k) < 40 ? 1.0 + 0.03 * Math.cos(p * 2) : 1), d = [Math.cos(a), Math.sin(a), 0], nn = V.add(V.mul(d, Math.cos(p)), [0, 0, Math.sin(p)]); w.vert(V.add(V.mul(d, Rc), V.mul(nn, rr)), nn, Math.abs(k) > 55 ? tn : tr); } const m = ks.length; for (let i = 0; i < ns; i++) for (let j = 0; j < m - 1; j++) { const q = b + i * m + j; w.i.push(q, q + m, q + 1, q + 1, q + m, q + m + 1); } }
  alu(w).lathe([[0.2620, -0.0098], [0.2625, -0.0112], [0.2590, -0.0118], [0.2500, -0.0108], [0.2462, -0.0070], [0.2450, 0], [0.2462, 0.0070], [0.2500, 0.0108], [0.2590, 0.0118], [0.2625, 0.0112], [0.2620, 0.0098]], [0, 0, 0], tz, { seg: 96, smooth: true });
  BK.flange = [[0.0215, 0.0335], [0.0215, 0.0290]];
  w.lathe([[0.0062, -0.048], [0.0062, -0.0360], [0.0240, -0.0348], [0.0240, -0.0318], [0.0110, -0.0300], [0.0088, -0.018], [0.0084, 0], [0.0088, 0.018], [0.0110, 0.0300], [0.0240, 0.0318], [0.0240, 0.0348], [0.0062, 0.0360], [0.0062, 0.048]], [0, 0, 0], tz, { seg: 30 });
  const vl = new MB(); chrome(vl).cyl([0, 0.246, 0], [0, 0.214, 0], 0.0026, { seg: 10 }).cyl([0, 0.226, 0], [0, 0.210, 0], 0.0036, { seg: 10 });

  /* —— 曲柄与牙盘 —— */
  const c = new MB(); const gear = (m, N, r, th, zz, ri) => { const K = N * 4, b = m.v, pr = [r - 0.0033, r + 0.0021, r + 0.0021, r - 0.0033], pa = [0.22, 0.42, 0.58, 0.78]; for (const s of [1, -1]) { const v0 = m.v; for (let i = 0; i <= K; i++) { const j = i % 4, a = (Math.floor(i / 4) + pa[j]) / N * TAU, d = [Math.cos(a), Math.sin(a), 0]; m.vert(V.add(V.mul(d, pr[j]), [0, 0, zz + s * th * (j === 1 || j === 2 ? 0.45 : 1)]), [0, 0, s]); m.vert(V.add(V.mul(d, ri), [0, 0, zz + s * th]), [0, 0, s]); } for (let i = 0; i < K; i++) { const q = v0 + i * 2; s > 0 ? m.i.push(q + 1, q, q + 2, q + 1, q + 2, q + 3) : m.i.push(q + 1, q + 2, q, q + 1, q + 3, q + 2); } } const e = m.v; for (let i = 0; i <= K; i++) { const j = i % 4, a = (Math.floor(i / 4) + pa[j]) / N * TAU, d = [Math.cos(a), Math.sin(a), 0]; for (const s of [1, -1]) m.vert(V.add(V.mul(d, pr[j]), [0, 0, zz + s * th * (j === 1 || j === 2 ? 0.45 : 1)]), d); } for (let i = 0; i < K; i++) { const q = e + i * 2; m.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } const g2 = m.v; for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, d = [Math.cos(a), Math.sin(a), 0]; for (const s of [1, -1]) m.vert(V.add(V.mul(d, ri), [0, 0, zz + s * th]), V.neg(d)); } for (let i = 0; i < 60; i++) { const q = g2 + i * 2; m.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } };
  alu(c); gear(c, BK.N1, BK.r1, 0.0014, BK.zl, 0.0475);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, d = [Math.cos(a), Math.sin(a), 0]; alu(c).tube([V.add(V.mul(d, 0.010), [0, 0, 0.0415]), V.add(V.mul(d, 0.030), [0, 0, 0.0415]), V.add(V.mul(d, 0.0495), [0, 0, 0.0400])], t => [0.0026, lerp(0.0085, 0.0050, t)], { seg: 12, up: tz }); steel(c).cyl(V.add(V.mul(d, 0.0480), [0, 0, 0.036]), V.add(V.mul(d, 0.0480), [0, 0, 0.0445]), 0.0036, { seg: 12 }); }
  steel(c).cyl([0, 0, -0.050], [0, 0, 0.050], 0.0070, { seg: 16 });
  for (const s of [1, -1]) { alu(c).tube([0, 0.12, 0.3, 0.6, 0.85, 1].map(t => [s * BK.crank * t, 0, s * lerp(0.0480, 0.0560, sstep(0, 0.9, t))]), t => [lerp(0.0062, 0.0050, t), t < 0.12 ? 0.0130 : lerp(0.0100, 0.0078, t)], { seg: 16, up: tz }).ball([0, 0, s * 0.048], [0.0142, 0.0142, 0.0064], { nu: 20, nv: 10 }).ball([s * BK.crank, 0, s * 0.056], [0.0098, 0.0098, 0.0054], { nu: 18, nv: 10 }); steel(c).cyl([0, 0, s * 0.052], [0, 0, s * 0.0560], 0.0062, { seg: 6 }).cyl([s * BK.crank, 0, s * 0.058], [s * BK.crank, 0, s * 0.0625], 0.0052, { seg: 6 }); }

  /* —— 脚踏（右侧，左侧镜像）：平台 + 嘴套 + 皮带 —— */
  const pd = new MB(); steel(pd).cyl([0, 0, -0.032], [0, 0, 0.040], 0.0060, { seg: 14 }); alu(pd);
  for (const x of [-0.029, 0.029]) { pd.box([x, 0, 0.004], [0.0032, 0.0150, 0.078], 0.0012); for (let i = 0; i < 9; i++) pd.box([x, 0.0085, -0.032 + i * 0.009], [0.0030, 0.0042, 0.0044], 0.001); } pd.box([0, 0, 0.043], [0.056, 0.0085, 0.0032], 0.001).box([0, 0, -0.034], [0.034, 0.0085, 0.0032], 0.001);
  chrome(pd); for (const s of [-1, 1]) pd.tube(smooth([[0.030, 0.002, 0.004 + s * 0.013], [0.066, 0.004, 0.004 + s * 0.014], [0.098, 0.014, 0.004 + s * 0.013], [0.1085, 0.034, 0.004 + s * 0.011], [0.094, 0.052, 0.004 + s * 0.009], [0.064, 0.060, 0.004 + s * 0.007]], 26), [0.0019, 0.0019], { seg: 8 }); pd.tube([[0.066, 0.0600, -0.007], [0.064, 0.0605, 0.004], [0.066, 0.0600, 0.015]], 0.0026, { seg: 8 });
  pd.mat(COL.honeyD, 0.5, 0, 0.1, 2).tube(smooth([[0.002, -0.0055, 0.050], [0.004, 0.012, 0.0545], [0.014, 0.036, 0.043], [0.022, 0.0505, 0.016], [0.022, 0.0505, -0.010], [0.014, 0.036, -0.036], [0.004, 0.012, -0.0455], [0.002, -0.0055, -0.041]], 36), t => [0.0013, 0.0058], { seg: 10, up: [0, 1, 0.01] }); steel(pd).box([0.0085, 0.026, 0.0515], [0.013, 0.012, 0.004], 0.0015);

  /* —— 链条：一条闭合带，花纹在着色器里按弧长生成 —— */
  const ch = new MB(); ch.mat([0.5, 0.5, 0.5], 0.3, 1, 0, 8);
  {
    const C1 = [bb[0], bb[1]], C2 = [ra[0], ra[1]], d = Math.hypot(C1[0] - C2[0], C1[1] - C2[1]), e = [(C1[0] - C2[0]) / d, (C1[1] - C2[1]) / d], m = [-e[1], e[0]], sb = (BK.r1 - BK.r2) / d, cb = Math.sqrt(1 - sb * sb), NU = [-sb * e[0] + cb * m[0], -sb * e[1] + cb * m[1]], NL = [-sb * e[0] - cb * m[0], -sb * e[1] - cb * m[1]], pts = []; const ang = q => Math.atan2(q[1], q[0]);
    const a = (C, r, N) => [C[0] + r * N[0], C[1] + r * N[1]]; const p0 = a(C2, BK.r2, NU), p1 = a(C1, BK.r1, NU), p2 = a(C1, BK.r1, NL), p3 = a(C2, BK.r2, NL);
    for (let i = 0; i < 50; i++) pts.push([lerp(p0[0], p1[0], i / 50), lerp(p0[1], p1[1], i / 50)]);
    let a0 = ang(NU), a1 = ang(NL); while (a1 > a0) a1 -= TAU; for (let i = 0; i < 44; i++) { const q = lerp(a0, a1, i / 44); pts.push([C1[0] + BK.r1 * Math.cos(q), C1[1] + BK.r1 * Math.sin(q)]); }
    for (let i = 0; i < 50; i++) { const t = i / 50; pts.push([lerp(p2[0], p3[0], t), lerp(p2[1], p3[1], t) - 0.009 * 4 * t * (1 - t)]); }
    a0 = ang(NL); a1 = ang(NU); while (a1 > a0) a1 -= TAU; for (let i = 0; i < 24; i++) { const q = lerp(a0, a1, i / 24); pts.push([C2[0] + BK.r2 * Math.cos(q), C2[1] + BK.r2 * Math.sin(q)]); }
    const N = pts.length, L = [0]; for (let i = 1; i <= N; i++) { const a = pts[i % N], b = pts[i - 1]; L.push(L[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); } const links = Math.round(L[N] / BK.pitch / 2) * 2, sc = links / L[N];
    const hw = 0.0031, hh = 0.0040; for (const [q0, q1, nn, face] of [[[hh, hw], [-hh, hw], [0, 0, 1], 0], [[-hh, -hw], [hh, -hw], [0, 0, -1], 0], [[hh, -hw], [hh, hw], 1, 1], [[-hh, hw], [-hh, -hw], -1, 1]]) { const b = ch.v; for (let i = 0; i <= N; i++) { const p = pts[i % N], pa = pts[(i + N - 1) % N], pb = pts[(i + 1) % N], tx = pb[0] - pa[0], ty = pb[1] - pa[1], l = Math.hypot(tx, ty), nx = -ty / l, ny = tx / l; for (const [k, q] of [[0, q0], [1, q1]]) ch.vert([p[0] + nx * q[0], p[1] + ny * q[0], BK.zl + q[1]], typeof nn === 'number' ? [nx * nn, ny * nn, 0] : nn, [(k * 1) ** 2, face, 0, L[i] * sc]); } for (let i = 0; i < N; i++) { const k = b + i * 2; ch.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  }
  // 飞轮
  const cg = new MB(); steel(cg); gear(cg, BK.N2, BK.r2, 0.0013, BK.zl, 0.0095); cg.cyl([0, 0, 0.034], [0, 0, 0.0365], 0.0135, { seg: 20 });

  const sp = { 0: [(() => { const a = []; for (let i = 0; i <= 96; i++) for (let j = 0; j < 6; j++) a.push(i / 96 * TAU, j / 5); return new Float32Array(a); })(), 2] }, si = []; for (let i = 0; i < 96; i++) for (let j = 0; j < 5; j++) { const q = i * 6 + j; si.push(q, q + 6, q + 1, q + 1, q + 6, q + 7); }
  return { frame: f.build(), front: g.build(), wheel: w.build(), valve: vl.build(), crank: c.build(), pedal: pd.build(), chain: ch.build(), cog: cg.build(), spoke: new Mesh(sp, new Uint32Array(si)), tris: (f.i.length + g.i.length + w.i.length * 2 + c.i.length + pd.i.length * 2) / 3 };
}

/* 辐条：每侧 16 根三交叉。用解析覆盖率直接积分运动模糊，任何转速下都不闪 */
const VS_SPOKE = `layout(location=0) in vec2 aP; uniform mat4 uM; uniform float uSide; out vec3 vW; out vec2 vQ; out vec3 vN;
void main(){ float r=mix(.0215,.2465,aP.y),z=uSide*mix(.0330,.0035,aP.y); vec4 w=uM*vec4(r*cos(aP.x),r*sin(aP.x),z,1.); vW=w.xyz; vQ=vec2(r*cos(aP.x),r*sin(aP.x)); vN=normalize(mat3(uM)*vec3(cos(aP.x)*.13,sin(aP.x)*.13,uSide)); gl_Position=uVP*w; }`;
const FS_SPOKE = `in vec3 vW,vN; in vec2 vQ; out vec4 o; uniform float uSpin,uBlur,uSide; uniform mat4 uM;` + G_LIGHT + `
float I(float x,float T,float w){ float k=floor(x/T+.5); float f=x-k*T; return k*2.*w+clamp(f,-w,w); }
void main(){ if(uEye.w>.5&&vW.y<0.)discard; float r=length(vQ),a=atan(vQ.y,vQ.x); const float d=.0208; float T=TAU/8.; float c=sqrt(max(r*r-d*d,1e-6)); float px=max(length(fwidth(vQ)),1e-5); vec3 col=vec3(0); float al=0.;
  vec3 Nz=normalize(vN); if(!gl_FrontFacing)Nz=-Nz; vec3 V=normalize(uEye.xyz-vW);
  for(int k=0;k<2;k++){ float s=k==0?1.:-1.; float ph=a-uSpin-s*(acos(clamp(d/r,-1.,1.))-1.4857)-(k==0?0.:T*.5)-(uSide>0.?0.:T*.25); float hw=.00095/c,B=max(uBlur,px*1.15/c); float x=mod(ph+T*.5,T)-T*.5; float cov=(I(x+B*.5,T,hw)-I(x-B*.5,T,hw))/B; cov=sat(cov);
    vec2 er=vQ/r,et=vec2(-er.y,er.x); vec2 dir=normalize(er*c/r+et*s*d/r); vec3 D=normalize(mat3(uM)*vec3(dir,0.)); float t=clamp(x/max(hw,B*.5),-1.,1.)*.9*(1.-sat(uBlur/T)); vec3 X=normalize(cross(D,Nz)); vec3 N=normalize(Nz*sqrt(1.-t*t)+X*t*s);
    vec3 L=uSun.xyz; float dl=dot(D,L),dv=dot(D,V); float sp=pow(max(sqrt(max(1.-dl*dl,0.))*sqrt(max(1.-dv*dv,0.))-dl*dv,0.),60.); vec3 cc=pref(reflect(-V,N),.3)*.62+irr(N)*.12+uSunC.rgb*sp*mix(.22,.05,sat(uBlur*14.))*shadow(vW,Nz,4.); col=col*(1.-cov)+cc*cov; al=al*(1.-cov)+cov; }
  if(al<.002)discard; o=enc(col/al,al); }`;

/* 链条片：侧面画"8"字形链板，顶面画滚子。同样按弧长积分做运动模糊 */
const G_CHAIN = `
float box(float x,float a,float b,float B){ return sat((min(x+B*.5,b)-max(x-B*.5,a))/B); }
void chainMat(vec4 vC,float phase,float blur,out vec3 alb,out float rough,out vec3 nl,out float ao,out float al){
  float s=vC.a-phase,v=vC.r*2.-1.; float px=max(fwidth(vC.a),1e-4),B=max(px,blur); float k=mod(s,2.),odd=step(1.,k); float f=fract(s)-.5; al=1.; nl=vec3(0); ao=1.;
  float sharp=1.-sat(B*1.4);
  if(vC.g<.25){ // 侧面：每节两端圆、中间收腰
    float w=mix(.62,.97,pow(abs(f)*2.,1.6)); float in_=smoothstep(w+px*1.5,w-px*1.5,abs(v)); float pin=length(vec2((abs(f)-.5)*2.12,v)); float pd=smoothstep(.40+px*2.,.40-px*2.,pin); vec3 pl=mix(vec3(.60,.59,.57),vec3(.40,.39,.38),odd); alb=mix(pl,mix(pl,vec3(.78,.76,.72),pd),sharp); al=mix(.86,in_,sharp); rough=mix(.30,.24,pd); nl=vec3(0.,v*.35,0.)*sharp; ao=mix(.8,mix(.72,1.,odd),sharp); }
  else { float e=smoothstep(.45,.62,abs(v)); float ro=smoothstep(.34,.20,abs(abs(f)-.5)); alb=mix(vec3(.05),vec3(.55),mix(.45,max(e,ro),sharp)); rough=.32; ao=mix(.6,max(e,ro),sharp); } }
`;
const FS_CHAIN = `in vec3 vW,vN,vO; in vec4 vC,vM; out vec4 o; uniform float uPhase,uBlur;` + G_LIGHT + G_CHAIN + `
void main(){ if(uEye.w>.5&&vW.y<0.)discard; vec3 alb,nl; float rough,ao,al; chainMat(vC,uPhase,uBlur,alb,rough,nl,ao,al); if(al<.35)discard; vec3 N=normalize(vN); if(!gl_FrontFacing)N=-N; N=normalize(N+vec3(0,1,0)*nl.y); vec3 V=normalize(uEye.xyz-vW); o=enc(surf(alb,1.,rough,0.,ao*bodyAO(vW,N),vW,N,V,shadow(vW,N,4.)),1.); }`;
