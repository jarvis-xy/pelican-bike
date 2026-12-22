'use strict';
/* 主循环：昼夜、相机、各渲染通道 */
const canvas = document.getElementById('c');
const App = { flow: true, timeHold: 0, redraw: 0, t: 0, dt: 0.016, dist: 706, v: 4.2, hour: 18.05, scale: 1, dbg: {} };

const EXPO = profile([[-90, 3.4], [-16, 3.4], [-12, 3.8], [-9, 4.8], [-6, 5.4], [-4, 4.5], [-2, 2.9], [0, 1.75], [3, 1.12], [5, 0.95], [12, 0.66], [30, 0.50], [90, 0.44]]);

/* 时刻 → 日月位置、光色、曝光 */
function lighting(h) {
  const S = {}, dSet = V.norm([0.24, 0, -0.97]), noon = V.norm([-0.12, 0.86, 0.42]);
  const th = h >= 6 && h <= 18.4 ? (18.4 - h) / 12.4 * PI : h > 18.4 ? -(h - 18.4) / 11.6 * PI : PI + (6 - h) / 11.6 * PI;
  S.sunDir = V.norm(V.add(V.mul(dSet, Math.cos(th)), V.mul(noon, Math.sin(th))));
  const el = Math.asin(S.sunDir[1]) / RAD, nh = mod(h - 18.4, 24) / 11.6; // 夜的进度 0..1
  S.el = el; const ma = lerp(-2.16, -1.10, nh), me = (0.030 + 0.155 * Math.sin(clamp(nh) * PI)); S.moonDir = nh < 1 ? V.norm([Math.cos(ma) * Math.cos(me), Math.sin(me), Math.sin(ma) * Math.cos(me)]) : [0, -1, 0.01];
  S.night = sstep(-4, -13, el); const E = 20, Em = 0.34 * sstep(-2.5, -9, el) * sstep(0.0, 0.07, S.moonDir[1]);
  S.sunE = el > -14 ? E : 0; S.moonE = Em;
  const ts = Sky.cpuT(0.02, S.sunDir[1]), tm = Sky.cpuT(0.02, Math.max(0.01, S.moonDir[1])), cs = Sky.cpuT(3, S.sunDir[1]), cm = Sky.cpuT(3, Math.max(0.01, S.moonDir[1]));
  S.discT = ts; const mt = [0.62, 0.78, 1.0];
  S.key = el > -1.2 ? S.sunDir : S.moonDir; const lm = c => .3 * c[0] + .5 * c[1] + .2 * c[2], silver = [.62, .88, 1.36]; S.keyC = el > -1.2 ? V.mul(ts, E) : silver.map((x, i) => Em * 1.25 * lerp(lm(tm) * x, tm[i] * mt[i], .2));
  S.clS = V.mul(cs, E); S.clM = silver.map((x, i) => Em * lerp(lm(cm) * x, cm[i] * mt[i], .2));
  // 曝光：按太阳高度分段
  const ex = EXPO; S.expo = ex(el)[0];
  S.cover = 0.60; S.cirrus = 0.10; S.moonDisc = 0.52 * sstep(-2, -8, el) + 0.02; S.low = sstep(-9, -3, el) * sstep(6, -1, el);
  const g = V.mul([0.30, 0.25, 0.19], 0.10 * (E * Math.max(0, S.sunDir[1]) * 0.3 + 0.15 * sstep(-12, 6, el) + 0.004)); S.sandA = g;
  return S;
}

const SUN_L = 15; // 长焦下日面的亮度
const Cam = { eye: [1, 1, 5], tgt: [0.2, 0.8, 0], fov: 30, roll: 0 };
const R = { w: 0, h: 0 };

function sizeTargets() {
  const cw = canvas.clientWidth, ch = canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.max(2, Math.round(cw * dpr)), H = Math.max(2, Math.round(ch * dpr)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const w = Math.max(2, Math.round(W * App.scale)), h = Math.max(2, Math.round(H * App.scale)); if (R.w === w && R.h === h) return; allocTargets(w, h);
}
function allocTargets(w, h) {
  R.w = w; R.h = h;[R.ms, R.hdr, R.rms, R.refl].forEach(freeT);
  const sm = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), smp = sm && sm.length ? Math.min(4, sm[0]) : 0; R.ms = msTarget(w, h, smp); R.hdr = target(w, h, 'rgba16f');
  const rw = Math.max(2, Math.round(w * 0.6)), rh = Math.max(2, Math.round(h * 0.6)); R.rms = msTarget(rw, rh, smp); R.refl = target(rw, rh, 'rgba16f');
  Post.size(w, h);
}

