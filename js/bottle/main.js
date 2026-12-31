// Water bottle: the controller. The visitor closes the bottle, flies, unlocks it and presses the button. From then on the page plays what
// was worked out for this case (play.js). One number, the zoom, sets how close the picture is and how much slower than real it runs. While the
// zoom moves, time waits.
import * as M from './model.js';
import * as P from './play.js';
import { lidParts } from './parts.js';
import { scene } from './scene.js';
import { STOPS as NAMES, CHOICES, action, doing, caption, numbers, note, timeText, slowText, clockText, num, psi } from './words.js';
import { gamepad } from '../gamepad/gamepad.js';
import { touchSliders } from '../touch/slider.js';
const STAMP = '';
const { clamp, mix, smooth, B, LID } = M, $ = (id) => document.getElementById(id), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = $('view'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

// ---- the three scales, for a bottle that stands and for one that lies: what must fit in the free part of the screen (m), and where the camera looks
const VIEWS = { stand: [{ w: 0.62, h: 0.80, at: [0.02, 0.30], yaw: 0.10, tilt: 0.09 }, { w: 0.20, h: 0.45, at: [0, 0.205], yaw: -0.13, tilt: 0.10 }, { w: 0.092, h: 0.088, at: [0.009, 0.2455], yaw: -0.16, tilt: 0.13 }], lie: [{ w: 0.62, h: 0.66, at: [0.02, 0.22], yaw: 0.10, tilt: 0.12 }, { w: 0.36, h: 0.27, at: [0.026, 0.085], yaw: -0.10, tilt: 0.10 }, { w: 0.092, h: 0.092, at: [-0.0695, 0.052], yaw: -0.12, tilt: 0.13 }] };
const LAST = 2, TAN = Math.tan(13 * Math.PI / 180), RATE = [1, 0.04, 0.003];      // RATE: seconds of the event that go by in one second here
const rateAt = (z) => { if (z < 0.02) return 1; const i = Math.min(LAST - 1, Math.floor(z)); return Math.exp(mix(Math.log(RATE[i]), Math.log(RATE[i + 1]), z - i)); };
const HOLD = 450, BEND = 5.2;                              // ms after the zoom last moved before time runs again; how much finer the time slider is near the start
const pick = { trip: 'up', lid: 'straw', fill: 'half', pose: 'stand' };
const st = { z: 1, stage: 'open', act: null, t: 0, play: false, lie: 0, loop: 0, lid: LID.stop, press: 0, high: 0, yaw: 0, tilt: 0 };      // act: what hands or the airplane are doing now; high: 0 on the ground, 1 in flight
let W = 1, H = 1, free = { x: 0, y: 0, w: 1, h: 1 }, scale = 1, fixedScale = 0, raf = 0, last = 0, dirty = true, broken = false, fly = null, zoomAt = -1e9, zNew = false, slowFrames = 0, fastFrames = 0, picture = null, parts = null;
const fail = (text) => { broken = true; $('oops').hidden = false; if (text) $('oopsText').textContent = text; };

// ---- the cases
const got = new Map(), want = () => P.nameOf(pick), url = (f) => new URL(`../../bottle/data/${f}.bin${STAMP ? `?v=${STAMP}` : ''}`, import.meta.url);
const grab = async (f) => { const r = await fetch(url(f)); if (!r.ok) throw new Error(`${f}.bin did not load`); return P.inflate(await r.arrayBuffer()); };
function load(name) { if (!got.has(name)) { const e = { run: null }; got.set(name, e); e.ready = grab(name).then((a) => { e.run = known(P.decode(a)); e.fl = P.flight(e.run); touch(); return e; }); e.ready.catch((x) => { got.delete(name); console.error(x); fail('A part of the page did not load.'); }); } return got.get(name); }
// what the captions say about a case, taken from its numbers
function known(run) {
  const { t, p, wind, mdot, sdot, straw, hole, z, zv } = run.track, n = t.length, gap = Math.abs(run.inside - run.outside); let fast = 0, quick = run.end; for (let i = 0; i < n; i++) { if (mdot[i]) fast = Math.max(fast, Math.abs(wind[i])); if (quick === run.end && Math.abs(p[i] - run.outside) < 0.03 * gap) quick = t[i]; } if (!fast) fast = M.jetSpeed(Math.max(run.inside, run.outside), Math.min(run.inside, run.outside));
  run.known = { fast, quick }; const shift = (run.shift = new Float32Array(n)), air = (run.air = new Float32Array(n)); for (let i = 0; i < n; i++) { shift[i] = z[i] + straw[i] / M.STRAW_AREA; if (i) air[i] = air[i - 1] + 0.5 * (sdot[i] + sdot[i - 1]) * (t[i] - t[i - 1]) / (1.2 * M.STRAW_AREA); } return run;
}
const across = (run, a, t) => { const T = run.track.t; let i = 0, j = T.length - 1; if (t >= T[j]) return a[j]; while (j - i > 1) { const m = (i + j) >> 1; if (T[m] <= t) i = m; else j = m; } return mix(a[i], a[j], clamp((t - T[i]) / (T[j] - T[i]), 0, 1)); };
let cur = null;                                            // the case on the screen: { run, fl }

// ---- the water before the lid opens: a level sheet, however the bottle is held
const wideNow = () => pick.lid === 'wide', levels = new Map();
function levelAt(tilt) { const k = `${pick.lid}${pick.fill}${tilt.toFixed(3)}`; if (!levels.has(k)) levels.set(k, M.levelOf(M.FILL[pick.fill], tilt, wideNow())); return levels.get(k); }
function sheetAt(run, tilt, out) { const [ux, uy] = M.upAt(tilt), level = levelAt(tilt), [nx, ny, nz] = run.n; let m = 0; for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) out[m++] = 255 * clamp((((run.x0 + (i + 0.5) * run.dx) * ux + (run.y0 + (j + 0.5) * run.dx) * uy - level) / run.dx + 0.6) / 1.2, 0, 1); }
function columnAt(tilt) { const [ux, uy] = M.upAt(tilt), s = B.straw, f = s.x * ux + s.foot * uy, l = levelAt(tilt); if (f >= l) return 0; return Math.abs(uy) < 0.02 ? B.rim - s.foot : clamp((l - f) / uy, 0, B.rim - s.foot); }

