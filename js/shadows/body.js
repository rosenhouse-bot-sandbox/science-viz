// Colored shadows: the person at the wall. Reads shadows/data/body.bin (made by tests/shadows/bake/body.py from the MakeHuman base mesh, CC0),
// works out how the arm must bend to put the hand somewhere, and says what a straight line runs into.
import { clamp, dot, sub, add, cross, len, unit, mix } from './model.js?v=aab0c94e';

export const PARTS = 5;      // 0 the body, 1 the head, 2 the upper arm, 3 the forearm, 4 the hand. Each moves as one stiff piece, and the skin between two is shared.
export function unpack(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), C = head.corners, from = 4 + n;
  const raw = buf.slice(from, from + C * 16), tri = new Uint16Array(buf.slice(from + C * 16)), u16 = new Uint16Array(raw), u8 = new Uint8Array(raw), P = new Float32Array(C * 3), W = new Float32Array(C * PARTS), M = new Uint8Array(C);
  for (let i = 0; i < C; i++) {
    for (let c = 0; c < 3; c++) P[3 * i + c] = mix(head.lo[c], head.hi[c], u16[8 * i + c] / 65535);
    let left = 1; for (let k = 1; k < PARTS; k++) { const w = u8[16 * i + 7 + k] / 255; W[PARTS * i + k] = w; left -= w; } W[PARTS * i] = Math.max(0, left); M[i] = u8[16 * i + 12];
  }
  return { ...head, raw, tri, few: fewer(P, W, M, tri), P, W, M, L1: len(sub(head.elbow, head.shoulder)), L2: len(sub(head.wrist, head.elbow)) };
}

// The person with fewer triangles, for everything that needs only the outline: corners that are close together become one of them.
function fewer(P, W, M, tri) {
  const cells = new Map(), to = new Uint32Array(P.length / 3);
  for (let i = 0; i < to.length; i++) { const hand = W[PARTS * i + 4] > 0.5, s = hand ? 0.0042 : W[PARTS * i + 3] > 0.5 || M[i] === 6 ? 0.010 : 0.018, k = `${M[i] > 2 ? M[i] : 0}:${hand}:${Math.floor(P[3 * i] / s)}:${Math.floor(P[3 * i + 1] / s)}:${Math.floor(P[3 * i + 2] / s)}`; if (!cells.has(k)) cells.set(k, i); to[i] = cells.get(k); }
  const out = []; for (let i = 0; i < tri.length; i += 3) { const a = to[tri[i]], b = to[tri[i + 1]], c = to[tri[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); } return new Uint16Array(out);
}

// ---- turns, as three rows
const times = (A, B) => A.map((r) => [0, 1, 2].map((c) => r[0] * B[0][c] + r[1] * B[1][c] + r[2] * B[2][c]));
export const turnBy = (R, v) => R.map((r) => dot(r, v)), SAME = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const about = (a, s, c) => { const [x, y, z] = a, k = 1 - c; return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]; };
const arc = (a, b) => { const n = cross(a, b), s = len(n), c = dot(a, b); return s < 1e-7 ? SAME : about(n.map((v) => v / s), s, c); };      // the shortest turn from one direction to another
export const yawPitch = (y, p) => times(about([0, 1, 0], Math.sin(y), Math.cos(y)), about([1, 0, 0], Math.sin(p), Math.cos(p)));

