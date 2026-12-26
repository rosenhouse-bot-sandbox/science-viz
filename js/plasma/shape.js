// Plasma globe: the solid parts. All but the finger are turned shapes: a profile (distance from the axis, height) spun round it.
// Each corner carries its place (3), which way it faces (3), its material, how open it is to the room's light, and a spare.
import { R_GLASS, WALL, R_BALL, mix, smooth } from './model.js?v=c81e4d9c';

export const M = { paint: 0, well: 1, brass: 2, stem: 3, ball: 4, skin: 5, glass: 6 };
export const OUT = R_GLASS + WALL, SEAT = 3.7, TOP = -Math.sqrt(OUT * OUT - SEAT * SEAT);      // the globe rests in a round hole in the table: the hole's radius and the table's height
export const EDGE = 11.0;      // the table's radius
const FLOOR = TOP - 2.3;

// profile: rows of [r, y, open]. Corners sharper than about 30 degrees stay sharp.
function turned(rows, mat, n = 96) {
  const profile = rows.filter((p, i) => !i || Math.hypot(p[0] - rows[i - 1][0], p[1] - rows[i - 1][1]) > 1e-6);
  const v = [], idx = []; let base = 0;
  const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };      // to the right of the way along: outward when the profile runs up
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i], b = profile[i + 1], d = dir(a, b), p = i ? dir(profile[i - 1], a) : d, q = i < profile.length - 2 ? dir(b, profile[i + 2]) : d;
    const na = p[0] * d[0] + p[1] * d[1] > 0.86 ? [p[0] + d[0], p[1] + d[1]] : d, nb = q[0] * d[0] + q[1] * d[1] > 0.86 ? [q[0] + d[0], q[1] + d[1]] : d;
    for (const [w, m] of [[a, na], [b, nb]]) { const l = Math.hypot(m[0], m[1]); for (let k = 0; k <= n; k++) { const t = 2 * Math.PI * k / n, c = Math.cos(t), s = Math.sin(t); v.push(w[0] * c, w[1], w[0] * s, m[0] / l * c, m[1] / l, m[0] / l * s, mat, w[2] ?? 1, k / n); } }
    for (let k = 0; k < n; k++) { const o = base + k, u = o + n + 1; idx.push(o, u, o + 1, o + 1, u, u + 1); } base += 2 * (n + 1);
  }
  return { v, idx };
}
function join(parts) {
  const v = [], idx = []; for (const p of parts) { const o = v.length / 9; for (const q of p.v) v.push(q); for (const i of p.idx) idx.push(i + o); }
  return { v: new Float32Array(v), i: new Uint32Array(idx) };
}
const arc = (cx, cy, r, a, b, n, open) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n); return [cx + r * Math.cos(t), cy + r * Math.sin(t), typeof open === 'function' ? open(i / n) : open]; });

export function stand() {
  const P = Math.PI, edge = EDGE;
  const table = [[edge - 0.5, TOP - 2.2, 0.3], ...arc(edge - 0.45, TOP - 0.45, 0.45, 0, P / 2, 8, 1), [7.0, TOP, 1], [5.2, TOP, 0.85], [SEAT + 0.85, TOP, 0.55]];
  const ring = [[SEAT + 0.90, TOP - 0.1, 0.5], [SEAT + 0.90, TOP + 0.10, 0.6], ...arc(SEAT + 0.76, TOP + 0.10, 0.14, 0, P / 2, 4, 0.7), [SEAT + 0.50, TOP + 0.24, 0.5], [SEAT + 0.12, TOP + 0.02, 0.35], [SEAT + 0.05, TOP - 0.3, 0.25]]      // it slopes in under the glass;
  const well = [[SEAT + 0.05, TOP - 0.3, 0.28]]; for (let i = 0; i < 9; i++) { const r = SEAT - 0.05 - i * 0.27, y = TOP - 0.45 - 1.75 * smooth(0, 9, i); well.push([r, y, 0.34 - 0.012 * i], [r - 0.06, y + 0.07, 0.36 - 0.012 * i], [r - 0.13, y - 0.05, 0.22]); } well.push([1.3, FLOOR + 0.12, 0.22], [0, FLOOR + 0.12, 0.2]);
  const brass = [[1.3, FLOOR + 0.1, 0.5], [1.3, FLOOR + 0.55, 0.8], ...arc(1.18, FLOOR + 0.55, 0.12, 0, P / 2, 5, 0.95), [0.66, FLOOR + 0.67, 0.9], [0.62, FLOOR + 0.95, 0.9], ...arc(0.54, FLOOR + 0.95, 0.08, 0, P / 2, 4, 0.95), [0.3, FLOOR + 1.03, 0.6]];
  const stem = [], y0 = FLOOR + 0.8, y1 = -R_BALL * 0.93, ribs = 30; for (let i = 0; i <= ribs * 8; i++) { const c = Math.cos(i / 8 * 2 * P); stem.push([0.385 + 0.020 * c, mix(y0, y1, i / (ribs * 8)), 0.72 + 0.18 * c]); }
  return join([turned(table, M.paint, 128), turned(ring, M.well, 128), turned(well, M.well, 128), turned(brass, M.brass), turned(stem, M.stem, 48)]);
}
export const ball = () => join([turned(arc(0, 0, R_BALL, -Math.PI / 2, Math.PI / 2, 64, 1).map(([r, y, o]) => [Math.max(0, r), y, o]), M.ball)]);
// the outside of the glass, from its open foot in the table's hole round to the top
export const glass = () => join([turned(arc(0, 0, OUT, -Math.acos(SEAT / OUT) - 0.12, Math.PI / 2, 110, 1).map(([r, y, o]) => [Math.max(0, r), y, o]), M.glass, 160)]);

