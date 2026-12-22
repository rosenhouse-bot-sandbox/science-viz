// Where the Sun, Moon and planets are, which way Earth and the Moon are turned, and what a person at a place sees of them.
// Every number the pages show about the sky comes from here. No drawing in this file: tests/sky/model.mjs runs it alone.
//
// World frame: centered on Earth, meters; x toward the March equinox, z toward the north side of Earth's orbit (the mean
// ecliptic and equinox of the date). Times are milliseconds UTC, as Date.now() gives them.
import { MOON_LON, MOON_LAT, MOON_DIST, SUN_LON, SUN_LAT, SUN_DIST, PLANETS } from './series.js?v=106c643f';

export const AU = 149597870700, D = Math.PI / 180, RE = 6371000, RM = 1737400, RS = 695700000, H = 36e5, DAY = 864e5, YEAR = 365.2422 * DAY;
export const T_MIN = Date.UTC(2000, 0, 1), T_MAX = Date.UTC(2050, 0, 1);      // the pages keep to this range; the series are fitted ten years beyond it
const SEC = D / 3600, { sin, cos, sqrt, atan2, asin, acos, abs, min, max } = Math;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => mul(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const rot = (v, k, a) => { const c = cos(a), s = sin(a), n = norm(k); return add(add(mul(v, c), mul(cross(n, v), s)), mul(n, dot(n, v) * (1 - c))); };
export const sep = (a, b) => atan2(len(cross(a, b)), dot(a, b));      // the angle between two directions
export const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// How far clocks that follow the turning Earth lag behind even time, in seconds: measured up to 2025, then the slow growth expected.
const DT = [[1990, 56.9], [1995, 60.8], [2000, 63.8], [2005, 64.7], [2010, 66.1], [2015, 67.6], [2020, 69.4], [2025, 69.1], [2030, 69.6], [2040, 73], [2050, 78], [2060, 85]];
export function deltaT(t) { const y = 2000 + (t - Date.UTC(2000, 0, 1)) / YEAR; let i = 1; while (i < DT.length - 1 && y > DT[i][0]) i++; const [a, b] = [DT[i - 1], DT[i]]; return mix(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0]), 0, 1)); }

function lunar(o, a, E, f) {
  const T = a.T; let s = o.base[0] + o.base[1] * T + o.base[2] * T * T, t = o.terms;
  for (let i = 0; i < t.length; i += 5) { const m = t[i + 1]; s += t[i + 4] * (m ? (m === 1 || m === -1 ? E : m === 2 || m === -2 ? E * E : E * E * E) : 1) * f(t[i] * a.D + m * a.M + t[i + 2] * a.N + t[i + 3] * a.F); }
  t = o.planets;
  for (let i = 0; i < t.length; i += 8) { const p = t[i] * a.V + t[i + 1] * a.E + t[i + 2] * a.J + t[i + 3] * a.D + t[i + 4] * a.N + t[i + 5] * a.F; s += t[i + 6] * sin(p) + t[i + 7] * cos(p); }
  return s;
}
function solar(o, a) {
  const b = o.base, T = a.T, s1 = sin(a.E), c1 = cos(a.E), s2 = 2 * s1 * c1, c2 = 1 - 2 * s1 * s1, t = o.terms;
  let s = b[0] + b[1] * T + b[2] * T * T + (b[3] + b[5] * T) * s1 + (b[4] + b[6] * T) * c1 + (b[7] + b[9] * T) * s2 + (b[8] + b[10] * T) * c2;
  for (let i = 0; i < t.length; i += 8) { const p = t[i] * a.V + t[i + 1] * a.E + t[i + 2] * a.R + t[i + 3] * a.J + t[i + 4] * a.S + t[i + 5] * a.D; s += t[i + 6] * sin(p) + t[i + 7] * cos(p); }
  return s;
}
const ball = (lon, lat, r) => [r * cos(lat) * cos(lon), r * cos(lat) * sin(lon), r * sin(lat)];

