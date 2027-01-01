// Colored shadows: the controller. One slider follows the light: 0 is inside a lamp's chip, 1 the lamp, 2 the whole room, 3 the shadows, 4 a few millimeters of the wall.
// The visitor moves the hand, chooses a place on the wall, and sets the lamps. Everything on the screen follows from those.
import * as M from './model.js?v=8d01f04c';
import { unpack } from './body.js?v=8d01f04c';
import { figure, inside, HAND, VIEW } from './figure.js?v=8d01f04c';
import { scene } from './scene.js?v=8d01f04c';
import { wave, DT } from './wave.js?v=8d01f04c';
import { flights, SETS } from './flight.js?v=8d01f04c';
import { chart } from './chart.js?v=8d01f04c';
import { STOPS as NAMES, MIXES, caption, numbers, note, chartWords, mixName, stateOf, colorName, spanOfTime, span as spanText } from './words.js?v=8d01f04c';
import { gamepad } from '../gamepad/gamepad.js?v=8d01f04c';
import { touchSliders } from '../touch/slider.js?v=8d01f04c';
import { loaded } from '../loading/loaded.js?v=8d01f04c';

const { clamp, mix, smooth, sub, add, dot, cross, unit, len, START } = M;
const $ = (id) => document.getElementById(id), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STAMP = '8d01f04c';      // written by tests/stamp.mjs
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], D = Math.PI / 180;

const LAST = 4, ROOM = 2;
const HOLD = 450;                            // ms after the zoom last moved before time runs again
const st = { z: ROOM, hand: [-0.32, 1.57], d: 0.37, spot: [-0.35, 1.36], on: [START, START, START], apart: M.APART, play: false, lamp: 2, t: 0 };      // lamp: the one that the view goes into. t: seconds that have passed for the light
let B = null, F = null, picture = null, sim = null;      // the person, where everything is, what draws it, the wave in the chip
let now1 = null, spots = Array(8).fill(null);          // the light at the chosen place; where each mix is on the wall
let side = M.LAMPS[st.lamp].side, back = null;          // where along the row of lamps the view is, -1 to 1; the stop to go back to when it has reached another lamp
let W = 1, H = 1, free = { x: 0, y: 0, w: 1, h: 1 }, wide = true;
let scale = 1, fixedScale = 0, raf = 0, last = 0, dirty = true, broken = false, fly = null, zoomAt = -1e9, zNew = false, slowFrames = 0, fastFrames = 0, calm = 0;
const view = { cam: [0, 0, 0], fw: [0, 0, -1], rt: [1, 0, 0], up: [0, 1, 0], at: [0, 0, 0], height: 1, k: 1, cx: 0, cy: 0, dist: 1, tan: 1 }, cast = { key: '', n: 0, row: '' };
const drawChart = chart($('chart'));
function oops(e, text) { console.error(e); if (broken) return; broken = true; fly = null; st.play = false; if (text) $('oopsText').textContent = text; $('oops').hidden = false; }

// ---- what is where, for the present hand, place and lamps
let figKey = '';
function work(n = 24) {
  const key = `${st.hand}|${st.d}|${st.spot}|${st.on}|${st.apart}|${n}`; if (key === figKey) return; figKey = key; F.set(st);
  const { open, a } = F.light(st.spot, st.on, n), sum = st.on.map((v) => v / START), full = sum.map((v, i) => v * (M.lands(i, [...st.spot, 0], [0, 0, 1], st.apart) + M.STRAY_WALL));
  now1 = { open, a, full, wall: sum.map((v) => v * (1 + M.STRAY_WALL)), state: stateOf(open, st.on) };
}
// The places for the buttons. A lamp that is off lights nothing, so whether something blocks it makes no difference.
function findSpots() {
  const all = F.places(), on = st.on.reduce((s, v, i) => s + (v >= 0.02 ? 1 << i : 0), 0);
  spots = all.map((_, m) => (m & ~on ? null : all.map((q, k) => ((k & on) === m ? q : null)).reduce((a, q) => (q && (!a || q.score > a.score) ? q : a), null)));
}

