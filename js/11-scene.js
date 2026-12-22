'use strict';
/* 场景装配：把车、鸟、环境交给各通道绘制 */
const SC = { crankA: 0.6, wheelA: 0, steer: 0, lean: 0, pitch: 0, y: 0 };

function initScene() {
  SC.pStd = new Prog('实体', VS_STD, FS_STD); SC.pStdS = new Prog('实体阴影', VS_STD, FS_SHADOW); SC.pStdR = new Prog('实体倒影', VS_STD, FS_STD, 'NOSHADOW');
  SC.pSpoke = new Prog('辐条', VS_SPOKE, FS_SPOKE); SC.pSpokeR = new Prog('辐条倒影', VS_SPOKE, FS_SPOKE, 'NOSHADOW');
  SC.pChain = new Prog('链条', VS_STD, FS_CHAIN); SC.pChainR = new Prog('链条倒影', VS_STD, FS_CHAIN, 'NOSHADOW');
  initBird(); if (window.initWorldFx) initWorldFx(); if (window.initWorld) initWorld();
}
function buildScene() { SC.bike = buildBike(); buildBird(); if (window.buildFx) buildFx(); if (window.buildWorld) buildWorld(); }

/* 车身各部分的矩阵 */
function bikeMatrices() {
  const X = SC, B = BK, Mb = M.chain(M.trans(0, X.y, X.z || 0), M.rot([1, 0, 0], X.lean), M.trans(X.pivX || 0, X.pivY || 0, 0), M.rot([0, 0, 1], X.pitch), M.trans(-(X.pivX || 0), -(X.pivY || 0), 0));
  X.Mb = Mb; X.Mf = M.mul(Mb, M.rotAt(B.A0, B.u, X.steer)); X.MwF = M.mul(X.Mf, M.trans(...B.fa)); X.MwR = M.mul(Mb, M.trans(...B.ra)); X.Mc = M.chain(Mb, M.trans(...B.bb), M.rot([0, 0, 1], -X.crankA));
  X.ped = [1, -1].map(s => { const a = -X.crankA + (s > 0 ? 0 : PI), p = [B.bb[0] + B.crank * Math.cos(a), B.bb[1] + B.crank * Math.sin(a), s * B.zc], tilt = X.foot ? X.foot[s > 0 ? 0 : 1] : 0; return { p, tilt, m: M.chain(Mb, M.trans(...p), M.rot([0, 0, 1], tilt), M.scale(1, 1, s)) }; });
}

function drawBike(p, LU, mode) {
  const X = SC, b = X.bike, Z = M.rot([0, 0, 1], X.wheelA), blur = clamp(Math.abs(X.wheelW || 0) * 0.011, 0, 3);
  p.use(LU); p.set({ uM: X.Mb }); b.frame.draw(); p.set({ uM: X.Mf }); b.front.draw(); p.set({ uM: X.MwF }); b.wheel.draw(); p.set({ uM: X.MwR }); b.wheel.draw(); p.set({ uM: M.mul(X.MwR, Z) }); b.cog.draw();
  if (Math.abs(X.wheelW || 0) < 9) { p.set({ uM: M.mul(X.MwF, Z) }); b.valve.draw(); p.set({ uM: M.mul(X.MwR, M.rot([0, 0, 1], X.wheelA + 1.9)) }); b.valve.draw(); }
  p.set({ uM: X.Mc }); b.crank.draw(); for (const q of X.ped) { p.set({ uM: q.m }); b.pedal.draw(); }
  if (mode === 'shadow') { p.set({ uM: X.Mb }); b.chain.draw(); return; }
  const pc = mode === 'refl' ? X.pChainR : X.pChain; pc.use(LU); pc.set({ uM: X.Mb, uPhase: mod(X.crankA / TAU * BK.N1, 1000), uBlur: Math.abs(X.crankW || 0) / TAU * BK.N1 * 0.011 }); b.chain.draw();
}
function drawSpokes(LU, refl, eye) {
  const X = SC, p = refl ? X.pSpokeR : X.pSpoke; p.use(LU); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  for (const m of [X.MwR, X.MwF]) { const zd = M.dir(m, [0, 0, 1]), c = [m[12], m[13], m[14]], s = V.dot(zd, V.sub(eye, c)) > 0 ? 1 : -1; for (const k of [-s, s]) { p.set({ uM: m, uSide: k, uSpin: X.wheelA, uBlur: Math.abs(X.wheelW || 0) * 0.011 }); X.bike.spoke.draw(); } }
  gl.depthMask(true); gl.disable(gl.BLEND);
}

App.passes = {
  shadow(LU) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.sh.fb); gl.viewport(0, 0, 2048, 2048); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    const keep = FRAME.data.slice(0, 16); frameSet({ uVP: FRAME.data.slice(48, 64) }); drawBike(SC.pStdS, {}, 'shadow'); if (window.drawBird) drawBird('shadow', {}); if (window.drawWorld) drawWorld('shadow', {}); frameSet({ uVP: keep }); gl.disable(gl.POLYGON_OFFSET_FILL);
  },
  scene(LU, refl) {
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); const eye = App.eyeNow;
    drawBike(refl ? SC.pStdR : SC.pStd, LU, refl ? 'refl' : 'main'); if (window.drawBird) drawBird(refl ? 'refl' : 'main', LU); if (window.drawWorld) drawWorld(refl ? 'refl' : 'main', LU); if (refl) { drawSpokes(LU, true, eye); if (window.drawFx) drawFx(LU, true); }
  },
  blend(LU, C) { gl.enable(gl.DEPTH_TEST); drawSpokes(LU, false, C.eye); if (window.drawFx) drawFx(LU, false); }
};
