// The dots of sunlight that fall through the cut leaf at the Tissue and Cells scales, in micrometres. No WebGL, so Node
// can test it (tests/maple/model.mjs).
//
// Each dot stands for a little sunlight of one wavelength. It sets out with a lot drawn for how far it gets (an optical
// depth, from the exponential law, which does not depend on the pigments). As it reaches the top of each layer, the tall
// cells and then the loose cells, the pigments of the date shown decide: it is taken in there if its lot is used up in that
// layer, by chlorophyll or carotenoids at a chloroplast or by anthocyanin in a vacuole, with the chances the model gives
// that wavelength (model.js, thickness). The rest comes out underneath. So when the date changes, a dot keeps an old fate
// for at most the time it takes to cross one layer.
//
// How many dots fall goes with the light reaching the leaf on that date (k, a share of the year's most: lightAt in
// model.js). A dot that has finished waits before it sets out again: not at all in the most light of the year, longer
// the less light there is.
import { thickness, wavelengthRGB, bright, encode, clamp, mix } from './model.js?v=c55b1873';
import { rng, qrot, qconj } from './gl.js?v=c55b1873';

// how many at most, where along the wall, from and to what height, micrometres a second, a dot's radius, seconds a flash lasts;
// where a dot meets the tall cells and the loose cells (the tall cells stand 41 um tall about the leaf's middle; the loose cells begin right under them)
export const DOT = { n: 120, x: [-75, 155], top: 62, end: -128, v: 27, r: 2.7, die: 0.45, tall: 41 / 2 - 1.5, loose: -41 / 2 - 0.5 };
export const SHARE = { chl: 0.7, car: 0.7, anth: 0.83 };  // how much of each pigment is in the tall cells; the rest is in the loose cells below
export const PIGS = ['chl', 'car', 'anth'];
const FALL = (DOT.top + 15 - DOT.end) / DOT.v;             // about how long a dot takes to fall through
// The chance that a waiting dot sets out in the next dt seconds, when the light is k of the year's most and a dot is in flight for `fall` seconds.
export const wakeChance = (dt, k, fall) => k >= 1 ? 1 : k <= 0 ? 0 : 1 - Math.exp(-dt * k / ((1 - k) * fall));

// Where a line straight down at (x, y) meets a chloroplast { p, q, h } (its middle, how it is turned, its half sizes): the height of the middle of
// the part inside it, or null if it misses. INSIDE: how much of the chloroplast counts, so that a line that only grazes its rim is a miss.
const INSIDE = 0.85;
export function meets({ p, q, h }, x, y) {
  const o = qrot(qconj(q), [x - p[0], y - p[1], 0]), v = qrot(qconj(q), [0, 0, 1]); let a = 0, b = 0, c = -INSIDE * INSIDE;
  for (let k = 0; k < 3; k++) { a += (v[k] / h[k]) ** 2; b += o[k] * v[k] / h[k] ** 2; c += (o[k] / h[k]) ** 2; }
  return b * b < a * c ? null : p[2] - b / a;
}

