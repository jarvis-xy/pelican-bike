'use strict';
/* 镜头：一组机位，自动运镜时像摇臂一样在机位之间滑动；拖动画面就交给观众 */
const SHOTS = {
  side: { n: '侧面', az: 84, el: 2.4, d: 4.9, f: 30, t: [.22, .80, 0], drift: -7 },
  low: { n: '贴水', az: 116, el: .9, d: 4.3, f: 35, t: [.12, .66, 0], drift: -9 },
  front: { n: '正面', az: 20, el: 3.2, d: 5.6, f: 24, t: [.20, .84, 0], drift: 12 },
  head: { n: '头部', az: 66, el: 3.5, d: 2.05, f: 27, t: [.27, 1.17, 0], drift: 9 },
  feet: { n: '脚下', az: 104, el: 4.0, d: 2.2, f: 30, t: [.0, .34, 0], drift: -14 },
  far: { n: '远景', az: 92, el: 1.7, d: 26, f: 16, t: [1.4, 2.3, 0], drift: -3 },
  top: { n: '俯拍', az: 62, el: 33, d: 6.4, f: 31, t: [-.05, .50, 0], drift: 16 },
  chase: { n: '跟车', az: 160, el: 8, d: 5.4, f: 33, t: [.35, .85, 0], drift: 9 }
};
const SHOT_KEYS = Object.keys(SHOTS), MOON_R = .0165;
const CM = { auto: true, key: 'side', t: 0, len: 17, i: 0, cur: null, from: null, k: 1, dur: 3.2, vaz: 0, vel: 0, user: { az: 84, el: 2.4, d: 4.9, f: 30, t: [.22, .80, 0] }, lagX: 0, lagV: 4.3, ay: 0, plan: ['side', 'low', 'front', 'far', 'head', 'feet', 'top', 'chase'] };

function camPose(key, t) {
  // 长焦机位：镜头、鸟、月亮（或落日）排成一条线
  if (key === 'moon' || key === 'sun') { const d = key === 'sun' ? App.L.sunDir : App.L.moonDir; return { az: mod(Math.atan2(-d[2], -d[0]) / RAD, 360), el: -Math.asin(d[1]) / RAD, d: 12, f: 15.6, t: [.06, .90, 0], m: 1 }; }
  const s = SHOTS[key]; return { m: 0, az: s.az + s.drift * (t / 16 - .3), el: s.el, d: s.d * (1 - .05 * Math.sin(t * .12)), f: s.f, t: s.t.slice() };
}
function camGo(key, dur) { if (key === 'moon' || key === 'sun') CM.disc = key; CM.from = Object.assign({}, CM.cur, { t: CM.cur.t.slice() }); CM.key = key; CM.t = 0; CM.k = 0; CM.dur = dur || 3.2; }
/* 观众选机位 */
function camPick(key) { CM.fix = key !== 'auto'; if (key === 'auto') { CM.auto = true; CM.len = 0; CM.t = 99; return; } CM.auto = false; const p = camPose(key, 5); camGo(key, 1.6); CM.user = p; CM.vaz = CM.vel = 0; }
// 拖一下、滚一下就归观众；放手 20 秒，镜头自己接着走。从菜单里选定的机位不会被收回
function camTake() { CM.hand = 0; if (CM.auto || CM.k < 1) { CM.user = Object.assign({}, CM.cur, { t: CM.cur.t.slice() }); CM.auto = false; CM.k = 1; CM.from = null; window.uiCam && uiCam(); } }
/* 角度随手指走；松手后的惯性按“度每秒”算，和刷新率无关 */
function camDrag(dx, dy) { camTake(); const s = .28 * clamp(CM.user.f / 30, .45, 1.3); CM.user.az += dx * s; CM.user.el = clamp(CM.user.el + dy * s * .8, -8, 84); }
function camNudge(x, y) { camTake(); CM.vaz = clamp(CM.vaz + x, -120, 120); CM.vel = clamp(CM.vel + y, -60, 60); }
function camZoom(k) { camTake(); CM.user.d = clamp(CM.user.d * k, 1.35, 34); }

