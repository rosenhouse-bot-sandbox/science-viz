// Holotheater: the controller. The zoom goes from the whole theater to your seat, up to the cloth and down to its threads.
// While the zoom moves, time waits. The picture is redrawn only when something changes.
import * as M from './model.js?v=f5089bfb';
import { unpack } from './dino.js?v=f5089bfb';
import { scene, HZ } from './scene.js?v=f5089bfb';
import { STOPS as NAMES, SCENES, caption, names, numbers, note, sideText, sideName, strayOf } from './words.js?v=f5089bfb';
import { gamepad } from '../gamepad/gamepad.js?v=f5089bfb';
import { touchSliders } from '../touch/slider.js?v=f5089bfb';
import { loaded } from '../loading/loaded.js?v=f5089bfb';
const STAMP = 'f5089bfb';

const { clamp, mix, smooth, LAST, SEAT, JOIN, NECK_X } = M;
const $ = (id) => document.getElementById(id), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), geo = (a, b, t) => Math.exp(mix(Math.log(a), Math.log(b), t));

const st = { z: 1, t: 0, light: 0, play: false, side: 0, gap: M.GAP, way: 'patent', top: true, bottom: true, jungle: true, sides: true, scene: 'jungle', bits: true, why: false };      // scene: 'jungle' or 'sea'; bits: rain and leaves, or plankton and seaweed; why: say why there is one picture and not two; t: seconds of film; light: how far light has gone, feet
const HOLD = 450;                               // ms after the zoom last moved before time runs again
let W = 1, H = 1, free = { x: 0, y: 0, w: 1, h: 1 }, wide = true, picture = null, broken = false;
let scale = 1, fixedScale = 0, raf = 0, last = 0, dirty = true, fly = null, zoomAt = -1e9, zNew = false, slowFrames = 0, fastFrames = 0;
const view = { cam: [0, 0, 0], at: [0, 0, 0], fw: [0, 0, -1], rt: [1, 0, 0], up: [0, 1, 0], dist: 1, tan: 1, asp: 1, cx: 0, cy: 0 }, drawn = { z: -1, t: -1 };

// ---- the camera. Each stop: what must fit in the free part of the screen (feet, at `at`), and where it is seen from (around, up)
// How far around each stop is seen from, by the side slider: pushed right, the viewer goes to their own right. In the theater it goes
// less far that way, because the back of the jungle screen would soon hide the light.
const sideways = (i, s) => (i === 0 ? 0.035 - 0.26 * s + 0.1 * s * s : Math.PI / 2 - (i === 2 ? 0.75 * s : 0.62 * s + 0.42));
function stop(i) {
  const tall = (w, h) => Math.max(h, w * free.h / free.w) * H / free.h, zs = M.scrimZ(st.gap);      // the height of the whole screen, there
  if (i === 0) { const tan = 0.19, h = tall(60, 60); return { at: [0, 27, 3], az: sideways(0, st.side), el: 0.15, dist: h / 2 / tan, tan }; }
  if (i === 1) { const cam = M.seatAt(st.side), at = [cam[0] * 0.10 - 1, 24.5, 0], d = cam.map((v, c) => v - at[c]), dist = Math.hypot(...d); return { at, az: Math.atan2(d[2], d[0]), el: Math.asin(d[1] / dist), dist, tan: clamp(tall(1.62, 1.24) / 2, 0.3, 1.5) }; }
  const w = i === 2 ? 11 : M.CLOSE * 1.25, h = i === 2 ? 9 : M.CLOSE, tan = 0.42, t = tall(w, h); return { at: [NECK_X, JOIN, zs], az: sideways(i, st.side), el: i === 2 ? 0 : 0.06, dist: t / 2 / tan, tan };
}
// From outside, the camera first comes in through the wall that is left out, then turns to face the stage. It stays in front of the back wall (`back`).
function aim(z) {
  const i = Math.min(LAST - 1, Math.floor(z)), f = z - i, a = stop(i), b = stop(i + 1), e = smooth(0, 1, f), dist = geo(a.dist, b.dist, f), s = i === 0 ? e : (a.dist - dist) / (a.dist - b.dist), at = lerp3(a.at, b.at, s), turn = i === 0 ? smooth(0.32, 1, f) : e, el = mix(a.el, b.el, turn), back = i === 0 ? (mix(Math.max(95, a.dist * 0.45), 46, smooth(0, 0.55, f)) - at[2]) / (dist * Math.cos(el)) : 1, az = Math.min(mix(a.az, b.az, turn), back < 1 ? Math.asin(back) : 9), cam = [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)].map((v, c) => at[c] + v * dist);
  if (i === 0) { const row = (cam[2] + Math.min(40, Math.abs(cam[0])) ** 2 / (2 * M.ROWS[SEAT.row].R) - M.ROWS[0].z) / 3.55; cam[1] = Math.max(cam[1], SEAT.y + smooth(SEAT.row, SEAT.row + 0.7, row) * (1.3 * (row - SEAT.row) + 1.9)); }      // over the heads of the people behind you, not through them
  view.at = at; view.tan = geo(a.tan, b.tan, e); view.cam = cam; view.dist = Math.hypot(...cam.map((v, c) => v - at[c])); view.fw = unit(cam.map((v, c) => at[c] - v)); view.rt = unit(cross(view.fw, [0, 1, 0])); view.up = cross(view.rt, view.fw);
  view.cx = (free.x + free.w / 2) / W * 2 - 1; view.cy = 1 - (free.y + free.h / 2) / H * 2; view.asp = W / H; view.w = cv.width; view.h = cv.height; view.k = H / (2 * view.tan * dist);
}
// the part of the scrim in the view, when a sharper copy of it is worth drawing
function near() {
  if (st.z < 1.15) return null; const h = Math.max(0.5, view.dist * view.tan * 1.25), w = Math.max(0.5, h * free.w / free.h * 1.1 + 0.5), S = M.SCRIM; if (w > 24) return null;
  const r = Math.max(w, h * free.h / H * 1.2), x = clamp(view.at[0], -S.hw + r, S.hw - r), y = clamp(view.at[1], S.y0 + Math.min(r, 18.4), S.y1 - Math.min(r, 18.4)); return [x - r, Math.max(S.y0, y - r), x + r, Math.min(S.y1, y + r)];
}
const beamsNow = () => ({ way: st.way, gap: st.gap, top: st.top, bottom: st.bottom, jungle: +st.jungle, sides: +st.sides, scene: st.scene, bits: st.bits });