// While the hand or a place is held, the view stays still, so that both stay under the pointer. After that it glides over to where they are now.
let keep = null, hop = null;                 // keep: { from: what the view was made for, t: how far the glide has come }. hop: at the wall, a new place is reached by going out to the shadows and in again
const framed = () => { const now = { shadow: M.shadowOf(2, F.T.hand, st.apart), hand: F.T.hand, cam: VIEW(F.T), spot: st.spot }; if (!keep) return now; const t = smooth(0, 1, keep.t); return Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.map((q, i) => mix(keep.from[k][i], q, t))])); };
const holdView = () => { keep = { from: framed(), t: 0 }; };
// ---- the camera. For each scale: what it looks at, from which side, how far off, and what must fit in the free part of the screen (m).
function stopAt(k) {
  const from = (az, el) => [Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D)];
  if (k < 2) { const tip = (k ? 27 : 12) * D, f = M.frameOf(side, st.apart); const dir = add(f.Y.map((v) => v * Math.cos(tip)), f.X, Math.sin(tip)), roll = level(dir, f.A); return k ? { at: add(f.O, f.A, 0.030), dir, roll, dist: 0, w: 0.180, h: 0.120 } : { at: add(f.O, f.A, 1.9e-6), dir, roll, dist: 0, w: 5.0e-6, h: 3.8e-6 }; }
  if (k === 2) { const at = [0, 1.62, 1.62], cam = [2.75, 4.70, 2.90]; return { at, dir: unit(sub(cam, at)), dist: len(sub(cam, at)), w: 3.75, h: 2.9 }; }
  if (k === 3) { const { shadow: c, hand, cam } = framed(), at = lerp3([c[0] + 0.03, c[1], 0], hand, 0.30); return { at, dir: unit(sub(cam, at)), dist: len(sub(cam, at)), w: 0.52 + 1.25 * M.shift(st.d, st.apart) + 0.50 * st.d, h: 0.54 + 0.50 * st.d }; }
  return { at: [...framed().spot, 0.0004], dir: from(40, 30), dist: 0, w: 0.0056, h: 0.0044 };
}
// how far the camera leans over, so that the way the lamp points runs level across the picture
const level = (dir, A) => { const fw = dir.map((v) => -v), rt = unit(cross(fw, [0, 1, 0])), up = cross(rt, fw); return Math.atan2(dot(A, up), dot(A, rt)); };
const NARROW = 0.24;                         // the camera's own angle close to the chip and to the wall (the tangent of half of it, for the free part)
function aim(z) {
  const i = Math.min(LAST - 1, Math.floor(z)), f = z - i, [a, b] = [stopAt(i), stopAt(i + 1)], tall = (s) => Math.max(s.h, s.w * free.h / free.w), off = (s) => s.dist || tall(s) / 2 / NARROW, ha = tall(a), hb = tall(b), h = Math.exp(mix(Math.log(ha), Math.log(hb), f));
  // the point looked at moves over as the view narrows, at the same rate as the width, so that nothing swings across the picture
  const s = Math.abs(ha - hb) < 1e-9 ? f : (ha - h) / (ha - hb), t = smooth(0, 1, f), side = (d) => [Math.atan2(d[0], d[2]), Math.asin(clamp(d[1], -1, 1))], [az, el] = [side(a.dir), side(b.dir)].reduce((p, q) => [mix(p[0], q[0], t), mix(p[1], q[1], t)]), dir = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  view.at = add(b.at, sub(a.at, b.at), 1 - s); view.dist = Math.exp(mix(Math.log(off(a)), Math.log(off(b)), f)); view.height = h * H / free.h; view.tan = view.height / 2 / view.dist; view.k = H / view.height;
  view.cam = add(view.at, dir, view.dist); view.fw = dir.map((v) => -v); { const r = unit(cross(view.fw, [0, 1, 0])), u = cross(r, view.fw), lean = mix(a.roll || 0, b.roll || 0, t), c = Math.cos(lean), n = Math.sin(lean); view.rt = add(r.map((v) => v * c), u, n); view.up = add(u.map((v) => v * c), r, -n); }
  view.cx = (free.x + free.w / 2) / W * 2 - 1; view.cy = 1 - (free.y + free.h / 2) / H * 2; view.asp = W / H; view.w = cv.width; view.h = cv.height; view.dpr = cv.width / W;
}
function sizeCanvas() {
  const dpr = Math.min(devicePixelRatio || 1, 2) * (fixedScale || scale), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}

