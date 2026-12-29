// Colored shadows: the eyeball's shapes (millimeters) and its cones (micrometers), and which cone catches which photon.
// Each corner carries its place (3), which way it faces (3), its stuff, and two spares.
import * as M from './model.js?v=99e01544';
const { BALL, RETINA, CORNEA, IRIS, LENS_AT, CONE, mix, smooth } = M, D = Math.PI / 180;
export const STUFF = { white: 0, retina: 1, dark: 2, edge: 3, cut: 4, iris: 5, cornea: 6, lens: 7 };
const RIM = Math.acos(Math.sqrt(BALL * BALL - 5.8 ** 2) / BALL), FRONT = 62 * D;      // where the white meets the clear front, and where the retina ends, from the middle of the pupil

function grid(nu, nv, at, stuff, flip = false) {      // a sheet: at(u, v) gives the place, the way it faces and two spares
  const v = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n, a = 0, b = 0] = at(i / nu, j / nv); v.push(...p, ...n, stuff, a, b); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i, q = o + nu + 1; if (flip) idx.push(o, o + 1, q, o + 1, q + 1, q); else idx.push(o, q, o + 1, o + 1, q, q + 1); }
  return { v, idx };
}
function join(parts) { const v = [], idx = []; for (const p of parts) { const o = v.length / 9; for (const q of p.v) v.push(q); for (const i of p.idx) idx.push(i + o); } return { v: new Float32Array(v), i: new Uint32Array(idx) }; }
const dir = (t, a) => [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)], scaled = (d, r) => d.map((q) => q * r);

// The opening in the side that is left out, so that the inside shows: a rounded window. wide, high: half its size, as angles round the axis and along it.
export const WINDOW = { wide: 74 * D, high: 59 * D, mid: 91.5 * D, n: 4 };
const edgeAt = (t) => { const c = Math.cos(t), s = Math.sin(t), k = Math.pow(Math.abs(c) ** WINDOW.n + Math.abs(s) ** WINDOW.n, -1 / WINDOW.n); return [WINDOW.mid + WINDOW.high * s * k, WINDOW.wide * c * k]; };
export const inWindow = (theta, a) => (Math.abs(a) / WINDOW.wide) ** WINDOW.n + (Math.abs(theta - WINDOW.mid) / WINDOW.high) ** WINDOW.n < 1;

export function ball() {
  const turned = (r, a, b, stuff, n, out) => grid(128, n, (u, v) => { const d = dir(mix(a, b, v), 2 * Math.PI * u - Math.PI); return [scaled(d, r), scaled(d, out)]; }, stuff);
  // finer near the back pole, where the view goes in
  const back = (r, stuff, out) => grid(128, 60, (u, v) => { const d = dir(Math.PI - (Math.PI - FRONT) * Math.pow(1 - v, 1.6), 2 * Math.PI * u - Math.PI); return [scaled(d, r), scaled(d, out)]; }, stuff);
  const wall = grid(160, 1, (u, v) => { const t = 2 * Math.PI * u, [th, a] = edgeAt(t), [t2, a2] = edgeAt(t + 0.02), p = dir(th, a), q = dir(t2, a2), along = p.map((c, i) => q[i] - c), n = M.unit(M.cross(p, along)); return [scaled(p, mix(RETINA, BALL, v)), n.map((c) => -c), mix(RETINA, BALL, v)]; }, STUFF.edge);
  return join([turned(BALL, RIM, Math.PI, STUFF.white, 90, 1), back(RETINA, STUFF.retina, -1), turned(RETINA, RIM * 0.95, FRONT, STUFF.dark, 16, -1), wall]);
}
// the face of the cut through the back of the eye, at X = 0. Spare numbers: how far round from the pole (mm), how deep (µm behind the cones' tips)
export const cut = () => join([grid(160, 60, (u, v) => { const s = 2 * u - 1, y = Math.sign(s) * Math.abs(s) ** 3 * 9, w = v < 0.25 ? mix(-300, 0, v / 0.25) : mix(0, 1150, ((v - 0.25) / 0.75) ** 1.8), t = Math.PI - Math.abs(y) / RETINA, r = RETINA + w / 1000; return [[0, Math.sign(y || 1) * r * Math.sin(t), r * Math.cos(t)], [1, 0, 0], y, w]; }, STUFF.cut)]);
export const front = () => {
  const lens = (s, th) => grid(64, 24, (u, v) => { const a = 2 * Math.PI * u, q = v * Math.PI / 2, r = LENS_AT.r * Math.sin(q), z = s * th * Math.pow(Math.cos(q), 0.9); return [[r * Math.cos(a), r * Math.sin(a), LENS_AT.z + z], M.unit([Math.sin(q) * Math.cos(a) / LENS_AT.r, Math.sin(q) * Math.sin(a) / LENS_AT.r, s * Math.cos(q) / th])]; }, STUFF.lens);
  const iris = grid(128, 20, (u, v) => { const a = 2 * Math.PI * u, r = mix(M.PUPIL / 2, IRIS.r, v); return [[r * Math.cos(a), r * Math.sin(a), IRIS.z + 0.35 * Math.sin(v * Math.PI) ], M.unit([0.15 * Math.cos(a), 0.15 * Math.sin(a), 1]), r, a]; }, STUFF.iris);
  return { iris: join([iris]), lens: join([lens(1, LENS_AT.front), lens(-1, LENS_AT.back)]), cornea: join([grid(96, 24, (u, v) => { const t = Math.asin(5.8 / CORNEA.r) * v, d = dir(t, 2 * Math.PI * u); return [[d[0] * CORNEA.r, d[1] * CORNEA.r, CORNEA.z + d[2] * CORNEA.r], d]; }, STUFF.cornea)]) };
};

