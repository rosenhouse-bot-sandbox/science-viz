// Turns runs of the flow simulation (tests/balls/les.c) into js/balls/around.js, the small table from which js/balls/air.js knows how a ball bends the air round it.
//
//   gcc -O3 -march=native -ffast-math -fopenmp tests/balls/les.c -o /tmp/les -lm
//   node tests/balls/bake.mjs run /tmp/runs /tmp/les        # every place of the ball, one after another: about an hour and a half on four cores. A finished run is not repeated
//   node tests/balls/bake.mjs table /tmp/runs               # fits them and writes js/balls/around.js (a few seconds)
//   node tests/stamp.mjs balls
//
// How the fit works. The simple model in air.js lets a ball push the air straight away from the ball's own upright line. Undo that for each marked bit of air, and what is
// left is a smooth function of where the bit was in the tube, with no hole where the ball is. So a short polynomial follows it, and its numbers change smoothly with height.
// The stream without a ball is subtracted, so the table holds only what the ball does.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '../..'), A = await import(root + '/js/balls/air.js'), M = await import(root + '/js/balls/model.js');
export const OFF = [0, 0.06, 0.09, 0.12, 0.16, 0.24], HIGH = [0.105, 0.13, 0.17, 0.23, 0.32, 0.44];      // where the ball is: off the middle, and over the tube, m
const { R } = M, J = M.momentum(15), LEVELS = 60, Y = (k) => 0.0125 * (k + 1), FROM = -2, TO = 5, STEP = 0.5, KNOTS = Math.round((TO - FROM) / STEP) + 3, NAME = (e, h) => `p${String(Math.round(e * 1000)).padStart(3, '0')}_${String(Math.round(h * 1000)).padStart(3, '0')}`;
const BX = (c, s) => [1, c, c * c, s * s, c * c * c, c * s * s], BZ = (c, s) => [s, s * c, s * c * c, s * s * s], BS = (c, s) => [1, c, c * c, s * s], NC = 18, misses = (e, h) => e === 0.16 && h < 0.2;      // a ball that the stream does not touch

// ---- the runs. Close to the middle the layer of air on the ball is thin and needs a finer grid. Cells across a ball, width of the room in balls, how long it runs and from when it is averaged, s.
const GRIDS = { 0: [40, 2.2, 0.19, 0.09], 0.06: [56, 2.1, 0.17, 0.09], 0.09: [36, 2.4, 0.19, 0.09], 0.12: [36, 2.9, 0.19, 0.09], 0.16: [36, 3.3, 0.19, 0.09] };      // the whole ball must be well inside the room
function runs(dir, les) {
  fs.mkdirSync(dir, { recursive: true }); const go = (name, h, grid, o) => { if (fs.existsSync(`${dir}/${name}.ok`)) return; const [D, W, T, avg] = grid, r = spawnSync(les, ['-D', D, '-W', W, '-H', Math.max(2.5, (h + 0.35) / 0.2).toFixed(2), '-T', T, '-avg', avg, '-stir', 0.1, '-cs', 0.08, '-bits', 110000, ...o, '-o', `${dir}/${name}`].map(String), { encoding: 'utf8' }); if (r.status) throw new Error(name + ': ' + r.stderr); fs.appendFileSync(`${dir}/log.txt`, r.stdout); fs.writeFileSync(`${dir}/${name}.ok`, ''); console.log(r.stdout.trim()); };
  go('none', 0.4, GRIDS[0.09], ['-n', 0]); for (const e of OFF.slice(0, -1).reverse()) for (const h of HIGH) if (!misses(e, h)) go(NAME(e, h), h, GRIDS[e], ['-x1', e, '-z1', h]);
}

