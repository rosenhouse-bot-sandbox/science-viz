// Colored shadows: which photons are drawn on their way, for one view. A set is a number of streaks that all lie in the slice and repeat after a while, each time along another way.
// The first set covers the whole room. Closer in, sets that hold more of the photons there take over, so that there are always some to see. On the wall itself the last set holds every one.
import * as M from './model.js?v=80a78aef';
const { START, SLAB, RAIN, C, WALL, smooth, clamp } = M;
export const MOST = 1.72;                     // the most light that a lamp sends anywhere on the wall, against a lamp at START at the place where it points
// n: how many streaks. r: half the width and height of the part of the wall that they go to. most: how far from the chip they are followed. back: or how far before the wall they start. out: how far they are followed after it. close: the height of the view that the set is made for. Meters.
export const SETS = [
  { n: 2400, r: [WALL.w / 2, SLAB], most: 3.95, period: 3.95, out: 0.30, close: 3 },
  { n: 4800, r: [WALL.w / 2, SLAB], most: 0.75, period: 0.76, out: 0, close: 0.16 }, { n: 2700, r: [WALL.w / 2, SLAB], most: 0.055, period: 0.056, out: 0, close: 0.012 }, { n: 1800, r: [WALL.w / 2, SLAB], most: 0.0045, period: 0.0046, out: 0, close: 0.001 }, { n: 1800, r: [WALL.w / 2, SLAB], most: 0.00045, period: 0.00046, out: 0, close: 0.0001 },
  { local: true, n: 4200, r: [0.65, SLAB], back: 1.6, out: 0.35, close: 0.75 }, { local: true, n: 2200, r: [0.12, 1.5 * SLAB], back: 0.3, out: 0.09, close: 0.13 }, { local: true, n: 3000, r: [0.027, 2 * SLAB], back: 0.06, out: 0.024, close: 0.026 }, { local: true, n: 4200, r: [0.018, 0.016], back: 0.026, out: 0.015, close: 0.011 }, { local: true, every: true, back: 0.0095, out: 0.0075, close: 0.0046 },
];
const lingers = (s, z) => (s.local ? Math.min(0.5 * M.pace(z) * C, s.back / 3) : 1), periodOf = (s, z) => s.period || s.back + Math.max(s.out, 3.4 * lingers(s, z));
const patch = (r) => 4 * r[0] * r[1] * RAIN[0] * MOST;      // photons a second that one lamp could send there, at most
export const standsFor = (s, z) => patch(s.r) * periodOf(s, z) / C / (s.n / 3);      // how many photons one streak of a set stands for
// near: the wall's part that is seen at the last stop: how high the view is there (m), and what it takes in, for a view 1 m high: the middle (from the chosen place), half the size, and how much its lower edge climbs to the right. Here about what a desktop shows.
const NEAR = { high: 0.0044, mid: [0, 0], r: [0.85, 0.7], lean: 0.37 };
const MOVE = 1.6, ALL = 36000;      // the last set reaches as far as a view up to this many times larger takes in, as long as that needs no more streaks than this
// o: the zoom z, the time t in seconds, the chosen place, how far up each lamp is, where the hand's shadow is, how high the view is (m), and the screen's dots for each pixel
export function flights({ z, t, spot, on, shadow, high, near = NEAR, dpr }) {
  const out = []; if (on.every((v) => v < 0.02)) return out;
  const every = SETS[SETS.length - 1], move = clamp(Math.sqrt(ALL * C / periodOf(every, 4) / 3 / patch(near.r)) / near.high, 1.15, MOVE), big = move * near.high, near4 = smooth(0.1 * Math.log(move), Math.log(move), Math.log(high / near.high));      // near4: 0 at the last stop, where only the last set is left, and 1 a little farther out
  SETS.forEach((s, seed) => {
    if (seed && (z < 2) === !!s.local) return; const l = Math.log(high / s.close), show = s.every ? 1 - near4 : (seed ? 1 - smooth(Math.log(s.local ? 1.15 : 2.5), Math.log(s.local ? 2.3 : 5), l) : 1) * smooth(-Math.log(5.5), -Math.log(3), l) * (s.local ? near4 : 1); if (show <= 0.01) return;
    const period = periodOf(s, z), r = s.every ? near.r.map((v) => v * big) : s.r, off = s.every ? near.mid.map((v) => v * big) : [0, 0], n = s.every ? 3 * Math.ceil(patch(r) * period / C) : s.n, far = t * C / period;
    out.push({ local: !!s.local, seed, n, r, mid: [(s.local ? (s.close > 0.5 ? shadow : spot[0]) : 0) + off[0], spot[1] + off[1]], lean: s.every ? near.lean : 0, on: on.map((v, i) => (v < 0.02 ? 0 : v / START * RAIN[i] / RAIN[0] / MOST)), turn: Math.floor(far) % 65536, step: far % 1, period, back: s.back || 1, out: s.out, most: s.most || period, linger: lingers(s, z), speck: s.local && s.close < 0.5 ? 0.0125 * s.close : 0, flash: 0.9, show, width: (s.every ? 2 : 1.6) * dpr, tail: (s.every ? 26 : 14) * dpr });
  });
  return out;
}