function camDirect(dt) {
  const m = Mo; CM.t += dt; let want = null;
  if (m.air && !CM.airCut && m.airT > .7 && App.L) { const L = App.L, k = L.el < -8 && L.moonDir[1] > .02 ? 'moon' : L.el > .2 && L.el < 8 ? 'sun' : ''; if (k) { CM.airCut = 3; CM.len = 11; const da = Math.abs(mod(camPose(k, 0).az - CM.cur.az + 180, 360) - 180); camGo(k, 2.4 + da / 60); return; } }
  if ((CM.key === 'moon' || CM.key === 'sun') && !m.air) { if (m.landT > 1.3) { CM.airCut = 0; CM.len = 9; camGo('low', 3.2); } return; }
  if (m.air && !CM.airCut && m.airT > .9) { CM.airCut = 1; want = ['side', 'front', 'low'].includes(CM.key) ? (Math.random() < .5 ? 'top' : 'front') : 'side'; if (CM.key === want) want = 'far'; CM.len = 7.5; }
  else if (m.air && CM.airCut === 1 && m.airT > 8) { CM.airCut = 2; want = 'side'; CM.len = 12; }
  else if (!m.air && m.want && !CM.sprintCut) { CM.sprintCut = 1; want = Math.random() < .6 ? 'side' : 'low'; CM.len = 20; if (CM.key === want) want = null; }
  else if (CM.t > CM.len && !(m.want && !m.air)) { CM.i = (CM.i + 1) % CM.plan.length; want = CM.plan[CM.i]; if (want === CM.key) { CM.i = (CM.i + 1) % CM.plan.length; want = CM.plan[CM.i]; } CM.len = want === 'far' ? 15 : 11 + 4 * Math.random(); }
  if (!m.air) CM.airCut = 0; if (!m.want) CM.sprintCut = 0; if (want) camGo(want, 3.6);
}