// ---- marked air in the room
const SPOTS = (() => { const r = M.rng(23), o = [], V = 0.7e-6, s = Math.cbrt(V), X = 0.24, Y0 = -0.02, Y1 = 0.52, Z = 0.034; for (let x = -X; x < X; x += s) for (let y = Y0; y < Y1; y += s) for (let z = -Z; z < 0; z += s) o.push(x + r() * s, y + r() * s, z + r() * s); return Float32Array.from(o); })();
const lerpDots = { a: new Float32Array(9000), b: new Float32Array(9000) };

// ---- the moment on the screen, as the drawing wants it
const shot = { field: null, key: '' }; let blur = 0;
const tiltNow = () => st.lie * M.LIE, share = (p) => (p - M.CABIN) / (M.SEA - M.CABIN);
const cabinAir = () => mix(M.SEA, M.CABIN, st.high), sealed = () => st.stage !== 'open' && st.stage !== 'go';
function moment() {
  const run = cur.run, go = st.stage === 'go', t = st.t, n = go ? P.at(run, t) : null, out = cabinAir(), full = run.inside, p = go ? n.p : st.stage === 'open' ? out : full;
  return { run, go, t, n, out, p, lid: go ? Math.max(n.lid, 0) : st.lid, spilled: go ? n.straw + n.hole : 0 };
}
function picture1(m) {
  const { run, go, n } = m, f = shot.field && shot.field.length === run.N ? shot.field : (shot.field = new Uint8Array(run.N)), tilt = go ? run.tilt : tiltNow(), key = go ? `${run.name}${m.t}` : `${pick.lid}${pick.fill}${tilt.toFixed(4)}`;
  if (shot.key !== key) { shot.key = key; if (go) P.surface(run, m.t, f); else sheetAt(run, tilt, f); picture.setField(run, f); }
  const rate = rateAt(st.z); blur = rate / 60; const s = { run: { ...run, tilt }, wide: wideNow(), lid: m.lid, loop: st.loop, button: st.press, alt: 11000 * st.high, gone: 42000 * st.high + (go ? 235 * m.t * st.high : 0), in: share(m.p), out: share(m.out), valve: go && !wideNow() && n.p < m.out - 60 && n.mdot < 0 ? 0.9e-3 : 0, column: go ? n.z : columnAt(tilt), shift: go ? across(run, run.shift, m.t) : 0, blurV: go ? Math.abs(n.zv) * blur : 0, wet: cur.fl.wet, wetN: 0, nDrops: 0, nDots: 0, dotR: 1, glow: st.act ? null : { there: 'loop', free: 'button', held: 'cover' }[st.stage], lit: 1 };
  s.chan = mix(s.in, s.out, go ? smooth(0.01, 0.2, m.lid) : st.stage === 'open' ? 1 : 0); if (go && wideNow() && n.joined) s.chan = mix(s.in, s.out, 0.5);
  if (go) { const w = cur.fl.wet; let a = 0, b = w.length; while (a < b) { const k = (a + b) >> 1; if (w[k].t <= m.t) a = k + 1; else b = k; } s.wetN = a; s.nDrops = P.dropsAt(cur.fl, m.t, blur, picture.drops.data); }
  const show = smooth(0.40, 0.95, st.z); if (show > 0.01) s.nDots = marks(m, s, show, blur); s.dotR = view.dotR; return s;
}
function marks(m, s, show, blur) {
  const { run, go, n } = m, o = picture.dots.data, pl = P.place(s.run.tilt); let k = 0; const max = picture.dots.max;
  const put = (x, y, z, X, Y, Z, c, a) => { if (k >= max) return; const q = 8 * k++; o[q] = x; o[q + 1] = y; o[q + 2] = z; o[q + 3] = X; o[q + 4] = Y; o[q + 5] = Z; o[q + 6] = c; o[q + 7] = a; };
  const cIn = s.in, cOut = s.out, base = 0.72 * show, thin = Math.cbrt(M.SEA / m.out);
  if (go || !st.act || st.act.name !== 'lay') { const A = lerpDots.a, Bb = lerpDots.b, t = go ? m.t : 0, na = P.dotsAt(run, t, A), nb = go ? P.dotsAt(run, Math.max(0, t - blur), Bb) : na, same = go && na === nb; for (let i = 0; i < na; i++) { const q = 3 * i, h = same ? Bb : A; if (i % 2) continue; const [x, y] = pl.out(A[q], A[q + 1]), [X, Y] = pl.out(h[q], h[q + 1]); put(x, y, A[q + 2], X, Y, h[q + 2], cIn, base); } }
  // the room's air: held off or drawn in by what goes out of the lid or into it
  const [cx, cy] = pl.out(B.hole.x, B.rim + 0.004), V = go ? (n.airOut - n.airIn) * 3 / (2 * Math.PI) : 0, V0 = go ? P.at(run, Math.max(0, m.t - blur)) : null, Vb = V0 ? (V0.airOut - V0.airIn) * 3 / (2 * Math.PI) : 0;
  for (let i = 0; i < SPOTS.length; i += 3) {
    let x = SPOTS[i] * thin, y = (SPOTS[i + 1] - 0.2) * thin + 0.2, z = SPOTS[i + 2] * thin, X = x, Y = y, Z = z; if (z < -0.036) continue;
    if (V || Vb) { const dx = x - cx, dy = y - cy, r3 = Math.pow(dx * dx + dy * dy + z * z, 1.5), a = r3 + V, b = r3 + Vb; if (a < 1e-7 || b < 1e-7) continue; const f = Math.cbrt(a / r3), g = Math.cbrt(b / r3); X = cx + dx * g; Y = cy + dy * g; Z = z * g; x = cx + dx * f; y = cy + dy * f; z *= f; }
    if (y < 0.002) continue; const [bx, by] = pl.back(x, y); if (by > -0.007 && by < 0.256 && Math.hypot(bx, z) < (by < 0.232 ? 0.0415 : 0.0375)) continue; if (m.lid < 1 && by >= 0.24 && by < 0.267 && bx > -0.03 && bx < 0.039 && z > -0.024) continue; const far = Math.hypot(x / 0.24, (y - 0.2) / 0.32); put(x, y, z, X, Y, Z, cOut, base * (1 - smooth(0.45, 1, far)));
  }
  if (go) {
    const A = lerpDots.a, Bb = lerpDots.b, na = P.puffAt(run, m.t, A), nb = P.puffAt(run, Math.max(0, m.t - blur), Bb), same = na === nb; for (let i = 0; i < na; i++) { const q = 3 * i, h = same ? Bb : A, [x, y] = pl.out(A[q], A[q + 1]), [X, Y] = pl.out(h[q], h[q + 1]); put(x, y, A[q + 2], X, Y, h[q + 2], cOut, base); }
    if (n.sdot > 1e-6) { const gap = 0.7e-6 / M.STRAW_AREA, d = across(run, run.air, m.t), v = n.sdot / (1.2 * M.STRAW_AREA) * blur, L = 0.244 - n.z; for (let y = -(d % gap); y < L; y += gap) { const yy = B.rim - (y + gap); if (yy < B.straw.foot + n.z) continue; const top = Math.min(B.rim, yy + v), [x, Y0] = pl.out(B.straw.x, yy), [X, Y1] = pl.out(B.straw.x, top); put(x, Y0, -0.0015, X, Y1, -0.0015, cOut, base); } }
  }
  return k;
}

