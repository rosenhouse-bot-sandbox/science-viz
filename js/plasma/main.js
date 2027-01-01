// Plasma globe: the controller. One number, the zoom, sets both how close the picture is and how much slower than real it runs:
// 0 is the globe in real time, 3 is one atom with a second drawn out of three femtoseconds. While the zoom moves, time waits.
// A finger on the glass pulls a streamer over: the visitor's own on a touch screen, or a drawn one that goes where the mouse presses, or that the arrow keys or a stick move.
import * as M from './model.js?v=791f6093';
import { scene, show, CORE } from './scene.js?v=791f6093';
import { OUT, TOP, lie } from './shape.js?v=791f6093';
import { globe, curve } from './streamers.js?v=791f6093';
import { atoms, balls, moment, pair, tryOf, FS } from './close.js?v=791f6093';
import { chart } from './chart.js?v=791f6093';
import { STOPS as NAMES, TRIES, KEYS, SKIPS, caption, numbers, note, chartWords, timeText, slowText } from './words.js?v=791f6093';
import { gamepad } from '../gamepad/gamepad.js?v=791f6093';
import { touchSliders } from '../touch/slider.js?v=791f6093';
import { loaded } from '../loading/loaded.js?v=791f6093';

const { clamp, mix, smooth } = M;
const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// ---- the four scales: what must fit in the free part of the screen (cm), where the camera looks and from where. The last two look
// at a place on a streamer (the hero), from beside it.
const STOPS = [{ w: 18.4, h: 18.6, at: [0, -0.7, 0], dir: [0.20, 0.62, 1] }, { w: 14.6, h: 13.8, at: [0, 0.1, 0], dir: [0.20, 0.30, 1] }, { w: 0.36, h: 0.29 }, { w: 11.5e-7, h: 7.6e-7 }];
const LAST = STOPS.length - 1, TAN = Math.tan(13.5 * Math.PI / 180);
const SLOW = [1, 2e5, 2.5e7, 1e15 / FS];              // how many times slower than real, at each stop
const slowAt = (z) => { if (z < 0.02) return 1; const i = Math.min(LAST - 1, Math.floor(z)); return Math.exp(mix(Math.log(SLOW[i]), Math.log(SLOW[i + 1]), z - i)); };
// Flashes between about 3 and 60 a second on the screen would flicker, so the light is averaged over cycles, as an eye does it, until there are fewer than 3 a second.
const instAt = (z) => smooth(Math.log(1.0e4), Math.log(5e4), Math.log(slowAt(z)));
const HOLD = 450, REAL = 0.30;                        // ms after the zoom last moved before time runs again; the zoom up to which a finger can come and go

const S = globe(5);
const st = { z: 0, t: 0, ph: 0, play: false, eV: M.ENERGIES[1], q: 0 };      // t: seconds that time has run on the screen; ph: µs into the cycle; q: seconds into the present try at the atom
const F = { on: false, by: null, dir: [0.74, 0.30, 0.60], gap: 1, show: 0, want: false };      // the finger: gap 1 is well off the glass, 0 is touching
let run1 = tryOf(st.eV), m1 = moment(run1, 0), hero = null, skipping = '', rate = 0;      // rate: µs of the cycle that go by in a second here
let W = 1, H = 1, free = { x: 0, y: 0, w: 1, h: 1 }, wide = true;
let scale = 1, fixedScale = 0, raf = 0, last = 0, dirty = true, broken = false, fly = null, zoomAt = -1e9, zNew = false, slowFrames = 0, fastFrames = 0;
const view = { cam: [0, 0, 0], fw: [0, 0, 1], rt: [1, 0, 0], up: [0, 1, 0], at: [0, 0, 0], height: 1, k: 1, cx: 0, cy: 0, dist: 1, tan: TAN };
let picture = null; const drawChart = chart($('chart'));
try { if (!gl) throw new Error('This browser does not offer WebGL 2.'); picture = scene(gl); } catch (e) { console.error(e); broken = true; $('oops').hidden = false; $('oopsText').textContent = 'The 3D picture could not start on this device.'; }

