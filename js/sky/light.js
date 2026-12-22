// How bright it is at a place and moment, worked out without the graphics card: the light the air sends down (the same air as in
// shaders.js), and from that how wide the eye opens. Colors are red, green, blue with a white wall facing the Sun above the air as 1.
import { RE, RM, RS, D, at, look, phase, earthShadow, sunCovered, left, sub, dot, len, norm, mul, add, clamp, mix, smooth, frame } from './astro.js?v=6378c046';
const { exp, sqrt, max, min, abs, PI, asin, acos, cos, sin, log, log10 } = Math;
const BR = [5.8e-6, 13.56e-6, 33.1e-6], BO = [.65e-6, 1.881e-6, .085e-6], BM = 2.2e-6, HR = 8000, HM = 1200, ATM = 90000;
const chap = (X, h, c) => { const q = sqrt(X + h); if (c >= 0) return q / (q * c + 1) * exp(-h); const x0 = sqrt(1 - c * c) * (X + h); return min(2 * sqrt(x0) * exp(min(X - x0, 60)) - q / (1 - q * c) * exp(-h), 1e6); };
export function airTo(h, c) {      // light left after the air between height h and something at cosine c from straight up
  const r = RE + h, s = sqrt(max(1 - c * c, 0)); let hit = c < 0 ? smooth(-9000, 3000, r * s - RE) : 1; if (h < 200) hit = smooth(-.012, .004, c);
  const oz = 15000 / sqrt(max(1 - (r * s / (RE + 25000)) ** 2, .012)) * (h < 40000 || c < 0 ? 1 : 0), a = HR * chap(RE / HR, h / HR, c), b = BM * 1.1 * HM * chap(RE / HM, h / HM, c);
  return [0, 1, 2].map((k) => exp(-(BR[k] * a + b + BO[k] * oz)) * hit);
}
const phR = (c) => 3 / (16 * PI) * (1 + c * c), phM = (c) => { const g = .77; return 3 / (8 * PI) * ((1 - g * g) * (1 + c * c)) / ((2 + g * g) * (1 + g * g - 2 * g * c) ** 1.5); };
// What the air sends to a point `p` (from Earth's center) from direction d, up to distance t1. S, M: the Sun and Moon from Earth's center.
export function air(p, d, t1, S, M, moonE, N = 12) {
  const L = [0, 0, 0], od = [0, 0, 0], sd = norm(S), md = norm(M), cs = dot(d, sd), cm = dot(d, md), pr = phR(cs), pm = phM(cs), qr = phR(cm), qm = phM(cm); let prev = 0;
  for (let i = 0; i < N; i++) {
    const t2 = t1 * ((i + 1) / N) ** 2.2, t = (prev + t2) / 2, ds = t2 - prev; prev = t2; const u = add(p, mul(d, t)), r = len(u), h = max(r - RE, 0), dr = exp(-h / HR), dm = exp(-h / HM), dz = max(0, 1 - abs(h - 25000) / 15000), c = dot(u, sd) / r, Ts = airTo(h, c);
    const a = sub(S, u), b = sub(M, u), la = len(a), lb = len(b), v = dot(a, b) < 0 ? 1 : left(asin(RS / la), asin(RM / lb), acos(clamp(dot(a, b) / la / lb, -1, 1))), ms = smooth(-.12, .35, c) * max(v, .0012), c2 = dot(u, md) / r, Tm = moonE > 0 ? airTo(h, c2) : null;
    for (let k = 0; k < 3; k++) { const e = BR[k] * dr + BM * 1.1 * dm + BO[k] * dz, T = exp(-(od[k] + e * ds / 2)); od[k] += e * ds; const s = BR[k] * dr + BM * dm; let J = Ts[k] * v * (BR[k] * dr * pr + BM * dm * pm) + s * ms * [.075, .086, .100][k]; if (Tm) J += moonE * (Tm[k] * (BR[k] * dr * qr + BM * dm * qm) + s * smooth(-.1, .3, c2) * .05); L[k] += T * J * ds * PI; }
  }
  return { L, T: od.map((x) => exp(-x)) };
}
// Brightness outdoors in lux by the Sun's height in degrees, from starlight to noon.
const LUX = [[-90, 2e-4], [-18, 6e-4], [-15, 1.6e-3], [-12, 8e-3], [-9, .11], [-6, 3.4], [-3, 60], [-.8, 420], [2, 1700], [5, 5600], [10, 14000], [20, 33000], [40, 72000], [90, 120000]];
const read = (x) => { let i = 0; while (i < LUX.length - 2 && x > LUX[i + 1][0]) i++; const [a, b] = [LUX[i], LUX[i + 1]], f = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return exp(log(a[1]) * (1 - f) + log(b[1]) * f); };
export function lightAt(p, t) {
  const s = look(p, t, 'sun'), m = look(p, t, 'moon'), covered = sunCovered(p, t), ph = phase(t), sh = earthShadow(t), e = sh.along > 0 ? clamp((sh.off - sh.umbra + RM) / (sh.pen - sh.umbra), 0, 1) : 1;
  const moonE = 2.5e-6 * ph.lit ** 2.2 * e ** 1.5, day = read(s.alt), lux = day * (1 - covered) + day * 6e-5 * covered + .27 * moonE / 2.5e-6 * max(0, sin(m.alt * D)) + 2e-4; return { sun: s, moon: m, covered, lit: ph.lit, moonE, lux, inShadow: 1 - e };
}
export const dusk = (lux, a, b) => a + (b - a) * clamp((log10(3) - log10(lux)) / 1.1, 0, 1);      // a above 3 lux, b below a quarter of a lux

