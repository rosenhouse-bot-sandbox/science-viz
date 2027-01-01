// Floating balls: the controller. One number, the zoom, sets both how close the picture is and how much slower than real it runs:
// 0 is the exhibit in real time, 3 is the ball's skin with a second drawn out of 15 picoseconds. While the zoom moves, time waits.
// A ball can be dragged with a mouse, a finger, the arrow keys or a stick, and it is let go with the speed it had.
import * as M from './model.js?v=2f7cc713';
import { scene } from './scene.js?v=2f7cc713';
import { dots } from './dots.js?v=2f7cc713';
import { under } from './gas.js?v=2f7cc713';
import { STOPS as NAMES, keysAt, caption, numbers, note, upText, timeText, slowText, num } from './words.js?v=2f7cc713';
import { gamepad } from '../gamepad/gamepad.js?v=2f7cc713';
import { touchSliders } from '../touch/slider.js?v=2f7cc713';
import { loaded } from '../loading/loaded.js?v=2f7cc713';

const { clamp, mix, smooth, R } = M;
const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// ---- the four scales: what must fit in the free part of the screen (m), and where the camera looks and from where. The last two look at
// the lowest point of the lower ball, which sits this far up the view:
const STOPS = [{ w: 0.80, h: 1.12, at: [0, 0.345, 0], tilt: 0.085 }, { w: 0.40, h: 0.62, tilt: 0.05 }, { w: 0.0056, h: 0.0044, tilt: 0 }, { w: 17e-9, h: 13.5e-9, tilt: 0 }], ABOVE = 0.27;
const LAST = STOPS.length - 1, TAN = Math.tan(15 * Math.PI / 180);
const SLOW = [1, 1 / 0.03, 1000, 1 / 15e-12];             // how many times slower than real, at each stop
const slowAt = (z) => { if (z < 0.02) return 1; const i = Math.min(LAST - 1, Math.floor(z)); return Math.exp(mix(Math.log(SLOW[i]), Math.log(SLOW[i + 1]), z - i)); };
const HOLD = 450, REACH = 1.25, TOP = 0.80;               // ms after the zoom last moved before time runs again; the zoom up to which a ball can be dragged; the highest a hand takes one

const S = { U: M.SPEEDS.start, balls: [], rnd: M.randomness(11) };
const st = { z: 0, t: 0, n: 2, play: false, A: 40, up: 0 };      // t: seconds that time has run on the screen; n: balls; A: meters of air that have come out of the tube; up: seconds that every ball has been up
const best = [0, 0, 0, 0];                                 // the longest that one, two and three have stayed up
const START = [[0.10, 0.35, 0.02, 0.93], [-0.12, 0.10, 0.12, 0.98], [0.2, 0.7, -0.1, 0.68]].map((q) => { const l = Math.hypot(...q); return q.map((v) => v / l); });
let W = 1, H = 1, free = { x: 0, y: 0, w: 1, h: 1 }, scale = 1, fixedScale = 0, raf = 0, last = 0, dirty = true, broken = false, fly = null, zoomAt = -1e9, zNew = false, slowFrames = 0, fastFrames = 0;
let sec = 9, grab = null, hero = null, stage = null, moved = 0;     // grab: the ball in the visitor's hand; hero: the lower ball in the stream; stage: the air at it; moved: real seconds in this frame
const view = { cam: [0, 0, 0], fw: [0, 0, -1], rt: [1, 0, 0], up: [0, 1, 0], org: [0, 0, 0], height: 1, cx: 0, cy: 0, tan: TAN };
let picture = null; const D = dots();
try { if (!gl) throw new Error('This browser does not offer WebGL 2.'); picture = scene(gl); } catch (e) { console.error(e); broken = true; $('oops').hidden = false; $('oopsText').textContent = 'The 3D picture could not start on this device.'; }