// ---- the place that the view goes into
const heroOf = () => (hero ? S.list.find((f) => f.id === hero.id) : null);
function pickHero() {
  const d = unit(STOPS[1].dir); let best = null, most = -9;
  for (const f of S.list) { if (f.dying || f.age < 0.3) continue; const [a, b, c] = curve(f.p, [0.46, 0.5, 0.54]), T = unit(sub(c, a)), v = (f.held ? 5 : 0) - 1.4 * Math.abs(dot(T, d)) - 0.7 * Math.abs(T[1]) + 0.10 * dot(b, d) - 0.10 * Math.abs(b[1]) + f.power * 0.5; if (v > most) { most = v; best = f; } }
  hero = best ? { id: best.id, u: 0.5 } : null;
}
let spot = null;                             // where that is now: its place, the way the streamer runs there, and when the tip gets there
function findSpot() {
  if (st.z < REAL && !fly) { hero = null; spot = null; } if (st.z <= 0 && !fly) return; if (!hero || !heroOf()) pickHero(); const f = heroOf(); if (!f) { spot = null; return; }
  const us = Array.from({ length: 41 }, (_, i) => i * hero.u / 40), c = curve(f.p, us), P = c[40], ahead = curve(f.p, [hero.u, hero.u + 0.002])[1], T = unit(sub(ahead, P)), d1 = unit(STOPS[1].dir), dir = unit(d1.map((v, i) => v - T[i] * dot(d1, T)));
  // the path near it, for the dots: places at even steps of 0.02 cm, given from the spot itself
  const du = 0.02 / f.long, near = curve(f.p, Array.from({ length: 41 }, (_, i) => clamp(hero.u + (i - 20) * du, 0, 1))), s0 = near[20][3];
  const path = (d) => { let i = clamp(Math.floor(d / 0.02) + 20, 0, 39); while (i < 39 && near[i + 1][3] - s0 < d) i++; while (i > 0 && near[i][3] - s0 > d) i--; const a = near[i], b = near[i + 1], w = (d - (a[3] - s0)) / (b[3] - a[3] || 1); return [0, 1, 2].map((k) => (a[k] - P[k]) + (b[k] - a[k]) * w); };
  spot = { P: P.slice(0, 3), t: P[4], T, dir, path, v: M.tipSpeed(Math.hypot(P[0], P[1], P[2])) };
}
function viewHeight(z) {
  const need = (s) => Math.max(s.h, s.w * free.h / free.w) * H / free.h, i = Math.min(LAST - 1, Math.floor(z));
  return Math.exp(mix(Math.log(need(STOPS[i])), Math.log(need(STOPS[i + 1])), z - i));
}
function aim(z) {
  findSpot(); const i = Math.min(LAST - 1, Math.floor(z)), f = z - i, at = (k) => (k < 2 ? STOPS[k].at : spot ? spot.P : [0, 0, 0]), way = (k) => (k < 2 ? unit(STOPS[k].dir) : spot ? spot.dir : unit(STOPS[1].dir)), h = viewHeight(z);
  // the point looked at moves over as the view narrows, at the same rate as the width, so that nothing swings across the picture
  const ha = viewHeight(i), hb = viewHeight(i + 1), s = ha === hb ? f : (ha - h) / (ha - hb); view.at = i > 1 ? at(2) : lerp3(at(i), at(i + 1), s); const dir = i > 1 ? way(2) : unit(lerp3(way(i), way(i + 1), smooth(0, 1, f)));
  view.height = h; view.k = H / h; view.dist = h / (2 * TAN);
  view.cam = view.at.map((v, c) => v + dir[c] * view.dist); view.fw = dir.map((v) => -v); view.rt = unit(cross(view.fw, [0, 1, 0])); view.up = cross(view.rt, view.fw);
  view.cx = (free.x + free.w / 2) / W * 2 - 1; view.cy = 1 - (free.y + free.h / 2) / H * 2; view.asp = W / H; view.w = cv.width; view.h = cv.height; view.dpr = cv.width / W;
}
function sizeCanvas() {
  const dpr = Math.min(devicePixelRatio || 1, 2) * (fixedScale || scale), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}
