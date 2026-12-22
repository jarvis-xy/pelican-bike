'use strict';
/* 声音：全部现场合成。风、轮胎破水、飞轮棘爪、翅膀、落水；
   每蹬半圈响一个音，所以曲子的速度就是踏频，离地停脚时曲子也停下，只剩风和飞轮 */
const AU = { on: false, ac: null, chord: 0, chordT: 0, stepN: 0, pad: null, tk: 0 };

function audioInit() {
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return false; const ac = AU.ac = new C(), sr = ac.sampleRate;
  const G = AU.G = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }, F = AU.F = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const cp = ac.createDynamicsCompressor(); cp.threshold.value = -15; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .22; // 末级软削波：再热闹也不会爆音
  const sh = ac.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; cv[i] = Math.tanh(x * 2) * .93; } sh.curve = cv; sh.oversample = '2x'; sh.connect(ac.destination); cp.connect(G(.50, sh)); AU.end = sh; AU.out = G(0, cp);
  // 混响：三秒渐暗的噪声尾巴
  const L = Math.floor(sr * 3.4), ir = ac.createBuffer(2, L, sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const t = i / sr, k = Math.exp(-t * 1.5) * .8 + .04; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = t < .016 ? 0 : lp * Math.exp(-t * 1.75) * (1 - Math.exp(-(t - .016) * 70)); } } const rv = ac.createConvolver(); rv.buffer = ir; rv.connect(G(1.15, AU.out)); AU.send = G(1, rv);
  // 噪声循环：尾巴和开头交叉淡化，听不出接缝
  const loopOf = (sec, gen) => { const n = Math.floor(sr * sec), x = Math.floor(sr * .25), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), t = new Float32Array(n + x); for (let i = 0; i < n + x; i++) t[i] = gen(); for (let i = 0; i < n; i++) d[i] = i < x ? t[i] * Math.sqrt(i / x) + t[n + i] * Math.sqrt(1 - i / x) : t[i]; return b; };
  const p = [0, 0, 0, 0, 0, 0], pink = () => { const w = Math.random() * 2 - 1; p[0] = .99765 * p[0] + w * .0990460; p[1] = .96300 * p[1] + w * .2965164; p[2] = .57000 * p[2] + w * 1.0526913; return (p[0] + p[1] + p[2] + w * .1848) * .20; };
  AU.pink = loopOf(5.3, pink); AU.white = loopOf(3.1, () => (Math.random() * 2 - 1) * .5);
  const src = (buf, to) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(to); s.start(0, Math.random() * buf.duration); return s; };
  AU.gWind = G(0, AU.out); AU.fWind = F('bandpass', 380, .55, AU.gWind); src(AU.pink, AU.fWind); AU.gAir = G(0, AU.out); AU.fAir = F('highpass', 2100, .4, AU.gAir); src(AU.pink, AU.fAir);
  AU.gTyre = G(0, AU.out); AU.fTyre = F('bandpass', 3000, .45, AU.gTyre); src(AU.white, AU.fTyre); AU.gSlosh = G(0, AU.out); src(AU.pink, F('bandpass', 720, .8, AU.gSlosh));
  // 飞轮：一圈 18 个棘爪，转速决定播放速度
  const n = Math.floor(sr * .5), tb = ac.createBuffer(1, n, sr), d = tb.getChannelData(0); for (let k = 0; k < 18; k++) { const o = Math.floor((k + (Math.random() - .5) * .05) / 18 * n), am = .7 + .3 * Math.random(); for (let i = 0; i < sr * .006; i++) { const t = i / sr; d[(o + i + n) % n] += am * (Math.sin(TAU * 4100 * t) * .5 + (Math.random() * 2 - 1) * .6) * Math.exp(-t * 950); } } AU.gTick = G(0, AU.out); AU.tick = src(tb, F('highpass', 1700, .5, AU.gTick));
  Mo.on('stroke', noteStroke); Mo.on('flap', a => whoosh(a)); Mo.on('takeoff', padOn); Mo.on('land', k => { splash(k); padOff(); if (AU.on) { pluck(73.42, .5, 0, 2.2); pluck(146.83, .4, 0, 1.8); } }); Mo.on('nose', k => splash(k * .3)); Mo.on('shake', shakeSnd);
  return true;
}
const live = () => AU.on && AU.ac && AU.ac.state === 'running' && !App.pause;