const cache = new Map();
// Everything about one moment: the Sun and Moon from Earth's center, and the axes of Earth and the Moon (toward longitude 0,
// longitude 90 east, and the north pole).
export function at(t) {
  const hit = cache.get(t); if (hit) return hit;
  const T = ((t + deltaT(t) * 1000) - Date.UTC(2000, 0, 1, 12)) / DAY / 36525, T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const Lp = 218.3164477 + 481267.88123421 * T - .0015786 * T2 + T3 / 538841 - T4 / 65194000;
  const a = { T, D: (297.8501921 + 445267.1114034 * T - .0018819 * T2 + T3 / 545868 - T4 / 113065000) * D, M: (357.5291092 + 35999.0502909 * T - .0001536 * T2 + T3 / 24490000) * D,
    N: (134.9633964 + 477198.8675055 * T + .0087414 * T2 + T3 / 69699 - T4 / 14712000) * D, F: (93.272095 + 483202.0175233 * T - .0036539 * T2 - T3 / 3526000 + T4 / 863310000) * D,
    V: (181.979801 + 58517.815676 * T) * D, E: (100.466457 + 35999.3728565 * T) * D, R: (355.433 + 19140.2993 * T) * D, J: (34.351519 + 3034.9056606 * T) * D, S: (50.077444 + 1222.1138488 * T) * D };
  const ec = 1 - .002516 * T - .0000074 * T2;
  const moon = ball(Lp * D + lunar(MOON_LON, a, ec, sin) * SEC, lunar(MOON_LAT, a, ec, sin) * SEC, lunar(MOON_DIST, a, ec, cos) * 1000);
  const Ls = (280.46646 + 36000.76983 * T) * D, sun = ball(Ls + solar(SUN_LON, a) * SEC, solar(SUN_LAT, a) * SEC, solar(SUN_DIST, a) * 1000);
  // Earth's axis: its tilt and the small nodding of it that the Moon causes, then the turn since the equinox
  const node = (125.0445479 - 1934.1362891 * T + .0020754 * T2) * D;
  const dpsi = (-17.20 * sin(node) - 1.32 * sin(2 * Ls) - .23 * sin(2 * Lp * D) + .21 * sin(2 * node)) * SEC, deps = (9.20 * cos(node) + .57 * cos(2 * Ls) + .10 * cos(2 * Lp * D) - .09 * cos(2 * node)) * SEC;
  const eps = (23.4392911 - .0130042 * T) * D + deps, du = (t - Date.UTC(2000, 0, 1, 12)) / DAY, gmst = (280.46061837 + 360.98564736629 * du + .000387933 * T2) % 360 * D, g = gmst + dpsi * cos(eps);
  const ce = cos(eps), se = sin(eps), cp = cos(dpsi), sp = sin(dpsi), turn = (x, y, z) => { const Y = ce * y + se * z, Z = -se * y + ce * z; return [cp * x + sp * Y, -sp * x + cp * Y, Z]; };
  const earth = [turn(cos(g), sin(g), 0), turn(-sin(g), cos(g), 0), turn(0, 0, 1)];
  // the Moon turns once a lap, tilted 1.54 degrees the other way from its orbit (Cassini's laws), so we always see the same side
  const I = 1.54242 * D, ci = cos(I), si = sin(I), cn = cos(node), sn = sin(node), body = (x, y, z) => { const Y = ci * y + si * z, Z = -si * y + ci * z; return [cn * x - sn * Y, sn * x + cn * Y, Z]; };
  const moonAxes = [body(-cos(a.F), -sin(a.F), 0), body(sin(a.F), -cos(a.F), 0), body(0, 0, 1)];
  const o = { t, sun, moon, earth, moonAxes, eps, node, latArg: a.F };
  if (cache.size > 6000) cache.clear();
  cache.set(t, o); return o;
}

// A planet from the Sun, meters.
export function planet(name, t) {
  const T = (t - Date.UTC(2000, 0, 1, 12)) / DAY / 36525, [p, q] = PLANETS[name], [a, e, I, L, w, O] = p.map((v, i) => v + q[i] * T);
  const M = ((L - w) % 360) * D, om = (w - O) * D, ci = cos(I * D), si = sin(I * D), cO = cos(O * D), sO = sin(O * D);
  let E = M + e * sin(M); for (let i = 0; i < 6; i++) E -= (E - e * sin(E) - M) / (1 - e * cos(E));
  const x = a * (cos(E) - e), y = a * sqrt(1 - e * e) * sin(E), X = cos(om) * x - sin(om) * y, Y = sin(om) * x + cos(om) * y;
  return mul([cO * X - sO * ci * Y, sO * X + cO * ci * Y, si * Y], AU);
}
export const LAPS = { Mercury: 87.97, Venus: 224.7, Mars: 686.98, Jupiter: 4332.6, Saturn: 10759, Uranus: 30687, Neptune: 60190 };      // days

