// Colored shadows: the controller. One number, the zoom, sets how close the picture is: 0 is the room, 3 is a patch of cones at the back of one eye.
// The visitor moves the hand, chooses the place on the wall that the person looks at, and sets the lamps. Everything on the screen follows from those.
import * as M from './model.js?v=99e01544';
import { unpack } from './body.js?v=99e01544';
import { figure, inside, HAND } from './figure.js?v=99e01544';
import { scene } from './scene.js?v=99e01544';
import { photons } from './eye.js?v=99e01544';
import { chart, hueOf } from './chart.js?v=99e01544';
import { STOPS as NAMES, MIXES, TIME, caption, numbers, note, chartWords, mixName, stateOf, colorName } from './words.js?v=99e01544';
import { gamepad } from '../gamepad/gamepad.js?v=99e01544';
import { touchSliders } from '../touch/slider.js?v=99e01544';

const { clamp, mix, smooth, sub, add, dot, cross, unit, len, START } = M;
const $ = (id) => document.getElementById(id), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STAMP = '99e01544';      // written by tests/stamp.mjs
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], D = Math.PI / 180;

const LAST = 3, SHOWN = 240, WHITE = M.catches([1 + M.STRAY_WALL, 1 + M.STRAY_WALL, 1 + M.STRAY_WALL]);      // the cones near enough to the middle to show their photons; what the cones catch from the white wall
const HOLD = 450;                            // ms after the zoom last moved before time runs again
const st = { z: 0, hand: [-0.32, 1.57], d: 0.37, spot: [-0.35, 1.36], on: [START, START, START], apart: M.APART, play: false, one: false, t: 0 };      // t: seconds that time has run on the screen
let B = null, F = null, picture = null, P = null;      // the person, where everything is, what draws it, the photons
let now1 = null, spots = Array(8).fill(null);          // the light at the place looked at; where each mix is on the wall
let W = 1, H = 1, free = { x: 0, y: 0, w: 1, h: 1 }, wide = true;
let scale = 1, fixedScale = 0, raf = 0, last = 0, dirty = true, broken = false, fly = null, zoomAt = -1e9, zNew = false, slowFrames = 0, fastFrames = 0, calm = 0;
const view = { cam: [0, 0, 0], fw: [0, 0, -1], rt: [1, 0, 0], up: [0, 1, 0], at: [0, 0, 0], height: 1, k: 1, cx: 0, cy: 0, dist: 1, tan: 1 }, cast = { key: '', n: 0, look: '', m: 0 };
const drawChart = chart($('chart'));
function oops(e, text) { console.error(e); if (broken) return; broken = true; fly = null; st.play = false; if (text) $('oopsText').textContent = text; $('oops').hidden = false; }

// ---- what is where, for the present hand, place and lamps
let figKey = '';
function work(n = 24) {
  const key = `${st.hand}|${st.d}|${st.spot}|${st.on}|${st.apart}|${n}`; if (key === figKey) return; figKey = key; F.set(st); const p = F.near(st.spot); if (p !== st.spot) { st.spot = p; F.set(st); }
  const { open, a } = F.light(st.spot, st.on, n), sum = [0, 1, 2].map((i) => st.on[i] / START), full = sum.map((v, i) => v * (M.lands(i, [...st.spot, 0], [0, 0, 1], st.apart) + M.STRAY_WALL)), alone = M.alone(a);
  now1 = { open, a, full, wall: sum.map((v) => v * (1 + M.STRAY_WALL)), state: stateOf(open, st.on), alone, catches: M.catches(a), away: len(sub([...st.spot, 0], F.eye.at)) };
}
const single = () => (st.one && now1.alone && now1.state.some((s) => s === 'on' || s === 'part') ? now1.alone : null);
// The places for the buttons. A lamp that is off lights nothing, so whether something blocks it makes no difference.
function findSpots() {
  const all = F.places(), on = st.on.reduce((s, v, i) => s + (v >= 0.02 ? 1 << i : 0), 0);
  spots = all.map((_, m) => (m & ~on ? null : all.map((q, k) => ((k & on) === m ? q : null)).reduce((a, q) => (q && (!a || q.score > a.score) ? q : a), null)));
}

