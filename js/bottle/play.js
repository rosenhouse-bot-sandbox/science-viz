// Water bottle: plays back what happened when the lid opened. tests/bottle/flow.mjs worked it out step by step beforehand, and
// tests/bottle/bake.mjs wrote it to bottle/data/<case>.bin. Here it is read, and the flight of the water that got out is worked out.
import * as M from './model.js?v=1faed9f3';
const { B, G, RHO, LID, clamp, mix } = M;
export const nameOf = (o) => `${o.trip}-${o.lid}-${o.fill}-${o.pose}`;
export const TRACK = ['t', 'p', 'V', 'bp', 'bV', 'lid', 'z', 'zv', 'airOut', 'airIn', 'straw', 'hole', 'mdot', 'sdot', 'wind', 'joined'];
export async function inflate(buf) { return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
export function decode(a) {
  const n = new DataView(a.buffer, a.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(a.subarray(4, 4 + n))); let at = 4 + n;
  const N = head.n[0] * head.n[1] * head.n[2], K = head.T.length, field = new Uint8Array(N * K);
  for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) field[k * N + i] = a[at++] + (k ? field[(k - 1) * N + i] : 0);
  const zig = (len) => { const o = new Int16Array(len); for (let i = 0; i < len; i++) { const v = a[at + i] | (a[at + len + i] << 8); o[i] = (v >>> 1) ^ -(v & 1); } at += 2 * len; return o; };
  const from = zig(head.dots), to = zig(head.dots), raw = [zig(head.places), zig(head.places), zig(head.places)], first = new Int32Array(head.dots), pos = new Float32Array(3 * head.places);
  for (let d = 0, q = 0; d < head.dots; d++) { first[d] = q; const l = [0, 0, 0]; for (let k = from[d]; k <= to[d]; k++, q++) for (let c = 0; c < 3; c++) { l[c] += raw[c][q]; pos[3 * q + c] = l[c] * 1e-4 - (c ? 0 : 0.05); } }
  const F = (len) => { const o = new Float32Array(a.slice(at, at + 4 * len).buffer); at += 4 * len; return o; };
  const gone = F(4 * head.gone), drops = {}; for (const c of ['t', 'x', 'y', 'z', 'a', 'b', 'c', 'vol']) drops[c] = F(head.drops); const track = {}; for (const c of TRACK) track[c] = F(head.track);
  return { ...head, N, K, field, dot: { n: head.dots, from, to, first, pos }, gone: { n: head.gone, a: gone }, drops, track, end: head.T[K - 1] };
}
const find = (T, t) => { let a = 0, b = T.length - 1; if (t <= T[0]) return [0, 0]; if (t >= T[b]) return [b, 0]; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; } return [a, (t - T[a]) / (T[b] - T[a])]; };
// the numbers at one moment
export function at(run, t) { const [i, f] = find(run.track.t, t), o = {}; for (const c of TRACK) { const a = run.track[c]; o[c] = f ? mix(a[i], a[i + 1], f) : a[i]; } o.t = t; return o; }
// what the captions say about a case, taken from its numbers
export function known(run) {
  const { t, p, wind, mdot, sdot, straw, hole, z, zv } = run.track, n = t.length, gap = Math.abs(run.inside - run.outside); let fast = 0, quick = run.end; for (let i = 0; i < n; i++) { if (mdot[i]) fast = Math.max(fast, Math.abs(wind[i])); if (quick === run.end && Math.abs(p[i] - run.outside) < 0.03 * gap) quick = t[i]; } if (!fast) fast = M.jetSpeed(Math.max(run.inside, run.outside), Math.min(run.inside, run.outside));
  let wet = run.end, low = 0; for (let i = n - 1; i >= 0; i--) if (straw[i] + hole[i] > 0.05e-6) wet = t[i]; for (let i = 0; i < n && t[i] < 0.3; i++) { if (run.track.bV[i] > 0.5e-6) { low = t[i]; break; } if (z[i] < z[0] - 0.01 && (!low || z[i] < across(run, z, low))) low = t[i]; }
  // when the last of the spray has left: nothing more than 0.3 mL comes after it
  let dry = run.end; for (let i = n - 1; i >= 0; i--) if (straw[n - 1] - straw[i] > 0.3e-6) { dry = t[i]; break; }
  run.known = { fast, quick, wet, low, dry }; const shift = (run.shift = new Float32Array(n)), air = (run.air = new Float32Array(n)); for (let i = 0; i < n; i++) { shift[i] = z[i] + straw[i] / M.STRAW_AREA; if (i) air[i] = air[i - 1] + 0.5 * (sdot[i] + sdot[i - 1]) * (t[i] - t[i - 1]) / (1.2 * M.STRAW_AREA); } return run;
}
// one of the numbers above, at a moment
export const across = (run, a, t) => { const T = run.track.t; let i = 0, j = T.length - 1; if (t >= T[j]) return a[j]; while (j - i > 1) { const m = (i + j) >> 1; if (T[m] <= t) i = m; else j = m; } return mix(a[i], a[j], clamp((t - T[i]) / (T[j] - T[i]), 0, 1)); };
// the water's surface at one moment, between two frames
export function surface(run, t, out) { const [k, f] = find(run.T, t), { N, field } = run, a = k * N, b = f ? a + N : a, s = 255 / run.levels; for (let i = 0; i < N; i++) { const v = field[a + i]; out[i] = v === field[b + i] ? v * s : (v + (field[b + i] - v) * f) * s; } return out; }
// where the marked air inside is: x, y, z for each dot, and how many. A dot is worked out for one half of the bottle and drawn in the half behind the cut.
// was: the same dots' places at the moment t0 a little earlier. step: 2 for every second dot
export function dotsAt(run, t, out, step = 1, t0 = t, was = null) {
  const [k, f] = find(run.T, t), [k0, f0] = find(run.T, t0), { n, from, to, first, pos } = run.dot; let m = 0;
  const spot = (d, k, f, o) => { const q = 3 * (first[d] + k - from[d]), r = f && k < to[d] ? q + 3 : q; o[m] = mix(pos[q], pos[r], f); o[m + 1] = mix(pos[q + 1], pos[r + 1], f); o[m + 2] = -mix(pos[q + 2], pos[r + 2], f); };
  for (let d = 0; d < n; d += step) { if (k < from[d] || k > to[d]) continue; spot(d, k, f, out); if (was) spot(d, Math.max(k0, from[d]), k0 < from[d] ? 0 : f0, was); m += 3; } return m / 3;
}

