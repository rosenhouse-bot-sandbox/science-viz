// Checks the Colored shadows page's model without a browser. It fails if
//  - the three lamps together are not white, or a mix gets a name or a screen color that does not fit it;
//  - light does not fall off with distance and slant, or a shadow is not where a straight line from the lamp puts it, or its soft edge is not as wide as the lamp makes it;
//  - a place that a button names is not lit by just those lamps, or the eye cannot see it past the hand;
//  - the arm changes length, the hand or a foot goes into the wall or the floor, or the head or an eye turns farther than a person's can;
//  - rays do not meet on the retina, or the lens would have to be stronger or weaker than an eye's;
//  - a kind of cone catches more light than reaches it, the single wavelength does not match the mix, or the photons drawn do not come and go at the model's rate;
//  - a sentence or a number on the page does not fit the model.
//
//   node tests/shadows/model.mjs        # about fifteen seconds
import fs from 'node:fs';
import * as M from '../../js/shadows/model.js';
import * as W from '../../js/shadows/words.js';
import { unpack, pose, carry, REACH, PARTS } from '../../js/shadows/body.js';
import { figure, HAND } from '../../js/shadows/figure.js';
import { mosaic, photons, inWindow } from '../../js/shadows/eye.js';
import { staleStamp } from '../stamp.mjs';

let fails = 0; const seen = new Set();
const ok = (cond, what) => { if (cond) return; fails++; const k = what.replace(/[\d.−-]+/g, '#'); if (seen.has(k)) return; seen.add(k); console.log('FAIL ' + what); };      // each kind of fault once
const near = (a, b, part) => Math.abs(a - b) <= part * Math.abs(b), { dot, sub, len, unit, add, clamp } = M, D = Math.PI / 180;
{ const e = staleStamp('shadows'); if (e) ok(false, e); }
const file = fs.readFileSync(new URL('../../shadows/data/body.bin', import.meta.url)), B = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)), F = figure(B), ON = [M.START, M.START, M.START];
const amounts = (bits, k = 1) => [0, 1, 2].map((i) => (bits >> i & 1 ? k : 0) + M.STRAY_WALL);

// ---- the lamps' light
{ const [l, c] = M.lch([1, 1, 1]); ok(near(l, 1, 0.01) && c < 0.005, `all three lamps together have colorfulness ${c.toFixed(3)}`); const s = M.light([1, 1, 1]); ok(s.length === M.NM.length && s.every((v) => v >= 0), 'the spectrum has a number for each wavelength');
  M.LAMPS.forEach((q, i) => { const a = [0, 0, 0]; a[i] = 1; const t = M.light(a), k = t.indexOf(Math.max(...t)); ok(Math.abs(M.NM[k] - q.nm) <= 5, `the ${q.name} lamp peaks at ${M.NM[k]} nm`); const half = t.filter((v) => v > t[k] / 2).length * 5; ok(Math.abs(half - q.wide) <= 6, `the ${q.name} lamp is ${half} nm wide`); });
  const names = { 7: 'white', 3: 'yellow', 5: 'magenta', 6: 'cyan', 1: 'red', 2: 'green', 4: 'blue', 0: 'black' }; for (const b in names) { ok(W.colorName(amounts(+b)) === names[b], `lamps ${b} look ${W.colorName(amounts(+b))}, not ${names[b]}`); ok(W.colorName(amounts(+b, 0.8)) === names[b], `lamps ${b} a little dimmer look ${W.colorName(amounts(+b, 0.8))}`); }
  // a lamp's dimmer changes the color the right way: less blue makes the wall yellower, less red more cyan
  ok(/yellow/.test(W.colorName([1.02, 1.02, 0.4])) && /cyan/.test(W.colorName([0.25, 1.02, 1.02])) && /magenta|violet|pink/.test(W.colorName([1.02, 0.35, 1.02])), 'a dimmed lamp changes the wall to the wrong color');
  for (let r = 0; r <= 1.4; r += 0.2) for (let g = 0; g <= 1.4; g += 0.2) for (let b = 0; b <= 1.4; b += 0.2) { const c = M.onScreen([r, g, b]), t = M.rgbOf([r, g, b]); ok(c.every((v) => v >= -1e-9 && v <= 1), `the screen color of ${[r, g, b]} is out of range`); if (Math.max(...t) * M.EXPOSE < M.KNEE && Math.min(...t) >= 0) ok(c.every((v, i) => Math.abs(v - t[i] * M.EXPOSE) < 1e-9), 'a color that the screen has is changed'); ok(/^rgb\(\d+ \d+ \d+\)$/.test(M.css(c)), 'a color is not a color'); } }