function camera(asp) {
  const eye = Cam.eye, fov = Cam.fov * RAD, rl = Cam.roll || 0, Vw = M.look(eye, Cam.tgt, [Math.sin(rl) * .3, 1, 0]), Pj = M.persp(fov, asp, 0.08, 30000); return { eye, V: Vw, P: Pj, VP: M.mul(Pj, Vw), fov };
}

function draw(outW, outH, out) {
  const L = App.L = lighting(App.hour); const mw = App.mw || 0, sunny = App.discK === 'sun'; L.expo *= meter(L) * lerp(1, sunny ? .40 : .74, mw); if (sunny) L.moonDisc = SUN_L; else L.moonDisc *= lerp(1, 1.12, mw); const C = App.C = camera(R.w / R.h), t = App.t;
  const mir = M.mul(C.VP, M.scale(1, -1, 1));
  // 阴影相机
  const c = [0.05, 0.85 + (App.alt || 0), 0], k = L.key, sv = M.look(V.mad(c, k, 6), c, Math.abs(k[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0]), sr = 1.9, SVP = M.mul(M.ortho(-sr, sr, -sr, sr, 0.5, 40), sv);
  const base = { uVP: C.VP, uIVP: M.inv(C.VP), uMVP: mir, uSVP: SVP, uBodyM: App.bodyM || M.scale(1e-3, 1e-3, 1e-3), uEye: [...C.eye, 0], uSun: [...k, L.night], uSunC: [...L.keyC, App.sunR || .0052], uSunS: [...L.sunDir, L.sunE], uMoon: [...L.moonDir, L.moonE], uT: [t, App.dt, App.v, App.wind || 0], uScroll: [mod(App.dist, WRAP), 0, App.alt || 0, 0], uRes: [R.w, R.h, 1 / R.w, 1 / R.h], uSim: [Water.cx || 0, 0, SIM_L, 1 / SIM_N], uLamp: App.lamp || [0, 0, 0, 0], uLampD: App.lampD || [1, 0, 0, 0], uFogC: [L.moonDisc, L.glow || 1, 2 * Math.tan(C.fov / 2) / R.h, App.moonR || .0165] };
  frameSet(base);
  const SU = Sky.uniforms({ cl: [L.cover, L.cirrus, t * 0.006, 1], clS: L.clS, clM: L.clM, discT: L.discT }); App.SU = SU;
  Sky.update(Object.assign({ cl: SU.uCl, clS: L.clS, clM: L.clM, discT: L.discT, sandA: L.sandA }, L), App.force); App.force = false;
  const LU = Object.assign({ tPref: Sky.pref, tIrr: Sky.irr, tShad: R.sh, uExpo: L.expo }, SU);
  Water.caustics(L.el > 4 && Math.asin(clamp((C.eye[1] - Cam.tgt[1]) / V.dist(C.eye, Cam.tgt), -1, 1)) + C.fov / 2 > .21);
  App.eyeNow = C.eye; bikeMatrices(); App.passes.shadow(LU);
  // 倒影
  gl.colorMask(true, true, true, true); bindT(R.rms); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  { frameSet({ uVP: mir, uEye: [C.eye[0], -C.eye[1], C.eye[2], 1] }); gl.frontFace(gl.CW); App.passes.scene(LU, true); gl.frontFace(gl.CCW); }
  resolve(R.rms, R.refl); frameSet({ uVP: C.VP, uEye: [...C.eye, 0] });
  // 主画面
  bindT(R.ms); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  App.passes.scene(LU, false);
  const tf = Water.tf || 0, tx = Water.tfx || 0; Water.pG.use(Object.assign({ tGN: Water.gn, tWN: Water.wn, tRefl: R.refl, tTrk: Water.trk, tCau: Water.cau, uCau: Water.cOn, uTrk: [tx, mod(tf, TRK_N) + 0.5, 0, 0] }, LU)); fullscreen();
  gl.depthMask(false); Water.pB.use(LU); fullscreen(); gl.depthMask(true);
  App.passes.blend(LU, C);
  resolve(R.ms, R.hdr); Post.bloom(R.hdr);
  const n = L.night, dy = sstep(7, 24, L.el); Post.comp(R.hdr, out || null, outW || canvas.width, outH || canvas.height, { gam: lerp(1.16, 1.10, n) + .24 * dy, sat: lerp(1.24, 1.36, n) + .12 * dy, bloom: lerp(0.035, 0.05, n), vig: 0.42, lift: [0, 0, 0], gain: [1, 1, 1] });
}

/* 测光：太阳很低时，背着光拍要多给一点曝光 */
// 往下看时画面里没有亮天空，也多给一点
function meter(L) { const f = V.sub(Cam.tgt, Cam.eye), a = V.norm([f[0], 0, f[2]]), b = V.norm([L.sunDir[0], 0, L.sunDir[2]]), down = -V.norm(f)[1], k = (1 + L.low * .95 * sstep(.45, -.7, V.dot(a, b))) * (1 + sstep(.24, .56, down) * (.70 * L.low + .35 * L.night)); App.meter = App.meter === undefined ? k : damp(App.meter, k, 1.6, App.dt); return App.meter; }

/* 车灯：天一暗就亮 */
function lampStep(dt) { const el = App.L ? App.L.el : 10, on = sstep(1.5, -3.5, el); App.lampK = damp(App.lampK || 0, on, 2, dt); const p = M.pt(SC.Mf, BK.lamp), d = V.norm(M.dir(SC.Mf, [1, -.20, 0])); App.lamp = [p[0] + d[0] * .02, p[1], p[2], App.lampK * 52 / (App.L ? App.L.expo : 3)]; App.lampD = [...d, 0]; }

/* 掉帧就降分辨率、羽毛和水花；有些设备把刷新率锁在 30，降了也没用，那就放回去 */
const PERF = { q: [], lvl: 0, m0: 0, cool: 1.5, ups: 0, lock: false, budget: matchMedia('(pointer: coarse)').matches ? 1.5e6 : 4.2e6 };
const QLV = [[1, 1, 1], [.84, 1, 1], [.70, .85, .8], [.58, .70, .6], [.48, .55, .45], [.40, .42, .35]];
function applyQ() { const q = QLV[PERF.lvl], d = Math.min(window.devicePixelRatio || 1, 2), px = canvas.clientWidth * canvas.clientHeight * d * d; App.scale = Math.min(1, Math.sqrt(PERF.budget / Math.max(1, px))) * q[0]; App.lod = q[1]; App.fxq = q[2]; }
function perfStep(raw) {
  const P = PERF; if (P.lock || raw > .3) return; if (P.cool > 0) { P.cool -= raw; return; } P.q.push(raw * 1000); if (P.q.length < 45) return;
  const m = P.q.sort((a, b) => a - b)[22]; P.q.length = 0;
  if (m > 21 && P.lvl < QLV.length - 1) { if (P.ups) P.lock = true; if (!P.m0) P.m0 = m; if (P.lvl >= 2 && m > P.m0 * .93 && m < 36) { P.lvl = 0; P.lock = true; } else P.lvl++; P.cool = .8; P.good = 0; applyQ(); }
  else if (m < 17.6 && P.lvl > 0) { if ((P.good = (P.good || 0) + 1) > 10 && P.ups < 1) { P.ups++; P.lvl--; P.good = 0; P.cool = .8; applyQ(); } }
}

async function boot() {
  const nap = () => new Promise(r => setTimeout(r)), T = App.boot = [performance.now()], mark = () => T.push(Math.round(performance.now() - T[0]));
  if (!initGL(canvas)) return false; await nap();
  frameInit(); Sky.init(); Water.init(); Post.init(); initScene(); mark(); // 着色器交给驱动并行编译
  for (let i = 0; i < 900 && !PROGS.every(p => p.done()); i++) await new Promise(r => setTimeout(r, 16)); mark();
  for (const p of PROGS) { p.finish(); if (!GLX.par) await nap(); } Prog.cur = null; mark();
  // 阴影贴图
  R.sh = (() => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { t, fb, w: 2048, h: 2048 }; })();
  await nap(); Sky.build(); Water.build(); await nap(); buildScene(); mark(); await nap();
  App.force = true; applyQ(); sizeTargets(); tick(1 / 60); draw(); App.ready = true; mark(); let last = performance.now();
  const loop = now => {
    requestAnimationFrame(loop); const raw = Math.max(0, (now - last) / 1000), dt = Math.min(.05, raw); last = now; if (App.lost) return; uiStep(dt);
    if (App.pause) { if (App.redraw > 0) { App.redraw -= dt; sizeTargets(); cameraStep(dt, R.w / R.h); lampStep(dt); draw(); } return; }
    sizeTargets(); tick(dt * slowMo(raw)); draw(); perfStep(raw); App.fps = lerp(App.fps || 60, 1 / Math.max(raw, 1e-3), .05);
  };
  requestAnimationFrame(loop); return true;
}
function tick(dt) { App.dt = dt; App.t += dt; App.dist += App.v * dt; timeStep(dt); animate(dt); lampStep(dt); cameraStep(dt, R.w / R.h); audioStep(); Water.step(dt, App.dist, App.wheels); Water.track(App.dist, App.trk[0], App.trk[1]); }