/* 拨片琴：基音加两个很快衰减的泛音 */
function pluck(f, vel, pan, dec = 1.25) {
  const ac = AU.ac, t = ac.currentTime + .004, o = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; if (p) { p.pan.value = pan; o.connect(p); p.connect(AU.out); p.connect(AU.send); } else { o.connect(AU.out); o.connect(AU.send); } o.gain.value = .30;
  for (const [r, a, d] of [[1, 1, dec], [2.004, .22, dec * .45], [3.01, .13, .20], [6.27, .05, .06]]) { const s = ac.createOscillator(), g = ac.createGain(); s.frequency.value = f * r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * vel, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, t + d + .02); s.connect(g); g.connect(o); s.start(t); s.stop(t + d + .05); }
}
const PENTA = [0, 2, 4, 7, 9], penta = i => 293.66 * Math.pow(2, Math.floor(i / 5) + PENTA[mod(i, 5)] / 12);
const ARPS = [[0, 2, 3, 5, 7, 5, 3, 2], [-1, 0, 2, 4, 5, 4, 2, 0], [-2, 0, 1, 3, 5, 3, 1, 0], [-1, 1, 3, 4, 6, 4, 3, 1]], ROOTS = [0, -1, -2, 1];
function noteStroke() {
  if (!live()) return; const k = AU.stepN++ % 8, now = AU.ac.currentTime; if (k === 0 && now - AU.chordT > 4.2) { AU.chord = (AU.chord + 1) % 4; AU.chordT = now; bass(ROOTS[AU.chord]); }
  const e = Mo.eff, i = ARPS[AU.chord][k]; if (k % 2 && Math.random() < .10) return; pluck(penta(i), (k === 0 ? .85 : k % 2 ? .48 : .62) * (1 + .25 * e), (k % 2 ? .28 : -.28)); if (e > .55 && k % 2 === 0) pluck(penta(i + 5), .26 * e, .1, .7); if (k === 4 && Math.random() < .5) setTimeout(() => live() && pluck(penta(i + 5 + (Math.random() < .5 ? 1 : 0)), .26, .35, 1.6), 190);
}
function bass(i) { const ac = AU.ac, t = ac.currentTime, f = penta(i) / 4, lp = AU.F('lowpass', 420, .3, AU.out); lp.connect(AU.send); for (const [r, a] of [[1, .15], [2, .075], [3, .035]]) { const s = ac.createOscillator(), g = ac.createGain(); s.type = 'triangle'; s.frequency.value = f * r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .9); g.gain.setTargetAtTime(0, t + 2.6, 1.3); s.connect(g); g.connect(lp); s.start(t); s.stop(t + 9); } }

/* 离地：和弦慢慢打开，一直铺到落水 */
function padOn() {
  if (!live()) return; padOff(); const ac = AU.ac, t = ac.currentTime, g = AU.G(0, AU.out), lp = AU.F('lowpass', 260, .5, g); g.connect(AU.send); g.gain.setTargetAtTime(.072, t, 1.1); lp.frequency.setTargetAtTime(2100, t + .1, 1.9); const os = [];
  for (const [i, a, dt] of [[-10, 1, 0], [-7, .8, 3], [-5, .7, -4], [-3, .6, 5], [0, .55, -3], [2, .5, 4], [6, .42, -5], [8, .30, 6]]) for (const q of [-1, 1]) { const s = ac.createOscillator(), v = ac.createGain(); s.type = i < -4 ? 'triangle' : 'sawtooth'; s.frequency.value = penta(i); s.detune.value = dt + q * 5; v.gain.value = a * (i < -4 ? .55 : .20); s.connect(v); v.connect(lp); s.start(t + Math.max(0, (i + 10) * .07)); os.push(s); } AU.pad = { g, os };
}
function padOff() { const p = AU.pad; if (!p) return; AU.pad = null; const t = AU.ac.currentTime; p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, .8); p.os.forEach(s => s.stop(t + 5)); }

