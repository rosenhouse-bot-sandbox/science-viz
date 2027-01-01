// Jet engine: the controller. One number, the zoom, sets both how close the picture is and how much slower than real it runs:
// 0 is the airplane in real time, 4 is a turbine blade ten thousand times slower. While the zoom moves, time waits.
// The picture is redrawn only when something changes.
import * as M from './model.js?v=617fca7a';
import { scene, heatColor, cuts, blurOf, RAMP } from './scene.js?v=617fca7a';
import { PLANE } from './shape.js?v=617fca7a';
import { STOPS as NAMES, LABELS, caption, numbers, note, through, timeText, slowText, F, num } from './words.js?v=617fca7a';
import { gamepad } from '../gamepad/gamepad.js?v=617fca7a';
import { touchSliders } from '../touch/slider.js?v=617fca7a';
import { loaded } from '../loading/loaded.js?v=617fca7a';

const { clamp, mix, smooth } = M, TAU = 2 * Math.PI;
const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// ---- the five scales: what must fit in the free part of the screen (meters), where the camera looks and from where
const STOPS = [
  { w: 40, h: 15, at: [5.2, 1.7, PLANE.z], dir: [-0.62, 0.26, 1] },
  { w: 4.3, h: 2.35, at: [0.92, 0.0, 0], dir: [-0.30, 0.20, 1] },
  { w: 0.60, h: 0.46, at: [1.175, 0.02, 0.25], dir: [-0.16, 0.24, 1] },
  { w: 0.30, h: 0.26, at: [1.622, 0.015, 0.30], dir: [0.34, 0.24, 1] },
  { w: 0.135, h: 0.118, at: [1.781, 0.0, 0.345], dir: [0.05, 0.16, 1] },
];
const LAST = STOPS.length - 1, TAN = Math.tan(13.5 * Math.PI / 180);
const SLOW = [1, 100, 1000, 2000, 10000];             // how many times slower than real, at each stop
const slowAt = (z) => { if (z < 0.02) return 1; const i = Math.min(LAST - 1, Math.floor(z)); return Math.exp(mix(Math.log(SLOW[i]), Math.log(SLOW[i + 1]), z - i)); };
const HOLD = 450;                       // ms after the zoom last moved before time runs again

const st = { z: 0, t: 0, play: false };      // t: seconds gone by in the engine
let gone = 0, tNew = false;                  // meters flown since the page opened
let W = 1, H = 1, free = { x: 0, y: 0, w: 1, h: 1 }, wide = true;
let scale = 1, fixedScale = 0, raf = 0, last = 0, dirty = true, broken = false, fly = null, zoomAt = -1e9, zNew = false, slowFrames = 0, fastFrames = 0;
const view = { cam: [0, 0, 0], fw: [0, 0, 1], rt: [1, 0, 0], up: [0, 1, 0], at: [0, 0, 0], h: 1, k: 1, cx: 0, cy: 0, dist: 1, tan: TAN };
let paths = null, picture = null;

try { if (!gl) throw new Error('This browser does not offer WebGL 2.'); picture = scene(gl); } catch (e) { console.error(e); broken = true; $('oops').hidden = false; $('oopsText').textContent = 'The 3D picture could not start on this device.'; }
{ // the dots' paths, worked out a few milliseconds at a time while the airplane is on the screen
  const g = M.buildPaths(); const more = () => { const t = performance.now(); let r; do r = g.next(); while (!r.done && performance.now() - t < 10); if (r.done) { paths = r.value; trip = through(paths); touch(); } else setTimeout(more, 0); };
  setTimeout(more, 60);
}
let trip = 0, beat = 1 / 60, hz = 60;      // the seconds between pictures, on average, and the rate that the blur is made for

