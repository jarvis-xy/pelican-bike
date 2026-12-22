'use strict';
/* 界面：车速与跑道表、蹬车、机位、时刻、声音、暂停、说明；以及画面上的手势 */
const $ = id => document.getElementById(id);
const UI = { idle: 0, tk: 9, say: '', kmh: '', clk: '', ptr: null, ptrT: 99, hold: new Set(), open: null, hg: null, flown: false, touch: matchMedia('(hover: none)').matches };

const wake = () => { UI.idle = 0; document.body.classList.remove('rest'); };
const redraw = (s = .8) => { App.redraw = Math.max(App.redraw || 0, s); };
function setHold(src, on) { on ? UI.hold.add(src) : UI.hold.delete(src); if (src === 'btn') wake(); const h = UI.hold.size > 0; if (h === Mo.hold) return; Mo.hold = h; $('pedal').classList.toggle('on', h); if (h) { wake(); if (App.pause) setPause(false); } }
function setPause(p) { App.pause = p; $('bPause').textContent = p ? '播放' : '暂停'; if (AU.ac && AU.on) { const t = AU.ac.currentTime; AU.out.gain.cancelScheduledValues(t); AU.out.gain.setTargetAtTime(p ? 0 : .85, t, .15); } wake(); }
/* 按铃：它会扭头看你，嘴张开一点 */
function ring() { bellSnd(); Mo.glance = 1; Mo.next = 2.4; Mo.lookT = null; Mo.yawn = .12; Mo.idle = Math.min(Mo.idle, 99); }

