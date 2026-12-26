// Checks the Holotheater page's model without a browser. It fails if
//  - a size leaves what the patent application says, or the two halves of the picture overlap or leave a gap;
//  - light is made or lost on its way through the gauze, or any of the leftover light lands on the jungle screen at the
//    application's 15 feet, or a smaller gap or another way of lighting does not make a second dinosaur;
//  - the net does not let through what it should, or a dot of light goes through a thread, or turns where there is none;
//  - the dinosaur is cut off by the edge of the cloth, her neck leaves the join, or a joint jumps from one picture of the film to the next;
//  - the dinosaur does not reach toward the seats, or her head leaves the cloth;
//  - the whale leaves the cloth or the join, does not swim the way she points, beats her tail in a way that could not drive her, or changes length, or water goes through her;
//  - rain falls at the wrong speed or in the wrong number, falls through the dinosaur, or a leaf meets her, or anything small appears or
//    vanishes in view;
//  - a sentence or a number on the page does not fit the model, at any setting.
//
//   node tests/holo/model.mjs        # a few seconds
import * as M from '../../js/holo/model.js';
import * as D from '../../js/holo/dino.js';
import * as W from '../../js/holo/words.js';
import * as Wh from '../../js/holo/whale.js';
import * as B from '../../js/holo/bits.js';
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
ok(at('floor', 15) > 0.15 && at('ceiling', 15) > 0.15 && at('booth', 15) > 0.7, 'the other three ways put light on the jungle');
{ // each projector's light misses the screen from one half and hits it from the other
  const half = (way, top) => M.stray(way, 15, 62, 38, M.halves(M.projectors(way, 15), top, !top)).screen; ok(half('floor', true) === 0 && half('floor', false) > 0.4, 'from the floor, only the bottom half’s light lands on the screen'); ok(half('ceiling', false) === 0 && half('ceiling', true) > 0.4, 'from the ceiling, only the top half’s light lands on the screen'); }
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
  if (!p.jungle) { ok(p.pts[0][2] > 0, 'the projectors’ light comes from the seats’ side'); if (way !== 'booth') { const up = p.pts[1][1] > p.pts[0][1]; ok(way === 'floor' ? up : way === 'ceiling' ? !up : up === p.top, 'the top half is lit from below and the bottom half from above'); } } else ok(p.pts[0][2] < 0, 'the jungle’s light comes from behind');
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
{ // she reaches her head out over the seats and shows them one eye, then the other
  let far = 1e9, close = 1e9; const eyes = new Set(); let was = null;
  for (let n = 0; n < D.PERIOD * 24; n++) { const p = D.pose(n / 24), m = D.joints(p), at = (x, y, z = 0) => D.toWorld([0, 1, 2].map((r) => m[(D.TOP + 1) * 12 + r * 4] * x + m[(D.TOP + 1) * 12 + r * 4 + 1] * y + m[(D.TOP + 1) * 12 + r * 4 + 2] * z + m[(D.TOP + 1) * 12 + r * 4 + 3])), c = at(21.5, 37.6), d = SEAT.z - c[2], f = SEAT.z / d; close = Math.min(close, d); far = Math.min(far, -d);
    for (const q of [at(23.3, 37.2), at(21.1, 39.1), at(20.2, 37.2)]) { const g = SEAT.z / (SEAT.z - q[2]); ok(Math.abs(q[0] * g) < SCRIM.hw - 1 && SEAT.y + (q[1] - SEAT.y) * g < SCRIM.y1 - 0.5, `her head is on the cloth at ${(n / 24).toFixed(1)} s`); }
    if (d < 26) for (const s of [-1, 1]) { const e = at(D.HEAD.eye[0], D.HEAD.eye[1], s), i = at(D.HEAD.eye[0], D.HEAD.eye[1], 0), out = e.map((v, k) => v - i[k]), to = [-e[0], SEAT.y - e[1], SEAT.z - e[2]]; if (out.reduce((a, v, k) => a + v * to[k], 0) / Math.hypot(...to) > 0.2) eyes.add(s); }
    if (was) ok(Math.hypot(...c.map((v, k) => v - was[k])) < 0.35, `her head moves smoothly at ${(n / 24).toFixed(1)} s`); was = c; ok(f < 1.7, 'her head stays in front of the lens'); }
  ok(close < 25.5 && -far > 31, `she reaches toward the seats, from ${(-far).toFixed(0)} ft away to ${close.toFixed(0)}`); ok(eyes.size === 2, 'she looks at the seats with each eye'); }