// ---- dots of light at the gauze: the same few hundred, in three sizes of swarm, so that they are there all the way in
const SWARMS = [{ size: M.CLOSE * 9, z: [2.58, 2.68] }, { size: M.CLOSE * 3, z: [2.70, 2.82] }, { size: M.CLOSE, z: [2.84, 2.94] }], EACH = 260, GOLD = [1.0, 0.66, 0.18], GREEN = [0.30, 0.95, 0.42], ways = {};
const A = [0, 0, 0], B = [0, 0, 0];
function dots(buf, max, behind) {
  if (st.z < SWARMS[0].z[0]) return 0; const swarms = (ways[st.way] ||= SWARMS.map((s, k) => Array.from({ length: EACH }, (_, i) => M.lightPath(k * 5000 + i, s.size, [NECK_X, JOIN], st.way)))), zs = M.scrimZ(st.gap), dpr = cv.width / W; let n = 0;
  SWARMS.forEach((s, k) => {
    const on = smooth(...s.z, st.z); if (on <= 0) return;
    for (const p of swarms[k]) {
      if (!(p.jungle ? st.jungle : p.top ? st.top : st.bottom)) continue;
      const gap = 0.35 * s.size, L = p.len + gap, go = (p.phase * L + st.light * s.size / M.CLOSE) % L; if (go > p.len || n >= max) continue; const tail = Math.max(0, go - 0.075 * s.size); M.along(p, go, A); M.along(p, tail, B);
      { let c = 1; while (c < p.at.length - 1 && p.at[c] < go) c++; if (p.at[c - 1] > tail) for (let q = 0; q < 3; q++) B[q] = p.pts[c - 1][q]; }      // a tail does not cut a corner
      if ((A[2] < 0) !== behind) continue; const o = n * 12, w = (A[0] + NECK_X - view.cam[0]) * view.fw[0] + (A[1] + JOIN - view.cam[1]) * view.fw[1] + (A[2] + zs - view.cam[2]) * view.fw[2]; if (w < view.dist * 0.15) continue;
      buf[o] = A[0] + NECK_X; buf[o + 1] = A[1] + JOIN; buf[o + 2] = A[2] + zs; buf[o + 3] = clamp(2.7 * dpr * view.dist / w, 1.2, 9 * dpr); buf[o + 4] = B[0] + NECK_X; buf[o + 5] = B[1] + JOIN; buf[o + 6] = B[2] + zs; buf[o + 7] = view.dist * 0.12; const c = p.jungle ? GREEN : GOLD; buf[o + 8] = c[0]; buf[o + 9] = c[1]; buf[o + 10] = c[2]; buf[o + 11] = on * smooth(0, 0.2 * s.size, go) * (1 - smooth(p.len - 0.2 * s.size, p.len, go)); n++;
    }
  }); return n;
}