function burst(buf, dur, chain) { const ac = AU.ac, s = ac.createBufferSource(); s.buffer = buf; s.loop = true; chain(s, ac.currentTime); s.start(ac.currentTime, Math.random() * buf.duration); s.stop(ac.currentTime + dur); }
function whoosh(a) { if (!live()) return; burst(AU.pink, .6, (s, t) => { const g = AU.G(0, AU.out), f = AU.F('lowpass', 170, .8, g); g.connect(AU.send); f.frequency.setValueAtTime(170, t); f.frequency.linearRampToValueAtTime(760, t + .12); f.frequency.exponentialRampToValueAtTime(150, t + .5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.85 * Math.min(1, a * 1.8), t + .10); g.gain.exponentialRampToValueAtTime(1e-3, t + .55); s.connect(f); }); }
function splash(k) {
  if (!live()) return; const w = .55 + .55 * k; burst(AU.white, 2.2, (s, t) => { const g = AU.G(0, AU.out), f = AU.F('lowpass', 6500, .3, g); g.connect(AU.send); f.frequency.setValueAtTime(7000, t); f.frequency.exponentialRampToValueAtTime(700, t + 1.5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.8 * w, t + .018); g.gain.setTargetAtTime(.16 * w, t + .05, .16); g.gain.setTargetAtTime(0, t + .5, .42); s.connect(f); });
  const ac = AU.ac, t = ac.currentTime, o = ac.createOscillator(), g = AU.G(0, AU.out); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(44, t + .2); g.gain.setValueAtTime(.7 * w, t); g.gain.exponentialRampToValueAtTime(1e-3, t + .32); o.connect(g); o.start(t); o.stop(t + .4);
}
function shakeSnd() { if (!live()) return; burst(AU.white, 1.0, (s, t) => { const g = AU.G(0, AU.out), f = AU.F('bandpass', 1500, .7, g); for (let i = 0; i < 24; i++) { const u = i / 24, q = t + u * .9; g.gain.setValueAtTime(.02, q); g.gain.linearRampToValueAtTime(.34 * (1 - u), q + .012); g.gain.linearRampToValueAtTime(.02, q + .034); } g.gain.linearRampToValueAtTime(0, t + .95); s.connect(f); }); }
function bellSnd() { if (!live()) return; const ac = AU.ac; for (const [d, v] of [[0, 1], [.17, .8]]) for (const [f, a, l] of [[2217, .5, 1.6], [4466, .28, 1.0], [5990, .16, .6], [8870, .07, .25]]) { const t = ac.currentTime + d + .003, o = ac.createOscillator(), g = AU.G(0, AU.out); g.connect(AU.send); o.frequency.value = f * (d ? 1.003 : 1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * v * .20, t + .002); g.gain.exponentialRampToValueAtTime(1e-4, t + l); o.connect(g); o.start(t); o.stop(t + l + .05); } }

async function audioSet(on) {
  if (on && !AU.ac && !audioInit()) return false; try { if (on) await AU.ac.resume(); } catch (e) { return false; }
  AU.on = on && AU.ac.state === 'running'; const t = AU.ac.currentTime; AU.out.gain.cancelScheduledValues(t); AU.out.gain.setTargetAtTime(AU.on ? .85 : 0, t, AU.on ? .5 : .12); if (!AU.on) padOff(); else if (Mo.air) padOn(); return AU.on;
}
function audioStep() {
  if (!AU.on || (AU.tk = (AU.tk + 1) % 3)) return; const m = Mo, t = AU.ac.currentTime, v = m.v / 14, S = (p, x, k = .09) => p.setTargetAtTime(x, t, k), gst = .75 + .5 * (noise1(App.t * .7) * .5 + .5), gr = m.air ? 0 : 1;
  S(AU.gWind.gain, (.06 + .62 * Math.pow(v, 2)) * gst * (m.air ? .95 : .85)); S(AU.fWind.frequency, 230 + 560 * v * gst); S(AU.gAir.gain, .22 * Math.pow(v, 2.4) * gst * (m.air ? 1.1 : .7));
  S(AU.gTyre.gain, gr * (.012 + .16 * Math.pow(v, 1.5)), .05); S(AU.fTyre.frequency, 2100 + 2300 * v); S(AU.gSlosh.gain, gr * (.05 + .34 * v) * (.8 + .2 * Math.sin(SC.wheelA)), .05);
  S(AU.gTick.gain, m.pedal ? 0 : clamp(m.wheelW / 20) * (m.air ? .13 : .10), .06); AU.tick.playbackRate.setTargetAtTime(clamp(m.wheelW / TAU * .5, .05, 4), t, .05);
}
document.addEventListener('visibilitychange', () => { if (!AU.ac) return; if (document.hidden) AU.ac.suspend(); else if (AU.on) AU.ac.resume(); });