function openPop(id) { for (const [b, p] of [['bCam', 'pCam'], ['bHour', 'pHour'], ['bInfo', 'pInfo']]) { const on = p === id && UI.open !== id; $(p).hidden = !on; $(b).setAttribute('aria-expanded', on); } UI.open = id && UI.open !== id ? id : null; wake(); }
function uiCam() { const k = CM.auto ? 'auto' : null; document.querySelectorAll('input[name=cam]').forEach(r => { r.checked = r.value === k; }); }
const fmtH = h => { const m = Math.floor(mod(h, 24) * 60 + .5) % 1440; return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
function goHour(b) { const a = App.hour; let d = mod(b - a, 24); if (d > 15) d -= 24; UI.hg = { a, d, k: 0, T: 1 + Math.abs(d) * .16 }; App.timeHold = 45; redraw(UI.hg.T + 1); }

function uiInit() {
  // 蹬车按钮：按住生效；读屏软件只能“点击”，那就替它按住 11 秒
  const pd = $('pedal'); let byPtr = false;
  pd.addEventListener('pointerdown', e => { byPtr = true; try { pd.setPointerCapture(e.pointerId); } catch (_) { } setHold('btn', true); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pd.addEventListener(n, () => setHold('btn', false));
  pd.addEventListener('click', () => { if (!byPtr && !UI.hold.has('key')) { setHold('click', true); clearTimeout(UI.ck); UI.ck = setTimeout(() => setHold('click', false), 11000); } byPtr = false; });
  pd.addEventListener('contextmenu', e => e.preventDefault());

  // 画面：点一下按铃，按住蹬车，拖动转镜头，双指或滚轮拉近
  const P = new Map(); let pin = 0, tmr = 0, moved = false, t0 = 0, sx = 0, sy = 0; const span = () => { const [a, b] = [...P.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return; try { canvas.setPointerCapture(e.pointerId); } catch (_) { } P.set(e.pointerId, { x: e.clientX, y: e.clientY }); const had = UI.open; if (had) openPop(null); wake();
    if (P.size === 1) { moved = !!had; t0 = e.timeStamp; sx = e.clientX; sy = e.clientY; clearTimeout(tmr); tmr = setTimeout(() => { if (!moved && P.size === 1) setHold('scene', true); }, 190); } else { clearTimeout(tmr); setHold('scene', false); moved = true; pin = P.size === 2 ? span() : 0; }
  });
  canvas.addEventListener('pointermove', e => {
    const q = P.get(e.pointerId); if (!q) { UI.ptr = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; UI.ptrT = 0; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) wake(); return; }
    const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY; if (P.size === 2) { const d = span(); if (pin > 0) camZoom(clamp(pin / d, .8, 1.25)); pin = d; redraw(); return; }
    if (!moved && Math.hypot(q.x - sx, q.y - sy) > 7) { moved = true; clearTimeout(tmr); CM.drag = true; canvas.classList.add('drag'); } if (moved && CM.drag) { camDrag(dx, dy); redraw(1.4); }
  });
  const up = (e, ok) => { if (!P.delete(e.pointerId)) return; clearTimeout(tmr); if (P.size) { pin = 0; return; } const held = UI.hold.has('scene'); setHold('scene', false); CM.drag = false; canvas.classList.remove('drag'); if (ok && !moved && !held && e.timeStamp - t0 < 400) ring(); };
  canvas.addEventListener('pointerup', e => up(e, true)); canvas.addEventListener('pointercancel', e => up(e, false)); canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); camZoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 18 : 1), -110, 110) * .0017)); wake(); redraw(); }, { passive: false });
  addEventListener('blur', () => { for (const s of [...UI.hold]) if (s !== 'click') setHold(s, false); });

  // 键盘
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const T = e.target, k = e.key, ctl = T.closest && T.closest('.tools,.pop,.note'), tabbed = ctl && T.matches(':focus-visible'), onPedal = T === pd;
    if ((k === ' ' && !tabbed) || (k === 'Enter' && onPedal)) { e.preventDefault(); setHold('key', true); return; }
    if (k === 'Escape') { if (UI.open) { const b = document.querySelector('[aria-controls=' + UI.open + ']'); openPop(null); b.focus(); } return; } wake(); if (ctl && T.tagName === 'INPUT') return;
    const arrow = { ArrowLeft: [-55, 0], ArrowRight: [55, 0], ArrowUp: [0, 34], ArrowDown: [0, -34] }[k]; if (arrow && !ctl) { e.preventDefault(); camNudge(...arrow); redraw(1.4); return; }
    if (k >= '1' && k <= '8') pick(SHOT_KEYS[+k - 1]); else if (k === '0') pick('auto'); else if (k === 'b' || k === 'B') ring(); else if (k === 'm' || k === 'M') $('bSnd').click(); else if (k === 'p' || k === 'P') $('bPause').click(); else if (k === '+' || k === '=') { camZoom(.9); redraw(); } else if (k === '-') { camZoom(1.11); redraw(); }
  });
  addEventListener('keyup', e => { if (e.key !== ' ' && e.key !== 'Enter') return; if (UI.hold.has('key')) e.preventDefault(); setHold('key', false); });
  document.addEventListener('focusin', wake);
  // 用鼠标或手指点过的按钮不留焦点，不然接下来的空格会再按它一次，而不是蹬车；用 Tab 走到的不受影响
  addEventListener('pointerup', () => setTimeout(() => { const a = document.activeElement; if (a && a !== canvas && a.closest('.tools,.pop') && a.matches('button,input')) a.blur(); }));

  // 按钮与面板
  const pick = v => { camPick(v); const r = document.querySelector('input[name=cam][value=' + v + ']'); if (r) r.checked = true; redraw(2.2); };
  document.querySelectorAll('input[name=cam]').forEach(r => r.addEventListener('change', () => pick(r.value)));
  $('bCam').onclick = () => openPop('pCam'); $('bHour').onclick = () => openPop('pHour'); $('bInfo').onclick = () => openPop('pInfo'); $('bPause').onclick = () => setPause(!App.pause);
  $('bSnd').onclick = async () => { const on = await audioSet(!AU.on); $('bSnd').setAttribute('aria-pressed', on); wake(); };
  $('hour').addEventListener('input', e => { UI.hg = null; App.hour = +e.target.value; App.timeHold = 45; wake(); redraw(); });
  document.querySelectorAll('[data-h]').forEach(b => b.addEventListener('click', () => { goHour(+b.dataset.h); wake(); }));
  $('flow').addEventListener('change', e => { App.flow = e.target.checked; App.timeHold = 0; });
  if (document.fullscreenEnabled) { const b = $('bFull'); b.hidden = false; b.onclick = () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => { b.hidden = true; }); }; document.addEventListener('fullscreenchange', () => { b.textContent = document.fullscreenElement ? '退出全屏' : '全屏'; }); }
  addEventListener('resize', () => { applyQ(); redraw(); }); // 窗口变了，像素预算要重算
  Mo.on('takeoff', () => { UI.flown = true; });
}