// lane: the front row of cells, { tall: [...], loose: [...] } (sunLane in world.js). lightNow(): k.
export function makeSunlight(lane, lightNow, seed = 311) {
  const RS = rng(seed), beams = Array.from({ length: DOT.n }, () => ({ idle: true })), WAYS = 16;
  // The ways down through one tall cell. Each is a line that passes through three of that cell's chloroplasts or more, one of them near the top, and,
  // if there is one to be had, through a chloroplast of the loose cells below. tall: the heights at which it meets the cell's chloroplasts, from the
  // top; loose: the same below, with the cell each is in. Where no loose cell lies below, nothing takes the light in there.
  const RW = rng(seed + 1), down = (l) => l.filter((c) => c.z !== null).sort((a, b) => b.z - a.z);
  for (const cell of lane.tall) {
    if (cell.x < DOT.x[0] - 20 || cell.x > DOT.x[1] + 20) continue;
    const under = lane.loose.filter((c) => Math.abs(c.x - cell.x) < cell.r + c.r + 1), near = cell.plast.filter((c) => c.p[1] < cell.y), low = under.flatMap((c) => c.plast).filter((c) => Math.hypot(c.p[0] - cell.x, c.p[1] - cell.y) < cell.r + 1), both = [], one = [];
    for (let n = 0; n < 900 && both.length < WAYS; n++) {
      const from = n % 4 && low.length ? low : near, c = from[Math.floor(RW() * from.length)], x = c.p[0] + (RW() - 0.5) * 2 * c.h[1], y = c.p[1] + (RW() - 0.5) * 2 * c.h[1];
      if (Math.hypot(x - cell.x, y - cell.y) > cell.r - 0.2) continue;
      const tall = down(cell.plast.map((q) => ({ z: meets(q, x, y) }))).map((q) => q.z); if (tall.length < 3 || tall[0] < DOT.tall / 2) continue;
      const below = under.filter((b) => Math.hypot(x - b.x, y - b.y) < b.r - 0.3), loose = down(below.flatMap((b) => b.plast.map((q) => ({ z: meets(q, x, y), cell: b })))); (loose.length ? both : one).push({ x, y, cell, tall, loose });
    }
    cell.ways = both.length ? both : one.slice(0, WAYS);
  }
  const lit = lane.tall.filter((c) => c.ways && c.ways.length);
  function fresh(b) {                                      // a dot sets out above the leaf, over one of the front row of tall cells
    b.idle = false; b.l = 400 + 300 * RS(); b.c = bright(wavelengthRGB(b.l), 1.7).map(encode); b.dying = 0; b.kind = ''; b.stage = 0;
    const at = mix(DOT.x[0], DOT.x[1], RS()); let cell = lit[0]; for (const c of lit) if (Math.abs(c.x - at) < Math.abs(cell.x - at)) cell = c;
    b.way = cell.ways[Math.floor(RS() * cell.ways.length)]; b.x = b.way.x; b.y = b.way.y; b.z = b.z0 = DOT.top + RS() * 30; b.end = DOT.end;
    b.u = -Math.log(1 - RS()); b.pick = RS();
  }
  // The dot reaches the top of a layer (stage 0: the tall cells, 1: the loose cells): whether it is taken in there is decided now, and if so at which
  // chloroplast on its way down, or where in the vacuole. The sooner its lot is used up, the higher that is.
  function meet(b, p) {
    const up = b.stage === 0, { cell, tall, loose } = b.way, t = thickness(p, b.l), part = PIGS.map((k) => t[k] * (up ? SHARE[k] : 1 - SHARE[k])), sum = part[0] + part[1] + part[2];
    b.stage = up ? 1 : 2;
    if (!up && !loose.length) return;
    if (b.u >= sum) { b.u -= sum; return; }                // it gets through this layer
    let r = b.pick * sum, k = 0; while (k < 2 && r >= part[k]) { r -= part[k]; k++; }
    b.kind = PIGS[k]; b.stage = 2; const far = b.u / sum;
    if (up) {
      const depth = mix(DOT.tall, -DOT.tall, far);
      const end = Math.sqrt(cell.r ** 2 - (b.x - cell.x) ** 2 - (b.y - cell.y) ** 2) - 0.2;     // the vacuole's ends are round
      b.end = k === 2 ? clamp(depth, cell.z0 - end, cell.z1 + end) : tall.reduce((a, z) => Math.abs(z - depth) < Math.abs(a - depth) ? z : a);
    } else {
      const at = loose[Math.floor(far * loose.length)], c = at.cell;
      b.end = k === 2 ? c.z + mix(0.95, -0.95, far * loose.length % 1) * Math.sqrt(c.r ** 2 - (b.x - c.x) ** 2 - (b.y - c.y) ** 2) : at.z;
    }
    b.end = Math.min(b.end, b.z);
  }
  let started = false;
  // Moves the light on by dt seconds. p: the followed leaf's pigments. onOut(b): called for each dot that comes out under the leaf.
  function step(dt, p, onOut) {
    if (!started) { started = true; for (const b of beams) if (RS() < lightNow()) fresh(b); for (let i = 0; i < 400; i++) step(0.05 * (0.5 + RS()), p); }   // run on unseen first, so that the light is already falling all the way down when it is first shown
    const w = wakeChance(dt, lightNow(), FALL);
    for (const b of beams) {
      if (b.idle) { if (RS() < w) fresh(b); continue; }
      if (b.dying) { b.dying += dt / DOT.die; if (b.dying >= 1) b.idle = true; continue; }
      b.z -= dt * DOT.v;
      if (b.stage === 0 && b.z <= DOT.tall) meet(b, p);
      if (b.stage === 1 && b.z <= DOT.loose) meet(b, p);
      if (b.z > b.end) continue;
      if (b.kind && p[b.kind] > 0.001) { b.z = b.end; b.dying = 1e-6; } else if (b.kind) { b.kind = ''; b.end = DOT.end; } else { b.idle = true; if (onOut) onOut(b); }
    }
  }
  return { beams, step };
}
