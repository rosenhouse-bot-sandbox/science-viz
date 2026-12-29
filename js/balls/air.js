// Floating balls: where the air from the tube goes. The room's own air is left out, except where it has mixed in and slowed the stream.
//
// A bit of air is named by its place in the tube: how far from the middle, and which way. Without balls it would keep that place in
// the stream, which leans, widens and slows as model.js says. Each ball then moves it aside. At one height, the air that
// was p from the ball's middle line goes to X^(1/2), where the flow through a circle stays the same:
//     K X (X - s) = p^2 (X + h^2),      s = (the ball's radius)^2 - h^2,   h: height above the ball's middle
// This is zero flow at the skin, so nothing goes into a ball. K > 1 squeezes the air to a thinner, faster layer, as a jet that is narrower than
// the ball makes. How fast the air rises follows from how much it was squeezed, so no air is made or lost. Eddies are added to p, not to the final place, so they too stay outside.
import * as M from './model.js?v=95825051';
const { R, RHO, TUBE, clamp, mix, smooth, hash } = M;
export const LOW = -0.07, TOP = 1.02, NY = 90, DY = (TOP - LOW) / (NY - 1);      // the heights at which paths are worked out: from inside the tube to where the air has thinned out
export const LEAVE = 0.70, CLOSE = 1.34;                    // where the air leaves the back of a ball, and where it has closed again behind it, in radii above the middle
const HN = 73, HR = 3, HS = 2 * HR / (HN - 1), PN = 26, PS = 0.1, NEARER = 6;      // the table for one ball: heights in steps of HS radii, and places in steps of PS radii

// What one ball does to air that passes it. a: the radius of the stream there. Two tables: air that goes round the wake, and air that is drawn into it.
function around(a) {
  const out = [new Float32Array(HN * PN), new Float32Array(HN * PN)], ta = clamp(1.2 * a / R, 0.3, 1.5);
  for (let w = 0; w < 2; w++) for (let i = 0; i < HN; i++) {
    const h = -HR + i * HS, win = 1 - smooth(2, 3, Math.abs(h)), rb = (1 + (w ? 0 : (CLOSE * CLOSE - 1) * smooth(LEAVE, CLOSE, h))) * win, s = rb - h * h;
    for (let j = 0; j < PN; j++) {
      const p2 = (j * PS) ** 2; let K = 1, X = 0;
      for (let n = 0; n < 7; n++) {
        const q = K * s + p2; X = (q + Math.sqrt(q * q + 4 * K * p2 * h * h)) / (2 * K); const r2 = X + h * h, r = Math.sqrt(r2) || 1e-6, th = Math.atan2(Math.sqrt(X), Math.abs(h)), t = th / (h < 0 ? ta : 0.95), sn = Math.max(1e-3, Math.sin(th));
        const c = Math.max(1, Math.min(3.5, t / Math.cbrt(1 + t * t * t) / sn)); K = 1 + (c - 1) * Math.min(1, r ** -NEARER);
      }
      out[w][i * PN + j] = X + h * h - win;      // how far outside the ball, as r^2 - R^2 in radii
    }
  }
  return out;
}
const kept = new Map(), tablesFor = (a) => { const k = Math.round(clamp(a / R, 0.36, 2.2) * 50); let t = kept.get(k); if (!t) { t = around(k / 50 * R); kept.set(k, t); } return t; };