function uiStep(dt) {
  UI.idle += dt; if (UI.idle > 6.5 && !UI.open && !App.pause && !UI.hold.has('btn') && !document.querySelector('.tools :focus-visible')) document.body.classList.add('rest');
  const g = UI.hg; if (g) { g.k = Math.min(1, g.k + dt / g.T); const k = g.k; App.hour = mod(g.a + g.d * k * k * (3 - 2 * k), 24); if (k >= 1) UI.hg = null; }
  UI.ptrT += dt; Mo.ptr = UI.ptr && UI.ptrT < 4 && !UI.touch ? pointerLook(UI.ptr[0], UI.ptr[1]) : null;
  // 跑道表：平的一段是速度，翘起来的一段是高度
  const v = Mo.v * 3.6, a = clamp(Mo.h / 4.2), gx = 6 + 258 * clamp(v / (VLIFT * 3.6)); let x, y, r, L; const LG = 258, LC = 88;
  if (Mo.air || Mo.h > .01) { const t = a, u = 1 - t, bz = (p, q, s, w) => u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * s + t * t * t * w; x = bz(264, 300, 322, 338); y = bz(46, 46, 32, 4); const dx = 3 * (u * u * 36 + 2 * u * t * 22 + t * t * 16), dy = 3 * (0 - 2 * u * t * 14 - t * t * 28); r = Math.atan2(dy, dx) / RAD; L = (LG + LC * t) / (LG + LC); } else { x = gx; y = 46; r = -Mo.th / RAD; L = (gx - 6) / (LG + LC); }
  $('mini').setAttribute('transform', `translate(${x.toFixed(1)} ${(y - 1.2).toFixed(1)}) rotate(${r.toFixed(1)})`); $('done').setAttribute('stroke-dasharray', (L * 1000).toFixed(1) + ' 2000');
  if ((UI.tk += dt) < .1) return; UI.tk = 0;
  const put = (id, k, s) => { if (UI[k] !== s) { UI[k] = s; $(id).textContent = s; } }; put('kmh', 'kmh', String(Math.round(v)));
  const m = Mo; put('say', 'say', m.air ? `离地 ${m.h.toFixed(1)} 米` : UI.flown && m.landT < 2.4 ? '落水' : m.open > .3 && m.want ? '翅膀张开了' : m.want ? `离起飞还差 ${Math.max(1, Math.ceil(VLIFT * 3.6 - v))} km/h` : UI.flown && A_pant() ? '张着嘴抖喉囊，给自己散热' : '到 47.6 km/h 就能离地');
  const c = fmtH(App.hour); if (UI.clk !== c) { UI.clk = c; $('mini-clock').textContent = c; $('clock').textContent = c; if (document.activeElement !== $('hour') || UI.hg) $('hour').value = App.hour; $('hour').setAttribute('aria-valuetext', c); }
}
const A_pant = () => BIRD.A.flut > .35;

/* 启动：先看到静帧，准备好再淡入实时画面 */
async function start() {
  const note = $('note'), say = (t, btn) => { note.hidden = false; note.textContent = t; if (btn) { const b = document.createElement('button'); b.type = 'button'; b.textContent = '重新加载'; b.onclick = () => location.reload(); note.append(b); } };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); App.lost = true; canvas.classList.remove('on'); if (AU.on) audioSet(false); openPop(null); document.body.classList.add('boot'); say('画面中断了，重新加载就能继续。', true); });
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); const setCalm = () => { Mo.calm = calm.matches; }; setCalm(); calm.addEventListener && calm.addEventListener('change', setCalm);
  try { if (!await boot()) { say('这台设备的浏览器不支持 WebGL2，只能看这张静帧。'); return; } } catch (e) { console.error(e); say('画面没能启动，这里先放一张静帧。', true); return; }
  uiInit(); if (Mo.calm) { setPause(true); redraw(1.2); } document.body.classList.remove('boot'); note.hidden = true; canvas.classList.add('on');
}