// ---- how light lands on the wall
{ const n = [0, 0, 1]; ok(near(M.lands(2, M.AIM, n), 1, 1e-9), 'the blue lamp gives 1 where it points'); for (let i = 0; i < 3; i++) { ok(near(M.lands(i, M.AIM, n), 1, 0.05), `lamp ${i} gives ${M.lands(i, M.AIM, n).toFixed(2)} where it points`); const q = M.lampAt(i), d = sub(M.AIM, q), u = unit(d); ok(near(M.lands(i, add(q, d, 0.5), u.map((v) => -v)) / M.lands(i, M.AIM, u.map((v) => -v)), 4, 1e-6), 'half as far is not four times as bright'); ok(M.lands(i, M.AIM, [0, 0, -1]) === 0, 'light lands on a side that faces away'); }
  let lo = 9; for (let x = -1.2; x <= 1.2; x += 0.1) for (let y = 0.6; y <= 2.2; y += 0.1) { const a = [0, 1, 2].map((i) => M.lands(i, [x, y, 0], n)); lo = Math.min(lo, ...a); const [, c] = M.lch(a.map((v) => v / Math.max(...a))); ok(c < 0.12, `the plain wall is colored at ${x.toFixed(1)}, ${y.toFixed(1)} (${c.toFixed(2)})`); } ok(lo > 0.2, `the middle of the wall gets only ${lo.toFixed(2)}`);
  ok(M.lampAt(0)[0] > 0 && M.lampAt(1)[0] < 0 && M.lampAt(2)[0] === 0, 'the lamps are not in the order of the exhibit'); for (let i = 0; i < 3; i++) for (const [a, b] of M.onLens(24)) { const p = M.lensAt(i, a, b), q = M.lampAt(i); ok(len(sub(p, q)) <= M.LENS * 1.0001 && Math.abs(dot(sub(p, q), unit(sub([q[0], M.AIM[1], 0], q)))) < 1e-9, 'a lens is not a flat disc that faces the wall'); } }

// ---- shadows, against straight lines
for (const d of [0.1, 0.35, 0.8]) for (const apart of [0.2, 0.42, 0.6]) for (let i = 0; i < 3; i++) {
  const p = [-0.3, 1.5, d], s = [...M.shadowOf(i, p, apart), 0], q = M.lampAt(i, apart); ok(len(sub(unit(sub(p, q)), unit(sub(s, q)))) < 1e-9, 'a shadow is off the line from its lamp'); ok(near(Math.abs(M.shadowOf(0, p, apart)[0] - M.shadowOf(2, p, apart)[0]), M.shift(d, apart), 1e-9), 'the shadows are not as far apart as shift() says');
  ok(M.shadowOf(0, p, apart)[0] < M.shadowOf(2, p, apart)[0] && M.shadowOf(2, p, apart)[0] < M.shadowOf(1, p, apart)[0], 'the red lamp hangs on the right, so its shadow must fall to the left');
}