function fingerPose() {
  if (F.show <= 0) return { show: 0 }; const n = F.dir, { x, y, z, off } = lie(n, view.rt, view.up), gap = 3.2 * smooth(0, 1, F.gap);
  return { show: 1, turn: [...x, ...y, ...z], off: off.map((v, c) => v + n[c] * gap) };
}
const drawn = { z: -1, t: -1 };              // what the picture on the screen shows
const wrap = (d) => d - Math.round(d / M.PERIOD) * M.PERIOD;
function near() {
  if (!spot || st.z < 1.4) return null; const span = view.height * free.h / H, A = unit(cross(spot.T, [0.3, 1, 0.2])), hf = Math.min(span, view.height * free.w / H * 1.1), px = Math.min(free.w, free.h * 1.3);
  return { V: { h: hf, W: view.height * free.w / H / 2 * 1.06, H: span / 2 * 1.06, cam: view.cam, F0: spot.P, fw: view.fw, rt: view.rt, up: view.up, dist: view.dist, sizeAtom: clamp(px * 0.0022, 1.1, 1.8) * (1 + 0.6 * smooth(2.45, 2.75, st.z)) * view.dpr, sizeE: clamp(px * 0.0092, 4.6, 7) * view.dpr }, T: spot.T, A, B: cross(spot.T, A), path: spot.path, v: spot.v, now: wrap(st.ph - spot.t), a: CORE * 1.1, lag: 0.9 / 1.35, rate };
}
function draw() {
  sizeCanvas(); aim(st.z); const slow = slowAt(st.z);
  picture.draw(view, { z: st.z, ph: st.ph, S, hero, inst: instAt(st.z), rise: Math.max(M.RISE, 1e6 / 120 / slow), finger: fingerPose(), near: near(), moment: m1 }); drawn.z = st.z; drawn.t = st.t;
}

// ---- the panel
const shown = {};
const set = (id, text) => { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } };
const fmtLen = (cm) => { const [k, u] = [[1, 'cm'], [0.1, 'mm'], [1e-4, 'µm'], [1e-7, 'nm']].find(([k]) => cm >= k * 0.999) || [1e-7, 'nm']; return `${+(cm / k).toPrecision(1)} ${u}`; };
function scaleBar() {
  const want = 96 / view.k, e = Math.pow(10, Math.floor(Math.log10(want))), n = want / e >= 5 ? 5 : want / e >= 2 ? 2 : 1, len = n * e;
  $('scaleBar').style.width = (len * view.k).toFixed(1) + 'px'; const text = fmtLen(len); set('scaleText', text); return text;
}
function sync() {
  const i = Math.round(st.z), slow = slowAt(st.z), bar = scaleBar(), zi = $('zoom'), touching = S.finger.on, keys = st.z < REAL && cv.matches(':focus-visible'), o = { finger: touching, keys, eV: st.eV };
  if (Math.abs(zi.value - st.z) > 0.0015) zi.value = st.z;
  zi.style.setProperty('--v', (st.z / LAST * 100) + '%'); const said = `${NAMES[i]}, ${slowText(slow)}, scale bar ${bar}`; if (shown.said !== said) { shown.said = said; zi.setAttribute('aria-valuetext', said); }
  set('timeLead', skipping ? 'Skipping ahead to' : 'One second here is'); set('time', skipping ? SKIPS[skipping] : timeText(slow)); set('capPhase', slowText(slow));
  if (shown.stop !== i) { shown.stop = i; for (const b of $('stops').children) b.setAttribute('aria-current', String(+b.dataset.i === i)); [...$('zticks').children].forEach((t, k) => t.classList.toggle('on', k === i)); $('tryRow').hidden = i < 3; [...$('key').children].forEach((e) => { e.hidden = !KEYS[i].some(([k]) => k === e.dataset.k); }); set('chartCap', chartWords(i)); $('chart').setAttribute('aria-label', chartWords(i)); }
  const pl = st.play ? 'Pause' : 'Play'; if (shown.play !== pl) { shown.play = pl; $('play').setAttribute('aria-pressed', String(st.play)); $('play').setAttribute('aria-label', pl); }
  if (shown.eV !== st.eV) { shown.eV = st.eV; for (const b of $('tryRow').querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.e === st.eV)); }
  const key = `${i}:${i === 0 && touching}:${i === 0 && keys}:${i === 3 && st.eV}`; if (shown.cap !== key) { shown.cap = key; const [a, b] = caption(i, o); $('capTitle').textContent = a; $('capBody').textContent = b; $('capScale').textContent = NAMES[i]; $('note').textContent = note(i); numbers(i, o).forEach(([v, k], n) => { set(`n${n + 1}v`, v); set(`n${n + 1}k`, k); }); }
  const ph = instAt(st.z) > 0.5 ? st.ph : null, ck = i > 2 ? `e${st.eV}` : `p${ph === null ? '' : ph.toFixed(2)}`; if (shown.chart !== ck) { shown.chart = ck; drawChart(i, ph, st.eV); }
  const over = st.z < REAL ? 'glass' : ''; if (cv.dataset.over !== over) { cv.dataset.over = over; cv.tabIndex = over ? 0 : -1; }
  $('ring').hidden = !keys; if (keys) ring();
  writeHash();
}
// a ring round the globe, for the keyboard
function ring() {
  const to = view.cam.map((v) => -v), deep = dot(to, view.fw), px = H / (2 * TAN), r = OUT / Math.sqrt(dot(to, to) - OUT * OUT) * px + 4, x = (view.cx + 1) * W / 2 + dot(to, view.rt) / deep * px, y = (1 - view.cy) * H / 2 - dot(to, view.up) / deep * px;
  Object.assign($('ring').style, { width: `${(2 * r).toFixed(1)}px`, height: `${(2 * r).toFixed(1)}px`, transform: `translate(${(x - r).toFixed(1)}px,${(y - r).toFixed(1)}px)` });
}
let hashAt = 0, hashLate = 0;
function writeHash() { const now = performance.now(); if (now - hashAt < 400) { clearTimeout(hashLate); hashLate = setTimeout(writeHash, 420); return; } hashAt = now; const h = `#z=${st.z.toFixed(3)}`; if (location.hash !== h) history.replaceState(null, '', h); }
function readHash() { const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('z') || !isFinite(+q.get('z'))) return false; st.z = clamp(+q.get('z'), 0, LAST); return true; }

