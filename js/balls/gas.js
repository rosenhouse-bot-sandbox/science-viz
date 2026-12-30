// Floating balls: single molecules just under the lower ball, from a view a few centimeters high down to one a few nanometers high.
// The dots are molecules picked out at random, never drawn denser than the real thing. They come in sets. Each set fills a box twice as big as the view that brings it in, so its edge
// is never on the screen, and the next set, half the size, comes in as the view closes in. The last set has every molecule there is.
//
// Places are measured from the lowest point of the ball: x and z along the skin, d away from it. The air comes up toward the ball
// and turns aside (Homann 1936, flow against a wall with friction). On top of that each molecule goes its own way: in straight
// flights between hits when the view is small, and as the sum of a great many flights when it is not.
import * as M from './model.js?v=1cb521c4';
const { clamp, smooth } = M, { KB, KELVIN, NU, FREE, FAST, WIDE, NUMBER } = M;
export const HEAT = Math.sqrt(KB * KELVIN / M.AIR_MASS);   // the spread of a molecule's speed along one direction, m/s
const RATE = FAST / FREE, QUICK = 6 * HEAT, TRY = RATE * QUICK / (Math.SQRT2 * FAST), WANDER = 0.6 * FREE * FAST;      // hits a second for one molecule; two molecules hardly ever pass each other faster than this; how fast molecules spread out, m^2/s
const VIEW0 = 0.036, STEP = 2;                             // about how high the view is that brings in the first set, and from one set to the next

// ---- the flow against the wall. phi(n) and its slope, by steps from the wall out: phi''' + 2 phi phi'' - phi'^2 + 1 = 0
const FN = 801, FD = 0.01, PHI = new Float64Array(FN), SLOPE = new Float64Array(FN);
{ let y = [0, 0, 1.311938]; const f = ([a, b, c]) => [b, c, b * b - 1 - 2 * a * c]; for (let i = 0; i < FN; i++) { PHI[i] = y[0]; SLOPE[i] = Math.min(1, y[1]); for (let k = 0; k < 2; k++) { const h = FD / 2, k1 = f(y), k2 = f(y.map((v, j) => v + h / 2 * k1[j])), k3 = f(y.map((v, j) => v + h / 2 * k2[j])), k4 = f(y.map((v, j) => v + h * k3[j])); y = y.map((v, j) => v + h / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])); } if (y[1] > 1 || y[2] < 0) y = [y[0], 1, 0]; } }
const look = (T, n, end) => { if (n >= (FN - 1) * FD) return end(n); const i = n / FD, a = i | 0; return T[a] + (T[a + 1] - T[a]) * (i - a); };
const TAIL = PHI[FN - 1] - (FN - 1) * FD;
export const along = (n) => look(SLOPE, n, () => 1), toward = (n) => look(PHI, n, (v) => v + TAIL);
// How the air moves under the ball: a is how fast it spreads (1/s), and e the way from the lowest point to the middle of the stream.
export const under = (Uc, e) => { const a = 1.5 * Uc / M.R; return { a, e, thin: Math.sqrt(NU / a) }; };
export function drift(W, x, d, z, out) { const n = d / W.thin, s = W.a * along(n); out[0] = s * (x - W.e[0]); out[1] = -2 * W.a * W.thin * toward(n); out[2] = s * (z - W.e[1]); return out; }