// ---- the person: everywhere the hand can go
const P0 = new Float32Array(B.P.length), hands = []; for (const x of [REACH.x[0], -0.45, -0.32, -0.15, REACH.x[1]]) for (const y of [REACH.y[0], 1.45, 1.6, REACH.y[1]]) for (const d of [HAND.d[0], 0.2, 0.37, 0.7, HAND.d[1]]) hands.push({ hand: [x, y], d });
let blur = 0; const found = Array(8).fill(0);
hands.forEach((h, n) => {
  const apart = [0.42, 0.14, 0.6][n % 3], spot = [[-0.35, 1.4], [0.9, 1.0], [-1.2, 1.9], [0, 0.6]][n % 4]; F.set({ ...h, apart, spot }); const T = F.T, tag = `with the hand at ${h.hand}, ${h.d} m from the wall`;
  ok(Math.abs(T.hand[2] - h.d) < 1e-6, `the hand is ${T.hand[2].toFixed(2)} m from the wall, ${tag}`); const S = carry(T.parts[2], B.shoulder), E = carry(T.parts[2], B.elbow), E2 = carry(T.parts[3], B.elbow), Wr = carry(T.parts[3], B.wrist), W2 = carry(T.parts[4], B.wrist);
  ok(near(len(sub(S, E)), B.L1, 1e-6) && near(len(sub(E, Wr)), B.L2, 1e-6), `the arm changes length ${tag}`); ok(len(sub(E, E2)) < 1e-6 && len(sub(Wr, W2)) < 1e-6, `the arm comes apart ${tag}`); const bend = Math.acos(clamp(dot(unit(sub(S, E)), unit(sub(Wr, E))), -1, 1)) / D; ok(bend > 25 && bend < 179, `the elbow bends to ${bend.toFixed(0)}° ${tag}`);
  const P = F.S.P; let zlo = 9, ylo = 9, ylow = 9; for (let i = 0; i < P.length; i += 3) { if (P[i + 2] < zlo) zlo = P[i + 2]; if (P[i + 1] < ylo) ylo = P[i + 1]; ylow = Math.min(ylow, P[i + 1]); } ok(zlo > 0.004, `the person goes ${(-zlo * 100).toFixed(1)} cm into the wall ${tag}`); ok(ylo > -0.004, `the person goes into the floor ${tag}`);
  ok(Math.abs(F.yaw) <= 0.61 && F.pitch >= -0.51 && F.pitch <= 0.36, `the head turns too far ${tag}`); for (const e of [F.eye, F.left]) { const T1 = T.parts[1].R, ahead = [-T1[0][2], -T1[1][2], -T1[2][2]], off = Math.acos(clamp(dot(ahead, e.z), -1, 1)) / D; ok(off < 45, `an eye turns ${off.toFixed(0)}° in its socket ${tag}`); ok(Math.abs(dot(e.x, e.z)) < 1e-9 && Math.abs(dot(e.x, e.y)) < 1e-9 && Math.abs(dot(e.y, e.z)) < 1e-9, 'an eye is skewed'); ok(len(sub(unit(sub(F.spot, e.at)), e.z)) < 1e-9, 'an eye does not look at the place'); }
  const q = F.near(F.spot); if (!F.seen(q)) ok(false, `the eye sees no place near the one chosen ${tag}`);
  // the places that the buttons go to
  F.set({ ...h, apart, spot: [-0.35, 1.4] }); F.places().forEach((p, bits) => { if (!p) return; F.set({ ...h, apart, spot: p.p }); found[bits]++; const { open, a } = F.light(p.p, ON, 24); [0, 1, 2].forEach((i) => ok(bits >> i & 1 ? open[i] > 0.8 : open[i] < 0.2, `at the place for lamps ${bits}, ${(open[i] * 100).toFixed(0)}% of lamp ${i} gets through ${tag}`)); ok(F.seen(p.p), `the eye cannot see the place for lamps ${bits} ${tag}`); if (h.d < 0.4 && h.d > 0.3 && apart > 0.3) ok(open.every((o) => o > 0.8 || o < 0.2), `the place for lamps ${bits} is at an edge ${tag}: ${open.map((v) => v.toFixed(2))}`); ok(a.every((v) => v >= 0), 'light is below nothing'); });
});
console.log("  the mixes are on the wall for", found.join(", "), "of", hands.length, "places of the hand"); ok(found.every((n) => n > hands.length * 0.4), `some mixes are seldom on the wall: ${found} of ${hands.length}`);
{ F.set({ hand: [-0.32, 1.57], d: 0.37, spot: [-0.35, 1.36], apart: 0.42 }); const pl = F.places(); ok(pl.every(Boolean), `at the start a mix is missing from the wall: ${pl.map((p) => (p ? 1 : 0))}`);
  // the soft edge of the forearm's shadow, as the light on the wall has it, against the width that the lamp and the distance give. The forearm is slanted, so the hand's own distance is only near it.
  const c = pl[3].p, prof = []; for (let x = -0.10; x <= 0.10; x += 0.001) prof.push(F.open(2, [c[0] + x, c[1]], 200)); const e = prof.findIndex((v, i) => i > 100 && v > 0.05), f = prof.findIndex((v, i) => i > 100 && v > 0.95); blur = (f - e) * 0.001; ok(f > e && blur > 0.6 * M.blur(0.33) && blur < 1.8 * M.blur(0.45), `the edge of a shadow is ${(blur * 100).toFixed(1)} cm wide, and the lamp makes it ${(M.blur(0.37) * 100).toFixed(1)}`); }

