// Colored shadows: who stands where, what each lamp's light runs into on its way to the wall, and what the eye looks at. No drawing here.
import * as M from './model.js?v=99e01544';
import { pose, carry, solid, PARTS } from './body.js?v=99e01544';
const { clamp, sub, add, unit, cross, len, WALL } = M;
export const HAND = { d: [0.06, 1.2] }, EDGE = 0.03;      // how far the hand can be from the wall (m); the eye looks at places at least this far inside the wall's edge

const eyeAt = (at, spot) => { const z = unit(sub(spot, at)), x = unit(cross(z, [0, 1, 0])); return { at, z, x, y: cross(x, z) }; };
export function figure(B) {
  const S = solid(B), me = { S, T: null, key: '', eye: null, left: null, spot: [0, 0, 0] };
  // hand: its place across and up; d: from the wall; spot: the place on the wall that the eyes turn to
  me.set = ({ hand, d, spot, apart }) => {
    const key = [hand, d, spot, apart].flat().map((v) => v.toFixed(5)).join(); if (key === me.key) return me; me.key = key; me.args = { hand, d, spot, apart }; me.apart = apart; me.spot = [spot[0], spot[1], 0]; let yaw = 0, pitch = 0;
    for (let k = 0; k < 4; k++) {      // the head goes part of the way, and the eyes do the rest
      me.T = pose(B, [hand[0], hand[1], d], yaw, pitch); const v = sub(me.spot, carry(me.T.parts[1], B.eyes.r)); yaw = clamp(0.55 * Math.atan2(-v[0], -v[2]), -0.6, 0.6); pitch = clamp(0.55 * Math.asin(v[1] / len(v)), -0.5, 0.35);
    }
    me.T = pose(B, [hand[0], hand[1], d], yaw, pitch); me.yaw = yaw; me.pitch = pitch; me.eye = eyeAt(carry(me.T.parts[1], B.eyes.r), me.spot); me.left = eyeAt(carry(me.T.parts[1], B.eyes.l), me.spot); S.set(me.T.parts); return me;
  };
  // the share of lamp i that can be seen from a place on the wall
  me.open = (i, p, n = 24) => { let s = 0; for (const [a, b] of M.onLens(n)) if (S.hit([p[0], p[1], 0], M.lensAt(i, a, b, me.apart)) >= 1) s++; return s / n; };
  me.seen = (p) => S.hit(add(me.eye.at, me.eye.z, 0.013), [p[0], p[1], 0], true) >= 1;      // whether the eye can see a place on the wall, past the hand and arm
  // How much of each lamp's light gets to a place on the wall, with the lamps' sliders at `on`.
  me.light = (p, on, n) => { const open = [0, 1, 2].map((i) => me.open(i, p, n)); return { open, a: open.map((o, i) => on[i] / M.START * (M.lands(i, [p[0], p[1], 0], [0, 0, 1], me.apart) * o + M.STRAY_WALL)) }; };
  // the nearest place that the eye can see, for when the hand comes in between
  me.near = (p) => { if (me.seen(p)) return p; for (let r = 0.02; r < 0.9; r += 0.02) for (let k = 0; k < 12; k++) { const a = (k + (Math.round(r / 0.02) % 2) / 2) * Math.PI / 6 + Math.PI / 2, q = inside([p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)]); if (me.seen(q)) return q; } return p; };
  me.places = () => places(B, me);
  return me;
}
export const inside = ([x, y]) => [clamp(x, -WALL.w / 2 + EDGE, WALL.w / 2 - EDGE), clamp(y, 0.35, WALL.h - EDGE)];

