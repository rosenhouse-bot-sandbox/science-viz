// Jet engine: the solids, as triangles. Every size that touches the air comes from model.js, so what is drawn is what
// the air's paths were worked out for. A corner carries its place, the way its surface faces, and three numbers for the
// shader: the material, how open it is to the sky (1: fully), and one more that some materials use.
import * as M from './model.js?v=4462cdc8';
import { normals } from '../gl/gl.js?v=4462cdc8';

export const MAT = { paint: 0, lip: 1, duct: 2, cut: 3, fan: 4, core: 5, still: 6, liner: 7, plane: 8, glass: 9, dome: 10, hot: 11, pylon: 12, tail: 13 };
const TAU = 2 * Math.PI, { X } = M;
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const line = (f, a, b, n, dr = 0) => range(a, b, n).map((x) => [x, f(x) + dr]);

export class Mesh {
  constructor() { this.v = []; this.i = []; }
  get n() { return this.v.length / 9; }
  add(p, n, mat, open = 1, u = 0) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], mat, open, u); return this.n - 1; }
  grid(a, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = a + j * (w + 1) + i, q = p + w + 1; this.i.push(p, p + 1, q, p + 1, q + 1, q); } }
  data() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; }
}
// A line of points [x, r] turned round the shaft from angle a0 to a1. Its faces look to the left of the way the line runs, or
// both ways: the shader turns a surface to face the eye.
export function turn(m, pts, mat, { a0 = 0, a1 = TAU, seg = 96, open = 1 } = {}) {
  const n = pts.length, start = m.n, N = [];
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1; N.push([-dr / l, dx / l]); }
  for (let j = 0; j <= seg; j++) {
    const a = a0 + (a1 - a0) * j / seg, c = Math.cos(a), s = -Math.sin(a);
    pts.forEach((p, i) => { const op = typeof open === 'function' ? open(p[0], p[1]) : open; m.add([p[0], p[1] * c, p[1] * s], [N[i][0], N[i][1] * c, N[i][1] * s], typeof mat === 'function' ? mat(p[0], p[1]) : mat, op, i / (n - 1)); });
  }
  m.grid(start, n - 1, seg); return m;
}
// Corners stay sharp: the line is cut wherever it bends by more than about 35 degrees.
function pieces(pts) {
  const out = [[pts[0]]];
  for (let i = 1; i < pts.length; i++) { out[out.length - 1].push(pts[i]); if (i < pts.length - 1) { const a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]), b = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]); if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 0.6) out.push([pts[i]]); } }
  return out;
}
const spin = (m, pts, mat, o) => { for (const p of pieces(pts)) turn(m, p, mat, o); };
// A wall: a closed outline in x and r. The far half and the near half go into two meshes, and the outline is filled where the cut goes through it.
// `strip` is the wall as pairs of points across its thickness, which fills the outline.
function wall(far, near, strip, mat, o = {}) {
  const loop = [...strip.map((s) => s[0]), ...strip.slice().reverse().map((s) => s[1]), strip[0][0]];
  const m2 = o.mats ? (x, r) => o.mats(x, r) : mat;
  spin(far, loop, m2, { ...o, a0: 0, a1: Math.PI, seg: 48 }); if (near) spin(near, loop, m2, { ...o, a0: Math.PI, a1: TAU, seg: 48 });
  for (const a of [0, Math.PI]) { const c = Math.cos(a), st = far.n; strip.forEach((s) => { for (const p of s) far.add([p[0], p[1] * c, 0], [0, 0, 1], MAT.cut, 1, 0); }); for (let i = 0; i < strip.length - 1; i++) { const q = st + i * 2; far.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
}
// a skin of even thickness on one side of a line (d > 0: outside it)
const skin = (pts, d) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1; return [p, [p[0] - dr / l * d, p[1] + dx / l * d]]; });

