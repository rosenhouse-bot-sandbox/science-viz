// Shoulder: the deltoid as one sheet of muscle.
//
// The deltoid is one muscle with one long origin (the shoulder blade's spine, the acromion and the collarbone) and one
// attachment on the arm bone. The scan has it in three parts. Here one surface runs through the middle of all three,
// made of fibers from the origin to the arm bone, and the three meshes are carried by that surface. Parts that lie side
// by side on it at rest lie side by side in every pose, because one continuous surface carries them.
//
// At a pose the two ends of every fiber go with their bones. Between them the surface is a stretched net: each fiber is
// under tension, is tied to the fibers beside it, keeps its resting curve as the net turns, and lies on what is under
// it (the arm bone, the shoulder blade, the collarbone and the cuff muscles). Where the net covers less than it does
// at rest the muscle is drawn thicker, and where it covers more, thinner, so that its volume stays the same.
//
// Everything is worked out afresh from the pose, so the shape never depends on how the arm got there.
import { V, K, binU } from './geom.js?v=75555b2f';

const NA = 25, NT = 21, EVEN = 3;           // fibers across the sheet, points along each; how often the way out is evened out
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const at = (X, k) => [X[3 * k], X[3 * k + 1], X[3 * k + 2]];
const put = (X, k, p) => { X[3 * k] = p[0]; X[3 * k + 1] = p[1]; X[3 * k + 2] = p[2]; };

const mul = (R, v) => [V.dot(R[0], v), V.dot(R[1], v), V.dot(R[2], v)];
// a rotation (rows of a 3 × 3) as a quaternion [x, y, z, w], and a vector turned by a quaternion of any length
const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
function quat(R) {
  const t = R[0][0] + R[1][1] + R[2][2]; let q;
  if (t > 0) q = [R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1], 1 + t];
  else { const i = R[0][0] > R[1][1] ? (R[0][0] > R[2][2] ? 0 : 2) : R[1][1] > R[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3; q = [0, 0, 0, R[k][j] - R[j][k]]; q[i] = 1 + R[i][i] - R[j][j] - R[k][k]; q[j] = R[j][i] + R[i][j]; q[k] = R[k][i] + R[i][k]; }
  const l = Math.sqrt(dot4(q, q)); return q.map((x) => x / l);
}
function spin(q, v) { const l = dot4(q, q), u = [q[0], q[1], q[2]], c = V.cross(u, v), e = V.cross(u, c); return V.add(v, V.mul(V.add(V.mul(c, q[3]), e), 2 / l)); }

// a line through points, by the share f of its length
function along(ps) {
  const s = [0]; for (let i = 1; i < ps.length; i++) s.push(s[i - 1] + V.len(V.sub(ps[i], ps[i - 1])));
  const L = s.at(-1);
  return (f) => { const x = clamp(f) * L; let i = 0; while (i < ps.length - 2 && s[i + 1] < x) i++; return V.add(ps[i], V.mul(V.sub(ps[i + 1], ps[i]), s[i + 1] > s[i] ? (x - s[i]) / (s[i + 1] - s[i]) : 0)); };
}
// lines joined end to end, each over its own range of a: [[a0, a1, points], ...]
const joined = (parts) => { const ls = parts.map(([a0, a1, ps]) => [a0, a1, along(ps)]); return (a) => { const l = ls.find(([, a1]) => a <= a1) || ls.at(-1); return l[2]((a - l[0]) / (l[1] - l[0])); }; };

// the volume inside a closed mesh
function volume(p, f) {
  let v = 0;
  for (let i = 0; i < f.length; i += 3) { const a = 3 * f[i], b = 3 * f[i + 1], c = 3 * f[i + 2]; v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); }
  return v / 6;
}

