// Floating balls: where the air from the tube goes. Here the room's air only counts where it has mixed in and slowed the stream. room.js moves and draws it.
//
// A bit of air is named by its place in the tube: how far from the middle, and which way. Without balls it would keep that place in
// the stream, which leans, widens and slows as model.js says. Each ball then moves it aside. At one height, the air that
// was p from the ball's middle line goes to X^(1/2), where the flow through a circle stays the same:
//     K X (X - s) = p^2 (X + h^2),      s = (the ball's radius)^2 - h^2,   h: height above the ball's middle,      and behind the ball s is the wake's radius^2 and h^2 dies out
// This is zero flow at the skin, so nothing goes into a ball. K > 1 squeezes the air to a thinner, faster layer, as a jet that is narrower than
// the ball makes. How fast the air rises follows from how much it was squeezed, so no air is made or lost. Eddies are added to p, not to the final place, so they too stay outside.
import * as M from './model.js?v=9b83c750';
import * as T from './around.js?v=9b83c750';
const { R, RHO, TUBE, clamp, mix, smooth, hash } = M;
export const NY = 90, DY = 0.01225, LOW = -6 * DY, TOP = LOW + (NY - 1) * DY;      // the heights at which paths are worked out: from inside the tube to where the air has thinned out
export const LEAVE = 0.70, CLOSE = 1.7;                     // where the air leaves the back of a ball, and where it has closed again behind it, in radii above the middle
const wake = (h) => { const u = clamp((h - LEAVE) / (CLOSE - LEAVE), 0, 1), w0 = Math.sqrt(1 - LEAVE * LEAVE); return (1 - u) ** 2 * ((1 + 2 * u) * w0 - u * (CLOSE - LEAVE) * LEAVE / w0); };      // how wide the quiet place behind the ball is: it goes on in the direction of the skin and closes smoothly
const HN = 73, HR = 3, HS = 2 * HR / (HN - 1), PN = 26, PS = 0.1, NEARER = 6;      // the table for one ball: heights in steps of HS radii, and places in steps of PS radii
const winAt = (h) => 1 - smooth(2, 3, Math.abs(h)), BASE = Float64Array.from({ length: HN }, (_, i) => winAt(-HR + i * HS) - (-HR + i * HS) ** 2);

// What one ball does to air that passes it. a: the radius of the stream there. Two tables: air that goes round the wake, and air that is drawn into it.
function around(a) {
  const out = [new Float32Array(HN * PN), new Float32Array(HN * PN)], ta = clamp(1.2 * a / R, 0.3, 1.5);
  for (let w = 0; w < 2; w++) for (let i = 0; i < HN; i++) {
    const h = -HR + i * HS, win = winAt(h), back = w === 0 && h > LEAVE, h2 = h * h;
    for (let j = 0; j < PN; j++) {
      const p2 = (j * PS) ** 2, near = back ? 1 - smooth(1.2, 2.4, j * PS) : 0, s = mix(win - h2, wake(h) ** 2, near), m = mix(h2, LEAVE * LEAVE * (wake(h) / wake(LEAVE)) ** 4, near); let K = 1, X = 0;
      for (let n = 0; n < 7; n++) {
        const q = K * s + p2; X = (q + Math.sqrt(q * q + 4 * K * p2 * m)) / (2 * K); const r2 = X + h2, r = Math.sqrt(r2) || 1e-6, th = Math.atan2(Math.sqrt(X), Math.abs(h)), t = th / (h < 0 ? ta : 0.95), sn = Math.max(1e-3, Math.sin(th));
        const c = Math.max(1, Math.min(3.5, t / Math.cbrt(1 + t * t * t) / sn)); K = 1 + (c - 1) * Math.min(1, r ** -NEARER);
      }
      out[w][i * PN + j] = X + h2 - win;      // how far outside the ball, as r^2 - R^2 in radii
    }
  }
  return out;
}
const kept = new Map(), tablesFor = (a) => { const k = Math.round(clamp(a / R, 0.36, 2.2) * 50); let t = kept.get(k); if (!t) { t = around(k / 50 * R); kept.set(k, t); } return t; };