function sizeCanvas() { const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (W * H))) * (fixedScale || scale), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
function draw() { if (!picture) return; sizeCanvas(); aim(st.z); picture.draw({ ...view, at: view.at }, { z: st.z, t: st.t, ...beamsNow(), near: near(), dots }); drawn.z = st.z; drawn.t = Math.floor(st.t * HZ) / HZ + st.light; }      // the film stands still between two of its pictures

// ---- the panel
const shown = {}, set = (id, text) => { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } };
function scaleBar() {      // feet far off, inches nearer, millimeters at the gauze
  const want = 96 / view.k, pick = (u, name) => { const v = want / u, e = Math.pow(10, Math.floor(Math.log10(v))), n = v / e >= 5 ? 5 : v / e >= 2 ? 2 : 1; return [n * e * u, `${+(n * e).toPrecision(1)} ${name}`]; }, [len, text] = want >= 0.9 ? pick(1, 'ft') : want > 0.05 ? pick(1 / 12, 'in') : pick(M.MM, 'mm');
  $('scaleBar').style.width = (len * view.k).toFixed(1) + 'px'; set('scaleText', text); return text;
}
function sync() {
  const i = Math.round(st.z), bar = scaleBar(), zi = $('zoom'); if (Math.abs(zi.value - st.z) > 0.0015) zi.value = st.z; zi.style.setProperty('--v', (st.z / LAST * 100) + '%');
  const said = `${NAMES[i]}, scale bar ${bar}`; if (shown.said !== said) { shown.said = said; zi.setAttribute('aria-valuetext', said); }
  if (shown.stop !== i) { shown.stop = i; for (const b of $('stops').children) b.setAttribute('aria-current', String(+b.dataset.i === i)); [...$('zticks').children].forEach((t, k) => t.classList.toggle('on', k === i)); }
  const pl = st.play ? 'Pause' : 'Play'; if (shown.play !== pl) { shown.play = pl; $('play').setAttribute('aria-pressed', String(st.play)); $('play').setAttribute('aria-label', pl); }
  for (const [id, v, lo, hi] of [['side', st.side, -1, 1], ['gap', st.gap, 6, 16]]) { const e = $(id); if (Math.abs(e.value - v) > 0.004) e.value = v; e.style.setProperty('--v', ((v - lo) / (hi - lo) * 100) + '%'); }
  const at = Math.round(st.z), where = sideText(st.side, at === 1 ? 0 : Math.abs(sideways(at, st.side) - sideways(at, 0))); set('sideName', sideName(st.z)); if (shown.where !== where) { shown.where = where; $('side').setAttribute('aria-valuetext', where); } set('gapV', `${Math.round(st.gap)} ft`); $('gap').setAttribute('aria-valuetext', `${Math.round(st.gap)} feet`);
  for (const n of ['way', 'scene']) for (const r of document.getElementsByName(n)) r.checked = r.value === (n === 'scene' && loading ? 'sea' : st[n]); for (const k of ['top', 'bottom', 'jungle', 'sides', 'bits']) $(k).checked = st[k];
  if (shown.scene !== st.scene) { shown.scene = st.scene; shown.nk = ''; for (const [id, text] of Object.entries(names(st))) set(id, text); }
  const key = [i, st.scene, st.bits, st.why, st.way, Math.round(st.gap), strayOf(st) > 0, st.top, st.bottom, st.jungle].join(); if (shown.cap !== key) { shown.cap = key; const [a, b] = caption(i, st); set('capTitle', a); set('capBody', b); set('capScale', NAMES[i]); set('note', note(i, st)); }
  const nk = [st.scene, st.way, st.gap.toFixed(2), st.top, st.bottom].join(); if (shown.nk !== nk) { shown.nk = nk; numbers(st).forEach(([v, k], n) => { set(`n${n + 1}v`, v); set(`n${n + 1}k`, k); }); }
  writeHash();
}
let hashAt = 0, hashLate = 0;
function writeHash() {
  const now = performance.now(); if (now - hashAt < 400) { clearTimeout(hashLate); hashLate = setTimeout(writeHash, 420); return; } hashAt = now;
  const h = `#z=${st.z.toFixed(3)}` + (st.side ? `&side=${st.side.toFixed(2)}` : '') + (st.gap !== M.GAP ? `&gap=${st.gap.toFixed(1)}` : '') + (st.way !== 'patent' ? `&way=${st.way}` : '') + (st.scene !== 'jungle' ? `&scene=${st.scene}` : ''); if (location.hash !== h) history.replaceState(null, '', h);
}
function readHash() {
  const q = new URLSearchParams(location.hash.slice(1)), n = (k, lo, hi) => { const v = parseFloat(q.get(k)); return q.has(k) && isFinite(v) ? clamp(v, lo, hi) : undefined; }; let any = false;
  for (const [k, p, lo, hi] of [['z', 'z', 0, LAST], ['side', 'side', -1, 1], ['gap', 'gap', 6, 16]]) { const v = n(k, lo, hi); if (v !== undefined) { st[p] = v; any = true; } } if (M.WAYS.includes(q.get('way'))) { st.way = q.get('way'); any = true; } if (SCENES.includes(q.get('scene'))) { setScene(q.get('scene')); any = true; } return any;
}

