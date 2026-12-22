'use strict';
/* 动作：蹬踏 → 冲刺 → 张翅 → 离地 → 滑翔 → 落水。
   离地速度来自升力公式 v = sqrt(2mg / ρ S CL)：鸟 9 kg + 车 6 kg，翼面 0.858 m²，CL 取 1.6，得 13.23 m/s（47.6 km/h）。 */
const VLIFT = Math.sqrt(2 * 15 * 9.81 / (1.225 * 0.858 * 1.6)), VCRUISE = 4.3;

const Mo = {
  v: VCRUISE, eff: 0, hold: false, auto: true, autoT: 0, idle: 99, crankW: 5, wheelW: 15, h: 0, vy: 0, air: false, airT: 0, landT: 99, th: 0, thV: 0, open: 0, ph: 0, amp: 0, heat: 0, br: 0,
  look: [0, -0.16, 0], lookT: [0, -0.16, 0], next: 4, glance: 0, blinkT: 2, blink: 0, ruf: 0, z: 0, tuck: 0, fly: 0, brake: 0, jaw: 0, ptr: null, stroke: 0, beat: 0, tip: [0, 0], best: 0, calm: false, yawn: 0, ev: {},
  on(k, f) { (this.ev[k] = this.ev[k] || []).push(f); }, emit(k, x) { (this.ev[k] || []).forEach(f => f(x)); }
};

/* 俯仰角为 th 时，车架原点要抬多高轮子才刚好贴地 */
const groundY = th => { const s = Math.sin(th), c = Math.cos(th); return Math.max(0.05 + 0.345 * s - 0.05 * c, 0.05 - 0.535 * s - 0.05 * c); };

/* 没人操作时自己讲完整个故事：巡航 → 冲刺 → 起飞 → 滑翔 → 落地 */
function autopilot(dt) {
  const m = Mo; m.idle += dt; if (!m.auto || m.idle < 14 || m.calm) return false; m.autoT += dt;
  if (m.air) { m.autoT = 0; return m.airT < 5.2; }
  if (m.landT < 11) { m.autoT = 0; return false; }
  return m.autoT > 9;
}

/* 慢镜头：车轮砸进水里的那一下，还有从太阳、月亮前面飞过的时候 */
function slowMo(raw) { if (Mo.calm) return 1; const s = App.slowT = (App.slowT === undefined ? 99 : App.slowT) + raw, e = sstep(.05, .15, s) * (1 - sstep(.95, 2.0, s)); return (1 - .66 * e) * lerp(1, .60, App.mw || 0); }