// ---- the engine's cover and walls
export const COVER = M.curve([[X.lip, 0.800], [-0.843, 0.822], [-0.80, 0.856], [-0.68, 0.905], [-0.40, 0.965], [0.0, 1.000], [0.40, 1.000], [0.90, 0.955], [1.40, 0.862], [X.fanOut, M.ductTip(X.fanOut) + 0.006]]);
export function engineShell() {
  const whole = new Mesh(), coverNear = new Mesh(), caseNear = new Mesh(), frames = new Mesh();
  // the cover: an outer skin and an inner wall, joined at the lip and at the nozzle, hollow between. The frames inside a hollow wall
  // are made for the far half only: the near half's are never seen, since the skin over them fades as one surface.
  const lipIn = line((x) => M.inTip(x), X.lip, -0.70, 10), lipOut = line(COVER, X.lip, -0.68, 14);
  wall(whole, coverNear, skin([...lipOut.slice().reverse(), ...lipIn.slice(1)], -0.012), MAT.lip);
  wall(whole, coverNear, skin(line(COVER, -0.68, X.fanOut - 0.01, 40), -0.010), MAT.paint);
  wall(whole, coverNear, skin([...line(M.inTip, -0.70, X.split, 26), ...line(M.ductTip, 0.36, X.fanOut, 34)], 0.014), MAT.duct, { open: (x) => 0.62 + 0.38 * M.smooth(0.1, -0.8, x) + 0.3 * M.smooth(1.2, 1.75, x) });
  for (const x of [-0.68, -0.12, 0.30, 0.72, 1.15]) { const a = (x < X.split ? M.inTip(x) : M.ductTip(x)) + 0.013, b = COVER(x) - 0.009; wall(frames, null, [[[x, a], [x + 0.012, a]], [[x, b], [x + 0.012, b]]], MAT.duct, { open: 0.45 }); }
  // the core's cover, and the casing that holds the vanes, joined at the front edge that divides the air
  const nose = X.split, gap = 0.0012;
  const casing = [...line(M.coreTip, nose + 0.004, X.diff - 0.002, 90, gap), ...line(M.wall.out, X.diff, X.ngv - 0.001, 30, gap), ...line(M.coreTip, X.ngv, X.coreOut, 60, gap)];
  wall(whole, caseNear, skin(casing, 0.006), MAT.duct, { open: 0.7 });
  wall(whole, caseNear, skin([[nose, M.SPLIT_R + 0.0025], ...line(M.cowl, nose + 0.012, X.coreOut, 70)], -0.004), MAT.duct, { open: 0.85 });
  for (const x of [0.60, 0.90, 1.20, 1.47, 1.72, 2.20]) { const a = (x < X.diff ? M.coreTip(x) : x < X.ngv ? M.wall.out(x) : M.coreTip(x)) + 0.007, b = M.cowl(x) - 0.004; wall(frames, null, [[[x, a], [x + 0.008, a]], [[x, b], [x + 0.008, b]]], MAT.still, { open: 0.45 }); }
  // ---- the burner. The liner's outer wall is cut with the casing; its inner wall, and the front wall that carries the fuel nozzles, are whole.
  wall(whole, caseNear, skin(line(M.liner.out, X.dome - 0.012, X.ngv - 0.004, 40), 0.0016), MAT.liner, { open: 0.8 });
  spin(whole, line(M.liner.in, X.dome - 0.012, X.ngv - 0.004, 40), MAT.liner, { seg: 160, open: 0.8 });
  spin(whole, [[X.dome, M.liner.in(X.dome)], [X.dome, M.liner.out(X.dome)]].reverse(), MAT.dome, { seg: 160, open: 0.7 });
  spin(whole, line(M.wall.in, X.diff, X.ngv - 0.002, 30), MAT.still, { open: 0.5 });
  for (let i = 0; i < M.CUPS; i++) nozzle(whole, (i + 0.5) * TAU / M.CUPS);
  // ---- inside the air's path: what stands still between the turning parts
  const bed = (f, a, b, n, open = 0.55, deep = 0.05) => spin(whole, [[a, f(a) - deep], ...line(f, a, b, n), [b, f(b) - deep]], MAT.still, { open });
  const r = M.rowOf, e = 0.0022;
  bed(M.coreHub, X.split + 0.004, r('ls0').te(0) + e, 6); bed(M.coreHub, r('lr3').te(0) + e, r('igv').te(0) + e, 30); bed(M.coreHub, r('hs9').le(0) - e, X.diff, 8);
  bed(M.coreHub, X.ngv, r('ngv').te(0) + 0.004, 6); bed(M.coreHub, r('hpt').te(0) + 0.006, r('ts1').te(0) + e, 6);
  spin(whole, [[r('tr4').te(0) + e, M.coreHub(r('tr4').te(0)) - 0.05], ...line(M.coreHub, r('tr4').te(0) + e, X.plug, 40)], MAT.still, { open: 0.8 });
  return { whole: whole.data(), frames: frames.data(), coverNear: coverNear.data(), caseNear: caseNear.data() };
}
// one fuel nozzle: the stem from the casing, the tip, and the short tube round it that swirls the air
function nozzle(m, a) {
  const c = Math.cos(a), s = -Math.sin(a), at = (x, r, t) => [x, r * c + t * s, r * s - t * c];      // t: sideways, round the shaft
  const tube = (p, q, r0, r1, mat, open = 0.8, K = 14, flat = false) => {      // between two points [x, r], round
    const dx = q[0] - p[0], dr = q[1] - p[1], l = Math.hypot(dx, dr), ux = dx / l, ur = dr / l, st = m.n;
    for (let j = 0; j <= K; j++) { const w = j / K * TAU, cw = Math.cos(w), sw = Math.sin(w); for (const [o, rr] of [[p, r0], [q, r1]]) { const P = at(o[0] - ur * cw * rr, o[1] + ux * cw * rr, sw * rr), nx = -ur * cw, nr = ux * cw; m.add(P, flat ? [1, 0, 0] : [nx, nr * c + sw * s, nr * s - sw * c], mat, open, 0); } }
    m.grid(st, 1, K);
  };
  const xs = (M.STEM.x0 + M.STEM.x1) / 2; tube([xs, M.wall.out(1.535) + 0.004], [xs, M.CUP_R], M.STEM.half, M.STEM.half, MAT.still); tube([xs, M.CUP_R], [1.540, M.CUP_R], M.STEM.half, 0.0032, MAT.still);
  const R = M.CUP_HOLE + 0.0006, q = R - 0.0022, back = X.dome - 0.020, front = X.dome + 0.004;      // the short tube: its outside, its inside and its front edge
  tube([back, M.CUP_R], [front, M.CUP_R], R, R, MAT.dome, 0.6, 28); tube([back, M.CUP_R], [front, M.CUP_R], q, q, MAT.dome, 0.5, 28); tube([front, M.CUP_R], [front + 1e-5, M.CUP_R], R, q, MAT.dome, 0.9, 28, true);
}
// ---- the parts that turn, without their blades: the fan's shaft (1) and the outer shaft (2)
export function drums() {
  const m = [null, new Mesh(), new Mesh()], r = M.rowOf, e = 0.0022;
  const drum = (w, f, a, b, n, deep = 0.06) => spin(m[w], [[a, Math.max(0, f(a) - deep)], ...line(f, a, b, n), [b, f(b) - deep]], w === 1 ? MAT.fan : MAT.core, { open: 0.6 });
  spin(m[1], [...range(0, 1, 16).map((t) => { const x = -0.33 + 0.33 * t * t; return [x, M.inHub(x)]; }), ...line(M.inHub, 0.02, X.split, 14)], MAT.fan, { open: 0.9 });
  drum(1, M.coreHub, r('ls0').te(0) + 2 * e, r('lr3').te(0), 14); drum(2, M.coreHub, r('igv').te(0) + 2 * e, r('hr9').te(0) + e, 34);
  drum(2, M.coreHub, r('hpt').le(0) - 0.004, r('hpt').te(0) + 0.004, 6, 0.1); drum(1, M.coreHub, r('ts1').te(0) + 2 * e, r('tr4').te(0), 24);
  return m.map((x) => x && x.data());
}
// ---- one blade of a row, at angle 0; the rest are copies turned round the shaft. fine: 0, 1 or 2
export function bladeMesh(row, fine) {
  const m = new Mesh(), nu = [3, 8, 14][fine], ns = row.id === 'fan' ? [4, 8, 12][fine] : [1, 3, 5][fine], mat = row.k === 'S' ? (row.id === 'ngv' ? MAT.hot : MAT.still) : row.w === 1 ? MAT.fan : MAT.core;
  const us = range(0, 1, nu).map((t) => (1 - Math.cos(Math.PI * t)) / 2), per = TAU / row.n, ring = [...us.map((u) => [u, 1]), ...us.slice(1, -1).reverse().map((u) => [u, -1])], W = ring.length;
  const val = (A, u) => { const f = u * M.STEPS, i = Math.min(M.STEPS - 1, Math.floor(f)); return A[i] + (A[i + 1] - A[i]) * (f - i); };
  const pos = [], idx = [], info = [];
  for (let j = 0; j <= ns; j++) { const s = j / ns, b = M.blade(row, s); for (const [u, side] of ring) { const x = b.a + (b.b - b.a) * u, a = val(b.th, u) + side * val(b.ha, u) * per, r = val(b.r, u) + (j === 0 ? -0.002 : 0); pos.push(x, r * Math.cos(a), -r * Math.sin(a)); info.push([s, u]); } }
  for (let j = 0; j < ns; j++) for (let i = 0; i < W; i++) { const p = j * W + i, q = j * W + (i + 1) % W; idx.push(p, q, p + W, q, q + W, p + W); }
  const N = normals(new Float32Array(pos), idx);
  info.forEach(([s, u], k) => m.add(pos.slice(3 * k, 3 * k + 3), [N[3 * k], N[3 * k + 1], N[3 * k + 2]], mat, 0.25 + 0.75 * s, u)); m.i = idx;
  const top = m.n; for (let i = 0; i < W; i++) { const k = 3 * (ns * W + i); m.add(pos.slice(k, k + 3), [0, 1, 0], mat, 1.15, 0); }      // the tip
  for (let i = 1; i < nu; i++) { const a = top + i, b = top + i + 1, c = top + W - i, d = i + 1 === nu ? b : top + W - i - 1; m.i.push(a, b, c); if (d !== b) m.i.push(b, d, c); }
  m.i.push(top, top + 1, top + W - 1);
  return m.data();
}
// the room a row of blades sweeps, drawn in place of the blades when they pass too fast to be seen one by one
export function sweptRing(row) {
  const m = new Mesh(), n = 6, at = (s, u) => { const b = M.blade(row, s), i = Math.round(u * M.STEPS); return [b.a + (b.b - b.a) * u, b.r[i]]; }, mat = row.w === 1 ? MAT.fan : MAT.core;
  for (const pts of [range(0, 1, n).map((s) => at(s, 0)), range(0, 1, 8).map((u) => at(1, u)), range(1, 0, n).map((s) => at(s, 1))]) turn(m, pts, mat, { seg: 96, open: 0.9 });
  return m.data();
}