// ---- the balls
function places(n) { return M.rest(S.U, n).map((b) => b.p); }
function begin(n) { const p = places(n); S.balls = p.map((v, i) => M.newBall(v, START[i])); for (const s of M.stream(S.U, S.balls)) if (s.ball >= 0) S.balls[s.ball].w[1] = M.twist(s); st.n = n; st.up = 0; }
const inStream = (b) => !b.away && M.isUp(b);
// Hands put n balls back over the tube, one over another. New ones come in from above, and ones not wanted go out that way.
function put(n) {
  if (grab) drop(); st.n = n; st.up = 0; const p = places(n), low = [...S.balls].sort((a, b) => (!!a.away - !!b.away) || (inStream(b) - inStream(a)) || a.p[1] - b.p[1]);      // one that is on its way out can be called back, so there are never more than three
  while (low.length < n) { const i = S.balls.length, used = new Set(S.balls.map((b) => b.dye)); let dye = 0; while (used.has(dye)) dye++; const b = M.newBall([0.24, 1.08 + 0.21 * (low.length - 1), 0], START[dye] || START[i % 3]); b.dye = dye; S.balls.push(b); low.push(b); }
  low.forEach((b, i) => { b.hands = i < n ? { to: p[i], t: 0 } : { to: [0.3, 1.25 + i * 0.21, 0], t: 0, out: true }; b.away = i >= n; b.held = b.hands.to; });
  if (reduced) { S.balls = low.slice(0, n); S.balls.forEach((b, i) => { b.p = [...p[i]]; b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.held = null; b.hands = null; }); } D.forget(); touch();
}
const busyHands = () => S.balls.some((b) => b.hands);
function hands(dt) {      // on the screen's clock, whatever the picture's own speed is
  const slow = slowAt(st.z); let any = false;
  for (const b of S.balls) {
    if (!b.held) continue; any = true; M.carry(b, dt, st.play ? slow : 1e9);
    if (b.hands) { b.hands.t += dt; const far = Math.hypot(...b.p.map((v, c) => v - b.hands.to[c])), all = S.balls.every((o) => !o.hands || o.hands.out || Math.hypot(...o.p.map((v, c) => v - o.hands.to[c])) < 0.006); if (b.hands.out ? b.p[1] > 1.12 : all || b.hands.t > 3) { b.gone = !!b.hands.out; b.near = far; } }
  }
  if (S.balls.some((b) => b.near !== undefined && !b.gone)) for (const b of S.balls) if (b.hands && !b.hands.out) { b.hands = null; b.held = null; b.v = [0, 0, 0]; }
  S.balls.forEach((b) => delete b.near); S.balls = S.balls.filter((b) => !b.gone); if (any) M.touch(S.balls, 1e-6); return any;
}
function findHero() {
  const S2 = M.stream(S.U, S.balls.map((b) => (b.held ? { ...b, v: [0, 0, 0] } : b))), s = S2.find((q) => q.ball >= 0 && inStream(S.balls[q.ball]) && q.take > 0.3);
  if (!s) { hero = null; stage = null; return; } hero = S.balls[s.ball]; stage = { Uc: s.Uc, e: [-s.e[0], -s.e[1]], y: hero.p[1] - R, cp: M.topPressure(S.U, s), s };
}