// ---- the lines of light: from each lamp to the chosen place, or to whatever stops them
const LAMP_COLOR = M.LAMPS.map((_, i) => { const a = [0, 0, 0]; a[i] = 1; const c = M.onScreen(a), m = Math.max(...c); return c.map((v) => v / m); }), TINT = LAMP_COLOR.flat();
let bare = false;                            // for the tests: true: only what the light itself shows, no lines, no slice and nothing that moves; 'air': the slice too
const drawn = { z: -1, t: -1 };               // what the picture on the screen shows
const SHEET = 0.60;                           // how solid the slice through the light is drawn where it is brightest
const lastHit = (q, p) => add(q, sub(p, q), Math.max(0, F.S.hit(q, p)));      // the first thing that a lamp's light meets
function lines() {
  const out = [], z = st.z, p = [...st.spot, 0], rel = (q) => sub(q, view.cam), wd = clamp(1.0 + 0.25 * view.dpr, 1, 1.6), show = smooth(1.2, 1.6, z) * (1 - smooth(3.2, 3.7, z)); if (bare || show <= 0) return out;
  for (let i = 0; i < 3; i++) { if (st.on[i] < 0.02) continue; const q = M.lampAt(i, st.apart), from = add(p, sub(q, p), 0.004), s = F.S.hit(p, q), end = s < 1 ? lastHit(q, p) : from; out.push({ a: rel(q), b: rel(end), w: wd, c: LAMP_COLOR[i], s: 0.9 * show * Math.sqrt(clamp(st.on[i] / START, 0, 1.2)), fade: 0 }); }
  return out;
}
let onlyOnes = false;                         // whether each streak on the screen is one photon
const flying = () => { const f = bare ? [] : flights({ z: st.z, t: st.t, spot: st.spot, on: st.on, shadow: M.shadowOf(2, F.T.hand, st.apart)[0], high: view.height * free.h / H, near: nearWall(), dpr: view.dpr }); onlyOnes = !!f.length && f.every((s) => SETS[s.seed].every); return f; };
// what the view takes in at the last stop, for a view 1 m high. It changes only with the window.
let nearKey = '', nearNow = null;
function nearWall() {
  const key = `${W}|${H}|${free.x}|${free.w}|${free.h}`; if (key === nearKey) return nearNow; nearKey = key; aim(LAST); const high = view.height * free.h / H, at = (u, v) => { const p = onPlane(rayAt(free.x + free.w * u, free.y + free.h * v), 0); return p ? [clamp((p[0] - st.spot[0]) / high, -4, 4), clamp((p[1] - st.spot[1]) / high, -4, 4)] : [0, 0]; };
  const [l, r] = [at(0, 0.5), at(1, 0.5)], lean = (r[1] - l[1]) / (r[0] - l[0]), all = [0, 0.5, 1].flatMap((u) => [0, 0.5, 1].map((v) => at(u, v))), box = (a) => [Math.min(...a), Math.max(...a)], x = box(all.map((p) => p[0])), y = box(all.map((p) => p[1] - lean * p[0])), mid = (x[0] + x[1]) / 2;
  nearNow = { high, lean, mid: [mid, (y[0] + y[1]) / 2 + lean * mid], r: [(x[1] - x[0]) / 2 * 1.06, (y[1] - y[0]) / 2 * 1.06] }; aim(st.z); return nearNow;
}

// ---- drawing
let moving = false;
function draw() {
  sizeCanvas(); work(moving ? 12 : 24); aim(st.z); const z = st.z, ck = `${st.hand}|${st.d}|${st.apart}`, soft = clamp(M.blur(st.d) / 0.07), n = Math.round((moving ? mix(9, 24, soft) : mix(40, 80, soft)) * (fixedScale && fixedScale < 0.9 ? 0.45 : 1)); if (cast.key !== ck || cast.n < n) { picture.cast(F.T, st.apart, n); cast.key = ck; cast.n = n; }
  const rk = `${ck}|${st.spot[1]}`; if (cast.row !== rk) { picture.slice(st.spot, st.apart); cast.row = rk; }
  const mixNow = new Float32Array(9); for (let i = 0; i < 3; i++) for (let c = 0; c < 3; c++) mixNow[3 * i + c] = M.RGB[i][c] * st.on[i] / START * M.EXPOSE;
  const open = 1 - smooth(1.05, 1.75, z), waves = 1 - smooth(0.03, 0.13, z), slow = 1 - 0.96 * smooth(3.35, 3.95, z); if (waves > 0 && (!sim || sim.lamp !== lampHere() || sim.on !== (st.on[sim.lamp] >= 0.02))) { sim = wave(lampHere()); sim.on = st.on[sim.lamp] >= 0.02; warm = 0; }      // a lamp that is switched off or on is shown as it is after a while
  picture.draw(view, { zoom: z, mix: mixNow, on: st.on, room: 1, open, slow, steady: smooth(0.05, 0.28, z), lamp: lampHere(), frames: M.LAMPS.map((l) => M.frameOf(l.side, st.apart)), slice: M.sliceOf(st.spot), sheet: bare === true ? 0 : SHEET * smooth(1.1, 1.6, z) * (1 - smooth(3.05, 3.5, z)), spill: 0.055 * smooth(0.15, 0.6, z) * (1 - smooth(3.3, 3.8, z)), tint: TINT, waves: sim ? waves : 0, wave: sim,
    ring: z > 1.2 && z < 3.8 && !bare ? { at: st.spot, r: Math.max(0.011, 9 / view.k), px: Math.max(0.011, 9 / view.k) * view.k * view.dpr, show: smooth(1.2, 1.5, z) * (1 - smooth(3.4, 3.75, z)) } : null, lines: lines(), fly: flying() }, `${ck}|${cast.n}|${z}|${st.spot}|${st.on}|${side}|${bare}|${W}|${H}|${free.x}|${free.w}|${free.h}`); drawn.z = z; drawn.t = st.t;
}
let warm = 0;                                 // femtoseconds that the wave has been run ahead, so that there is one to see from the start
const lampHere = () => M.LAMPS.findIndex((l) => l.side === (side < -0.5 ? -1 : side > 0.5 ? 1 : 0));