// ---- the sets
const kindOf = (u) => (u < 0.7808 ? 0 : u < 0.9903 ? 1 : 2);      // nitrogen, oxygen, argon
// last: the height of the closest view, in meters
export function gas(seed, last) {
  const rnd = M.randomness(seed), sets = new Map(), END = Math.round(Math.log2(VIEW0 / (2 * last))), G = { sets, hits: 0, last, END }, start = (k) => 2 * last * STEP ** (END - k);
  // numbers spread as a bell curve, drawn from a list, because the logarithms and cosines behind them take most of the time
  const BELL = Float64Array.from({ length: 8192 }, () => rnd.normal()); { let m = 0, w = 0; for (const x of BELL) m += x / 8192; for (const x of BELL) w += (x - m) ** 2 / 8192; for (let i = 0; i < 8192; i++) BELL[i] = (BELL[i] - m) / Math.sqrt(w); } const bell = () => BELL[(rnd() * 8192) | 0];
  G.first = start(0); G.strength = (k, h) => { const x = Math.log2(start(k) / h); return smooth(0, 1, x) * (1 - smooth(3.2, 4.2, x)); };
  // One set. view is what the picture shows: { w, h } in meters, and top, the part of its height that is above the ball's lowest point. many: how many dots it should show.
  function make(k, view, many) {
    const h = start(k), g = h / view.h, X = view.w / 2 * g * 1.16, Z = 0.36 * h, D = view.h * (1 - view.top) * g * 1.16 + 0.02 * h; let real = Math.round(NUMBER * 4 * X * Z * D), n = Math.min(3600, Math.round(many * 2 * X * D / (view.w * view.h * (1 - view.top) * (g / STEP) ** 2)));
    for (const s of sets.values()) for (let i = 0; i < s.n; i++) if (Math.abs(s.p[3 * i]) < X && Math.abs(s.p[3 * i + 2]) < Z && s.p[3 * i + 1] < D) real--;      // those already there count too
    const all = k === END || n >= real; n = Math.max(1, all ? real : n); const s = { k, h, X, Z, D, n, all, p: new Float64Array(3 * n), q: new Float64Array(3 * n), v: new Float64Array(3 * n), kind: new Uint8Array(n) };
    for (let i = 0; i < n; i++) { s.p[3 * i] = (2 * rnd() - 1) * X; s.p[3 * i + 1] = rnd() * D; s.p[3 * i + 2] = (2 * rnd() - 1) * Z; s.kind[i] = kindOf(rnd()); for (let c = 0; c < 3; c++) s.v[3 * i + c] = bell() * HEAT; }
    s.q.set(s.p); s.fresh = true; return s;
  }
  // The sets that a view of this height needs. New ones start filled with air at rest in its own statistics, as if they had always run.
  G.fit = (view, many) => { for (const [k] of sets) if (G.strength(k, view.h) <= 0) sets.delete(k); for (let k = 0; k <= END; k++) { if (G.strength(k, view.h) > 0 && !sets.has(k)) sets.set(k, make(k, view, many)); if (sets.get(k)?.all) break; } return sets; };
  G.clear = () => sets.clear();
  // A set that has not run yet gets the place where each molecule was blur seconds ago, so that it shows the same streaks as the others. tail: how much of the way from q to p is drawn.
  const way = [0, 0, 0]; G.behind = (blur, W, tail) => {
    for (const s of sets.values()) { if (!s.fresh) continue; s.fresh = false; const flies = blur * RATE < 1, wide = Math.sqrt(2 * WANDER * blur);
      for (let i = 0; i < 3 * s.n; i += 3) { drift(W, s.p[i], s.p[i + 1], s.p[i + 2], way); for (let c = 0; c < 3; c++) s.q[i + c] = s.p[i + c] - (way[c] * blur + (flies ? s.v[i + c] * blur : bell() * wide)) / tail; s.q[i + 1] = Math.max(0, s.q[i + 1]); } }
  };
  function off(s, i, out) {      // it leaves the wall in a new direction, as warm as the wall
    const f = Math.sqrt(-2 * Math.log(1 - rnd())) * HEAT; s.v[i] = bell() * HEAT; s.v[i + 1] = f; s.v[i + 2] = bell() * HEAT; s.p[i + 1] = out;
  }
  // Another molecule comes by, picked at random. The faster the two pass each other, the likelier they hit; and hard balls come off a hit in any direction.
  function meetOne(v, i) {
    const a = bell() * HEAT, b = bell() * HEAT, c = bell() * HEAT, w = Math.hypot(v[i] - a, v[i + 1] - b, v[i + 2] - c); if (rnd() * QUICK > w) return;
    const u = 2 * rnd() - 1, t = 2 * Math.PI * rnd(), r = Math.sqrt(1 - u * u) * w / 2; v[i] = (v[i] + a) / 2 + r * Math.cos(t); v[i + 1] = (v[i + 1] + b) / 2 + u * w / 2; v[i + 2] = (v[i + 2] + c) / 2 + r * Math.sin(t);
  }
  // Lets dt real seconds pass in air that flows as W says.
  G.run = (dt, W) => {
    if (!(dt > 0)) return; const free = dt * RATE < 3, wide = Math.sqrt(2 * WANDER * dt); let end = null;
    for (const s of sets.values()) {
      const { p, q, v, n, X, Z, D } = s; q.set(p); if (s.all) end = s;
      for (let i = 0; i < 3 * n; i += 3) {
        // carried by the air
        const m = p[i + 1] / W.thin, al = W.a * along(m) * dt; let x = p[i] + al * p[i] - al * W.e[0], z = p[i + 2] + al * p[i + 2] - al * W.e[1], d = p[i + 1] * Math.exp(-2 * W.a * W.thin * toward(m) * dt / Math.max(p[i + 1], 1e-15)); let moved = false;
        if (x > X || x < -X || z > Z || z < -Z) {      // out at a side: the air that takes its place comes in from below, or, where the stream only blows across, from the other side
          if (rnd() < 2 / (2 + Math.hypot(W.e[0], W.e[1]) / X)) { x = (2 * rnd() - 1) * X; z = (2 * rnd() - 1) * Z; d = D * (1 - rnd() * Math.min(0.5, 2 * W.a * dt)); } else { x = x > X ? x - 2 * X : x < -X ? x + 2 * X : x; z = z > Z ? z - 2 * Z : z < -Z ? z + 2 * Z : z; } moved = true;
        }
        // and its own motion
        if (!free) { x += bell() * wide; z += bell() * wide; d = Math.abs(d + bell() * wide); p[i] = x; p[i + 1] = d; p[i + 2] = z; }
        else {
          p[i] = x; p[i + 1] = d; p[i + 2] = z; let left = dt;
          for (let g = 0; g < 120 && left > 0; g++) {
            const t = s.all || end && Math.abs(p[i]) < end.X && Math.abs(p[i + 2]) < end.Z && p[i + 1] < end.D ? left : Math.min(left, -Math.log(1 - rnd()) / TRY), t2 = v[i + 1] < 0 ? Math.min(t, p[i + 1] / -v[i + 1]) : t; left -= t2; p[i] += v[i] * t2; p[i + 1] += v[i + 1] * t2; p[i + 2] += v[i + 2] * t2;
            if (t2 < t) { off(s, i, 1e-15); G.hits++; } else if (left > 0) meetOne(v, i);
          }
        }
        if (p[i] > X) { p[i] -= 2 * X; moved = true; } else if (p[i] < -X) { p[i] += 2 * X; moved = true; } if (p[i + 2] > Z) { p[i + 2] -= 2 * Z; moved = true; } else if (p[i + 2] < -Z) { p[i + 2] += 2 * Z; moved = true; }
        if (p[i + 1] > D) { p[i + 1] = 2 * D - p[i + 1]; if (p[i + 1] < 0) p[i + 1] = D * rnd(); v[i + 1] = -v[i + 1]; }
        if (moved) { q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2]; }
      }
    }
    if (end && free) meet(end);
  };
  // Where every molecule is there, they hit each other.
  const near = []; function meet(end) {
    near.length = 0; for (const s of sets.values()) for (let i = 0; i < 3 * s.n; i += 3) if (s === end || Math.abs(s.p[i]) < end.X && Math.abs(s.p[i + 2]) < end.Z && s.p[i + 1] < end.D) near.push([s, i, s.p[i]]);
    near.sort((a, b) => a[2] - b[2]);
    for (let a = 0; a < near.length; a++) for (let b = a + 1; b < near.length && near[b][2] - near[a][2] < WIDE; b++) {
      const [s, i] = near[a], [r, j] = near[b], x = r.p[j] - s.p[i], y = r.p[j + 1] - s.p[i + 1], z = r.p[j + 2] - s.p[i + 2], l2 = x * x + y * y + z * z; if (l2 >= WIDE * WIDE || l2 === 0) continue;
      const l = Math.sqrt(l2), nx = x / l, ny = y / l, nz = z / l, c = (r.v[j] - s.v[i]) * nx + (r.v[j + 1] - s.v[i + 1]) * ny + (r.v[j + 2] - s.v[i + 2]) * nz; if (c >= 0) continue;
      s.v[i] += c * nx; s.v[i + 1] += c * ny; s.v[i + 2] += c * nz; r.v[j] -= c * nx; r.v[j + 1] -= c * ny; r.v[j + 2] -= c * nz;
    }
  }
  return G;
}
export { clamp };