// ---- the camera
// The Air view takes in everything from the tube's mouth to the top ball. It goes by where the balls
// would hang if nothing shook them, so it does not sway with them, and by a ball that is still well above that.
const FOOT = -0.025; let still = [], restless = true, peak = 0.5;      // peak: the height of the top ball that the view allows for
const wanted = () => S.balls.reduce((top, b) => (inStream(b) && !b.held && b.p[1] - 0.04 > top ? b.p[1] - 0.04 : top), still[still.length - 1].p[1]);
const airHeight = () => Math.max(STOPS[1].h, peak + R + 0.06 - FOOT), airMiddle = () => FOOT + airHeight() / 2;
function follow(steps) { if (still.length !== st.n) { while (still.length > st.n) still.pop(); while (still.length < st.n) { const top = still[still.length - 1]; still.push(M.newBall([0, top ? top.p[1] + 2.1 * R : 0.16, 0])); } } restless = M.calm(S.U, still, steps) > 2e-6; return restless; }
const settled = () => { if (restless || still.length !== st.n || still.U !== S.U) { still = M.rest(S.U, st.n); still.U = S.U; restless = false; } peak = wanted(); };
function viewHeight(z) {
  const need = (s) => Math.max(s === STOPS[1] ? airHeight() : s.h, s.w * free.h / free.w) * H / free.h, i = Math.min(LAST - 1, Math.floor(z));
  return Math.exp(mix(Math.log(need(STOPS[i])), Math.log(need(STOPS[i + 1])), z - i));
}
let spot = [0, 0.1, 0];                                    // the lowest point of the lower ball
function aim(z) {
  findHero(); if (hero) spot = [hero.p[0], hero.p[1] - R, hero.p[2]]; const i = Math.min(LAST - 1, Math.floor(z)), f = z - i, h = viewHeight(z), low = (h) => h * free.h / H * (0.5 - ABOVE), ha = viewHeight(i), hb = viewHeight(i + 1), s = (ha - h) / (ha - hb);
  // The point looked at moves over as the view narrows, at the same rate as the width, so that nothing swings across the picture. off: from the spot to it.
  const air = [0, airMiddle(), 0], near = (k) => [0, -low(viewHeight(k)), 0], off = i === 0 ? lerp3(STOPS[0].at, air, s).map((v, c) => v - spot[c]) : i === 1 ? lerp3(air.map((v, c) => v - spot[c]), near(2), s) : [0, -low(h), 0], tilt = mix(STOPS[i].tilt, STOPS[i + 1].tilt, i ? s : f);
  view.height = h; view.k = H / h; const dist = h / (2 * TAN), back = [0, Math.sin(tilt), Math.cos(tilt)]; view.org = [...spot]; view.aim = off.map((v, c) => spot[c] + v); view.cam = off.map((v, c) => spot[c] + (v + back[c] * dist));
  view.fw = back.map((v) => -v); view.rt = unit(cross(view.fw, [0, 1, 0])); view.up = cross(view.rt, view.fw);
  view.cx = (free.x + free.w / 2) / W * 2 - 1; view.cy = 1 - (free.y + free.h / 2) / H * 2; view.w = cv.width; view.h = cv.height; view.dpr = cv.width / W;
  // less of the room's light in each picture as time slows
  view.room = z < 1 ? mix(1, 0.045, smooth(0.1, 0.95, z)) : 0.045 * (1 - smooth(1, 1.7, z)); view.lit = z < 1 ? mix(1, 0.62, smooth(0.15, 1, z)) : mix(0.62, 0.85, smooth(1.3, 2, z)); view.others = 1 - smooth(1.15, 1.6, z); view.hero = hero; view.mark = smooth(3e-8, 5e-7, h);
}
function sizeCanvas() {
  const dpr = Math.min(devicePixelRatio || 1, 2) * (fixedScale || scale), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
}
const drawn = { z: -1, t: -1 };                            // what the picture on the screen shows
function draw() {
  sizeCanvas(); aim(st.z); const h = view.height * free.h / H, w = view.height * free.w / H, slow = slowAt(st.z), area = free.w * free.h;
  const [tx, ty] = view.aim; D.fill({ P: view.org, h, w, box: [tx - w * 0.64, tx + w * 0.64, ty - h * 0.62, ty + h * 0.62], top: ABOVE, px: view.h * free.h / H, z: st.z, U: S.U, A: st.A, blur: 1 / 60 / slow, trail: 0.028, dot: clamp(Math.sqrt(area) * 0.0022, 1.05, 1.9) * view.dpr, many: clamp(area / 320, 1000, 2000), mols: clamp(area / 1500, 100, 430), last: viewHeight(LAST) * free.h / H, sec }, S.balls, stage, moved); sec = 0;
  picture.draw(view, S.balls, D); moved = 0; drawn.z = st.z; drawn.t = st.t;
}