// ---- the panel
const shown = {}, set = (id, text) => { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } };
const BARS = [...[1e-9, 1e-6, 1e-3].flatMap((k, i) => [1, 2, 5, 10, 20, 50, 100, 200, 500].slice(0, i < 2 ? 9 : 4).map((n) => [n * k, `${n} ${['nm', 'µm', 'mm'][i]}`])), ...[1, 2, 6].map((n) => [n * 0.0254, `${n} in`]), ...[1, 2, 5].map((n) => [n * 0.3048, `${n} ft`])];      // the lengths that the scale bar can stand for
function scaleBar() {      // from the room on it measures the wall, at the chosen place
  const wall = H / 2 / view.tan / dot(sub([...st.spot, 0], view.cam), view.fw), k = wall > 0 ? Math.exp(mix(Math.log(view.k), Math.log(wall), smooth(1.5, 1.95, st.z))) : view.k, want = 96 / k, [l, name] = BARS.findLast(([l]) => l <= want) || BARS[0];
  $('scaleBar').style.width = (l * k).toFixed(1) + 'px'; const text = name + (st.z > 1.7 && st.z < 3.5 ? ' on the wall' : ''); set('scaleText', text); return text;
}
const inches = (m) => { const v = m / 0.0254; return v < 24 ? `${Math.round(v)} in` : `${(v / 12).toFixed(1)} ft`; };
function slide(id, v, text) { const e = $(id); if (Math.abs(+e.value - v) > +e.step * 0.6) e.value = v; const lo = +e.min, hi = +e.max, p = `${((clamp(v, lo, hi) - lo) / (hi - lo) * 100).toFixed(2)}%`; if (shown[`p${id}`] !== p) { shown[`p${id}`] = p; e.style.setProperty('--v', p); } if (text !== undefined) { set(`${id}V`, text); if (shown[`t${id}`] !== text) { shown[`t${id}`] = text; e.setAttribute('aria-valuetext', text); } } }
function sync() {
  const i = Math.round(st.z), bar = scaleBar(), said = `${NAMES[i]}, scale bar ${bar}`; slide('zoom', st.z); if (shown.said !== said) { shown.said = said; $('zoom').setAttribute('aria-valuetext', said); }
  if (shown.stop !== i) { shown.stop = i; for (const b of $('stops').children) b.setAttribute('aria-current', String(+b.dataset.i === i)); [...$('zticks').children].forEach((t, k) => t.classList.toggle('on', k === i)); $('look').hidden = i < 2; $('pick').hidden = i > 1; set('chartCap', chartWords(i)); $('chart').setAttribute('aria-label', chartWords(i)); set('capScale', NAMES[i]); }
  { const n = note(i, st.lamp); set('note', n); const p = M.pace(st.z); set('time', spanOfTime(p)); set('goes', spanText(p * M.C)); }
  if (shown.lamp !== st.lamp) { shown.lamp = st.lamp; for (const b of $('lampPick').children) b.setAttribute('aria-pressed', String(+b.dataset.i === st.lamp)); }
  const pl = st.play ? 'Pause' : 'Play'; if (shown.play !== pl) { shown.play = pl; $('play').setAttribute('aria-pressed', String(st.play)); $('play').setAttribute('aria-label', pl); }
  M.LAMPS.forEach((l, k) => slide(`on${k}`, st.on[k], `${Math.round(100 * st.on[k])}%`)); slide('far', st.d, inches(st.d)); slide('apart', st.apart, inches(st.apart));
  const live = i === 0 && sim?.now ? Math.round(30 * sim.now.left) : i === 0 ? 0 : 30, o = { ...now1, on: st.on, lamp: st.lamp, left: live / 30, one: onlyOnes }, key = `${i}|${o.one}|${o.state}|${o.open}|${colorName(now1.a)}|${colorName(o.wall)}|${st.on}|${st.lamp}`;
  if (shown.cap !== key) { shown.cap = key; const [a, b] = caption(i, o); set('capTitle', a); set('capBody', b); numbers(i, o).forEach(([v, k], n) => { set(`n${n + 1}v`, v); set(`n${n + 1}k`, k); }); }
  if (shown.draw !== `${key}|${live}`) { shown.draw = `${key}|${live}`; drawChart(i, o); }
  const css = M.css(M.onScreen(i < 2 ? [0, 1, 2].map((k) => (k === st.lamp && st.on[k] >= 0.02 ? 1 : 0)) : now1.a)); if (shown.dot !== css) { shown.dot = css; $('dot').style.background = css; }
  const bits = o.state.reduce((s, v, k) => s + (v === 'on' ? 1 << k : 0), 0), pure = !o.state.includes('part'), sk = `${bits}|${pure}|${spots.map((s) => (s ? 1 : 0))}|${st.on}`;
  if (shown.sw !== sk) { shown.sw = sk; for (const b of $('mixes').children) { const m = +b.dataset.m, a = [0, 1, 2].map((k) => st.on[k] / START * ((m >> k & 1) + M.STRAY_WALL)), real = [0, 1, 2].every((k) => !(m >> k & 1) || st.on[k] >= 0.02); b.firstChild.style.background = M.css(M.onScreen(a)); b.disabled = !(real && spots[m]); b.setAttribute('aria-pressed', String(pure && real && m === bits)); } }
  const canHand = st.z > 1.4 && st.z < 3.5, tab = canHand ? 0 : -1; if (cv.tabIndex !== tab) cv.tabIndex = tab; const ring = !(canHand && cv.matches(':focus-visible')); if ($('ring').hidden !== ring) $('ring').hidden = ring; if (!ring) handRing();
  writeHash();
}
const project = (p) => { const d = sub(p, view.cam), w = dot(d, view.fw); return [(view.cx + dot(d, view.rt) / w / view.tan / view.asp + 1) * W / 2, (1 - view.cy - dot(d, view.up) / w / view.tan) * H / 2, w]; };
function handRing() { const [x, y, w] = project(F.T.hand), r = Math.max(24, 0.115 / w / view.tan * H / 2); Object.assign($('ring').style, { width: `${(2 * r).toFixed(1)}px`, height: `${(2 * r).toFixed(1)}px`, transform: `translate(${(x - r).toFixed(1)}px,${(y - r).toFixed(1)}px)` }); }
let hashAt = 0, hashLate = 0;
function writeHash() { const now = performance.now(); if (now - hashAt < 400) { clearTimeout(hashLate); hashLate = setTimeout(writeHash, 420); return; } hashAt = now; const h = `#z=${st.z.toFixed(3)}`; if (location.hash !== h) history.replaceState(null, '', h); }
function readHash() { const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('z') || !isFinite(+q.get('z'))) return false; st.z = clamp(+q.get('z'), 0, LAST); return true; }