// ---- the camera. For each scale: what it looks at, from which side, how far off, and what must fit in the free part of the screen (m).
function stopAt(k) {
  const e = F.eye, inEye = (az, el) => add(add(e.x.map((v) => v * Math.sin(az) * Math.cos(el)), e.y, Math.sin(el)), e.z, Math.cos(az) * Math.cos(el));
  if (k === 0) { const at = [-0.05, 1.42, 1.46], cam = [3.45, 1.50, 2.45]; return { at, dir: unit(sub(cam, at)), dist: len(sub(cam, at)), w: 3.75, h: 2.75 }; }
  if (k === 1) { const c = M.shadowOf(2, F.T.hand, st.apart), at = lerp3([c[0] + 0.03, c[1] + 0.04, 0], F.T.hand, 0.30), cam = [0.27, 1.63, F.T.z - 0.03]; return { at, dir: unit(sub(cam, at)), dist: len(sub(cam, at)), w: 0.50 + 1.25 * M.shift(st.d, st.apart) + 0.50 * st.d, h: 0.50 + 0.50 * st.d }; }
  if (k === 2) return { at: add(e.at, e.z, -0.0002), dir: inEye(62 * D, 15 * D), dist: 0, w: 0.0290, h: 0.0265 };
  return { at: add(e.at, e.z, -(M.RETINA + 0.012) / 1000), dir: inEye(66 * D, 17 * D), dist: 0, w: 104e-6, h: 60e-6 };
}
const NARROW = 0.24;                         // the camera's own angle at the last two scales (the tangent of half of it, for the free part)
function aim(z) {
  const i = Math.min(LAST - 1, Math.floor(z)), f = z - i, [a, b] = [stopAt(i), stopAt(i + 1)], tall = (s) => Math.max(s.h, s.w * free.h / free.w), off = (s) => s.dist || tall(s) / 2 / NARROW, ha = tall(a), hb = tall(b), h = Math.exp(mix(Math.log(ha), Math.log(hb), f));
  // the point looked at moves over as the view narrows, at the same rate as the width, so that nothing swings across the picture
  const s = Math.abs(ha - hb) < 1e-9 ? f : (ha - h) / (ha - hb), t = smooth(0, 1, f), side = (d) => [Math.atan2(d[0], d[2]), Math.asin(clamp(d[1], -1, 1))], [az, el] = [side(a.dir), side(b.dir)].reduce((p, q) => [mix(p[0], q[0], t), mix(p[1], q[1], t)]), dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  view.at = add(b.at, sub(a.at, b.at), i === 1 ? (1 - s) ** 2 : 1 - s); view.dist = Math.exp(mix(Math.log(off(a)), Math.log(off(b)), f)); view.height = h * H / free.h; view.tan = view.height / 2 / view.dist; view.k = H / view.height;
  view.cam = add(view.at, dir, view.dist); view.fw = dir.map((v) => -v); view.rt = unit(cross(view.fw, [0, 1, 0])); view.up = cross(view.rt, view.fw);
  view.cx = (free.x + free.w / 2) / W * 2 - 1; view.cy = 1 - (free.y + free.h / 2) / H * 2; view.asp = W / H; view.w = cv.width; view.h = cv.height; view.dpr = cv.width / W;
}
function sizeCanvas() {
  const dpr = Math.min(devicePixelRatio || 1, 2) * (fixedScale || scale), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}

