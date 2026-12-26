// Plasma globe: the last two scales. Beside the tip of a streamer: electrons, the atoms they were knocked off, and the atoms that
// stay whole. Then a single electron that hits a xenon atom. Everything here is worked out from the time alone.
import * as M from './model.js?v=c81e4d9c';
const { clamp, mix, smooth, hash } = M;
const NM = 1e-7, CELL = M.SPACING_NM * NM, PAIR = CELL * Math.cbrt(M.ONE_IN), F = 8;      // cm: from one atom to the next, and from one free electron to the next
const h3 = (x, y, z, k) => hash((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(k, 2654435)) | 0);
export const ELECTRON = [1.1, 0.62, 0.045], ION = [0.95, 0.075, 0.045], WHOLE = [0.24, 0.31, 0.50], XENON = [0.07, 0.26, 0.95], NEON = [0.80, 0.235, 0.040];

// ---- beside the tip. What a dot stands for grows with the view, so that there are always enough to see and never too many: each step
// out is twice as far between dots, and 8 times as many atoms (or electrons) in each.
export const steps = (cell, h, near, far) => { const out = [], k0 = Math.max(0, Math.floor(Math.log2(near * h / cell))); for (let k = k0; k < k0 + 7; k++) { const c = cell * 2 ** k; if (c > far * h) break; const x = c / h, w = smooth(near, near * 1.8, x) * (1 - smooth(far * 0.62, far, x)); if (w > 0.01 || (k === 0 && x >= near)) out.push([k, c, k === 0 ? 1 - smooth(far * 0.62, far, x) : w]); } return out; };
const AHEAD = 0.012, NEARBY = 0.022, LEFT = 0.10;      // cm: how far ahead of the tip atoms begin to lose electrons, and how near it the field is strong. LEFT: the share still free when the next pulse comes. All three are the page's own.
export const DRIFT = M.DRIFT_KMS * 0.1, PULL = 3.2;       // cm/µs: electrons in the streamer, and more of it close to the tip
const back = (tau) => (tau >= 0 ? 1 - Math.exp(-tau) : 0);
// How far an electron has moved toward the ball, cm. now: µs since the tip passed its atom; born: the same at the moment it came free.
export function moved(now, born, v) {
  const L = NEARBY / v, near = (t) => (t < 0 ? L * Math.exp(t / L) : L * (1 + back(t / L)));      // the integral of the field near the tip, before it and behind it
  const flow = (t) => { const on = 3.0; return t < 0 ? 0.15 * t + 0.04 * (Math.exp(t / 0.08) - 1) : on * back(t / on); };      // ahead of the tip the field is weaker, and grows as it comes; behind it the field dies with the voltage's jump
  return DRIFT * (flow(now) - flow(born)) + PULL * 0.2 * (near(now) - near(born));
}
// How far the electrons that were left over have moved since the voltage began to jump, LEAD before the tip came. The other half of the
// cycle pushes them back, slowly.
const LEAD = 0.5;
export const swung = (t, v) => { t -= Math.floor((t + LEAD) / M.PERIOD) * M.PERIOD; return moved(t, -LEAD, v) * (1 - smooth(5, M.PERIOD - LEAD, t)); };
// The atom and electron with this id: null if the two are together now, as a whole atom. ds: how far along the streamer the atom is from
// the middle of the view. now: µs since the tip passed the middle of the view.
export function pair(id, now, v, ds) {
  const stays = hash(id * 5 + 1) < LEFT, t = now - ds / v; if (stays) return { x: swung(t, v), a: 1, stays };
  const born = Math.log(1 - 0.98 * hash(id * 5 + 2)) * AHEAD / v, life = 0.6 + 7 * hash(id * 5 + 3); if (t < born || t > life) return null;
  return { x: moved(t, born, v) * (1 - smooth(life - 0.5, life, t)), a: smooth(0, 0.004, t - born) * (1 - smooth(life - 0.12, life, t)) };      // one that ends goes back to an atom that lost one, and the two make a whole atom
}
const STREAM = 0.006;      // cm. Where dots are closer together than this, an electron leaves the picture at once, so the electrons are drawn as a stream that drifts past, as many as there are atoms that lost one.
// Fills b with [x, y, z from the camera, kind x 100 + size, r, g, b, strength]. T, A, B: along the streamer and the two ways across it.
export function beside(b, at, max, V, o) {
  let n = at; const { h, cam, F0, W, H, fw, rt, up, sizeAtom, sizeE } = V, D = h * 0.75, put = (x, y, z, k, c, a) => { if (n >= max) return; const q = n * F; b[q] = x; b[q + 1] = y; b[q + 2] = z; b[q + 3] = k; b[q + 4] = c[0]; b[q + 5] = c[1]; b[q + 6] = c[2]; b[q + 7] = a; n++; };
  const off = [F0[0] - cam[0], F0[1] - cam[1], F0[2] - cam[2]], see = (x, y, z) => { const e = x * fw[0] + y * fw[1] + z * fw[2]; if (Math.abs(e) > D) return 0; const s = V.dist / (V.dist + e); return Math.abs((x * rt[0] + y * rt[1] + z * rt[2]) * s) < W && Math.abs((x * up[0] + y * up[1] + z * up[2]) * s) < H ? 1 - smooth(0.6 * D, D, Math.abs(e)) : 0; };
  const reach = (c) => Math.ceil(1.05 * Math.hypot(W, H) / c) + 1;
  if (o.whole > 0) for (const [k, c, s] of steps(CELL, h, 0.11, 0.38)) {
    if (k === 0) continue; const m = reach(c);      // the last step in is the atoms themselves
    for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) for (let l = -m; l <= m; l++) { const x = (i + h3(i, j, l, k * 3)) * c, y = (j + h3(i, j, l, k * 3 + 1)) * c, z = (l + h3(i, j, l, k * 3 + 2)) * c, q = see(x, y, z); if (q > 0) put(off[0] + x, off[1] + y, off[2] + z, sizeAtom, WHOLE, (0.55 + 0.45 * smooth(1e-4, 1e-5, h)) * q * s * o.whole); }
  }
  if (!(o.pairs > 0)) return n;
  const { T, A, B, v } = o, free = [], apart = 0.205 * Math.min(1, (1.35 * o.a / h) ** (2 / 3));      // from one dot to the next, as a share of the view, so that about as many are in it when it is wider than the streamer as when it is all inside
  const on = (d, p, r) => { const P = o.path(d); return [P[0] + A[0] * p + B[0] * r, P[1] + A[1] * p + B[1] * r, P[2] + A[2] * p + B[2] * r]; };
  const ion = (P, a) => { const q = see(P[0], P[1], P[2]) * a * o.pairs; if (q > 0) put(off[0] + P[0], off[1] + P[1], off[2] + P[2], 200 + sizeE, ION, q); }, electron = (P, a) => { const q = see(P[0], P[1], P[2]) * a * o.pairs; if (q > 0) free.push([off[0] + P[0], off[1] + P[1], off[2] + P[2], q]); };
  const thin = (id, p, r) => { const q = (p * p + r * r) / (o.a * o.a); return hash(id + 9) > 1 / ((1 + q) * (1 + q)) ? -1 : q; };      // the streamer thins out sideways
  for (const [k, c, s] of steps(PAIR, h, 0.63 * apart, 2.0 * apart)) {
    const m = reach(c), w = Math.min(m, Math.ceil(3.2 * o.a / c) + 1);      // w: how far the streamer goes sideways
    if (c < STREAM) {
      // too quick to follow while time is hurried on: the dots thin out rather than jump about
      const X = swung(o.now, v), i0 = Math.round(X / c), rush = Math.abs(swung(o.now + o.rate / 60, v) - X) / c, calm = 1 - smooth(0.25, 0.6, rush);
      for (let i = -m; i <= m; i++) for (let j = -w; j <= w; j++) for (let l = -w; l <= w; l++) {
        const one = (row, kind, back, draw) => { const id = Math.floor(h3(row, j, l, k * 7 + 50 + kind) * 1e8), d = (row + h3(row, j, l, k * 7 + 51)) * c - back, p = (j + h3(row, j, l, k * 7 + 52 + kind)) * c, r = (l + h3(row, j, l, k * 7 + 53 + kind)) * c; if (thin(id, p, r) < 0) return; const e = pair(id, o.now, v, 0); if (e) draw(on(d, p, r), s * e.a * (kind ? calm : 1)); };
        one(i, 0, 0, ion); one(i + i0, 300, X, electron);
      }
      continue;
    }
    // atoms outside the picture count too: their electrons drift in. Slices of the streamer that neither lie in the picture nor send electrons into it are passed over
    const far = Math.ceil(Math.max(0, swung(o.now, v), swung(o.now + 1.2 * h / v, v)) / c), round = (3.2 * o.a / c + 1) ** 2;
    for (let i = -m; i <= m + far; i++) { if (i > m + 1) { const at = i * c - swung(o.now - i * c / v, v); if (at > (m + 2) * c || at + 0.08 < -(m + 2) * c) continue; } for (let j = -w; j <= w; j++) for (let l = -w; l <= w; l++) {
      if (j * j + l * l > round) continue; const p = (j + h3(i, j, l, k * 7 + 52)) * c, r = (l + h3(i, j, l, k * 7 + 53)) * c, id = Math.floor(h3(i, j, l, k * 7 + 50) * 1e8), q2 = thin(id, p, r); if (q2 < 0) continue; const ds = (i + h3(i, j, l, k * 7 + 51)) * c;
      const e = pair(id, o.now - q2 * o.a * o.lag, v, ds); if (!e) continue; const g = e.stays ? 0.55 * c : 0;
      if (i <= m + 1) ion(on(ds, p, r), s * e.a); electron(on(ds - e.x + g * (hash(id + 4) - 0.5), p + g * (hash(id + 5) < 0.5 ? -1 : 1), r + g * (hash(id + 6) - 0.5)), s * e.a);
    } }
  }
  for (const p of free) put(p[0], p[1], p[2], 100 + sizeE, ELECTRON, p[3]);      // electrons on top
  return n;
}