function viewHeight(z) {
  const need = (s) => Math.max(s.h, s.w * free.h / free.w) * H / free.h, i = Math.min(LAST - 1, Math.floor(z));
  return Math.exp(mix(Math.log(need(STOPS[i])), Math.log(need(STOPS[i + 1])), z - i));
}
function aim(z) {
  const i = Math.min(LAST - 1, Math.floor(z)), f = z - i, a = STOPS[i], b = STOPS[i + 1], h = viewHeight(z);
  // the point looked at moves over as the view narrows, at the same rate as the width, so that nothing swings across the picture
  const ha = viewHeight(i), hb = viewHeight(i + 1), s = ha === hb ? f : (ha - h) / (ha - hb);
  view.at = lerp3(a.at, b.at, s); const dir = unit(lerp3(unit(a.dir), unit(b.dir), smooth(0, 1, f)));
  view.h = h; view.k = H / h; view.dist = h / (2 * TAN);
  view.cam = view.at.map((v, c) => v + dir[c] * view.dist); view.fw = dir.map((v) => -v); view.rt = unit(cross(view.fw, [0, 1, 0])); view.up = cross(view.rt, view.fw);
  view.cx = (free.x + free.w / 2) / W * 2 - 1; view.cy = 1 - (free.y + free.h / 2) / H * 2; view.asp = W / H; view.fw0 = free.w; view.fh0 = free.h; view.w = cv.width; view.dpr = cv.width / W;
}
// Where a point falls on the screen, in CSS pixels (null behind the camera).
function project(p) {
  const v = sub(p, view.cam), d = dot(v, view.fw); if (d <= 1e-9) return null;
  return [((dot(v, view.rt) / (d * TAN) * (H / W)) + view.cx + 1) / 2 * W, (1 - (dot(v, view.up) / (d * TAN) + view.cy)) / 2 * H];
}
function sizeCanvas() {
  const dpr = Math.min(devicePixelRatio || 1, 2) * (fixedScale || scale), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}
const drawn = { z: -1, t: -1 };              // what the picture on the screen shows
function draw() {
  sizeCanvas(); aim(st.z); const v = { ...view, h: cv.height, w: cv.width };
  picture.draw(v, { z: st.z, t: st.t, gone, slow: slowAt(st.z), playing: st.play, hz, paths }); drawn.z = st.z; drawn.t = st.t;
}