// ---- the whale
const onCloth = (w) => { const f = SEAT.z / (SEAT.z - w[2]); return [w[0] * f, SEAT.y + (w[1] - SEAT.y) * f]; }, dt = 1 / 24;
{ const tail = [], N = Wh.PERIOD * 24, m = new Float32Array(Wh.JOINTS * 12), was = new Float32Array(Wh.JOINTS * 12); let len0 = 0;
  for (let n = 0; n <= N; n++) {
    const t = n * dt, p = Wh.pose(t), { P, A } = Wh.bend(t), at = `at ${t.toFixed(1)} s`; Wh.joints(p, m); tail.push(P[0][1]);
    let len = 0; for (let k = 1; k <= Wh.TOP; k++) len += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); len0 ||= len; ok(near(len, len0, 1e-6), `her backbone keeps its length ${at}`);
    const nose = onCloth(Wh.via(m, Wh.TOP, [22.8, 0.2, 0])), ends = [[0, [-24.6, 0.3, 7.6]], [0, [-24.6, 0.3, -7.6]]].map(([k, q]) => onCloth(Wh.via(m, k, q))); for (const q of [nose, ...ends]) ok(Math.abs(q[0]) < SCRIM.hw && q[1] < SCRIM.y1 && q[1] > SCRIM.y0, `her nose and flukes are on the cloth ${at} (${q.map((v) => v.toFixed(1))})`);
    { // the join is on her side: some ring of her body is cut by it at NECK_X, with room to spare
      let up = -99, down = 99; for (let k = 2; k < Wh.TOP; k++) { const [x, y, h] = Wh.SPINE[k], a = onCloth(Wh.via(m, k, [x, y + h, 0])), b = onCloth(Wh.via(m, k, [x, y - h, 0])), c = onCloth(Wh.via(m, k + 1, [Wh.SPINE[k + 1][0], Wh.SPINE[k + 1][1] + Wh.SPINE[k + 1][2], 0])), d = onCloth(Wh.via(m, k + 1, [Wh.SPINE[k + 1][0], Wh.SPINE[k + 1][1] - Wh.SPINE[k + 1][2], 0])); const f = (M.NECK_X - a[0]) / (c[0] - a[0]); if (f < 0 || f > 1) continue; up = M.mix(a[1], c[1], f); down = M.mix(b[1], d[1], f); }
      ok(up > JOIN + 0.5 && down < JOIN - 0.5, `the join crosses her side where the page looks ${at} (${down.toFixed(1)} to ${up.toFixed(1)})`); }
    if (n) for (let k = 0; k < Wh.JOINTS; k++) { const q = [Wh.SPINE[k][0], 0, 0], a = Wh.via(m, k, q), b = Wh.via(was, k, q); ok(Math.hypot(...a.map((v, i) => v - b[i])) < 0.6, `her joint ${k} moves smoothly ${at}`); } was.set(m);
    if (n) { const v = (tail[n] - tail[n - 1]) / dt, way = Math.atan2(v, -Wh.SPEED), path = Math.atan(v / Wh.SPEED); if (Math.abs(path) > 0.3) ok(Math.sign(p.fluke) === Math.sign(path) && Math.abs(p.fluke) < Math.abs(path), `her flukes push water back, not forward ${at} (${p.fluke.toFixed(2)}, ${path.toFixed(2)}, ${way.toFixed(2)})`); }
  }
  { // she goes where she points: coming nearer, she is turned toward the seats by as much as that takes
    for (let t = 0; t < Wh.PERIOD; t += 0.5) { const a = Wh.pose(t - 0.05), b = Wh.pose(t + 0.05), v = (b.at[2] - a.at[2]) / 0.1, dir = (yaw) => Wh.SPEED * -Math.sin(Wh.HEADING + yaw) - Wh.SPEED * -Math.sin(Wh.HEADING); ok(Math.abs(dir(Wh.pose(t).yaw) - v) < 0.05, `she swims the way she points at ${t} s (${dir(Wh.pose(t).yaw).toFixed(2)}, ${v.toFixed(2)})`); } }
  const swing = Math.max(...tail) - Math.min(...tail), St = swing / Wh.BEAT / Wh.SPEED; ok(near(swing, Wh.LENGTH / 5, 0.08), `the tail swings through a fifth of her length (${swing.toFixed(1)} ft)`); ok(St > 0.2 && St < 0.4, `beat, swing and speed go together as in whales (Strouhal number ${St.toFixed(2)}, 0.2 to 0.4)`);
  ok(near(Wh.SPEED * M.FT, 2, 0.01) && Wh.PERIOD / Wh.BEAT % 1 === 0, 'she swims at 2 meters a second, and her film ends in step'); ok(near(Math.hypot(...Wh.WATER), Wh.SPEED, 1e-9), 'the water goes past as fast as she swims');
  ok(near(Wh.FLIPPER.long, Wh.LENGTH / 3, 0.1) && near(Wh.FLUKE.half * 2, Wh.LENGTH / 3, 0.1), 'flippers and tail are a third of her length'); }
{ // water goes around her, and as much passes as came
  const p = Wh.pose(3), F = Wh.facing(p); for (let i = 0; i < 4000; i++) { const s = -28 + 56 * ((i * 0.618) % 1), a = i * 2.4, r = 0.01 + 9 * ((i * 0.414) % 1), h = Wh.heave(Math.max(-24, s), 3) - 0.1, c = (y, z) => [0, 1, 2].map((k) => p.at[k] + F[k][0] * s + F[k][1] * (y + h) + F[k][2] * z), q = Wh.around(p, F, c(r * Math.cos(a), r * Math.sin(a))), m = c(0, 0), d = Math.hypot(...q.map((v, k) => v - m[k])), R = Wh.girth(s); ok(near(d * d - R * R, r * r, 0.01) && d >= R, `water ${r.toFixed(1)} ft from her middle line goes around her`); }
  for (const [x, , h, w] of Wh.SPINE) ok(Wh.girth(x) > Math.max(h, w), `the water keeps outside her skin at ${x}`); }

