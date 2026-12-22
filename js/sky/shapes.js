// Builds solids out of boxes, tubes, domes and flat pieces, for the landmarks, houses, trees and boats on the beaches.
// Meters; x east, y north, z up from the mean level of the sea at the person's feet. Each corner carries a color and a material
// that shaders.js knows (MAT).
export const MAT = { plain: 0, windows: 1, leaf: 2, tiles: 3, pile: 4, lamp: 5, glaze: 6, stone: 7, cloth: 8, post: 9, rock: 10, glass: 11, bark: 12, wall: 13, floats: 64 };
const { sin, cos, PI, hypot, sqrt, max, min } = Math;
export const hex = (h) => [h >> 16 & 255, h >> 8 & 255, h & 255];
export const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

export class Solid {
  constructor(cap = 4096) { this.f = new Float32Array(cap * 5); this.b = new Uint8Array(this.f.buffer); this.s = new Int8Array(this.f.buffer); this.n = 0; this.ix = []; this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; this.stack = []; this.c = [255, 255, 255]; this.k = 0; }
  // ---- where the next pieces go: a turn about the upright axis, a shift, a scale ----
  push() { this.stack.push(this.m.slice()); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  mul(a) { const m = this.m, o = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = m[r] * a[c * 3] + m[3 + r] * a[c * 3 + 1] + m[6 + r] * a[c * 3 + 2] + (c === 3 ? m[9 + r] : 0); this.m = o; return this; }
  move(x, y, z = 0) { return this.mul([1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z]); }
  turn(a) { const c = cos(a), s = sin(a); return this.mul([c, s, 0, -s, c, 0, 0, 0, 1, 0, 0, 0]); }      // counterclockwise from above
  face(az) { return this.turn(-az * PI / 180); }      // local y points along this compass direction
  pitch(a) { const c = cos(a), s = sin(a); return this.mul([1, 0, 0, 0, c, s, 0, -s, c, 0, 0, 0]); }      // tips local y upward
  roll(a) { const c = cos(a), s = sin(a); return this.mul([c, 0, -s, 0, 1, 0, s, 0, c, 0, 0, 0]); }
  scale(x, y = x, z = x) { return this.mul([x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0]); }
  paint(h, k = 0) { this.c = typeof h === 'number' ? hex(h) : h; this.k = k; return this; }
  // ---- corners and faces ----
  at(x, y, z, nx, ny, nz) {
    if ((this.n + 1) * 5 > this.f.length) { const f = new Float32Array(this.f.length * 2); f.set(this.f); this.f = f; this.b = new Uint8Array(f.buffer); this.s = new Int8Array(f.buffer); }
    const m = this.m, i = this.n * 5, j = i * 4; this.f[i] = m[0] * x + m[3] * y + m[6] * z + m[9]; this.f[i + 1] = m[1] * x + m[4] * y + m[7] * z + m[10]; this.f[i + 2] = m[2] * x + m[5] * y + m[8] * z + m[11];
    let a = m[0] * nx + m[3] * ny + m[6] * nz, b = m[1] * nx + m[4] * ny + m[7] * nz, c = m[2] * nx + m[5] * ny + m[8] * nz; const l = 127 / (hypot(a, b, c) || 1); this.s[j + 12] = a * l; this.s[j + 13] = b * l; this.s[j + 14] = c * l; this.s[j + 15] = 0;
    this.b[j + 16] = this.c[0]; this.b[j + 17] = this.c[1]; this.b[j + 18] = this.c[2]; this.b[j + 19] = this.k; return this.n++;
  }
  poly(...p) {      // a flat face, corners in order as seen from outside
    const u = p[1].map((v, i) => v - p[0][i]), w = p[p.length - 1].map((v, i) => v - p[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const a = p.map((q) => this.at(...q, ...n)); for (let i = 2; i < a.length; i++) this.ix.push(a[0], a[i - 1], a[i]); return this;
  }
  both(...p) { this.poly(...p); return this.poly(...p.slice().reverse()); }
  box(w, d, h, z = 0, top = true) {      // centered on x and y, standing on z
    const x = w / 2, y = d / 2, t = z + h; this.poly([-x, -y, z], [x, -y, z], [x, -y, t], [-x, -y, t]).poly([x, -y, z], [x, y, z], [x, y, t], [x, -y, t]).poly([x, y, z], [-x, y, z], [-x, y, t], [x, y, t]).poly([-x, y, z], [-x, -y, z], [-x, -y, t], [-x, y, t]);
    if (top) this.poly([-x, -y, t], [x, -y, t], [x, y, t], [-x, y, t]); return this;
  }
  gable(w, d, h, z, o = .3) {      // a pitched roof with its ridge along y
    const x = w / 2 + o, y = d / 2 + o; this.poly([-x, -y, z], [0, -y, z + h], [0, y, z + h], [-x, y, z].map((v) => v)).poly([x, y, z], [0, y, z + h], [0, -y, z + h], [x, -y, z]);
    const c = this.c, k = this.k; this.paint(c.map((v) => v * .86), 0); this.poly([-x, -y, z], [x, -y, z], [0, -y, z + h]).poly([x, y, z], [-x, y, z], [0, y, z + h]); return this.paint(c, k);
  }
  hip(w, d, h, z) { const x = w / 2, y = d / 2, r = max(y - x, 0), s = max(x - y, 0); const A = [-x, -y, z], B = [x, -y, z], C = [x, y, z], D = [-x, y, z], E = r || !s ? [0, -r, z + h] : [-s, 0, z + h], F = r || !s ? [0, r, z + h] : [s, 0, z + h]; if (s) return this.poly(A, B, F, E).poly(B, C, F).poly(C, D, E, F).poly(D, A, E); return this.poly(A, B, E).poly(B, C, F, E).poly(C, D, F).poly(D, A, E, F); }
  // a shape turned on a lathe: points [radius, height] from the bottom up; `n` sides, `flat` for a many-sided tower
  lathe(pts, n = 16, flat = false, from = 0, to = 2 * PI) {
    const ring = []; for (let i = 0; i < pts.length - 1; i++) { const [r0, z0] = pts[i], [r1, z1] = pts[i + 1], dz = z1 - z0, dr = r0 - r1; if (!dz && !dr) continue;
      if (flat) { for (let j = 0; j < n; j++) { const a = from + (to - from) * j / n, b = from + (to - from) * (j + 1) / n, p = (r, t, z) => [r * cos(t), r * sin(t), z]; if (r1 < 1e-6) this.poly(p(r0, a, z0), p(r0, b, z0), p(r1, a, z1)); else if (r0 < 1e-6) this.poly(p(r0, a, z0), p(r1, b, z1), p(r1, a, z1)); else this.poly(p(r0, a, z0), p(r0, b, z0), p(r1, b, z1), p(r1, a, z1)); } continue; }
      const A = [], B = []; for (let j = 0; j <= n; j++) { const t = from + (to - from) * j / n, c = cos(t), s = sin(t); A.push(this.at(r0 * c, r0 * s, z0, c * dz, s * dz, dr)); B.push(this.at(r1 * c, r1 * s, z1, c * dz, s * dz, dr)); } for (let j = 0; j < n; j++) this.ix.push(A[j], A[j + 1], B[j + 1], A[j], B[j + 1], B[j]); }
    return this;
  }
  tube(r0, r1, h, z = 0, n = 10) { return this.lathe([[r0, z], [r1, z + h], [0, z + h]], n); }
  dome(r, z = 0, n = 20, m = 8, tall = 1, from = 0, to = 2 * PI) {      // half a ball, smooth
    const row = []; for (let i = 0; i <= m; i++) { const e = i / m * PI / 2, a = []; for (let j = 0; j <= n; j++) { const t = from + (to - from) * j / n, c = cos(e) * cos(t), s = cos(e) * sin(t), u = sin(e); a.push(this.at(r * c, r * s, z + r * u * tall, c, s, u / tall)); } row.push(a); }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) this.ix.push(row[i][j], row[i][j + 1], row[i + 1][j + 1], row[i][j], row[i + 1][j + 1], row[i + 1][j]); return this;
  }
  bar(a, b, w, d = w) {      // a straight beam from a to b
    const v = b.map((x, i) => x - a[i]), l = hypot(...v), f = v.map((x) => x / l); let s = Math.abs(f[2]) > .95 ? [1, 0, 0] : [f[1], -f[0], 0]; const q = hypot(...s); s = s.map((x) => x / q); const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
    const p = (e, i, j) => e.map((x, k) => x + s[k] * i * w / 2 + u[k] * j * d / 2), S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [x0, y0] = S[i], [x1, y1] = S[(i + 1) % 4]; this.poly(p(a, x1, y1), p(a, x0, y0), p(b, x0, y0), p(b, x1, y1)); } return this.poly(...S.map(([i, j]) => p(b, i, j)).reverse()).poly(...S.map(([i, j]) => p(a, i, j)));
  }
  lump(r, seed, sub = 2, flat = .75, rough = .28) {      // a boulder, a bush or a crown: a ball pushed in and out
    const g = ball(sub), R = seeded(seed + 11), w = Array.from({ length: 7 }, () => [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, R() * 6.28, 1.4 + R() * 2.4]), rad = (p) => { let s = 1; for (const q of w) s += rough * .38 * sin((p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) * q[4] * 1.7 + q[3]); return s; }, base = this.n;
    const P = g.p.map((p) => { const k = rad(p) * r; return [p[0] * k, p[1] * k, p[2] * k * flat]; }), N = P.map(() => [0, 0, 0]);
    for (const t of g.t) { const [a, b, c] = t.map((i) => P[i]), u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of t) for (let k = 0; k < 3; k++) N[i][k] += n[k]; }
    P.forEach((p, i) => this.at(...p, ...N[i])); for (const t of g.t) this.ix.push(base + t[0], base + t[1], base + t[2]); return this;
  }
  done() { return { data: this.f.subarray(0, this.n * 5), index: new Uint32Array(this.ix) }; }
}
const balls = [];
function ball(k) {      // a ball of even triangles
  if (balls[k]) return balls[k];
  if (!k) { const t = (1 + sqrt(5)) / 2, l = hypot(1, t), p = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((q) => q.map((v) => v / l)); return (balls[0] = { p, t: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] }); }
  const g = ball(k - 1), p = g.p.slice(), t = [], M = new Map(), mid = (a, b) => { const q = a < b ? a * 1e5 + b : b * 1e5 + a; if (M.has(q)) return M.get(q); const v = p[a].map((x, i) => x + p[b][i]), l = hypot(...v); p.push(v.map((x) => x / l)); M.set(q, p.length - 1); return p.length - 1; };
  for (const [a, b, c] of g.t) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); t.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); } return (balls[k] = { p, t });
}