const DIRS = []; for (let i = 0; i < 6; i++) { const e = ((i + .5) / 6) ** 2 * PI / 2 + .012, n = i > 4 ? 4 : 8, w = cos(e) * (i + .5) / 6 * PI / 6 * 2 * PI / n; for (let j = 0; j < n; j++) DIRS.push({ e, a: (j + (i & 1) * .5) / n * 2 * PI, w }); }
const Y = (x, y, z) => [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)], A = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25], K = [.282095, .488603, .488603, .488603, 1.092548, 1.092548, .315392, 1.092548, .546274];
// Everything the ground shaders need to know about the light at a place: sky light from every side, the Sun or Moon, and how wide the eye is open.
const STARS = PI * 8e-9;      // the light of a clear sky with no Sun and no Moon, about .0008 lux
export function ground(p, t, dir, eyeH = 3) {
  const o = at(t), f = frame(p, t), l = lightAt(p, t), P = mul(f.u, RE + eyeH), S = add(P, mul(l.sun.dir, l.sun.dist)), M = add(P, mul(l.moon.dir, l.moon.dist)), loc = (d) => [dot(d, f.e), dot(d, f.n), dot(d, f.u)];
  const end = (d) => { const b = dot(P, d), R = RE + ATM, c = dot(P, P) - R * R; return -b + sqrt(max(b * b - c, 0)); }, world = (x, y, z) => add(add(mul(f.e, x), mul(f.n, y)), mul(f.u, z));
  const bright = [], c = Array.from({ length: 9 }, () => [0, 0, 0]), E = [0, 0, 0], put = (L, x, y, z, w) => { const q = Y(x, y, z); for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) c[i][k] += L[k] * q[i] * w; };
  for (const q of DIRS) { const x = cos(q.e) * sin(q.a), y = cos(q.e) * cos(q.a), z = sin(q.e), d = world(x, y, z), { L } = air(P, d, end(d), S, M, l.moonE, 9); put(L, x, y, z, q.w); bright.push(L[1]); for (let k = 0; k < 3; k++) E[k] += L[k] * z * q.w; }
  const sd = loc(l.sun.dir), md = loc(l.moon.dir), sT = airTo(eyeH, sd[2]).map((x) => x * (1 - l.covered)), mT = airTo(eyeH, md[2]).map((x) => x * l.moonE), sunKey = sT[1] * max(sd[2], .02) >= mT[1] * max(md[2], .02);
  for (let i = 0; i < 40; i++) { const z = -(i + .5) / 40, r = sqrt(1 - z * z), a = i * 2.399963, up = [0, 1, 2].map((k) => (E[k] / PI + (sunKey ? sT : mT)[k] * max((sunKey ? sd : md)[2], 0)) * [.17, .155, .13][k]); put(up, r * cos(a), r * sin(a), z, 2 * PI / 40); }      // light the ground throws back up
  // The eye settles on the light it finds, but not all the way: dusk still looks dimmer than noon. A sky far brighter than the ground makes it close.
  // Dusk on the ground is blue. One scattering alone leaves it red, so its color is turned to what is measured under a sky with the Sun well down.
  const blue = sunKey ? smooth(-2.5, -7, asin(sd[2]) / D) * .9 : 0; if (blue) for (const v of [...c, E]) { const g = .3 * v[0] + .6 * v[1] + .1 * v[2]; [.70, .98, 1.75].forEach((x, k) => { v[k] += (g * x - v[k]) * blue; }); }
  const sh1 = c.map((v, i) => v.map((x) => x * A[i] * K[i])), zs = sd[2], zm = md[2], direct = PI * (sT[1] * max(zs, 0) + mT[1] * max(zm, 0)), side = PI * (sh1[0][1] + sh1[1][1] - sh1[6][1] - sh1[8][1]), tot = max(E[1] + direct, side * .7) + STARS;
  const deep = l.covered > .9999, key = .74 * (l.lux / 6e4) ** .125 * (deep ? .42 * dusk(l.lux, 1, .8) : dusk(l.lux, 1, 1.7)), glare = bright.sort((a, b) => b - a).slice(0, 9).reduce((a, b) => a + b) / 9, expo = min(PI * key / tot, .80 / (glare + STARS / PI)), night = dusk(l.lux, 0, 1) * (l.covered > .5 ? 0 : 1), fl = l.lux < 3 ? mix(.018, .058, clamp((-.7 - log10(l.lux)) / 1.8, 0, 1)) : .006;      // starlight and airglow, which are all there is on a night with no Moon
  const far = world(sin(dir) * .9999, cos(dir) * .9999, .012), hz = air(P, norm(far), 60000, S, M, l.moonE, 10), haze = hz.L.map((x, k) => x / max(1 - hz.T[k], .02) * expo), k1 = 1 - .72 * night;
  return { ...l, expo, night, covered: l.covered, sh: sh1.map((v, i) => v.map((x) => x * expo * (i ? k1 : 1))), amb: E.map((x) => x / PI * expo + fl), floor: fl, haze, keyL: sunKey ? sd : md, keyC: (sunKey ? sT : mT).map((x) => x * expo), sunKey,
    skyFloor: [.010, .021, .050].map((x) => x * dusk(l.lux, 0, 1) * (l.covered > .5 ? 0 : 1)), lamps: smooth(2.6, .6, log10(max(l.lux, 1e-4))) };
}
