// Gears on a cube and an octahedron, the workshop: how the spindle is drawn turning.
//
// A real cut takes a few hundredths of a millimeter for each turn, at hundreds or thousands of turns a minute: too fine
// and too fast to see. So the picture turns the spindle far fewer times in a pass, and each drawn turn takes a bigger
// bite: enough to watch. What it keeps is that the edge does the cutting. The spindle's angle follows from the machine
// time, as the feed does, so in the picture as in the shop the metal at any point stays until the edge has come round
// to it (cut.js works out what is left behind the edge, a turn's worth all round).
//
// bite: mm of cut for each drawn turn, in a step short enough to show it at that; a longer step takes up to `most`
//   times as much, so that it does not last too long
// least: the fewest turns a pass is drawn with, however short it is
// top: the most turns a second of playing. A single bit, or a chuck's three jaws (LATHE), seem to stand still or turn
//   backward if they move too far from one frame to the next. A cutter with more edges may turn faster: its edges are then
//   drawn as the blur they are (blurOf).
// edges: how many cutting edges go round
export const DRAWN = {
  turn: { bite: 0.5, most: 2, least: 4, top: Infinity, edges: 1 },
  boring: { bite: 0.4, most: 2, least: 4, top: Infinity, edges: 1 },
  part: { bite: 0.35, most: 2, least: 4, top: Infinity, edges: 1 },
  center: { bite: 0.4, most: 1, least: 4, top: Infinity, edges: 2 },
  drill: { bite: 0.4, most: 2, least: 3, top: Infinity, edges: 2 },
  reamer: { bite: 0.5, most: 1, least: 4, top: Infinity, edges: 6 },
  spot: { bite: 0.25, most: 1, least: 3, top: Infinity, edges: 2 },
  fly: { bite: 1.5, most: 1.2, least: 4, top: 4.2, edges: 1 },
  end: { bite: 1.5, most: 1.5, least: 3, top: Infinity, edges: 4 },
  chamfer: { bite: 1.2, most: 1.5, least: 3, top: Infinity, edges: 4 },
  gearcutter: { bite: 3.5, most: 1, least: 1, top: Infinity, edges: 14 },
  saw: { bite: 9, most: 1, least: 1, top: Infinity, edges: 48 },
};
const LATHE = 4.5, HAND = 4.5;                    // the most turns a second for a lathe, and for a tap or a die, which go a turn for each pitch
const ROUGH = 63;                                 // more turns than this after a step's first pass make it long: bigger bites
const TIP = ['turn', 'boring', 'part'];           // a single edge that the turning work comes round to
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// The turns each pass of a step is drawn with. n: while the tool travels. dwell: one more at the end, with the tool
// standing still, for a lathe bit: the work must come all the way round before the last bite is off. bite: mm a turn.
export function turnsOf(tool, lens) {
  const w = DRAWN[tool.type];
  const later = lens.slice(1).reduce((a, b) => a + b, 0), m = clamp(later / (ROUGH * w.bite), 1, w.most);
  return lens.map((len) => { const n = Math.max(w.least, len / (w.bite * m)); return { n, bite: len / n, dwell: TIP.includes(tool.type) ? 1 : 0 }; });
}

const speed = (g) => (g.turns.n + g.turns.dwell) / (g.t1 - g.t0);       // turns a machine second in a pass
// The spindle's turns since the start, at any machine time. In a pass it turns evenly. From one pass to the next with the
// same tool it keeps going; for a change of tool it slows to a stop, and starts again for the next. A tap or a die is
// turned by hand, in and then back out, and stops in between.
export function spindle(segs, T) {
  const S = [];                                    // { t0, t1, a: turns at t0, w0, w1: turns a second at each end, stop }
  let a = 0, t = 0, w = 0, tool = null;
  const area = (q, x) => {                         // turns made in the first part x (0 to 1) of a stretch
    const d = q.t1 - q.t0, s = (y) => y * y * y - y * y * y * y / 2;      // the area under a smooth step
    if (!q.stop) return d * (q.w0 * x + (q.w1 - q.w0) * s(x));
    const k = 0.4, u = clamp(x / k, 0, 1), v = clamp((x - 1 + k) / k, 0, 1);
    return d * k * (q.w0 * (u - s(u)) + q.w1 * s(v));
  };
  const push = (q) => { S.push({ ...q, a }); a += area(q, 1); t = q.t1; };
  for (const g of segs) {
    const w1 = speed(g), key = g.tool.type + g.tool.d + g.op;
    if (g.t0 > t) push({ t0: t, t1: g.t0, w0: w, w1, stop: key !== tool || !DRAWN[g.tool.type] });
    push({ t0: g.t0, t1: g.t1, w0: w1, w1, stop: false }); w = w1; tool = key;
  }
  if (T > t) push({ t0: t, t1: T, w0: w, w1: 0, stop: true });
  const at = (x) => { let lo = 0, hi = S.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m].t0 <= x) lo = m; else hi = m - 1; } return S[lo]; };
  return {
    turns: (x) => { const q = at(x); return q ? q.a + area(q, clamp((x - q.t0) / (q.t1 - q.t0), 0, 1)) : 0; },
  };
}

// How fast a step plays, in machine seconds a second: `slow` for its first pass, to follow it (about five seconds), and
// `fast` for the passes after it, so that a long step takes under half a minute. Neither turns the spindle faster than
// its tool allows.
export function pace(segs, t0, t1) {
  const split = segs[1] ? segs[1].t0 : t1, rest = t1 - split;
  const top = (g) => Math.min(DRAWN[g.tool.type]?.top ?? HAND, g.lathe ? LATHE : Infinity) / Math.abs(speed(g));
  const first = segs[0], slow = Math.min(clamp((first.t1 - first.t0) / 4.5, 1, 8), top(first));
  let fast = rest > 0 ? rest / clamp(1.2 * Math.sqrt(rest), 3, 20) : slow;
  for (const g of segs.slice(1)) fast = Math.min(fast, top(g));
  return { split, slow, fast };
}

// How far a cutter's edges are drawn as a blur, 0 (each one sharp) to 1 (all one band): from a quarter of the way from
// one edge to the next in a frame, where the eye still follows them, to more than half, where they would seem to turn
// back. turns: turns in one frame.
export const blurOf = (tool, turns) => { const w = DRAWN[tool.type]; return w && w.edges > 1 ? clamp((Math.abs(turns) * w.edges - 0.2) / 0.25, 0, 1) : 0; };