// ---- what the simulation adds: the same ball moves air that is not yet near it too, and the air it has moved spreads round it and closes in behind it. around.js
// says by how much, for a ball e off the middle and h over the tube, at a height of s radii over the ball's middle, as a polynomial in the air's place in the tube
// (c toward the ball's side, d across).
const NC = 18, W4 = [0, 0, 0, 0], PICK = [0, 0, 0];
function between(list, v) { let i = 0; while (i < list.length - 2 && v > list[i + 1]) i++; PICK[0] = i; PICK[1] = clamp((v - list[i]) / (list[i + 1] - list[i]), 0, 1); }
function shift(e, h, out) {      // the table for one place of the ball, KNOTS x NC numbers, in meters
  between(T.OFF, e); const a = PICK[0], f = PICK[1]; between(T.HIGH, h); const b = PICK[0], g = PICK[1], n = T.KNOTS * NC, at = (i, j) => (i * T.HIGH.length + j) * n;
  const A = at(a, b), B = at(a, b + 1), C = at(a + 1, b), D = at(a + 1, b + 1); for (let i = 0; i < n; i++) out[i] = mix(mix(TABLE[A + i], TABLE[B + i], g), mix(TABLE[C + i], TABLE[D + i], g), f); return out;
}
const TABLE = T.numbers();
function spline(s) { const u = clamp((s - T.FROM) / T.STEP, 0, T.KNOTS - 3 - 1e-9), i = u | 0, f = u - i, g = 1 - f; W4[0] = g * g * g / 6; W4[1] = (3 * f * f * f - 6 * f * f + 4) / 6; W4[2] = (3 * g * g * g - 6 * g * g + 4) / 6; W4[3] = f * f * f / 6; return i; }

// ---- the whole stream at one moment
export const REACH = [0.16, 0.23];                         // a ball farther off the middle than this moves the stream less and less
// FOOT: over at least this height, and otherwise over all the room under the ball, the air turns from going straight up to going round it.
const FOOT = 0.008, LAYER = 0.055, STIR = 0.033, SIDEWAYS = 0.25;           // LAYER: the slowed air at the rim of the stream grows by this share of the height. STIR: how far eddies throw the air at the rim, high up, m. SIDEWAYS: never farther than this share of the height, as eddies go sideways at a quarter of the stream's speed or less
export function flow(U, balls) {
  const S = M.stream(U, balls), F = { U, S, bs: [] }, top = T.HIGH[T.HIGH.length - 1];
  // stop: where on the ball the stream comes to rest, and rest: the pressure there (less when only the slowed rim of the stream meets it). meets: how far that is from under the ball's middle. When a ball is well aside, that is on its side, just inside the edge of the stream
  let taken = 0; const mid = (y) => { let x = 0, z = 0; for (const q of F.bs) { const m = middle(q, y); x += m[0]; z += m[1]; } return [x, z]; };
  for (const s of S) if (s.ball >= 0) {
    const c = balls[s.ball].p, A = mid(c[1]), ex = c[0] - A[0], ez = c[2] - A[1], e = Math.hypot(ex, ez); if (e > 0.45) continue;
    // a ball over another one meets a stream like the one at the highest place in the table, only slower
    // from: where the air begins to turn. Over a ball that stands in the stream, that is not before the stream has gone round it. If the two are close, the stream is still a ring and meets the upper ball partway up
    const u = e > 1e-6 ? [ex / e, ez / e] : [1, 0], meets = Math.min(0.9 * R, e - 0.033 * Math.tanh(e / 0.033)), last = F.bs[F.bs.length - 1], behind = last ? 1 - smooth(0.06, 0.13, last.e) : 0, close = behind * (last ? 1 - smooth(2.2 * R, 3.2 * R, c[1] - last.c[1]) : 0), from = last ? behind * mix(last.c[1] + 0.5 * R, (last.c[1] + c[1]) / 2, close) : 0, high = mix(c[1], top, taken), q = { c, s, take: s.take, hold: 1 - smooth(REACH[0], REACH[1], e), tab: tablesFor(edgeOf(s.b)), stop: [c[0] - meets * u[0], c[1] - Math.sqrt(R * R - meets * meets), c[2] - meets * u[1]], from, foot: Math.max(from + FOOT, c[1] - Math.sqrt(Math.max(0, R * R - Math.max(0.7 * R * close, e - TUBE.ri) ** 2))), rest: 0.98 * (s.Uc / U) ** 2 * (1 - 0.25 * smooth(0.04, 0.09, e)), e, u, T: shift(e, high, new Float32Array(T.KNOTS * NC)), D: new Float32Array(NY * NC) }, full = from ? 1 : smooth(0, 1, 0.0125 / q.foot), rate = M.speedOf(S[0].J, M.widthAt(high)) / s.Uc;
    for (let k = 0; k < NY; k++) { const y = LOW + k * DY, i = spline((Math.max(y, 0.0125) - c[1]) / R), g = y <= 0 ? 0 : Math.min(1, smooth(0, 1, (y - from) / (q.foot - from)) / full); for (let p = 0; p < NC; p++) { let v = 0; for (let a = 0; a < 4; a++) v += W4[a] * q.T[(i + a) * NC + p]; q.D[k * NC + p] = p < 10 ? v * g : p < 14 ? (y <= 0 ? 0 : v * Math.min(1, y / 0.0125) * rate) : v / (rate * rate) * (from ? g : 1); } }
    F.bs.push(q); taken = Math.max(taken, s.take);
  }
  return F;
}
function middle(q, y) { const u = clamp((y - LOW) / DY, 0, NY - 1.001), k = u | 0, f = u - k, D = q.D, g = (k0) => D[k0] + (D[k0 + 2] + D[k0 + 3]) / 4, x = mix(g(k * NC), g((k + 1) * NC), f); return [x * q.u[0], x * q.u[1]]; }      // where a ball puts the middle of the stream
// Once the stream has mixed, its air is thickest in the middle and thins out to the sides. How far that has gone, 0 to 1:
const mixed = (w) => clamp((w / TUBE.ri - 1) / 1.2, 0, 1);
export function edgeOf(b) { return b * mix(1, 1.45, smooth(1, 2.2, b / TUBE.ri)); }      // the tube's air reaches farther out than the half-speed line, once the stream has mixed