// ---- a finger. s runs from the fingertip back; the end fades out, because only a finger is drawn.
export const LONG = 8.2;
const girth = (s) => { const r = 0.70 + 0.055 * smooth(0.6, 2.6, s) + 0.05 * smooth(3.4, 5.6, s) + 0.10 * smooth(6, 9, s) + 0.035 * Math.exp(-(((s - 2.5) / 0.55) ** 2)) + 0.045 * Math.exp(-(((s - 5.0) / 0.7) ** 2)); return s < 0.72 ? r * Math.sqrt(Math.max(0, 1 - (1 - s / 0.72) ** 2)) : r; };
const line = (s) => [s - 0.05 * smooth(2.2, 5, s) * (s - 2.2), 0.16 * Math.max(0, s - 2.4) * smooth(2.0, 4.6, s), 0];      // slightly bent at the two joints; +y is the back of the finger
// How the finger lies when it touches the glass at n (a unit vector). x: from the tip back. y: the way its nail faces. off: where it stands.
// rt, up: to the right and up in the picture. It comes in from below and in front, and leans over as it nears a side of the picture, as a visitor's
// does. At the top it comes in from the side, or it would point straight at the viewer. Near the table it comes in level, so that the hand stays above the table.
export function lie(n, rt, up) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, along = (a, b, k) => unit(a.map((v, c) => mix(v, b[c], k)));
  const aside = dot(n, rt), lean = 0.35 + 1.1 * aside + 0.9 * smooth(0.3, 0.9, n[1]) * (aside + 0.1) / Math.hypot(aside + 0.1, 0.26), near = [rt[1] * up[2] - rt[2] * up[1], rt[2] * up[0] - rt[0] * up[2], rt[0] * up[1] - rt[1] * up[0]], w = unit(rt.map((v, c) => v * Math.sin(lean) - up[c] * Math.cos(lean) + near[c] * 0.45));
  const wn = dot(w, n), t = w.map((v, c) => v - n[c] * wn), out = Math.max(wn, 0.75 * Math.hypot(...t)), free = unit(t.map((v, c) => v + n[c] * out));      // never flatter on the glass than about 37 degrees
  const level = unit([n[0], 0.10, n[2]]), fits = (x) => n[1] * OUT + x[1] * LONG > TOP + 1.35; let x = free;
  if (!fits(free)) { let a = 0, b = 1; for (let i = 0; i < 24; i++) { const k = (a + b) / 2; if (fits(along(free, level, k))) b = k; else a = k; } x = along(free, level, b); }
  const over = 0.5 + 1.6 * smooth(0, 0.7, -n[1]), top = n.map((v, c) => v + (c === 1 ? over : 0)), y = unit(top.map((v, c) => v - x[c] * dot(top, x))), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return { x, y, z, off: n.map((v, c) => v * (OUT + 0.52 - 0.28 * (dot(x, n) - 0.60)) - x[c] * 0.42) };
}
export function finger() {
  const v = [], idx = [], n = 40, rows = []; for (let i = 0; i <= 14; i++) rows.push(0.72 * (1 - Math.cos(i / 14 * Math.PI / 2))); for (let i = 1; i <= 44; i++) rows.push(0.72 + (LONG - 0.72) * i / 44);
  const at = (s, a) => { const c = line(s), r = girth(s), y = Math.cos(a), z = Math.sin(a), nail = smooth(0.13, 0.20, s) * (1 - smooth(1.12, 1.2, s)) * smooth(0.66, 0.74, y), fold = -0.012 * Math.exp(-(((s - 2.45) / 0.07) ** 2)) * smooth(0.2, 0.7, -y) - 0.014 * Math.exp(-(((s - 5.0) / 0.08) ** 2)) * smooth(0.2, 0.7, -y) - 0.010 * smooth(0.3, 0.8, y) * (Math.exp(-(((s - 2.35) / 0.05) ** 2)) + Math.exp(-(((s - 2.6) / 0.05) ** 2))); const q = r * (y > 0 ? 0.90 : 1) + fold + 0.022 * nail; return [c[0], c[1] + q * y, r * z * (1 + 0.02 * nail)]; };
  for (const s of rows) for (let k = 0; k <= n; k++) {
    const a = 2 * Math.PI * k / n - Math.PI, p = at(s, a), e = 0.01, s0 = Math.max(0.004, s), du = at(s0 + e, a).map((q, i) => q - at(s0 - 0.003, a)[i]), dv = at(Math.max(s0, 0.02), a + e).map((q, i) => q - at(Math.max(s0, 0.02), a - e)[i]);
    let N = [dv[1] * du[2] - dv[2] * du[1], dv[2] * du[0] - dv[0] * du[2], dv[0] * du[1] - dv[1] * du[0]]; const l = Math.hypot(...N) || 1; N = N.map((q) => q / l); const c = line(s); if (N[0] * (p[0] - c[0] - (s < 0.72 ? 0.72 - s : 0)) + N[1] * (p[1] - c[1]) + N[2] * p[2] < 0) N = N.map((q) => -q);
    v.push(...p, ...N, M.skin, a, s);      // the shader finds the nail from these last two
  }
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n; k++) { const o = i * (n + 1) + k, u = o + n + 1; idx.push(o, u, o + 1, o + 1, u, u + 1); }
  return { v: new Float32Array(v), i: new Uint32Array(idx) };
}
