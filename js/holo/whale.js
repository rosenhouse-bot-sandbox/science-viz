// Holotheater: the undersea film's animal, a grown humpback whale, life size, in feet. x runs forward, y up, z to her left.
// She is 45 feet long, with flippers and tail each about a third of that. tests/holo/bake.mjs makes the skin from SPINE, FLIPPER and
// FLUKE; here is how she swims.
export const SPINE = [      // x, y, half height, half width, from the tail to the tip of the upper jaw
  [-20.6, 0.30, 0.50, 0.62], [-18.2, 0.34, 0.92, 0.50], [-15, 0.36, 1.42, 0.86], [-11, 0.22, 2.25, 1.80], [-7, 0.08, 3.25, 2.95], [-2.5, -0.10, 4.25, 4.05],
  [2.5, -0.30, 4.75, 4.55], [7.5, -0.48, 4.62, 4.45], [12, -0.52, 3.90, 3.85], [15.6, -0.44, 2.98, 3.15], [18.6, -0.24, 2.02, 2.42], [20.9, -0.02, 1.10, 1.62], [22.3, 0.14, 0.42, 0.80],
];
export const TOP = SPINE.length - 1, JOINTS = SPINE.length, STILL = 8;      // the tail's flukes turn at joint 0; joint 8 moves least
export const LENGTH = 45;
// each flipper: where it joins, which way it points at rest, how long it is, and how wide at each part of its length
export const FLIPPER = { at: [9.6, -2.6, 3.3], dir: [-0.34, -0.26, 0.9037], long: 14.2, chord: [[0, 2.7], [0.12, 3.1], [0.3, 3.25], [0.55, 2.65], [0.8, 1.75], [0.94, 1.05], [1, 0.35]] };
export const FLUKE = { half: 7.6 };

// How she moves. Her speed is a humpback's when it is not feeding, about 2 meters a second. The tail goes up and down once in BEAT
// seconds, through a fifth of her length. The camera swims along beside her, so the water goes past.
const TAU = 2 * Math.PI, FT = 0.3048;
export const SPEED = 2 / FT, BEAT = 4.5, PERIOD = 36, SWING = LENGTH * 0.2;      // feet a second, seconds, seconds, feet from top to bottom
const K = TAU / 58;                                      // one wave along the body is 58 feet long, so it runs back faster than she swims
const rise = (x) => { const u = Math.max(0, (9 - x) / 29.6); return 0.22 + (SWING / 2 - 0.22) * u * u; };      // how far each part goes up and down
export const heave = (x, t) => rise(x) * Math.sin(K * x + TAU * t / BEAT) - 0.22 * Math.sin(K * 9 + TAU * t / BEAT);
export const HEADING = Math.PI + 0.62;                   // to the left, and a little toward the seats
export const WATER = [-SPEED * Math.cos(HEADING), 0, SPEED * Math.sin(HEADING)];      // how the water goes past
export const NEAR = 7;                                   // feet she comes nearer than the middle of her way, and goes farther
export function pose(t) {
  const s = (n, f = 0) => Math.sin(TAU * (n * t / PERIOD + f)), v = Math.cos(K * -20.6 + TAU * t / BEAT);
  // she swims a slow curve toward the seats and away again. The way she points is the way she goes: yaw follows how fast she comes nearer.
  const near = NEAR * s(1, 0.02), coming = NEAR * TAU / PERIOD * Math.cos(TAU * (t / PERIOD + 0.02));
  return { t, at: [3.2 + 2.4 * s(1, 0.02), 27.0 + 0.8 * s(1, 0.3) + 0.4 * s(2, 0.1), -2 + near], yaw: Math.asin(-Math.sin(HEADING) + coming / SPEED) - (HEADING - Math.PI), pitch: 0.035 * s(1, 0.5), roll: 0.12 + 0.24 * s(1, 0.10), fluke: 0.46 * v,
    left: -0.32 + 0.17 * s(2, 0.2) + 0.05 * s(4), right: -0.50 + 0.18 * s(2, 0.65), twist: 0.10 * s(2, 0.4) };      // the flippers steer; they rise and fall slowly
}
const mul = (A, B) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => A[r][0] * B[0][c] + A[r][1] * B[1][c] + A[r][2] * B[2][c])), ap = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const pitch = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; }, yaw = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; }, roll = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
export const facing = (p) => mul(yaw(HEADING + p.yaw), mul(pitch(p.pitch), roll(p.roll)));      // how the whole whale is turned
// where each joint of the backbone is, in her own feet. The backbone bends but keeps its length.
export function bend(t) {
  const P = [], A = []; P[STILL] = [SPINE[STILL][0], heave(SPINE[STILL][0], t)];
  const step = (k, from, way) => { const a = SPINE[from][0], b = SPINE[k][0], dy = heave(b, t) - heave(a, t), l = Math.abs(b - a); P[k] = [P[from][0] + way * Math.sqrt(Math.max(0, l * l - dy * dy)), P[from][1] + dy]; };
  for (let k = STILL - 1; k >= 0; k--) step(k, k + 1, -1); for (let k = STILL + 1; k <= TOP; k++) step(k, k - 1, 1);
  for (let k = 0; k <= TOP; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(TOP, k + 1)]; A[k] = Math.atan2(b[1] - a[1], b[0] - a[0]); } return { P, A };
}
// One matrix (3 rows of 4) for each joint, from the skin as modeled to the film's world.
export function joints(p, out = new Float32Array(JOINTS * 12)) {
  const { P, A } = bend(p.t), F = facing(p); A[0] = p.fluke;
  for (let k = 0; k < JOINTS; k++) { const R = mul(F, pitch(A[k])), a = [SPINE[k][0], 0, 0], w = ap(F, [P[k][0], P[k][1], 0]), m = ap(R, a); for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) out[k * 12 + r * 4 + c] = R[r][c]; out[k * 12 + r * 4 + 3] = p.at[r] + w[r] - m[r]; } }
  return out;
}
export const via = (m, k, q) => [0, 1, 2].map((r) => m[k * 12 + r * 4] * q[0] + m[k * 12 + r * 4 + 1] * q[1] + m[k * 12 + r * 4 + 2] * q[2] + m[k * 12 + r * 4 + 3]);      // where a point that follows joint k is