// ---- time
function measure() {
  W = innerWidth; H = innerHeight; wide = W >= 900 || (W > H && H <= 520); const pr = $('panel').getBoundingClientRect();
  free = wide ? { x: pr.right + 8, y: 0, w: Math.max(80, W - pr.right - 8), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, pr.top) }; touch();
}
function kick() { if (!raf) raf = requestAnimationFrame(frame); }
// Lets dt seconds go by on the screen.
function run(dt) {
  const s = slowAt(st.z), z = st.z, base = dt * 1e6 / s; st.t += dt; skipping = ''; findSpot();
  // the finger moves only in real time
  if (z < REAL) { const to = F.want ? 0 : 1, by = F.by === 'finger' ? 0.02 : 0.22; F.gap = to ? Math.min(1, F.gap + dt / by) : Math.max(0, F.gap - dt / by); if (F.gap >= 1 && !F.want) { F.show = 0; F.by = null; } S.finger.on = F.want && F.gap <= 0.02; S.finger.dir = F.dir; }
  S.run(dt / s);
  // The cycle. Close to the tip, only the moments around its passing run slowly; the long dark in between is run through quickly, and the panel says so.
  let go = base; if (z > 1.4 && z < 2.6 && spot) {
    const rel = wrap(st.ph - spot.t), reach = 0.62 * Math.hypot(view.height * free.w / H, view.height * free.h / H) / spot.v, on = smooth(1.4, 1.7, z), enter = Math.min(free.w / Math.abs(dot(spot.T, view.rt)), free.h / Math.abs(dot(spot.T, view.up))) * view.height / H / 2 / spot.v, a = -Math.min(reach, enter) - 0.05, b = Math.max(0.30, reach * 1.6), out = rel < a ? a - rel : rel > b ? Math.min(rel - b, a + M.PERIOD - rel) : 0;
    if (out > 0) { const quick = dt * 11 * on * clamp(Math.min(out, rel > b ? (rel - b) * 1.5 + 0.02 : 9) / 0.9, 0.01, 1); if (quick > base) { go = Math.min(quick, rel < a ? out + base : 1e9); if (on > 0.5 && quick > base * 6) skipping = 'pulse'; } }
  }
  st.ph = (st.ph + go) % M.PERIOD; rate = go / dt;
  if (z > 2.4) { st.q += dt * Math.min(40, SLOW[LAST] / s); m1 = moment(run1, st.q); if (m1.done) { st.q = 0; run1 = tryOf(st.eV); m1 = moment(run1, 0); } if (z > 2.8) skipping = m1.skipping; }
}
function frame(now) {
  raf = 0; if (broken) return;
  const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, raw), zooming = !!fly || now - zoomAt < HOLD || zNew; last = now; zNew = false;
  if (fly) { const d = fly.to - st.z, step = Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(0.28, Math.abs(d) * 1.7)); st.z += step; if (Math.abs(fly.to - st.z) < 1e-4) { st.z = fly.to; fly = null; zoomAt = now; } dirty = true; }
  if (st.play && !zooming) { run(dt); dirty = true; } else rate = 0;
  // draw smaller when frames are slow, larger again when they are quick
  if (dirty && !fixedScale) {
    if (raw > 0.030) { fastFrames = 0; if (++slowFrames > 4 && scale > 0.40) { scale = Math.max(0.40, scale * 0.85); slowFrames = 0; } }
    else if (raw < 0.019) { slowFrames = 0; if (++fastFrames > 90 && scale < 1) { scale = Math.min(1, scale * 1.12); fastFrames = 0; } }
  }
  if (dirty) { dirty = false; try { draw(); sync(); loaded(gl); } catch (e) { oops(e); } }
  if (st.play || fly) kick(); else { last = 0; if (scale < 1 && !fixedScale && !dirty) { scale = 1; dirty = true; kick(); } }      // at rest: once more, sharp
}
const touch = () => { dirty = true; kick(); };
function oops(e) { console.error(e); if (broken) return; broken = true; fly = null; st.play = false; $('oops').hidden = false; }
function zoomTo(z) { z = clamp(z, 0, LAST); if (reduced) { fly = null; st.z = z; zoomAt = performance.now(); zNew = true; } else fly = { to: z }; touch(); }
function setZoom(z) { fly = null; zoomAt = performance.now(); zNew = true; st.z = clamp(z, 0, LAST); touch(); }
function togglePlay() { st.play = !st.play; touch(); }

