// Holotheater: the film's animal, a grown Giraffatitan (Brachiosaurus brancai), life size, in feet. x runs forward, y up, z to its left.
// Sizes follow the skeleton in Berlin: about 12 m tall and 22 m long, front legs longer than back legs. tests/holo/bake.mjs makes the
// skin from SPINE, LEGS and HEAD; here is how the neck, head and tail move.
export const SPINE = [      // x, y, half height, half width
  [-35, 8.5, 0.16, 0.16], [-29, 8.0, 0.42, 0.38], [-23.5, 8.6, 0.74, 0.65], [-18.5, 9.9, 1.12, 0.98], [-14, 11.4, 1.68, 1.42], [-10.3, 12.7, 2.35, 1.95],
  [-6.5, 13.3, 3.4, 2.9], [-2, 13.2, 4.5, 3.9], [3, 14.0, 4.9, 4.0], [7, 15.8, 4.15, 3.2],
  [10.2, 18.6, 2.75, 2.0], [12.6, 22.0, 1.95, 1.45], [14.4, 25.4, 1.5, 1.15], [15.9, 28.8, 1.22, 0.96], [17.2, 32.2, 1.02, 0.82], [18.4, 35.2, 0.88, 0.72], [19.6, 37.5, 0.74, 0.62],
];
export const TAIL = 6, NECK = 9, TOP = 16;                 // the tail hangs from joint 6, the neck from joint 9; joint 16 carries the head
export const LEGS = [      // hip or shoulder, knee or elbow, ankle or wrist, foot: x, y, z, thickness
  [[7.6, 13.4, 2.4, 2.0], [7.7, 8.6, 2.75, 1.32], [8.6, 4.1, 2.65, 0.98], [8.7, 0.9, 2.65, 1.12]],
  [[7.0, 13.4, -2.4, 2.0], [5.9, 8.6, -2.75, 1.32], [6.2, 4.1, -2.65, 0.98], [6.1, 0.9, -2.65, 1.12]],
  [[-6.6, 12.0, 2.0, 2.5], [-5.6, 7.2, 2.4, 1.6], [-7.6, 2.9, 2.45, 1.05], [-7.0, 0.85, 2.5, 1.2]],
  [[-5.8, 12.0, -2.0, 2.5], [-3.4, 7.2, -2.4, 1.6], [-4.7, 2.9, -2.45, 1.05], [-4.1, 0.85, -2.5, 1.2]],
];
export const HEAD = { eye: [20.95, 38.2, 0.60, 0.15], balls: [[20.3, 38.0, 0.80, 0.68], [21.15, 38.5, 0.66, 0.50], [22.0, 37.75, 0.60, 0.58], [22.9, 37.35, 0.46, 0.60]], jaw: [[20.7, 37.3, 0.42, 0.42], [22.75, 36.95, 0.32, 0.50]] };
export const HEIGHT = 39.2;                                // the top of the head, standing tall

