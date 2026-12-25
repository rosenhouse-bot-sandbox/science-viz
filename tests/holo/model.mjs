// Checks the Holotheater page's model without a browser. It fails if
//  - a size leaves what the patent application says, or the two halves of the picture overlap or leave a gap;
//  - light is made or lost on its way through the gauze, or any of the leftover light lands on the jungle screen at the
//    application's 15 feet, or a smaller gap or another way of lighting does not make a second dinosaur;
//  - the net does not let through what it should, or a dot of light goes through a thread, or turns where there is none;
//  - the dinosaur is cut off by the edge of the cloth, her neck leaves the join, or a joint jumps from one picture of the film to the next;
//  - a sentence or a number on the page does not fit the model, at any setting.
//
//   node tests/holo/model.mjs        # a few seconds
import * as M from '../../js/holo/model.js';
import * as D from '../../js/holo/dino.js';
import * as W from '../../js/holo/words.js';
import { staleStamp } from '../stamp.mjs';

let fails = 0; const seen = new Set();
const ok = (cond, what) => { if (cond) return; fails++; const k = what.replace(/[\d.−-]+/g, '#'); if (seen.has(k)) return; seen.add(k); console.log('FAIL ' + what); };      // each kind of fault once
const near = (a, b, part) => Math.abs(a - b) <= part * Math.abs(b), { SCRIM, JOIN, SEAT, NET } = M;
{ const e = staleStamp('holo'); if (e) ok(false, e); }

// ---- the application's sizes
ok(M.GAP === 15 && SCRIM.hw * 2 === 62 && SCRIM.y1 - SCRIM.y0 === 37 && SCRIM.y0 === 10, 'the cloth is 62 ft wide with 37 ft of gauze over 10 ft of black cloth, 15 ft from the screen');
{ const [a, b] = M.projectors('patent', M.GAP); ok(a.y0 === JOIN && b.y1 === JOIN && a.y1 === SCRIM.y1 && b.y0 === SCRIM.y0, 'the two projectors draw one half each, and the halves meet'); ok(a.lens[1] < SCRIM.y0 && b.lens[1] >= SCRIM.y1, 'the top half is drawn from under the picture and the bottom half from its top edge'); }
for (const l of [M.LENS.floor, M.LENS.ceiling]) { const v = M.throwNeeded(l); ok(v > 0.2 && v < M.THROW, `a projector needs a lens of ${(+v).toFixed(3)}, under the application's ${M.THROW}`); }

// ---- where the light goes
for (const way of M.WAYS) for (let gap = 6; gap <= 16; gap += 1) {
  const s = M.stray(way, gap, 62, 38), sum = s.screen + s.side + s.ceiling + s.floor + s.wall + s.backwall;
  ok(near(sum, 1, 1e-6), `all of the light that gets through lands somewhere (${way}, ${gap} ft: ${sum})`); ok(s.through > 0.3 && s.through < NET.open, `${(s.through * 100).toFixed(1)}% gets through (${way}, ${gap} ft)`);
}
const at = (way, gap) => M.stray(way, gap, 62, 38).screen;
ok(at('patent', 15) === 0 && at('patent', 16) === 0, 'none of the leftover light lands on the jungle at 15 ft'); ok(at('patent', 6) > 0.3 && at('patent', 8) > 0.1, 'it does when the cloth is too close');
ok(M.clearGap() < 15 && M.clearGap() > 12, `the light clears the screen from ${M.clearGap().toFixed(1)} ft on`);
for (let g = 6, last = 1; g <= 16; g += 0.5) { const v = at('patent', g); ok(v <= last + 1e-9, `farther apart, less light lands on the jungle (${g} ft)`); last = v; }
ok(at('floor', 15) > 0.15 && at('booth', 15) > 0.7, 'the other two ways put light on the jungle');
{ // how bright the second dinosaur is next to the first, seen through the cloth from the seat
  const lens = M.LENS.booth; for (const [x, y] of [[0, 20], [8, 24], [-4, 32]]) { const d = [x - lens[0], y - lens[1], -lens[2]], hit = M.lands(lens, x, y, 0), eye = hit.p.map((v, i) => v - [0, SEAT.y, SEAT.z][i]), b = M.pass(d) * M.spread(lens, [x, y, 0], hit.p, [0, 0, 1]) * 0.9 / M.GAIN * M.pass(eye); ok(hit.on === 'screen' && b > 1.5, `lit from the back of the room, the second dinosaur is ${b.toFixed(1)} times as bright as the first`); }
}

