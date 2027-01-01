// Water bottle: where the air inside goes. The gas in the bottle thins out or packs together evenly, and moves with the water's surface and
// to or from the openings, without swirls (its speed is the slope of a potential). Marker dots ride along. Each stands for DOT kg of air.
import * as M from '../../js/bottle/model.js';
import { DX, AIR, WATER, rng } from './flow.mjs';
const { B, R_AIR, T_ROOM } = M;
export const DOT = 0.35e-6 * M.SEA / (R_AIR * T_ROOM), HALF = 0.5;      // one dot for each 0.35 mL of air at the ground's pressure
export class Dots {
  constructor(f) {
    this.f = f; this.list = []; this.gone = []; this.rnd = rng(11); this.nextId = 0; const N = f.N; this.q = new Float64Array(N); this.a = [0, 1, 2].map(() => new Float32Array(N)); this.owe = 0; this.oweV = 0; this.oweB = 0;
    // evenly through the trapped air, in the half that is worked out
    const n = Math.round(f.V / 2 * (f.pin / (R_AIR * T_ROOM)) / DOT), air = [...f.cells].filter((c) => f.kind[c] === AIR); let tries = 0;
    while (this.list.length < n && tries++ < 400 * n) { const g = this.somewhere(air); if (!g) continue; let near = 1e9; for (let k = 0; k < 6; k++) { const h = this.somewhere(air); if (!h) continue; let m = 1e9; for (const d of this.list) m = Math.min(m, (d.x - h[0]) ** 2 + (d.y - h[1]) ** 2 + (d.z - h[2]) ** 2); if (k === 0 || m > near) { near = m; g[0] = h[0]; g[1] = h[1]; g[2] = h[2]; } } this.add(...g, 0); }
  }
  somewhere(air) { const f = this.f, c = air[Math.floor(this.rnd() * air.length)], i = c % f.sx, k = Math.floor((c % f.L) / f.sx), j = Math.floor(c / f.L), p = [f.x0 + (i + this.rnd()) * DX, f.y0 + (j + this.rnd()) * DX, (k + this.rnd()) * DX]; return p[1] < B.rim - 5e-4 && M.room(...p, f.wide) < -8e-4 && this.dry(p) ? p : null; }
  dry([x, y, z]) { const f = this.f; if (f.steps) return true; return x * f.up[0] + y * f.up[1] > f.level + 1e-3; }
  add(x, y, z, way) { this.list.push({ x, y, z, id: this.nextId++, born: this.f.t, way }); }
  step(dt) {
    const f = this.f, { cells, kind, tag, wu, wv, ww, sx, L, u, v, w, rest } = f, q = this.q, [au, av, aw] = this.a, D2 = DX * DX;
    // which gas a cell belongs to: 1 the trapped air (with the opening, once they are joined), 2 a bubble, 0 the outside
    const own = (c) => (kind[c] !== AIR ? 0 : tag[c] === 2 || (tag[c] === 1 && f.joined) ? 1 : tag[c] === 3 ? 2 : 0), list = this.at || (this.at = new Int32Array(cells.length)), of = this.of || (this.of = new Int32Array(f.N)); let n = 0; of.fill(-1);
    for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (own(c)) { of[c] = n; list[n++] = c; } }
    for (const a of this.a) a.fill(0);
    if (n) {
      const b = new Float64Array(n), d = new Float64Array(n), face = [[-1, 0, u, wu, au], [1, 1, u, wu, au], [-L, 0, v, wv, av], [L, 1, v, wv, av], [-sx, 0, w, ww, aw], [sx, 1, w, ww, aw]];
      // pockets that no face joins thin out each on its own (one sum over all of them would leave a small pocket with nowhere to put its air)
      const part = new Int32Array(n).fill(-1), vol = [], sum = [], todo = [];
      for (let m = 0; m < n; m++) { if (part[m] >= 0) continue; const id = vol.length; vol.push(0); sum.push(0); part[m] = id; todo.push(m); while (todo.length) { const c = list[todo.pop()]; for (const [o, side, , W] of face) { if (c + o < 0 || !(W[side ? c + o : c] > 0)) continue; const i = of[c + o]; if (i >= 0 && part[i] < 0) { part[i] = id; todo.push(i); } } } }
      // what leaves through the openings (m³/s, for one half)
      const out = (md, rho) => md / rho / 2, rho = f.mass / f.V, src = new Float64Array(n);
      if (f.wide && f.joined) { let A = 0; const j = f.top - 1; for (let c = j * L; c < (j + 1) * L; c++) if (of[c] >= 0) A += wv[c + L]; if (A > 0) for (let c = j * L; c < (j + 1) * L; c++) if (of[c] >= 0 && wv[c + L] > 0) { const s = out(f.mdot, rho) / A * wv[c + L]; src[of[c]] += s; av[c + L] = s / wv[c + L] / D2; } }
      if (!f.wide && f.mdot) { const c = f.vents.find((k) => of[k] >= 0); if (c !== undefined) src[of[c]] += out(f.mdot, rho); }
      if (f.sdot) { const c = f.feet.find((k) => of[k] >= 0); if (c !== undefined) src[of[c]] -= out(f.sdot, tag[c] === 3 && f.bub.V > 0 ? f.bub.m / f.bub.V : rho); }
      for (let m = 0; m < n; m++) { const c = list[m], g = part[m]; vol[g] += rest[c] / 8; let flux = src[m]; for (const [o, side, a, W] of face) { if (c + o < 0) continue; const e = side ? c + o : c, s = W[e]; if (s <= 0) continue; if (of[c + o] >= 0) d[m] += s; else if (kind[c + o] === WATER) flux += (side ? 1 : -1) * a[e] * s * D2; } b[m] = -flux; sum[g] += flux; }
      for (let m = 0; m < n; m++) { const g = part[m]; b[m] = vol[g] > 0 ? b[m] + sum[g] * (rest[list[m]] / 8) / vol[g] : 0; }
      const x = new Float64Array(n), r = b, z = new Float64Array(n), s = new Float64Array(n), y = new Float64Array(n);
      const mul = (p, o) => { for (let m = 0; m < n; m++) { const c = list[m]; let t = d[m] * p[m]; for (const [k, side, , W] of face) { if (c + k < 0) continue; const i = of[c + k]; if (i >= 0) t -= W[side ? c + k : c] * p[i]; } o[m] = t; } };
      for (let m = 0; m < n; m++) x[m] = q[list[m]]; mul(x, y); let rz = 0, r0 = 0; for (let m = 0; m < n; m++) { r[m] -= y[m]; z[m] = d[m] > 0 ? r[m] / d[m] : 0; s[m] = z[m]; rz += r[m] * z[m]; r0 = Math.max(r0, Math.abs(r[m])); }
      for (let it = 0; it < 120 && r0 > 1e-9; it++) { mul(s, y); let sy = 0; for (let m = 0; m < n; m++) sy += s[m] * y[m]; if (!(sy > 0)) break; const al = rz / sy; let nn = 0, big = 0; for (let m = 0; m < n; m++) { x[m] += al * s[m]; r[m] -= al * y[m]; z[m] = d[m] > 0 ? r[m] / d[m] : 0; nn += r[m] * z[m]; big = Math.max(big, Math.abs(r[m])); } if (big < 1e-8) break; const be = nn / rz; rz = nn; for (let m = 0; m < n; m++) s[m] = z[m] + be * s[m]; }
      q.fill(0); for (let m = 0; m < n; m++) q[list[m]] = x[m];
      for (let m = 0; m < n; m++) { const c = list[m]; for (const [o, side, a, W, A] of face) { if (c + o < 0) continue; const e = side ? c + o : c; if (W[e] <= 0) continue; if (of[c + o] >= 0) A[e] = (side ? x[m] - x[of[c + o]] : x[of[c + o]] - x[m]) / D2; else if (kind[c + o] === WATER) A[e] = a[e]; } }
    }
    // the dots ride along
    const at = (a, X, Y, Z, W) => { const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), fx = X - i, fy = Y - j, fz = Z - k; let s = 0, t = 0; for (let e = 0; e < 8; e++) { const ii = i + (e & 1), jj = j + ((e >> 1) & 1), kk = k + (e >> 2); if (ii < 0 || jj < 0 || kk < 0 || ii > f.nx || jj > f.ny || kk > f.nz) continue; const c = ii + sx * kk + L * jj; if (W[c] <= 0.02) continue; const g = (e & 1 ? fx : 1 - fx) * ((e >> 1) & 1 ? fy : 1 - fy) * (e >> 2 ? fz : 1 - fz); s += g * a[c]; t += g; } return t > 1e-3 ? s / t : 0; };
    const speed = (p) => { const X = (p[0] - f.x0) / DX, Y = (p[1] - f.y0) / DX, Z = p[2] / DX; return [at(au, X, Y - 0.5, Z - 0.5, wu), at(av, X - 0.5, Y, Z - 0.5, wv), at(aw, X - 0.5, Y - 0.5, Z, ww)]; };
    for (let m = 0; m < this.list.length; m++) {
      const g = this.list[m]; let p = [g.x, g.y, g.z], left = dt, turns = 0, out = false;
      while (left > 1e-9 && turns++ < 40) { const s = speed(p), k = Math.hypot(...s), h = Math.min(left, 0.6 * DX / (k + 1e-6)); p = [p[0] + s[0] * h, p[1] + s[1] * h, Math.abs(p[2] + s[2] * h)]; left -= h; if (f.wide && f.joined && p[1] > B.rim - 2e-4 && f.mdot > 0) { out = true; break; } if (!f.wide && f.mdot > 0 && Math.hypot(p[0] - M.VENT.x, p[1] - B.ceil, p[2]) < 0.8 * DX) { out = true; break; } }
      if (out) { this.gone.push({ id: g.id, t: f.t + dt - left, x: p[0], z: p[2], v: Math.abs(f.airSpeed) }); this.list.splice(m--, 1); continue; }
      if (!(Math.hypot(...p) < 1)) p = [g.x, g.y, g.z]; p[1] = Math.min(p[1], B.rim - 3e-4); this.free(p, dt); g.x = p[0]; g.y = p[1]; g.z = p[2];
    }
    // new ones with the air that comes in
    const r = this.rnd; if (f.mdot < 0) { this.owe += -f.mdot * dt / DOT / 2; while (this.owe > 1) { this.owe--; if (f.wide) { let x, z; do { x = -4e-3 + r() * 20e-3; z = r() * 12e-3; } while (M.holeAt(x, z) > -5e-4); this.add(x, B.rim - 4e-4 - r() * 2e-3, z, 1); } else this.add(M.VENT.x + (r() - 0.5) * 3e-3, B.ceil - 1e-3 - r() * 2e-3, r() * 1.5e-3, 2); } }
    if (f.sdot > 0) { this.oweB += f.sdot * dt / DOT / 2; while (this.oweB > 1) { this.oweB--; this.add(B.straw.x + (r() - 0.5) * 6e-3, B.straw.foot - r() * 3e-3, r() * 3e-3, 3); } }
  }
  // a dot in the wall moves out of it
  wall(p) { const f = this.f, d = M.room(p[0], p[1], p[2], f.wide); if (d > -6e-4) { const e = 2e-4, a = M.room(p[0] + e, p[1], p[2], f.wide) - d, b = M.room(p[0], p[1] + e, p[2], f.wide) - d, c = M.room(p[0], p[1], p[2] + e, f.wide) - d, l = Math.hypot(a, b, c) || 1, m = d + 7e-4; p[0] -= a / l * m; p[1] -= b / l * m; p[2] = Math.abs(p[2] - c / l * m); } }
  // a dot that the water has reached moves to the nearest air
  free(p, dt = 0) {
    const f = this.f; this.wall(p); this.wall(p);
    const i = Math.floor((p[0] - f.x0) / DX), j = Math.floor((p[1] - f.y0) / DX), k = Math.floor(p[2] / DX); if (f.kind[i + f.sx * k + f.L * j] === AIR) return; let best = 1e9, to = null;
    for (let R = 1; R <= 3 && !to; R++) for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { const ii = i + a, jj = j + b, kk = k + c; if (ii < 0 || jj < 0 || kk < 0 || ii >= f.nx || jj >= f.ny || kk >= f.nz) continue; if (f.kind[ii + f.sx * kk + f.L * jj] !== AIR) continue; const lim = (v, lo) => M.clamp(v, lo + 0.15 * DX, lo + 0.85 * DX), g = [lim(p[0], f.x0 + ii * DX), lim(p[1], f.y0 + jj * DX), lim(p[2], kk * DX)], m = (g[0] - p[0]) ** 2 + (g[1] - p[1]) ** 2 + (g[2] - p[2]) ** 2; if (m < best) { best = m; to = g; } }
    if (to) { p[0] = to[0]; p[1] = to[1]; p[2] = to[2]; this.wall(p); this.wall(p); }
    else { p[0] += f.up[0] * 0.25 * dt; p[1] += f.up[1] * 0.25 * dt; this.wall(p); }      // none near: a small bubble, which rises
  }
}
