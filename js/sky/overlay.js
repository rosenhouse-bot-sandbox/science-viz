// Lines laid over the 3D picture: the paths, the shadows of Earth and Moon, and the rings that say where a thing is when it is too
// small to see. Every point comes from the model's positions, and what is behind the Sun, Earth or Moon is not drawn.
import { at, frame, planet, LAPS, RE, RM, RS, D, H, DAY, add, sub, mul, dot, len, norm, cross, clamp, mix, smooth } from './astro.js?v=c070c1af';
import { PLACES, ORDER } from './places.js?v=c070c1af';
import { project, hidden } from './camera.js?v=c070c1af';
import { seasonColor, dayLength } from './tape.js?v=c070c1af';
const { max, min, hypot, sqrt, tan, PI, floor, abs } = Math, TAU = 2 * PI;

const keep = new Map(); const sunAt = (k) => { let v = keep.get(k); if (!v) { if (keep.size > 6000) keep.clear(); v = at(k * DAY / 4); keep.set(k, (v = { sun: v.sun, moon: v.moon })); } return v; };      // positions every quarter day, kept
const NEAR = [0, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64], FAR = Array.from({ length: 42 }, (_, i) => 80 + i * 16);
const LOOP = [...FAR.map((x) => -x).reverse(), ...NEAR.map((x) => -x).reverse(), ...NEAR.slice(1), ...FAR].filter((k) => abs(k) <= 728); LOOP.push(731); LOOP.unshift(-731);
const BESIDE = [-.4, -.2, -.1, -.05, -.025, -.009, .009, .025, .05, .1, .2, .4];      // close to Earth, so that only what Earth hides is left out
const orbits = {}; const orbit = (n) => orbits[n] || (orbits[n] = Array.from({ length: 145 }, (_, i) => planet(n, i / 144 * LAPS[n] * DAY)));

function path(g, v, pts, width, alpha) {      // pts: { p, c, a }
  g.lineCap = 'butt'; let last = null;
  for (const q of pts) { const s = project(v, q.p), hid = s && hidden(v, q.p); if (last && s && !hid && !last.hid && (hypot(s.x - last.x, s.y - last.y) < 6000)) { g.globalAlpha = alpha * (q.a ?? 1); g.strokeStyle = q.c; g.lineWidth = width; g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(s.x, s.y); g.stroke(); } last = s && !q.gap ? { x: s.x, y: s.y, hid } : null; }
  g.globalAlpha = 1;
}
function ring(g, x, y, r, c, w = 2, a = 1) { g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = w + 2.5; g.strokeStyle = 'rgba(3,6,16,.55)'; g.stroke(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.globalAlpha = 1; }
export function disc(v, C, R0) { const s = project(v, C); if (!s) return null; const z = len(s.r); return { x: s.x, y: s.y, z, r: R0 / sqrt(max(z * z - R0 * R0, 1)) / tan(v.fov * D / 2) * v.h / 2 }; }
// A shadow: it starts at a ball and tapers (the dark part) or widens (the half-lit part) along the line away from the Sun.
function cone(g, v, from, R0, o) {
  const S = at(v.t).sun, ax = norm(sub(from, S)), L = len(sub(from, S)), k = o.pen ? (RS + R0) / L : -(RS - R0) / L, E0 = dot(mul(from, -1), ax), miss = len(add(from, mul(ax, E0))), hit = len(from) > RE * 2 && miss < RE && E0 > 0 ? E0 - sqrt(RE * RE - miss * miss) : 1e18, far = min(o.len, o.pen ? 1e18 : R0 / -k * .9999, hit), away = dot(sub(from, v.cam.pos), ax) > 0, P = [];
  for (let i = 0; i <= 48; i++) { const x = far * i / 48, p = add(from, mul(ax, x)), s = project(v, p); if (!s) continue; const n = norm(cross(norm(s.r), ax)), r = max(R0 + k * x, 0), e = project(v, add(p, mul(n, r))); if (e) { const dx = e.x - s.x, dy = e.y - s.y, m = max(1, (o.min || 0) / max(hypot(dx, dy), 1e-6)); P.push({ x: s.x, y: s.y, dx: dx * m, dy: dy * m, z: len(s.r) }); } }
  if (P.length < 2) return; const own = disc(v, from, R0); g.save();
  const cut = new Path2D(); cut.rect(v.x, v.y, v.w, v.h); for (const [c, near] of [[own, away || (own && own.r > 12)], ...[disc(v, [0, 0, 0], RE), disc(v, at(v.t).moon, RM)].filter((c) => c && own && abs(c.z - own.z) > 1).map((c) => { const q = P.reduce((m, q) => (hypot(q.x - c.x, q.y - c.y) < hypot(m.x - c.x, m.y - c.y) ? q : m)); return [c, q.z > c.z]; })]) if (c && near) { cut.moveTo(c.x + c.r, c.y); cut.arc(c.x, c.y, c.r, 0, TAU); }
  g.clip(cut, 'evenodd'); const a = P[0], b = P[P.length - 1], q = g.createLinearGradient(a.x, a.y, b.x + .01, b.y); const [cr, cg, cb] = o.color, col = (x) => `rgba(${cr},${cg},${cb},${x})`, A = o.alpha / 6; q.addColorStop(0, col(A)); q.addColorStop(o.fade || 1, col(A * .85)); if (o.fade) q.addColorStop(1, col(0)); g.fillStyle = q;
  for (let j = 6; j >= 1; j--) { const f = sqrt(1 - ((j - 1) / 6) ** 2); g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x + p.dx * f, p.y + p.dy * f)); for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; g.lineTo(p.x - p.dx * f, p.y - p.dy * f); } g.closePath(); g.fill(); }
  g.restore();
}
function sunGlow(g, v, r) { const s = project(v, at(v.t).sun); if (!s || r < 1) return; const q = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r); for (const [k, c] of [[0, '255,250,235,1'], [.09, '255,244,214,1'], [.16, '255,220,150,.55'], [.4, '255,190,110,.14'], [1, '255,180,90,0']]) q.addColorStop(k, `rgba(${c})`); g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.fillRect(s.x - r, s.y - r, 2 * r, 2 * r); g.globalCompositeOperation = 'source-over'; }

