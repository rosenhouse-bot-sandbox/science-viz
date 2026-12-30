// Floating balls: which dots of air are drawn, where, and in what color. A dot is a bit of the air that came out of the tube.
// The whole stream has one set of dots. As the view closes in on the underside of the lower ball, more sets come in, each a finer
// sample of the air that is in the view, and below about two centimeters they are single molecules (gas.js).
import * as M from './model.js?v=9b83c750';
import { flow, lines, trace, find, eddies, bit, LOW, TOP, NY, DY, STIRS } from './air.js?v=9b83c750';
import { slice, crowd, bright, longer } from './room.js?v=9b83c750';
import { gas, under } from './gas.js?v=9b83c750';
const { clamp, mix, smooth, hash, R } = M;
export const MAX = 18000, SIZE = 11;                        // dots at most, and numbers for each: from (3), to (3), color (3), strength, radius
const NEAR = [0.30, 0.15, 0.075, 0.0375];                  // heights of view that bring in the finer samples of the stream

const FAR = (h) => smooth(0.010, 0.020, h);                 // below this the single molecules take over from the bits of the stream

// ---- color. Pressure against the room's: orange is higher, blue lower. Close in: the kind of molecule.
export const HIGH = [1.0, 0.38, 0.10], EVEN = [0.86, 0.90, 1.0], LOWP = [0.20, 0.52, 1.0];      // as light, not as sRGB
export const KINDS = [[0.36, 0.56, 1.0], [1.0, 0.27, 0.22], [0.72, 0.42, 1.0]];                  // nitrogen, oxygen, argon
export const MARK = 2.5;                                  // the zoom at which the color of a molecule goes over from the pressure to its kind
const tint = [0, 0, 0]; export function byPressure(cp) { const t = cp > 0 ? smooth(0.0, 0.25, cp) : smooth(0.0, 0.16, -cp), c = cp > 0 ? HIGH : LOWP; for (let k = 0; k < 3; k++) tint[k] = EVEN[k] + (c[k] - EVEN[k]) * t; return tint; }