// ---- the eye
{ const pw = []; for (const h of [0.35, 0.7, 1.05, 1.4, 1.75, 2]) for (const far of [430, 800, 1600]) for (const s of [-1, 1]) { const r = M.ray(s * h, far); ok(Math.abs(r.at[2][0]) < 1e-9 && r.at[2][1] === -M.RETINA, 'a ray misses the middle of the retina'); ok(Math.abs(r.at[1][0]) < M.PUPIL / 2, 'a ray goes through the iris'); ok(Math.abs(r.at[1][0]) < Math.abs(r.at[0][0]), 'the front of the eye does not bend light inward'); pw.push(r.lens); }
  ok(Math.min(...pw) > 19 && Math.max(...pw) < 33, `the lens has ${Math.min(...pw).toFixed(1)} to ${Math.max(...pw).toFixed(1)} diopters`); { const far = [430, 800, 1600].map((f) => M.ray(1, f).lens); ok(far[0] > far[1] && far[1] > far[2] && far[0] - far[2] < 3, 'the lens does not get stronger for a nearer wall'); }
  ok(near(M.FOCAL, 16.7, 0.02) && near(2 * M.BALL, 24, 0.05) && M.FRONT > M.BALL && M.FRONT < 13.2, 'the eye is not the size of an eye'); ok(near(M.onRetina(180, 1000), 3.0, 0.02), 'a hand is the wrong size on the retina'); ok(inWindow(99 * D, 0) && !inWindow(10 * D, 0) && !inWindow(99 * D, Math.PI), 'the window is in the wrong side'); }