// ---- time. Only light moves by itself, and it waits while the zoom moves.
function measure() {
  W = innerWidth; H = innerHeight; wide = W >= 900 || (W > H && H <= 520); const pr = $('panel').getBoundingClientRect();
  free = wide ? { x: pr.right + 8, y: 0, w: Math.max(80, W - pr.right - 8), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, pr.top) }; touch();
}
function kick() { if (!raf && !broken) raf = requestAnimationFrame(frame); }
function run(dt) { const p = M.pace(st.z); st.t += dt * p; if (sim && st.z < 0.13) { due += dt * p * 1e15 / DT; const n = Math.min(10, Math.floor(due)); due -= n; if (due > 10) due = 0; sim.on = st.on[sim.lamp] >= 0.02; sim.step(n); } }
let due = 0; const alive = () => st.play && !st.on.every((v) => v < 0.02), warming = () => sim && warm < 1.1 * sim.long && st.z < 0.13;
function frame(now) {
  raf = 0; if (broken || !picture) return;
  const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, raw), zooming = !!fly || now - zoomAt < HOLD || zNew; last = now; zNew = false;
  if (fly) { const d = fly.to - st.z, step = Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(0.28, Math.abs(d) * 1.7)); st.z += step; if (Math.abs(fly.to - st.z) < 1e-4) { st.z = fly.to; fly = null; zoomAt = now; } dirty = true; }
  if (!fly && side !== M.LAMPS[st.lamp].side) { const to = M.LAMPS[st.lamp].side, d = to - side, step = Math.sign(d) * Math.min(Math.abs(d), dt * 1.5); side = reduced || Math.abs(d - step) < 1e-4 ? to : side + step; zoomAt = now; dirty = true; if (side === to && back !== null) { const b = back; back = null; zoomTo(b); } }
  if (keep && !press) { keep.t = reduced ? 1 : keep.t + dt / 0.45; if (keep.t >= 1) keep = null; dirty = true; }
  if (hop && !fly && !keep) { if (hop.p) { holdView(); choose(hop.p); hop.p = null; } else { hop = null; zoomTo(LAST); } }
  if (warming()) { const n = Math.min(24, Math.ceil((1.1 * sim.long - warm) / DT)); sim.on = st.on[sim.lamp] >= 0.02; sim.step(n); warm += n * DT; dirty = true; }
  if (alive() && !zooming) { run(dt); dirty = true; }
  // draw smaller when frames are slow, larger again when they are quick
  if (dirty && !fixedScale) {
    if (raw > 0.030) { fastFrames = 0; if (++slowFrames > 4 && scale > 0.45) { scale = Math.max(0.45, scale * 0.85); slowFrames = 0; } }
    else if (raw < 0.019) { slowFrames = 0; if (++fastFrames > 90 && scale < 1) { scale = Math.min(1, scale * 1.12); fastFrames = 0; } }
  }
  if (dirty) { dirty = false; try { draw(); sync(); loaded(gl); } catch (e) { oops(e); } }
  if (alive() || fly || (keep && !press) || hop || warming() || side !== M.LAMPS[st.lamp].side) kick(); else last = 0;
}
// the lamp to go into: from inside one lamp to inside another, the way is out, along the row and in again
function goTo(lamp) { if (lamp === st.lamp) return; st.lamp = lamp; if (st.z < 1 || (fly && fly.to < 1)) { back = 0; if (reduced) { side = M.LAMPS[lamp].side; back = null; } else zoomTo(1, true); } if (reduced) side = M.LAMPS[lamp].side; changed(); }
// after a change: once more with sharp shadows, and look for the mixes on the wall again
function settle() { clearTimeout(calm); calm = 0; moving = false; if (!F) return; if (!fly && !alive() && !fixedScale) scale = 1; work(); findSpots(); dirty = true; kick(); }
const touch = () => { dirty = true; kick(); };
function changed() { moving = true; clearTimeout(calm); calm = setTimeout(settle, 170); touch(); }
const drop = () => { back = null; if (hop?.p) choose(hop.p); hop = null; };      // the visitor goes somewhere else: no more going back in
function zoomTo(z, on) { if (!on) drop(); z = clamp(z, 0, LAST); if (reduced) { fly = null; st.z = z; zoomAt = performance.now(); zNew = true; } else fly = { to: z }; changed(); }
function setZoom(z) { fly = null; drop(); if (st.z < 1 && side !== M.LAMPS[st.lamp].side) st.lamp = lampHere(); zoomAt = performance.now(); zNew = true; st.z = clamp(z, 0, LAST); changed(); }
// Spreading two fingers, or the wheel, always goes in: on toward the wall, or toward the lamps when that is where the view already is, or where the fingers are.
function zoomIn(by, x, y) { const way = Math.abs(st.z - ROOM) > 1e-6 ? Math.sign(st.z - ROOM) : by < 0 ? 0 : nearLamps(x, y) ? -1 : 1, z = st.z + way * by; setZoom(way < 0 ? Math.min(ROOM, z) : Math.max(ROOM, z)); }
function nearLamps(x, y) { const d = (p) => { const q = project(p); return Math.hypot(q[0] - x, q[1] - y); }; return Math.min(...M.LAMPS.map((_, i) => d(M.lampAt(i, st.apart)))) < Math.min(d([...st.spot, 0]), d(F.T.hand)) * 0.6; }
function togglePlay() { st.play = !st.play; touch(); }

