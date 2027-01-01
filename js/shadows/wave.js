// Colored shadows: the light inside a lamp's chip. A slice through its layers, a few micrometers across, as a grid of points. The light's electric field at each point follows
// Maxwell's equations, step by step: it slows in the crystal, comes back from the mirror, and bends or turns back at the rough face. No drawing here. Micrometers and femtoseconds.
import { LAYER, INDEX, DROP, LAMPS, C, train, clamp, mix } from './model.js?v=8d01f04c';
export const GRID = { d: 0.018, ns: 372, nx: 340, from: LAYER.mirror - 0.018 }, S = 0.9, DT = S * GRID.d / (C * 1e-9);      // the distance between points; how many along s and across; where s begins; a step in time
const EDGE = 38, rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// The crystal's rough face: ridges of uneven height. FACE holds how far it stands out at points STEP apart, and it repeats after 32 of them.
export const STEP = 0.36, FACE = (() => { const r = rng(4); return Array.from({ length: 32 }, (_, k) => (k % 2 ? 0.55 + 0.45 * r() : 0.25 * r())); })();
export const faceAt = (x) => { const u = x / STEP + 16, k = Math.floor(u), at = (n) => FACE[((n % 32) + 32) % 32]; return LAYER.face + LAYER.rough * (mix(at(k), at(k + 1), u - k) - 0.5); };
export const sAt = (i) => GRID.from + i * GRID.d, xAt = (j) => (j - (GRID.nx - 1) / 2) * GRID.d;

export function wave(lamp, seed = 1) {
  const { ns, nx } = GRID, n = ns * nx, E = new Float32Array(n), Hs = new Float32Array(n), Hx = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), keep = new Float32Array(n), r = rng(seed * 7 + lamp), omega = 2 * Math.PI * (C * 1e-9) / (LAMPS[lamp].nm / 1000), long = train(lamp);
  for (let j = 0; j < nx; j++) for (let i = 0; i < ns; i++) {
    const k = j * ns + i, s = sAt(i), index = s > faceAt(xAt(j)) ? DROP : INDEX[lamp], near = Math.max(0, EDGE - j, EDGE - (nx - 1 - j), EDGE - (ns - 1 - i)) / EDGE, loss = 0.16 * near ** 3;      // light that reaches the edge of the grid goes on out of it
    a[k] = i ? (1 - loss) / (1 + loss) : 0; b[k] = i ? S / (index * index) / (1 + loss) : 0; keep[k] = (1 - loss) / (1 + loss);
  }
  // electrons in the wells, each beside the hole that it can fall into. Only a few are kept: a real chip has thousands in this much of it.
  const pairs = []; while (pairs.length < 30) { const p = { x: mix(-2.7, 2.7, r()), s: mix(LAYER.wells + 0.03, LAYER.n - 0.03, r()), left: 1, at: null }; if (pairs.every((q) => Math.abs(q.x - p.x) > 0.11)) pairs.push(p); }
  const me = { lamp, E, t: 0, pairs, now: null, falls: 0, omega, long, on: true };      // on: whether a current runs
  const pick = () => { let list = pairs.filter((p) => p.left === 1 && Math.abs(p.x) < 1.25); if (!list.length) { for (const p of pairs) p.left = 1; list = pairs.filter((p) => Math.abs(p.x) < 1.25); } const p = list[Math.floor(r() * list.length)]; me.now = p; p.at = me.t + 1.15 * long; me.falls++; };
  const strength = (t) => Math.exp(-2 * Math.LN2 * (t / long) ** 2);      // of the field that the falling electron makes, against time
  // Its energy leaves with the wave, a little at a time: how much is left.
  const left = (t) => { const u = 2 * Math.sqrt(Math.LN2) * t / long, q = 1 / (1 + 0.47047 * Math.abs(u)), e = 1 - (0.3480242 * q - 0.0958798 * q * q + 0.7478556 * q ** 3) * Math.exp(-u * u); return clamp(0.5 - 0.5 * Math.sign(u) * e); };
  me.step = (count = 1) => {
    for (let c = 0; c < count; c++) {
      if (!me.now && me.on) pick();
      for (let j = 0; j < nx; j++) for (let k = j * ns, e = k + ns - 1; k < e; k++) Hx[k] = keep[k] * Hx[k] + S * (E[k + 1] - E[k]);
      for (let j = 0; j < nx - 1; j++) for (let k = j * ns, e = k + ns; k < e; k++) Hs[k] = keep[k] * Hs[k] - S * (E[k + ns] - E[k]);
      for (let j = 1; j < nx; j++) for (let k = j * ns + 1, e = j * ns + ns; k < e; k++) E[k] = a[k] * E[k] + b[k] * (Hx[k] - Hx[k - 1] - Hs[k] + Hs[k - ns]);
      const p = me.now; me.t += DT; if (!p) continue; const dt = me.t - p.at; E[Math.round((p.x / GRID.d) + (nx - 1) / 2) * ns + Math.round((p.s - GRID.from) / GRID.d)] += 0.55 * strength(dt) * Math.sin(omega * dt); p.left = left(dt);
      if (dt > 1.15 * long) { p.left = 0; me.now = null; }
    }
  };
  return me;
}