function animate(dt) {
  const m = Mo, A = BIRD.A, X = SC, t = App.t; if (m.hold) { m.idle = 0; m.autoT = 0; }
  const want = m.hold || autopilot(dt); if (want && !m.want && !m.air) m.emit('sprint'); m.want = want; m.eff = damp(m.eff, want ? 1 : 0, want ? 2.4 : 2.8, dt); m.landT += dt;

  /* —— 速度与高度 —— */
  let pedal = false; const v0 = m.v;
  if (!m.air) {
    if (want) { m.v += 1.62 * (1 - Math.pow(m.v / 16.6, 2)) * m.eff * (1 + .22 * Math.cos(2 * X.crankA)) * dt; pedal = true; }
    else if (m.v > VCRUISE + .25) m.v -= (.34 + .0068 * m.v * m.v) * dt; else { m.v = damp(m.v, VCRUISE + .25 * noise1(t * .21), .9, dt); pedal = true; }
    if (m.v >= VLIFT && m.open > .82) { m.air = true; m.airT = 0; m.vy = .25; m.emit('takeoff'); }
  } else {
    m.airT += dt; const g = m.h; let vyT;
    if (want) { vyT = 1.25 * (1 - g / 5.2); m.v = damp(m.v, 14.4, .5, dt); }
    else { vyT = g > 1.3 ? -.62 : lerp(-.24, -.62, clamp(g / 1.3)); m.v = damp(m.v, g < 1.1 ? 10.2 : 12.6, .35, dt); }
    m.vy = damp(m.vy, vyT, want ? 1.7 : 1.3, dt); m.h += m.vy * dt; m.best = Math.max(m.best, m.h);
    if (m.h <= 0 && m.vy < 0) { const k = clamp(-m.vy / .6); m.h = 0; m.air = false; m.landT = 0; m.vy = 0; m.thV -= .5; App.slowT = 0; m.emit('land', k); }
  }
  App.v = m.v; App.dist += (m.v - v0) * dt * .5;

  /* —— 翅膀 —— */
  const near = sstep(10.6, 12.6, m.v), wantOpen = m.air ? 1 : want ? near : m.landT < .9 ? .85 : 0; m.open = damp(m.open, wantOpen, wantOpen > m.open ? 2.6 : 2.2, dt); if (m.open < .002) m.open = 0;
  const cruiseFlap = m.air && want && m.airT > 6 ? sstep(-.2, .5, Math.sin(m.airT * 1.05)) : 1, ampT = m.air ? (want ? lerp(.22, .60, cruiseFlap) : m.h < .9 ? .16 : .05) : want ? .60 * sstep(.55, 1, m.open) : 0, f = m.air && m.airT > 2.5 ? 1.75 : 2.25;
  m.amp = damp(m.amp, ampT, 2.4, dt); const ph0 = m.ph; if (m.amp > .02 || m.open > .4) m.ph += TAU * f * dt; if (Math.floor(m.ph / TAU) !== Math.floor(ph0 / TAU) && m.amp > .15) m.emit('flap', m.amp);
  const c = Math.cos(m.ph), s = Math.sin(m.ph), am = m.amp; A.open = m.open; const up = m.air ? .10 : .16; A.flap = up + am * (c - .12 * Math.cos(2 * m.ph)); A.lag = up + am * Math.cos(m.ph - .85); A.flapV = -s * am * 1.7; // c=1 在最高点，随后下扇
  const lift = Math.min(1.25, Math.pow(m.v / VLIFT, 2)) * m.open; A.load = damp(A.load, lift * (.55 + .55 * Math.max(0, s) * am * 1.8), 14, dt);

  /* —— 俯仰：起飞前轮先离地；在空中车挂在脚下像个摆 —— */
  const thT = m.air ? (want ? .07 : m.h < 1 ? .15 : .015) + clamp(m.vy, -1, 1) * .05 : want ? .13 * sstep(12.5, 13.2, m.v) * m.open : 0, kS = m.air ? 26 : 90, kD = m.air ? 3.2 : 15;
  m.thV += ((thT - m.th) * kS - m.thV * kD - (m.air ? s * am * 1.8 : 0)) * dt; m.th += m.thV * dt; if (!m.air && m.th < 0) { m.th = 0; m.thV = 0; }
  const heave = m.air ? -.045 * am * Math.cos(m.ph + .6) * sstep(0, .5, m.h) : 0; X.pitch = m.th; X.pivX = 0; X.pivY = .235; X.y = Math.max(0, m.h + heave) + groundY(m.th); App.alt = X.y;

  /* —— 车轮、曲柄 —— */
  m.wheelW = m.air ? m.wheelW * Math.exp(-dt * .12) : damp(m.wheelW, m.v / BK.R, 30, dt); X.wheelW = m.wheelW; X.wheelA = mod(X.wheelA - m.wheelW * dt, TAU * 100);
  const cwT = pedal ? m.wheelW / BK.ratio : 0; if (pedal) m.crankW = damp(m.crankW, cwT, 9, dt); else { const lvl = mod(X.crankA + PI * .5 - .25, PI) - PI * .5; m.crankW = damp(m.crankW, clamp(-lvl * 3, 0, 2.2), 5, dt); }
  X.crankW = m.crankW; const k0 = Math.floor(X.crankA / PI); X.crankA += m.crankW * dt; if (pedal && Math.floor(X.crankA / PI) !== k0) { m.stroke++; m.emit('stroke', m.stroke); } m.pedal = pedal;
  const ca = X.crankA, sc = Math.sin(ca), cc = Math.cos(ca), pw = clamp(m.crankW / 3) * (pedal ? 1 : .2), e = m.eff * (m.air ? 0 : 1);
  X.foot = [0, 1].map(i => { const a = ca + i * PI; return (-.06 - .17 * Math.sin(a - .5)) * pw - (m.air ? .28 : 0) * m.fly; });

  /* —— 身体 —— */
  m.tuck = damp(m.tuck, m.air ? 0 : sstep(5.2, 11, m.v) * (.35 + .65 * m.eff) * (1 - .75 * m.open), 2.6, dt); m.fly = damp(m.fly, m.air ? 1 : .22 * m.open, 2.8, dt); m.brake = damp(m.brake, m.air && !want && m.h < 1.1 ? 1 : m.landT < .8 ? .7 : 0, 3.2, dt);
  A.tuck = m.tuck; A.fly = m.fly; A.brake = m.brake; A.tail = clamp(.14 + .62 * m.open + .3 * m.brake + .05 * noise1(t * 1.3));
  A.bob = (-.0035 * Math.cos(2 * ca + .4) * (.5 + 1.6 * e)) * pw + m.open * (m.air ? .012 : .02 * lift); A.roll = sc * (.016 + .060 * e) * pw + noise1(t * .5) * .012 + (m.air ? noise1(t * .33 + 9) * .07 : 0); A.yaw = cc * (.010 + .030 * e) * pw; A.pitch = -.012 * Math.sin(2 * ca) * pw * (1 + e) - (m.air ? A.flapV * .035 : 0); A.shift = sc * (.004 + .010 * e) * pw;
  X.lean = damp(X.lean, (-sc * .050 * e) * pw + noise1(t * .27 + 3) * .018 + (m.air ? noise1(t * .33 + 9.1) * .11 : 0), 12, dt); m.z = damp(m.z, noise1(t * .13 + 40) * (m.air ? .5 : .16), .8, dt); X.z = m.z; X.steer = damp(X.steer, m.air ? noise1(t * .9) * .10 : noise1(t * .8 + 20) * .035 - X.lean * .55 * clamp(4 / m.v), 9, dt);

  /* —— 呼吸、体温：冲刺后张嘴，喉囊快速抖动散热（鹈鹕真这么干） —— */
  m.heat = clamp(m.heat + (want && !m.air ? .16 : m.air && want ? .05 : -.045) * dt); m.br += (1.5 + 5.5 * m.heat) * dt; A.breathe = Math.sin(m.br) * (.5 + m.heat * 1.3);
  const pant = sstep(.30, .75, m.heat); m.jaw = damp(m.jaw, pant * (.075 + .03 * Math.sin(m.br)) + (want && !m.air ? .035 * m.eff : 0) + m.yawn, 7, dt); m.yawn = Math.max(0, m.yawn - dt * .10); A.jaw = m.jaw; A.flut = damp(A.flut, pant * (want ? .35 : 1), 3, dt);
  const rush = sstep(7, 14, m.v); A.fill = damp(A.fill, .10 + .20 * pant + rush * .42 * clamp(m.jaw * 14) + .04 * Math.sin(m.br), 3, dt); A.wind = lerp(.10, 1, sstep(1.5, 14, m.v)); App.wind = .25 + .5 * rush;

  /* —— 眼神：大多看路，偶尔瞥一眼镜头或指针 —— */
  m.next -= dt; if (m.next < 0) { if (m.glance > 0) { m.glance = 0; m.next = 3.5 + 5 * Math.random(); m.lookT = [0, -.16, 0]; } else { m.glance = 1; m.next = 1.5 + 1.6 * Math.random(); const r = Math.random(); m.lookT = r < .62 ? null : [(Math.random() - .5) * 1.1, -.12 + (Math.random() - .5) * .3, (Math.random() - .5) * .25]; } }
  let L = m.lookT; if (!L) { const P = M.pt(BIRD.head, [0, 0, 0]), E = App.eyeNow || [0, 1, 5], d = V.norm(V.sub(E, P)), ya = Math.atan2(d[2], d[0]); L = [clamp(ya * .62, -1.05, 1.05), clamp(Math.asin(d[1]) * .5 - .08, -.5, .35), clamp(ya * .10, -.14, .14)]; }
  if (m.ptr && !m.glance) L = [L[0] + m.ptr[0] * .42, L[1] + m.ptr[1] * .22, L[2] - m.ptr[0] * .07]; if (want || (m.air && m.h < 1.2 && !want)) L = V.mix(L, [0, m.air ? -.30 : -.20, 0], .85 * clamp(m.eff + (m.air ? 1 : 0)));
  const kl = m.glance ? 6.5 : 4; for (let i = 0; i < 3; i++) m.look[i] = damp(m.look[i], L[i], kl, dt); const shk = m.ruf > 0 ? Math.sin(t * 62) * .30 * m.ruf : 0; A.look = [m.look[0] + shk + noise1(t * 1.7) * .012, m.look[1] + noise1(t * 1.3 + 7) * .010 + (m.air ? A.flapV * .012 : 0), m.look[2] + shk * .9];
  m.blinkT -= dt; if (m.blinkT < 0) { m.blink = 1; m.blinkT = Math.random() < .2 ? .22 : 1.8 + 4.2 * Math.random(); } m.blink = Math.max(0, m.blink - dt / .17); A.blink = Math.sin(clamp(m.blink) * PI); A.squint = .08 + .38 * rush + .25 * pant * .3;
  // 落水之后抖一抖
  if (m.landT > 1.7 && m.landT - dt <= 1.7) { m.ruf = 1; m.emit('shake'); } m.ruf = Math.max(0, m.ruf - dt / .95); A.ruffle = damp(A.ruffle, m.ruf > 0 ? .75 : .02 + .05 * rush, 8, dt); if (m.ruf > 0) { A.roll += Math.sin(t * 55) * .035 * m.ruf; A.yaw += Math.sin(t * 55 + 1) * .03 * m.ruf; }
  A.reach = lerp(0, .02, m.eff) + .004 * Math.sin(2 * ca) * e; A.dip = -.006 * Math.cos(2 * ca) * e;

  bikeMatrices(); solveBird(dt);

  /* —— 与水面的接触 —— */
  const gnd = !m.air, wa = clamp(m.v / 7) * .5 + .05, fr = gnd && m.th < .02 ? 1 : 0, rr = gnd ? 1 : 0, zf = m.z, land = Math.exp(-m.landT * 3.2) * (gnd ? 1 : 0);
  App.wheels = [[.535, zf, fr * (wa + land * .8), fr * clamp(.10 + m.v * .035 + land)], [-.345, zf, rr * (wa + land * 1.2), rr * clamp(.12 + m.v * .04 + land)]]; App.trk = [[.535, zf, fr], [-.345, zf, rr]];
  worldStep(dt); fxStep(dt);
}
window.animate = animate;