// ---- the lines of light. From each lamp to the place looked at, or to whatever stops them; then on to the eye, over the whole pupil.
const LAMP_COLOR = M.LAMPS.map((_, i) => { const a = [0, 0, 0]; a[i] = 1; const c = M.onScreen(a), m = Math.max(...c); return c.map((v) => v / m); });
const HEIGHTS = [-1.75, -1.4, -1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05, 1.4, 1.75];      // where on the front of the eye the drawn rays land (mm)
let bare = false;                            // for the tests: no lines and no ring, only what the light itself shows
const drawn = { z: -1, t: -1 };               // what the picture on the screen shows
function lines() {
  if (bare) return [];
  const out = [], z = st.z, p = [...st.spot, 0], rel = (q) => sub(q, view.cam), wd = clamp(1.0 + 0.25 * view.dpr, 1, 1.6) * 0.75; if (st.on.every((v) => v < 0.02)) return out;
  const far = 1 - smooth(1.5, 1.85, z); if (far > 0) for (let i = 0; i < 3; i++) { if (st.on[i] < 0.02) continue; const q = M.lampAt(i, st.apart), from = add(p, sub(q, p), 0.004), s = F.S.hit(p, q), end = s < 1 ? lastHit(q, p) : from; out.push({ a: rel(q), b: rel(end), w: wd, c: LAMP_COLOR[i], s: 0.62 * far * Math.sqrt(clamp(st.on[i] / START, 0, 1.4)), fade: 0 }); }
  const lit = [0, 1, 2].filter((i) => now1.a[i] > 0.06 * Math.max(...now1.a) && now1.a[i] > 0.05), show = 1 - smooth(2.80, 2.95, z); if (!lit.length || show <= 0) return out;
  // Every lamp's light goes to every part of the pupil. The lines take turns, so that each lamp's light can be followed.
  // Where they lie closer together than they are wide, their light adds up, so there they take the color of the place.
  const e = F.eye, close = smooth(1.35, 1.8, z), base = sub(e.at, view.cam), x = view.height * 0.0018 * smooth(2.0, 2.4, z), put = ([h, w]) => add(add(add(base, e.y, h / 1000), e.z, w / 1000), e.x, x), D0 = now1.away * 1000, w = wd * mix(0.7, 1, close);
  const all = one1 ? one1.css : M.onScreen(now1.a), top = Math.max(...all), sum = all.map((v) => v / top), s = show * mix(0.22, 0.85, close) * Math.sqrt(clamp(Math.max(...now1.a), 0, 1.4)), LEG = [...Array.from({ length: 17 }, (_, j) => 1 - 0.8 ** j), 1];
  HEIGHTS.forEach((h, k) => {
    const own = one1 ? sum : LAMP_COLOR[lit[k % lit.length]], line = (a, b, gap) => { const t = smooth(0.8, 3.2, gap * view.k / 1000 * view.dpr / (2 * w)); out.push({ a, b, w, c: own.map((v, i) => mix(sum[i], v, t)), s, fade: 0 }); };
    const [p0, p1, p2] = M.ray(h, D0).at.map(put); line(rel(p), p0, 0.35); line(p0, p1, 0.35);
    for (let j = 0; j < LEG.length - 1; j++) { const at = (f) => lerp3(p1, p2, f); line(at(LEG[j]), at(LEG[j + 1]), 0.33 * (1 - (LEG[j] + LEG[j + 1]) / 2)); }
  });
  return out;
}
let one1 = null;
const lastHit = (q, p) => add(q, sub(p, q), Math.max(0, F.S.hit(q, p)));      // the first thing that a lamp's light meets
function streaks(show) {      // each line is one photon on its way in, left on the screen for a moment
  const out = [], e = F.eye, base = sub(add(e.at, e.z, -M.RETINA / 1000), view.cam), put = (x, y, w) => add(add(add(base, e.x, x * 1e-6), e.y, y * 1e-6), e.z, -w * 1e-6), wd = clamp(view.dpr, 1, 2) * 0.62;
  for (const p of P.live) { const s = show * (1 - p.age / P.LIFE) ** 1.3 * 0.75, c = p.lamp < 0 ? one1?.css || [1, 1, 1] : LAMP_COLOR[p.lamp], L = 70; out.push({ a: put(p.x + p.dx * L, p.y + p.dy * L, -L), b: put(p.x, p.y, 0), w: wd, c, s: s * 0.8, fade: 0.7 }); out.push({ a: put(p.x, p.y, 0), b: put(p.ex, p.ey, p.w), w: wd * 1.3, c, s, fade: 0 }); }
  return out;
}