/* v: the view from camera.js; z: the zoom; id: its beach; clip: the part of the page the view may draw on */
export function overlay(g, v, z, id, all) {
  const o = at(v.t), S = o.sun, inS = (h) => add(S, h); g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip();
  if (z < 2.3) {      // the planets' paths
    const a = 1 - smooth(1.5, 2.2, z);
    for (const n in LAPS) { const inner = LAPS[n] < 700, al = a * (inner ? .22 + .1 * smooth(.3, 1, z) : .30 * (1 - smooth(.5, 1.1, z))); if (al < .01) continue; path(g, v, orbit(n).map((h) => ({ p: inS(h), c: '#aab8e0' })), 1, al); const s = project(v, inS(planet(n, v.t))); if (s && al > .02 && !hidden(v, inS(planet(n, v.t)))) { g.globalAlpha = min(1, al * 3.4); g.fillStyle = '#d6def5'; g.beginPath(); g.arc(s.x, s.y, 2, 0, TAU); g.fill(); g.globalAlpha = 1; } }
  }
  if (z < 3.4) {      // Earth's path, colored by how long the days are at the beach
    const k0 = floor(v.t / DAY * 4), P = LOOP.flatMap((k) => { const c = seasonColor(dayLength(id, (k0 + k) * DAY / 4)); if (k) return [{ p: sub(S, sunAt(k0 + k).sun), c }]; const w = [-1, 1].map((j) => sub(S, sunAt(k0 + j * 1.5).sun)); return BESIDE.map((f) => ({ p: mul(w[f > 0 ? 1 : 0], abs(f)), c })); }); path(g, v, P, mix(2, 2.6, smooth(0, .8, z)), mix(.95, .34, smooth(1.2, 2, z)) * (1 - smooth(3, 3.4, z)));
  }
  if (z > 1.1 && z < 3.6) {      // the Moon's path: bright above the level of Earth's path, dim below it
    const k0 = floor(v.t / DAY * 4), P = []; for (let k = -55; k <= 55; k++) { const m = k === 0 ? o.moon : sunAt(k0 + k).moon; P.push({ p: m, c: '#e9edf7', a: m[2] > 0 ? 1 : .42 }); } path(g, v, P, 1.5, .62 * smooth(1.1, 1.5, z) * (1 - smooth(3.1, 3.6, z)));
  }
  if (z > 1.45 && z < 3.7) {      // the two shadows
    const a = smooth(1.45, 1.8, z) * (1 - smooth(3.3, 3.7, z)), least = 1.1, own = 1 - .7 * smooth(2.2, 2.9, z); cone(g, v, [0, 0, 0], RE, { len: 5.4e8, color: [96, 116, 190], alpha: .62 * a * own, min: least, fade: .75 }); cone(g, v, o.moon, RM, { len: 6.2e8, pen: true, color: [120, 140, 210], alpha: .20 * a, min: least, fade: .5 }); cone(g, v, o.moon, RM, { len: 4.6e8, color: [150, 168, 236], alpha: .75 * a, min: least, fade: .9 });
  }
  if (z < 2.4) sunGlow(g, v, mix(20, 34, smooth(0, 1, z)) * (1 - smooth(1.8, 2.4, z)));
  const E = disc(v, [0, 0, 0], RE), M = disc(v, o.moon, RM);
  if (E && z < 3) ring(g, E.x, E.y, max(E.r + 5, mix(6, 9, smooth(0, 1, z))), '#8fd0ff', 1.8, (1 - smooth(16, 40, E.r)) * (z < 1.7 ? smooth(1.35, 1.7, z) + (1 - smooth(.25, .5, z)) : 1));
  if (M && z > 1.3 && z < 3 && !hidden(v, add(o.moon, mul(norm(sub(v.cam.pos, o.moon)), RM * 1.03)))) ring(g, M.x, M.y, max(M.r + 4, 7), '#e9edf7', 1.6, smooth(1.3, 1.6, z));
  if (z > 2.35 && z < 4.6) {      // the beaches on the globe
    const a = smooth(2.35, 2.7, z), b = 1 - smooth(3.4, 3.9, z); for (const k of ORDER) { const on = all.includes(k), p = mul(frame(PLACES[k], v.t).u, RE * 1.0005); if (!on && b < .02) continue; if (hidden(v, p)) continue; const s = project(v, p); if (!s) continue; if (on) ring(g, s.x, s.y, 9, PLACES[k].color, 2.6, a * (1 - smooth(4.25, 4.6, z))); else { g.globalAlpha = a * b; g.fillStyle = 'rgba(3,6,16,.6)'; g.beginPath(); g.arc(s.x, s.y, 5.2, 0, TAU); g.fill(); g.fillStyle = PLACES[k].color; g.beginPath(); g.arc(s.x, s.y, 3.6, 0, TAU); g.fill(); g.globalAlpha = 1; } }
  }
  g.restore();
}
// The magnified Earth's rim, and its axis, which always points the same way.
export function ballRim(g, v, t, a, color = '#8fd0ff') {
  const x = v.x + v.w / 2, y = v.y + v.h / 2, r = v.w / 2; g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over'; const ax = at(t).earth[2], dx = dot(ax, v.cam.right), dy = -dot(ax, v.cam.up), L = r / 1.16; ring(g, x, y, r - 1, color, 1.8, a); g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = 1.8; g.lineCap = 'round'; const f = dot(ax, v.cam.back);
  for (const s of [1, -1]) { const k = hypot(dx, dy) || 1, q = s * f >= 0 ? k * L : L; g.beginPath(); g.moveTo(x + s * dx / k * q, y + s * dy / k * q); g.lineTo(x + s * dx / k * (r + 9), y + s * dy / k * (r + 9)); g.stroke(); } g.globalAlpha = 1;
}
// Two lines from the Sun or Moon in the sky to its magnified picture, as from a magnifying glass.
export function glass(g, v, body, L, color) {
  const o = at(v.t), s = project(v, body === 'sun' ? o.sun : o.moon), cx = L.x + L.w / 2, cy = L.y + L.h / 2, R = L.w / 2; ring(g, cx, cy, R, color, 2.4);
  if (!s || s.x < v.x || s.x > v.x + v.w || s.y < v.y || s.y > v.y + v.h) return; const r = 13, d = hypot(cx - s.x, cy - s.y); if (d < R + r + 6) return;
  ring(g, s.x, s.y, r, color, 1.6, .9); const th = Math.atan2(cy - s.y, cx - s.x), b = Math.acos(clamp((R - r) / d, -1, 1)); g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip(); g.globalAlpha = .5; g.strokeStyle = color; g.lineWidth = 1.2; for (const q of [1, -1]) { const w = th + PI + q * b, ux = Math.cos(w), uy = Math.sin(w); g.beginPath(); g.moveTo(s.x + ux * r, s.y + uy * r); g.lineTo(cx + ux * R, cy + uy * R); g.stroke(); } g.restore();
}
export { ring };