// ---- what holds the engine up: the pylon, from the core to the wing
const FUS = { x: -13.4, y: 1.75, z: -4.83, L: 38.0 };                 // the nose, and the middle of the fuselage, from the engine's middle
export const PLANE = FUS;
const wingAt = (d) => {      // the wing at d meters out from the middle of the airplane: front edge x, chord, the height of its middle, thickness
  const le = d < 1.88 ? 0.55 + (d - 1.88) * 0.75 : d < 5.8 ? 0.55 + (d - 1.88) * 0.535 : 2.647 + (d - 5.8) * 0.505;
  const te = d < 5.8 ? 7.9 - 0.10 * (d / 5.8) : 7.8 + (d - 5.8) * 0.235; return { le, c: te - le, y: 0.72 + d * 0.105 - 0.03, t: M.mix(0.14, 0.10, Math.min(1, d / 17)) };
};
const foil = (u, side) => side * 0.5 * M.section(u) * (side > 0 ? 1.1 : 0.9) + 0.02 * 4 * u * (1 - u);
export function pylon() {
  const m = new Mesh(), row = M.rowOf('pylon'), us = range(0, 1, 30), W = wingAt(4.83), a = row.le(0), b = row.te(0);
  const bl = M.blade(row, 0), half = (u) => { const i = Math.min(M.STEPS, Math.round(u * M.STEPS)); return bl.ha[i] * TAU * bl.r[i]; };
  const low = (x) => (x < 2.5 ? M.cowl(x) - 0.004 : M.mix(M.cowl(2.5), 0.98, M.smooth(2.5, 3.1, x))), under = (x) => { const u = (x - W.le) / W.c; return u > 0.02 ? W.y + foil(u, -1) * W.t * W.c + 0.03 : 1.16; }, top = (x) => (x < 1.0 ? COVER(x) - 0.03 : M.mix(COVER(1.0) - 0.03, 1.1, M.smooth(1.0, 1.9, x)) * (1 - M.smooth(1.9, 2.4, x)) + under(x) * M.smooth(1.9, 2.4, x));
  const lean = (u) => { const d = 0.02, p = [half(Math.max(0, u - d)), half(Math.min(1, u + d))], k = (p[0] - p[1]) / (2 * d * (b - a)), l = Math.hypot(1, k); return [k / l, 1 / l]; };      // which way its side faces
  for (const side of [1, -1]) { const st = m.n; us.forEach((u) => { const x = M.mix(a, b, u), w = half(u), [nx, nz] = lean(u); for (const y of [low(x), top(x)]) m.add([x, y, side * w], [nx, 0, side * nz], MAT.pylon, 0.8, 0); }); m.grid(st, 1, us.length - 1); }
  const st = m.n; us.forEach((u) => { const x = M.mix(a, b, u), w = half(u); for (const s of [-1, 1]) m.add([x, top(x), s * w], [0, 1, 0], MAT.pylon, 1, 0); }); m.grid(st, 1, us.length - 1);
  return m.data();
}
// ---- the airplane: the size and layout of a Boeing 737-800, in plain paint
export function plane() {
  const m = new Mesh();
  // fuselage: rings along its length
  const rad = (t) => { const d = t * FUS.L; const nose = d < 6.2 ? Math.pow(1 - Math.pow(1 - d / 6.2, 2.1), 0.60) : 1, tail = d > 25.5 ? 1 - Math.pow((d - 25.5) / 12.5, 1.55) * 0.93 : 1; return nose * tail; };
  const mid = (t) => { const d = t * FUS.L; return -0.72 * Math.pow(Math.max(0, 1 - d / 6.2), 1.9) + (d > 25.5 ? 1.42 * Math.pow((d - 25.5) / 12.5, 1.5) : 0); };
  const ts = [...range(0, 1, 14).map((q) => q * q * 6.2 / FUS.L), ...range(6.2 / FUS.L, 1, 40).slice(1)], seg = 40, st = m.n;
  for (const t of ts) for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, R = rad(t) + 1e-3, h = 2.0, w = 1.88, x = FUS.x + t * FUS.L; m.add([x, FUS.y + mid(t) + Math.cos(a) * h * R, FUS.z + Math.sin(a) * w * R], [0, 1, 0], MAT.plane, 1, 0); }
  m.grid(st, seg, ts.length - 1);
  // a surface through sections: each a list of its front edge [x, y, z], chord, thickness; `up`: which way its thickness goes
  const lift = (secs, mat) => {
    const nu = 26, us = range(0, 1, nu).map((t) => (1 - Math.cos(Math.PI * t)) / 2), ring = [...us.slice().reverse().map((u) => [u, -1]), ...us.slice(1, -1).map((u) => [u, 1])], W = ring.length, s0 = m.n;      // from the back edge round the front one, which stays smooth
    for (const S of secs) for (let i = 0; i <= W; i++) { const [u, side] = ring[i % W], h = foil(u, side) * S.t * S.c; m.add([S.p[0] + u * S.c, S.p[1] + S.up[0] * h, S.p[2] + S.up[1] * h], [0, 1, 0], mat, 1, 0); }
    m.grid(s0, W, secs.length - 1); const e = secs.length - 1, c = m.n; m.add([secs[e].p[0] + secs[e].c / 2, secs[e].p[1], secs[e].p[2]], [0, 1, 0], mat); for (let i = 0; i < W; i++) m.i.push(c, s0 + e * (W + 1) + i, s0 + e * (W + 1) + i + 1);
  };
  for (const side of [1, -1]) {
    const secs = [0, 1.88, 3.4, 4.83, 5.8, 9, 13, 17.0].map((d) => { const w = wingAt(d); return { p: [w.le, w.y, FUS.z + side * d], c: w.c, t: w.t, up: [1, 0] }; }), tip = wingAt(17.0);
    [[0.28, 0.10, 0.10, 0.95], [0.50, 0.42, 0.38, 0.85], [0.64, 1.1, 0.85, 0.66], [0.90, 2.4, 1.65, 0.36]].forEach(([dz, dy, dx, k]) => secs.push({ p: [tip.le + dx, tip.y + dy, FUS.z + side * (17.0 + dz)], c: tip.c * k, t: 0.09, up: [Math.max(0.12, 1 - dy * 1.6), -side * Math.min(1, dy * 1.6)] }));
    lift(secs, MAT.plane);
    lift([[0.3, 19.9, 4.3], [7.1, 24.6, 1.35]].map(([d, x, c]) => ({ p: [x, FUS.y + 1.15 + d * 0.12, FUS.z + side * d], c, t: 0.09, up: [1, 0] })), MAT.plane);
  }
  lift([[1.4, 15.8, 7.6], [2.6, 17.5, 5.6], [8.7, 23.1, 2.1]].map(([h, x, c]) => ({ p: [x, FUS.y + h, FUS.z], c, t: 0.09, up: [0, 1] })), MAT.tail);
  const v = new Float32Array(m.v), P = new Float32Array(m.n * 3); for (let k = 0; k < m.n; k++) for (let c = 0; c < 3; c++) P[3 * k + c] = v[9 * k + c];
  const N = normals(P, m.i); for (let k = 0; k < m.n; k++) for (let c = 0; c < 3; c++) v[9 * k + 3 + c] = N[3 * k + c];
  return { v, i: new Uint32Array(m.i) };
}