// ---- the panel
const shown = {};
const set = (id, text) => { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } };
const fmtLen = (m) => { const [k, u] = [[0.01, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm']].find(([k]) => m >= k * 0.999) || [1e-9, 'nm']; return `${+(m / k).toPrecision(1)} ${u}`; };
function scaleBar() {
  const want = 96 / view.k, e = Math.pow(10, Math.floor(Math.log10(want))), n = want / e >= 5 ? 5 : want / e >= 2 ? 2 : 1, len = n * e;
  $('scaleBar').style.width = (len * view.k).toFixed(1) + 'px'; const text = fmtLen(len); set('scaleText', text); return text;
}
let push = M.WEIGHT;                                       // the air's push on the lower ball, averaged over a moment so that it can be read
function sync() {
  if (!st.play && stage) push = stage.s.F[1];      // with time held there is no moment to average over
  const i = Math.round(st.z), slow = slowAt(st.z), bar = scaleBar(), zi = $('zoom'), wait = busyHands() || !!grab, up = S.balls.filter(inStream).length;
  if (Math.abs(zi.value - st.z) > 0.0015) zi.value = st.z;
  zi.style.setProperty('--v', (st.z / LAST * 100) + '%'); const said = `${NAMES[i]}, ${slowText(slow)}, scale bar ${bar}`; if (shown.said !== said) { shown.said = said; zi.setAttribute('aria-valuetext', said); }
  const ai = $('air'), mph = `${num(S.U * M.MPH)} mph`; if (Math.abs(ai.value - S.U) > 0.05) ai.value = S.U; ai.style.setProperty('--v', ((S.U - M.SPEEDS.min) / (M.SPEEDS.max - M.SPEEDS.min) * 100) + '%'); if (shown.airV !== mph) { set('airV', mph); ai.setAttribute('aria-valuetext', mph); }
  set('time', timeText(slow)); set('capPhase', slowText(slow));
  if (shown.stop !== i) { shown.stop = i; for (const b of $('stops').children) b.setAttribute('aria-current', String(+b.dataset.i === i)); [...$('zticks').children].forEach((t, k) => t.classList.toggle('on', k === i)); }
  const keys = keysAt(st.z), kk = keys.join(); if (shown.keys !== kk) { shown.keys = kk; for (const e of $('key').children) e.hidden = !keys.includes(e.dataset.k); $('key').hidden = !keys.length; }
  const pl = st.play ? 'Pause' : 'Play'; if (shown.play !== pl) { shown.play = pl; $('play').setAttribute('aria-pressed', String(st.play)); $('play').setAttribute('aria-label', pl); }
  if (shown.n !== st.n) { shown.n = st.n; for (const b of $('many').children) b.setAttribute('aria-pressed', String(+b.dataset.n === st.n)); }
  const W = stage && under(stage.Uc, stage.e), q = 0.5 * M.RHO / M.P0, over = stage ? q * S.U ** 2 * stage.cp : 0, here = stage ? Math.max(0, over - q * W.a ** 2 * (stage.e[0] ** 2 + stage.e[1] ** 2)) : 0, fell = !wait && up < st.n, seen = busyHands() ? st.n : grab ? Math.min(st.n, shown.up ?? st.n) : up; shown.up = seen;
  const o = { n: st.n, up: seen, over: shown.over ?? over, here: shown.here ?? here, time: st.up, best: Math.max(best[st.n], st.up), push, speed: stage ? stage.Uc * M.MPH : 0, thin: stage ? 1.98 * W.thin : 0 };
  if (shown.over === undefined || Math.abs(over - shown.over) > 0.00008 && over > 0) { shown.over = over; o.over = over; }
  if (shown.here === undefined || Math.abs(here - shown.here) > 0.00008 && here > 0.0002) { shown.here = here; o.here = here; }
  const key = `${i}:${i === 0 && [st.n, fell, st.n - seen]}:${i >= 2 && o.here.toFixed(4)}`; if (shown.cap !== key) { shown.cap = key; const [a, b] = caption(i, o); set('capTitle', a); set('capBody', b); set('capScale', NAMES[i]); }
  set('note', note(i, D.slice)); set('upV', i === 0 ? upText(o) : '');
  numbers(i, o).forEach(([v, k], n) => { set(`n${n + 1}v`, v); set(`n${n + 1}k`, k); });
  const can = st.z < REACH; if (cv.tabIndex !== (can ? 0 : -1)) cv.tabIndex = can ? 0 : -1; writeHash();
}
let hashAt = 0, hashLate = 0;
function writeHash() { const now = performance.now(); if (now - hashAt < 400) { clearTimeout(hashLate); hashLate = setTimeout(writeHash, 420); return; } hashAt = now; const h = `#z=${st.z.toFixed(3)}&balls=${st.n}`; if (location.hash !== h) history.replaceState(null, '', h); }
function readHash() { const q = new URLSearchParams(location.hash.slice(1)), n = +q.get('balls'); if (n >= 1 && n <= 3 && n !== st.n) { st.n = Math.round(n); begin(st.n); } if (!q.has('z') || !isFinite(+q.get('z'))) return false; st.z = clamp(+q.get('z'), 0, LAST); return true; }

// ---- time
function measure() {
  W = innerWidth; H = innerHeight; const wide = W >= 900 || (W > H && H <= 520), pr = $('panel').getBoundingClientRect();
  free = wide ? { x: pr.right + 8, y: 0, w: Math.max(80, W - pr.right - 8), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, pr.top) }; touch();
}
function kick() { if (!raf) raf = requestAnimationFrame(frame); }
// Lets dt seconds go by on the screen.
function run(dt) {
  const real = dt / slowAt(st.z), was = S.balls.filter(inStream).length; st.t += dt; moved += real; st.A += S.U * real; if (st.A > 5000) st.A -= 4000; M.step(S, real);
  const up = S.balls.filter(inStream).length; if (up === st.n && !busyHands() && !grab) st.up += real; else if (up < was || grab || busyHands()) { if (st.up > 0) best[st.n] = Math.max(best[st.n], st.up); st.up = 0; }
  if (stage) push += (hero.F[1] - push) * (1 - Math.exp(-dt / 0.25));
}
function frame(now) {
  raf = 0; if (broken) return;
  const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, raw), zooming = !!fly || now - zoomAt < HOLD || zNew; last = now; zNew = false; sec = Math.min(0.05, sec + dt);
  if (fly) { const d = fly.to - st.z, step = Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(0.28, Math.abs(d) * 1.7)); go(st.z + step); if (Math.abs(fly.to - st.z) < 1e-4) { st.z = fly.to; fly = null; zoomAt = now; } dirty = true; }
  if (hands(dt)) dirty = true;
  if (still.length !== st.n || still.U !== S.U || restless) { if (reduced) settled(); else { follow(clamp(Math.round(dt / 0.0007), 1, 60)); still.U = S.U; } dirty = true; }
  if (still.length) { const d = wanted() - peak; if (Math.abs(d) > 2e-4) { peak = reduced ? peak + d : peak + d * (1 - Math.exp(-dt / 0.25)); dirty = true; } }
  if (st.play && !zooming) { run(dt); dirty = true; }
  // draw smaller when frames are slow, larger again when they are quick
  if (dirty && !fixedScale) {
    if (raw > 0.030) { fastFrames = 0; if (++slowFrames > 4 && scale > 0.45) { scale = Math.max(0.45, scale * 0.85); slowFrames = 0; } }
    else if (raw < 0.019) { slowFrames = 0; if (++fastFrames > 90 && scale < 1) { scale = Math.min(1, scale * 1.12); fastFrames = 0; } }
  }
  if (dirty) { dirty = false; try { draw(); sync(); loaded(gl); if (D.busy) dirty = true; } catch (e) { oops(e); } }
  if (dirty || st.play || fly || busyHands() || grab || restless || still.U !== S.U || still.length !== st.n || Math.abs(wanted() - peak) > 2e-4) kick(); else { last = 0; if (scale < 1 && !fixedScale && !dirty) { scale = 1; dirty = true; kick(); } }      // at rest: once more, sharp
}
const touch = () => { dirty = true; kick(); };
function oops(e) { console.error(e); if (broken) return; broken = true; fly = null; st.play = false; $('oops').hidden = false; }
// Going closer than Air needs a ball over the tube: hands put them back on the way.
function go(z) { if (z > 0.5 && z > st.z && !busyHands()) { findHero(); if (!hero) put(st.n); } if (z > 1 && busyHands()) { for (const b of S.balls) if (b.hands && !b.hands.out) { b.p = [...b.hands.to]; b.v = [0, 0, 0]; b.held = b.hands = null; } S.balls = S.balls.filter((b) => !b.away); } st.z = z; if (z > REACH && grab) drop(); }
function zoomTo(z) { z = clamp(z, 0, LAST); if (reduced) { fly = null; go(z); zoomAt = performance.now(); zNew = true; } else fly = { to: z }; touch(); }
function setZoom(z) { fly = null; zoomAt = performance.now(); zNew = true; go(clamp(z, 0, LAST)); touch(); }
function togglePlay() { st.play = !st.play; touch(); }