// ---- the camera
const view = { tan: TAN };
function aim() {
  const z = st.z, i = Math.min(LAST - 1, Math.floor(z)), f = z - i, need = (s) => Math.max(s.h, s.w * free.h / free.w) * H / free.h, of = (key) => { const a = VIEWS[key][i], b = VIEWS[key][i + 1], ha = need(a), hb = need(b), h = Math.exp(mix(Math.log(ha), Math.log(hb), f)), s = (ha - h) / (ha - hb || 1); return { h, x: mix(a.at[0], b.at[0], s), y: mix(a.at[1], b.at[1], s), yaw: mix(a.yaw, b.yaw, f), tilt: mix(a.tilt, b.tilt, f) }; };
  const a = of('stand'), b = of('lie'), k = smooth(0, 1, st.lie), q = {}; for (const c in a) q[c] = mix(a[c], b[c], k); const yaw = q.yaw + st.yaw, tilt = clamp(q.tilt + st.tilt, -0.02, 1.1), dist = q.h / (2 * TAN), back = [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)];
  view.height = q.h; view.k = H / q.h; view.cam = [q.x + back[0] * dist, q.y + back[1] * dist, back[2] * dist]; view.fw = back.map((v) => -v); view.rt = unit(cross(view.fw, [0, 1, 0])); view.up = cross(view.rt, view.fw); view.near = Math.max(0.01, dist * 0.12); view.far = dist + 3;
  view.cx = (free.x + free.w / 2) / W * 2 - 1; view.cy = 1 - (free.y + free.h / 2) / H * 2; view.near2 = 1 - smooth(0.32, 0.80, z); view.dim = 1 - smooth(0.25, 0.95, z); view.dotR = clamp(Math.sqrt(free.w * free.h) * 0.0021, 1.0, 1.7) * cv.width / W;
}
function sizeCanvas() { const dpr = Math.min(devicePixelRatio || 1, 2) * (fixedScale || scale), w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
let now0 = null; function draw() { if (!cur || !picture) return; sizeCanvas(); aim(); now0 = moment(); picture.draw(view, picture1(now0)); }

// ---- the story, one step after another
const ACTS = { close: 1.1, lay: 0.9, fly: 5.5, unlock: 0.7, press: 0.22, stand: 0.9 };
const ease = (x) => x * x * (3 - 2 * x);
function start(name) { st.act = { name, u: 0 }; if (reduced) { st.act.u = 1; advance(0); } touch(); }
function advance(dt) {
  const a = st.act; if (!a) return; a.u = Math.min(1, a.u + dt / ACTS[a.name]); const u = a.u, e = ease(u);
  if (a.name === 'close') { st.lid = LID.stop * (1 - ease(clamp(u / 0.55, 0, 1))); st.loop = P.LOOP * (1 - ease(clamp((u - 0.45) / 0.55, 0, 1))); }
  else if (a.name === 'lay') st.lie = e; else if (a.name === 'fly') st.high = pick.trip === 'up' ? e : 1 - e; else if (a.name === 'unlock') st.loop = P.LOOP * e; else if (a.name === 'press') st.press = e;
  if (u < 1) return; st.act = null;
  if (a.name === 'close') { st.stage = 'shut'; if (pick.pose === 'lie') start('lay'); } else if (a.name === 'fly') st.stage = 'there'; else if (a.name === 'unlock') st.stage = 'free'; else if (a.name === 'press') { if (needsPush()) st.stage = 'held'; else open(); }
}
const needsPush = () => pick.trip === 'down' && M.tug(M.CABIN - M.SEA, st.lie * M.LIE, wideNow() ? M.SEAL.wide : M.SEAL.straw) > 0.05;
function open() { st.stage = 'go'; st.t = 0; st.play = true; st.press = 1; touch(); }
function next() {
  if (st.act || !cur) return; if (st.stage === 'open') { st.loop = P.LOOP; start('close'); } else if (st.stage === 'shut') start('fly'); else if (st.stage === 'there') start('unlock'); else if (st.stage === 'free') start('press'); else open();
}
// Back to the open bottle, before the trip. Or, once the trip is made, to the locked bottle at its end.
function reset(stage) { const up = pick.trip === 'up'; st.act = null; st.stage = stage; st.t = 0; st.play = false; st.press = 0; st.lie = stage !== 'open' && pick.pose === 'lie' ? 1 : 0; st.lid = stage === 'open' ? LID.stop : 0; st.loop = stage === 'open' || stage === 'free' ? P.LOOP : 0; st.high = (stage === 'open' || stage === 'shut') === up ? 0 : 1; shot.key = ''; touch(); }
const place0 = { open: 'open', shut: 'shut', there: 'there', free: 'free', held: 'free', go: 'free' };
function choose(k, v) { if (pick[k] === v) return; const stage = st.act ? { close: 'open', lay: 'shut', fly: 'shut', unlock: 'there', press: 'free' }[st.act.name] : st.stage; pick[k] = v; const e = load(want()), then = () => { if (e !== got.get(want())) return; cur = e; reset(k === 'trip' ? 'open' : place0[stage]); }; if (e.run) then(); else { cur = cur || null; e.ready.then(then); } sync(); touch(); }

// ---- the panel
const shown = {}, set = (id, text) => { if (shown[id] !== text) { shown[id] = text; $(id).textContent = text; } };
const hue = (s) => { const q = clamp(s, -0.2, 1.2) * 2, a = [[118, 92, 255], [224, 84, 160], [255, 138, 46]], i = q < 1 ? 0 : 1, f = q - i; return `rgb(${a[i].map((v, c) => Math.round(clamp(mix(v, a[i + 1][c], f), 0, 255))).join(' ')})`; };      // the air's color in the picture
const uOf = (t, T) => Math.log(1 + t / T * (Math.exp(BEND) - 1)) / BEND, tOf = (u, T) => T * (Math.exp(BEND * u) - 1) / (Math.exp(BEND) - 1);
const fmtLen = (m) => { const inch = m / 0.0254; return inch >= 0.95 ? `${+inch.toPrecision(2)} in` : `${{ 0.5: '1/2', 0.25: '1/4', 0.125: '1/8' }[inch] || inch.toPrecision(1)} in`; };
function scaleBar() { const wantIn = 96 / view.k / 0.0254, n = [0.125, 0.25, 0.5, 1, 2, 4, 6, 12].filter((v) => v <= wantIn * 1.15).pop() || 0.125; $('scaleBar').style.width = (n * 0.0254 * view.k).toFixed(1) + 'px'; const text = fmtLen(n * 0.0254); set('scaleText', text); return text; }
function chart() {      // the pressure inside, against time
  const run = cur.run, key = run.name, X = 300, Y = 48; if (shown.chart === key) return; shown.chart = key; const { t, p } = run.track; let lo = Math.min(run.inside, run.outside), hi = Math.max(run.inside, run.outside); for (const v of p) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const pad = (hi - lo) * 0.10; lo -= pad; hi += pad; run.y = (v) => Y * (1 - (v - lo) / (hi - lo));
  let d = '', px = -9; for (let i = 0; i < t.length; i++) { const x = uOf(t[i], run.end) * X; if (x - px < 0.7 && i < t.length - 1) continue; px = x; d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${run.y(p[i]).toFixed(1)}`; } $('curve').setAttribute('d', d); const y = run.y(run.outside).toFixed(1); $('level').setAttribute('d', `M0 ${y}H${X}`);
}
function sync() {
  const i = Math.round(st.z), rate = rateAt(st.z), zi = $('zoom'); if (cur) aim(); const bar = cur ? scaleBar() : ''; if (Math.abs(zi.value - st.z) > 0.0015) zi.value = st.z; zi.style.setProperty('--v', (st.z / LAST * 100) + '%'); const said = `${NAMES[i]}, ${slowText(rate)}, scale bar ${bar}`; if (shown.said !== said) { shown.said = said; zi.setAttribute('aria-valuetext', said); }
  if (shown.stop !== i) { shown.stop = i; for (const b of $('stops').children) b.setAttribute('aria-current', String(+b.dataset.i === i)); [...$('zticks').children].forEach((t, k) => t.classList.toggle('on', k === i)); }
  for (const k in CHOICES) if (shown['c' + k] !== pick[k]) { shown['c' + k] = pick[k]; for (const b of $(k).children) b.setAttribute('aria-pressed', String(b.dataset.v === pick[k])); }
  const go = st.stage === 'go', busy = st.act && (typeof doing[st.act.name] === 'string' ? doing[st.act.name] : doing[st.act.name][pick.trip]), wait = !cur || cur !== got.get(want()); set('next', wait ? 'One moment' : busy || action(st.stage, pick)); const off = String(!!(busy || wait)); if (shown.off !== off) { shown.off = off; $('next').setAttribute('aria-disabled', off); }
  set('time', rate > 0.95 ? 'real time' : `1 s = ${timeText(rate)}`); set('capPhase', slowText(rate)); set('capScale', NAMES[i]); const pl = st.play ? 'Pause' : 'Play'; if (shown.play !== pl) { shown.play = pl; $('play').setAttribute('aria-pressed', String(st.play)); $('play').setAttribute('aria-label', pl); } if (shown.can !== go) { shown.can = go; $('play').disabled = $('when').disabled = !go; }
  if (cur) {
    const m = now0 || moment(), run = cur.run, w = $('when'), u = go ? uOf(st.t, run.end) : 0; chart(); if (Math.abs(w.value - u) > 0.0006) w.value = u; w.style.setProperty('--v', (u * 100) + '%'); const c = go ? clockText(st.t) : 'not yet'; if (shown.whenV !== c) { set('whenV', c); w.setAttribute('aria-valuetext', go ? `${c} after the button` : c); }
    const mark = $('mark'); if (go !== shown.mk) { shown.mk = go; mark.toggleAttribute('hidden', !go); } if (go) { mark.style.setProperty('--x', u.toFixed(4)); mark.style.setProperty('--y', (run.y(m.p) / 48).toFixed(3)); }
    const stage = st.act && st.act.name === 'fly' ? 'fly' : st.stage, [a, b] = caption(stage, pick, run.known, st.t); set('capTitle', a); set('capBody', b); for (const [c, v] of [['in', m.p], ['around', m.out]]) { const h = hue(share(v)); if (shown[c] !== h) { shown[c] = h; document.querySelector(`.nums .${c}`).style.setProperty('--air', h); } } numbers(m.p, m.out, m.spilled, stage).forEach(([v, k], n) => { set(`n${n + 1}v`, v); set(`n${n + 1}k`, k); });
  }
  set('note', note(i, pick)); writeHash();
}
let hashAt = 0, hashLate = 0;
function writeHash() { const now = performance.now(); if (now - hashAt < 400) { clearTimeout(hashLate); hashLate = setTimeout(writeHash, 420); return; } hashAt = now; const h = `#z=${st.z.toFixed(2)}&case=${want()}`; if (location.hash !== h) history.replaceState(null, '', h); }
function readHash() { const q = new URLSearchParams(location.hash.slice(1)), c = (q.get('case') || '').split('-'); Object.keys(CHOICES).forEach((k, i) => { if (CHOICES[k].of.some(([v]) => v === c[i])) pick[k] = c[i]; }); if (q.has('z') && isFinite(+q.get('z'))) st.z = clamp(+q.get('z'), 0, LAST); }

// ---- time
function measure() { W = innerWidth; H = innerHeight; const wide = W >= 900 || (W > H && H <= 520), pr = $('panel').getBoundingClientRect(); free = wide ? { x: pr.right + 8, y: 0, w: Math.max(80, W - pr.right - 8), h: H } : { x: 0, y: 0, w: W, h: Math.max(80, pr.top) }; touch(); }
function kick() { if (!raf) raf = requestAnimationFrame(frame); }
const touch = () => { dirty = true; kick(); };
// Lets dt seconds go by on the screen, once the lid is free.
function run1(dt) { const T = cur.run.end; st.t = Math.min(T, st.t + dt * rateAt(st.z)); if (st.t >= T) st.play = false; finger(); }
const finger = () => { st.press = 1 - smooth(0.10, 0.13, st.t); };      // the finger leaves the button a tenth of a second after it lets the hook go
function frame(now) {
  raf = 0; if (broken) return; const raw = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, raw), zooming = !!fly || now - zoomAt < HOLD || zNew; last = now; zNew = false;
  if (fly) { const d = fly.to - st.z, step = Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(0.28, Math.abs(d) * 1.7)); st.z += step; if (Math.abs(fly.to - st.z) < 1e-4) { st.z = fly.to; fly = null; zoomAt = now; } dirty = true; }
  if (st.act && !zooming) { advance(dt); dirty = true; } if (st.stage === 'go' && st.play && !zooming && cur) { run1(dt); dirty = true; }
  if (dirty && !fixedScale) { if (raw > 0.030) { fastFrames = 0; if (++slowFrames > 4 && scale > 0.45) { scale = Math.max(0.45, scale * 0.85); slowFrames = 0; } } else if (raw < 0.019) { slowFrames = 0; if (++fastFrames > 90 && scale < 1) { scale = Math.min(1, scale * 1.12); fastFrames = 0; } } }
  if (dirty) { dirty = false; try { draw(); sync(); } catch (e) { console.error(e); fail(); } }
  if (dirty || st.play || st.act || fly || zooming) kick(); else { last = 0; if (scale < 1 && !fixedScale) { scale = 1; touch(); } }      // at rest: once more, sharp
}
function zoomTo(z) { z = clamp(z, 0, LAST); if (reduced) { fly = null; st.z = z; zoomAt = performance.now(); zNew = true; } else fly = { to: z }; touch(); }
function setZoom(z) { fly = null; zoomAt = performance.now(); zNew = true; st.z = clamp(z, 0, LAST); touch(); }
function togglePlay() { if (st.stage !== 'go') return; if (!st.play && st.t >= cur.run.end - 1e-6) st.t = 0; st.play = !st.play; finger(); touch(); }
function seek(u) { if (st.stage !== 'go') return; st.play = false; st.t = tOf(clamp(u, 0, 1), cur.run.end); finger(); touch(); }
const turn = (x, y) => { st.yaw = clamp(st.yaw + x, -0.75, 0.75); st.tilt = clamp(st.tilt + y, -0.12, 0.6); touch(); };

// ---- controls
NAMES.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.dataset.i = i; b.style.left = (i / LAST * 100) + '%'; b.addEventListener('click', () => zoomTo(i)); $('stops').append(b); const t = document.createElement('i'); t.style.left = (i / LAST * 100) + '%'; $('zticks').append(t); });
for (const k in CHOICES) { $(k + 'Lab').textContent = CHOICES[k].label; for (const [v, text] of CHOICES[k].of) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.dataset.v = v; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => choose(k, v)); $(k).append(b); } }
$('next').addEventListener('click', next); $('play').addEventListener('click', togglePlay); $('when').addEventListener('input', (e) => seek(+e.target.value));
$('zoom').addEventListener('input', (e) => setZoom(+e.target.value)); $('zoom').addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); setZoom(st.z + d * 0.05); });
cv.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(st.z - e.deltaY * (e.deltaMode ? 0.03 : 0.0012)); }, { passive: false });
cv.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); turn(d[0] * 0.06, d[1] * 0.06); });
// One finger turns the view, and a tap on the lid does the next step. Two fingers work the Zoom slider, and it follows. While the browser's own
// zoom is in, the pinch is left to the browser, so that there is always a way back out.
const fingers = new Map(); let span = 0, press = null;
const pageZoomed = () => (window.visualViewport ? visualViewport.scale : 1) > 1.01, leavePinch = () => cv.classList.toggle('pagezoom', pageZoomed()); if (window.visualViewport) { visualViewport.addEventListener('resize', leavePinch); leavePinch(); }
const spanOf = () => { const [a, b] = [...fingers.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };
function onLid(x, y) { if (!cur || !view.VP || st.act) return false; const pl = P.place(tiltNow()), q = pl.out(0.008, 0.243), v = view.VP, w = v[3] * q[0] + v[7] * q[1] + v[15], X = ((v[0] * q[0] + v[4] * q[1] + v[12]) / w + 1) / 2 * W, Y = (1 - (v[1] * q[0] + v[5] * q[1] + v[13]) / w) / 2 * H; return Math.hypot(x - X, y - Y) < Math.max(28, 0.045 * view.k) && st.stage !== 'shut' && st.stage !== 'go'; }
cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { fingers.set(e.pointerId, [e.clientX, e.clientY]); span = fingers.size === 2 ? spanOf() : 0; if (fingers.size > 1) { press = null; return; } } else if (e.button) return; press = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; try { cv.setPointerCapture(e.pointerId); } catch { /* the pointer has gone */ } });
cv.addEventListener('pointermove', (e) => {
  if (press && e.pointerId === press.id && fingers.size < 2) { const dx = e.clientX - press.x, dy = e.clientY - press.y; press.far += Math.hypot(dx, dy); press.x = e.clientX; press.y = e.clientY; if (press.far > 6) { cv.classList.add('holding'); turn(-dx * 0.005, dy * 0.005); } } else if (e.pointerType === 'mouse' && !press) { const o = onLid(e.clientX, e.clientY) ? 'lid' : ''; if (cv.dataset.over !== o) cv.dataset.over = o; }
  if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size !== 2 || pageZoomed()) { span = 0; return; } const d = spanOf(); if (span) setZoom(st.z + Math.log(d / span) * 0.9); span = d;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(type, (e) => { if (press && e.pointerId === press.id) { const tap = type === 'pointerup' && press.far <= 6 && onLid(e.clientX, e.clientY); press = null; cv.classList.remove('holding'); if (tap) next(); } if (fingers.delete(e.pointerId)) span = 0; });
$('reload').addEventListener('click', () => location.reload());
touchSliders({ zoom: { glideTo: zoomTo } });
gamepad({ look: { label: 'Turn the view', move(x, y, dt) { turn(x * 1.1 * dt, -y * 0.9 * dt); } }, zoom: { move(v, dt) { setZoom(st.z + v * 0.9 * dt); } }, prev: { label: 'Zoom out to the scale before', press: () => zoomTo(Math.ceil((fly ? fly.to : st.z) - 1e-6) - 1) }, next: { label: 'Zoom in to the next scale', press: () => zoomTo(Math.floor((fly ? fly.to : st.z) + 1e-6) + 1) } });
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail(); }); cv.addEventListener('webglcontextrestored', () => location.reload());
addEventListener('resize', measure); document.fonts?.ready.then(measure);