// ---- the hand and the chosen place
function moveHand(x, y) { st.hand = [x, y]; if (F) { F.set(st); st.hand = [F.T.hand[0], F.T.hand[1]]; } changed(); }      // it goes only where the arm reaches
function choose(p) { st.spot = inside(p); changed(); }
function goPlace(p) { if (reduced) choose(p); else if (st.z <= 3.4) { holdView(); choose(p); } else { hop = { p }; back = null; zoomTo(3.4, true); } }
const rayAt = (x, y) => { const a = ((x / W * 2 - 1) - view.cx) * view.tan * view.asp, b = ((1 - y / H * 2) - view.cy) * view.tan; return unit([0, 1, 2].map((c) => view.fw[c] + view.rt[c] * a + view.up[c] * b)); };
const onPlane = (d, z) => { const t = (z - view.cam[2]) / d[2]; return t > 0 && t < 12 ? add(view.cam, d, t) : null; };
// what is under a point on the screen: the hand and forearm, the wall, or neither. A finger may miss the hand by a little.
function under(x, y, slack = 0) {
  if (!F || st.z > 3.5 || st.z < 1.4) return null; const near = [[0, 0], ...(slack ? [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] : [])]; let first = null;
  for (const [a, b] of near) { const d = rayAt(x + a * slack, y + b * slack), t = F.S.hit(view.cam, add(view.cam, d, 9)); if (t < 1) { const k = F.S.T[3 * F.S.last] * 5; if (B.W[k + 4] + B.W[k + 3] > 0.5) return { what: 'hand' }; if (!first) first = { what: '' }; } else if (!first) { const p = onPlane(d, 0); first = p && Math.abs(p[0]) < M.WALL.w / 2 && p[1] > 0.02 && p[1] < M.WALL.h ? { what: 'wall', p } : { what: '' }; } }
  return first;
}
cv.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !F || st.z > 3.5 || st.z < 1.4) return; const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault();
  if (e.shiftKey) choose([st.spot[0] + d[0] * 0.012, st.spot[1] + d[1] * 0.012]); else moveHand(st.hand[0] + d[0] * 0.015, st.hand[1] + d[1] * 0.015);
});
cv.addEventListener('focus', touch); cv.addEventListener('blur', touch);