// ---- dragging a ball. It moves in the upright plane through the middle of the tube, so that it can always be put back.
const ray = (x, y) => { aim(st.z); const a = ((x / W * 2 - 1) - view.cx) * TAN * W / H, b = ((1 - y / H * 2) - view.cy) * TAN; return unit([0, 1, 2].map((c) => view.fw[c] + view.rt[c] * a + view.up[c] * b)); };
const onPlane = (d) => { const t = -view.cam[2] / d[2]; return [view.cam[0] + d[0] * t, view.cam[1] + d[1] * t, 0]; };
function ballAt(x, y, slack = 0) {
  if (st.z >= REACH || broken) return null; const d = ray(x, y); let hit = null, near = 1e9;
  for (const b of S.balls) { if (b.away) continue; const o = view.cam.map((v, c) => v - b.p[c]), m = dot(o, d), q2 = dot(o, o) - m * m, r = R + slack * view.height / H; if (q2 < r * r && -m < near) { near = -m; hit = b; } } return hit;
}
const within = (p) => [clamp(p[0], -M.SIDE + R, M.SIDE - R), clamp(p[1], M.TABLE + R, TOP), 0];
function take(b, by) { if (grab && grab.b !== b) drop(); if (b.hands) for (const o of S.balls) if (o.hands && !o.hands.out) o.hands = o.held = null; grab = { b, by, off: [0, 0] }; b.held = within(onPlane(unit(b.p.map((v, c) => v - view.cam[c])))); touch(); }
function drop() { if (!grab) return; const { b } = grab; grab = null; b.held = null; const v = Math.hypot(...b.v), k = Math.min(1, 2.2 / (v || 1)); b.v = st.play ? b.v.map((x) => x * k) : [0, 0, 0]; cv.classList.remove('holding'); touch(); }
let away = 0;                                              // a ball moved by keys or a stick is let go when they rest
function nudge(x, y, by, wait) {
  if (st.z >= REACH || broken) return; if (!grab) { findHero(); const b = hero || S.balls.filter((o) => !o.away).sort((a, c) => a.p[1] - c.p[1])[0]; if (!b) return; aim(st.z); take(b, by); } if (grab.by !== by) return;
  grab.b.held = within([grab.b.held[0] + x, grab.b.held[1] + y, 0]); clearTimeout(away); away = setTimeout(() => { if (grab && grab.by === by) drop(); }, wait); touch();
}
cv.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === 'Escape') { if (grab && grab.by === 'keys') drop(); return; }
  const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d || st.z >= REACH) return; e.preventDefault(); nudge(d[0] * 0.02, d[1] * 0.02, 'keys', 700);
});
cv.addEventListener('blur', () => { if (grab && grab.by === 'keys') drop(); });

