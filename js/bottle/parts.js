// Water bottle: the solid parts. The lid's parts come from bottle/data/lid.bin (tests/bottle/bake/lid.py made them); the steel bottle, the
// two springs, the tray and the seat are built here. Meters, in the bottle's own frame. A part cut through the middle is stored as its far half.
import * as M from './model.js?v=649ac67d';
const { B, LID } = M, TAU = 2 * Math.PI;
export const SPIN = { cover: [LID.x, LID.y], button: [0.0384, 0.2152] }, PRESS = 4.2 * Math.PI / 180;
export function lidParts(a) {
  const n = new DataView(a.buffer, a.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(a.subarray(4, 4 + n))), out = {}; let at = 4 + n;
  for (const p of head.parts) {
    const P = new Int16Array(a.slice(at, at + 6 * p.v).buffer); at += 6 * p.v; const Q = new Int8Array(a.slice(at, at + 3 * p.v).buffer); at += 3 * p.v; const I = new Uint16Array(a.slice(at, at + 6 * p.t).buffer); at += 6 * p.t;
    const pos = new Float32Array(3 * p.v), nor = new Float32Array(3 * p.v), idx = new Uint16Array(3 * p.t); for (let i = 0; i < p.v; i++) for (let c = 0; c < 3; c++) { pos[3 * i + c] = (P[c * p.v + i] / 100 + (c === 1 ? 210 : 0)) * 1e-3; nor[3 * i + c] = Q[c * p.v + i] / 127; } for (let i = 0; i < p.t; i++) for (let c = 0; c < 3; c++) idx[3 * i + c] = I[c * p.t + i];
    out[p.name] = { pos, nor, idx, open: 3 * p.open };
  } return out;
}
// the inside of the bottle and the lid's hollow, as an outline of radius and height
const arc = (cx, cy, r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
const mm = (l) => l.map(([a, b]) => [a * 1e-3, b * 1e-3]);
export const INNER = mm([[0, 0], ...arc(27.4, 6, 6, -Math.PI / 2, 0, 6), ...arc(27.4, 188, 6, 0, 1.195, 5), [29.6, 193.6], [29.6, 212]]);
const OUTER = mm([[0, -4.6], [29, -4.6], [31.5, -6], [36, -6], ...arc(36.1, -2.5, 3.5, -Math.PI / 2, 0, 4), [39.6, 200], ...arc(37.6, 200, 2, 0.2, Math.PI / 2, 3), [33.6, 202], [32.6, 203], [32.6, 211.2], [31.8, 212]]);
// a wall of even thickness turned round the axis: its two faces for the half behind the cut, and its cut edge
function turned(line, t, inward, seg = 40) {
  const n = line.length, off = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [i === 0 ? 0 : p[0] - inward * dy / l * t, p[1] + inward * dx / l * t, dy / l, -dx / l]; }), pos = [], nor = [], idx = [];
  const face = (pts, s, nrm) => { const o = pos.length / 3; for (let i = 0; i < n; i++) for (let k = 0; k <= seg; k++) { const a = -Math.PI * k / seg, c = Math.cos(a), z = Math.sin(a), [r, y] = pts[i], [nx, ny] = nrm[i]; pos.push(r * c, y, r * z); nor.push(s * nx * c, s * ny, s * nx * z); } for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = o + i * (seg + 1) + k, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d); } };
  const N = off.map((q) => [q[2], q[3]]); face(line, inward, N); face(off, -inward, N); const open = idx.length;
  for (const s of [1, -1]) { const o = pos.length / 3; for (let i = 0; i < n; i++) for (const p of [line[i], off[i]]) { pos.push(s * p[0], p[1], 0); nor.push(0, 0, 1); } for (let i = 0; i < n - 1; i++) { const a = o + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint16Array.from(idx), open };
}
export const steel = () => ({ shell: turned(OUTER, 0.8e-3, 1), liner: turned(INNER, 0.8e-3, -1) });
// the straw: a tube, its far half
export function strawTube() { const s = B.straw, l = [], pos = [], nor = [], idx = [], seg = 18; for (const [r, d] of [[s.R, 1], [s.r, -1]]) { const o = pos.length / 3; for (const y of [s.foot, 0.2325]) for (let k = 0; k <= seg; k++) { const a = -Math.PI * k / seg; pos.push(s.x + r * Math.cos(a), y, r * Math.sin(a)); nor.push(d * Math.cos(a), 0, d * Math.sin(a)); } for (let k = 0; k < seg; k++) { const a = o + k; idx.push(a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2); } } const open = idx.length; for (const d of [1, -1]) { const o = pos.length / 3; for (const [r, y] of [[s.r, s.foot], [s.R, s.foot], [s.r, 0.2325], [s.R, 0.2325]]) { pos.push(s.x + d * r, y, 0); nor.push(0, 0, 1); } idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint16Array.from(idx), open }; }
// where the cut goes through the hollow: a flat sheet for the water and the air to be drawn on. The lid's openings differ.
export function sheet(wide) {
  const pos = [], idx = [], quad = (x0, x1, y0, y1) => { const o = pos.length / 3; pos.push(x0, y0, 0, x1, y0, 0, x0, y1, 0, x1, y1, 0); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
  const top = mm([...arc(22.6, 223, 7, 0, Math.PI / 2, 8)]), line = [...INNER, ...top, [0, B.ceil]]; for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]]; if (b[1] - a[1] < 1e-7) continue; const o = pos.length / 3; pos.push(-a[0], a[1], 0, a[0], a[1], 0, -b[0], b[1], 0, b[0], b[1], 0); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  const s = B.straw, h = B.hole; quad(s.x - s.r, s.x + s.r, 0.2299, 0.2345); quad(s.x - 2.25e-3, s.x + 2.25e-3, 0.2345, B.rim); { const o = pos.length / 3; pos.push(s.x - s.r, 0.2345, 0, s.x + s.r, 0.2345, 0, s.x - 2.25e-3, 0.241, 0, s.x + 2.25e-3, 0.241, 0); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  if (wide) quad(h.x - h.r, h.flat, B.ceil - 1e-4, B.rim); else quad(M.VENT.x - M.VENT.r, M.VENT.x + M.VENT.r, B.ceil - 1e-4, B.rim);
  const nor = new Float32Array(pos.length); for (let i = 2; i < nor.length; i += 3) nor[i] = 1; return { pos: Float32Array.from(pos), nor, idx: Uint16Array.from(idx), open: idx.length };
}
// ---- wire. A tube along a path.
export function wire(path, r, sides = 7, out = null) {
  const n = path.length, o = out || { pos: new Float32Array(3 * n * sides), nor: new Float32Array(3 * n * sides), idx: new Uint16Array(6 * (n - 1) * sides) }; let u = [0, 1, 0.13];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1; for (let c = 0; c < 3; c++) t[c] /= l; let d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2]; u = [u[0] - d * t[0], u[1] - d * t[1], u[2] - d * t[2]]; d = Math.hypot(...u); if (d < 1e-3) { u = Math.abs(t[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]; d = 1; } u = u.map((v) => v / d); const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    for (let k = 0; k < sides; k++) { const g = TAU * k / sides, c = Math.cos(g), s = Math.sin(g), q = 3 * (i * sides + k); for (let m = 0; m < 3; m++) { const e = u[m] * c + v[m] * s; o.nor[q + m] = e; o.pos[q + m] = path[i][m] + r * e; } }
    if (!out && i < n - 1) for (let k = 0; k < sides; k++) { const q = 6 * (i * sides + k), a0 = i * sides + k, a1 = i * sides + (k + 1) % sides; o.idx.set([a0, a1, a0 + sides, a1, a1 + sides, a0 + sides], q); }
  } return o;
}
// The spring that throws the cover open: a coil on each side of the hinge, one end on the lid's floor, the other under the cover, and a bar
// that joins the two. As the cover turns the coils unwind, so they get wider: the wire keeps its length.
const COIL = { turns: 3.5, r: 3.3e-3, z0: 14.3e-3, z1: 20.4e-3, wire: 0.45e-3 };
export function coverSpring(th) {
  const [hx, hy] = SPIN.cover, path = [], a0 = -0.35, len = (COIL.turns * TAU + 0.75) * COIL.r, total = COIL.turns * TAU + 0.75 - th, r = len / total;      // from the leg on the floor, at angle a0, round to the leg under the cover
  const side = (s) => { const l = [[hx + r * Math.cos(a0) + 0.011 * Math.sin(-a0), hy + r * Math.sin(a0) - 0.0108, s * COIL.z1]], n = 64; for (let i = 0; i <= n; i++) { const g = a0 - total * i / n; l.push([hx + r * Math.cos(g), hy + r * Math.sin(g), s * (COIL.z1 + (COIL.z0 - COIL.z1) * i / n)]); } const g = a0 - total, e = [Math.sin(g), -Math.cos(g)]; l.push([hx + r * Math.cos(g) + 0.017 * e[0], hy + r * Math.sin(g) + 0.017 * e[1], s * COIL.z0]); return l; };
  return [...side(-1), ...side(1).reverse()];
}
// the pin that the near coil sits on. Like the springs it is drawn whole, in front of the cut
export function hingePin(r = 2.2e-3, z = 23e-3, seg = 20) { const [x, y] = SPIN.cover, pos = [], nor = [], idx = []; for (let k = 0; k <= seg; k++) { const a = TAU * k / seg, c = Math.cos(a), s = Math.sin(a); for (const [d, m, n] of [[0, 1, 0], [z - 4e-4, 1, 0], [z, 0.82, 0.7], [z, 0.82, 1]]) { pos.push(x + r * m * c, y + r * m * s, d); nor.push(c * (1 - n), s * (1 - n), n); } } const m = pos.length / 3; pos.push(x, y, z); nor.push(0, 0, 1); for (let k = 0; k < seg; k++) { const a = 4 * k, b = a + 4; for (const j of [0, 1]) idx.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1); idx.push(a + 3, b + 3, m); } return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint16Array.from(idx), open: idx.length }; }
export function buttonSpring(th) { const x0 = 0.0314, x1 = 0.0372 - Math.tan(th) * 0.006, path = [], n = 90, T = 4.5; for (let i = 0; i <= n; i++) { const f = i / n, g = TAU * T * f; path.push([x0 + (x1 - x0) * f, 0.2214 + 3.1e-3 * Math.cos(g), 3.1e-3 * Math.sin(g)]); } return path; }
// ---- the tray and the seat: boxes with rounded edges
export function slab(x0, x1, y0, y1, z0, z1, round, edge, lean = 0) {
  const pos = [], nor = [], idx = [], ring = [], n = 8; for (const [cx, cz, a] of [[x1 - round, z1 - round, 0], [x0 + round, z1 - round, 1], [x0 + round, z0 + round, 2], [x1 - round, z0 + round, 3]]) for (let i = 0; i <= n; i++) { const g = (a + i / n) * Math.PI / 2; ring.push([cx, cz, Math.cos(g), Math.sin(g)]); }
  const rows = []; for (let i = 0; i <= 4; i++) { const g = -Math.PI / 2 + Math.PI / 2 * i / 4; rows.push([y0 + edge + edge * Math.sin(g), round - edge + edge * Math.cos(g), Math.cos(g), Math.sin(g)]); } for (let i = 0; i <= 4; i++) { const g = Math.PI / 2 * i / 4; rows.push([y1 - edge + edge * Math.sin(g), round - edge + edge * Math.cos(g), Math.cos(g), Math.sin(g)]); }
  const R = ring.length; for (const [y, r, h, v] of rows) for (const [cx, cz, c, s] of ring) { pos.push(cx + r * c + lean * y, y, cz + r * s); nor.push(h * c, v, h * s); } for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < R; k++) { const a = i * R + k, b = i * R + (k + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
  for (const [i, v] of [[0, -1], [rows.length - 1, 1]]) { const o = pos.length / 3, y = rows[i][0]; pos.push((x0 + x1) / 2 + lean * y, y, (z0 + z1) / 2); nor.push(0, v, 0); for (let k = 0; k < R; k++) { const q = 3 * (i * R + k); pos.push(pos[q], pos[q + 1], pos[q + 2]); nor.push(0, v, 0); } for (let k = 0; k < R; k++) idx.push(o, o + 1 + k, o + 1 + (k + 1) % R); }
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), idx: Uint16Array.from(idx), open: idx.length };
}