// ---- a person at a place ({ lat, lon } in degrees) ----
const on = (e, a, b, c) => [e[0][0] * a + e[1][0] * b + e[2][0] * c, e[0][1] * a + e[1][1] * b + e[2][1] * c, e[0][2] * a + e[1][2] * b + e[2][2] * c];
// Straight up from the ground, east and north. (Straight up is not quite straight away from Earth's center: Earth is a little flat.)
export function frame(p, t) {
  const e = at(t).earth, cl = cos(p.lat * D), sl = sin(p.lat * D), co = cos(p.lon * D), so = sin(p.lon * D);
  return { u: on(e, cl * co, cl * so, sl), e: on(e, -so, co, 0), n: on(e, -sl * co, -sl * so, cl) };
}
// Where the place really is. Earth is 21 km flatter at the poles, and a place put on a perfect ball would sit up to 20 km off in an eclipse.
export function site(p, t) {
  const a = 6378137, k = .00669438, sl = sin(p.lat * D), cl = cos(p.lat * D), N = a / sqrt(1 - k * sl * sl);
  return on(at(t).earth, N * cl * cos(p.lon * D), N * cl * sin(p.lon * D), N * (1 - k) * sl);
}
export const fromCenter = (p) => Math.atan((1 - .00669438) * Math.tan(p.lat * D)) / D;      // latitude measured at Earth's center
// How high the Sun or the Moon stands (degrees above level), its compass direction, how far it is, and the direction itself.
export function look(p, t, body) {
  const f = frame(p, t), v = sub(at(t)[body], site(p, t)), d = len(v), n = mul(v, 1 / d);
  return { alt: asin(clamp(dot(n, f.u), -1, 1)) / D, az: (atan2(dot(n, f.e), dot(n, f.n)) / D + 360) % 360, dist: d, dir: n };
}
// The share of a disc (radius rs) left uncovered by another (radius ro) whose middle is d away.
export function left(rs, ro, d) {
  if (d >= rs + ro) return 1; if (d <= ro - rs) return 0; if (d <= rs - ro) return 1 - (ro / rs) ** 2;
  const a = acos(clamp((d * d + rs * rs - ro * ro) / (2 * d * rs), -1, 1)), b = acos(clamp((d * d + ro * ro - rs * rs) / (2 * d * ro), -1, 1));
  return 1 - (rs * rs * (a - sin(2 * a) / 2) + ro * ro * (b - sin(2 * b) / 2)) / (Math.PI * rs * rs);
}
export function sunCovered(p, t) {
  const o = at(t); if (dot(o.sun, o.moon) < 0) return 0;
  const s = site(p, t), a = sub(o.sun, s), b = sub(o.moon, s), la = len(a), lb = len(b); return 1 - left(asin(RS / la), asin(RM / lb), sep(a, b));
}
export function phase(t) {
  const o = at(t), e = sep(o.sun, o.moon), lon = (v) => atan2(v[1], v[0]);
  return { angle: ((lon(o.moon) - lon(o.sun)) / D + 360) % 360, lit: (1 - cos(e)) / 2 };
}
// Earth's shadow where the Moon crosses it: how far the Moon is from its middle line, and the radius of the dark part and of the half-lit part.
export function earthShadow(t) {
  const o = at(t), S = len(o.sun), f = mul(o.sun, -1 / S), k = dot(o.moon, f), off = len(sub(o.moon, mul(f, k))), air = RE * 1.0135;      // Earth's air makes its shadow a little wider
  return { along: k, off, umbra: air - k * (RS - air) / S, pen: air + k * (RS + air) / S };
}
export function moonCovered(t) { const s = earthShadow(t); return s.along > 0 ? 1 - left(RM, s.umbra, s.off) : 0; }
// The Moon's shadow: how far its middle line passes from Earth's center, m.
export function shadowMiss(t) { const o = at(t), d = norm(sub(o.moon, o.sun)); return len(add(o.moon, mul(d, -dot(o.moon, d)))); }