// ---- controls
NAMES.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.dataset.i = i; b.style.left = (i / LAST * 100) + '%'; b.addEventListener('click', () => zoomTo(i)); $('stops').append(b);
  const t = document.createElement('i'); t.style.left = (i / LAST * 100) + '%'; $('zticks').append(t);
});
for (let n = 1; n <= 3; n++) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.dataset.n = n; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', n > 1 ? `${n} balls` : '1 ball'); b.addEventListener('click', () => { put(n); st.play = true; }); $('many').append(b); }
$('zoom').addEventListener('input', (e) => setZoom(+e.target.value));
$('zoom').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); setZoom(st.z + d * 0.05); });
$('air').addEventListener('input', (e) => { S.U = clamp(+e.target.value, M.SPEEDS.min, M.SPEEDS.max); touch(); });
$('play').addEventListener('click', togglePlay);
cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.z - e.deltaY * (e.deltaMode ? 0.03 : 0.0012)); }, { passive: false });
// One finger on a ball drags it. Two fingers on the picture work the Zoom slider, and it follows: one full spread is about
// one scale. While the browser's own zoom is in, the pinch is left to the browser, so that there is always a way back out.
const fingers = new Map(); let span = 0, press = null;
const pageZoomed = () => (window.visualViewport ? visualViewport.scale : 1) > 1.01, leavePinch = () => cv.classList.toggle('pagezoom', pageZoomed());
if (window.visualViewport) { visualViewport.addEventListener('resize', leavePinch); leavePinch(); }
const spanOf = () => { const [a, b] = [...fingers.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
function lift() { if (press === null) return; press = null; if (grab && grab.by === 'hand') drop(); }
cv.addEventListener('pointerdown', (e) => {
  const byTouch = e.pointerType === 'touch'; if (byTouch) { fingers.set(e.pointerId, [e.clientX, e.clientY]); span = fingers.size === 2 ? spanOf() : 0; if (fingers.size > 1) { lift(); return; } } else if (e.button) return;
  if (fly) return; const b = ballAt(e.clientX, e.clientY, byTouch ? 14 : 0); if (!b) return; press = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer has gone */ }
  take(b, 'hand'); const q = onPlane(ray(e.clientX, e.clientY)); grab.off = [b.held[0] - q[0], b.held[1] - q[1]]; cv.classList.add('holding');
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId === press && grab && fingers.size < 2) { const q = onPlane(ray(e.clientX, e.clientY)); grab.b.held = within([q[0] + grab.off[0], q[1] + grab.off[1], 0]); touch(); }
  else if (e.pointerType === 'mouse' && press === null) { const over = ballAt(e.clientX, e.clientY) ? 'ball' : ''; if (cv.dataset.over !== over) cv.dataset.over = over; }
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size !== 2 || pageZoomed()) { span = 0; return; }
  const d = spanOf(); if (span) setZoom(st.z + Math.log(d / span) * 0.9); span = d;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, (e) => { if (e.pointerId === press) lift(); if (fingers.delete(e.pointerId)) span = 0; });