// ---- labels: words on the picture, with a line to what they name
const NS = 'http://www.w3.org/2000/svg'; let placed = [];
for (const L of LABELS) {
  L.el = document.createElement('div'); L.el.className = 'tag' + (L.side === 'r' ? ' r' : ''); L.el.append(L.text);
  if (L.sub) { const s = document.createElement('small'); s.textContent = L.sub; L.el.append(s); }
  L.el.style.display = 'none'; $('labels').append(L.el);
  L.line = document.createElementNS(NS, 'line'); L.dot = document.createElementNS(NS, 'circle'); L.dot.setAttribute('r', 3); $('leaders').append(L.line, L.dot); L.line.style.display = L.dot.style.display = 'none';
}
function putLabel(L, pt, op) {
  const on = !!pt && op > 0.02 && pt[0] > free.x + 8 && pt[0] < free.x + free.w - 8 && pt[1] > free.y + 8 && pt[1] < free.y + free.h - 8, disp = on ? '' : 'none';
  if (L.el.style.display !== disp) { L.el.style.display = disp; L.line.style.display = L.dot.style.display = disp; }
  if (!on) return;
  if (!L.w) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
  const f = Math.min(free.h, free.w * 1.05), r = L.side === 'r', tx = clamp(pt[0] + L.d[0] * f, free.x + (r ? L.w + 6 : 6), free.x + free.w - (r ? 6 : L.w + 6)), low = tx + (r ? 0 : L.w) > W - 150 ? 50 : tx - (r ? L.w : 0) < 64 && !wide ? 60 : 6;      // clear of the scale bar and the back button
  const ty0 = clamp(pt[1] + L.d[1] * f, free.y + L.h / 2 + low, free.y + free.h - L.h / 2 - 6), x0 = r ? tx - L.w : tx; let ty = ty0;
  const hit = (y) => placed.find((q) => x0 < q[2] + 6 && x0 + L.w > q[0] - 6 && y - L.h / 2 < q[3] + 3 && y + L.h / 2 > q[1] - 3);
  for (let i = 0, q; i < 6 && (q = hit(ty)); i++) ty = q[3] + L.h / 2 + 4;
  if (ty > free.y + free.h - 20) { ty = ty0; for (let i = 0, q; i < 6 && (q = hit(ty)); i++) ty = q[1] - L.h / 2 - 4; }
  placed.push([x0, ty - L.h / 2, x0 + L.w, ty + L.h / 2]);
  L.el.style.opacity = op.toFixed(2); L.el.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) translate(${r ? '-100%' : '0'},-50%)`;
  for (const [k, v] of [['x1', pt[0]], ['y1', pt[1]], ['x2', tx + (r ? -3 : 3)], ['y2', ty]]) L.line.setAttribute(k, v.toFixed(1));
  L.dot.setAttribute('cx', pt[0].toFixed(1)); L.dot.setAttribute('cy', pt[1].toFixed(1)); L.line.style.opacity = L.dot.style.opacity = op.toFixed(2);
}
function labels() { placed = []; for (const L of LABELS) { const op = smooth(L.z[0], L.z[0] + 0.1, st.z) * (1 - smooth(L.z[1] - 0.1, L.z[1], st.z)); putLabel(L, op > 0.02 ? project(L.at) : null, op); } }

// ---- the panel
const shown = {};
const set = (id, text) => { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } };
const fmtLen = (m) => (m >= 1 ? `${+m.toPrecision(1)} m` : m >= 0.01 ? `${+(m * 100).toPrecision(1)} cm` : `${+(m * 1e3).toPrecision(1)} mm`);
function scaleBar() {
  const want = 96 / view.k, e = Math.pow(10, Math.floor(Math.log10(want))), n = want / e >= 5 ? 5 : want / e >= 2 ? 2 : 1, len = n * e;
  $('scaleBar').style.width = (len * view.k).toFixed(1) + 'px'; const text = fmtLen(len); set('scaleText', text); return text;
}
// The engine cut down the middle, its top half only, with the air colored by its temperature, and the pressure along it below.
const ctx = $('chart').getContext('2d'), chartBack = document.createElement('canvas');
const PX = { x0: -0.95, x1: 3.05, L: 8, R: 8, base: 148, W: 672, H: 246 }, sx = (PX.W - PX.L - PX.R) / (PX.x1 - PX.x0), cX = (x) => PX.L + (x - PX.x0) * sx, cY = (r) => PX.base - r * sx;
// the pressure behind each ring of blades and vanes, and a smooth line through those
const pressureAt = M.curve([-0.95, -0.7, -0.5, -0.3, -0.1, 0, ...M.ROWS.filter((r) => r.zone !== 'byp').map((r) => r.te(0.1)), M.X.diff, M.X.ngv, 2.4, M.X.coreOut, 2.7, 3.05].sort((a, b) => a - b).map((x) => [x, M.flowAt('core', x).p]));
const heatAt = (x) => (x > M.X.diff && x < M.X.ngv ? mix(M.CYCLE.Tt3, M.CYCLE.Tt4, smooth(M.X.dome, 1.62, x)) : M.flowAt('core', x).T);
const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;
function chartOnce() {
  chartBack.width = PX.W; chartBack.height = PX.H; const g = chartBack.getContext('2d'), fanC = '#4fb584', coreC = '#9a78e6', still = '#a3a9b2';
  const fill = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, r], i) => (i ? g.lineTo(cX(x), cY(r)) : g.moveTo(cX(x), cY(r)))); g.closePath(); g.fill(); };
  const xs = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), B = (s, x) => M.bounds(s, x);
  // the air: round the core, and through it
  const strip = (s, a, b, n, T) => { const q = xs(a, b, n); for (let i = 0; i < n; i++) { const u = q[i], w = q[i + 1], [h, t] = B(s, u), [h2, t2] = B(s, w); fill([[u, h], [u, t], [w + 0.004, t2], [w + 0.004, h2]], css(heatColor(T((u + w) / 2)))); } };
  strip('byp', PX.x0, 3.05, 90, (x) => M.flowAt('byp', x).T); strip('core', PX.x0, M.X.diff, 70, heatAt);
  { const q = xs(M.X.diff, M.X.ngv, 24); for (let i = 0; i < 24; i++) { const u = q[i], w = q[i + 1]; fill([[u, M.wall.in(u)], [u, M.wall.out(u)], [w + 0.004, M.wall.out(w)], [w + 0.004, M.wall.in(w)]], css(heatColor(heatAt(u)))); } }
  strip('core', M.X.ngv, 3.05, 60, heatAt);
  // the shafts, one inside the other, and what they carry
  fill([[-0.02, 0.05], [2.16, 0.05], [2.16, 0.0], [-0.02, 0.0]], fanC); fill([[0.94, 0.115], [1.82, 0.115], [1.82, 0.075], [0.94, 0.075]], coreC);
  const drum = (f, a, b, c, d) => fill([[a, d], ...xs(a, b, 16).map((x) => [x, f(x)]), [b, d]], c);
  drum(M.inHub, -0.33, M.X.split, fanC, 0); drum(M.coreHub, M.X.split, 0.63, fanC, 0.27); drum(M.coreHub, 0.97, 1.43, coreC, 0.115); drum(M.coreHub, 1.775, 1.815, coreC, 0.075); drum(M.coreHub, 1.88, 2.20, fanC, 0.27); fill([[2.02, 0], [2.02, 0.3], [2.06, 0.3], [2.06, 0]], fanC);
  for (const r of M.ROWS) { if (r.id === 'pylon') continue; const a = M.blade(r, 0), b = M.blade(r, 1), k = M.STEPS; fill([[a.a, a.r[0]], [b.a, b.r[0]], [b.b, b.r[k]], [a.b, a.r[k]]], r.k === 'S' ? still : r.w === 1 ? fanC : coreC); }
  g.strokeStyle = '#d5dae6'; g.lineWidth = 3; g.lineJoin = 'round'; const stroke = (pts) => { g.beginPath(); pts.forEach(([x, r], i) => (i ? g.lineTo(cX(x), cY(r)) : g.moveTo(cX(x), cY(r)))); g.stroke(); };
  stroke([...xs(M.X.lip, M.X.fanOut, 50).map((x) => [x, x < M.X.split ? M.inTip(x) : M.ductTip(x)])]); stroke([...xs(M.X.split, M.X.coreOut, 60).map((x) => [x, M.cowl(x)])]); stroke(xs(M.X.split, M.X.coreOut, 90).map((x) => [x, x > M.X.diff && x < M.X.ngv ? M.wall.out(x) : M.coreTip(x)]));
  // pressure
  const top = 160, bot = 238, most = M.CYCLE.Pt3 / 101325, Y = (p) => bot - (bot - top) * p / 101325 / most; g.strokeStyle = 'rgba(234,240,255,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(PX.L, bot); g.lineTo(PX.W - PX.R, bot); g.stroke();
  g.strokeStyle = '#EAF0FF'; g.lineWidth = 3; g.beginPath(); xs(PX.x0, 3.05, 400).forEach((x, i) => { const y = Y(pressureAt(x)); if (i) g.lineTo(cX(x), y); else g.moveTo(cX(x), y); }); g.stroke();
}
function chart() {
  ctx.clearRect(0, 0, PX.W, PX.H); ctx.drawImage(chartBack, 0, 0);
  // the part of the engine that the picture shows
  const half = view.h * W / H * free.w / W / 2, a = clamp(cX(view.at[0] - half), 3, PX.W - 40), b = clamp(cX(view.at[0] + half), a + 24, PX.W - 3), i = Math.round(st.z);
  if (i > 0) { ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.strokeRect(a, 4, b - a, PX.H - 7); }
}
$('rampA').textContent = `${num(F(M.T_AMB))} °F`; $('rampB').textContent = `${num(Math.round(F(M.T_FLAME) / 100) * 100)} °F`;
$('ramp').style.background = `linear-gradient(90deg,${RAMP.map(([T, c]) => `${css(c)} ${clamp((T - M.T_AMB) / (M.T_FLAME - M.T_AMB) * 100, 0, 100).toFixed(1)}%`).join(',')})`;
set('chartCap', `Half of the engine, and the pressure along its core (up to ${Math.round(M.CYCLE.Pt3 / M.CYCLE.Pt0)}×).`);
function sync() {
  const i = Math.round(st.z), slow = slowAt(st.z), bar = scaleBar(), zi = $('zoom');
  if (Math.abs(zi.value - st.z) > 0.0015) zi.value = st.z;
  zi.style.setProperty('--v', (st.z / LAST * 100) + '%'); const said = `${NAMES[i]}, ${slowText(slow)}, scale bar ${bar}`; if (shown.said !== said) { shown.said = said; zi.setAttribute('aria-valuetext', said); }
  set('time', timeText(slow)); set('capPhase', slowText(slow));
  if (shown.stop !== i) { shown.stop = i; for (const b of $('stops').children) b.setAttribute('aria-current', String(+b.dataset.i === i)); [...$('zticks').children].forEach((t, k) => t.classList.toggle('on', k === i)); }
  const pl = st.play ? 'Pause' : 'Play'; if (shown.play !== pl) { shown.play = pl; $('play').setAttribute('aria-pressed', String(st.play)); $('play').setAttribute('aria-label', pl); }
  const key = i + ':' + (trip > 0); if (shown.cap !== key) { shown.cap = key; const [a, b] = caption(i, trip); $('capTitle').textContent = a; $('capBody').textContent = b; $('capScale').textContent = NAMES[i]; $('note').textContent = note(i); numbers(i).forEach(([v, k], n) => { set(`n${n + 1}v`, v); set(`n${n + 1}k`, k); }); }
  const ck = st.z.toFixed(2) + W; if (shown.chart !== ck) { shown.chart = ck; chart(); }
  writeHash();
}
let hashAt = 0, hashLate = 0;
function writeHash() { const now = performance.now(); if (now - hashAt < 400) { clearTimeout(hashLate); hashLate = setTimeout(writeHash, 420); return; } hashAt = now; const h = `#z=${st.z.toFixed(3)}`; if (location.hash !== h) history.replaceState(null, '', h); }
function readHash() { const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('z') || !isFinite(+q.get('z'))) return false; st.z = clamp(+q.get('z'), 0, LAST); return true; }