// ---- the cones
{ for (let c = 0; c < 3; c++) { let m = 0, at = 0; for (let nm = 400; nm <= 700; nm++) { const v = M.chance(nm, c); ok(v >= 0 && v <= M.BEST[c] + 1e-9, 'a cone catches more than its best'); if (v > m) { m = v; at = nm; } } ok(near(m, M.BEST[c], 0.01), 'a cone never reaches its best'); ok(Math.abs(at - [566, 541, 441][c]) < 8, `${M.KINDS[c]} cones are most sensitive at ${at} nm`); }
  const w = M.catches([1, 1, 1]), n = M.arrivals([1, 1, 1]); ok(w.every((v) => v < n[0] + n[1] + n[2]), 'a cone catches more photons than arrive'); ok(w[0] > 6e3 && w[0] < 6e4, `an L cone catches ${w[0].toFixed(0)} photons a second from the white wall`);
  // against a published rule: at 560 nm, 1 troland gives about 137 catches a second in an L cone 10° out, whose opening is wider than the 3 µm used here
  const troland = M.LUX * M.WALL.rho / Math.PI * Math.PI * (M.PUPIL / 2) ** 2, per = w[0] / troland; ok(137 / per > 1.5 && 137 / per < 6, `each troland gives ${per.toFixed(0)} catches`);
  const y = M.catches(amounts(3)), b = M.catches(amounts(4)); ok(y[2] < 0.1 * w[2] && y[0] > 0.8 * w[0] && y[1] > 0.7 * w[1], 'yellow light must leave the S cones alone'); ok(b[2] > 0.8 * w[2] && b[0] < 0.2 * w[0], 'blue light must reach mostly the S cones');
  const q = M.alone(amounts(3)); ok(q && q.nm > 565 && q.nm < 582, `yellow is matched by ${q?.nm} nm`); q.catches.forEach((v, k) => ok(Math.abs(v - y[k]) < 0.03 * y[0], `at ${q.nm} nm, ${M.KINDS[k]} cones catch ${v.toFixed(0)}, not ${y[k].toFixed(0)}`)); for (const m of [7, 5, 6]) ok(!M.alone(amounts(m)), `one wavelength passes for ${W.colorName(amounts(m))}`); for (const m of [1, 2, 4]) { const a = M.alone(amounts(m)); ok(a && Math.abs(a.nm - M.LAMPS[m >> 1].nm) < 12, `one lamp alone is matched by ${a?.nm} nm`); } ok(!M.alone([0, 0, 0]), 'no light is matched by some light'); }
{ const cones = mosaic(), share = [0, 1, 2].map((k) => cones.filter((c) => c.k === k).length / cones.length); ok(share[2] > 0.025 && share[2] < 0.08 && share[0] > share[1], `the kinds of cones are ${share.map((v) => v.toFixed(2))}`); ok(cones.every((c) => c.x < 0), 'a cone stands on the side that was cut away');
  const m = cones.slice(0, 400); let gap = 9; for (const a of m) for (const b of m) if (a !== b) gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y)); ok(gap > 2 * M.CONE.r * 0.9, `two cones are ${gap.toFixed(2)} µm apart, and each is ${2 * M.CONE.r} wide`); const S = m.filter((c) => c.k === 2); ok(S.length > 5, 'there are no S cones in view');
  // the photons, over a long run
  for (const [name, a, one] of [['yellow', amounts(3), null], ['white', amounts(7), null], ['one wavelength', amounts(3), M.alone(amounts(3))]]) {
    const P = photons(cones, 240, 3), T = 260; let most = 0, bad = 0; for (let t = 0; t < T; t += 0.05) { P.run(0.05, a, one); most = Math.max(most, P.live.length); for (const p of P.live) { const c = cones[p.i]; if (Math.hypot(p.x - c.x, p.y - c.y) > M.CONE.r || (p.caught ? p.w < M.CONE.inner || p.w > M.CONE.outer : p.w < M.CONE.outer)) bad++; if (one && p.nm !== one.nm) bad++; } }
    ok(!bad, `a photon goes in or ends beside its cone (${name})`); ok(most < 200, `${most} photons are drawn at once (${name})`); const want = one ? one.catches : M.catches(a), n = [0, 1, 2].map((k) => cones.slice(0, 240).filter((c) => c.k === k).length); P.tally.forEach((v, k) => { const e = want[k] / M.SLOW * T * n[k]; ok(Math.abs(v - e) < 5 * Math.sqrt(e + 1) + 0.05 * e, `${M.KINDS[k]} cones are drawn catching ${v}, and the model says ${e.toFixed(0)} (${name})`); });
  }
  const P = photons(cones, 240, 3); for (let i = 0; i < 100; i++) P.run(0.05, [0, 0, 0], null); ok(!P.live.length && !P.sent.some(Boolean), 'photons come with the lamps off'); }