$('reload').addEventListener('click', () => location.reload());
touchSliders({ zoom: { glideTo: zoomTo } });
gamepad({
  look: { label: 'Pull the lower ball', move(x, y, dt) { nudge(x * 0.6 * dt, -y * 0.6 * dt, 'stick', 120); } },
  zoom: { move(v, dt) { setZoom(st.z + v * 0.9 * dt); } },
  prev: { label: 'Zoom out to the scale before', press: () => zoomTo(Math.ceil((fly ? fly.to : st.z) - 1e-6) - 1) },
  next: { label: 'Zoom in to the next scale', press: () => zoomTo(Math.floor((fly ? fly.to : st.z) + 1e-6) + 1) },
});
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); broken = true; $('oops').hidden = false; });
cv.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('resize', measure);
addEventListener('hashchange', () => { if (readHash()) { fly = null; touch(); } });
document.fonts?.ready.then(measure);

begin(st.n); S.balls.forEach((b, i) => { b.dye = i; }); readHash(); S.balls.forEach((b, i) => { b.dye = i; }); settled();
{ const k = +new URLSearchParams(location.search).get('res'); if (k > 0) fixedScale = k; }
if (!reduced) st.play = true;
measure();
// for the tests: a coarser picture, a flight ended at once, a redraw that waits for the graphics card
window.__balls = { st, S, D, view, drawn, stops: STOPS, model: M, best, slowAt, free: () => free, put, nudge, drop, ballAt, get grab() { return grab; }, get hero() { return hero; }, get stage() { return stage; }, get spot() { return spot; }, get peak() { return peak; }, get hands() { return busyHands(); },
  redraw() { if (broken) return; sec = 9; draw(); sync(); gl.finish(); }, get busy() { return !!(fly || st.play || busyHands()); },
  settle() { settled(); if (fly) { go(fly.to); fly = null; } zoomAt = -1e9; touch(); }, set(z, o = {}) { if (broken) return; fly = null; if (o.U) S.U = o.U; settled(); go(z); if ('play' in o) st.play = o.play; sec = 9; draw(); sync(); gl.finish(); },
  step(dt) { hands(dt); run(dt); sec = dt; draw(); sync(); gl.finish(); }, skip(s) { for (let k = 0; k < s / 0.016; k++) { hands(0.016); run(0.016); } }, get scale() { return fixedScale || scale; } };