// Hours from sunrise to sunset on a day, from the Sun's angle to the equator.
export function daylight(p, t) {
  const o = at(Math.round(t / DAY) * DAY + DAY / 2), sd = dot(norm(o.sun), o.earth[2]), cd = sqrt(1 - sd * sd), sl = sin(p.lat * D), cl = cos(p.lat * D);
  return acos(clamp((sin(-.833 * D) - sl * sd) / (cl * cd), -1, 1)) / D / 7.5;
}

// ---- eclipses ----
const NEW0 = Date.UTC(2000, 0, 6, 18, 14), MONTH = 29.530588861 * DAY, SINK = 2;      // an eclipse counts while the Sun or Moon is at least this many degrees up
function best(f, a, b, step) {      // the time of the largest f between a and b, to a second
  let t = a, m = -1; for (let q = a; q <= b; q += step) { const v = f(q); if (v > m) { m = v; t = q; } }
  for (let s = step / 2; s > 500; s /= 2) for (const q of [t - s, t + s]) { const v = q >= a && q <= b ? f(q) : -1; if (v > m) { m = v; t = q; } }
  return [Math.round(t / 1000) * 1000, m];
}
function edge(f, inside, outside) { for (let i = 0; i < 24; i++) { const m = (inside + outside) / 2; if (f(m)) inside = m; else outside = m; } return inside; }
const seen = new Map();
// The eclipse at one new or full Moon as this place sees it, or null. k counts half months from January 2000: even is a new Moon.
export const halfMonth = (t) => Math.floor((t - NEW0) / (MONTH / 2));
export function eclipseAt(id, p, k) {
  const key = id + k; if (seen.has(key)) return seen.get(key);
  let out = null, mid = NEW0 + k * MONTH / 2; const full = k % 2 !== 0;
  for (let i = 0; i < 4; i++) mid += (((full ? 180 : 0) - phase(mid).angle + 540) % 360 - 180) / 360 * MONTH;      // when Sun and Moon line up
  if (abs(sin(at(mid).latArg)) < .37) {
    const body = full ? 'moon' : 'sun', f = full ? moonCovered : (t) => sunCovered(p, t), up = (t) => look(p, t, body).alt > SINK, g = (t) => (up(t) ? f(t) : -.5);
    const [t, cov] = best(g, mid - 3.6 * H, mid + 3.6 * H, 4 * 6e4);
    if (cov > .005) {
      const all = cov > .99999, inside = (q) => { const s = look(p, q, 'sun'), m = look(p, q, 'moon'); return up(q) && sep(s.dir, m.dir) < asin(RS / s.dist) - asin(RM / m.dist); };      // the whole Moon in front of the Sun, with the Sun's edge showing all round
      const c = full || all ? t : best((q) => 4 - sep(look(p, q, 'sun').dir, look(p, q, 'moon').dir), max(mid - 3.6 * H, t - H / 3), t + H / 3, 6e4)[0], ring = !full && !all && inside(c), deep = all ? (q) => g(q) > .99999 : ring ? inside : null;
      const from = edge((q) => g(q) > 0, t, mid - 4 * H), to = edge((q) => g(q) > 0, t, mid + 4 * H);
      let d0 = c, d1 = c, peak = t; if (deep) { d0 = edge(deep, c, from); d1 = edge(deep, c, to); if (!full || all) peak = Math.round((d0 + d1) / 2000) * 1000; }
      out = { body, kind: all ? 'total' : ring ? 'ring' : 'part', cov, t: peak, from, to, deepFrom: d0, deepTo: d1 };
    }
  }
  seen.set(key, out); return out;
}
// The eclipses a person at a place can see between two times (`least`: how much must be covered to count).
export function eclipses(id, p, t0, t1, n = 99, least = .1) {
  const list = []; for (let k = Math.floor((t0 - NEW0) / (MONTH / 2)) - 1; list.length < n; k++) { if (NEW0 + (k - 1) * MONTH / 2 > t1) break; const e = eclipseAt(id, p, k); if (e && e.cov >= least && e.to >= t0 && e.from <= t1) list.push(e); }
  return list;
}