// ---- drawing
let moving = false;
function draw() {
  sizeCanvas(); work(moving ? 12 : 24); aim(st.z); const z = st.z, ck = `${st.hand}|${st.d}|${st.apart}|${F.yaw.toFixed(4)}|${F.pitch.toFixed(4)}`, soft = clamp(M.blur(st.d) / 0.07), n = Math.round((moving ? mix(9, 24, soft) : mix(40, 80, soft)) * (fixedScale && fixedScale < 0.9 ? 0.45 : 1)); if (cast.key !== ck || cast.n < n) { picture.cast(F.T, st.apart, n); cast.key = ck; cast.n = n; }
  one1 = single(); if (one1) one1.css = hueOf(one1.nm); const mixNow = new Float32Array(9); for (let i = 0; i < 3; i++) for (let c = 0; c < 3; c++) mixNow[3 * i + c] = M.RGB[i][c] * st.on[i] / START * M.EXPOSE;
  if (z > 1.1) { const lk = `${ck}|${st.spot}|${st.on}`, m = moving ? 2 : fixedScale && fixedScale < 0.9 ? 6 : 12; if (cast.look !== lk || cast.m < m) { picture.look(F.eye, [...st.spot, 0], mixNow, m); cast.look = lk; cast.m = m; } }
  const fadeHead = smooth(1.5, 1.8, z), e = F.eye, lit = [0, 1, 2].map((i) => 0.55 * M.lands(i, [st.spot[0] * 0.5, 1.4, 0], [0, 0, 1], st.apart)), cones = smooth(2.85, 2.92, z), steady = one1 ? one1.catches : now1.catches, level = steady.map((v, k) => clamp(v / WHITE[k], 0, 1.5)), run = smooth(2.84, 2.96, z);
  picture.draw(view, { mix: mixNow, room: 1 - 0.8 * smooth(1.6, 1.95, z), hole: [...e.at, fadeHead], shut: 1 - fadeHead, eyes: [{ ...F.left, whole: true, show: 1 - fadeHead }, { ...e, show: 1 }], half: 1 - smooth(2.2, 2.5, z), patch: cones, lit, spill: 0.055 * (1 - smooth(1, 1.6, z)),
    ring: z < 1.9 && !bare ? { at: st.spot, r: Math.max(0.011, 9 / view.k * 1.0), px: Math.max(0.011, 9 / view.k) * view.k * view.dpr, show: 1 - smooth(1.5, 1.85, z) } : null, lines: [...lines(), ...(run > 0 ? streaks(run) : [])], glow: P.glow, level }); drawn.z = z; drawn.t = st.t;
}

