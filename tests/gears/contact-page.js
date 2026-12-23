// Runs in the workshop page for contact.mjs: does the drawn cutting edge touch all the metal that goes? It reads only
// what the page draws (the part's and the tool's triangles, and where they stand), not the model that made them.
const apply = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.sqrt(dot(a, a));
// a matrix that turns, moves and scales evenly, and its inverse
const scaleOf = (m) => Math.hypot(m[0], m[1], m[2]);
const undo = (m, p) => { const d = [p[0] - m[12], p[1] - m[13], p[2] - m[14]], k = scaleOf(m) ** 2; return [0, 1, 2].map((c) => (m[4 * c] * d[0] + m[4 * c + 1] * d[1] + m[4 * c + 2] * d[2]) / k); };
// a mesh as triangles wound to face the way their normals point, in millimeters, in the item's own frame
function tris(it) {
  const g = it.mesh.g, k = scaleOf(it.M), out = [], at = (i) => [g.P[3 * i] * k, g.P[3 * i + 1] * k, g.P[3 * i + 2] * k];
  for (let i = 0; i < g.I.length; i += 3) {
    let a = g.I[i], b = g.I[i + 1], c = g.I[i + 2]; const A = at(a), B = at(b), C = at(c), n = crs(sub(B, A), sub(C, A)); if (len(n) < 1e-10) continue;
    const m = [0, 1, 2].map((j) => g.N[3 * a + j] + g.N[3 * b + j] + g.N[3 * c + j]);
    out.push(dot(n, m) < 0 ? [A, C, B] : [A, B, C]);
  }
  return out;
}
// how much of all round p the triangles take up, in turns of a sphere: 1 inside, 0 outside, whatever solids they make up
function wind(T, p) {
  let s = 0;
  for (const [A, B, C] of T) { const a = sub(A, p), b = sub(B, p), c = sub(C, p), la = len(a), lb = len(b), lc = len(c); s += 2 * Math.atan2(dot(a, crs(b, c)), la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb); }
  return s / (4 * Math.PI);
}
function near(p, [a, b, c]) {              // the distance from p to a triangle
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return len(ap);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return len(bp);
  const on = (q, v, t) => len([q[0] + v[0] * t - p[0], q[1] + v[1] * t - p[1], q[2] + v[2] * t - p[2]]);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return on(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return len(cp);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return on(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return on(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6));
  const n = crs(ab, ac); return Math.abs(dot(n, ap)) / len(n);
}
const box = (t) => [0, 1, 2].map((k) => [Math.min(t[0][k], t[1][k], t[2][k]), Math.max(t[0][k], t[1][k], t[2][k])]);
const reach = (T) => T.map((t) => ({ t, b: box(t) }));
// the distance from p to the nearest triangle, if under `within`
function dist(R, p, within) { let d = within; for (const { t, b } of R) { if (b.some(([lo, hi], k) => p[k] < lo - d || p[k] > hi + d)) continue; d = Math.min(d, near(p, t)); } return d; }
const key = (t) => t.map((p) => p.map((x) => Math.round(x * 2e4)).join(',')).sort().join('|');

// (a drilled hole's wall and a slot's are drawn as meshes of their own, open where they meet the part's surface)
const parts = (f) => f.items.filter((it) => it.role === 'part'), walls = (f) => f.items.filter((it) => it.name === 'holes' || it.name === 'slot'), tools = (f) => f.items.filter((it) => it.role === 'cut');
const cache = new WeakMap(), own = (it) => { let T = cache.get(it.mesh.g); if (!T) cache.set(it.mesh.g, T = tris(it)); return T; };

// Between machine times t0 and t1: points on the part's surface that have gone, and how far each was from the drawn tool
// at the nearest of the moments between (0 if the tool was on it). frame(t, places): the picture at t, or only where its
// things stand. n: how many moments.
// before: how much earlier than t0 the tool may have touched it. most: how many points to look at. thin: a change in the
// surface under this (mm) is only the triangles being laid out anew.
export function gone(frame, t0, t1, n, { before = 0, most = 500, thin = 0.015 } = {}) {
  // (each picture's meshes are read before the next is made: the page draws every picture into the same ones)
  const at = (t, whole) => { const f = frame(t, !whole), p = parts(f)[0]; return { Mp: p.M, tools: tools(f).map((it) => ({ M: it.M, T: own(it) })), ...(whole ? { part: tris(p), wall: walls(f).flatMap(tris) } : {}) }; };
  const F = Array.from({ length: n + 1 }, (_, i) => at(t0 + (t1 - t0) * i / n, i === 0 || i === n)), a = F[0], b = F[n];
  if (before) for (let i = 1; i <= n; i++) F.push(at(t0 - before * i / n, false));
  return [lost(a, b, F, 'part', most, thin), lost(a, b, F, 'wall', most, thin)].reduce((a, q) => ({ ...(q.worst > a.worst ? q : a), points: a.points + q.points }));
}
function lost(a, b, F, what, most, thin, spacing = 0.12) {
  const T0 = a[what], T1 = b[what], k0 = scaleOf(a.Mp); if (!T0.length) return { points: 0, worst: 0 };
  const K1 = new Set(T1.map(key)), K0 = new Set(T0.map(key)), was = T0.filter((t) => !K1.has(key(t))); if (!was.length) return { points: 0, worst: 0 };
  // points spread over the triangles that changed
  let P = [];
  for (const [a, b, c] of was) {
    const n = crs(sub(b, a), sub(c, a)), l = len(n) / (0.8 * thin);
    const m = Math.max(1, Math.min(40, Math.ceil(Math.max(len(sub(b, a)), len(sub(c, a)), len(sub(c, b))) / spacing)));
    for (let i = 0; i < m; i++) for (let j = 0; i + j < m; j++) { const u = (i + 1 / 3) / m, v = (j + 1 / 3) / m; const p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v); p.under = p.map((x, k) => x - n[k] / l); P.push(p); }
  }
  if (P.length > 6 * most) { const s = P.length / (6 * most); P = Array.from({ length: 6 * most }, (_, i) => P[Math.floor(i * s)]); }
  const [lo, hi] = [Math.min, Math.max].map((f) => [0, 1, 2].map((k) => P.reduce((m, p) => f(m, p[k]), P[0][k])));
  const R1 = reach(T1).filter(({ b }) => b.every(([l, h], k) => h > lo[k] - 0.1 && l < hi[k] + 0.1)), changed = reach(T1.filter((t) => !K0.has(key(t))));
  let L = P.filter((p) => dist(changed, p, thin) >= thin && dist(R1, p, thin) >= thin);
  if (L.length > most) { const s = L.length / most; L = Array.from({ length: most }, (_, i) => L[Math.floor(i * s)]); }
  // (there was metal just under it, and there is none now: an edge that thins to nothing may draw back a little)
  if (what === 'part') L = L.filter((p) => wind(T1, p.under) < 0.5 && wind(T0, p.under) > 0.5);
  if (!L.length) return { points: 0, worst: 0 };
  const left = L.map((p) => ({ p, d: Infinity }));
  for (const { Mp, tools } of F) for (const { M, T } of tools) {
    const k = scaleOf(M), R = T.reach || (T.reach = reach(T));
    for (const q of left) {
      if (!q.d) continue;
      const l = undo(M, apply(Mp, q.p.map((x) => x / k0))).map((x) => x * k), d = dist(R, l, Math.min(q.d, 30));
      q.d = Math.min(q.d, d); if (q.d > 0 && d < 8 && wind(T, l) > 0.5) q.d = 0;
    }
  }
  const w = left.reduce((a, q) => (q.d > a.d ? q : a));
  return { points: left.length, worst: w.d, at: w.p.map((x) => +x.toFixed(2)) };
}