const TAU = 2 * Math.PI, mix = (a, b, t) => a + (b - a) * t;
// The head goes round this once in PERIOD seconds: she looks to the left, reaches her neck out over the seats, looks at them with one eye
// and then the other, and goes back up. Angles are smooth, so nothing jerks.
export const PERIOD = 36;
const ease = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * u * (u * (u * 6 - 15) + 10); };
const hold = (u, a, b, c, d) => ease((u - a) / (b - a)) * (1 - ease((u - c) / (d - c)));      // 0, up to 1 between a and b, back to 0 between c and d
export function pose(t) {
  const u = ((t / PERIOD) % 1 + 1) % 1, s = (n, f = 0) => Math.sin(TAU * (n * t / PERIOD + f)), out = hold(u, 0.06, 0.30, 0.56, 0.82), eye = ease((u - 0.40) / 0.10);      // out: how far she has reached toward the seats; eye: which eye she looks with
  const turn = 0.10 + 1.02 * hold(u, 0.05, 0.31, 0.57, 0.84) + 0.05 * s(2, 0.2);
  return { down: 0.86 + 0.94 * out + 0.03 * s(3, 0.1), turn, way: mix(turn * 1.2, 0.76 + 0.86 * eye, hold(u, 0.12, 0.32, 0.58, 0.80)), tip: 0.05 - 0.30 * out + 0.03 * s(5) + 0.02 * s(9, 0.3), tail: 0.6 * s(3) + 0.4 * s(4, 0.35), breath: s(8), blink: Math.max(0, 1 - Math.abs(((t * 0.21) % 1) - 0.5) * 60) };      // way, tip: which way the head points, around and up
}
// One matrix (3 rows of 4) for each joint, tail tip to head: the way each part has turned and moved from how it was modeled.
const mul = (A, B) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => A[r][0] * B[0][c] + A[r][1] * B[1][c] + A[r][2] * B[2][c])), ap = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const pitch = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; }, yaw = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const between = (A, B, w) => { const c = [0, 1].map((j) => [0, 1, 2].map((r) => mix(A[r][j], B[r][j], w))), l = Math.hypot(...c[0]), x = c[0].map((v) => v / l), d = x[0] * c[1][0] + x[1] * c[1][1] + x[2] * c[1][2], q = c[1].map((v, i) => v - d * x[i]), n = Math.hypot(...q), y = q.map((v) => v / n), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; return [0, 1, 2].map((r) => [x[r], y[r], z[r]]); };      // a turn part of the way from A to B
const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], at = (k) => [SPINE[k][0], SPINE[k][1], 0];
export const JOINTS = SPINE.length + 1;                    // and one more for the head
export function joints(p, out = new Float32Array(JOINTS * 12)) {
  const R = [], P = []; for (let k = TAIL; k <= NECK; k++) { R[k] = I; P[k] = at(k); }
  const put = (k, from, turn) => { const a = at(k), b = at(from), m = ap(R[from], a.map((v, i) => v - b[i])); P[k] = P[from].map((v, i) => v + m[i]); R[k] = mul(R[from], turn); };
  for (let k = NECK + 1; k <= TOP; k++) { const f = (k - NECK) / (TOP - NECK); put(k, k - 1, mul(yaw(p.turn * 0.155), pitch(-p.down * (0.13 + 0.26 * f - 0.62 * Math.max(0, f - 0.55))))); }
  for (let k = TAIL - 1; k >= 0; k--) { const f = (TAIL - k) / TAIL; put(k, k + 1, yaw(p.tail * (0.05 + 0.07 * f))); }
  R[TOP + 1] = mul(yaw(p.way), pitch(p.tip));
  for (let k = TOP - 2; k <= TOP; k++) { if (k > TOP - 2) { const m = ap(R[k - 1], at(k).map((v, i) => v - at(k - 1)[i])); P[k] = P[k - 1].map((v, i) => v + m[i]); } R[k] = between(R[k], R[TOP + 1], [0.14, 0.34, 0.60][k - TOP + 2]); }      // the last three joints share the turn to where the head points
  P[TOP + 1] = P[TOP];
  for (let k = 0; k < JOINTS; k++) { const a = at(Math.min(k, TOP)), m = ap(R[k], a); for (let r = 0; r < 3; r++) { out[k * 12 + r * 4] = R[k][r][0]; out[k * 12 + r * 4 + 1] = R[k][r][1]; out[k * 12 + r * 4 + 2] = R[k][r][2]; out[k * 12 + r * 4 + 3] = P[k][r] - m[r]; } }
  return out;
}
// Where it stands in the film's world, which is lined up with the theater's: feet on the ground at y = GROUND, turned toward the seats.
export const GROUND = 10, STAND = { x: 6, z: -15, turn: Math.PI + 0.62 };
export function toWorld(p) { const c = Math.cos(STAND.turn), s = Math.sin(STAND.turn); return [STAND.x + p[0] * c + p[2] * s, GROUND + p[1], STAND.z - p[0] * s + p[2] * c]; }
// The skin, as baked: corners (place, facing, how closed in, which joint it follows, how much it swells with a breath) and triangles.
export function unpack(buf) {
  const h = new Uint32Array(buf, 0, 4), n = h[1], m = h[2], i16 = new Int16Array(buf, 16, n * 3), at1 = 16 + n * 6 + (n * 6 % 4 ? 2 : 0), i8 = new Int8Array(buf, at1, n * 4), at2 = at1 + n * 4, u16 = new Uint16Array(buf, at2, n * 2), idx = new Uint16Array(buf, at2 + n * 4, m);
  if (h[0] !== 0x4f4e4944) throw new Error('not a dino file'); const v = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { v[i * 9 + c] = i16[i * 3 + c] / 700; v[i * 9 + 3 + c] = i8[i * 4 + c] / 127; } v[i * 9 + 6] = (i8[i * 4 + 3] + 128) / 255; v[i * 9 + 7] = u16[i * 2] / 3000; v[i * 9 + 8] = u16[i * 2 + 1] / 65535; }
  return { v, idx };
}
