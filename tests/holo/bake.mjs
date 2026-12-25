// Makes holo/data/dino.bin, the skin of the Holotheater film's dinosaur, from the sizes in js/holo/dino.js. Run it after changing SPINE, LEGS or HEAD:
//   node tests/holo/bake.mjs
// The body is round tubes joined smoothly. The skin is where a distance function is zero, found on a grid and then moved onto it exactly.
import fs from 'node:fs';
import { SPINE, LEGS, HEAD, TAIL, NECK, TOP, unpack } from '../../js/holo/dino.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
// distance to a tube from a to b whose thickness changes; `flat` squeezes it sideways
function tube(p, a, b, ra, rb, wa = ra, wb = rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  const r = ra + (rb - ra) * t, w = wa + (wb - wa) * t, dx = px - bx * t, dy = py - by * t, dz = pz - bz * t, k = r / w, l = Math.hypot(dx, dy, dz * k);
  return l < 1e-6 ? -Math.min(r, w) : (l - r) * l / Math.max(1e-6, Math.hypot(dx, dy, dz * k * k));      // first-order distance to an oval tube
}
const pt = (s) => [s[0], s[1], 0];
// a smooth line through the joints, so that the outline has no corners
const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const FINE = 4, LINE = []; for (let i = 0; i < SPINE.length - 1; i++) for (let j = 0; j < FINE; j++) { const q = [i - 1, i, i + 1, i + 2].map((k) => SPINE[clamp(k, 0, SPINE.length - 1)]); LINE.push([0, 1, 2, 3].map((c) => cat(q[0][c], q[1][c], q[2][c], q[3][c], j / FINE))); } LINE.push(SPINE[TOP]);
function spine(p) { let d = 1e9; for (let i = 0; i < LINE.length - 1; i++) { const a = LINE[i], b = LINE[i + 1]; if (Math.hypot(p[0] - a[0], p[1] - a[1]) > a[2] + 9 && d < 1e8) continue; d = smin(d, tube(p, pt(a), pt(b), a[2], b[2], a[3], b[3]), 0.12); } return d; }
function legs(p) { let d = 1e9; for (const L of LEGS) { let e = 1e9; for (let i = 0; i < 3; i++) e = smin(e, tube(p, L[i], L[i + 1], L[i][3], L[i + 1][3]), 0.5); e = smin(e, tube(p, [L[3][0] + 0.25, 0.35, L[3][2]], [L[3][0] + 0.3, 0.3, L[3][2]], 1.28, 1.28), 0.5); d = Math.min(d, e); } return Math.max(d, -p[1]); }      // flat soles
function head(p) {
  const s = [p[0], p[1], Math.abs(p[2])], B = HEAD.balls, J = HEAD.jaw; let d = 1e9;
  for (let i = 0; i < B.length - 1; i++) d = smin(d, tube(s, pt(B[i]), pt(B[i + 1]), B[i][2], B[i + 1][2], B[i][3], B[i + 1][3]), 0.18);
  d = smin(d, tube(s, pt(B[0]), pt(B[2]), 0.62, 0.52, 0.66, 0.58), 0.25);
  d = smin(d, tube(s, pt(J[0]), pt(J[1]), J[0][2], J[1][2], J[0][3], J[1][3]), 0.07);
  const E = HEAD.eye, e = Math.hypot(s[0] - E[0], s[1] - E[1], s[2] - E[2]); d = smin(d, tube(s, [E[0] - 0.22, E[1] + 0.17, 0.56], [E[0] + 0.28, E[1] + 0.12, 0.52], 0.13, 0.10), 0.12); d = Math.max(d, -(e - 0.17)); d = Math.min(d, e - E[3]);      // brow, socket, eye
  { const q = Math.hypot(s[0] - 22.75, s[1] - 37.72, (s[2] - 0.30)); d = Math.max(d, -(q - 0.10)); }      // nostril
  return d;
}
const sdf = (p) => { let d = smin(spine(p), legs(p), 1.3); if (p[0] > 17 && p[1] > 33) d = smin(d, head(p), 0.45); return d; };
const grad = (p, e = 0.01) => { const g = [0, 1, 2].map((c) => { const a = p.slice(), b = p.slice(); a[c] += e; b[c] -= e; return sdf(a) - sdf(b); }), l = Math.hypot(...g) || 1; return g.map((v) => v / l); };