// ---- the fit
const w4 = [0, 0, 0, 0]; function spline(s, w = w4) { const u = Math.min(Math.max((s - FROM) / STEP, 0), KNOTS - 3 - 1e-9), i = u | 0, f = u - i, g = 1 - f; w[0] = g * g * g / 6; w[1] = (3 * f * f * f - 6 * f * f + 4) / 6; w[2] = (3 * g * g * g - 6 * g * g + 4) / 6; w[3] = f * f * f / 6; return i; }
const value = (t, s, b) => { const i = spline(s), nb = b.length; let v = 0; for (let a = 0; a < 4; a++) for (let p = 0; p < nb; p++) v += w4[a] * t[(i + a) * nb + p] * b[p]; return v; };
function solve(N, v, n) {      // N t = v, N symmetric and positive
  const L = new Float64Array(n * n), x = Float64Array.from(v); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = N[i * n + j]; for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k]; L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * n + j]; }
  for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) x[i] -= L[i * n + k] * x[k]; x[i] /= L[i * n + i]; } for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= L[k * n + i] * x[k]; x[i] /= L[i * n + i]; } return x;
}
// Smooth in height, and not led astray by the few bits that an eddy threw far off (each round trusts a bit less the farther it is from the fit).
function smoothFit(S, B, V, wide, stiff, small) {
  const nb = B[0].length, n = KNOTS * nb, m = S.length, W = new Float64Array(m).fill(1), w = [0, 0, 0, 0]; let t;
  for (let it = 0; it < 7; it++) {
    const N = new Float64Array(n * n), v = new Float64Array(n);
    for (let q = 0; q < m; q++) { const i = spline(S[q], w), g = W[q], b = B[q]; for (let a = 0; a < 4; a++) for (let p = 0; p < nb; p++) { const r = (i + a) * nb + p, k = g * w[a] * b[p]; v[r] += k * V[q]; for (let c = 0; c <= a; c++) for (let e = 0; e < nb; e++) { const h = (i + c) * nb + e; if (h <= r) N[r * n + h] += k * w[c] * b[e]; } } }
    const lam = stiff * m / KNOTS, c = [1, -2, 1]; for (let p = 0; p < nb; p++) { for (let i = 0; i + 2 < KNOTS; i++) for (let a = 0; a < 3; a++) for (let e = 0; e <= a; e++) N[((i + a) * nb + p) * n + (i + e) * nb + p] += lam * c[a] * c[e]; for (let i = 0; i < KNOTS; i++) N[(i * nb + p) * n + i * nb + p] += (small + 1e-6) * m / KNOTS; }
    t = solve(N, v, n); for (let q = 0; q < m; q++) W[q] = 1 / (1 + ((value(t, S[q], B[q]) - V[q]) / wide) ** 2);
  }
  return t;
}
export function crossings(dir, name, most, seed = 1) {      // up to `most` passings at each height: { k, y, c, s, x, z, t, cp }
  const b = fs.readFileSync(`${dir}/${name}.cross`), n = Math.floor(b.length / 28), a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + n * 28)), at = Array.from({ length: LEVELS }, () => []), rnd = M.randomness(seed), out = []; for (let i = 0; i < n; i++) at[a[7 * i]].push(7 * i);
  at.forEach((I, k) => { const p = Math.min(1, most / I.length); for (const i of I) if (rnd() < p) out.push({ k, y: Y(k), c: a[i + 1], s: a[i + 2], x: a[i + 3], z: a[i + 4], t: a[i + 5], cp: a[i + 6] }); }); return { rows: out, rnd };
}
// From the place that a bit of air has to the place that it would have if the ball did not stand there.
function undo(e, h, y) {
  const F = A.flow(M.SPEEDS.start, [M.newBall([e, h, 0])]), N = 400, P = [], O = []; for (let i = 0; i <= N; i++) { const p = 1e-5 + 0.45 * i / N; A.at[0] = e + p; A.at[1] = 0; A.place(F, y, (y - h) / R > 0.6 ? 0.5 : 0, null); P.push(p); O.push(A.at[0] - e); }
  return (x, z) => { const dx = x - e, r = Math.hypot(dx, z) || 1e-9; let p; if (r >= O[N]) p = r; else if (r <= O[0]) p = 0; else { let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (O[m] <= r) a = m; else b = m; } p = P[a] + (P[b] - P[a]) * (r - O[a]) / (O[b] - O[a] || 1); } return [e + dx * p / r, z * p / r]; };
}
const turned = (rnd, d) => { const q = 2 * Math.PI * rnd(), C = Math.cos(q), S = Math.sin(q); return { ...d, c: d.c * C - d.s * S, s: d.c * S + d.s * C, x: d.x * C - d.z * S, z: d.x * S + d.z * C }; }, round = (v, r2) => [v, v * r2, v * r2 * r2];
const stream = (dir, get, basis, wide) => { const { rows } = crossings(dir, 'none', 1500, 2), t = smoothFit(rows.map((d) => d.y / R + FROM), rows.map((d) => basis(d.c * d.c + d.s * d.s)), rows.map(get), wide, 0.005, 0); return (r2, y) => value(t, y / R + FROM, basis(r2)); }, even = (r2) => [1, r2, r2 * r2];
export function alone(dir) { const { rows, rnd } = crossings(dir, 'none', 1500), q = rows.map((d) => turned(rnd, d)), t = smoothFit(q.map((d) => d.y / R + FROM), q.map((d) => round(d.c, d.c * d.c + d.s * d.s)), q.map((d) => d.x), 0.02, 0.005, 0); return (v, r2, y) => value(t, y / R + FROM, round(v, r2)); }      // the stream with no ball: how far out its air is; and below how long it has taken, and its pressure
const slowOf = (e, h) => { const F = A.flow(M.SPEEDS.start, [M.newBall([e, h, 0])]); return (x, z, y) => { A.at[0] = x; A.at[1] = z; return Math.min(6, A.place(F, y, 0, null)); }; };
// Behind a ball in the middle the simulation cannot be right. It lifts the ball about twice as hard as was measured, and spreads the air so widely behind it that a second ball could not float there, as one
// does in the film. The layer of air on the ball is only one or two cells thick. So over the middle of such a ball the table ends, and the air closes in behind the ball as air.js has it. There it goes slower by
// this share, as it has given up a part of its push.
const SLOWER = 0.25;
function pose(dir, name, e, h, free, time, press) {
  const { rows, rnd } = crossings(dir, name, 1200), back = Array.from({ length: LEVELS }, (_, k) => undo(e, h, Y(k))), S = [], B1 = [], V1 = [], B2 = [], V2 = [], B3 = [], V3 = [], V4 = [], D = [];
  for (let d of rows) { const [x, z] = back[d.k](d.x, d.z); d = { ...d, x, z }; if (e === 0) d = turned(rnd, d); const r2 = d.c * d.c + d.s * d.s; S.push((d.y - h) / R); B1.push(BX(d.c, d.s)); B2.push(BZ(d.c, d.s)); V1.push(d.x - free(d.c, r2, d.y)); V2.push(d.z - free(d.s, r2, d.y)); B3.push(BS(d.c, d.s)); V4.push(d.cp - press(r2, d.y)); D.push(d); }
  for (let q = 0, m = S.length; q < m; q++) if (D[q].k === 0) for (let s = S[q] - 0.25; s > FROM - 0.3; s -= 0.25) if (rnd() < 0.5) { S.push(Math.max(s, FROM)); B1.push(B1[q]); B2.push(B2[q]); V1.push(V1[q]); V2.push(V2[q]); B3.push(B3[q]); V4.push(V4[q]); D.push(D[q]); }      // below the lowest height that was written down, down to the mouth, nothing changes
  const x = smoothFit(S, B1, V1, 0.06, 0.015, 0.002), z = smoothFit(S, B2, V2, 0.06, 0.015, 0.002), t = new Float64Array(KNOTS * NC), slow = slowOf(e, h);
  for (const d of D) { const r2 = d.c * d.c + d.s * d.s; let more = 0; for (let y = 0.00625; y < d.y; y += 0.0125) { const s = (y - h) / R; more += (slow(free(d.c, r2, y) + value(x, s, BX(d.c, d.s)), free(d.s, r2, y) + value(z, s, BZ(d.c, d.s)), y) - 1) * 0.0125; } V3.push(d.t - time(r2, d.y) - more); }      // squeezing past the ball slows the air or speeds it up: air.js works that out, so it is not counted here
  const late = smoothFit(S, B3, V3, 0.2, 0.015, 0.002), cp = smoothFit(S, B3, V4, 0.15, 0.005, 0.002);
  for (let i = 0; i < KNOTS; i++) { for (let q = 0; q < 6; q++) t[i * NC + q] = x[i * 6 + q]; for (let q = 0; q < 4; q++) t[i * NC + 6 + q] = z[i * 4 + q]; for (let q = 0; q < 4; q++) { t[i * NC + 10 + q] = late[i * 4 + q]; t[i * NC + 14 + q] = cp[i * 4 + q]; } if (e === 0) { const a = (t[i * NC + 1] + t[i * NC + 6]) / 2, b = (t[i * NC + 4] + t[i * NC + 5] + t[i * NC + 8] + t[i * NC + 9]) / 4; t.set([0, a, 0, 0, b, b, a, 0, b, b], i * NC); for (const o of [10, 14]) { const m = (t[i * NC + o + 2] + t[i * NC + o + 3]) / 2; t[i * NC + o + 1] = 0; t[i * NC + o + 2] = t[i * NC + o + 3] = m; } } }
  if (e === 0) for (let i = 0, last = 0; i < KNOTS; i++) { const s = FROM + (i - 1) * STEP, k = 1 - M.smooth(0, 1, s), o = i * NC; for (const q of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16, 17]) t[o + q] *= k; if (s <= 0.5) last = t[o + 10]; else t[o + 10] = last + (s - 0.5) * R * SLOWER; }
  return t;
}
const pushed = (log, name) => log.match(new RegExp(`/${name} .*F (\\S+) (\\S+) (\\S+)`)).slice(1).map((v) => +v / J);
function table(dir) {
  const free = alone(dir), time = stream(dir, (d) => d.t, even, 0.05), press = stream(dir, (d) => d.cp, even, 0.05), log = fs.readFileSync(`${dir}/log.txt`, 'utf8'), all = [], side = [], up = [];
  for (const e of OFF) for (const h of HIGH) { const far = e === OFF.at(-1); const n = misses(e, h) ? 'none' : NAME(e, h); all.push(far ? new Float64Array(KNOTS * NC) : pose(dir, n, e, h, free, time, press)); const F = far || n === 'none' ? [0, 0, 0] : pushed(log, n); side.push((e ? F[0] : 0).toFixed(3)); up.push(F[2].toFixed(3)); console.log(n, 'push, as a share of the momentum: aside', side.at(-1), 'up', up.at(-1)); }
  const big = Array(NC).fill(0); for (const t of all) t.forEach((v, i) => { big[i % NC] = Math.max(big[i % NC], Math.abs(v)); }); const b = Buffer.alloc(all.length * KNOTS * NC); all.forEach((t, n) => t.forEach((v, i) => b.writeInt8(Math.round(v / big[i % NC] * 127), n * KNOTS * NC + i)));
  fs.writeFileSync(root + '/js/balls/around.js', `// Floating balls: how a ball bends the tube's air round it, from a flow simulation. Made by tests/balls/bake.mjs; do not edit by hand.
// For a ball OFF meters off the middle and HIGH meters over the tube, and at KNOTS heights (STEP apart from FROM, in radii of the ball, counted from its middle; the numbers of a cubic B-spline),
// ${NC} numbers say what the ball does, on top of what air.js works out by itself: how far the air is moved toward the ball's side (1, c, c², s², c³, cs²) and across (s, sc, sc², s³), how much later it
// comes, as a length at the speed in the tube (1, c, c², s²), and its pressure (1, c, c², s²). c and s are the air's place in the tube, as shares of its radius. SIDE and UP: the push on the ball, as a share of the momentum of the tube's air.
export const OFF = [${OFF.join(', ')}], HIGH = [${HIGH.join(', ')}], FROM = ${FROM}, STEP = ${STEP}, KNOTS = ${KNOTS};
export const SIDE = [${side.join(', ')}];
export const UP = [${up.join(', ')}];
const MOST = [${big.map((v) => (v / 127).toFixed(6)).join(', ')}], DATA = \`
${b.toString('base64').match(/.{1,180}/g).join('\n')}\`;
export function numbers() { const s = atob(DATA.replace(/\\s/g, '')), out = new Float32Array(s.length); for (let i = 0; i < s.length; i++) out[i] = (s.charCodeAt(i) << 24 >> 24) * MOST[i % ${NC}]; return out; }
`);
}
// What tests/balls/model.mjs holds the page to (for a ball in the middle, only below its middle): at a few heights, the middle one of the places, times and pressures of the air from four parts of the tube.
export const PART = { near: (c, s) => c > 0.5, middle: (c, s) => c * c + s * s < 0.2, far: (c, s) => c < -0.5, across: (c, s) => Math.abs(s) > 0.6 && Math.abs(c) < 0.5 }, HEIGHTS = [1, 4, 7, 10, 13, 17, 22, 29];
export const middling = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
function sums(dir) {
  const out = {}; for (const [e, h] of [[0, 0.17], [0, 0.23], [0.06, 0.105], [0.06, 0.23], [0.09, 0.105], [0.09, 0.17], [0.09, 0.32], [0.12, 0.23]]) { const { rows } = crossings(dir, NAME(e, h), 4000), P = out[`${e},${h}`] = {}; for (const k of HEIGHTS) for (const [n, is] of Object.entries(PART)) { const q = rows.filter((d) => d.k === k && is(d.c, d.s)); if (q.length > 150 && (e || Y(k) < h)) P[`${k},${n}`] = [middling(q.map((d) => d.x * 1000)), middling(q.map((d) => Math.abs(d.z) * 1000)), middling(q.map((d) => d.t * 1000)), 100 * middling(q.map((d) => d.cp))].map(Math.round); } }
  fs.writeFileSync(path.join(import.meta.dirname, 'flow.json'), JSON.stringify(out).replace(/("\d[\d.]*,[\d.]+":\{)/g, '\n$1') + '\n');
}
// The speed of all the air, the tube's and the room's, in the middle plane: aside and up, in hundredths of the speed at the tube, at places ACROSS by UPWARD; null in a ball.
export const ACROSS = Array.from({ length: 15 }, (_, i) => +(-0.21 + 0.03 * i).toFixed(2)), UPWARD = [0.03, 0.08, 0.14, 0.2, 0.28, 0.36], FIELDS = [null, [0.06, 0.23], [0.09, 0.105], [0.09, 0.17], [0.09, 0.32], [0.12, 0.23], [0.16, 0.32]];
function field(file) {      // what les.c wrote: how many cells, their size and the first one's place, and in each five numbers: aside, across, up, pressure, bits of the tube's air
  const b = fs.readFileSync(file), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), n = new Int32Array(a, 0, 3), [d, left, low, front] = new Float32Array(a, 16, 4), o = [left, front, low], f = new Float32Array(a, 32);
  return (x, y, c) => { const p = [x, 0, y].map((v, i) => (v - o[i]) / d), i = p.map(Math.floor); if (i.some((v, k) => v < 0 || v > n[k] - 2)) return NaN; let s = 0; for (let k = 0; k < 8; k++) { const q = [k & 1, k >> 1 & 1, k >> 2], w = q.reduce((m, v, j) => m * (v ? p[j] - i[j] : 1 - p[j] + i[j]), 1); s += w * f[5 * (i[0] + q[0] + n[0] * (i[1] + q[1] + n[1] * (i[2] + q[2]))) + c]; } return s; };
}
function everywhere(dir) {
  const out = {}; for (const q of FIELDS) { const at = field(`${dir}/${q ? NAME(...q) : 'none'}.field`), num = (v) => (Number.isFinite(v) ? Math.round(100 * v) : null); out[q ? q.join() : 'none'] = UPWARD.map((y) => ACROSS.map((x) => (q && Math.hypot(x - q[0], y - q[1]) < R + 0.015 ? null : [num(at(x, y, 0)), num(at(x, y, 2))]))); }
  fs.writeFileSync(path.join(import.meta.dirname, 'room.json'), JSON.stringify(out).replace(/("[^"]+":)/g, '\n$1') + '\n');
}
if (process.argv[1] === import.meta.filename) { const [, , what, dir, les] = process.argv; if (what === 'run') runs(dir, les); else if (what === 'table') { table(dir); sums(dir); everywhere(dir); } else if (what === 'room') everywhere(dir); else console.log('node tests/balls/bake.mjs run <folder> <les> | table <folder> | room <folder>'); }