// ---- controls
NAMES.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.dataset.i = i; b.style.left = (i / LAST * 100) + '%'; b.addEventListener('click', () => zoomTo(i)); $('stops').append(b);
  const t = document.createElement('i'); t.style.left = (i / LAST * 100) + '%'; $('zticks').append(t);
});
for (const m of MIXES) { const b = document.createElement('button'); b.type = 'button'; b.dataset.m = m; b.append(document.createElement('i')); b.setAttribute('aria-label', mixName(m)); b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { if (spots[m]) goPlace(spots[m].p); }); $('mixes').append(b); }
$('zoom').addEventListener('input', (e) => setZoom(+e.target.value));
$('zoom').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); setZoom(st.z + d * 0.05); });
for (let k = 0; k < 3; k++) $(`on${k}`).addEventListener('input', (e) => { st.on[k] = +e.target.value; changed(); });
$('far').addEventListener('input', (e) => { st.d = clamp(+e.target.value, ...HAND.d); changed(); });
$('apart').addEventListener('input', (e) => { st.apart = +e.target.value; changed(); });
$('play').addEventListener('click', togglePlay);
for (const i of [1, 2, 0]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = `${M.LAMPS[i].name[0].toUpperCase()}${M.LAMPS[i].name.slice(1)}`; b.className = M.LAMPS[i].name; b.addEventListener('click', () => goTo(i)); $('lampPick').append(b); }
cv.addEventListener('wheel', (e) => { e.preventDefault(); const by = -e.deltaY * (e.deltaMode ? 0.03 : 0.0012); if (F) zoomIn(by, e.clientX, e.clientY); }, { passive: false });
// One finger moves the hand, or chooses a place on the wall. Two fingers on the picture work the Zoom slider, and it follows: one full spread is
// about one scale. While the browser's own zoom is in, the pinch is left to the browser, so that there is always a way back out.
const fingers = new Map(); let span = 0, press = null;      // press: { id, what, from: where the hand's sheet was pressed, hand }
const pageZoomed = () => (window.visualViewport ? visualViewport.scale : 1) > 1.01, leavePinch = () => cv.classList.toggle('pagezoom', pageZoomed());
if (window.visualViewport) { visualViewport.addEventListener('resize', leavePinch); leavePinch(); }
const spanOf = () => { const [a, b] = [...fingers.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
cv.addEventListener('pointerdown', (e) => {
  const byTouch = e.pointerType === 'touch'; if (byTouch) { fingers.set(e.pointerId, [e.clientX, e.clientY]); span = fingers.size === 2 ? spanOf() : 0; if (fingers.size > 1) { press = null; touch(); return; } } else if (e.button) return;
  if (!F || fly || broken) return; const u = under(e.clientX, e.clientY, byTouch ? 20 : 0); if (!u || !u.what) return; const p = u.what === 'hand' ? onPlane(rayAt(e.clientX, e.clientY), F.T.hand[2]) : u.p; if (!p) return;
  try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer has gone */ } press = { id: e.pointerId, what: u.what, from: p, hand: [...st.hand] }; cv.dataset.over = u.what === 'hand' ? 'held' : 'wall'; holdView(); if (u.what === 'wall') choose(p);
});
cv.addEventListener('pointermove', (e) => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (press && e.pointerId === press.id && fingers.size < 2) { const d = rayAt(e.clientX, e.clientY), p = onPlane(d, press.what === 'hand' ? F.T.hand[2] : 0); if (p) { if (press.what === 'hand') moveHand(press.hand[0] + p[0] - press.from[0], press.hand[1] + p[1] - press.from[1]); else choose(p); } return; }
  if (!press && e.pointerType === 'mouse') { const u = under(e.clientX, e.clientY), w = u?.what || ''; if (cv.dataset.over !== w) cv.dataset.over = w; }
  if (fingers.size !== 2 || pageZoomed() || !fingers.has(e.pointerId)) { span = 0; return; }
  const d = spanOf(), [a, b] = [...fingers.values()]; if (span && F) zoomIn(Math.log(d / span) * 0.9, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); span = d;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, (e) => { if (press && e.pointerId === press.id) { press = null; cv.dataset.over = ''; touch(); } if (fingers.delete(e.pointerId)) span = 0; });
$('reload').addEventListener('click', () => location.reload());
touchSliders({ zoom: { glideTo: zoomTo } });
gamepad({
  look: { label: 'Move the hand', move(x, y, dt) { if (F && st.z > 1.4 && st.z < 3.5) moveHand(st.hand[0] + x * 0.35 * dt, st.hand[1] - y * 0.35 * dt); } },
  zoom: { label: ['Toward the lamps', 'Toward the wall'], move(v, dt) { setZoom(st.z + v * 0.9 * dt); } },
  prev: { label: 'Back to the stop before', press: () => zoomTo(Math.ceil((fly ? fly.to : st.z) - 1e-6) - 1) },
  next: { label: 'On to the next stop', press: () => zoomTo(Math.floor((fly ? fly.to : st.z) + 1e-6) + 1) },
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
  B = unpack(await r.arrayBuffer()); F = figure(B); picture = scene(gl, B);
  F.set(st); findSpots(); if (spots[3]) st.spot = spots[3].p; settle();
}
const ready = start().catch((e) => oops(e, gl ? '' : 'The 3D picture could not start on this device.'));
// for the tests: a coarser picture, a flight ended at once, a redraw that waits for the graphics card
window.__shadows = { st, view, drawn, model: M, TINT, SHEET, set bare(v) { bare = v; }, ready, free: () => free, under, project, moveHand, choose, get F() { return F; }, get B() { return B; }, get now() { return now1; }, get spots() { return spots; }, get sim() { return sim; }, get side() { return side; }, get flying() { return flying(); }, get info() { return picture?.info; }, get picture() { return picture; }, gl,
  redraw() { if (broken) return; draw(); sync(); gl.finish(); }, get busy() { return !!(fly || keep || hop || alive() || calm || !picture || warming() || side !== M.LAMPS[st.lamp].side); }, still: () => !!picture && !fly && !keep && !hop && !calm && !moving && !warming() && side === M.LAMPS[st.lamp].side,
  settle() { keep = null; if (hop) { if (hop.p) choose(hop.p); hop = null; if (fly) fly.to = LAST; else st.z = LAST; } if (fly) { st.z = fly.to; fly = null; } side = M.LAMPS[st.lamp].side; if (back !== null) { st.z = back; back = null; } zoomAt = -1e9; settle(); }, set(z, o = {}) { if (broken) return; fly = null; back = null; keep = null; hop = null; st.z = z; Object.assign(st, o); side = M.LAMPS[st.lamp].side; if ('mix' in o) { moving = false; F.set(st); findSpots(); if (spots[o.mix]) st.spot = spots[o.mix].p; } delete st.mix; delete st.quick; moving = 'quick' in o; work(); if (!('quick' in o)) findSpots(); draw(); while (warming()) { sim.on = st.on[sim.lamp] >= 0.02; sim.step(20); warm += 20 * DT; } draw(); sync(); gl.finish(); moving = false; },
  step(dt) { run(dt); draw(); sync(); gl.finish(); }, get scale() { return fixedScale || scale; } };