// Moves the place [x, z] at height y out of the way of the balls. into: 0 goes round the wake, 1 is drawn into it. Returns how much slower it rises there.
// way: for each ball, the side on which this bit of air comes up to it. Air that has started round one side of a ball never crosses to the other through the middle.
export const at = new Float64Array(2);
const softly = (v, w) => (v > 6 * w ? v : v < -30 * w ? 0 : w * Math.log(1 + Math.exp(v / w)));
export function place(F, y, into, way, upTo = 9) {
  let slow = 1; const bs = F.bs;
  for (let n = 0; n < bs.length && n < upTo; n++) {
    const q = bs[n], cx = q.c[0], cz = q.c[2], h = (y - q.c[1]) / R; if (h <= -HR || h >= HR - 1e-6 || y <= 0 || q.hold <= 0) continue; let dx = at[0] - cx, dz = at[1] - cz, p2 = Math.max(1e-14, (dx * dx + dz * dz) / (R * R)), p = Math.sqrt(p2);
    if (way && h > -1.5 && h < 2.9 && p < 1.6) { const wx = way[2 * n], wz = way[2 * n + 1], d = dx * wx + dz * wz, least = 0.3 * R * smooth(-1, -0.3, h), k = smooth(-1.5, -1.02, h) * (1 - smooth(1.2, 2.9, h)) * (1 - smooth(1, 1.6, p)), more = (least + softly(d - least, 0.02 * R + 0.25 * least) - d) * k; if (more > 1e-9) { dx += wx * more; dz += wz * more; const far = Math.hypot(dx, dz) || 1, g = mix(Math.max(p * R, 1e-7), far, smooth(0, 0.7, h)) / far; dx *= g; dz *= g; p2 = Math.max(1e-14, (dx * dx + dz * dz) / (R * R)); p = Math.sqrt(p2); } }
    const h2 = h * h, ah = h < 0 ? -h : h, win = ah < 2 ? 1 : 1 - smooth(2, 3, ah);
    let D, J, base = win - h2;      // D: how far outside the ball, X - base. At its skin D changes evenly from one height of the table to the next, but before and behind the ball X does
    if (p >= (PN - 1) * PS) { const s = win - h2, r = s + p2, w = Math.sqrt(r * r + 4 * p2 * h2); D = (r + w) / 2 + h2 - win; J = 0.5 * (1 + (r + 2 * h2) / w); }
    else {
      const i = (h + HR) / HS, i0 = Math.min(HN - 2, i | 0), fi = i - i0; if (h < -1 || h > 0.75) base = BASE[i0] + (BASE[i0 + 1] - BASE[i0]) * fi; const j = (p / PS) | 0, a2 = j * j * PS * PS, span = (2 * j + 1) * PS * PS, g = (p2 - a2) / span, a = i0 * PN + j, b = a + PN; let T = q.tab[0], l = T[a] + (T[b] - T[a]) * fi, r = T[a + 1] + (T[b + 1] - T[a + 1]) * fi; D = l + (r - l) * g; J = (r - l) / span;
      if (into > 0 && h > 0) { T = q.tab[1]; l = T[a] + (T[b] - T[a]) * fi; r = T[a + 1] + (T[b + 1] - T[a + 1]) * fi; D += (l + (r - l) * g - D) * into; J += ((r - l) / span - J) * into; }
    }
    let X = D + base; const part = q.hold * (y < q.foot ? smooth(0, 1, (y - q.from) / (q.foot - q.from)) : 1); if (part < 1) { X = p2 + (X - p2) * part; J = 1 + (J - 1) * part; }
    X = Math.max(X, p2 * 0.2, 1e-14); const k = Math.sqrt(X / p2); at[0] = cx + dx * k; at[1] = cz + dz * k; slow *= Math.max(0.12, J);
  }
  // nothing goes into a ball, also where two balls nearly touch and going round one leads into the other
  for (let n = 0; n < bs.length; n++) { const q = bs[n], dy = y - q.c[1]; if (dy > R || dy < -R) continue; const dx = at[0] - q.c[0], dz = at[1] - q.c[2], r2 = dx * dx + dz * dz, w2 = R * R * 1.0004 - dy * dy; if (r2 < w2) { const k = Math.sqrt(w2 / Math.max(r2, 1e-12)); at[0] = q.c[0] + dx * k; at[1] = q.c[2] + dz * k; } }
  return slow;
}