// ---- the finger on the glass: it is there while it is held there, and lifts when it is let go
const LOW = (TOP + 1.3) / OUT;               // as low as a finger can go before it meets the table
function setDir(d) { d = unit(d); if (d[1] < LOW) { const r = Math.hypot(d[0], d[2]) || 1, k = Math.sqrt(1 - LOW * LOW) / r; d = [d[0] * k, LOW, d[2] * k]; } F.dir = d; S.finger.dir = d; }
function hold(on, by) { F.want = on; if (on) { F.by = by; F.show = by === 'finger' ? 0 : 1; st.play = true; if (reduced) F.gap = 0; } touch(); }
// the place on the near side of the glass under a point on the screen, or the nearest place on its edge
function under(x, y, edge) {
  aim(st.z); const a = ((x / W * 2 - 1) - view.cx) * TAN * view.asp, b = ((1 - y / H * 2) - view.cy) * TAN, d = unit([0, 1, 2].map((c) => view.fw[c] + view.rt[c] * a + view.up[c] * b)), t = -dot(view.cam, d), p = view.cam.map((v, c) => v + d[c] * t), q = Math.hypot(...p);
  if (q > OUT) return edge ? unit(p) : null; const k = t - Math.sqrt(OUT * OUT - q * q); return unit(view.cam.map((v, c) => v + d[c] * k));
}
// With the keyboard on the globe, the arrow keys put the finger there and move it. It lifts with Escape, or when the keyboard goes elsewhere.
cv.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') { if (F.by === 'keys') hold(false); return; }
  const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d || st.z >= REAL || fly || broken) return; e.preventDefault(); if (F.want) slide(d[0] * 0.12, d[1] * 0.12); else hold(true, 'keys');
});
cv.addEventListener('focus', () => touch()); cv.addEventListener('blur', () => { if (F.want && F.by === 'keys') hold(false); touch(); });
let stickOff = 0;                            // a stick at rest lifts the finger after a moment
function byStick(x, y) { clearTimeout(stickOff); stickOff = setTimeout(() => { if (F.want && F.by === 'stick') hold(false); }, 900); if (F.want) slide(x, y); else if (st.z < REAL && !fly) hold(true, 'stick'); }
function slide(x, y) { if (!F.want || st.z >= REAL) return; const n = F.dir, d = n.map((v, c) => v + view.rt[c] * x + view.up[c] * y); if (dot(unit(d), view.fw) < 0.1) setDir(d); touch(); }