// ---- the panel
const shown = {}, set = (id, text) => { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } };
const fmtLen = (m) => { const [k, u] = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm']].find(([k]) => m >= k * 0.999) || [1e-6, 'µm']; return `${+(m / k).toPrecision(1)} ${u}`; };
function scaleBar() {      // as far as Shadows it measures the wall, at the place looked at
  const wall = H / 2 / view.tan / dot(sub([...st.spot, 0], view.cam), view.fw), k = wall > 0 && st.z < 1.5 ? Math.exp(mix(Math.log(wall), Math.log(view.k), smooth(1.05, 1.5, st.z))) : view.k, want = 96 / k, e = Math.pow(10, Math.floor(Math.log10(want))), n = want / e >= 5 ? 5 : want / e >= 2 ? 2 : 1, l = n * e;
  $('scaleBar').style.width = (l * k).toFixed(1) + 'px'; const text = fmtLen(l) + (st.z < 1.25 ? ' on the wall' : ''); set('scaleText', text); return text;
}
const inches = (m) => { const v = m / 0.0254; return v < 24 ? `${Math.round(v)} in` : `${(v / 12).toFixed(1)} ft`; };
function slide(id, v, text) { const e = $(id); if (Math.abs(+e.value - v) > +e.step * 0.6) e.value = v; const lo = +e.min, hi = +e.max, p = `${((clamp(v, lo, hi) - lo) / (hi - lo) * 100).toFixed(2)}%`; if (shown[`p${id}`] !== p) { shown[`p${id}`] = p; e.style.setProperty('--v', p); } if (text !== undefined) { set(`${id}V`, text); if (shown[`t${id}`] !== text) { shown[`t${id}`] = text; e.setAttribute('aria-valuetext', text); } } }
function sync() {
  const i = Math.round(st.z), bar = scaleBar(), said = `${NAMES[i]}, scale bar ${bar}`; slide('zoom', st.z); if (shown.said !== said) { shown.said = said; $('zoom').setAttribute('aria-valuetext', said); }
  if (shown.stop !== i) { shown.stop = i; for (const b of $('stops').children) b.setAttribute('aria-current', String(+b.dataset.i === i)); [...$('zticks').children].forEach((t, k) => t.classList.toggle('on', k === i)); $('coneRow').hidden = $('pickRow').hidden = i < 3; $('nums').classList.toggle('kinds', i === 3); set('chartCap', chartWords(i)); $('chart').setAttribute('aria-label', chartWords(i)); set('note', note(i)); set('capScale', NAMES[i]); }
  const pl = st.play ? 'Pause' : 'Play'; if (shown.play !== pl) { shown.play = pl; $('play').setAttribute('aria-pressed', String(st.play)); $('play').setAttribute('aria-label', pl); }
  M.LAMPS.forEach((l, k) => slide(`on${k}`, st.on[k], `${Math.round(100 * st.on[k])}%`)); slide('far', st.d, inches(st.d)); slide('apart', st.apart, inches(st.apart));
  const o1 = single(), o = { ...now1, one: o1, white: WHITE, catches: o1 ? o1.catches : now1.catches }, look = colorName(now1.a), key = `${i}|${o.state}|${o.open}|${look}|${colorName(o.wall)}|${!!o.one}|${o.alone && Math.round(o.alone.nm)}|${i === 3 ? o.catches.map((v) => v.toPrecision(3)) : ''}|${i === 2 ? o.away.toFixed(2) : ''}|${st.on}`;
  if (shown.cap !== key) { shown.cap = key; const [a, b] = caption(i, o); set('capTitle', a); set('capBody', b); numbers(i, o).forEach(([v, k], n) => { set(`n${n + 1}v`, v); set(`n${n + 1}k`, k); }); drawChart(i, o); }
  const css = M.css(M.onScreen(now1.a)); if (shown.dot !== css) { shown.dot = css; $('dot').style.background = css; }
  const bits = o.state.reduce((s, v, k) => s + (v === 'on' ? 1 << k : 0), 0), pure = !o.state.includes('part'), sk = `${bits}|${pure}|${spots.map((s) => (s ? 1 : 0))}|${st.on}`;
  if (shown.sw !== sk) { shown.sw = sk; for (const b of $('mixes').children) { const m = +b.dataset.m, a = [0, 1, 2].map((k) => st.on[k] / START * ((m >> k & 1) + M.STRAY_WALL)), real = [0, 1, 2].every((k) => !(m >> k & 1) || st.on[k] >= 0.02); b.firstChild.style.background = M.css(M.onScreen(a)); b.disabled = !(real && spots[m]); b.setAttribute('aria-pressed', String(pure && real && m === bits)); } }
  const can = !!o.alone && o.state.some((s) => s === 'on' || s === 'part'), ok = `${can}|${!!o.one}`; if (shown.one !== ok) { shown.one = ok; $('asOne').disabled = !can; $('asOne').setAttribute('aria-pressed', String(!!o.one)); $('asMix').setAttribute('aria-pressed', String(!o.one)); }
  const tab = st.z < 1.6 ? 0 : -1; if (cv.tabIndex !== tab) cv.tabIndex = tab; const ring = !(st.z < 1.6 && cv.matches(':focus-visible')); if ($('ring').hidden !== ring) $('ring').hidden = ring; if (!ring) handRing();
  writeHash();
}
const project = (p) => { const d = sub(p, view.cam), w = dot(d, view.fw); return [(view.cx + dot(d, view.rt) / w / view.tan / view.asp + 1) * W / 2, (1 - view.cy - dot(d, view.up) / w / view.tan) * H / 2, w]; };
function handRing() { const [x, y, w] = project(F.T.hand), r = Math.max(24, 0.115 / w / view.tan * H / 2); Object.assign($('ring').style, { width: `${(2 * r).toFixed(1)}px`, height: `${(2 * r).toFixed(1)}px`, transform: `translate(${(x - r).toFixed(1)}px,${(y - r).toFixed(1)}px)` }); }
let hashAt = 0, hashLate = 0;
function writeHash() { const now = performance.now(); if (now - hashAt < 400) { clearTimeout(hashLate); hashLate = setTimeout(writeHash, 420); return; } hashAt = now; const h = `#z=${st.z.toFixed(3)}`; if (location.hash !== h) history.replaceState(null, '', h); }
function readHash() { const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('z') || !isFinite(+q.get('z'))) return false; st.z = clamp(+q.get('z'), 0, LAST); return true; }