// ---- eddies: smooth noise in three numbers, -1 to 1
const GRAIN = new Float32Array(4096); for (let i = 0; i < 4096; i++) GRAIN[i] = 2 * hash(i * 13 + 5) - 1;
function vnoise(x, y, z, k) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let fx = x - X, fy = y - Y, fz = z - Z; fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy); fz *= fz * (3 - 2 * fz);
  const i = Math.imul(X, 1619) + Math.imul(Y, 3137) + Math.imul(Z, 6971) + Math.imul(k, 1013), G = GRAIN, a = G[i & 4095], b = G[(i + 1619) & 4095], c = G[(i + 3137) & 4095], d = G[(i + 4756) & 4095], e = G[(i + 6971) & 4095], f = G[(i + 8590) & 4095], g = G[(i + 10108) & 4095], h = G[(i + 11727) & 4095];
  const l = a + (b - a) * fx, m = c + (d - c) * fx, n = e + (f - e) * fx, o = g + (h - g) * fx, u = l + (m - l) * fy, v = n + (o - n) * fy; return u + (v - u) * fz;
}
// The eddies that one bit of air is caught in, from the tube to the top. Bits that leave the tube at about the same place and time are caught in the same ones.
// At the rim the stream rolls up into rings. They pair up as they rise, so the eddies grow with height, from about as wide as the rim's slow layer to about as wide as the stream.
const SIZES = [0.045, 0.09, 0.18, 0.36], BAND = [3, 2.7, 2.4, 1.9], NE = 4, E = new Float64Array(NE * 3 + 2), LEAN = new Float64Array(6);      // SIZES: meters of the stream from one eddy to the next
export function eddies(F, l, t0) { rolls(F.U, l, t0); for (let n = 0; n < F.bs.length; n++) sideOf(F, l, n, LEAN, true); }
function rolls(U, l, t0) {
  const c = l.c, s = l.s, r = l.r; for (let j = 0; j < NE; j++) {
    const e = t0 * U / SIZES[j], b = BAND[j], ring = 2.4 * vnoise(3.3 * j + 0.5, 0.5, e, 5), fine = 1.3; const x = 2.2 * vnoise(c * b + 9 + 17 * j, s * b, e, 1) + fine * vnoise(c * b * 2.3, s * b * 2.3 + 17 * j, e * 2.1, 3), z = 2.2 * vnoise(c * b, s * b + 9 + 17 * j, e, 2) + fine * vnoise(c * b * 2.3 + 17 * j, s * b * 2.3, e * 2.1, 4);
    E[3 * j] = x + ring * c; E[3 * j + 1] = z + ring * s; E[3 * j + 2] = 2.4 * r * r * vnoise(3.3 * j + 0.5, 0.5, e + 0.45, 5);      // the last: along the stream, a quarter turn behind, so that the rim's air goes round and round
  }
  const e = t0 * U / 0.055; E[NE * 3] = clamp(1.6 * vnoise(c * 2.2 + 5, s * 2.2, e * 1.3, 6) + 0.2, 0, 1); E[NE * 3 + 1] = clamp(1.6 * vnoise(c * 2.2, s * 2.2 + 5, e * 1.3, 11) + 0.2, 0, 1);
}
// The same for a bit of the room's air: l: where it is in the stream, across and as a share of its radius, as { c, s, r }; t0: when the tube's air beside it left the tube.
export function swirl(U, l, t0, y, stir) { rolls(U, l, t0); eddyAt(null, l, y, stir); return push; }
const push = new Float64Array(3);
function eddyAt(F, l, y, stir) {      // how far the eddies have moved the bit, by the time it gets to height y
  const u = clamp(Math.log2(clamp(1.0 * y + 0.02, 0.045, 0.3) / 0.045), 0, NE - 1.001), j = u | 0, f = (u - j) * Math.PI / 2, a = Math.cos(f), b = Math.sin(f), cen = Math.min(1, 0.2 + 0.85 * Math.max(0, y) ** 1.5), g = stir * mix(cen, 1, l.r * l.r); push[0] = g * (a * E[3 * j] + b * E[3 * j + 3]); push[1] = g * (a * E[3 * j + 1] + b * E[3 * j + 4]); push[2] = g * (a * E[3 * j + 2] + b * E[3 * j + 5]);
  const most = SIDEWAYS * Math.max(y, 0.002), k = 1 / Math.sqrt(1 + (push[0] * push[0] + push[1] * push[1]) / (most * most)); push[0] *= k; push[1] *= k;
}
const ONWARD = 0.5;                                        // which side of the next ball air goes to: half by where it is just under that ball, half by where it is heading
// the side on which air comes up to ball n
function sideOf(F, l, n, way, eddy) {
  const b = F.bs[n], y = Math.max(0.002, b.c[1] - 1.02 * R), get = (h) => { const u = clamp((h - LOW) / DY, 0, NY - 1.001), k = u | 0, f = u - k; at[0] = l.px[k] + (l.px[k + 1] - l.px[k]) * f; at[1] = l.pz[k] + (l.pz[k + 1] - l.pz[k]) * f; if (eddy) { eddyAt(F, l, h, STIRS[k]); at[0] += push[0]; at[1] += push[1]; } };
  let ox = 0, oz = 0; if (n) { get(b.c[1]); ox = at[0]; oz = at[1]; } get(y); if (n) place(F, y, 0, way, n); const g = n ? ONWARD : 0, dx = mix(at[0], ox, g) - b.c[0], dz = mix(at[1], oz, g) - b.c[2], d = Math.hypot(dx, dz) || 1; way[2 * n] = dx / d; way[2 * n + 1] = dz / d;
}