// ---- controls
NAMES.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.dataset.i = i; b.style.left = (i / LAST * 100) + '%'; b.addEventListener('click', () => zoomTo(i)); $('stops').append(b);
  const t = document.createElement('i'); t.style.left = (i / LAST * 100) + '%'; $('zticks').append(t);
});
for (const t of TRIES) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t.text; b.dataset.e = t.eV; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { st.eV = t.eV; st.q = 0; run1 = tryOf(st.eV); m1 = moment(run1, 0); st.play = true; skipping = ''; touch(); }); $('tries').append(b); }
$('zoom').addEventListener('input', (e) => setZoom(+e.target.value));
$('zoom').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); setZoom(st.z + d * 0.05); });
$('play').addEventListener('click', togglePlay);
cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.z - e.deltaY * (e.deltaMode ? 0.03 : 0.0012)); }, { passive: false });
// One finger on the globe touches the glass. Two fingers on the picture work the Zoom slider, and it follows: one full spread is about
// one scale. While the browser's own zoom is in, the pinch is left to the browser, so that there is always a way back out.
const fingers = new Map(); let span = 0, press = null;
const pageZoomed = () => (window.visualViewport ? visualViewport.scale : 1) > 1.01, leavePinch = () => cv.classList.toggle('pagezoom', pageZoomed());
if (window.visualViewport) { visualViewport.addEventListener('resize', leavePinch); leavePinch(); }
const spanOf = () => { const [a, b] = [...fingers.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
function lift() { if (press === null) return; press = null; hold(false); }
cv.addEventListener('pointerdown', (e) => {
  const byTouch = e.pointerType === 'touch'; if (byTouch) { fingers.set(e.pointerId, [e.clientX, e.clientY]); span = fingers.size === 2 ? spanOf() : 0; if (fingers.size > 1) { lift(); return; } } else if (e.button) return;
  if (st.z >= REAL || fly || broken) return; const d = under(e.clientX, e.clientY, false); if (!d) return; press = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer has gone */ } setDir(d); hold(true, byTouch ? 'finger' : 'mouse');
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId === press && fingers.size < 2) { setDir(under(e.clientX, e.clientY, true)); touch(); }
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size !== 2 || pageZoomed()) { span = 0; return; }
  const d = spanOf(); if (span) setZoom(st.z + Math.log(d / span) * 0.9); span = d;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, (e) => { if (e.pointerId === press) lift(); if (fingers.delete(e.pointerId)) span = 0; });
$('reload').addEventListener('click', () => location.reload());
touchSliders({ zoom: { glideTo: zoomTo } });
gamepad({
  look: { label: 'Move the finger on the glass', move(x, y, dt) { byStick(x * 1.6 * dt, -y * 1.6 * dt); } },
  zoom: { move(v, dt) { setZoom(st.z + v * 0.9 * dt); } },
  prev: { label: 'Zoom out to the scale before', press: () => zoomTo(Math.ceil((fly ? fly.to : st.z) - 1e-6) - 1) },
  next: { label: 'Zoom in to the next scale', press: () => zoomTo(Math.floor((fly ? fly.to : st.z) + 1e-6) + 1) },
});
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); broken = true; $('oops').hidden = false; });
cv.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('resize', measure);
addEventListener('hashchange', () => { if (readHash()) { fly = null; touch(); } });
document.fonts?.ready.then(measure);

readHash();
{ const k = +new URLSearchParams(location.search).get('res'); if (k > 0) fixedScale = k; }
if (!reduced) st.play = true;
measure(); setTimeout(atoms, 300);      // the atoms are placed while the globe is on the screen
// for the tests: a coarser picture, a flight ended at once, a redraw that waits for the graphics card
window.__plasma = { st, view, drawn, stops: STOPS, model: M, S, F, slowAt, instAt, show, tryOf, moment, pair, balls, free: () => free, hold, setDir, under, get spot() { return spot; }, get hero() { return hero; }, get skipping() { return skipping; }, get info() { return picture.info; },
  redraw() { if (broken) return; draw(); sync(); gl.finish(); }, get busy() { return !!(fly || st.play); },
  settle() { if (fly) { st.z = fly.to; fly = null; } zoomAt = -1e9; touch(); }, set(z, o = {}) { if (broken) return; st.z = z; fly = null; rate = 0; for (const k in o) st[k] = o[k]; if ('eV' in o || 'q' in o) { run1 = tryOf(st.eV); m1 = moment(run1, st.q); skipping = z > 2.8 ? m1.skipping : ''; } else skipping = ''; if ('at' in o) { findSpot(); if (!spot) pickHero(), findSpot(); aim(z); st.ph = ((spot.t + o.at) % M.PERIOD + M.PERIOD) % M.PERIOD; } draw(); sync(); gl.finish(); },
  step(dt) { run(dt); draw(); sync(); gl.finish(); }, get scale() { return fixedScale || scale; } };