// ---- time. Only photons move by themselves, and only close to the cones.
function measure() {
  W = innerWidth; H = innerHeight; wide = W >= 900 || (W > H && H <= 520); const pr = $('panel').getBoundingClientRect();
  free = wide ? { x: pr.right + 8, y: 0, w: Math.max(80, W - pr.right - 8), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, pr.top) }; touch();
}
function kick() { if (!raf && !broken) raf = requestAnimationFrame(frame); }
function run(dt) { if (st.z > 2.84) { st.t += dt; P.run(dt, now1.a, single()); } }
const alive = () => st.play && st.z > 2.84;
function frame(now) {
  raf = 0; if (broken || !picture) return;
  const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, raw), zooming = !!fly || now - zoomAt < HOLD || zNew; last = now; zNew = false;
  if (fly) { const d = fly.to - st.z, step = Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(0.28, Math.abs(d) * 1.7)); st.z += step; if (Math.abs(fly.to - st.z) < 1e-4) { st.z = fly.to; fly = null; zoomAt = now; } dirty = true; }
  if (alive() && !zooming) { run(dt); dirty = true; }
  // draw smaller when frames are slow, larger again when they are quick
  if (dirty && !fixedScale) {
    if (raw > 0.030) { fastFrames = 0; if (++slowFrames > 4 && scale > 0.45) { scale = Math.max(0.45, scale * 0.85); slowFrames = 0; } }
    else if (raw < 0.019) { slowFrames = 0; if (++fastFrames > 90 && scale < 1) { scale = Math.min(1, scale * 1.12); fastFrames = 0; } }
  }
  if (dirty) { dirty = false; try { draw(); sync(); } catch (e) { oops(e); } }
  if (alive() || fly) kick(); else last = 0;
}
// after a change: once more with sharp shadows, and look for the mixes on the wall again
function settle() { clearTimeout(calm); calm = 0; moving = false; if (!F) return; if (!fly && !alive() && !fixedScale) scale = 1; work(); findSpots(); dirty = true; kick(); }
const touch = () => { dirty = true; kick(); };
function changed() { moving = true; clearTimeout(calm); calm = setTimeout(settle, 170); touch(); }
function zoomTo(z) { z = clamp(z, 0, LAST); if (reduced) { fly = null; st.z = z; zoomAt = performance.now(); zNew = true; } else fly = { to: z }; changed(); }
function setZoom(z) { fly = null; zoomAt = performance.now(); zNew = true; st.z = clamp(z, 0, LAST); changed(); }
function togglePlay() { st.play = !st.play; touch(); }