function cameraStep(dt, asp) {
  if (!CM.cur) CM.cur = camPose('side', 0); if (!CM.auto && !CM.fix && !CM.drag && !Mo.calm && (CM.hand += dt) > 20) { camPick('auto'); window.uiCam && uiCam(); }
  if (CM.auto && !Mo.calm) camDirect(dt); else if (!CM.auto) { CM.user.m = damp(CM.user.m || 0, 0, 1.1, dt); const u = CM.user;
    if (CM.drag) { if (CM.pa !== undefined && dt > 0) { const w = 1 - Math.exp(-dt * 22); CM.vaz = lerp(CM.vaz, clamp((u.az - CM.pa) / dt, -200, 200), w); CM.vel = lerp(CM.vel, clamp((u.el - CM.pe) / dt, -90, 90), w); } CM.pa = u.az; CM.pe = u.el; }
    else { CM.pa = undefined; u.az += CM.vaz * dt; u.el = clamp(u.el + CM.vel * dt, -8, 84); const e = Math.exp(-dt * 5); CM.vaz *= e; CM.vel *= e; } }
  let g = CM.auto ? camPose(CM.key, CM.t) : CM.user;
  if (CM.k < 1 && CM.from) { CM.k = Math.min(1, CM.k + dt / CM.dur); const k = CM.k, e = k * k * k * (k * (k * 6 - 15) + 10), a = CM.from; let da = g.az - a.az; da = mod(da + 180, 360) - 180; g = { az: a.az + da * e, el: lerp(a.el, g.el, e), d: Math.exp(lerp(Math.log(a.d), Math.log(g.d), e)), f: lerp(a.f, g.f, e), t: V.mix(a.t, g.t, e), m: lerp(a.m || 0, g.m || 0, e) }; }
  CM.cur = g; const mw = g.m || 0;
  // 加速时主体往前冲出一点；离地后镜头只跟上一半高度，仰着看它
  CM.lagV = damp(CM.lagV, Mo.v, 1.5, dt); CM.lagX = damp(CM.lagX, clamp((Mo.v - CM.lagV) * .10, -.35, .40), 3, dt); CM.ay = damp(CM.ay, App.alt || 0, 3.4, dt);
  const near = clamp(g.d / 5, .3, 1), rush = sstep(5, 14, Mo.v) * (Mo.air ? .45 : 1), q = App.t * (1.1 + rush), sh = (Mo.calm ? 0 : .0035 + .010 * rush) * near, ca = Math.cos(g.az * RAD), tight = lerp(1, lerp(.79, 1, ca * ca * sstep(0, .8, Mo.open)), 1 - sstep(.8, 1.32, asp)), ft = clamp(1.32 / asp * tight, 1, 2.7), fit = Math.max(1, 1.32 / asp), D = g.d * lerp(ft, 1, mw) * (1 + .10 * rush) + CM.ay * .55 * (1 - mw), a = g.az * RAD, e = g.el * RAD;
  const T = [g.t[0] - CM.lagX * near, g.t[1] + CM.ay, g.t[2] + Mo.z * .6]; const land = Math.exp(-Mo.landT * 5) * (Mo.air ? 0 : 1) * .018 * near;
  const eye = [T[0] + D * Math.cos(e) * Math.cos(a), g.t[1] + CM.ay * lerp(.42, 1, mw) + D * Math.sin(e), T[2] + D * Math.cos(e) * Math.sin(a)]; eye[0] += noise1(q * .9) * sh; eye[1] += noise1(q * 1.1 + 30) * sh + Math.sin(App.t * 60) * land; eye[2] += noise1(q + 60) * sh; eye[1] = Math.max(.07 + .01 * g.d, eye[1]);
  T[0] += noise1(q * 1.3 + 9) * sh * .7; T[1] += noise1(q * 1.2 + 77) * sh * .7; if (asp < .8) T[1] -= .10 * (D / 5) * (1 - asp);
  Cam.eye = eye; Cam.tgt = T; Cam.fov = Math.min(56, lerp(g.f * (1 + .07 * rush), 2 * Math.atan(Math.tan(g.f * RAD / 2) * ft) / RAD, mw)); App.mw = mw; App.discK = CM.disc; Cam.roll = noise1(q * .5 + 5) * .004 * rush; App.moonR = MOON_R * Math.pow(5.7, CM.disc === 'sun' ? 0 : mw); App.sunR = .0052 * Math.pow(18, CM.disc === 'sun' ? mw : 0);
}

/* 指针 → 鹈鹕该往哪儿看 */
function pointerLook(nx, ny) { const C = App.C; if (!C) return null; const iv = M.inv(C.VP), p = (z) => { const w = iv[3] * nx + iv[7] * ny + iv[11] * z + iv[15]; return [(iv[0] * nx + iv[4] * ny + iv[8] * z + iv[12]) / w, (iv[1] * nx + iv[5] * ny + iv[9] * z + iv[13]) / w, (iv[2] * nx + iv[6] * ny + iv[10] * z + iv[14]) / w]; }; const d = V.norm(V.sub(p(.9), C.eye)), H = M.pt(BIRD.head, [0, 0, 0]), t = Math.max(.6, V.dist(H, C.eye) - .9), q = V.sub(V.mad(C.eye, d, t), H), l = V.len(q) || 1; return [clamp(Math.atan2(q[2], q[0]) * .72, -1.15, 1.15), clamp(Math.asin(q[1] / l) * .7, -.6, .55)]; }

/* 时间自己往前走：日出日落慢，白天和深夜快一点 */
function timeStep(dt) { if (App.timeHold > 0) { App.timeHold -= dt; return; } if (Mo.calm || !App.flow) return; const h = App.hour, gold = Math.exp(-Math.pow((h - 18.2) / .8, 2)) + Math.exp(-Math.pow((h - 6) / .8, 2)); App.hour = mod(h + dt * lerp(.050, .0060, clamp(gold)), 24); }