// ---- the net: rays thrown at it get through as often as `pass` says, and a dot turns only on a thread
{ let h = 1; const rnd = () => { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
  for (const d of [[0, 0, -1], [0.1, 0.9, -0.6], [0.5, -0.6, -0.7]]) { let n = 0; const N = 20000; for (let i = 0; i < N; i++) { const q = [rnd() * NET.pitch, rnd() * NET.pitch, 0], o = q.map((v, c) => v - d[c] * 0.02); if (!M.hitThread(o, d)) n++; } ok(near(n / N, M.pass(d), 0.03), `${(100 * n / N).toFixed(1)}% of rays get through, and ${(100 * M.pass(d)).toFixed(1)}% should`); } }
const toThread = (p) => { const r = (v) => Math.abs(v - Math.round(v / NET.pitch) * NET.pitch); return Math.min(Math.hypot(r(p[0]), p[2]), Math.hypot(r(p[1]), p[2])); }, mid = [M.NECK_X, JOIN];
for (const way of M.WAYS) for (let i = 0; i < 600; i++) {
  const p = M.lightPath(i, M.CLOSE, mid, way), abs = (q) => [q[0] + mid[0], q[1] + mid[1], q[2]], q = [0, 0, 0];
  for (let k = 1; k < p.pts.length - 1; k++) ok(near(toThread(abs(p.pts[k])), NET.d / 2, 0.02), 'a dot turns on the face of a thread');
  for (let s = 0; s <= p.len; s += NET.d / 3) ok(toThread(abs(M.along(p, s, q))) > NET.d / 2 * 0.98, 'a dot stays out of the threads');
  if (!p.jungle) { ok(p.pts[0][2] > 0, 'the projectors’ light comes from the seats’ side'); if (way !== 'booth') { const up = p.pts[1][1] > p.pts[0][1]; ok(way === 'floor' ? up : up === p.top, 'the top half is lit from below and the bottom half from above'); } } else ok(p.pts[0][2] < 0, 'the jungle’s light comes from behind');
}

// ---- the film
{ const spot = (m, k, dy) => { const [x, y] = D.SPINE[k], w = D.toWorld([0, 1, 2].map((r) => m[k * 12 + r * 4] * x + m[k * 12 + r * 4 + 1] * (y + dy) + m[k * 12 + r * 4 + 3])), f = SEAT.z / (SEAT.z - w[2]); return [w[0] * f, SEAT.y + (w[1] - SEAT.y) * f, D.SPINE[k][3] * f]; }; let last = null;
  for (let n = 0; n < D.PERIOD * 24; n++) {
    const m = D.joints(D.pose(n / 24)), pts = D.SPINE.map((_, k) => spot(m, k, 0));
    for (const [k, p] of pts.entries()) ok(Math.abs(p[0]) + p[2] < SCRIM.hw && p[1] + p[2] < SCRIM.y1 && p[1] - p[2] > SCRIM.y0, `joint ${k} is on the cloth at ${(n / 24).toFixed(1)} s (${p.map((v) => v.toFixed(1))})`);
    let cross = null; for (let k = D.NECK; k < D.TOP; k++) if ((pts[k][1] - JOIN) * (pts[k + 1][1] - JOIN) <= 0) { const f = (JOIN - pts[k][1]) / (pts[k + 1][1] - pts[k][1]); cross = [M.mix(pts[k][0], pts[k + 1][0], f), M.mix(pts[k][2], pts[k + 1][2], f)]; }
    ok(cross && Math.abs(cross[0] - M.NECK_X) < cross[1] - 0.05, `the neck crosses the join where the page looks (${(n / 24).toFixed(1)} s)`);
    if (last) pts.forEach((p, k) => ok(Math.hypot(p[0] - last[k][0], p[1] - last[k][1]) < 0.45, `joint ${k} moves smoothly at ${(n / 24).toFixed(1)} s`)); last = pts;
  } }

// ---- the words
ok(new Set(W.STOPS).size === 4, 'four stops');
for (const way of M.WAYS) for (let gap = 6; gap <= 16; gap += 1) for (const top of [true, false]) for (const bottom of [true, false]) for (const jungle of [true, false]) for (let i = 0; i < 4; i++) {
  const st = { way, gap, top, bottom, jungle }, [head, body] = W.caption(i, st), leak = W.strayOf(st), said = JSON.stringify(st);
  ok(head && body && !/undefined|NaN/.test(head + body + W.note(i, st) + W.numbers(st).flat().join()), `words at stop ${i} for ${said}`);
  if (/two dinosaurs/.test(head)) ok(leak > 0.05 || way === 'booth', `"${head}" at ${said}, with ${leak} on the screen`); if (/misses the jungle$/.test(head)) ok(!leak, `"${head}" at ${said}, with ${leak} on the screen`);
  if (/Too close/.test(head)) ok(leak > 0, `"${head}" at ${said}`); if (/apart/.test(head)) ok(head.includes(`${Math.round(gap)} feet`), `"${head}" at ${said}`);
  ok(body.split(/(?<=[.?!]) /).length <= 4, `at most four sentences at stop ${i}`);
}
{ const n = W.numbers({ way: 'patent', gap: 15, top: true, bottom: true }); ok(n[1][0] === '0%' && parseInt(n[2][0]) === Math.round(M.disparity(15) / M.ACUITY) && parseInt(n[2][0]) > 5, `numbers: ${n.map((v) => v[0]).join(', ')}`); }
ok(W.billions * 1e9 / M.SLOWEST > 0.9 && W.billions * 1e9 / M.SLOWEST < 1.1, `time runs ${W.billions} billion times slower`);
console.log(fails ? `${fails} failed` : 'holo model: all checks passed'); process.exit(fails ? 1 : 0);