export function dots() {
  const out = new Float32Array(MAX * SIZE), base = lines(200, 1), finer = [], wide = []; const air = slice(), still = [0, 1, 2, 3, 4].map((k) => crowd(21 + k)); let F = null, key = '', cache = [], G = null, tail = 1; const D = { out, n: 0, get gas() { return G; }, get flow() { return F; } };
  // one set of dots of the stream: per is the meters of air between two dots on one line. It must not change while time runs, or every dot would jump.
  function sow(L, from, to, per, o) {
    const { P, U, A, blur, tone, r, box } = o; for (let i = 0; i < L.length; i++) {
      const l = L[i]; if (aside(l, box)) continue; const Ta = from(l) * U, Tb = to(l) * U, even = l.late !== undefined, off = per * (even ? l.late : hash(l.id)), loose = even ? 0.12 : 0.9, k0 = Math.ceil((A - Tb - off) / per) - 1, k1 = Math.floor((A - Ta - off) / per);
      for (let k = k0; k <= k1 && D.n < MAX; k++) {
        const s0 = (k + loose * hash(k * 31 + l.id)) * per + off, tau = (A - s0) / U; eddies(F, l, s0 / U); if (!find(F, l, tau) || bit[0] < box[0] || bit[0] > box[1] || bit[1] < box[2] || bit[1] > box[3]) continue; const w = D.n * SIZE, a = tone * bit[4] * smooth(-0.004, 0.006, bit[1]); if (a < 0.004) continue;
        out[w + 3] = bit[0] - P[0]; out[w + 4] = bit[1] - P[1]; out[w + 5] = bit[2] - P[2]; const cp = bit[3], c = byPressure(cp); out[w + 6] = c[0]; out[w + 7] = c[1]; out[w + 8] = c[2]; out[w + 9] = a; out[w + 10] = r;
        if (!find(F, l, Math.max(1e-6, tau - blur))) continue; out[w] = bit[0] - P[0]; out[w + 1] = Math.max(-P[1], bit[1] - P[1]); out[w + 2] = bit[2] - P[2]; const speed = Math.hypot(out[w + 3] - out[w], out[w + 4] - out[w + 1], out[w + 5] - out[w + 2]) / (blur * U), more = longer(speed); if (more > 1) for (let j = 0; j < 3; j++) out[w + j] = out[w + 3 + j] - (out[w + 3 + j] - out[w + j]) * more; out[w + 9] *= bright(speed, cp); D.n++;
      }
    }
  }
  // the room's air, at one fineness: per is as in sow, for count lines through a circle of that radius
  function fillRoom(k, tone, count, radius, per, v, balls, real, blur) {
    if (tone < 0.004) { still[k].clear(); return; } const { P } = v; still[k].go(air, v.box, count / (Math.PI * radius * radius * per), real, v.sec ?? 9, balls); if (still[k].busy) D.busy = true;
    still[k].show(air, v.box, v.A, blur, (x0, y0, x, y, z, cp, a) => { if (D.n >= MAX) return; const w = D.n++ * SIZE, c = byPressure(cp); out[w] = x0 - P[0]; out[w + 1] = y0 - P[1]; out[w + 2] = z - P[2]; out[w + 3] = x - P[0]; out[w + 4] = y - P[1]; out[w + 5] = z - P[2]; out[w + 6] = c[0]; out[w + 7] = c[1]; out[w + 8] = c[2]; out[w + 9] = a * tone; out[w + 10] = -v.dot; });
  }
  // a line that is off to one side all the way through the view
  const aside = (l, box) => { let left = true, right = true; const a = clamp(Math.floor((box[2] - LOW) / DY), 0, NY - 1), b = clamp(Math.ceil((box[3] - LOW) / DY), 0, NY - 1); for (let k = a; k <= b; k++) { const x = l.x[k], m = 0.006 + 4 * STIRS[k]; if (x < box[1] + m) right = false; if (x > box[0] - m) left = false; if (!left && !right) return false; } return true; };
  const timeAt = (l, y) => { const u = clamp((y - LOW) / DY, 0, NY - 1.001), i = u | 0; return mix(l.t[i], l.t[i + 1], u - i); };
  // v: { P: the place that the numbers count from, h, w, top: the view; box: the left, right, low and high end of what it shows, m; px: its height in pixels, z, slow, U, A: meters of air that have come out, blur: real seconds of motion in one picture; trail: a streak of the tube's air is at least this share of the view's height, many: dots wanted }
  // hero: the lower ball's stage in the stream, or null
  D.fill = (v, balls, hero, dt) => {
    D.n = 0; D.busy = false; D.dot = v.dot; D.slice = 0; const { P, h, z } = v, show = smooth(0.30, 0.72, z);
    if (show > 0 && h > 0.0101) {
      const blur = Math.max(v.blur, (v.trail || 0) * h / v.U * smooth(0.0101, 0.03, h));
      const now = balls.map((b) => b.p.map((x) => Math.round(x / (0.0012 * h)))).join() + v.U; if (now !== key) { key = now; F = flow(v.U, balls); cache = []; }
      const o = { P, U: v.U, A: v.A, blur, tone: show * FAR(h), r: -v.dot, box: v.box };
      if (o.tone > 0) air.set(v.U, balls); fillRoom(0, o.tone, 200, M.TUBE.ri, 200 * 3.8 / v.many, v, balls, dt, blur); if (o.tone > 0) { if (!cache[9]) cache[9] = trace(F, base, v.box[3]); sow(cache[9], (l) => timeAt(l, Math.max(LOW, v.box[2])), (l) => timeAt(l, Math.min(TOP, v.box[3])), 200 * 3.8 / v.many, o); }
      if (hero) NEAR.forEach((H, k) => {
        const x = Math.log2(H / h), a = smooth(0, 1, x) * FAR(h); if (a < 0.01) { still[k + 1].clear(); return; } const reach = Math.min(1, 0.6 * H * v.w / h / M.TUBE.ri);      // only the air that can come into the view: it spreads on its way up, never the other way
        if (!finer[k] || Math.abs(wide[k] - reach) > 0.05) { wide[k] = reach; finer[k] = lines(130, 2 + k, { pick: (u, t) => ({ r: Math.sqrt(u) * 0.985 * reach, a: 2 * Math.PI * t }) }); cache[k] = null; } if (!cache[k]) cache[k] = trace(F, finer[k], v.box[3]); const y = hero.y, box = H * 0.9, ya = Math.max(-0.02, y - box), yb = Math.min(TOP, y + box);
        fillRoom(k + 1, a, 130, 0.985 * reach * M.TUBE.ri, 130 * 1.5 * H / v.many, v, balls, dt, blur); sow(cache[k], (l) => timeAt(l, Math.max(ya, v.box[2])), (l) => timeAt(l, Math.min(yb, v.box[3])), 130 * 1.5 * H / v.many, { ...o, tone: a });
      });
    }
    // single molecules
    if (hero && h < 0.05) {
      if (!G || Math.abs(Math.log(G.last / v.last)) > 0.02) G = gas(7, v.last); const W = under(hero.Uc, hero.e), view = { w: v.w, h, top: v.top }, sets = G.fit(view, v.mols), mark = smooth(MARK - 0.08, MARK + 0.08, z), size = M.WIDE / 2; if (dt > 0) { G.run(dt, W); tail = Math.min(1, v.blur / dt); } G.behind(v.blur, W, tail);
      for (const s of sets.values()) {
        const a = G.strength(s.k, h); if (a <= 0) continue; if (s.all && a > 0.85) D.slice = 2 * s.Z; /* every molecule in a slice this thick is there */ const { p, q } = s; for (let i = 0; i < 3 * s.n && D.n < MAX; i += 3) {
          const x = p[i], d = p[i + 1], y = p[i + 2]; if (Math.abs(x) > 0.75 * v.w || d > h) continue; const up = P[1] - d, in1 = up > 0.006 ? a : a * smooth(-0.004, 0.006, up); if (in1 < 0.004) continue; const w = D.n * SIZE, sag = (x * x + y * y) / (2 * R), x0 = mix(x, q[i], tail), d0 = mix(d, q[i + 1], tail), y0 = mix(y, q[i + 2], tail), cp = clamp(hero.cp - (W.a * W.a * ((x - W.e[0]) ** 2 + (y - W.e[1]) ** 2 + 4 * d * d)) / (v.U * v.U), 0, 1), c = byPressure(cp), k = KINDS[s.kind[i / 3]];
          out[w] = x0; out[w + 1] = (x0 * x0 + y0 * y0) / (2 * R) - d0 - size; out[w + 2] = y0; out[w + 3] = x; out[w + 4] = sag - d - size; out[w + 5] = y; out[w + 6] = mix(c[0], k[0], mark); out[w + 7] = mix(c[1], k[1], mark); out[w + 8] = mix(c[2], k[2], mark); out[w + 9] = in1; out[w + 10] = size; D.n++;
        }
      }
    } else if (G) G.clear();
    return D;
  };
  D.forget = () => { key = ''; G = null; }; D.air = air; D.still = still; return D;
}
export { TOP };