// ---- the whole stream at one moment
const soft = (u, w) => (u > 12 * w ? u : u < -12 * w ? 0 : w * Math.log(1 + Math.exp(u / w)));
export function flow(U, balls) {
  const S = M.stream(U, balls), bs = S.filter((s) => s.ball >= 0 && s.take > 0.002).map((s) => { const c = balls[s.ball].p; return { c, s, take: s.take, tab: tablesFor(edgeOf(s.b)), foot: Math.max(0.008, c[1] - R) }; });
  const F = { U, S, bs, wide: new Float32Array(NY), speed: new Float32Array(NY), ax: new Float32Array(NY), az: new Float32Array(NY), stir: new Float32Array(NY) };
  for (let k = 0; k < NY; k++) {
    const y = LOW + k * DY; let i = 0; while (i < S.length - 1 && y > S[i + 1].y0) i++; const s = S[i]; let b, V;
    if (y <= 0) { b = TUBE.ri; V = U; } else { b = M.widthAt(s.s0 + (y - s.y0)); V = M.speedOf(s.J, b); if (i > 0) { const t = smooth(-0.1, 1.2, (y - s.y0) / R), q = S[i - 1], b0 = M.widthAt(q.s0 + (y - q.y0)); V = mix(M.speedOf(q.J, b0), V, t); b = mix(b0, b, t); } }
    F.wide[k] = edgeOf(b); F.speed[k] = V; let x = 0, z = 0; for (let j = 0; j < S.length; j++) { const m = S[j].m, l = j ? S[j - 1].m : [0, 0], q = j ? soft(y - S[j].y0, 0.04) : Math.max(0, y); x += (m[0] - l[0]) * q; z += (m[1] - l[1]) * q; } F.ax[k] = x; F.az[k] = z;
    let st = y <= 0 ? 0 : 0.30 * Math.min(1, y / 0.10) * (0.012 + 0.34 * Math.max(0, b - TUBE.ri)); for (const q of bs) st += 0.013 * q.take * smooth(0.2, 1.5, (y - q.c[1]) / R); F.stir[k] = st;
  }
  return F;
}
// Once the stream has mixed, its air is thickest in the middle and thins out to the sides. How far that has gone, 0 to 1:
const mixed = (w) => clamp((w / TUBE.ri - 1) / 1.2, 0, 1);
export function edgeOf(b) { return b * mix(1, 1.45, smooth(1, 2.2, b / TUBE.ri)); }      // the tube's air reaches farther out than the half-speed line, once the stream has mixed