// ---- time
function measure() {
  W = innerWidth; H = innerHeight; wide = W >= 900 || (W > H && H <= 520); const pr = $('panel').getBoundingClientRect();
  free = wide ? { x: pr.right + 8, y: 0, w: Math.max(80, W - pr.right - 8), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, pr.top) }; touch();
}
function kick() { if (!raf && picture) raf = requestAnimationFrame(frame); }
function run(dt) { const s = M.slowAt(st.z); st.t += dt / s; if (st.z > 2.5) st.light = (st.light + dt * M.CLOSE / M.CROSSING * (M.SLOWEST / s)) % 1e4; }
let shownFilm = -1;
function frame(now) {
  raf = 0; if (broken) return;
  const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, raw), zooming = !!fly || now - zoomAt < HOLD || zNew; last = now; zNew = false;
  if (fly) { const d = fly.to - st.z, step = Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(0.28, Math.abs(d) * 1.7)); st.z += step; if (Math.abs(fly.to - st.z) < 1e-4) { st.z = fly.to; fly = null; zoomAt = now; } dirty = true; }
  if (st.play && !zooming) { run(dt); const n = Math.floor(st.t * HZ); if (n !== shownFilm || st.z > 2.5) { shownFilm = n; dirty = true; } }      // between two pictures of the film nothing moves
  if (dirty && !fixedScale) {      // draw smaller when frames are slow, larger again when they are quick
    if (raw > 0.030) { fastFrames = 0; if (++slowFrames > 5 && scale > 0.45) { scale = Math.max(0.45, scale * 0.85); slowFrames = 0; } } else if (raw < 0.019) { slowFrames = 0; if (++fastFrames > 90 && scale < 1) { scale = Math.min(1, scale * 1.12); fastFrames = 0; } }
  }
  if (dirty) { dirty = false; try { draw(); sync(); if (st.scene === wants) loaded(gl); } catch (e) { oops(e); } }
  if (st.play || fly) kick(); else { last = 0; if (scale < 1 && !fixedScale && !dirty) { scale = 1; dirty = true; kick(); } }      // at rest: once more, sharp
}
const touch = () => { dirty = true; kick(); };
function oops(e) { console.error(e); if (broken) return; broken = true; fly = null; st.play = false; $('oops').hidden = false; }
function zoomTo(z) { z = clamp(z, 0, LAST); if (reduced) { fly = null; st.z = z; zoomAt = performance.now(); zNew = true; } else fly = { to: z }; touch(); }
function setZoom(z) { fly = null; zoomAt = performance.now(); zNew = true; st.z = clamp(z, 0, LAST); touch(); }
function setSide(v) { st.side = clamp(v, -1, 1); touch(); }
function togglePlay() { st.play = !st.play; touch(); }