// ---- time
function measure() {
  for (const L of LABELS) L.w = 0;
  W = innerWidth; H = innerHeight; wide = W >= 900 || (W > H && H <= 520); const pr = $('panel').getBoundingClientRect();
  free = wide ? { x: pr.right + 8, y: 0, w: Math.max(80, W - pr.right - 8), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, pr.top) }; touch();
}
function kick() { if (!raf) raf = requestAnimationFrame(frame); }
function run(dt) { const s = slowAt(st.z); st.t += dt / s; gone += dt * M.V0 / s; }
function frame(now) {
  raf = 0; if (broken) return;
  const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, raw), zooming = !!fly || now - zoomAt < HOLD || zNew; last = now; zNew = false;
  if (fly) { const d = fly.to - st.z, step = Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(0.35, Math.abs(d) * 2.2)); st.z += step; if (Math.abs(fly.to - st.z) < 1e-4) { st.z = fly.to; fly = null; zoomAt = now; } dirty = true; }
  if (st.play && !zooming) { run(dt); dirty = true; }
  beat = mix(beat, Math.min(raw, 0.1), 0.08); if (!fixedScale) hz += ((beat > 1 / 45 ? 30 : 60) - hz) * 0.06;
  // draw smaller when frames are slow, larger again when they are quick
  if (dirty && !fixedScale) {
    if (raw > 0.030) { fastFrames = 0; if (++slowFrames > 4 && scale > 0.45) { scale = Math.max(0.45, scale * 0.85); slowFrames = 0; } }
    else if (raw < 0.019) { slowFrames = 0; if (++fastFrames > 90 && scale < 1) { scale = Math.min(1, scale * 1.12); fastFrames = 0; } }
  }
  if (dirty) { dirty = false; try { draw(); labels(); sync(); loaded(gl); } catch (e) { oops(e); } }
  if (st.play || fly) kick(); else { last = 0; if (scale < 1 && !fixedScale && !dirty) { scale = 1; dirty = true; kick(); } }      // at rest: once more, sharp
}
const touch = () => { dirty = true; kick(); };
function oops(e) { console.error(e); if (broken) return; broken = true; fly = null; st.play = false; $('oops').hidden = false; }
function zoomTo(z) { z = clamp(z, 0, LAST); if (reduced) { fly = null; st.z = z; zoomAt = performance.now(); zNew = true; } else fly = { to: z }; touch(); }
function setZoom(z) { fly = null; zoomAt = performance.now(); zNew = true; st.z = clamp(z, 0, LAST); touch(); }
function togglePlay() { st.play = !st.play; touch(); }