// ---- the cones. A turned shape: the wide inner part takes the light in, and the thin outer part behind it holds the pigment that catches it.
const PROFILE = [[0.0, -1.2], [0.55, -1.0], [0.95, 0.2], [1.25, 2.5], [CONE.r, 7], [CONE.r, 19], [1.32, 25], [0.98, CONE.inner - 1], [0.86, CONE.inner + 1], [0.84, 40], [0.78, 55], [CONE.rOuter, CONE.outer - 2], [0.4, CONE.outer], [0, CONE.outer + 0.2]];
export function cone(sides, coarse = false) {
  const P = coarse ? [0, 2, 4, 5, 7, 9, 11, 13].map((i) => PROFILE[i]) : PROFILE;
  return join([grid(sides, P.length - 1, (u, v) => { const i = Math.round(v * (P.length - 1)), a = 2 * Math.PI * u, [r, w] = P[i], p = P[Math.max(0, i - 1)], q = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; return [[r * Math.cos(a), r * Math.sin(a), w], [n[0] * Math.cos(a), n[0] * Math.sin(a), n[1]]]; }, 0)]);
}
export const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
// The patch that is drawn cone by cone: a nearly even honeycomb behind the cut (X below 0), wide enough to fill the view from where it comes in. The first ones are nearest.
export function mosaic() {
  const r = rng(11), out = [], g = CONE.gap, h = g * Math.sqrt(3) / 2;
  for (let j = 0; j < 80; j++) for (let i = -58; i <= 58; i++) { const x = -g * 0.5 - j * h, y = (i + (j % 2) / 2) * g; out.push([x + (r() - 0.5) * 0.9, y + (r() - 0.5) * 0.9]); }
  out.sort((a, b) => Math.hypot(a[0] * 1.2, a[1]) - Math.hypot(b[0] * 1.2, b[1]));
  // S cones keep apart from each other; L and M come in no order
  const cones = []; for (const p of out) { let k = r() < M.SHARE[0] / (M.SHARE[0] + M.SHARE[1]) ? 0 : 1; if (r() < M.SHARE[2] * 1.9 && !cones.some((c) => c.k === 2 && Math.hypot(c.x - p[0], c.y - p[1]) < g * 3.1)) k = 2; cones.push({ x: p[0], y: p[1], k }); }
  return cones;
}

// ---- photons. They come one by one, at the rate the lamps give, and each is caught by the pigment of the cone it goes down, or goes past it into the dark layer behind.
const TILT = M.PUPIL / 2 / M.FOCAL;      // how far off straight the light from the edge of the pupil comes in
export function photons(cones, shown, seed = 5) {
  const r = rng(seed), live = [], LIFE = 0.32; let due = 0;
  const glow = new Float32Array(cones.length), tally = [0, 0, 0], sent = [0, 0, 0];
  return { live, glow, LIFE, tally, sent,
    // dt: seconds on the screen. mix: how much of each lamp's light, or alone()'s { nm, rate } for light of one wavelength
    run(dt, amount, one) {
      for (let i = 0; i < shown; i++) glow[i] *= Math.exp(-dt / 0.16); for (let i = live.length - 1; i >= 0; i--) { live[i].age += dt; if (live[i].age > LIFE) live.splice(i, 1); }
      const by = one ? [one.rate] : M.arrivals(amount), all = by.reduce((a, b) => a + b, 0) / M.SLOW * shown; due += all * dt; if (all <= 0) { due = 0; return; }
      for (; due >= 1; due--) {
        let q = r() * by.reduce((a, b) => a + b, 0), lamp = 0; while (lamp < by.length - 1 && q > by[lamp]) q -= by[lamp++]; const nm = one ? one.nm : M.LAMPS[lamp].nm + (r() + r() + r() - 1.5) * M.LAMPS[lamp].wide * 0.9, i = Math.floor(r() * shown), c = cones[i], p = M.chance(nm, c.k), caught = r() < p, a = 2 * Math.PI * r(), t = TILT * Math.sqrt(r());
        const deep = 1 - 10 ** -(c.k === 2 ? 0.4 : 0.5), w = caught ? mix(CONE.inner + 2, CONE.outer - 3, -Math.log10(1 - r() * deep) / (c.k === 2 ? 0.4 : 0.5)) : CONE.outer + 6 + 5 * r(), s = Math.sqrt(r()) * 0.9, b = 2 * Math.PI * r();
        live.push({ i, nm, lamp: one ? -1 : lamp, caught, w, x: c.x + s * Math.cos(b), y: c.y + s * Math.sin(b), dx: t * Math.cos(a), dy: t * Math.sin(a), ex: c.x + 0.3 * Math.cos(b), ey: c.y + 0.3 * Math.sin(b), age: 0 }); sent[c.k]++; if (caught) { glow[i] = Math.min(1.6, glow[i] + 1); tally[c.k]++; }
      }
    } };
}