// ---- the stream without a ball, at each height: how far out its air reaches, how thick the slowed air at its rim is, how fast it goes against the air in the tube, and how far eddies throw the air at its rim
export const STIRS = new Float32Array(NY); const WIDE = new Float32Array(NY), THIN = new Float32Array(NY), FREE = new Float32Array(NY);
for (let k = 0; k < NY; k++) { const y = LOW + k * DY, b = y <= 0 ? TUBE.ri : M.widthAt(y); WIDE[k] = edgeOf(b); THIN[k] = Math.max(1e-4, LAYER * y); FREE[k] = y <= 0 ? 1 : M.speedOf(M.momentum(1), b); STIRS[k] = y <= 0 ? 0 : STIR * (1 - Math.exp(-y / 0.25)); }

// ---- lines of air. Each carries the same amount of air, and is worked out afresh for where the balls are now.
export function lines(count, seed = 1, o = {}) {
  const L = []; for (let i = 0; i < count; i++) { const u = (i + 0.5) / count, v = (i * 0.61803398875 + seed * 0.37) % 1; L.push(o.pick ? o.pick(u, v) : { r: Math.sqrt(u) * 0.985, a: 2 * Math.PI * ((i * 0.7548776662) % 1), late: (i * 0.5698402910) % 1 }); }
  L.forEach((l, i) => { l.c = l.r * Math.cos(l.a); l.s = l.r * Math.sin(l.a); l.far = 0.62 * Math.sqrt(-Math.log(1 - 0.985 * l.r * l.r)) / l.r; l.id = seed * 100003 + i * 7919; for (const k of ['t', 'cp', 'x', 'z', 'px', 'pz', 'held', 'out', 'free']) l[k] = new Float32Array(NY); l.way = new Float64Array(6); alone(l); }); return L;
}
// Without a ball: how far out line l goes at each height (against its place in the tube), and how fast its air rises (against the air in the tube).
function alone(l) {
  const r = l.r; for (let k = 0; k < NY; k++) {
    const a = 2 * TUBE.ri / THIN[k], I = r * r + 2 * (Math.exp(-a * (1 - r)) * (r / a - 1 / (a * a)) + Math.exp(-a) / (a * a)), far = mixed(WIDE[k]), rim = 0.5 * (1 + Math.tanh(TUBE.ri * (1 - r) / THIN[k]));      // near the tube the slowed air at the rim takes more room
    l.out[k] = mix(TUBE.ri * Math.sqrt(Math.max(I, r * r)) / r, WIDE[k] * Math.min(1.9, l.far), far); l.free[k] = FREE[k] * mix(rim, Math.max(0.42, Math.exp(-0.85 * r * r)), far);
  }
}
// Where the air of line l would be at level k if the balls only bent the stream but did not stand in it.
function would(F, l, k) {
  const g = l.out[k];
  let x = l.c * g, z = l.s * g, late = 0, cp = 0; for (const q of F.bs) { const u = q.u[0], v = q.u[1], c = l.c * u + l.s * v, s = l.s * u - l.c * v, D = q.D, o = k * NC, c2 = c * c, s2 = s * s, X = D[o] + D[o + 1] * c + D[o + 2] * c2 + D[o + 3] * s2 + D[o + 4] * c2 * c + D[o + 5] * c * s2, Z = s * (D[o + 6] + D[o + 7] * c + D[o + 8] * c2 + D[o + 9] * s2); x += X * u - Z * v; z += X * v + Z * u; late += D[o + 10] + D[o + 11] * c + D[o + 12] * c2 + D[o + 13] * s2; cp += D[o + 14] + D[o + 15] * c + D[o + 16] * c2 + D[o + 17] * s2; }
  l.px[k] = x; l.pz[k] = z; l.held[k] = late; l.cp[k] = cp;
}
const FASTEST = 0.8;
// How long the air of each line takes to get to each height, and the pressure it has there, against the room's, as a share of 1/2 rho U^2 at the tube.
// Only up to the height `top`: a close view needs no more.
export function trace(F, L, top = TOP) {
  const { bs } = F, plugged = bs.length ? M.backed(bs[0].s) : 0;
  for (const l of L) {
    for (let k = 0; k < NY; k++) if (LOW + k * DY <= top + 2 * DY) would(F, l, k); else { l.px[k] = l.px[k - 1]; l.pz[k] = l.pz[k - 1]; }
    for (let n = 0; n < bs.length; n++) sideOf(F, l, n, l.way, false);
    let t = 0, was = 0, px = 0, pz = 0; for (let k = 0; k < NY; k++) {
      const y = LOW + k * DY; if (y > top + 2 * DY) { t += 1; l.t[k] = t; l.x[k] = l.x[k - 1]; l.z[k] = l.z[k - 1]; l.cp[k] = l.cp[k - 1]; continue; }
      at[0] = l.px[k]; at[1] = l.pz[k]; const slow = place(F, y, 0, l.way), V = l.free[k]; l.x[k] = at[0]; l.z[k] = at[1];
      // how long it takes: as fast as the stream goes without a ball, held up or squeezed past by the ball, and never much faster than the air in the tube
      const wait = 1 / V + Math.min(5, slow) - 1, mx = at[0] - px, mz = at[1] - pz; if (k) t += Math.max(FASTEST * Math.sqrt(DY * DY + mx * mx + mz * mz), ((wait + was) / 2) * DY + l.held[k] - l.held[k - 1]) / F.U; l.t[k] = t; was = wait;
      px = at[0]; pz = at[1]; if (plugged > 0.01) l.cp[k] += plugged * (1 - smooth(0.6 * TUBE.ri, 1.25 * TUBE.ri, Math.hypot(at[0], at[1]))) * (1 - smooth(0.002, 0.05, y));
    }
  }
  return L;
}
// The pressure at a place: what the table says (cp), and two small places that it is too coarse to hold.
export function pressed(F, x, y, z, cp) {
  const { bs } = F; if (y > 0) for (let n = 0; n < bs.length; n++) {
    // Where the stream meets a ball it comes nearly to rest, and what it loses in speed it gains in pressure.
    const b = bs[n], dx = x - b.stop[0], dy = y - b.stop[1], dz = z - b.stop[2], d = (dx * dx + dy * dy + dz * dz) / (0.5 * b.s.b * b.s.b); if (d < 6 && b.rest > cp) cp += (b.rest - cp) * Math.exp(-d) * b.hold;
    // Between two balls that are close the air has to turn in and out again, so the pressure there is high. It is what the balls get from it, over the area it works on, and it is gone at the outer edge of the stream.
    if (n + 1 === bs.length) break; const o = bs[n + 1], h = (y - b.c[1]) / R, up = (y - o.c[1]) / R; if (h < 0.5 || up > -0.3) continue; const mx = x - (b.c[0] + o.c[0]) / 2, mz = z - (b.c[2] + o.c[2]) / 2;
    cp += (b.s.over + o.s.up * Math.exp(-Math.max(0, h - up - 2) / 0.35)) / (0.5 * RHO * F.U * F.U * Math.PI * 0.0064) * smooth(0.5, 0.9, h) * (1 - smooth(-0.8, -0.3, up)) * (1 - smooth(0.6 * R, 1.2 * R, Math.sqrt(mx * mx + mz * mz)));
  }
  return cp;
}
// The bit of air of line l that left the tube at time t0, once it has been on its way for tau seconds: [x, y, z, pressure, strength].
// eddies(F, l, t0) must have been called for it. False when it is past the top.
export const bit = new Float64Array(5);
export function find(F, l, tau) {
  const T = l.t; if (tau < 0 || tau >= T[NY - 1]) return false; let a = 0, b = NY - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= tau) a = m; else b = m; }
  let f = (tau - T[a]) / (T[b] - T[a]), y = LOW + (a + f) * DY; const st = mix(STIRS[a], STIRS[b], f); if (st > 0) { eddyAt(F, l, y, st); y = Math.max(Math.min(y, 0.004), y + push[2]); } else push[0] = push[1] = 0;
  const v = clamp((y - LOW) / DY, 0, NY - 1.001); a = v | 0; f = v - a; b = a + 1; at[0] = l.px[a] + (l.px[b] - l.px[a]) * f + push[0]; at[1] = l.pz[a] + (l.pz[b] - l.pz[a]) * f + push[1]; place(F, y, st > 0 ? mix(E[NE * 3], E[NE * 3 + 1], clamp(y / 0.7, 0, 1)) : 0, LEAN);
  bit[0] = at[0]; bit[1] = y; bit[2] = at[1]; bit[3] = pressed(F, at[0], y, at[1], l.cp[a] + (l.cp[b] - l.cp[a]) * f); bit[4] = (1 - smooth(0.80, TOP - 0.02, y)) * smooth(LOW, LOW + 0.03, y); return true;
}
