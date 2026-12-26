// Plasma globe: where the streamers run, and how they move, in real time. Each is a chain of points from the ball to the glass.
//  - It warms the gas it runs through, and the warm gas rises at about 1 cm/s and carries it up (the report, section 10b).
//  - It leaves the ball at a right angle, because the electric field does.
//  - It pulls itself straighter, since a shorter way is easier for the current, and streamers keep apart.
//  - Most begin low on the ball and end near the top. A new one takes the emptiest place.
//  - A finger on the glass takes charge more easily than the air does, so the nearest streamer goes to it and carries more current.
// The gas's slow swirling is made up. The sums run in fixed steps, so the same start gives the same run.
import { R_GLASS as RG, R_BALL as RB, GAP, clamp, mix, smooth, tipSpeed, LAUNCH } from './model.js?v=c81e4d9c';

export const N = 26, FORK = 12, COUNT = 9, WITH_FINGER = 6, RISE = 1.5;      // points in a streamer and in its fork; streamers at once; the pull upward, cm/s
const STEP = 1 / 60, TAU = 2 * Math.PI, NECK = Math.cos(0.72);                // NECK: no streamer ends on the neck of the globe, this close to straight down
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function globe(seed = 5) {
  let s = seed >>> 0 || 1; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const waves = Array.from({ length: 7 }, () => { const k = unit([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), q = 0.55 + 0.75 * rnd(), a = unit([k[1] * (rnd() - 0.3) - k[2] * rnd(), k[2] * rnd() - k[0] * (rnd() - 0.4), k[0] * rnd() - k[1] * rnd()]); return { k: k.map((v) => v * q), a, w: (rnd() - 0.5) * 1.6, p: rnd() * TAU }; });
  const S = { list: [], t: 0, id: 0, finger: { on: false, dir: [0.6, 0.25, 0.76], put: 0 } }; let left = 0;

  // the gas: a slow swirl, up the middle and down along the glass, with smaller stirrings in it
  const flow = (p, t, o) => {
    const q = (p[0] * p[0] + p[2] * p[2]) / (RG * RG), y = p[1] / RG; o[0] = 0.5 * p[0] / RG * y; o[1] = 0.5 * (1 - 2 * q - y * y); o[2] = 0.5 * p[2] / RG * y;
    for (const w of waves) { const c = 0.55 * Math.sin(w.k[0] * p[0] + w.k[1] * p[1] + w.k[2] * p[2] + w.w * t + w.p); o[0] += c * w.a[0]; o[1] += c * w.a[1]; o[2] += c * w.a[2]; }
    return o;
  };
  const chain = (a, b, n) => Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return [0, 1, 2].map((c) => mix(a[c], b[c], u)); });
  function born(dir, foot, at = 0) {
    const f = { id: ++S.id, age: at, dying: 0, p: chain(foot.map((v) => v * RB), dir.map((v) => v * RG), N), fork: null, forkAt: 0, forkIn: 1.5 + 5 * rnd(), power: 0, held: false, long: GAP, life: 9 + 6 * rnd() }; S.list.push(f); return f;
  }
  // the emptiest place on the glass, more often low than high
  function place() {
    let best = null, most = -9;
    for (let i = 0; i < 40; i++) { const y = 1 - 2 * rnd(), a = TAU * rnd(), r = Math.sqrt(1 - y * y), d = [r * Math.cos(a), y, r * Math.sin(a)]; if (d[1] < -NECK + 0.05 || d[1] > 0.8) continue; let gap = 3; for (const f of S.list) if (!f.dying) gap = Math.min(gap, Math.acos(clamp(dot(d, unit(f.p[N - 1])), -1, 1))); const v = gap - 0.45 * d[1]; if (v > most) { most = v; best = d; } }
    return best || [1, 0, 0];
  }
  const footOf = (d) => { const f = unit([d[0], Math.max(d[1], -0.62), d[2]]); return f[1] < -0.75 ? unit([d[0], -0.6, d[2]]) : f; };      // the stem is under the ball

  const v = [0, 0, 0], next = Array.from({ length: Math.max(N, FORK) }, () => [0, 0, 0]);
  function moveChain(p, n, f, dt, root) {
    const pull = 0.276;      // more than half would make the points swing from side to side, step by step
    for (let i = 0; i < n; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], T = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), r = len(p[i]); flow(p[i], S.t, v);
      v[1] += RISE * smooth(0, 0.4, f.age + 0.1);
      if (i > 0 && i < n - 1) { const al = dot(v, T); for (let c = 0; c < 3; c++) v[c] += -al * T[c] + pull * (a[c] + b[c] - 2 * p[i][c]) / dt; }      // gas moving along a streamer does not move it; the streamer pulls itself straight
      if (i === 0 && !root) { const d = p[0].map((q) => q / r), al = dot(v, d); for (let c = 0; c < 3; c++) v[c] = 0.24 * (v[c] - al * d[c]); }
      if (i === n - 1) { const d = p[i].map((q) => q / r), al = dot(v, d); for (let c = 0; c < 3; c++) v[c] = 0.85 * (v[c] - al * d[c]); }
      for (let c = 0; c < 3; c++) next[i][c] = p[i][c] + v[c] * dt;
    }
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) p[i][c] = next[i][c];
    if (f.held) { for (let i = 1; i < n - 1; i++) for (let c = 0; c < 3; c++) next[i][c] = p[i][c] + 0.30 * (p[i - 1][c] + p[i + 1][c] - 2 * p[i][c]); for (let i = 1; i < n - 1; i++) for (let c = 0; c < 3; c++) p[i][c] = next[i][c]; }      // more current pulls straighter
    for (let turn = 0; turn < 2; turn++) for (let i = 1; i < n - 1; i++) {      // a sharp bend is the first thing to straighten: there the current has a much shorter way
      const a = p[i - 1], b = p[i + 1], q = p[i], d = [(a[0] + b[0]) / 2 - q[0], (a[1] + b[1]) / 2 - q[1], (a[2] + b[2]) / 2 - q[2]], l = len(d), most = 0.075 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (l > most) for (let c = 0; c < 3; c++) q[c] += d[c] * 0.5 * (1 - most / l);
    }
  }
  const onto = (p, r) => { const l = len(p) || 1; for (let c = 0; c < 3; c++) p[c] *= r / l; };
  function even(p, n) {      // the points stay evenly spaced along the streamer
    const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); const all = L[n - 1]; let k = 1;
    for (let i = 1; i < n - 1; i++) { const want = all * i / (n - 1); while (k < n - 1 && L[k] < want) k++; const t = (want - L[k - 1]) / (L[k] - L[k - 1] || 1); for (let c = 0; c < 3; c++) next[i][c] = mix(p[k - 1][c], p[k][c], t); }
    for (let i = 1; i < n - 1; i++) for (let c = 0; c < 3; c++) p[i][c] = next[i][c]; return all;
  }
  function apart(dt) {      // streamers keep apart, on the glass and on the ball
    for (const f of S.list) for (const g of S.list) {
      if (f === g || f.dying || g.dying) continue;
      for (const [i, reach, k] of [[N - 1, 4.2, 1.7], [0, 1.5, 0.9], [N >> 1, 2.0, 0.8]]) { if (f.held && i === N - 1) continue; const a = f.p[i], b = g.p[i], d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = len(d) || 1e-3; if (l < reach) { const w = k * (1 - l / reach) * dt / l; for (let c = 0; c < 3; c++) a[c] += d[c] * w; } }
    }
  }
  function step() {
    const dt = STEP, F = S.finger; S.t += dt; if (F.on) F.put += dt; else F.put = 0;
    // the finger: the nearest streamer goes to it. If none is near, a new one strikes.
    let held = S.list.find((f) => f.held && !f.dying);
    if (F.on && !held) {
      let near = 9; for (const f of S.list) if (!f.dying) { const a = Math.acos(clamp(dot(unit(f.p[N - 1]), F.dir), -1, 1)); if (a < near) { near = a; held = f; } }
      if (!held || near > 1.0) { if (held && S.list.length >= COUNT) held.dying = 1e-6; held = born(F.dir, footOf(F.dir)); }
      held.held = true;
    }
    if (held && (held.long > 1.65 * GAP || (held.age > 0.1 && dot(unit(held.p[0]), F.dir) < 0.25))) { held.dying = 1e-6; held = born(F.dir, footOf(F.dir)); held.held = true; }      // drawn out too long, it goes out, and a new one takes the short way
    if (!F.on && held) { held.held = false; held.life = Math.max(held.life, held.age + 3); held = null; }
    moveAll(dt); apart(dt);
    for (const f of S.list) {
      let p = f.p;
      if (f.held) {      // its end slides over the glass to the finger, quickly
        const d = unit(p[N - 1]), a = Math.acos(clamp(dot(d, F.dir), -1, 1)), go = a < 0.004 ? 1 : Math.min(1, (6 + 9 / Math.max(0.2, a)) * dt); const q = unit([0, 1, 2].map((c) => mix(d[c], F.dir[c], go))); for (let c = 0; c < 3; c++) { const m = q[c] * RG - p[N - 1][c]; for (let i = N >> 1; i < N; i++) { const w = (i - (N >> 1)) / (N - 1 - (N >> 1)); p[i][c] += m * w * w; } }
      }
      if (f.held) for (let c = 0; c < 3; c++) p[0][c] += (F.dir[c] * RB - p[0][c]) * Math.min(1, 1.6 * dt);      // the foot comes after the finger, slowly
      onto(p[0], RB); onto(p[N - 1], RG); if (p[0][1] < -0.8 * RB) { p[0][1] = -0.8 * RB; onto(p[0], RB); }
      const out = p[0].map((q) => q / RB), gap = GAP / (N - 1); for (let i = 1; i < 5; i++) for (let c = 0; c < 3; c++) p[i][c] = mix(p[i][c], p[0][c] + out[c] * gap * i, 0.70 / i);
      for (let i = 1; i < N - 1; i++) { const r = len(p[i]), lo = RB + 0.10, hi = RG - 0.12; if (r < lo) onto(p[i], lo); if (r > hi) onto(p[i], hi); const q = Math.hypot(p[i][0], p[i][2]); if (p[i][1] < 0 && q < 0.75) { p[i][0] *= 0.75 / (q || 1); p[i][2] *= 0.75 / (q || 1); } }      // never through the ball, the glass or the stem
      { let i = N >> 1; while (i < N - 2 && len(p[i]) < RG - 0.22) i++; if (i < N - 2 && !f.held) { const e = mix(N - 1, i, 0.2), q = chain(p[i], p[i], N); for (let k = 0; k < N; k++) { const x = k / (N - 1) * e, a = Math.min(N - 2, Math.floor(x)); for (let c = 0; c < 3; c++) q[k][c] = mix(p[a][c], p[a + 1][c], x - a); } onto(q[N - 1], RG); f.p = q; if (f.fork) f.forkEnd = f.forkEnd || 1e-6; } }      // where it comes against the glass it ends: the part beyond that shrinks away in a few hundredths of a second
      p = f.p; f.long = even(p, N); f.age += dt; if (f.dying) f.dying += dt;
      // a fork near the outer end, for a while
      f.forkIn -= dt; if (!f.fork && f.forkIn < 0 && !f.held && !f.dying && f.age > 1) { f.forkAt = 11 + Math.floor(rnd() * 6); const e = unit(p[N - 1]), side = unit([rnd() - 0.5, -0.9, rnd() - 0.5]), d = unit([0, 1, 2].map((c) => e[c] + 0.34 * side[c])); f.fork = chain(p[f.forkAt], d.map((q) => q * RG), FORK); f.forkAge = 0; f.forkLife = 2 + 4 * rnd(); }
      if (f.fork) {
        const k = f.fork; f.forkAge += dt; for (let c = 0; c < 3; c++) k[0][c] = p[f.forkAt][c]; onto(k[FORK - 1], RG); for (let i = 1; i < FORK - 1; i++) { const r = len(k[i]); if (r > RG - 0.12) onto(k[i], RG - 0.12); if (r < RB + 0.3) onto(k[i], RB + 0.3); } even(k, FORK);
        const e = unit(k[FORK - 1]); if (f.forkAge > f.forkLife || f.held || f.dying || dot(e, unit(p[N - 1])) > 0.995 || e[1] < -NECK || f.forkEnd) f.forkEnd = (f.forkEnd || 0) + dt; if (f.forkEnd > 0.05) { f.fork = null; f.forkEnd = 0; f.forkIn = 1 + 5 * rnd(); }
      }
      // it ends when it has risen to the top, or has grown so long that a shorter way is easier
      const e = unit(p[N - 1]); if (!f.dying && !f.held && (e[1] > 0.93 || f.long > 1.75 * GAP || f.age > f.life || e[1] < -NECK)) f.dying = 1e-6;
      const share = F.on ? (f.held ? 2.3 : 0.5) : 1; f.power += (share - f.power) * (1 - Math.exp(-dt / (f.age < 0.2 ? 0.03 : 0.10)));
    }
    S.list = S.list.filter((f) => f.dying < 0.05);
    const want = F.on ? WITH_FINGER : COUNT, alive = S.list.filter((f) => !f.dying); if (alive.length < want && (left -= dt) < 0) { const d = place(); born(d, footOf(d)); left = 0.15 + 0.4 * rnd(); }
    if (alive.length > want) { const f = alive.filter((q) => !q.held).sort((a, b) => b.age - a.age)[0]; if (f && F.put > 0.1) f.dying = 1e-6; }
  }
  function moveAll(dt) { for (const f of S.list) { moveChain(f.p, N, f, dt, false); if (f.fork) moveChain(f.fork, FORK, f, dt, true); } }
  let owed = 0;
  S.run = (dt) => { owed += dt; let n = 0; while (owed >= STEP && n < 8) { step(); owed -= STEP; n++; } if (owed > STEP) owed = 0; return n; };
  S.skip = (sec) => { for (let i = 0; i < sec / STEP; i++) step(); };
  S.born = born; S.rnd = rnd;
  for (let i = 0; i < COUNT; i++) { const d = place(); born(d, footOf(d), 0.4 + 4 * rnd()); } S.skip(6);
  return S;
}