// ---- controls
NAMES.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.dataset.i = i; b.style.left = (i / LAST * 100) + '%'; b.addEventListener('click', () => zoomTo(i)); $('stops').append(b);
  const t = document.createElement('i'); t.style.left = (i / LAST * 100) + '%'; $('zticks').append(t);
});
$('zoom').addEventListener('input', (e) => setZoom(+e.target.value));
$('zoom').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); setZoom(st.z + d * 0.05); });
$('side').addEventListener('input', (e) => setSide(+e.target.value));
$('gap').addEventListener('input', (e) => { st.gap = clamp(+e.target.value, 6, 16); touch(); });
for (const r of document.getElementsByName('way')) r.addEventListener('change', () => { st.way = r.value; st.why = true; touch(); });
for (const r of document.getElementsByName('scene')) r.addEventListener('change', () => setScene(r.value));
for (const k of ['top', 'bottom', 'jungle', 'sides', 'bits']) $(k).addEventListener('change', (e) => { st[k] = e.target.checked; touch(); });
$('play').addEventListener('click', togglePlay);
cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.z - e.deltaY * (e.deltaMode ? 0.03 : 0.0012)); }, { passive: false });
// One finger or the mouse, dragged across the picture, moves you left and right. Two fingers work the Zoom slider. While the
// browser's own zoom is in, both are left to the browser, so that there is always a way back out.
const fingers = new Map(); let spread = 0;
const pageZoomed = () => (window.visualViewport ? visualViewport.scale : 1) > 1.01, leavePinch = () => cv.classList.toggle('pagezoom', pageZoomed());
if (window.visualViewport) { visualViewport.addEventListener('resize', leavePinch); leavePinch(); }
const spanOf = () => { const [a, b] = [...fingers.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
cv.addEventListener('pointerdown', (e) => { if (e.button) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (e.pointerType === 'mouse') cv.setPointerCapture(e.pointerId); spread = fingers.size === 2 ? spanOf() : 0; });
cv.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId); if (!was) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (pageZoomed()) { spread = 0; return; }
  if (fingers.size === 1) { if (e.clientX !== was[0]) setSide(st.side - (e.clientX - was[0]) / free.w * 2.2); return; }
  if (fingers.size !== 2) { spread = 0; return; } const d = spanOf(); if (spread) setZoom(st.z + Math.log(d / spread) * 0.9); spread = d;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, (e) => { fingers.delete(e.pointerId); spread = 0; });
$('reload').addEventListener('click', () => location.reload());
touchSliders({ zoom: { glideTo: zoomTo } });
gamepad({
  look: { move(x, y, dt) { if (x) setSide(st.side + x * 0.9 * dt); }, label: () => sideName(st.z) },
  zoom: { move(v, dt) { setZoom(st.z + v * 0.9 * dt); } },
  prev: { label: 'Zoom out to the view before', press: () => zoomTo(Math.ceil((fly ? fly.to : st.z) - 1e-6) - 1) },
  next: { label: 'Zoom in to the next view', press: () => zoomTo(Math.floor((fly ? fly.to : st.z) + 1e-6) + 1) },
});
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); broken = true; $('oops').hidden = false; });
cv.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('resize', measure);
addEventListener('hashchange', () => { if (readHash()) { fly = null; touch(); } });
document.fonts?.ready.then(measure);

// ---- the two scenes. The whale's skin is fetched the first time she is wanted; until it is here, the jungle stays.
let loading = null, wants = 'jungle', haveWhale = false;
const skinOf = async (name) => { const r = await fetch(new URL(`../../holo/data/${name}.bin${STAMP ? `?v=${STAMP}` : ''}`, import.meta.url)); if (!r.ok) throw new Error(`${name}.bin did not load`); return unpack(await r.arrayBuffer()); };
async function setScene(name) {
  wants = name; if (name !== 'sea' || haveWhale) { st.scene = name; touch(); return; } if (loading || !picture) return;      // without a picture yet, the start below asks again
  loading = skinOf('whale'); touch(); try { picture.whale(await loading); haveWhale = true; $('oops').hidden = true; } catch (e) { wants = 'jungle'; $('oopsText').textContent = 'The whale did not load. Check your connection, then load the page again.'; $('oops').hidden = false; }
  loading = null; st.scene = wants; touch();
}

readHash();
{ const k = +new URLSearchParams(location.search).get('res'); if (k > 0) fixedScale = k; }
measure(); aim(st.z); sync();
try {
  if (!gl) throw new Error('This browser does not offer WebGL 2.');
picture = scene(gl, await skinOf('dino')); if (wants === 'sea') await setScene('sea'); if (!reduced) st.play = true; touch();
} catch (e) { oops(e); $('oopsText').textContent = gl ? 'The picture could not be drawn. Loading the page again usually fixes it.' : 'The 3D picture could not start on this device.'; }
// for the tests: a coarser picture, a flight ended at once, a redraw that waits for the graphics card
window.__holo = { setScene, st, view, drawn, model: M, near, aim, get ready() { return !!picture; }, get broken() { return broken; }, get busy() { return !!(fly || st.play); }, get info() { return picture.info; }, get picture() { return picture; }, free: () => free,
  redraw() { if (broken) return; draw(); sync(); gl.finish(); }, settle() { if (fly) { st.z = fly.to; fly = null; } zoomAt = -1e9; touch(); }, set(o) { Object.assign(st, o); fly = null; draw(); sync(); gl.finish(); }, step(dt) { run(dt); draw(); sync(); gl.finish(); }, get scale() { return fixedScale || scale; } };