const V = [], IDX = [];
function net(lo, hi, h, keep) {
  const n = lo.map((v, c) => Math.ceil((hi[c] - v) / h) + 1), f = new Float32Array(n[0] * n[1] * n[2]), id = (i, j, k) => i + n[0] * (j + n[1] * k), of = new Int32Array(f.length).fill(-1);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[id(i, j, k)] = sdf([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = [0, 0, 0], m = 0; const v = (a, b, d) => f[id(i + a, j + b, k + d)];
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, w = (e >> 1) & 1, A = [0, 0, 0]; A[(ax + 1) % 3] = u; A[(ax + 2) % 3] = w; const B = A.slice(); B[ax] = 1; const x = v(...A), y = v(...B); if ((x < 0) === (y < 0)) continue; const t = x / (x - y); m++; for (let q = 0; q < 3; q++) c[q] += A[q] + (B[q] - A[q]) * t; }
    if (!m) continue; let p = c.map((q, a) => lo[a] + ([i, j, k][a] + q / m) * h);
    for (let s = 0; s < 4; s++) { const g = grad(p), d = clamp(sdf(p), -h / 2, h / 2); p = p.map((q, a) => q - g[a] * d); }
    of[id(i, j, k)] = V.length; V.push(p);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let ax = 0; ax < 3; ax++) {
    const at = [i, j, k], a = f[id(...at)], nx = at.slice(); nx[ax]++; const b = f[id(...nx)]; if ((a < 0) === (b < 0)) continue;
    const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, w]) => { const c = at.slice(); c[(ax + 1) % 3] -= u; c[(ax + 2) % 3] -= w; return of[id(...c)]; }); if (q.some((x) => x < 0)) continue; if (a >= 0) q.reverse();
    const mid = [0, 1, 2].map((c) => (V[q[0]][c] + V[q[1]][c] + V[q[2]][c] + V[q[3]][c]) / 4); if (!keep(mid)) continue; IDX.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
}
// the head on a fine grid, the rest on a coarse one; they overlap by a little on the neck, on the same surface
const cut = (p, x) => (p[0] - 18.6) * 0.62 + (p[1] - 35.6) * 0.78 - x;
net([-36.2, -0.5, -5.4], [20.8, 38.8, 5.4], 0.42, (p) => cut(p, 0.35) < 0); net([17.5, 34.2, -1.25], [24.0, 39.6, 1.25], 0.105, (p) => cut(p, 0) > 0);

// keep the corners in use
const map = new Map(), out = []; for (let i = 0; i < IDX.length; i++) { let j = map.get(IDX[i]); if (j === undefined) { j = out.length; map.set(IDX[i], j); out.push(V[IDX[i]]); } IDX[i] = j; }
const n = out.length, pad = n * 6 % 4 ? 2 : 0, buf = new ArrayBuffer(16 + n * 6 + pad + n * 4 + n * 4 + IDX.length * 2);
if (n > 65535) throw new Error('too many corners: ' + n);
new Uint32Array(buf, 0, 4).set([0x4f4e4944, n, IDX.length, 0]);
const i16 = new Int16Array(buf, 16, n * 3), i8 = new Int8Array(buf, 16 + n * 6 + pad, n * 4), u16 = new Uint16Array(buf, 16 + n * 6 + pad + n * 4, n * 2);
const along = (p) => { let best = 1e9, s = 0; for (let i = 0; i < SPINE.length - 1; i++) { const a = SPINE[i], b = SPINE[i + 1], bx = b[0] - a[0], by = b[1] - a[1], t = clamp(((p[0] - a[0]) * bx + (p[1] - a[1]) * by) / (bx * bx + by * by), 0, 1), d = Math.hypot(p[0] - a[0] - bx * t, p[1] - a[1] - by * t); if (d < best) { best = d; s = i + t; } } return s; };
out.forEach((p, i) => {
  const g = grad(p, 0.02); let ao = 0; for (let k = 1; k <= 6; k++) { const h = 0.35 * k * k / 6 + 0.1; ao += Math.max(0, h - sdf(p.map((v, c) => v + g[c] * h))) / h / 6; }
  let b = along(p); if (legs(p) < spine(p) - 0.05 || (p[1] < 12 && p[0] > -9)) b = clamp(b, TAIL, NECK); if (p[0] > 19 && p[1] > 35.8) b = TOP + clamp((Math.hypot(p[0] - 19.6, p[1] - 37.5) - 0.35) / 0.5, 0, 1) * (p[0] > 19.5 ? 1 : 0.0);
  const chest = clamp(1 - Math.hypot((p[0] - 1.5) / 8.5, (p[1] - 12.5) / 5.5) ** 2, 0, 1);
  for (let c = 0; c < 3; c++) { i16[i * 3 + c] = Math.round(p[c] * 700); i8[i * 4 + c] = Math.round(g[c] * 127); } i8[i * 4 + 3] = Math.round((1 - clamp(ao, 0, 1)) * 255) - 128; u16[i * 2] = Math.round(b * 3000); u16[i * 2 + 1] = Math.round(chest * 65535);
});
new Uint16Array(buf, 16 + n * 6 + pad + n * 8, IDX.length).set(IDX); unpack(buf);
fs.writeFileSync(new URL('../../holo/data/dino.bin', import.meta.url), Buffer.from(buf)); console.log(`${n} corners, ${IDX.length / 3} triangles, ${(buf.byteLength / 1024).toFixed(0)} KB`);