// parts: { P, M, A } built muscles (back, middle, front), each with its slices going from the origin to the arm bone and
// across from the back of the shoulder to the front. HC: the middle of the ball.
export function makeSheet({ P, M, A, HC }) {
  const mid = (b, i, j) => { const q = b.sl[i], u = q.lo + binU(j) * (q.hi - q.lo), v = (q.top[j] + q.bot[j]) / 2; return V.add(q.c, V.add(V.mul(q.U, u), V.mul(q.W, v))); };
  const edge = (b, j, from, to) => { const o = [], d = Math.sign(to - from) || 1; for (let i = from; i !== to + d; i += d) o.push(mid(b, i, j)); return o; };
  // ---- the four sides of the sheet at rest ----
  const LO = 0, HI = K - 1, AP = 0.4, AM = 0.7;
  const origin = joined([[0, AP, [mid(P, 0, LO), ...edge(P, HI, 0, 11)]], [AP, AM, edge(M, LO, 6, 0)], [AM, 1, [...edge(A, LO, 9, 0), mid(A, 0, HI)]]]);
  const end = joined([[0, AP, [mid(P, P.S - 1, LO), mid(P, P.S - 1, HI)]], [AP, AM, [mid(M, M.S - 1, LO), mid(M, M.S - 1, HI)]], [AM, 1, [mid(A, A.S - 1, LO), mid(A, A.S - 1, HI)]]]);
  const back = along(edge(P, LO, 0, P.S - 1)), front = along(edge(A, HI, 0, A.S - 1));
  // ---- the surface through the middle of the three parts ----
  // seen from a point Q inside it every direction meets it once, so it is a distance R for each direction
  const Q = V.add(HC, [-4, -46, -5]), cloud = [];
  for (const b of [P, M, A]) for (let i = 0; i < b.S; i++) for (let j = 0; j < K; j++) { const v = V.sub(mid(b, i, j), Q), r = V.len(v); cloud.push([V.mul(v, 1 / r), r]); }
  const ax = V.norm(cloud.reduce((s, c) => V.add(s, c[0]), [0, 0, 0])), ex = V.norm(V.cross([0, 1, 0], ax)), ey = V.cross(ax, ex);
  const flat = (p) => { const n = V.norm(V.sub(p, Q)), k = 2 / (1 + V.dot(n, ax)); return [k * V.dot(n, ex), k * V.dot(n, ey)]; };        // stereographic
  const dirOf = ([x, y]) => { const s = (x * x + y * y) / 4, z = (1 - s) / (1 + s), k = (1 + z) / 2; return V.norm(V.add(V.mul(ax, z), V.add(V.mul(ex, k * x), V.mul(ey, k * y)))); };
  const R = (n) => { let w = 0, s = 0; for (const [m, r] of cloud) { const c = 1 - V.dot(n, m); if (c > 0.02) continue; const g = Math.exp(-c / 0.0016) + 1e-9; w += g; s += g * r; } if (w > 1e-6) return s / w; let b = 9, q = 0; for (const [m, r] of cloud) { const c = 1 - V.dot(n, m); if (c < b) { b = c; q = r; } } return q; };
  const X0 = new Float64Array(3 * NA * NT), id = (i, j) => i * NA + j;        // i along the fiber, j across
  const c2 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  const f00 = flat(origin(0)), f01 = flat(origin(1)), f10 = flat(end(0)), f11 = flat(end(1));
  for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) {
    const t = i / (NT - 1), a = j / (NA - 1), o = flat(origin(a)), e = flat(end(a)), b = flat(back(t)), f = flat(front(t)), u = c2(o, e, t), v = c2(b, f, a), w = c2(c2(f00, f01, a), c2(f10, f11, a), t);
    const n = dirOf([u[0] + v[0] - w[0], u[1] + v[1] - w[1]]); put(X0, id(i, j), V.add(Q, V.mul(n, R(n))));
  }
  // (evened out: the scan's three parts have grooves between them, which the meshes keep and the surface does not need)
  for (let pass = 0; pass < 12; pass++) { const Y = X0.slice(); for (let i = 1; i < NT - 1; i++) for (let j = 0; j < NA; j++) for (let d = 0; d < 3; d++) {
    const k = 3 * id(i, j) + d, side = j > 0 && j < NA - 1; X0[k] = 0.5 * Y[k] + (side ? 0.125 : 0.25) * (Y[k - 3 * NA] + Y[k + 3 * NA]) + (side ? 0.125 * (Y[k - 3] + Y[k + 3]) : 0);
  } }
  const N = NA * NT;
  // The frame at each point of the surface: along the fiber, away from the joint, and across (rows of a 3 × 3), and the
  // area the point stands for. (The way out is evened out over the points round it, each by its area: where the fibers
  // run together at the arm bone the points are too close to give a direction of their own.)
  const nrm = new Float64Array(3 * N), nr2 = new Float64Array(3 * N);
  // (G, the turn shared out along the fibers, says which way is out where the net has shrunk to almost nothing.)
  function frames(X, F, area, G) {
    for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) {
      const k = id(i, j), a = 3 * id(Math.max(0, i - 1), j), b = 3 * id(Math.min(NT - 1, i + 1), j), c = 3 * id(i, Math.max(0, j - 1)), e = 3 * id(i, Math.min(NA - 1, j + 1));
      const di = 1 / (Math.min(NT - 1, i + 1) - Math.max(0, i - 1)), dj = SIGN / (Math.min(NA - 1, j + 1) - Math.max(0, j - 1));
      const tx = (X[b] - X[a]) * di, ty = (X[b + 1] - X[a + 1]) * di, tz = (X[b + 2] - X[a + 2]) * di, ux = (X[e] - X[c]) * dj, uy = (X[e + 1] - X[c + 1]) * dj, uz = (X[e + 2] - X[c + 2]) * dj;
      const nx = ty * uz - tz * uy, ny = tz * ux - tx * uz, nz = tx * uy - ty * ux, t = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1e-9, f = 9 * k;
      area[k] = Math.sqrt(nx * nx + ny * ny + nz * nz); nrm[3 * k] = nx; nrm[3 * k + 1] = ny; nrm[3 * k + 2] = nz; F[f] = tx / t; F[f + 1] = ty / t; F[f + 2] = tz / t;
    }
    if (G) for (let k = 0; k < N; k++) { const n = 3 * k, R = G[k], w = 0.15 * A0[k]; for (let d = 0; d < 3; d++) nrm[n + d] += w * (R[d][0] * out0[n] + R[d][1] * out0[n + 1] + R[d][2] * out0[n + 2]); }
    for (let pass = 0; pass < EVEN; pass++) { nr2.set(nrm); for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) for (let d = 0; d < 3; d++) { let s = 0; for (let m = -1; m <= 1; m++) for (let n = -1; n <= 1; n++) s += (m ? 1 : 2) * (n ? 1 : 2) * nr2[3 * id(clamp(i + m, 0, NT - 1), clamp(j + n, 0, NA - 1)) + d]; nrm[3 * id(i, j) + d] = s / 16; } }
    for (let k = 0; k < N; k++) {
      const f = 9 * k, tx = F[f], ty = F[f + 1], tz = F[f + 2]; let nx = nrm[3 * k], ny = nrm[3 * k + 1], nz = nrm[3 * k + 2]; const g = nx * tx + ny * ty + nz * tz; nx -= g * tx; ny -= g * ty; nz -= g * tz; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-9; nx /= l; ny /= l; nz /= l;
      F[f + 3] = nx; F[f + 4] = ny; F[f + 5] = nz; F[f + 6] = ty * nz - tz * ny; F[f + 7] = tz * nx - tx * nz; F[f + 8] = tx * ny - ty * nx;
    }
  }
  let SIGN = 1; const F0 = new Float64Array(9 * N), A0 = new Float64Array(N), out0 = new Float64Array(3 * N);
  { frames(X0, F0, A0); let s = 0; for (let k = 0; k < N; k++) s += Math.sign(V.dot([F0[9 * k + 3], F0[9 * k + 4], F0[9 * k + 5]], V.sub(at(X0, k), Q))); if (s < 0) { SIGN = -1; frames(X0, F0, A0); }
    for (let k = 0; k < N; k++) for (let d = 0; d < 3; d++) out0[3 * k + d] = F0[9 * k + 3 + d]; frames(X0, F0, A0, Array(N).fill([[1, 0, 0], [0, 1, 0], [0, 0, 1]])); }
  // the surface's bend at rest along a fiber and across the fibers
  const S0 = Float64Array.from({ length: N }, (_, k) => { const i = Math.floor(k / NA), j = k % NA; return V.len(V.sub(at(X0, id(Math.min(NT - 1, i + 1), j)), at(X0, id(Math.max(0, i - 1), j)))); }), Dt = new Float64Array(3 * N), Da = new Float64Array(3 * N), second = (X, k, step) => [0, 1, 2].map((d) => 2 * X[3 * k + d] - X[3 * (k - step) + d] - X[3 * (k + step) + d]);
  for (let i = 1; i < NT - 1; i++) for (let j = 0; j < NA; j++) { const k = id(i, j); put(Dt, k, second(X0, k, NA)); put(Da, k, j === 0 ? V.sub(at(X0, k), at(X0, k + 1)) : j === NA - 1 ? V.sub(at(X0, k), at(X0, k - 1)) : second(X0, k, 1)); }

  // ---- where a point of a mesh is on the surface ----
  // a point (t, a) between the grid's points, with weights that pass through them smoothly (Catmull-Rom)
  const cr = (f) => [((2 - f) * f - 1) * f / 2, ((3 * f - 5) * f * f + 2) / 2, ((4 - 3 * f) * f + 1) * f / 2, (f - 1) * f * f / 2];
  const spots = (t, a) => {
    const x = clamp(t) * (NT - 1), y = clamp(a) * (NA - 1), i = Math.min(NT - 2, Math.floor(x)), j = Math.min(NA - 2, Math.floor(y)), wt = cr(x - i), wa = cr(y - j), ks = [], ws = [];
    // (past an edge the grid is carried on in a straight line)
    const add = (ii, jj, w) => { if (ii < 0) { add(0, jj, 2 * w); add(1, jj, -w); return; } if (ii > NT - 1) { add(NT - 1, jj, 2 * w); add(NT - 2, jj, -w); return; } if (jj < 0) { add(ii, 0, 2 * w); add(ii, 1, -w); return; } if (jj > NA - 1) { add(ii, NA - 1, 2 * w); add(ii, NA - 2, -w); return; } const k = id(ii, jj), n = ks.indexOf(k); if (n < 0) { ks.push(k); ws.push(w); } else ws[n] += w; };
    for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) add(i - 1 + m, j - 1 + n, wt[m] * wa[n]);
    return { ks, ws, t: clamp(t), a: clamp(a) };
  };
  const pos = (X, sp) => { let x = 0, y = 0, z = 0; for (let n = 0; n < sp.ks.length; n++) { const k = 3 * sp.ks[n], w = sp.ws[n]; x += w * X[k]; y += w * X[k + 1]; z += w * X[k + 2]; } return [x, y, z]; };
  const normalAt = (sp) => { let n = [0, 0, 0]; for (let m = 0; m < sp.ks.length; m++) { const f = 9 * sp.ks[m] + 3; n = V.add(n, V.mul([F0[f], F0[f + 1], F0[f + 2]], sp.ws[m])); } return V.norm(n); };
  function locate(p) {
    let b = 1e9, ti = 0, ai = 0; for (let k = 0; k < N; k++) { const d = Math.hypot(X0[3 * k] - p[0], X0[3 * k + 1] - p[1], X0[3 * k + 2] - p[2]); if (d < b) { b = d; ti = Math.floor(k / NA) / (NT - 1); ai = (k % NA) / (NA - 1); } }
    // the nearest place, by smaller and smaller steps
    const dist = (t, a) => V.len(V.sub(pos(X0, spots(t, a)), p)); b = dist(ti, ai);
    for (let h = 0.5 / (NT - 1); h > 1e-4; h /= 2) for (let go = true, n = 0; go && n < 12; n++) { go = false; for (const [x, y] of [[h, 0], [-h, 0], [0, h], [0, -h], [h, h], [-h, -h], [h, -h], [-h, h]]) { const t = clamp(ti + x), a = clamp(ai + y), d = dist(t, a); if (d < b - 1e-9) { b = d; ti = t; ai = a; go = true; break; } } }
    const sp = spots(ti, ai), n = normalAt(sp), d = V.sub(p, pos(X0, sp)); // d: from the surface to the point, h: how much of that is out from the surface
    // past: how far the point is past the end of its fiber, on the bone
    const e = ti === 0 ? -1 : ti === 1 ? 1 : 0, k0 = 9 * id(ti === 1 ? NT - 1 : 0, Math.round(ai * (NA - 1))), f = [F0[k0], F0[k0 + 1], F0[k0 + 2]], g = e ? e * V.dot(d, f) : 0, past = g > 0 ? V.mul(f, e * g) : null;
    return { ...sp, n, d: past ? V.sub(d, past) : d, past, h: V.dot(n, d) };
  }
  const meshes = new Map([P, M, A].map((b) => [b.id, b.rest.map(locate)]));
  // how far the under side of the muscle is from the surface at each point of the grid
  const under = new Float64Array(N); {
    const w = new Float64Array(N); for (const m of meshes.values()) for (const q of m) if (q.h < 0) for (let n = 0; n < q.ks.length; n++) if (q.ws[n] > 0.05) { under[q.ks[n]] -= q.ws[n] * q.h; w[q.ks[n]] += q.ws[n]; }
    for (let k = 0; k < N; k++) under[k] = w[k] > 0 ? under[k] / w[k] : 0;
  }

  const FAR = (t) => (170 - 90 * sstep(0.35, 0.7, t)) * Math.PI / 180;      // how far the net's own turn is let go from the one the arm's turn gives, at t along the fiber
  // (and turned right round, the net does not say which way round it went, so there its turn does not count)
  const held = (a, far) => far * Math.tanh(a / far) * (1 - sstep(1.9, 3.1, a));
  // ---- the net at a pose ----
  // bone: where each bone carries a point. touch(x, n, h, k): how far grid point k, at x, has to move the way n for the
  // muscle's under side, h mm below it, to lie on what is under it (0 or less: nothing in its way).
  const WA = 3, SOFT = 1.5, STEPS = 16, B = NA, W = 2 * NA + 1;
  const fromClav = (a) => sstep(AM - 0.04, AM + 0.12, a);
  function net(bone, touch, steps = STEPS) {
    const X = new Float64Array(3 * N), F = new Float64Array(9 * N), area = new Float64Array(N), thick = new Float64Array(N).fill(1), lam = new Float64Array(N), out = new Float64Array(3 * N);
    const own = (p, a) => { const w = fromClav(a), s = bone.scapula(p); return w > 0 ? V.add(V.mul(s, 1 - w), V.mul(bone.clavicle(p), w)) : s; };
    // How much of the arm bone's turn each point has taken up: none where the fiber starts, all of it where it ends. The
    // turn is a swing of the arm bone's length and a turn about that length, each shared out along the fiber. So every
    // point starts as far from the ball's middle as it is at rest, and G turns the resting bend of the net the same way.
    const G = [], C = bone.humerus(HC), chord = [];
    for (let j = 0; j < NA; j++) { const a = j / (NA - 1); chord.push(clamp(V.len(V.sub(bone.humerus(at(X0, id(NT - 1, j))), own(at(X0, id(0, j)), a))) / V.len(V.sub(at(X0, id(NT - 1, j)), at(X0, id(0, j)))), 0.3, 1.15)); }
    for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) {
      const k = id(i, j), p = at(X0, k), t = i / (NT - 1), a = j / (NA - 1); G.push(bone.share(sstep(0, 1, t), fromClav(a)));
      put(X, k, i === 0 ? own(p, a) : i === NT - 1 ? bone.humerus(p) : V.add(V.add(C, mul(G[k], V.sub(p, HC))), V.mul(V.sub(own(HC, a), C), 1 - t)));
    }
    const bend = new Float64Array(3 * N);
    for (let i = 1; i < NT - 1; i++) for (let j = 0; j < NA; j++) { const k = id(i, j); put(bend, k, mul(G[k], V.add(V.mul(at(Dt, k), chord[j]), V.mul(at(Da, k), WA)))); }
    const M0 = new Float64Array(N * W), b = new Float64Array(3 * N);
    for (let it = 0; it < steps; it++) {
      frames(X, F, area, G);
      // The muscle keeps its volume: thicker where the net covers less than at rest. (Near the arm bone it is a cord and
      // not a sheet, as thick as it is wide, and there it grows both ways as it shortens.)
      for (let k = 0; k < N; k++) { const i = Math.floor(k / NA), t = i / (NT - 1), w = sstep(0.5, 0.8, t), u = 3 * (Math.min(NT - 1, i + 1) * NA + k % NA), d = 3 * (Math.max(0, i - 1) * NA + k % NA);
        const sheet = clamp(A0[k] / Math.max(area[k], 1e-6), 0.55, 2.8), cord = w > 0 ? clamp(Math.sqrt(S0[k] / Math.max(1e-6, Math.hypot(X[u] - X[d], X[u + 1] - X[d + 1], X[u + 2] - X[d + 2]))), 0.7, 1.6) : 1; lam[k] = sheet + (cord - sheet) * w; }
      // (which way is out: the net's own, held back where it is far from the way the arm's turn gives)
      for (let k = 0; k < N; k++) { const f = 9 * k + 3, g = mul(G[k], [F0[f], F0[f + 1], F0[f + 2]]), n = [F[f], F[f + 1], F[f + 2]], a = Math.acos(clamp(V.dot(g, n), -1, 1)); if (a < 0.2) { put(out, k, n); continue; }
        const b = held(a, FAR(Math.floor(k / NA) / (NT - 1))), q = V.sub(n, V.mul(g, V.dot(g, n))), l = V.len(q); put(out, k, l < 1e-6 ? g : V.add(V.mul(g, Math.cos(b)), V.mul(q, Math.sin(b) / l))); }
      for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) { let s = 0, w = 0; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= NT || jj >= NA) continue; const g = (di ? 1 : 2) * (dj ? 1 : 2); s += g * lam[id(ii, jj)]; w += g; } thick[id(i, j)] = s / w; }
      M0.fill(0); b.fill(0);
      for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) {
        const k = id(i, j), row = k * W + B;
        if (i === 0 || i === NT - 1) { M0[row] = 1; b[3 * k] = X[3 * k]; b[3 * k + 1] = X[3 * k + 1]; b[3 * k + 2] = X[3 * k + 2]; continue; }
        // pulled along the fiber from both sides and held to the fibers beside it, with the bend the net has at rest
        const f = 9 * k; M0[row] += 2; M0[row - NA] -= 1; M0[row + NA] -= 1; if (j > 0) { M0[row] += WA; M0[row - 1] -= WA; } if (j < NA - 1) { M0[row] += WA; M0[row + 1] -= WA; }
        for (let d = 0; d < 3; d++) b[3 * k + d] = bend[3 * k + d];
        // what is under it holds it up
        const n = at(out, k), e = touch(at(X, k), n, under[k] * thick[k] + SOFT, k);
        if (e > 0) { const w = 1.5 * Math.min(1, e / SOFT); M0[row] += w; for (let d = 0; d < 3; d++) b[3 * k + d] += w * (X[3 * k + d] + n[d] * e); }
      }
      // solve (elimination within the band; the matrix is dominated by its diagonal)
      for (let k = 0; k < N; k++) { const piv = M0[k * W + B]; for (let m = 1; m <= B && k + m < N; m++) { const r = (k + m) * W + B - m, g = M0[r]; if (g === 0) continue; const e = g / piv; for (let c = 1; c <= B; c++) M0[r + c] -= e * M0[k * W + B + c]; b[3 * (k + m)] -= e * b[3 * k]; b[3 * (k + m) + 1] -= e * b[3 * k + 1]; b[3 * (k + m) + 2] -= e * b[3 * k + 2]; } }
      const om = 0.75;
      for (let k = N - 1; k >= 0; k--) { for (let d = 0; d < 3; d++) { let s = b[3 * k + d]; for (let c = 1; c <= B && k + c < N; c++) s -= M0[k * W + B + c] * b[3 * (k + c) + d]; b[3 * k + d] = s / M0[k * W + B]; } }
      let most = 0; for (let k = 0; k < 3 * N; k++) { const e = om * (b[k] - X[k]); X[k] += e; most = Math.max(most, Math.abs(e)); }
      if (most < 0.02) break;
    }
    frames(X, F, area, G);
    return { X, F, G, thick, area };
  }
  // How the net has turned at each of its points since rest, as quaternions: as the bone at the fiber's two ends, and
  // evened out over the points round it, so that a thick part's outer corners fan out smoothly.
  function turns(g, bone) {
    const q = new Float64Array(4 * N), h = new Float64Array(4 * N); let last = [0, 0, 0, 1], first = last;      // (a turn has two quaternions: each point takes the one nearer its neighbor's)
    for (let i = 0; i < NT; i++) for (let j = 0; j < NA; j++) {
      const k = id(i, j), t = i / (NT - 1), f = 9 * id(Math.max(2, i), j), c = fromClav(j / (NA - 1)), R = [0, 1, 2].map((r) => [0, 1, 2].map((s) => g.F[f + r] * F0[f + s] + g.F[f + 3 + r] * F0[f + 3 + s] + g.F[f + 6 + r] * F0[f + 6 + s]));
      const near = (p, o) => (dot4(p, o) < 0 ? p.map((x) => -x) : p), ref = near(quat(g.G[k]), j ? last : first), m = near(quat(R), ref), w = sstep(0.7, 1, t), e = w > 0 ? near(quat(bone.share(1, c)), ref) : ref; last = ref; if (!j) first = ref;
      // (a turn far from the one shared out along the fiber is held back: there the net is too narrow to show which way it faces)
      const off = 2 * Math.acos(Math.min(1, dot4(m, ref))), hold = off > 1e-6 ? held(off, FAR(t)) / off : 1; for (let d = 0; d < 4; d++) m[d] = ref[d] * (1 - hold) + m[d] * hold;
      for (let d = 0; d < 4; d++) q[4 * k + d] = (1 - w) * m[d] + w * e[d];
    }
    for (let pass = 0; pass < 5; pass++) { h.set(q); for (let i = 1; i < NT - 1; i++) for (let j = 0; j < NA; j++) for (let d = 0; d < 4; d++) { let s = 0; for (let m = -1; m <= 1; m++) for (let n = -1; n <= 1; n++) s += (m ? 1 : 2) * (n ? 1 : 2) * h[4 * id(i + m, clamp(j + n, 0, NA - 1)) + d]; q[4 * id(i, j) + d] = s / 16; } }
    return q;
  }
  // a mesh of one of the three parts, carried by the net: its corners (pos) and the place on the net
  // under each (mid)
  function carry(b, g, bone) {
    const out = new Float32Array(3 * b.rest.length), mid = new Float32Array(3 * b.rest.length), m = meshes.get(b.id), Qs = (g.turns ||= turns(g, bone));
    for (let n = 0; n < m.length; n++) {
      const q = m[n], c = pos(g.X, q), r = [0, 0, 0, 0]; let k = 0; for (let i = 0; i < q.ks.length; i++) { k += q.ws[i] * g.thick[q.ks[i]]; for (let d = 0; d < 4; d++) r[d] += q.ws[i] * Qs[4 * q.ks[i] + d]; }
      let p = V.add(c, spin(r, V.add(q.d, V.mul(q.n, q.h * (k - 1))))); if (q.past) p = V.add(p, mul(bone.share(q.t, fromClav(q.a)), q.past));
      put(out, n, p); put(mid, n, c);
    }
    return { pos: out, mid };
  }
  // The three meshes at a pose. (A thick sheet bent outward has more room outside its middle than inside, which the
  // net's own area does not show. So each part's volume is worked out once it is drawn, and it is drawn again thinner
  // or thicker by what is left over, evenly from the middle of one part to the middle of the next.)
  const parts = [P, M, A].map((b, n) => ({ b, a: [AP / 2, (AP + AM) / 2, (AM + 1) / 2][n], v0: volume(b.rest.flat(), b.mesh.idx) }));
  function draw(bone, touch) {
    const g = net(bone, touch), off = parts.map((p) => clamp(p.v0 / volume(carry(p.b, g, bone).pos, p.b.mesh.idx), 0.7, 1.3));
    for (let k = 0; k < N; k++) { const a = (k % NA) / (NA - 1), n = a < parts[1].a ? 0 : 1; g.thick[k] *= off[n] + (off[n + 1] - off[n]) * clamp((a - parts[n].a) / (parts[n + 1].a - parts[n].a)); }
    return { g, pos: new Map(parts.map((p) => [p.b.id, carry(p.b, g, bone)])) };
  }
  return { X0, NA, NT, SOFT, id, at, draw, meshes, under, F0 };
}