// ---- the hand and the place looked at
function moveHand(x, y) { st.hand = [x, y]; if (F) { F.set(st); st.hand = [F.T.hand[0], F.T.hand[1]]; } changed(); }      // it goes only where the arm reaches
function lookAtPlace(p) { st.spot = inside(p); changed(); }
const rayAt = (x, y) => { const a = ((x / W * 2 - 1) - view.cx) * view.tan * view.asp, b = ((1 - y / H * 2) - view.cy) * view.tan; return unit([0, 1, 2].map((c) => view.fw[c] + view.rt[c] * a + view.up[c] * b)); };
const onPlane = (d, z) => { const t = (z - view.cam[2]) / d[2]; return t > 0 && t < 12 ? add(view.cam, d, t) : null; };
// what is under a point on the screen: the hand and forearm, the wall, or neither. A finger may miss the hand by a little.
function under(x, y, slack = 0) {
  if (!F || st.z > 1.6) return null; const near = [[0, 0], ...(slack ? [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] : [])]; let first = null;
  for (const [a, b] of near) { const d = rayAt(x + a * slack, y + b * slack), t = F.S.hit(view.cam, add(view.cam, d, 9)); if (t < 1) { const k = F.S.T[3 * F.S.last] * 5; if (B.W[k + 4] + B.W[k + 3] > 0.5) return { what: 'hand' }; if (!first) first = { what: '' }; } else if (!first) { const p = onPlane(d, 0); first = p && Math.abs(p[0]) < M.WALL.w / 2 && p[1] > 0.02 && p[1] < M.WALL.h ? { what: 'wall', p } : { what: '' }; } }
  return first;
}
cv.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !F || st.z > 1.6) return; const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault();
  if (e.shiftKey) lookAtPlace([st.spot[0] + d[0] * 0.012, st.spot[1] + d[1] * 0.012]); else moveHand(st.hand[0] + d[0] * 0.015, st.hand[1] + d[1] * 0.015);
});
cv.addEventListener('focus', touch); cv.addEventListener('blur', touch);

// ---- controls
NAMES.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.dataset.i = i; b.style.left = (i / LAST * 100) + '%'; b.addEventListener('click', () => zoomTo(i)); $('stops').append(b);
  const t = document.createElement('i'); t.style.left = (i / LAST * 100) + '%'; $('zticks').append(t);
});
for (const m of MIXES) { const b = document.createElement('button'); b.type = 'button'; b.dataset.m = m; b.append(document.createElement('i')); b.setAttribute('aria-label', mixName(m)); b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { if (spots[m]) lookAtPlace(spots[m].p); }); $('mixes').append(b); }
$('zoom').addEventListener('input', (e) => setZoom(+e.target.value));
$('zoom').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); setZoom(st.z + d * 0.05); });
for (let k = 0; k < 3; k++) $(`on${k}`).addEventListener('input', (e) => { st.on[k] = +e.target.value; changed(); });
$('far').addEventListener('input', (e) => { st.d = clamp(+e.target.value, ...HAND.d); changed(); });
$('apart').addEventListener('input', (e) => { st.apart = +e.target.value; changed(); });
$('play').addEventListener('click', togglePlay); $('time').textContent = TIME;
$('asMix').addEventListener('click', () => { st.one = false; touch(); }); $('asOne').addEventListener('click', () => { st.one = true; touch(); });
cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.z - e.deltaY * (e.deltaMode ? 0.03 : 0.0012)); }, { passive: false });
// One finger moves the hand, or chooses a place on the wall. Two fingers on the picture work the Zoom slider, and it follows: one full spread is
// about one scale. While the browser's own zoom is in, the pinch is left to the browser, so that there is always a way back out.
const fingers = new Map(); let span = 0, press = null;      // press: { id, what, from: where the hand's sheet was pressed, hand }
const pageZoomed = () => (window.visualViewport ? visualViewport.scale : 1) > 1.01, leavePinch = () => cv.classList.toggle('pagezoom', pageZoomed());
if (window.visualViewport) { visualViewport.addEventListener('resize', leavePinch); leavePinch(); }
const spanOf = () => { const [a, b] = [...fingers.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
cv.addEventListener('pointerdown', (e) => {
  const byTouch = e.pointerType === 'touch'; if (byTouch) { fingers.set(e.pointerId, [e.clientX, e.clientY]); span = fingers.size === 2 ? spanOf() : 0; if (fingers.size > 1) { press = null; return; } } else if (e.button) return;
  if (!F || fly || broken) return; const u = under(e.clientX, e.clientY, byTouch ? 20 : 0); if (!u || !u.what) return; const p = u.what === 'hand' ? onPlane(rayAt(e.clientX, e.clientY), F.T.hand[2]) : u.p; if (!p) return;
  try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer has gone */ } press = { id: e.pointerId, what: u.what, from: p, hand: [...st.hand] }; cv.dataset.over = u.what === 'hand' ? 'held' : 'wall'; if (u.what === 'wall') lookAtPlace(p);
});
cv.addEventListener('pointermove', (e) => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (press && e.pointerId === press.id && fingers.size < 2) { const d = rayAt(e.clientX, e.clientY), p = onPlane(d, press.what === 'hand' ? F.T.hand[2] : 0); if (p) { if (press.what === 'hand') moveHand(press.hand[0] + p[0] - press.from[0], press.hand[1] + p[1] - press.from[1]); else lookAtPlace(p); } return; }
  if (!press && e.pointerType === 'mouse') { const u = under(e.clientX, e.clientY), w = u?.what || ''; if (cv.dataset.over !== w) cv.dataset.over = w; }
  if (fingers.size !== 2 || pageZoomed() || !fingers.has(e.pointerId)) { span = 0; return; }
  const d = spanOf(); if (span) setZoom(st.z + Math.log(d / span) * 0.9); span = d;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, (e) => { if (press && e.pointerId === press.id) { press = null; cv.dataset.over = ''; } if (fingers.delete(e.pointerId)) span = 0; });
$('reload').addEventListener('click', () => location.reload());
touchSliders({ zoom: { glideTo: zoomTo } });
gamepad({
  look: { label: 'Move the hand', move(x, y, dt) { if (F && st.z < 1.6) moveHand(st.hand[0] + x * 0.35 * dt, st.hand[1] - y * 0.35 * dt); } },
  zoom: { move(v, dt) { setZoom(st.z + v * 0.9 * dt); } },
  prev: { label: 'Zoom out to the scale before', press: () => zoomTo(Math.ceil((fly ? fly.to : st.z) - 1e-6) - 1) },
  next: { label: 'Zoom in to the next scale', press: () => zoomTo(Math.floor((fly ? fly.to : st.z) + 1e-6) + 1) },
});
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); broken = true; $('oops').hidden = false; });
cv.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('resize', measure);
addEventListener('hashchange', () => { if (readHash()) { fly = null; changed(); } });
document.fonts?.ready.then(measure);