// The water makes way for her. A bit of water that would go through her at a distance r from her middle line goes around, at the
// distance where as much water fits between it and her skin as was there before: √(r² + R²).
const RING = SPINE.map(([x, , h, w]) => [x, Math.max(h, w) * 1.05 + 0.25]);
export function girth(x) { const n = RING.length; if (x <= RING[0][0]) { const u = 1 - (RING[0][0] - x) / 9; return u <= 0 ? 0 : RING[0][1] * u * u * (3 - 2 * u); } if (x >= RING[n - 1][0]) { const u = 1 - (x - RING[n - 1][0]) / 4; return u <= 0 ? 0 : RING[n - 1][1] * Math.sqrt(1 - (1 - u) * (1 - u)); } let i = 0; while (x > RING[i + 1][0]) i++; const u = (x - RING[i][0]) / (RING[i + 1][0] - RING[i][0]); return RING[i][1] + (RING[i + 1][1] - RING[i][1]) * u; }
export function around(p, F, q) {      // moves q (in the film's world) out of her way. F: facing(p). If q has a fourth number, it becomes 0 for a bit that heads straight for her middle, which would touch her, up to 1
  const four = q.length > 3; if (four) q[3] = 1;
  const d = [q[0] - p.at[0], q[1] - p.at[1], q[2] - p.at[2]], x = F[0][0] * d[0] + F[1][0] * d[1] + F[2][0] * d[2], R = girth(x); if (R <= 0) return q;
  let y = F[0][1] * d[0] + F[1][1] * d[1] + F[2][1] * d[2], z = F[0][2] * d[0] + F[1][2] * d[1] + F[2][2] * d[2]; const h = heave(Math.max(-24, x), p.t) - 0.1; y -= h; const r = Math.hypot(y, z), u = Math.min(1, Math.max(0, (r - 0.3) / 0.8)), k = r < 1e-4 ? 0 : Math.sqrt(r * r + R * R) / r; if (four) q[3] = u * u * (3 - 2 * u); if (!k) { y = R; } else { y *= k; z *= k; } y += h;
  for (let a = 0; a < 3; a++) q[a] = p.at[a] + F[a][0] * x + F[a][1] * y + F[a][2] * z; return q;
}
// Where she swims: the surface is SURFACE feet up in the film's world, so her back is about 30 feet down, in very clear ocean water.
// Each foot of water takes this part of the red, green and blue light.
export const SURFACE = 62, TAKES = [0.35, 0.075, 0.055].map((v) => v * FT);
