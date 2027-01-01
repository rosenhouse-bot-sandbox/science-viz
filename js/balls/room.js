// Floating balls: the room's air. It is one body with the air from the tube: the stream drags along the air at its rim, so the room's air flows in from all sides,
// is caught up, and goes on up with the stream. It also makes way for a ball that moves. One flow, worked out for where the balls are now, moves all of it. Its dots are drawn as densely as
// those of the tube's air, but only in a slice through the middle, as a sheet of light would show them. Farther in front they would hide the balls.
//
// How fast it goes, at each place of the slice:  near the stream as the stream's own air there (air.js), less and less over the width of the rim's slowed air;
// farther out the flow without friction toward the stream, which takes in DRAWN of the tube's air for each tube's width of height, round the balls and along the table.
// tests/balls/model.mjs compares its speeds with the flow simulation's (tests/balls/les.c).
import * as M from './model.js?v=2f7cc713';
import { flow, lines, trace, swirl, pressed, STIRS, LOW, NY, DY } from './air.js?v=2f7cc713';
const { R, TUBE, TABLE, SIDE, clamp, mix, smooth, hash } = M;
export const DRAWN = 0.32, THICK = 0.03;                   // DRAWN: Ricou and Spalding 1961. THICK: of the slice, m
const GX = 101, GS = 0.008, GL = -0.4, N = GX * NY;        // the stream in the slice: places across, their step and the first one, m; and up as in air.js
const SX = 41, SY = 36, SS = 0.05, SL = -1, SB = TABLE;    // the slow flow outside it, on a wider net
const RIM = (y) => 0.008 + 0.045 * Math.max(0, y);         // how wide the slowed air at the rim is, m
const SINKS = 20, TALL = 0.07, SOFT = 0.045;

