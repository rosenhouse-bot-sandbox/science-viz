// Colored shadows: the half of a lamp that is left when the near half is cut away: the mirror, the board, the chip and the clear drop over it.
// In meters from the middle of the layer that gives light: across (x), out of the cut (y, 0 and below here), and forward along the lamp (s). Each corner: place, the way it faces, stuff and two spares.
import { CUP, DIE, LAYER, cupAt } from './model.js?v=8d01f04c';
export function inside() {
  const v = [], idx = [];
  const sheet = (nu, nv, at, stuff) => { const o = v.length / 9; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = at(i / nu, j / nv); v.push(...p, ...n, stuff, 0, 0); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } };
  const half = (u) => -Math.PI * u, round = (r, s, n) => (u, w) => { const a = half(u), R = r(w), m = n(w); return [[R * Math.cos(a), R * Math.sin(a), s(w)], [m[0] * Math.cos(a), m[0] * Math.sin(a), m[1]]]; };
  const r0 = 2 * CUP.f, back = -DIE.thick - DIE.board, R = (w) => r0 + (CUP.r - r0) * w;
  sheet(72, 28, round(R, (w) => cupAt(R(w)), (w) => { const k = R(w) / (2 * CUP.f), l = Math.hypot(1, k); return [-k / l, 1 / l]; }), 0);      // the mirror
  sheet(72, 1, round(() => r0, (w) => back * (1 - w), () => [-1, 0]), 2); sheet(48, 1, round((w) => r0 * w, () => back, () => [0, 1]), 1);      // its foot, and the board
  const box = (a, y, s0, s1, stuff) => { sheet(1, 1, (u, w) => [[a * (2 * u - 1), -3e-6 - y * w, s1], [0, 0, 1]], stuff); for (const q of [-1, 1]) sheet(1, 1, (u, w) => [[q * a, -3e-6 - y * u, s0 + (s1 - s0) * w], [q, 0, 0]], stuff); sheet(1, 1, (u, w) => [[a * (2 * u - 1), -y, s0 + (s1 - s0) * w], [0, -1, 0]], stuff); };
  box(DIE.base / 2, DIE.base / 2, back, -DIE.thick, 2); box(DIE.w / 2, DIE.w / 2, -DIE.thick, (LAYER.face - LAYER.rough / 2) * 1e-6, 3); const solid = idx.length;
  sheet(48, 20, (u, w) => { const a = half(u), t = w * Math.PI / 2, d = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)]; return [[d[0] * DIE.dome, d[1] * DIE.dome, d[2] * DIE.dome - DIE.thick], d]; }, 4);
  return { v: new Float32Array(v), i: new Uint32Array(idx), solid };
}