// ---- the atoms. Places are nm from the xenon atom that is hit: across the view, up it and away from the viewer.
const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((q) => q / l); };
export const SHARE = 0.10;                                    // xenon atoms among those drawn. The real share was not measured.
const GUARD = [-2.35, -1.55, 0], START = [-6.6, 1.9, 0];      // the neon atom that the electron glances off, and where the electron comes in
const TURN = (() => { const n = unit(add(unit(add(START, GUARD, -1)), unit(add([0, 0, 0], GUARD, -1)), 1)); return add(GUARD, n, M.NE.r); })(), IN = unit(add([0, 0, 0], TURN, -1)), HIT = IN.map((q) => -q * M.XE.r);
export const PLACES = { GUARD, START, TURN, HIT };
export const BIG = 0.90;                                      // nm: how far out the lifted electron is found, from the energy that still holds it: 1.5 x 0.0529 nm x 13.6 eV / (12.13 - 11.05 eV)
const LOW = 1.5 * 0.0529 * 13.606 / (M.XE.free - M.XE.low);      // nm: the same, after it has fallen part of the way back
let gas = null;
export function atoms() {      // the gas round it: one atom to a cell, xenon and neon mixed at random
  if (gas) return gas; gas = [{ p: [0, 0, 0], xe: true, hit: true }, { p: GUARD, xe: false }]; const d = M.SPACING_NM, R = 13;      // the rows of cells are turned from the view, so that they do not show as rows
 
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let l = -R; l <= R + 4; l++) { const a = (i + 0.12 + 0.76 * h3(i, j, l, 901)) * d, c = (j + 0.12 + 0.76 * h3(i, j, l, 902)) * d, e = (l + 0.12 + 0.76 * h3(i, j, l, 903)) * d, p = [0.79 * a - 0.48 * c + 0.38 * e, 0.61 * a + 0.62 * c - 0.49 * e, 0.62 * c + 0.78 * e]; if (p[2] < -4.4 || p[2] > 36 || len(p) < 2.6 || len(add(p, GUARD, -1)) < 2.0) continue; if (Math.abs(p[2]) < 1.1 && p[0] > -8 && p[0] < 8 && Math.abs(p[1]) < 5) p[2] += p[2] < 0 ? -1.6 : 1.6; gas.push({ p, xe: h3(i, j, l, 904) < SHARE }); }
  return gas;
}
// One try, played over seconds on the screen. The clock runs at FS femtoseconds a second, except while it skips ahead.
export const FS = 3; const OUT_BOUNCE = unit([0.35, -0.93, 0.1]), OUT_LIGHT = unit([0.80, 0.58, 0.1]), OUT_A = unit([0.86, 0.36, 0.1]), OUT_B = unit([0.52, -0.82, -0.1]);
const NEXT = 0.6;      // s on the screen: the skip to the next electron
export function tryOf(eV) {
  const kind = M.outcome(eV), v = M.speedOf(eV), d1 = len(add(TURN, START, -1)), d2 = len(add(HIT, TURN, -1)), hit = (d1 + d2) / v / FS, rest = kind === 'light' ? eV - M.XE.lit : kind === 'free' ? (eV - M.XE.free) / 2 : eV, v2 = M.speedOf(rest), away = 7.5 / v2 / FS;
  const skipAt = hit + (kind === 'light' ? 1.8 : away), skip = kind === 'bounce' ? 0 : 1.5;
  return { eV, kind, v, v2, hit, rest, skipAt, skip, end: skipAt + skip + (kind === 'bounce' ? 0.4 : 1.6) + NEXT, d1, d2 };
}
const along = (r, d) => (d < r.d1 ? add(START, unit(add(TURN, START, -1)), d) : add(TURN, IN, Math.min(r.d2, d - r.d1)));
export function moment(r, q) {
  const e = [], xe = { ion: 0, big: 0, glow: 0, size: M.XE.r }, ago = q - r.hit, last = clamp((q - r.end + NEXT) / NEXT, 0, 1); let skipping = q > r.skipAt && q < r.skipAt + r.skip ? r.kind : last > 0 ? 'next' : '', k = r.skip ? clamp((q - r.skipAt) / r.skip, 0, 1) : 0;
  if (ago < 0) { const d = q * FS * r.v; for (let i = 0; i < 9; i++) if (d - i * 0.13 > 0) e.push([along(r, d - i * 0.13), i]); }
  else {
    const hurry = 1 + 60 * k * k + 40 * last, d = ago * FS * r.v2 * hurry, dirs = r.kind === 'bounce' ? [OUT_BOUNCE] : r.kind === 'light' ? [OUT_LIGHT] : [OUT_A, OUT_B];
    if (d < 14) for (const u of dirs) for (let i = 0; i < 9; i++) { const g = i * 0.13 * Math.min(1, r.v2 / 1.2); if (d - g > 0) e.push([add(HIT, u, d - g + (len(add(HIT, u, 0.4)) < M.XE.r ? 0.45 * Math.min(1, d) : 0)), i]); }
    if (r.kind === 'light') { const fall = smooth(0.62, 0.86, k); xe.big = smooth(0, 0.10, ago) * (1 - smooth(0.3, 0.9, last)); xe.size = mix(mix(M.XE.r, BIG, smooth(0, 0.18, ago)), mix(LOW, M.XE.r, smooth(0.3, 0.9, last)), fall); xe.glow = smooth(0.62, 0.72, k) * (1 - smooth(0.80, 1, k)); }
    if (r.kind === 'free') { xe.ion = 1 - smooth(0.90, 0.94, k); if (k > 0.25 && k < 0.94) { const c = (k - 0.25) / 0.69, p = add([0, 0, 0], unit([-0.5, 0.85, 0.05]), 6.5 * (1 - c) ** 1.6); for (let i = 0; i < 5; i++) e.push([add(p, unit([-0.5, 0.85, 0.05]), i * 0.12), i]); } }
  }
  return { e, xe, skipping, done: q > r.end };
}
// atoms as balls: [x, y, z from the camera, radius, r, g, b, strength], far ones first
export function balls(b, max, V, m, on) {
  const { h, W, H, cam, F0, rt, up, fw, dist } = V, D = Math.max(h * 1.3, 1.6 * CELL), off = [F0[0] - cam[0], F0[1] - cam[1], F0[2] - cam[2]], list = [];
  for (const a of atoms()) {
    const x = a.p[0] * NM, y = a.p[1] * NM, z = a.p[2] * NM, s = dist / (dist + z); if (z < -0.62 * dist || z > D || Math.abs(x * s) > W + 3e-8 || Math.abs(y * s) > H + 3e-8) continue;
    const fog = a.hit ? 1 : z > 0 ? (1 - smooth(-0.1 * D, D, z)) ** 1.5 * 0.75 : 0.75, seen = z > 0 ? 1 : 1 - smooth(0.25 * dist, 0.6 * dist, -z), P = [0, 1, 2].map((c) => off[c] + rt[c] * x + up[c] * y + fw[c] * z), c = (a.xe ? XENON : NEON).map((q) => q * fog); list.push([z, P, (a.xe ? M.XE.r : M.NE.r) * NM, c, seen * on, a.hit]);
  }
  list.sort((p, q) => q[0] - p[0]); let n = 0; const put = (P, r, c, a) => { if (n >= max) return; const q = n++ * F; b[q] = P[0]; b[q + 1] = P[1]; b[q + 2] = P[2]; b[q + 3] = r; b[q + 4] = c[0]; b[q + 5] = c[1]; b[q + 6] = c[2]; b[q + 7] = a; };
  for (const [, P, r, c, a, hit] of list) { if (hit && m.xe.big > 0.01) put(P, m.xe.size * NM / 0.78, XENON.map((q) => q * (1 + 1.5 * m.xe.glow)), 2 + m.xe.big * a); put(P, hit ? r * (1 - 0.10 * m.xe.ion) : r, hit ? c.map((q) => q * (1 + 3 * m.xe.glow)) : c, Math.min(1, a)); if (hit && m.xe.glow > 0.01) put(P, 26 * NM, M.XE_LIGHT, 4 + 0.42 * m.xe.glow * a); }
  return n;
}
