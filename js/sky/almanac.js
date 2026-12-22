// The eclipses each beach can see, worked out a little at a time between frames, so that the picture never waits for them.
import { eclipseAt, halfMonth, T_MIN, T_MAX } from './astro.js?v=c070c1af';
import { PLACES } from './places.js?v=c070c1af';
const done = new Map(), queue = [], waiting = new Set(); let running = false;
const slot = (id, k) => id + '|' + k;
function work() {
  const t0 = performance.now(); let news = false;
  while (queue.length && performance.now() - t0 < 7) { const [id, k] = queue.shift(), s = slot(id, k); if (!done.has(s)) { done.set(s, eclipseAt(id, PLACES[id], k)); news = true; } }
  running = queue.length > 0; if (running) setTimeout(work, 12); if (news) for (const f of waiting) f();
}
export function onNews(f) { waiting.add(f); }
// Every eclipse known between two times; whatever is missing is put first in the queue.
export function between(id, t0, t1, least = .1) {
  const a = halfMonth(Math.max(t0, T_MIN)) - 1, b = halfMonth(Math.min(t1, T_MAX)) + 1, list = [], miss = [];
  for (let k = a; k <= b; k++) { const s = slot(id, k); if (!done.has(s)) miss.push([id, k]); else { const e = done.get(s); if (e && e.cov >= least && e.to >= t0 && e.from <= t1) list.push(e); } }
  if (miss.length) { queue.unshift(...miss.filter(([i, k]) => !queue.some((q) => q[0] === i && q[1] === k))); if (!running) { running = true; setTimeout(work, 0); } } list.whole = !miss.length; return list;
}
// The next n eclipses at a place from a time on, soonest first; `till` is how far ahead the list is complete.
export function next(id, t, n, least) {
  const Y = 31557600000; let out = [], till = t; for (let y = 1; y < 40; y++) { if (t + (y - 1) * Y > T_MAX) { till = Infinity; break; } out = between(id, t, t + y * Y, least); if (!out.whole) { out = out.filter((e) => e.t <= till); break; } till = t + y * Y; if (out.length >= n) break; }
  const l = out.slice(0, n); l.till = l.length === n ? l[n - 1].t : till; return l;
}