// ---- the small things
ok(near(B.dropSpeed(2) * M.FT, 6.5, 0.05) && near(B.dropSpeed(5) * M.FT, 9.1, 0.05), 'drops fall as fast as measured drops: 6.5 m/s for 2 mm, 9.1 m/s for 5 mm'); ok(B.RAIN.count > 3000 && B.RAIN.count < 8000, `${B.RAIN.count} large drops are in view`);
{ const buf = new Float32Array(9000 * 12), old = new Float32Array(9000 * 12), inView = (o, i, edge = 0) => { const q = onCloth([o[i], o[i + 1], o[i + 2]]); return Math.abs(q[0]) < SCRIM.hw - edge && q[1] < SCRIM.y1 - edge && q[1] > SCRIM.y0 + edge; };
  const leaf0 = new Float32Array(B.SHEETS * 12), leaf = new Float32Array(B.SHEETS * 12); let had = 0, m;
  for (let n = 0; n < D.PERIOD * 24; n++) {
    const t = n * dt, at = `at ${t.toFixed(1)} s`; m = D.joints(D.pose(t)); const T = B.tubes(m);
    if (n % 24 === 0) { const k = B.rain(t, T, buf, 9000); ok(k < 8000, 'there is room for every drop'); for (let i = 0; i < k; i++) { const x = buf[i * 12], y = buf[i * 12 + 1], z = buf[i * 12 + 2]; if (z < 0) ok(y >= D.GROUND - 0.05, `no drop goes into the ground ${at}`); const v = Math.hypot(buf[i * 12 + 5] - y, buf[i * 12 + 4] - x) / B.SHUTTER; if (z < 0 && v > 20) ok(y > B.roof(T, x, z), `no drop falls through the dinosaur ${at}`); ok(v < 33, `a drop is drawn as long as it falls while the shutter is open ${at}`); } }
    const c = B.leaves(t, leaf); for (let i = 0; i < c; i++) {
      const q = [leaf[i * 12], leaf[i * 12 + 1], leaf[i * 12 + 2]]; for (const [a, b, ra, rb] of T) { const d = b.map((v, k) => v - a[k]), f = M.clamp(d.reduce((s, v, k) => s + v * (q[k] - a[k]), 0) / d.reduce((s, v) => s + v * v, 0), 0, 1), r = Math.hypot(...q.map((v, k) => v - a[k] - d[k] * f)); ok(r > M.mix(Math.max(...ra), Math.max(...rb), f) + leaf[i * 12 + 3], `leaf ${i} stays clear of the dinosaur ${at}`); }
      if (n) { const mv = Math.hypot(q[0] - leaf0[i * 12], q[1] - leaf0[i * 12 + 1], q[2] - leaf0[i * 12 + 2]); if (mv > 0.5) ok(!inView(leaf, i * 12, -0.2) && !inView(leaf0, i * 12, -0.2), `leaf ${i} starts and ends out of view ${at}`); } }
    ok(!had || c === had, 'as many leaves in every picture'); if (n % 12 === 0) { let close = 0; for (let i = 0; i < c; i++) if (SEAT.z - leaf[i * 12 + 2] < 12) close++; ok(close > 5, `some leaves fall close to the lens ${at} (${close})`); } had = c; leaf0.set(leaf);
  }
  // plankton: from one picture to the next, a bit in view moves with the water, and none appears in the open
  for (const t of [1, 9, 20, 31]) { const a = B.plankton(t, old, 8000), b = B.plankton(t + dt, buf, 8000); ok(a > 1000 && a < 8000, `${a} bits of plankton in view`); const cell = new Map(), key = (x, y, z) => `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`; for (let i = 0; i < a; i++) { const k = key(old[i * 12], old[i * 12 + 1], old[i * 12 + 2]); (cell.get(k) || cell.set(k, []).get(k)).push(i); }
    for (let i = 0; i < b; i++) { const q = [0, 1, 2].map((c) => buf[i * 12 + c]), solid = buf[i * 12 + 11]; if (!inView(buf, i * 12, 1) || solid < 0.1 || q[2] > SEAT.z - 4) continue; let best = 9; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const j of cell.get(key(q[0] + x, q[1] + y, q[2] + z)) || []) best = Math.min(best, Math.hypot(q[0] - old[j * 12], q[1] - old[j * 12 + 1], q[2] - old[j * 12 + 2])); ok(best < 0.6, `a bit of plankton comes from where it was at ${t} s (${best.toFixed(2)} ft)`); } } }