// ---- the words, at every scale, for every mix of lamps on, off, blocked and half blocked
{ const text = new Set(), O = [0, 0.4, 1]; ok(W.STOPS.length === 4 && W.MIXES.length === 8 && new Set(W.MIXES).size === 8, 'four scales and eight mixes');
  for (const on of [[0.7, 0.7, 0.7], [0.7, 0.7, 0], [0, 0, 1], [0, 0, 0], [1, 0.3, 0.6], [0.2, 0.2, 0.2]]) for (const r of O) for (const g of O) for (const b of O) for (let i = 0; i < 4; i++) for (const want of [false, true]) {
    const open = [r, g, b], a = open.map((v, k) => on[k] / M.START * (v + M.STRAY_WALL)), state = W.stateOf(open, on), alone = M.alone(a), lit = state.some((s) => s === 'on' || s === 'part'), one = want && lit ? alone : null, o = { open, a, state, alone, one, wall: on.map((v) => v / M.START * (1 + M.STRAY_WALL)), away: 0.8, catches: M.catches(a) }, [t, p] = W.caption(i, o), all = `${t}. ${p}`; text.add(all);
    ok(t && p && !/undefined|NaN|null|  /.test(all) && !/ (light|lamps|lamp)? ?\. /.test(p.slice(0, 1)), `a caption is broken: ${all}`); ok(/\.$/.test(p) && !/\.$/.test(t), `a caption does not end as a sentence: ${all}`); ok(t.length <= 38 && p.length <= 172, `a caption is too long (${t.length}, ${p.length}): ${all}`); ok(!/colour|grey|metre/i.test(all), `not American English: ${all}`);
    if (i === 1) { const cut = state.map((s, k) => s === 'cut' && M.LAMPS[k].name).filter(Boolean), off = state.every((s) => s === 'off'); if (!off) { for (const c of cut) ok(new RegExp(`(blocks|all of) the [^.]*${c}`).test(p), `the words do not say that ${c} is blocked: ${all}`); state.forEach((s, k) => { if (s === 'on' && !state.includes('part')) ok(new RegExp(M.LAMPS[k].name, 'i').test(p), `the words leave out ${M.LAMPS[k].name}: ${all}`); }); if (state.every((s) => s === 'on')) ok(!/shadow looks/i.test(t), 'a lit wall is called a shadow'); } }
    if (i === 3 && lit) ok(/No single wavelength/.test(p) === (!alone && !one), `the words are wrong about a single wavelength: ${all}`);
    const n = W.numbers(i, o); ok(n.length === 3 && n.every(([v, k]) => v && k && !/NaN|undefined|Infinity/.test(v + k)), `a number is broken at scale ${i}: ${n}`); if (i < 2) n.forEach(([v], k) => ok(v === (on[k] < 0.02 ? 'off' : `${Math.round(open[k] * 100)}%`), `lamp ${k} shows ${v}`)); if (i === 3) n.forEach(([v], k) => ok(Math.abs(+v.replace(/,/g, '') - o.catches[k]) <= 0.006 * o.catches[k] + 1, `${M.KINDS[k]} cones show ${v}, not ${o.catches[k]}`));
  }
  for (let i = 0; i < 4; i++) ok(/\.$/.test(W.note(i)) && /\.$/.test(W.chartWords(i)), `the note at scale ${i} is not a sentence`); ok(W.TIME === '20 microseconds' && near(1 / M.SLOW, 20e-6, 1e-9), `a second is said to be ${W.TIME}`); for (const m of W.MIXES) ok(W.mixName(m).split(/red|green|blue/).length - 1 === (m & 1) + (m >> 1 & 1) + (m >> 2 & 1), `a button is misnamed: ${W.mixName(m)}`); console.log(`  ${text.size} different captions; ${hands.length} places for the hand; the forearm's shadow has an edge ${(blur * 100).toFixed(1)} cm wide`); }
void P0; void PARTS; void pose;
console.log(fails ? `${fails} checks failed` : 'shadows model: all checks passed'); process.exit(fails ? 1 : 0);