// ---- where the hand can be, with the feet staying put: the middle of the hand, from the middle of the body. Its distance ahead of the body is fixed.
export const REACH = { x: [-0.60, 0.02], y: [1.30, 1.80] };
// The pose that puts the middle of the hand at `hand` (in the room) and turns the head by (yaw, pitch). ahead: how far the hand is in front of the body's middle.
export function pose(B, hand, yaw = 0, pitch = 0) {
  const ahead = -B.tip[2], z = hand[2] + ahead, from = sub(B.wrist, B.tip), move = [0, 0, z], S = B.shoulder;
  let wrist = [clamp(hand[0], ...REACH.x) + from[0], clamp(hand[1], ...REACH.y) + from[1], B.wrist[2]], d = sub(wrist, S), D = len(d); const most = (B.L1 + B.L2) * 0.985;
  if (D > most) { const flat = Math.sqrt(Math.max(0, most * most - d[2] * d[2])) / Math.hypot(d[0], d[1]); wrist = [S[0] + d[0] * flat, S[1] + d[1] * flat, wrist[2]]; d = sub(wrist, S); D = len(d); }
  // two sides and the base of a triangle: the elbow points down and out, as it does in the pose the body was made in
  const u = d.map((v) => v / D), a = Math.acos(clamp((B.L1 ** 2 + D * D - B.L2 ** 2) / (2 * B.L1 * D), -1, 1)), pole0 = [-0.45, -1, 0.1], pole = unit(add(pole0, u, -dot(pole0, u))), E = add(add(S, u, Math.cos(a) * B.L1), pole, Math.sin(a) * B.L1);
  const upper = arc(unit(sub(B.elbow, S)), unit(sub(E, S))), fore = arc(unit(sub(B.wrist, B.elbow)), unit(sub(wrist, E))), nod = yawPitch(yaw, pitch);
  const parts = [[SAME, [0, 0, 0], [0, 0, 0]], [nod, B.neck, B.neck], [upper, S, S], [fore, B.elbow, E], [SAME, B.wrist, wrist]].map(([R, p, q]) => ({ R, t: add(add(q, turnBy(R, p), -1), move) }));
  return { parts, hand: add(add(wrist, from, -1), move), z, elbow: add(E, move), wrist: add(wrist, move) };
}
export const carry = (T, p) => add(turnBy(T.R, p), T.t);
export function corners(B, parts, out = new Float32Array(B.P.length)) {      // every corner of the skin and clothes, in the room
  const { P, W } = B, n = P.length / 3, m = parts.map(({ R, t }) => [...R[0], t[0], ...R[1], t[1], ...R[2], t[2]]);
  for (let i = 0; i < n; i++) { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; let a = 0, b = 0, c = 0; for (let k = 0; k < PARTS; k++) { const w = W[PARTS * i + k]; if (!w) continue; const q = m[k]; a += w * (q[0] * x + q[1] * y + q[2] * z + q[3]); b += w * (q[4] * x + q[5] * y + q[6] * z + q[7]); c += w * (q[8] * x + q[9] * y + q[10] * z + q[11]); } out[3 * i] = a; out[3 * i + 1] = b; out[3 * i + 2] = c; }
  return out;
}

// ---- what stands in the light. The triangles are kept in groups of neighbors, each with a ball round it, so that most are never tried.
const GROUP = 48;
export function solid(B, T = B.few) {
  const n = T.length / 3, groups = Math.ceil(n / GROUP), ball = new Float32Array(groups * 4), P = new Float32Array(B.P.length), head = new Uint8Array(n);
  for (let i = 0; i < n; i++) head[i] = B.W[PARTS * T[3 * i] + 1] > 0.5 ? 1 : 0;
  const me = { P, T, head, last: -1, set(parts) {
    corners(B, parts, P);
    for (let g = 0; g < groups; g++) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9, z0 = 9, z1 = -9; const a = g * GROUP * 3, b = Math.min(T.length, a + GROUP * 3); for (let i = a; i < b; i++) { const k = 3 * T[i], x = P[k], y = P[k + 1], z = P[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } ball[4 * g] = (x0 + x1) / 2; ball[4 * g + 1] = (y0 + y1) / 2; ball[4 * g + 2] = (z0 + z1) / 2; ball[4 * g + 3] = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; }
    return me;
  },
  // the first thing on the way from p to q, as a share of the way (1 when nothing is there). noHead: for the person's own eyes. `last` says which triangle it was.
  hit(p, q, noHead = false) {
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], dd = dx * dx + dy * dy + dz * dz; let best = 1; me.last = -1;
    for (let g = 0; g < groups; g++) {
      const bx = ball[4 * g] - p[0], by = ball[4 * g + 1] - p[1], bz = ball[4 * g + 2] - p[2], r = ball[4 * g + 3], s = clamp((bx * dx + by * dy + bz * dz) / dd); if ((bx - s * dx) ** 2 + (by - s * dy) ** 2 + (bz - s * dz) ** 2 > r * r) continue;
      for (let i = g * GROUP * 3, e = Math.min(T.length, i + GROUP * 3); i < e; i += 3) {
        if (noHead && head[i / 3]) continue; const a = 3 * T[i], b = 3 * T[i + 1], c = 3 * T[i + 2], ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
        const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-14) continue; const f = 1 / det, sx = p[0] - ax, sy = p[1] - ay, sz = p[2] - az, m = f * (sx * hx + sy * hy + sz * hz); if (m < 0 || m > 1) continue;
        const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, w = f * (dx * qx + dy * qy + dz * qz); if (w < 0 || m + w > 1) continue; const t = f * (vx * qx + vy * qy + vz * qz); if (t > 0.0005 && t < best) { best = t; me.last = i / 3; }
      }
    }
    return best;
  } };
  return me;
}