// ---- the water that got out. Each drop starts where and as it left, is slowed by the air, falls, bounces off the lid and breaks up where it lands.
// Places are in the world: x along the tray, y up from its top, z to the viewer.
export const STEP = 4e-3;
export function place(tilt) { const [ux, uy] = M.upAt(tilt), lie = Math.abs(ux) > 0.5, lift = lie ? B.outer : -B.foot, dx = lie ? 0.17 : 0; return { ux, uy, lift, dx, out: (x, y) => [x * uy - y * ux + dx, x * ux + y * uy + lift], turn: (a, b) => [a * uy - b * ux, a * ux + b * uy], back: (X, Y) => { const h = Y - lift, g = X - dx; return [g * uy + h * ux, h * uy - g * ux]; }, unturn: (a, b) => [a * uy + b * ux, b * uy - a * ux] }; }
export const SEAT = -0.30, LOOP = 1.95;                        // the seat in front (m), and how far up the loop swings
const breath = () => new Promise((r) => setTimeout(r));      // lets the browser answer the visitor in the middle of long work
export async function flight(run, after = 1.6) {
  const pl = place(run.tilt), stand = run.tilt > -1, d = run.drops, list = [], rnd = M.rng(3), wet = [], late = run.end + after, tr = run.track; let seen = 0;
  const lidAt = (t) => { while (seen < tr.t.length - 2 && tr.t[seen + 1] < t) seen++; while (seen > 0 && tr.t[seen] > t) seen--; const f = clamp((t - tr.t[seen]) / (tr.t[seen + 1] - tr.t[seen]), 0, 1); return [mix(tr.lid[seen], tr.lid[seen + 1], f), (tr.lid[seen + 1] - tr.lid[seen]) / (tr.t[seen + 1] - tr.t[seen]) * (t < run.end ? 1 : 0)]; };
  const fly = (t0, X, Y, Z, a, b, c, vol, child) => {
    const D = Math.cbrt(6 * vol / Math.PI), P = [X, Y, Z], bits = []; let t = t0, hit = 0, slid = 0; 
    for (let k = 0; t < late && k < 600; k++) {
      let left = STEP; while (left > 1e-7) {
        const sp = Math.hypot(a, b, c), close = Y < 0.34 && Math.abs(Z) < 0.05, h = close ? Math.min(left, 0.004 / (sp + 0.3)) : left, Re = 1.1 * sp * D / 1.8e-5 + 1e-6, cd = 24 / Re * (1 + 0.15 * Math.pow(Re, 0.687)), f = 1 / (1 + 0.75 * cd * 1.1 / RHO * sp / D * h); left -= h; t += h;
        a *= f; b = (b - G * h) * f; c *= f; X += a * h; Y += b * h; Z += c * h;
        if (Y < 0.40 && Math.abs(Z) < 0.045) {      // the open cover, and the top of the lid
          const [x, y] = pl.back(X, Y), [th, w] = lidAt(t), r = Math.hypot(x, Z), roof = 0.2505 - Math.max(0, r - 0.024) * 0.9, cx = x - LID.x, cy = y - LID.y, s = Math.sin(th), q = Math.cos(th), lx = cx * q + cy * s, ly = cy * q - cx * s;
          if (!child && lx > 2e-3 && lx < 0.054 && Math.abs(Z) < 0.023 && ly > 0.0035 && ly < 0.010 + 0.5 * sp * h) { const v = pl.unturn(a, b), va = v[0] + w * cy, vb = v[1] - w * cx, vn = vb * q - va * s; if (vn > 0) { const n = pl.turn(-s, q), k2 = 1.06 * vn; a -= n[0] * k2; b -= n[1] * k2; const g = (rnd() - 0.5) * 1.1 * vn; c += g; a += (rnd() - 0.5) * 0.3 * vn; const over = 0.0034 - ly, m = pl.turn(-s, q); X += m[0] * over; Y += m[1] * over; hit++; } }
          else if (stand && y > 0.225 && y < roof && r < B.outer && b < 0 && t - t0 > 0.01) {      // the top of the lid: some of it splashes, the rest runs off over the edge
            if (!slid) { slid = 1; bits.push(...breakUp(t, X, pl.out(x, roof + 3e-4)[1], Z, a, b, c, vol, child)); const g = 0.15 + 0.35 * rnd(), l = r || 1; a = 0.3 * a + g * x / l; c = 0.3 * c + g * Z / l; } else { const l = r || 1; a += x / l * 3 * h; c += Z / l * 3 * h; } b = 0; Y = pl.out(x, roof + 2e-4)[1];
          }
          else if (stand && y < 0.2365 && y > 0 && r < B.outer + 1e-4) { const l = r || 1, nx = x / l, nz = Z / l, vn = a * nx + c * nz; if (vn < 0) { a -= 1.05 * vn * nx; c -= 1.05 * vn * nz; } X = nx * (B.outer + 2e-4); Z = nz * (B.outer + 2e-4); }      // the bottle's side
        }
        if (Y < 0 && onTray(X, Z)) { wet.push({ t, x: X, z: Z, vol }); bits.push(...breakUp(t, X, 3e-4, Z, a, b, c, vol, child)); P.push(X, 0, Z); return add(t0, P, vol, t, child, bits, 1); }
        if (Y < -0.35 || X < SEAT + 0.12 * Y) return add(t0, P, vol, t, child, bits, 0);
      }
      P.push(X, Y, Z);
    }
    return add(t0, P, vol, t, child, bits, 0);
  };
  const breakUp = (t, X, Y, Z, a, b, c, vol, child) => { const v = Math.hypot(a, b, c); if (child || v < 0.9) return []; const n = v > 2 ? 3 : 2, o = []; for (let k = 0; k < n; k++) { const g = rnd() * 2 * Math.PI, u = v * (0.18 + 0.25 * rnd()); o.push([t, X, Y, Z, 0.35 * a + u * Math.cos(g), v * (0.22 + 0.25 * rnd()), 0.35 * c + u * Math.sin(g), vol * (0.02 + 0.05 * rnd())]); } return o; };
  const add = (t0, P, vol, t1, child, bits, tray) => { list.push({ t0, t1, P: Float32Array.from(P), r: Math.cbrt(0.75 * vol / Math.PI), tray, jet: !child }); if (!child) for (const s of bits) fly(...s, 1); };
  let began = performance.now(); for (let i = 0; i < d.t.length; i++) { if (!(i & 15) && performance.now() - began > 12) { await breath(); began = performance.now(); } const [X, Y] = pl.out(d.x[i], d.y[i]), [a, b] = pl.turn(d.a[i], d.b[i]); fly(d.t[i], X, Y, d.z[i], a, b, d.c[i], d.vol[i], 0); }
  list.sort((p, q) => p.t0 - q.t0); wet.sort((p, q) => p.t - q.t); return { list, wet };
}
export const TRAY = { x0: -0.25, x1: 0.23, z0: -0.17, z1: 0.17, r: 0.03, thick: 0.014 };
export const onTray = (x, z) => x > TRAY.x0 && x < TRAY.x1 && z > TRAY.z0 && z < TRAY.z1;
// the drops in the air at one moment: place, place a moment ago (for the streak), radius
export function dropsAt(fl, t, blur, out) {
  let m = 0; const spot = (d, s, o) => { const u = clamp((s - d.t0) / STEP, 0, d.P.length / 3 - 1.001), i = Math.floor(u), f = u - i, a = 3 * i, b = Math.min(d.P.length - 3, a + 3); for (let c = 0; c < 3; c++) out[o + c] = mix(d.P[a + c], d.P[b + c], f); };
  for (const d of fl.list) { if (d.t0 > t) break; if (d.t1 < t - blur || m + 7 > out.length) continue; const end = Math.min(t, d.t1), start = Math.max(d.t0, t - blur); if (end - start < 0) continue; spot(d, end, m); spot(d, start, m + 3); out[m + 6] = d.r * (d.jet ? 0.8 + 0.2 * clamp((t - d.t0) / 0.03, 0, 1) : 1); m += 7; } return m / 7;
}
// Drops close in front of the bottle go with its near half, so that they do not look as if they fell inside it. cut: 0 the bottle is whole, 1 cut open
export function cutDrops(out, n, tilt, cut) {
  if (cut <= 0) return; const pl = place(tilt); for (let m = 0; m < 7 * n; m += 7) { if (out[m + 2] <= 0) continue; const [x, y] = pl.back(out[m], out[m + 1]), z = out[m + 2]; out[m + 6] *= 1 - cut * M.smooth(0, 5e-3, z) * (1 - M.smooth(0.043, 0.052, Math.abs(x))) * (1 - M.smooth(B.ceil, B.ceil + 0.015, y)) * M.smooth(B.foot, B.foot + 0.01, y); }
}
// ---- the air that got out through the lid: a thin sheet of wind from under the cover, that slows as it spreads and drags the room's air along
export function puffAt(run, t, out, tb = t, was = null) {
  let m = 0; const { n, a } = run.gone; for (let i = 0; i < n; i++) { const t0 = a[4 * i], x = a[4 * i + 1], z = a[4 * i + 2], v = a[4 * i + 3]; if (t0 > t) continue; const g = (i * 0.618034 % 1) * 2 * Math.PI, dx = 0.35 + Math.cos(g), dz = Math.sin(g), l = Math.hypot(dx, dz), th = at1(run, t0), r0 = 0.013, up = (0.12 + 0.5 * (i * 0.381966 % 1)) * Math.min(1, th * 2 + 0.15), spot = (q, o) => { const s = Math.sqrt(r0 * r0 + 2 * r0 * 0.35 * v * Math.max(0, q - t0)) - r0; o[m] = 0.007 + dx / l * (r0 + s); o[m + 1] = B.rim + 6e-4 + s * up; o[m + 2] = -Math.abs(dz / l) * (r0 + s) * 0.8; }; spot(t, out); if (was) spot(tb, was); m += 3; } return m / 3;
}
const at1 = (run, t) => { const [i, f] = find(run.track.t, t); return mix(run.track.lid[i], run.track.lid[Math.min(i + 1, run.track.lid.length - 1)], f); };