// The wall round the hand's shadows as a grid of small squares. Each is marked with the lamps that reach it: 1 red, 2 green, 4 blue. From that, the
// best place to look at for each of the 8 mixes: well inside its patch, in sight of the eye, and near the hand's shadows.
const CELL = 0.006, NX = 150, NY = 134;
export function places(B, F) {
  const { S } = F, h = F.T.hand, c = M.shadowOf(2, h, F.apart), x0 = c[0] - NX / 2 * CELL, y0 = c[1] - NY * 0.55 * CELL, hidden = new Uint8Array(NX * NY), P = S.P, T = S.T;
  const fill = (from, bit, eye) => {
    for (let i = 0; i < T.length; i += 3) {
      if (eye && S.head[i / 3]) continue; const q = []; for (let j = 0; j < 3; j++) { const k = 3 * T[i + j], w = from[2] - P[k + 2]; if (w < 0.03) break; const s = from[2] / w; q.push((from[0] + (P[k] - from[0]) * s - x0) / CELL - 0.5, (from[1] + (P[k + 1] - from[1]) * s - y0) / CELL - 0.5); } if (q.length < 6) continue;
      const [ax, ay, bx, by, dx, dy] = q, ya = Math.max(0, Math.ceil(Math.min(ay, by, dy))), yb = Math.min(NY - 1, Math.floor(Math.max(ay, by, dy)));
      for (let y = ya; y <= yb; y++) { let l = 1e9, r = -1e9; for (const [px, py, qx, qy] of [[ax, ay, bx, by], [bx, by, dx, dy], [dx, dy, ax, ay]]) { if ((py < y && qy < y) || (py > y && qy > y)) continue; if (py === qy) { l = Math.min(l, px, qx); r = Math.max(r, px, qx); } else { const v = px + (qx - px) * (y - py) / (qy - py); l = Math.min(l, v); r = Math.max(r, v); } } for (let x = Math.max(0, Math.ceil(l)); x <= Math.min(NX - 1, r); x++) hidden[y * NX + x] |= bit; }
    }
  };
  for (let i = 0; i < 3; i++) fill(M.lampAt(i, F.apart), 1 << i, false); fill(F.eye.at, 8, true); fill([0.27, 1.63, F.T.z - 0.03], 16, true);      // 8: the hand hides it from the eye, 16: from the picture at the Shadows stop
  // how far each square is from one with another mark, in squares
  const deep = new Float32Array(NX * NY).fill(99), at = (x, y) => y * NX + x, edge = (k, n) => ((hidden[k] ^ hidden[n]) & 15 ? 0.5 : 99);
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const k = at(x, y), u = x * CELL + x0, v = y * CELL + y0; if (Math.abs(u) > WALL.w / 2 - EDGE || v < 0.35 || v > WALL.h - EDGE) { deep[k] = 0; continue; } for (const [dx, dy, d] of [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.41], [1, -1, 1.41]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= NX) { continue; } const n = at(a, b); deep[k] = Math.min(deep[k], edge(k, n), deep[n] + d); } }
  for (let y = NY - 1; y >= 0; y--) for (let x = NX - 1; x >= 0; x--) { const k = at(x, y); for (const [dx, dy, d] of [[1, 0, 1], [0, 1, 1], [1, 1, 1.41], [-1, 1, 1.41]]) { const a = x + dx, b = y + dy; if (a < 0 || b >= NY || a >= NX) { continue; } const n = at(a, b); deep[k] = Math.min(deep[k], edge(k, n), deep[n] + d); } }
  // the best squares for each mix. A square counts only if it is still in sight, and out of every soft edge, once the head and the eyes have turned to it.
  const all = Array.from({ length: 8 }, () => []), best = Array(8).fill(null), was = F.args;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const k = at(x, y), d = deep[k] * CELL; if (hidden[k] & 8 || d < 0.005) continue; const u = x0 + (x + 0.5) * CELL, v = y0 + (y + 0.5) * CELL; all[7 & ~hidden[k]].push({ p: [u, v], deep: d, score: 1.5 * Math.min(d, 0.03) - 0.12 * Math.hypot(u - c[0], v - c[1]) - (hidden[k] & 16 ? 0.05 : 0) }); }
  const clean = (q, lit) => { F.set({ ...was, spot: q.p }); return F.seen(q.p) && [0, 1, 2].every((i) => { const o = F.open(i, q.p, 16); return lit >> i & 1 ? o > 0.9 : o < (lit ? 0.1 : 0.05); }); };
  for (let lit = 0; lit < 8; lit++) { const no = [], far = (q) => no.every((o) => Math.hypot(q.p[0] - o.p[0], q.p[1] - o.p[1]) > 0.02), top = (f) => all[lit].reduce((m, q) => (far(q) && (!m || f(q) > f(m)) ? q : m), null); for (let n = 0; n < 5 && !best[lit]; n++) { const q = top(n % 2 ? (e) => e.deep : (e) => e.score); if (!q) break; if (clean(q, lit)) best[lit] = q; else no.push(q); } }
  F.set(was);
  return best;
}
export { PARTS };