// Moves the place [x, z] at height y out of the way of the balls. into: 0 goes round the wake, 1 is drawn into it. Returns how much slower it rises there.
// way: for each ball, the side on which this line of air comes up to it. Air that has started round one side of a ball stays on that side until it has left.
export const at = new Float64Array(2);
export function place(F, y, into, way, upTo = 9) {
  let slow = 1; const bs = F.bs;
  for (let n = 0; n < bs.length && n < upTo; n++) {
    const q = bs[n], cx = q.c[0], cz = q.c[2], h = (y - q.c[1]) / R; if (h <= -HR || h >= HR - 1e-6 || y <= 0) continue; let dx = at[0] - cx, dz = at[1] - cz, p2 = Math.max(1e-14, (dx * dx + dz * dz) / (R * R)), p = Math.sqrt(p2);
    if (way && h > -1.7 && h < 2.6 && p < 2) { const k = smooth(-1.7, -1.02, h) * (1 - smooth(1.4, 2.6, h)) * (1 - smooth(1.1, 2, p)), r = p * R; dx += (way[2 * n] * r - dx) * k; dz += (way[2 * n + 1] * r - dz) * k; if (k < 1) { p2 = Math.max(1e-14, (dx * dx + dz * dz) / (R * R)); p = Math.sqrt(p2); } }
    const h2 = h * h, ah = h < 0 ? -h : h, win = ah < 2 ? 1 : 1 - smooth(2, 3, ah);
    let D, J;
    if (p >= (PN - 1) * PS) { const s = win - h2, r = s + p2, w = Math.sqrt(r * r + 4 * p2 * h2); D = (r + w) / 2 + h2 - win; J = 0.5 * (1 + (r + 2 * h2) / w); }
    else {
      const i = (h + HR) / HS, i0 = Math.min(HN - 2, i | 0), fi = i - i0, j = (p / PS) | 0, a2 = j * j * PS * PS, span = (2 * j + 1) * PS * PS, g = (p2 - a2) / span, a = i0 * PN + j, b = a + PN; let T = q.tab[0], l = T[a] + (T[b] - T[a]) * fi, r = T[a + 1] + (T[b + 1] - T[a + 1]) * fi; D = l + (r - l) * g; J = (r - l) / span;
      if (into > 0 && h > 0) { T = q.tab[1]; l = T[a] + (T[b] - T[a]) * fi; r = T[a + 1] + (T[b + 1] - T[a + 1]) * fi; D += (l + (r - l) * g - D) * into; J += ((r - l) / span - J) * into; }
    }
    let X = D + win - h2; if (y < q.foot) { const foot = smooth(0, 1, y / q.foot); X = p2 + (X - p2) * foot; J = 1 + (J - 1) * foot; }
    X = Math.max(X, p2 * 0.2, 1e-14); const k = Math.sqrt(X / p2); at[0] = cx + dx * k; at[1] = cz + dz * k; slow *= Math.max(0.12, J);
  }
  // where two balls nearly touch, going round one can lead into the other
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
const E = new Float64Array(6), EDDY = 0.055;               // EDDY: meters of the stream from one eddy to the next
export function eddies(F, l, t0) {
  const e = t0 * F.U / EDDY, c = l.c, s = l.s, puff = 0.8 * vnoise(0.5, 0.5, e * 0.9, 5);
  E[0] = 1.5 * vnoise(c * 1.6 + 9, s * 1.6, e, 1) + 0.9 * vnoise(c * 4, s * 4, e * 2.6, 3) + puff * c; E[1] = 1.5 * vnoise(c * 1.6, s * 1.6 + 9, e, 2) + 0.9 * vnoise(c * 4, s * 4, e * 2.6, 4) + puff * s;
  E[2] = 1.5 * vnoise(c * 1.6 + 29, s * 1.6, e * 0.8, 7) + 1.1 * vnoise(c * 5, s * 5, e * 2.1, 8); E[3] = 1.5 * vnoise(c * 1.6, s * 1.6 + 29, e * 0.8, 9) + 1.1 * vnoise(c * 5, s * 5, e * 2.1, 10);
  E[4] = clamp(1.6 * vnoise(c * 2.2 + 5, s * 2.2, e * 1.3, 6) + 0.2, 0, 1); E[5] = clamp(1.6 * vnoise(c * 2.2, s * 2.2 + 5, e * 1.3, 11) + 0.2, 0, 1);
}

const ONWARD = 0.5;                                        // which side of the next ball air goes to: half by where it is just under that ball, half by where it is heading
// ---- lines of air. Each carries the same amount of air, and is worked out afresh for where the balls are now.
export function lines(count, seed = 1, o = {}) {
  const L = []; for (let i = 0; i < count; i++) { const u = (i + 0.5) / count, v = (i * 0.61803398875 + seed * 0.37) % 1; L.push(o.pick ? o.pick(u, v) : { r: Math.sqrt(u) * 0.985, a: 2 * Math.PI * ((i * 0.7548776662) % 1), late: (i * 0.5698402910) % 1 }); }
  L.forEach((l, i) => { l.c = l.r * Math.cos(l.a); l.s = l.r * Math.sin(l.a); l.far = Math.min(1.9, 0.62 * Math.sqrt(-Math.log(1 - 0.985 * l.r * l.r)) / l.r) - 1; l.id = seed * 100003 + i * 7919; l.t = new Float32Array(NY); l.cp = new Float32Array(NY); l.x = new Float32Array(NY); l.z = new Float32Array(NY); l.way = new Float64Array(6); }); return L;
}
// How long the air of each line takes to get to each height, and the pressure it has there, against the room's, as a share of 1/2 rho U^2 at the tube.
// Only up to the height `top`: a close view needs no more.
export function trace(F, L, top = TOP) {
  const { bs } = F;
  const base = (l, y) => { const u = clamp((y - LOW) / DY, 0, NY - 1.001), k = u | 0, f = u - k, w = mix(F.wide[k], F.wide[k + 1], f), g = w * (1 + l.far * mixed(w)); at[0] = mix(F.ax[k], F.ax[k + 1], f) + l.c * g; at[1] = mix(F.az[k], F.az[k + 1], f) + l.s * g; };
  const plugged = bs.length ? M.backed(bs[0].s) : 0;
  for (const l of L) {
    bs.forEach((b, n) => { const y = Math.max(0.002, b.c[1] - 1.02 * R); base(l, b.c[1]); const ox = at[0], oz = at[1]; base(l, y); place(F, y, 0, l.way, n); const g = n ? ONWARD : 0, dx = mix(at[0], ox, g) - b.c[0], dz = mix(at[1], oz, g) - b.c[2], d = Math.hypot(dx, dz) || 1; l.way[2 * n] = dx / d; l.way[2 * n + 1] = dz / d; });
    let t = 0, u0 = 0, px = 0, pz = 0;
    for (let k = 0; k < NY; k++) {
      const y = LOW + k * DY; if (y > top + 2 * DY) { t += 1; l.t[k] = t; l.x[k] = l.x[k - 1]; l.z[k] = l.z[k - 1]; l.cp[k] = l.cp[k - 1]; continue; }
      const w = F.wide[k], spread = mixed(w), g = w * (1 + l.far * spread); at[0] = F.ax[k] + l.c * g; at[1] = F.az[k] + l.s * g; const slow = place(F, y, 0, l.way), x = at[0], z = at[1], V = F.speed[k] * mix(1, Math.max(0.42, Math.exp(-0.85 * l.r * l.r)), spread), up = V / slow; l.x[k] = x; l.z[k] = z;
      if (k) t += DY * 2 / (up + u0); l.t[k] = t; u0 = up;
      // pressure: what the air has gained by slowing down, less what it takes to bend it round a ball
      let cp = plugged > 0.01 ? plugged * (1 - smooth(0.6 * TUBE.ri, 1.25 * TUBE.ri, Math.hypot(x, z))) * (1 - smooth(0.002, 0.05, y)) : 0; if (y > 0 && k) {
        const dx = (x - px) / DY, dz = (z - pz) / DY, v2 = up * up * (1 + dx * dx + dz * dz) / (V * V), q = (V / F.U) ** 2;
        for (const b of bs) {
          const hx = x - b.c[0], hy = y - b.c[1], hz = z - b.c[2], r = Math.sqrt(hx * hx + hy * hy + hz * hz), h = hy / R; if (r > 2.2 * R) continue; const far = Math.sqrt(hx * hx + hz * hz) || 1e-9, side = Math.max(0, (l.c * hx + l.s * hz) / far);      // side: 1 for the air on the outside of the stream, away from the ball, which is at the room's pressure
          const near = 1 - smooth(1.5, 2.2, r / R);
          if (h < 0) cp += q * clamp(1 - v2, 0, 1) * near * (1 - smooth(-0.75, -0.15, h)) * (1 - smooth(0.6, 1, side));
          const ex = b.s.e[0], ez = b.s.e[1], n = Math.sqrt(hx * hx + hz * hz) || 1e-9, out = Math.max(0, w - (ex * hx + ez * hz) / n) / R, sn = n / r, thick = out * out / (2 * Math.max(0.3, sn)), deep = Math.min(clamp(thick - (r / R - 1), 0, 0.6), thick * (1 - side * side));      // how much air is outside this bit, in radii
          cp -= 2 * q * deep * Math.min(1, v2) * smooth(-0.95, -0.35, h) * (1 - smooth(0.35, LEAVE + 0.1, h)) * near;
          if (h > 0.3) cp += q * 0.16 * smooth(0.55, 1.05, h) * (1 - smooth(1.2, 1.9, h)) * Math.max(0, 1 - (n / (0.75 * R)) ** 2) * b.take;      // the air closing in behind the ball
          if (b.s.over) cp += b.s.over / (0.5 * RHO * F.U * F.U * 0.0113) * smooth(0.6, 1.0, h) * (1 - smooth(1.3, 1.7, h)) * Math.max(0, 1 - (n / (0.75 * R)) ** 2);      // the pocket between two balls: its push over the area it acts on
        }
      }
      l.cp[k] = cp; px = x; pz = z;
    }
  }
  return L;
}
// The bit of air of line l that left the tube at time t0, once it has been on its way for tau seconds: [x, y, z, pressure, strength].
// eddies(F, l, t0) must have been called for it. False when it is past the top.
export const bit = new Float64Array(5);
export function find(F, l, tau) {
  const T = l.t; if (tau < 0 || tau >= T[NY - 1]) return false; let a = 0, b = NY - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= tau) a = m; else b = m; }
  const f = (tau - T[a]) / (T[b] - T[a]), y = LOW + (a + f) * DY, w = mix(F.wide[a], F.wide[b], f), st = mix(F.stir[a], F.stir[b], f), g = w * (1 + l.far * mixed(w)), u = clamp(y / 0.7, 0, 1);
  at[0] = mix(F.ax[a], F.ax[b], f) + l.c * g + st * mix(E[0], E[2], u); at[1] = mix(F.az[a], F.az[b], f) + l.s * g + st * mix(E[1], E[3], u); place(F, y, st > 0 ? mix(E[4], E[5], u) : 0, l.way);
  bit[0] = at[0]; bit[1] = y; bit[2] = at[1]; bit[3] = l.cp[a] + (l.cp[b] - l.cp[a]) * f; bit[4] = (1 - smooth(0.80, TOP - 0.02, y)) * smooth(LOW, LOW + 0.03, y); return true;
}
