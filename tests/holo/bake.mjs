// Makes holo/data/dino.bin and holo/data/whale.bin, the skins of the Holotheater films' animals, from the sizes in js/holo/dino.js
// (SPINE, LEGS, HEAD) and js/holo/whale.js (SPINE, FLIPPER, FLUKE). Run it after changing one of them:
//   node tests/holo/bake.mjs            # both; or name one: dino, whale
// The body is round tubes joined smoothly. The skin is where a distance function is zero, found on a grid and then moved onto it exactly.
import fs from 'node:fs';
import { SPINE, LEGS, HEAD, TAIL, NECK, TOP, unpack } from '../../js/holo/dino.js';
import * as Wh from '../../js/holo/whale.js';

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
const fine = (S, n) => { const L = []; for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < n; j++) { const q = [i - 1, i, i + 1, i + 2].map((k) => S[clamp(k, 0, S.length - 1)]); L.push([0, 1, 2, 3].map((c) => cat(q[0][c], q[1][c], q[2][c], q[3][c], j / n))); } L.push(S[S.length - 1]); return L; };
const LINE = fine(SPINE, 4);
function spine(p) { let d = 1e9; for (let i = 0; i < LINE.length - 1; i++) { const a = LINE[i], b = LINE[i + 1]; if (Math.hypot(p[0] - a[0], p[1] - a[1]) > a[2] + 9 && d < 1e8) continue; d = smin(d, tube(p, pt(a), pt(b), a[2], b[2], a[3], b[3]), 0.12); } return d; }
// Muscles and bones under the skin, each a tube on both sides (z is mirrored): from, to, thickness at each end, and how softly it joins the rest.
const both = (p) => [p[0], p[1], Math.abs(p[2])], MUSCLE = [
  [[8.3, 11.6, 3.15], [4.0, 18.0, 2.05], 1.15, 0.65, 0.9],                    // the shoulder blade, leaning back
  [[8.6, 14.8, 2.7], [9.2, 17.6, 1.7], 1.3, 0.9, 1.1],                        // from the shoulder up to the neck
  [[-3.6, 15.3, 2.1], [-8.0, 14.1, 1.6], 0.95, 0.75, 1.6],                   // the hip bone
  [[-7.4, 10.4, 2.0], [-16.5, 10.7, 0.55], 1.35, 0.60, 2.0],                  // from the thigh back to the tail: it pulls the leg back
];
function muscles(p) { const q = both(p); let d = 1e9; for (const [a, b, r, s, k] of MUSCLE) d = smin(d, tube(q, a, b, r, s), k * 0.5); return d; }
// the leg as a chain, then what makes it a leg: the muscle behind the upper arm and the elbow; the thigh, the knee, the calf and the heel
function leg(p, L, front) {
  let e = 1e9; for (let i = 0; i < 3; i++) e = smin(e, tube(p, L[i], L[i + 1], L[i][3], L[i + 1][3]), 0.5); const [S, K, A, F] = L, z = Math.sign(S[2]);
  if (front) { e = smin(e, tube(p, [S[0] - 1.1, S[1] - 1.2, S[2]], [K[0] - 0.65, K[1] + 0.5, K[2]], 1.25, 0.72), 0.7); e = smin(e, tube(p, [K[0] - 0.95, K[1] + 0.35, K[2]], [K[0] - 0.55, K[1] - 0.7, K[2]], 0.55, 0.50), 0.4); e = smin(e, tube(p, [K[0] + 0.45, K[1] - 0.7, K[2] + 0.35 * z], [A[0] + 0.25, A[1] + 1.2, A[2] + 0.1 * z], 0.85, 0.55), 0.5); }
  else { e = smin(e, tube(p, [S[0] + 1.2, S[1] - 0.6, S[2] + 0.4 * z], [K[0] + 0.75, K[1] + 0.9, K[2]], 1.9, 1.05), 0.8); e = smin(e, tube(p, [K[0] + 0.72, K[1] + 0.1, K[2]], [K[0] + 0.45, K[1] - 0.8, K[2]], 0.92, 0.75), 0.4); e = smin(e, tube(p, [K[0] - 0.95, K[1] - 0.5, K[2]], [A[0] - 0.35, A[1] + 1.1, A[2]], 1.05, 0.55), 0.6); }
  return smin(e, foot(p, F, front, z), 0.35);
}
// Front feet stand on the ends of upright hand bones, like posts, with one claw, on the thumb. Back feet rest on a pad behind, with three claws in front.
function foot(p, F, front, z) {
  const [x, , c] = F; if (front) { let e = tube(p, [x, 1.5, c], [x + 0.10, 0.45, c], 1.02, 1.22); const claw = tube(p, [x + 0.35, 0.85, c - 1.0 * z], [x + 0.62, 0.34, c - 1.62 * z], 0.27, 0.06); e = Math.min(e, claw); for (let i = 0; i < 4; i++) { const a = -0.9 + 0.62 * i; e += 0.10 * bump(Math.hypot(p[0] - x - 1.22 * Math.cos(a), p[2] - c - 1.22 * Math.sin(a)), 0.16) * soft(1.5, 0.5, p[1]); } return e; }
  let e = smin(tube(p, [x - 0.35, 0.62, c], [x + 0.55, 0.55, c], 1.05, 1.12), tube(p, [x - 0.75, 0.5, c], [x + 0.2, 0.5, c], 0.95, 1.1), 0.3); for (const [a, l] of [[-0.42, 1.0], [0.0, 0.92], [0.40, 0.74]]) { const dx = Math.cos(a), dz = Math.sin(a) * z, r = 1.45, o = [x + 0.25 + dx * r, 0.42, c + dz * r]; e = smin(e, tube(p, [x + 0.3, 0.6, c], o, 0.7, 0.46), 0.16); e = Math.min(e, tube(p, [o[0] + dx * 0.15, 0.50, o[2] + dz * 0.15], [o[0] + dx * (0.35 + l * 0.6), 0.17, o[2] + dz * (0.35 + l * 0.6) + 0.12 * z], 0.29, 0.07)); }
  return e;
}
function legs(p) { let d = 1e9; LEGS.forEach((L, i) => { if (Math.hypot(p[0] - L[1][0], p[2] - L[1][2]) > 7 && d < 1e8) return; d = Math.min(d, leg(p, L, i < 2)); }); return Math.max(d, -p[1]); }      // flat soles
const soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bump = (d, r) => Math.exp(-d * d / (r * r));
function head(p) {
  const s = [p[0], p[1], Math.abs(p[2])], B = HEAD.balls, J = HEAD.jaw; let d = 1e9;
  for (let i = 0; i < B.length - 1; i++) d = smin(d, tube(s, pt(B[i]), pt(B[i + 1]), B[i][2], B[i + 1][2], B[i][3], B[i + 1][3]), 0.18);
  d = smin(d, tube(s, pt(B[0]), pt(B[2]), 0.62, 0.52, 0.66, 0.58), 0.25);
  d = smin(d, tube(s, pt(J[0]), pt(J[1]), J[0][2], J[1][2], J[0][3], J[1][3]), 0.07);
  const E = HEAD.eye, e = Math.hypot(s[0] - E[0], s[1] - E[1], s[2] - E[2]); d = smin(d, tube(s, [E[0] - 0.22, E[1] + 0.17, 0.56], [E[0] + 0.28, E[1] + 0.12, 0.52], 0.13, 0.10), 0.12); d = Math.max(d, -(e - 0.17)); d = Math.min(d, e - E[3]);      // brow, socket, eye
  { const q = Math.hypot(s[0] - 22.75, s[1] - 37.72, (s[2] - 0.30)); d = Math.max(d, -(q - 0.10)); }      // nostril
  return d;
}
// how far along the backbone a place is, from joint to joint
const along = (p) => { let best = 1e9, s = 0; for (let i = 0; i < SPINE.length - 1; i++) { const a = SPINE[i], b = SPINE[i + 1], bx = b[0] - a[0], by = b[1] - a[1], t = clamp(((p[0] - a[0]) * bx + (p[1] - a[1]) * by) / (bx * bx + by * by), 0, 1), d = Math.hypot(p[0] - a[0] - bx * t, p[1] - a[1] - by * t); if (d < best) { best = d; s = i + t; } } return s; };
// The neck: 13 long bones show as low swellings along each side, with a groove below them, over the windpipe. The tail's bones show too.
function bones(p) {
  const s = along(p), i = Math.min(SPINE.length - 2, Math.floor(s)), a = SPINE[i], b = SPINE[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = s - i, r = a[2] + (b[2] - a[2]) * f, up = (-(b[1] - a[1]) * (p[0] - a[0]) + (b[0] - a[0]) * (p[1] - a[1])) / l / r;      // up: -1 along the throat, 1 along the top
  const neck = soft(NECK, NECK + 1.2, s) * soft(TOP, TOP - 0.6, s), tail = soft(TAIL - 1, TAIL - 2, s) * soft(0, 1, s); if (neck + tail <= 0) return 0; const wave = 0.5 + 0.5 * Math.cos(2 * Math.PI * s * 1.85);
  return neck * r * (0.075 * bump(up - 0.25, 0.34) * wave + 0.05 * bump(up - 0.95, 0.3) * wave - 0.085 * bump(up + 0.42, 0.17) + 0.03) + tail * r * 0.07 * bump(up - 0.55, 0.35) * wave;
}
const dino = (p) => { let d = smin(spine(p), legs(p), 1.1); d = smin(d, muscles(p), 0.8); if (d < 1.5) d -= bones(p); if (p[0] > 17 && p[1] > 33) d = smin(d, head(p), 0.45); return d; };
let sdf = dino, V = [], IDX = [];
const grad = (p, e = 0.01) => { const g = [0, 1, 2].map((c) => { const a = p.slice(), b = p.slice(); a[c] += e; b[c] -= e; return sdf(a) - sdf(b); }), l = Math.hypot(...g) || 1; return g.map((v) => v / l); };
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

// The file: corners (place, facing, how closed in, joint, one more number) and triangles. `about(p, g)` gives a corner's joint and its last number, 0 to 1.
function write(name, about) {
  const map = new Map(), out = []; for (let i = 0; i < IDX.length; i++) { let j = map.get(IDX[i]); if (j === undefined) { j = out.length; map.set(IDX[i], j); out.push(V[IDX[i]]); } IDX[i] = j; }      // keep the corners in use
  const n = out.length, pad = n * 6 % 4 ? 2 : 0, buf = new ArrayBuffer(16 + n * 6 + pad + n * 4 + n * 4 + IDX.length * 2);
  if (n > 65535) throw new Error('too many corners: ' + n);
  new Uint32Array(buf, 0, 4).set([0x4f4e4944, n, IDX.length, 0]);
  const i16 = new Int16Array(buf, 16, n * 3), i8 = new Int8Array(buf, 16 + n * 6 + pad, n * 4), u16 = new Uint16Array(buf, 16 + n * 6 + pad + n * 4, n * 2);
  out.forEach((p, i) => {
    const g = grad(p, 0.02); let ao = 0; for (let k = 1; k <= 6; k++) { const h = 0.35 * k * k / 6 + 0.1; ao += Math.max(0, h - sdf(p.map((v, c) => v + g[c] * h))) / h / 6; }
    const [b, last] = about(p);
    for (let c = 0; c < 3; c++) { i16[i * 3 + c] = Math.round(p[c] * 700); i8[i * 4 + c] = Math.round(g[c] * 127); } i8[i * 4 + 3] = Math.round((1 - clamp(ao, 0, 1)) * 255) - 128; u16[i * 2] = Math.round(b * 3000); u16[i * 2 + 1] = Math.round(last * 65535);
  });
  new Uint16Array(buf, 16 + n * 6 + pad + n * 8, IDX.length).set(IDX); unpack(buf);
  fs.writeFileSync(new URL(`../../holo/data/${name}.bin`, import.meta.url), Buffer.from(buf)); console.log(`${name}: ${n} corners, ${IDX.length / 3} triangles, ${(buf.byteLength / 1024).toFixed(0)} KB`); V = []; IDX = [];
}
const only = process.argv[2];
if (!only || only === 'dino') {
  // the head on a fine grid, the rest on a coarse one; they overlap by a little on the neck, on the same surface
  const cut = (p, x) => (p[0] - 18.6) * 0.62 + (p[1] - 35.6) * 0.78 - x;
  net([-36.2, -0.5, -5.4], [20.8, 38.8, 5.4], 0.30, (p) => cut(p, 0.35) < 0 && p[1] > 2.1); net([17.5, 34.2, -1.25], [24.0, 39.6, 1.25], 0.085, (p) => cut(p, 0) > 0);
  for (const [, , , F] of LEGS) net([F[0] - 2.4, -0.4, F[2] - 2.3], [F[0] + 3.6, 2.9, F[2] + 2.3], 0.13, (p) => p[1] <= 2.3);      // the feet, finely
  write('dino', (p) => {
    let b = along(p); if (legs(p) < spine(p) - 0.05 || (p[1] < 12 && p[0] > -9)) b = clamp(b, TAIL, NECK); if (p[1] > 34) { const w = soft(-0.35, 0.75, (p[0] - 19.7) * 0.9 + (p[1] - 36.6) * 0.35); if (w > 0) b = TOP + w; else b = Math.min(b, TOP); }      // the skull turns as one, and the skin behind it bends
    return [b, clamp(1 - Math.hypot((p[0] - 1.5) / 8.5, (p[1] - 12.5) / 5.5) ** 2, 0, 1)];
  });
}

// ---- the whale: one long body, a mouth line, knobs, a small fin on the back, two flippers and the tail's flukes
const BODY = fine(Wh.SPINE, 3);
const oval = (a, b, ra, rb) => { const k = Math.hypot(a / ra, b / rb), g = Math.hypot(a / (ra * ra), b / (rb * rb)); return g < 1e-9 ? -Math.min(ra, rb) : (k - 1) * k / g; };      // first-order distance to an oval
const table = (T, s) => { let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; const u = clamp((s - T[i][0]) / (T[i + 1][0] - T[i][0]), 0, 1); return T[i][1] + (T[i + 1][1] - T[i][1]) * u; };
const lip = (x) => 0.22 + 0.085 * (22.3 - x) - 1.45 * soft(16.2, 12.6, x);      // the mouth runs back from the tip and turns down before the eye
const EYE = [12.7, 0.05];
const KNOBS = []; { for (let i = 0; i < 7; i++) KNOBS.push([21.0 - i * 1.02, 0, 'top']); for (let i = 0; i < 6; i++) KNOBS.push([20.4 - i * 1.12, 0.95 + i * 0.17, 'top']); for (let i = 0; i < 5; i++) KNOBS.push([19.6 - i * 1.25, 0.42 + i * 0.10, 'top']); for (let i = 0; i < 6; i++) KNOBS.push([20.9 - i * 1.15, -0.55 - 0.05 * i, 'jaw']); }
function flipper(p) {      // for the side with z > 0
  const { at, dir, long, chord } = Wh.FLIPPER, d = p.map((v, i) => v - at[i]), s = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2], u = clamp(s / long, 0, 1), over = s - u * long;
  const cx = [1 - dir[0] * dir[0], -dir[0] * dir[1], -dir[0] * dir[2]], cl = Math.hypot(...cx), a0 = (d[0] * cx[0] + d[1] * cx[1] + d[2] * cx[2]) / cl, n = [(dir[1] * cx[2] - dir[2] * cx[1]) / cl, (dir[2] * cx[0] - dir[0] * cx[2]) / cl, (dir[0] * cx[1] - dir[1] * cx[0]) / cl], b = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
  let w = table(chord, u) / 2; const knob = 0.13 * Math.max(0, Math.sin(u * 11 * Math.PI)) ** 2 * soft(0.08, 0.2, u) * soft(1.02, 0.85, u), a = a0 + 1.9 * u * u - (a0 > 0 ? knob * 0.5 : 0), e = oval(a, b, w + knob * 0.5, Math.max(0.12, 0.17 * w * 1.15)); return [Math.hypot(Math.max(0, e), over) + Math.min(0, e), u];
}
function flukes(p) {
  const z = Math.abs(p[2]), s = clamp(z / Wh.FLUKE.half, 0, 1), le = -19.6 - 4.6 * s ** 1.25, te = -22.7 - 1.35 * soft(0, 0.22, s) - 0.55 * s - 0.35 * s * s * s + 0.10 * Math.sin(s * 34) * soft(0.1, 0.3, s) * (1 - s), c = Math.max(0.10, (le - te) / 2), e = oval(p[0] - (le + te) / 2, p[1] - 0.30, c, Math.max(0.07, 0.36 * (1 - s) ** 0.8)); return Math.hypot(Math.max(0, e), Math.max(0, z - Wh.FLUKE.half)) + Math.min(0, e);
}
function whale(p) {
  const x = p[0], z = Math.abs(p[2]), q = [x, p[1], z]; let d = 1e9;
  for (let i = 0; i < BODY.length - 1; i++) { const a = BODY[i], b = BODY[i + 1]; if ((x < a[0] - 6 || x > b[0] + 6) && d < 1e8) continue; d = smin(d, tube(q, pt(a), pt(b), a[2], b[2], a[3], b[3]), 0.05); }
  if (x > 9 && d < 1.2) {      // the head
    const m = lip(x), on = soft(11.9, 12.8, x), up = p[1] - m; d += on * (0.24 * bump(up, 0.12) + 0.26 * soft(-0.05, 0.25, up) * soft(2.4, 0.6, up));      // the lower jaw stands out past the upper one
    d -= 0.16 * bump(z, 0.32) * soft(1, 2, up) * soft(12.5, 15, x); d -= 0.17 * bump(Math.hypot(x - 13.3, (z - 0.2) * 1.1), 0.75) * soft(1, 2, up);      // the ridge down the middle, and the rise in front of the blowholes
    const e = Math.hypot(x - EYE[0], p[1] - EYE[1]); d -= z > 2 ? 0.16 * bump(e, 0.45) - 0.10 * bump(e, 0.17) : 0;
    for (const [kx, k, on2] of KNOBS) { if (on2 === 'top' ? up < 0.6 : z < 0.5) continue; const r = Math.hypot(x - kx, on2 === 'top' ? z - k : up - k); if (r < 0.7) d -= 0.15 * soft(0.36, 0.06, r); }
  }
  if (x < -3 && x > -20) { const s = clamp((p[1] - 2.6) / 2.1, 0, 1), top = 3.1; d = smin(d, Math.hypot(Math.max(0, oval(x + 7.7 + 0.95 * s * s, z, 1.75 * (1 - s) + 0.18, 0.30 * (1 - s) + 0.07)), Math.max(0, p[1] - 4.6), Math.max(0, top - 1 - p[1])), 0.55); if (p[1] > 0) d -= 0.09 * bump(z, 0.4) * soft(-9.5, -11, x) * (0.5 + 0.5 * Math.cos(x * 4.2)); }      // the fin on the back, and the bumps behind it
  if (x < -16) d = smin(d, flukes(p), 0.35); if (z > 2 && x < 14 && x > -2) d = smin(d, flipper(q)[0], 0.55);
  return d;
}
if (!only || only === 'whale') {
  sdf = whale; const F = Wh.FLIPPER, part = (p, u0, near) => { const [d, u] = flipper([p[0], p[1], Math.abs(p[2])]); return u > u0 && d < near; },      // part of a flipper, from u0 of its length on
    isFlip = (p) => part(p, 0.13, 0.4), isHead = (p) => p[0] > 11.2, isTail = (p) => p[0] < -18.9;
  net([-20.4, -5.8, -6.6], [12.6, 5.6, 6.6], 0.40, (p) => !isFlip(p) && p[0] < 12.0 && p[0] > -19.8); net([10.6, -4.9, -4.4], [23.2, 4.2, 4.4], 0.15, isHead); net([-25.8, -0.7, -8.0], [-18.6, 1.6, 8.0], 0.17, isTail);
  for (const s of [-1, 1]) net([-3.2, -8.4, s > 0 ? 3.9 : -17.2], [12.4, -1.0, s > 0 ? 17.2 : -3.9], 0.15, (p) => part(p, 0.09, 0.6));
  write('whale', (p) => {
    let i = 0; while (i < Wh.TOP - 1 && p[0] > Wh.SPINE[i + 1][0]) i++; let b = i + clamp((p[0] - Wh.SPINE[i][0]) / (Wh.SPINE[i + 1][0] - Wh.SPINE[i][0]), 0, 1); const [d, u] = flipper([p[0], p[1], Math.abs(p[2])]), on = d < 0.6 && Math.abs(p[2]) > 2.5 ? u * soft(0.6, 0.15, d) : 0;
    if (p[0] < -20.6) b = 0; const root = 7 + (F.at[0] - 7.5) / 4.5; b += (root - b) * soft(0, 0.2, on); return [b, 0.5 + 0.5 * Math.sign(p[2]) * on];
  });
}