// ---- controls
NAMES.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.dataset.i = i; b.style.left = (i / LAST * 100) + '%'; b.addEventListener('click', () => zoomTo(i)); $('stops').append(b);
  const t = document.createElement('i'); t.style.left = (i / LAST * 100) + '%'; $('zticks').append(t);
});
$('zoom').addEventListener('input', (e) => setZoom(+e.target.value));
$('zoom').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); setZoom(st.z + d * 0.05); });
$('play').addEventListener('click', togglePlay);
cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.z - e.deltaY * (e.deltaMode ? 0.03 : 0.0012)); }, { passive: false });
// Two fingers on the picture work the Zoom slider, and it follows. One full spread is about one scale. While the browser's own zoom
// is in, the pinch is left to the browser, so that there is always a way back out.
const fingers = new Map(); let span = 0;
const pageZoomed = () => (window.visualViewport ? visualViewport.scale : 1) > 1.01, leavePinch = () => cv.classList.toggle('pagezoom', pageZoomed());
if (window.visualViewport) { visualViewport.addEventListener('resize', leavePinch); leavePinch(); }
const spanOf = () => { const [a, b] = [...fingers.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
cv.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; fingers.set(e.pointerId, [e.clientX, e.clientY]); span = fingers.size === 2 ? spanOf() : 0; });
cv.addEventListener('pointermove', (e) => {
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size !== 2 || pageZoomed()) { span = 0; return; }
  const d = spanOf(); if (span) setZoom(st.z + Math.log(d / span) * 0.9); span = d;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, (e) => { fingers.delete(e.pointerId); span = 0; });
