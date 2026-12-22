// Gears on a cube and an octahedron, the workshop: brass chips. While a tool cuts, chips fly off it and fall under
// gravity, and the ones that have landed pile up until the setup ends. Everything is worked out from the machine
// time, so dragging the time slider shows the same chips as playing does. Free-cutting brass breaks into small
// curled pieces, so each chip is a short curled strip. A chip leaves the way the edge pushes it: over the top of a
// lathe's bit, and the way a milling cutter's teeth are going. It lands where its fall ends. How fast it leaves, and how
// widely chips scatter, are the picture's choice.
import { grow } from './mesh.js?v=13067550';

const G = 9810;                 // mm/s², down
const PER_S = 60;               // chips a second of playing time
const FLY = 0.6;                // the longest a chip is drawn in the air, in seconds of playing time
export const PILE = 700;               // at most this many chips lie in the pile
const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

// the times while an edge is in metal, for one setup: for every pass under power, the part of it the replay found
// metal coming off (cut.js), and how wide its chips are: as wide as the cut is deep
export function cutting(plan, tl, op) {
  const out = [];
  for (const q of tl.segs) if (q.op === op && q.p.eng && (q.p.rpm ?? plan[op].steps[q.step].rpm) > 0) { const d = q.t1 - q.t0; out.push([q.t0 + q.p.eng[0] * d, q.t0 + q.p.eng[1] * d, sizeOf(q.p.chip)]); }
  return out;
}
// a chip's drawn size for a cut `w` mm deep: its strip is that wide (see chip below), within what can be seen and what stays a chip
const sizeOf = (w) => Math.min(2.2, Math.max(0.35, (w || 0.25) / 0.35));

// Which way the i-th chip leaves, in mm/s. Off a bit in the lathe (its cutting edge at the front of its top face, its shank toward the
// operator, +z, and the work coming down onto it): up over the top face, and out along it. Off a milling cutter that turns the way
// `turn` (1 or -1) about its axis s: along the path of the edge, at the point r from the axis where it leaves the metal. Out of a
// hole: all round the drill, along the axis a.
export const offBit = (i) => [(rnd(i, 1) - 0.5) * 640, 120 + 330 * rnd(i, 2), 40 + 330 * rnd(i, 9)];
export function offCutter(i, r, s, turn) {
  const c = [s[1] * r[2] - s[2] * r[1], s[2] * r[0] - s[0] * r[2], s[0] * r[1] - s[1] * r[0]], l = (Math.hypot(...c) || 1) * turn, m = Math.hypot(...r) || 1;
  const v = 280 + 420 * rnd(i, 2), out = (rnd(i, 1) - 0.35) * 0.9 * v, u = 60 + 220 * rnd(i, 9);
  return [0, 1, 2].map((k) => v * c[k] / l + out * r[k] / m + u * s[k]);
}
export function offDrill(i, a, slow = 1) {
  const e = Math.abs(a[2]) < 0.9 ? [a[1], -a[0], 0] : [a[2], 0, -a[0]], l = Math.hypot(...e), b = e.map((x) => x / l), f = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const w = rnd(i, 1) * 6.283, v = (250 + 600 * rnd(i, 2)) * slow, u = 80 + 250 * rnd(i, 9);
  return [0, 1, 2].map((k) => v * (Math.cos(w) * b[k] + Math.sin(w) * f[k]) + u * a[k]);
}
// where a chip is, s seconds after it left, and where it comes to rest
export const fall = (at, v, s, up) => at.map((x, k) => x + v[k] * s - (k === up ? G * s * s / 2 : 0));
export function land(at, v, up, floor) {
  for (let s = v[up] / G; s < 1; s += 0.003) { const p = fall(at, v, s, up), h = floor(p); if (p[up] <= h) { p[up] = h + 0.3; return p; } }
  return fall(at, v, 1, up);
}

// spans: from cutting(); t: machine time; rate: machine seconds per second of playing time;
// src: { at, vel(i) -> [vx, vy, vz] mm/s } where chips come off now (when(t), if there is one: where they came off at
// machine time t, or null if the edge was out of the metal then); up: the world's up axis (1: y, 2: z);
// floor(p): the height a chip stops at, at point p; pile(i) -> where the i-th landed chip lies
// pileRate: a fixed rate for the part, so that the pile grows with the machine time alone
export function chipMesh({ spans, t, rate, pileRate = rate, src, up, floor, pile }) {
  const g = grow(), dt = rate / PER_S, life = FLY * rate;
  // the chips in the air: made in the last moment, at the tool, flying out and falling
  if (src) for (const [a, b, size] of spans) {
    if (b < t - life || a > t) continue;
    for (let i = Math.ceil(Math.max(a, t - life) / dt); i * dt <= Math.min(b, t); i++) {
      const from = src.when ? src.when(i * dt) : src.at; if (!from) continue;
      const s = (t - i * dt) / rate, p = fall(from, src.vel(i), s, up);
      if (p[up] < floor(p)) continue;
      chip(g, p, size * (0.6 + 0.6 * rnd(i, 3)), i, s * 40);
    }
  }
  // the pile: one chip for every so many made so far, each the size its cut made it
  let made = 0, n = 0;
  for (const [a, b, size] of spans) {
    if (a > t) break;
    made += (Math.min(b, t) - a) / (pileRate / PER_S);
    for (const to = Math.min(PILE, Math.floor(made / 2)); n < to; n++) chip(g, pile(n), size * (0.6 + 0.6 * rnd(n, 3)), n + 7919, 0);
  }
  return g;
}

// one chip: a strip bent round a little more than half a turn, turned every way by its number i, tumbling by spin
function chip(g, c, size, i, spin) {
  const r = size * 0.45, w = size * 0.35, arc = 2.2 + 1.2 * rnd(i, 4), N = 5;
  const ax = [rnd(i, 5) - 0.5, rnd(i, 6) - 0.5, rnd(i, 7) - 0.5], l = Math.hypot(...ax) || 1, k = ax.map((x) => x / l);
  const ang = rnd(i, 8) * 6.283 + spin;
  // a turn by ang about k (Rodrigues), as a function
  const co = Math.cos(ang), si = Math.sin(ang);
  const rot = (v) => { const d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2], x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    return [0, 1, 2].map((j) => v[j] * co + x[j] * si + k[j] * d * (1 - co)); };
  const ids = [];
  for (let s = 0; s <= N; s++) {
    const a = -arc / 2 + arc * s / N, ca = Math.cos(a), sa = Math.sin(a), z = (s / N - 0.5) * w * 0.8;   // a little twist along it
    const n = rot([ca, sa, 0]);
    for (const e of [-1, 1]) { const p = rot([r * ca, r * sa, e * w / 2 + z]); ids.push(g.v([c[0] + p[0], c[1] + p[1], c[2] + p[2]], n, [6, 0, 0])); }
  }
  for (let s = 0; s < N; s++) { const a = ids[2 * s], b = ids[2 * s + 1], d = ids[2 * s + 2], e = ids[2 * s + 3]; g.I.push(a, b, e, a, e, d); }
}