// The air in the slice at one moment, for where the balls are now
export function slice() {
  const mid = lines(44, 1, { pick: (u) => { const c = 2 * u - 1; return { r: Math.max(1e-3, Math.abs(c)) * 0.985, a: c < 0 ? Math.PI : 0 }; } }), vx = new Float32Array(N), vy = new Float32Array(N), cp = new Float32Array(N), on = new Float32Array(N), at = new Float32Array(N), had = new Float32Array(N), sway = new Float32Array(N), sx = new Float32Array(SX * SY), sy = new Float32Array(SX * SY);
  const sum = new Float32Array(GX), near = new Float32Array(GX), many = new Float32Array(GX), left = new Float32Array(NY), right = new Float32Array(NY), sink = new Float64Array(SINKS * 4), S = { mid, vx, vy, cp, on, at, had, sx, sy, left, right, balls: [], U: 0, F: null, v: new Float64Array(7) }; let key = '';
  // the stream's own air: what the lines of air in the slice do, spread over the places between and beside them
  function stream(F) {
    vx.fill(0); vy.fill(0); cp.fill(0); on.fill(0); sway.fill(0); at.fill(0); had.fill(0);
    for (let k = 0; k < NY; k++) {
      const y = LOW + k * DY; left[k] = 1e9; right[k] = -1e9; for (const l of mid) { left[k] = Math.min(left[k], l.x[k]); right[k] = Math.max(right[k], l.x[k]); } if (y < -0.001) continue; sum.fill(0); many.fill(0); near.fill(1e9); const a = Math.max(0, k - 1), b = Math.min(NY - 1, k + 1), w = RIM(y), o = k * GX, wide = Math.max(0.006, w * 0.6);
      for (const l of mid) {
        const t = l.t[b] - l.t[a], u = (l.x[b] - l.x[a]) / t, v = (b - a) * DY / t, x = l.x[k], i0 = Math.max(0, Math.ceil((x - GL - 3.2 * w) / GS)), i1 = Math.min(GX - 1, Math.floor((x - GL + 3.2 * w) / GS));
        for (let i = i0; i <= i1; i++) { const d = Math.abs(GL + i * GS - x), g = Math.exp(-((d / wide) ** 2)) + 1e-6 / (1e-3 + d); sum[i] += g; vx[o + i] += g * u; vy[o + i] += g * v; cp[o + i] += g * l.cp[k]; at[o + i] += g * l.t[k]; had[o + i] += g * Math.min(1, l.free[k]); if (d < near[i]) near[i] = d; if (d < 0.05) many[i] += 1 - d / 0.05; }
      }
      for (let i = 0; i < GX; i++) if (sum[i] > 0) { const g = 1 / sum[i], c = Math.exp(-((Math.max(0, near[i] - 0.004) / w) ** 1.4)) * Math.min(1, many[i] / (8 * (1 - Math.min(0.9, near[i] / 0.05)))), big = clamp(y + 0.02, 0.045, 0.3) / (2 * Math.PI); vx[o + i] *= g * c; vy[o + i] *= g * c; cp[o + i] *= g; at[o + i] *= g; on[o + i] = c; sway[o + i] = Math.max(c, 0.7 * Math.exp(-near[i] / big) * smooth(3.2 * w, 1.6 * w, near[i])); had[o + i] *= g * c * mix(0.95, 0.6, smooth(0.1, 0.6, y)); }
    }
  }
  // the flow toward it: each stretch of the stream takes in air at its left and right rim, in front and behind, and the table mirrors them
  function room(F) {
    const q = DRAWN * F.U * Math.PI * TUBE.ri / 2 * TALL / (4 * Math.PI) / 4; for (let n = 0; n < SINKS; n++) { const y = (n + 0.5) * TALL, k = clamp(Math.round((y - LOW) / DY), 0, NY - 1); sink[4 * n] = left[k]; sink[4 * n + 1] = right[k]; sink[4 * n + 2] = y; sink[4 * n + 3] = ((right[k] - left[k]) / 2) ** 2; }
    for (let j = 0; j < SY; j++) { const y = SB + j * SS; for (let i = 0; i < SX; i++) {
      const x = SL + i * SS; let u = 0, v = 0;
      for (let n = 0; n < 4 * SINKS; n += 4) { const a = sink[n] - x, b = sink[n + 1] - x, m = (a + b) / 2, a2 = a * a, b2 = b * b, m2 = m * m + sink[n + 3]; for (let s = 0; s < 2; s++) { const d = (s ? 2 * TABLE - sink[n + 2] : sink[n + 2]) - y, h = d * d + SOFT * SOFT, A = a2 + h, B = b2 + h, C = m2 + h, p = 1 / (A * Math.sqrt(A)), r = 1 / (B * Math.sqrt(B)), f = 2 / (C * Math.sqrt(C)); u += a * p + b * r + m * f; v += d * (p + r + f); } }
      const o = j * SX + i, side = Math.min(1, Math.abs(Math.abs(x) - SIDE) / 0.10); sx[o] = q * u * side; sy[o] = q * v;      // the clear sides let nothing through
    } }
  }
  const slow = (x, y, w) => { const u = clamp((x - SL) / SS, 0, SX - 1.001), v = clamp((y - SB) / SS, 0, SY - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * SX + i; w[0] = mix(mix(sx[o], sx[o + 1], a), mix(sx[o + SX], sx[o + SX + 1], a), b); w[1] = mix(mix(sy[o], sy[o + 1], a), mix(sy[o + SX], sy[o + SX + 1], a), b); };
  S.set = (U, balls) => {
    S.U = U; const flat = balls.filter((b) => Math.abs(b.p[2]) < R).map((b) => ({ ...b, p: [b.p[0], b.p[1], b.p[2] * smooth(0.04, 0.09, Math.abs(b.p[2]))] })), now = U + flat.map((b) => b.p.map((v) => Math.round(v * 2000))).join(); if (now === key) return S; key = now;
    S.F = flow(U, flat); trace(S.F, mid); stream(S.F); room(S.F); S.balls = flat.map((b) => { const w = [0, 0]; slow(b.p[0], b.p[1], w); return { p: b.p, r: Math.sqrt(Math.max(0, R * R - b.p[2] ** 2)), w }; }); return S;
  };
  // What the air does at x, y. v: speed aside and up, m/s; how much of it is the stream's; pressure; how long after the mouth the stream's air there comes; the share of the tube's air in it; how far the stream's eddies move it, as a share of what they do to the stream's own air. Just outside the stream the air sways in and out as each eddy passes.
  S.look = (x, y) => {
    const v = S.v; slow(x, y, v); for (const b of S.balls) { const dx = x - b.p[0], dy = y - b.p[1], r2 = dx * dx + dy * dy; if (r2 > 0.16) continue; const r = Math.sqrt(r2), g = 0.5 * (R / Math.max(r, R)) ** 3, m = 3 * (b.w[0] * dx + b.w[1] * dy) / (r2 || 1); v[0] -= g * (m * dx - b.w[0]); v[1] -= g * (m * dy - b.w[1]); }      // round the balls
    v[2] = v[3] = v[4] = v[5] = v[6] = 0; const a = (x - GL) / GS, b = Math.min(NY - 1.001, (y - LOW) / DY); if (a < 0 || b < 0 || a >= GX - 1) return v; const i = a | 0, j = Math.min(NY - 2, b | 0), f = a - i, g = b - j, o = j * GX + i, p = (1 - f) * (1 - g), q = f * (1 - g), r = (1 - f) * g, s = f * g, c = p * on[o] + q * on[o + 1] + r * on[o + GX] + s * on[o + GX + 1], get = (A) => p * A[o] + q * A[o + 1] + r * A[o + GX] + s * A[o + GX + 1], e = get(sway); if (e < 1e-3) return v; v[0] = v[0] * (1 - c) + get(vx); v[1] = v[1] * (1 - c) + get(vy); v[2] = c; v[3] = get(cp) * c; v[4] = get(at); v[5] = get(had); v[6] = e; return v;
  };
  return S;
}

// ---- the dots of the room's air, at one fineness. They are kept from picture to picture and carried by the flow. In the slice their number per liter, together with that of the tube's air, stays the same:
// where the flow thins them out, others come in through the faces of the slice, and where it crowds them, some leave.
const CAP = 7000, LOT = 5, FADE = 4;                       // LOT: dots in a cell of the net that counts them. FADE: how fast one comes or goes, shares a second on the screen
export const bright = (speed, cp) => mix(0.42, 1, smooth(0.01, 0.25, Math.max(speed, 3 * Math.abs(cp))));      // still air at the room's pressure is drawn dimmer
// A streak shows which way the air goes, and is longer where it is faster. At true length the room's air would have none, because it is about 100 times slower than the stream. So a slow bit's streak is drawn this many times longer.
export const longer = (speed) => Math.max(1, Math.max(speed, 0.004) ** -0.75);
export function crowd(seed) {
  const x = new Float32Array(CAP), y = new Float32Array(CAP), z = new Float32Array(CAP), a = new Float32Array(CAP), out = new Uint8Array(CAP), label = { c: 0, s: 0, r: 1 }, C = { x, y, z, a, out, n: 0, busy: false, cell: 0 }; let rnd = M.randomness(seed), was = null, count = new Float32Array(0), last = new Map();
  C.clear = () => { C.n = 0; was = null; last.clear(); rnd = M.randomness(seed); C.busy = false; };
  const add = (px, py, full) => { if (C.n >= CAP) return; const n = C.n++; x[n] = px; y[n] = py; z[n] = (rnd() - 0.5) * THICK; a[n] = full ? 1 : 0; out[n] = 0; };
  const drop = (n) => { const m = --C.n; x[n] = x[m]; y[n] = y[m]; z[n] = z[m]; a[n] = a[m]; out[n] = out[m]; };
  // out of the balls and the tube
  const p = [0, 0], head = [0, 0, 0], tail = [0, 0, 0], clear = (S, px, py) => { p[0] = px; p[1] = py; for (const b of S.balls) { const dx = px - b.p[0], dy = py - b.p[1], r2 = dx * dx + dy * dy; if (r2 < b.r * b.r) { const k = b.r * 1.002 / (Math.sqrt(r2) || 1e-6); p[0] = b.p[0] + dx * k; p[1] = b.p[1] + dy * k; } } if (p[1] < 0 && Math.abs(p[0]) < TUBE.ro) p[0] = (p[0] < 0 ? -1 : 1) * TUBE.ro; if (p[1] < TABLE) p[1] = TABLE; return p; };
  const open = (S, px, py) => { if (py < TABLE || (py < 0 && Math.abs(px) < TUBE.ro)) return 0; for (const b of S.balls) if ((px - b.p[0]) ** 2 + (py - b.p[1]) ** 2 < b.r * b.r) return 0; return 1; };
  // S: the slice; box: the left, right, low and high end of what is shown, m; many: dots in a cubic meter; dt: real seconds, sec: seconds on the screen, since the last picture; balls: as they are now
  C.go = (S, box, many, dt, sec, balls) => {
    const g = Math.sqrt(LOT / (many * THICK)), now = [Math.floor(box[0] / g) - 1, Math.floor(box[1] / g) + 1, Math.floor(Math.max(TABLE, box[2]) / g) - 1, Math.floor(box[3] / g) + 1], w = now[1] - now[0] + 1, h = now[3] - now[2] + 1; if (C.cell && Math.abs(g / C.cell - 1) > 0.01) C.clear(); C.cell = g;
    // a ball that moves pushes the air ahead of it aside, and the air closes in behind it
    for (const b of balls) { const o = last.get(b), q = [b.p[0], b.p[1]]; last.set(b, q); if (!o || Math.abs(b.p[2]) > R) continue; const dx = q[0] - o[0], dy = q[1] - o[1], d = Math.hypot(dx, dy); if (d < 1e-7 || d > 0.3) continue; const m = Math.min(12, Math.ceil(d / 0.01)), ux = dx / m, uy = dy / m; for (let k = 0; k < m; k++) { const cx = o[0] + ux * (k + 0.5), cy = o[1] + uy * (k + 0.5); for (let n = 0; n < C.n; n++) { const ex = x[n] - cx, ey = y[n] - cy, r2 = ex * ex + ey * ey; if (r2 > 0.16) continue; const r = Math.max(R, Math.sqrt(r2)), f = 0.5 * (R / r) ** 3, e = 3 * (ux * ex + uy * ey) / (r2 || 1); x[n] += f * (e * ex - ux); y[n] += f * (e * ey - uy); } } }
    for (const b of last.keys()) if (!balls.includes(b)) last.delete(b);
    // on with the flow
    if (dt > 0) for (let n = 0; n < C.n; n++) { let v = S.look(x[n], y[n]); const m = Math.min(12, Math.ceil(Math.hypot(v[0], v[1]) * dt / 0.008)) || 1, e = dt / m; for (let k = 0; k < m; k++) { if (k) v = S.look(x[n], y[n]); const u = x[n] + 0.5 * e * v[0], s = y[n] + 0.5 * e * v[1]; v = S.look(u, s); clear(S, x[n] + e * v[0], y[n] + e * v[1]); x[n] = p[0]; y[n] = p[1]; } }
    if (count.length < w * h) count = new Float32Array(w * h); count.fill(0, 0, w * h); C.busy = false;
    for (let n = C.n - 1; n >= 0; n--) { if (!dt) { clear(S, x[n], y[n]); x[n] = p[0]; y[n] = p[1]; } const i = Math.floor(x[n] / g) - now[0], j = Math.floor(y[n] / g) - now[2]; a[n] = out[n] ? a[n] - FADE * sec : Math.min(1, a[n] + FADE * sec); if (i < 0 || j < 0 || i >= w || j >= h || a[n] <= 0) { drop(n); continue; } if (a[n] < 1) C.busy = true; if (!out[n]) count[j * w + i]++; }
    // as many as belong there
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = (now[0] + i + 0.5) * g, Y = (now[2] + j + 0.5) * g, had = S.look(X, Y)[5]; let free = 0; for (let k = 0; k < 4; k++) free += open(S, X + (k & 1 ? 0.25 : -0.25) * g, Y + (k & 2 ? 0.25 : -0.25) * g) / 4; const want = LOT * free * (1 - had * (1 - smooth(0.80, 0.99, Y))), have = count[j * w + i];
      const fresh = !was || now[0] + i < was[0] || now[0] + i > was[1] || now[2] + j < was[2] || now[2] + j > was[3]; let more = fresh ? Math.floor(want + rnd()) : have < want - 1.2 ? 1 : 0;
      while (more-- > 0) for (let k = 0; k < 6; k++) { const px = (now[0] + i + rnd()) * g, py = (now[2] + j + rnd()) * g; if (open(S, px, py)) { add(px, py, fresh || sec > 1); if (a[C.n - 1] < 1) C.busy = true; break; } }
      if (have > want + 2.5) count[j * w + i] = -1;
    }
    for (let n = 0; n < C.n; n++) { const k = (Math.floor(y[n] / g) - now[2]) * w + Math.floor(x[n] / g) - now[0]; if (count[k] === -1 && !out[n]) { out[n] = 1; count[k] = 0; C.busy = true; } }
    was = now; return C;
  };
  // hands each dot that is in the box to put(from x, y, to x, y, z, pressure, strength). A: meters of air that have come out of the tube; blur: real seconds of motion in one picture
  C.show = (S, box, A, blur, put) => {
    const moved = (px, py, pz, when, to) => {      // with the stream's eddies
      const v = S.look(px, py); to[2] = v[3]; if (v[6] > 0.01) { const k = clamp(Math.round((py - LOW) / DY), 0, NY - 1), m = (S.left[k] + S.right[k]) / 2, half = Math.max(0.01, (S.right[k] - S.left[k]) / 2); label.c = clamp((px - m) / half, -1, 1); label.r = Math.abs(label.c); const e = swirl(S.U, label, when / S.U - v[4], py, STIRS[k] * v[6]); px += e[0]; py = Math.max(Math.min(py, 0.004), py + e[2]); }
      clear(S, px, py); to[0] = p[0]; to[1] = p[1];
    };
    for (let n = 0; n < C.n; n++) {
      if (x[n] < box[0] || x[n] > box[1] || y[n] < box[2] || y[n] > box[3]) continue; const v = S.look(x[n], y[n]), bx = x[n] - v[0] * blur, by = y[n] - v[1] * blur; moved(x[n], y[n], z[n], A, head); clear(S, bx, by); moved(p[0], p[1], z[n], A - S.U * blur, tail);
      const cp = v[3] || head[2] ? pressed(S.F, head[0], head[1], z[n], head[2]) : 0, dx = head[0] - tail[0], dy = head[1] - tail[1], speed = Math.hypot(dx, dy) / (blur * S.U), k = longer(speed); clear(S, head[0] - dx * k, head[1] - dy * k); put(p[0], p[1], head[0], head[1], z[n], cp, a[n] * smooth(THICK / 2, THICK / 2 - 0.004, Math.abs(z[n])) * bright(speed, cp));
    }
  };
  return C;
}