readHash(); { const k = +new URLSearchParams(location.search).get('res'); if (k > 0) fixedScale = k; }
if (!reduced) st.play = true;
measure();
async function start() {
  if (!gl) throw new Error('This browser does not offer WebGL 2.');
  const r = await fetch(new URL(`../../shadows/data/body.bin${STAMP ? `?v=${STAMP}` : ''}`, import.meta.url)); if (!r.ok) throw new Error('body.bin did not load');
  B = unpack(await r.arrayBuffer()); F = figure(B); picture = scene(gl, B, !(fixedScale && fixedScale < 0.9)); P = photons(picture.cones, SHOWN);
  F.set(st); findSpots(); if (spots[3]) st.spot = spots[3].p; settle();
}
const ready = start().catch((e) => oops(e, 'The 3D picture could not start on this device.'));
// for the tests: a coarser picture, a flight ended at once, a redraw that waits for the graphics card
window.__shadows = { st, view, drawn, model: M, set bare(v) { bare = v; }, slow: M.SLOW, ready, free: () => free, under, project, moveHand, lookAtPlace, get F() { return F; }, get B() { return B; }, get now() { return now1; }, get spots() { return spots; }, get P() { return P; }, get info() { return picture?.info; }, get picture() { return picture; }, gl,
  redraw() { if (broken) return; draw(); sync(); gl.finish(); }, get busy() { return !!(fly || alive() || calm || !picture); }, still: () => !!picture && !fly && !calm && !moving,
  settle() { if (fly) { st.z = fly.to; fly = null; } zoomAt = -1e9; settle(); }, set(z, o = {}) { if (broken) return; fly = null; st.z = z; Object.assign(st, o); if ('mix' in o) { moving = false; F.set(st); findSpots(); if (spots[o.mix]) st.spot = spots[o.mix].p; } delete st.mix; delete st.quick; moving = 'quick' in o; work(); if (!('quick' in o)) findSpots(); draw(); sync(); gl.finish(); moving = false; },
  step(dt) { run(dt); draw(); sync(); gl.finish(); }, get scale() { return fixedScale || scale; } };