// ---- the words
ok(new Set(W.STOPS).size === 4, 'four stops');
for (const way of M.WAYS) for (let gap = 6; gap <= 16; gap += 1) for (const top of [true, false]) for (const bottom of [true, false]) for (const jungle of [true, false]) for (const scene of W.SCENES) for (const bits of [true, false]) for (const why of [true, false]) for (let i = 0; i < 4; i++) {
  const st = { way, gap, top, bottom, jungle, scene, bits, why }, [head, body] = W.caption(i, st), leak = W.strayOf(st), said = JSON.stringify(st);
  ok(head && body && !/undefined|NaN/.test(head + body + W.note(i, st) + W.numbers(st).flat().join()), `words at stop ${i} for ${said}`);
  const all = [head, body, W.note(i, st), W.numbers(st).flat(), Object.values(W.names(st))].join(' '); ok(scene === 'sea' ? !/dinosaur|jungle|rain|leaves|neck/i.test(all) : !/whale|ocean|water|seaweed/i.test(all), `the words fit the scene at stop ${i} for ${said}: ${all}`); if (!bits) ok(!/rain|leaves|bits/i.test(head + body + W.note(i, st)), `no words about what is off for ${said}`);
  if (/two (dinosaurs|whales)/.test(head)) ok(leak > 0.05 || way === 'booth', `"${head}" at ${said}, with ${leak} on the screen`); if (/misses the screen$|draws only half/.test(head)) ok(!leak, `"${head}" at ${said}, with ${leak} on the screen`);
  if (/Too close/.test(head)) ok(leak > 0, `"${head}" at ${said}`); if (/apart/.test(head)) ok(head.includes(`${Math.round(gap)} feet`), `"${head}" at ${said}`);
  ok(body.split(/(?<=[.?!]) /).length <= 4, `at most four sentences at stop ${i}`);
}
{ const n = W.numbers({ scene: 'jungle', way: 'patent', gap: 15, top: true, bottom: true }); ok(n[1][0] === '0%' && parseInt(n[2][0]) === Math.round(M.disparity(15) / M.ACUITY) && parseInt(n[2][0]) > 5, `numbers: ${n.map((v) => v[0]).join(', ')}`); }
ok(W.billions * 1e9 / M.SLOWEST > 0.9 && W.billions * 1e9 / M.SLOWEST < 1.1, `time runs ${W.billions} billion times slower`);
console.log(fails ? `${fails} failed` : 'holo model: all checks passed'); process.exit(fails ? 1 : 0);