$('reload').addEventListener('click', () => location.reload());
touchSliders({ zoom: { glideTo: zoomTo } });
gamepad({
  zoom: { move(v, dt) { setZoom(st.z + v * 0.9 * dt); } },
  prev: { label: 'Zoom out to the scale before', press: () => zoomTo(Math.ceil((fly ? fly.to : st.z) - 1e-6) - 1) },
  next: { label: 'Zoom in to the next scale', press: () => zoomTo(Math.floor((fly ? fly.to : st.z) + 1e-6) + 1) },
});
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); broken = true; $('oops').hidden = false; });
cv.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('resize', measure);
addEventListener('hashchange', () => { if (readHash()) { fly = null; touch(); } });
document.fonts?.ready.then(measure);

const fromLink = readHash();
{ const k = +new URLSearchParams(location.search).get('res'); if (k > 0) fixedScale = k; }
if (!reduced) st.play = true;
chartOnce(); measure();
// for the tests: a coarser picture, a flight ended at once, a redraw that waits for the graphics card
window.__jet = { st, view, drawn, stops: STOPS, model: M, slowAt, cuts, blurOf, labels: LABELS, project, fromLink, free: () => free, redraw() { if (broken) return; draw(); labels(); sync(); gl.finish(); }, get busy() { return !!(fly || st.play); }, get paths() { return paths; }, get info() { return picture.info; }, get buf() { return picture.buf; },
  settle() { if (fly) { st.z = fly.to; fly = null; } zoomAt = -1e9; touch(); }, set(z, t) { if (broken) return; st.z = z; if (t !== undefined) st.t = t; fly = null; draw(); labels(); sync(); gl.finish(); }, step(dt) { run(dt); draw(); labels(); sync(); gl.finish(); }, get scale() { return fixedScale || scale; } };