readHash(); { const k = +new URLSearchParams(location.search).get('res'); if (k > 0) fixedScale = k; }
const ready = (async () => { if (!gl) { fail('This browser does not offer WebGL 2, so the 3D picture could not start.'); return; } const e = load(want()), [a] = await Promise.all([grab('lid'), e.ready]); parts = lidParts(a); picture = scene(gl, parts); cur = e; reset('open'); measure(); })(); ready.catch((e) => { console.error(e); fail(); });
sync(); measure();
// for the tests: any stage and moment at once, and a redraw that waits for the graphics card
window.__bottle = { st, pick, view, model: M, play: P, ready, rateAt, next, choose, turn, free: () => free, get cur() { return cur; }, get busy() { return !!(fly || st.play || st.act); }, get broken() { return broken; }, get scale() { return fixedScale || scale; }, get now() { return now0; },
  redraw() { if (broken) return; draw(); sync(); gl.finish(); }, step(dt) { if (st.act) advance(dt); else if (st.stage === 'go' && st.play) run1(dt); draw(); sync(); gl.finish(); },
  async set(o = {}) { await ready; for (const k in CHOICES) if (o[k]) pick[k] = o[k]; cur = await load(want()).ready; if (o.stage) reset(o.stage === 'go' ? 'free' : o.stage); if (o.stage === 'go') { open(); st.play = false; } if ('t' in o) { st.t = o.t; finger(); } if ('play' in o) st.play = o.play; for (const k of ['z', 'high', 'lie', 'loop', 'lid', 'press', 'yaw', 'tilt']) if (k in o) st[k] = o[k]; fly = null; draw(); sync(); gl.finish(); } };