// A smooth curve through a chain's points: cut into pieces where the caller asks (us: places along it, 0 to 1). Each result is
// [x, y, z, cm along it, µs into the cycle when the tip gets there].
export function curve(p, us, s0 = 0, t0 = LAUNCH) {
  const n = p.length, out = []; let s = s0, t = t0, was = null;
  for (const u of us) {
    const x = clamp(u, 0, 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i, b = p[i], c = p[i + 1], a = i ? p[i - 1] : [0, 1, 2].map((k) => 2 * b[k] - c[k]), d = i < n - 2 ? p[i + 2] : [0, 1, 2].map((k) => 2 * c[k] - b[k]);
    // a cubic B-spline inside, so that the bends are smooth however close the picture is; it is pinned at both ends by the points added past them
    const w0 = (1 - f) ** 3 / 6, w1 = (3 * f ** 3 - 6 * f * f + 4) / 6, w2 = (-3 * f ** 3 + 3 * f * f + 3 * f + 1) / 6, w3 = f ** 3 / 6, q = [0, 1, 2].map((k) => w0 * a[k] + w1 * b[k] + w2 * c[k] + w3 * d[k]);
    if (was) { const l = Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2]); s += l; t += l / tipSpeed(len(was.map((v, k) => (v + q[k]) / 2))); }
    was = q; out.push([q[0], q[1], q[2], s, t]);
  }
  return out;
}
