// Checks the Colored shadows page's model without a browser. It fails if
//  - the three lamps together are not white, or a mix gets a name or a screen color that does not fit it;
//  - light does not fall off with distance and slant, or a shadow is not where a straight line from the lamp puts it, or its soft edge is not as wide as the lamp makes it;
//  - a place that a button names is not lit by just those lamps;
//  - the arm changes length, the hand or a foot goes into the wall or the floor, or the head turns farther than a person's can;
//  - a lamp's mirror does not send the chip's light straight forward, or its chip would need more current than such a chip carries;
//  - the wave in the chip has the wrong length, is not still at the mirror, grows by itself, or does not take its energy from the electron;
//  - the photons drawn on the wall are more or fewer than the lamps send, or a streak stands for another number than the page says;
//  - a sentence or a number on the page does not fit the model.
//
//   node tests/shadows/model.mjs        # about twenty seconds
import fs from 'node:fs';
import * as M from '../../js/shadows/model.js';
import * as W from '../../js/shadows/words.js';
import { unpack, pose, carry, REACH, PARTS } from '../../js/shadows/body.js';
import { figure, HAND, VIEW } from '../../js/shadows/figure.js';
import { wave, GRID, DT, faceAt, sAt, xAt } from '../../js/shadows/wave.js';
import { SETS, MOST, flights, standsFor } from '../../js/shadows/flight.js';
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
  ok(M.lampAt(0)[0] > 0 && M.lampAt(1)[0] < 0 && M.lampAt(2)[0] === 0, 'the lamps are not in the order of the exhibit'); for (let i = 0; i < 3; i++) for (const [a, b] of M.onLens(24)) { const p = M.lensAt(i, a, b), q = M.lampAt(i); ok(len(sub(p, q)) <= M.LENS * 1.0001 && Math.abs(dot(sub(p, q), M.frameOf(M.LAMPS[i].side).A)) < 1e-9, 'a lens is not a flat disc square to its lamp, chip and mirror'); } }

// ---- shadows, against straight lines
for (const d of [0.1, 0.35, 0.8]) for (const apart of [0.2, 0.42, 0.6]) for (let i = 0; i < 3; i++) {
  const p = [-0.3, 1.5, d], s = [...M.shadowOf(i, p, apart), 0], q = M.lampAt(i, apart); ok(len(sub(unit(sub(p, q)), unit(sub(s, q)))) < 1e-9, 'a shadow is off the line from its lamp'); ok(near(Math.abs(M.shadowOf(0, p, apart)[0] - M.shadowOf(2, p, apart)[0]), M.shift(d, apart), 1e-9), 'the shadows are not as far apart as shift() says');
  ok(M.shadowOf(0, p, apart)[0] < M.shadowOf(2, p, apart)[0] && M.shadowOf(2, p, apart)[0] < M.shadowOf(1, p, apart)[0], 'the red lamp hangs on the right, so its shadow must fall to the left');
}

// ---- the person: everywhere the hand can go
const hands = []; for (const x of [REACH.x[0], -0.45, -0.32, -0.15, REACH.x[1]]) for (const y of [REACH.y[0], 1.45, 1.6, REACH.y[1]]) for (const d of [HAND.d[0], 0.2, 0.37, 0.7, HAND.d[1]]) hands.push({ hand: [x, y], d });
let blur = 0; const found = Array(8).fill(0);
hands.forEach((h, n) => {
  const apart = [0.42, 0.14, 0.6][n % 3]; F.set({ ...h, apart }); const T = F.T, tag = `with the hand at ${h.hand}, ${h.d} m from the wall`;
  ok(Math.abs(T.hand[2] - h.d) < 1e-6, `the hand is ${T.hand[2].toFixed(2)} m from the wall, ${tag}`); const S = carry(T.parts[2], B.shoulder), E = carry(T.parts[2], B.elbow), E2 = carry(T.parts[3], B.elbow), Wr = carry(T.parts[3], B.wrist), W2 = carry(T.parts[4], B.wrist);
  ok(near(len(sub(S, E)), B.L1, 1e-6) && near(len(sub(E, Wr)), B.L2, 1e-6), `the arm changes length ${tag}`); ok(len(sub(E, E2)) < 1e-6 && len(sub(Wr, W2)) < 1e-6, `the arm comes apart ${tag}`); const bend = Math.acos(clamp(dot(unit(sub(S, E)), unit(sub(Wr, E))), -1, 1)) / D; ok(bend > 25 && bend < 179, `the elbow bends to ${bend.toFixed(0)}° ${tag}`);
  const P = F.S.P; let zlo = 9, ylo = 9; for (let i = 0; i < P.length; i += 3) { if (P[i + 2] < zlo) zlo = P[i + 2]; if (P[i + 1] < ylo) ylo = P[i + 1]; } ok(zlo > 0.004, `the person goes ${(-zlo * 100).toFixed(1)} cm into the wall ${tag}`); ok(ylo > -0.004, `the person goes into the floor ${tag}`);
  ok(Math.abs(F.yaw) <= 0.61 && F.pitch >= -0.51 && F.pitch <= 0.36, `the head turns too far ${tag}`);
  // the places that the buttons go to
  F.places().forEach((p, bits) => { if (!p) return; found[bits]++; const { open, a } = F.light(p.p, ON, 24); [0, 1, 2].forEach((i) => ok(bits >> i & 1 ? open[i] > 0.8 : open[i] < 0.2, `at the place for lamps ${bits}, ${(open[i] * 100).toFixed(0)}% of lamp ${i} gets through ${tag}`)); ok(F.S.hit(VIEW(T), [...p.p, 0]) >= 0.995, `the person hides the place for lamps ${bits} at the Shadows stop ${tag}`); if (h.d < 0.4 && h.d > 0.3 && apart > 0.3) ok(open.every((o) => o > 0.8 || o < 0.2), `the place for lamps ${bits} is at an edge ${tag}: ${open.map((v) => v.toFixed(2))}`); ok(a.every((v) => v >= 0), 'light is below nothing'); });
});
console.log("  the mixes are on the wall for", found.join(", "), "of", hands.length, "places of the hand"); ok(found.every((n) => n > hands.length * 0.4), `some mixes are seldom on the wall: ${found} of ${hands.length}`);
{ F.set({ hand: [-0.32, 1.57], d: 0.37, apart: 0.42 }); const pl = F.places(); ok(pl.every(Boolean), `at the start a mix is missing from the wall: ${pl.map((p) => (p ? 1 : 0))}`);
  // the soft edge of the forearm's shadow, as the light on the wall has it, against the width that the lamp and the distance give. The forearm is slanted, so the hand's own distance is only near it.
  const c = pl[3].p, prof = []; for (let x = -0.10; x <= 0.10; x += 0.001) prof.push(F.open(2, [c[0] + x, c[1]], 200)); const e = prof.findIndex((v, i) => i > 100 && v > 0.05), f = prof.findIndex((v, i) => i > 100 && v > 0.95); blur = (f - e) * 0.001; ok(f > e && blur > 0.6 * M.blur(0.33) && blur < 1.8 * M.blur(0.45), `the edge of a shadow is ${(blur * 100).toFixed(1)} cm wide, and the lamp makes it ${(M.blur(0.37) * 100).toFixed(1)}`); }

// ---- inside a lamp
for (const s of [-1, 0, 1]) { const f = M.frameOf(s); for (const [a, b] of [['X', 'Y'], ['Y', 'A'], ['A', 'X']]) ok(Math.abs(dot(f[a], f[b])) < 1e-9 && near(len(f[a]), 1, 1e-9), 'the directions of a lamp are not square'); ok(len(sub(add(f.O, f.A, M.CUP.glass), f.q)) < 1e-9 && len(sub(unit(sub(M.AIM, f.q)), f.A)) < 1e-9, 'a lamp does not point at its place on the wall'); ok(Math.abs(dot(sub(f.O, M.frameOf(0).q), M.frameOf(0).Y)) < 1e-9, 'the chips do not lie in the plane of the cut'); }
for (let r = 2 * M.CUP.f; r <= M.CUP.r; r += 0.002) { const s = M.cupAt(r), slope = r / (2 * M.CUP.f), n = unit([-slope, 0, 1]), u = unit([r, 0, s]), out = add(u, n, -2 * dot(u, n)); ok(Math.abs(out[0]) < 1e-9 && out[2] > 0.999, `at ${(r * 100).toFixed(1)} cm the mirror sends light off at ${out[0].toFixed(3)}`); } ok(Math.abs(M.cupAt(2 * M.CUP.f)) < 1e-9 && M.cupAt(M.CUP.r) < M.CUP.glass, 'the mirror does not fit between the chip and the glass');
M.LAMPS.forEach((l, i) => { const amps = M.FALLS[i] * 1.602e-19; ok(amps > 0.2 && amps < 1.5, `the ${l.name} chip needs ${amps.toFixed(2)} A`); ok(near(M.drop(i) * 1.602e-19 * l.nm, 1.986e-16, 0.002), 'the energy of an electron and of its photon differ'); const band = 0.4413 / M.train(i); ok(near(band, 299.8 * l.wide / l.nm ** 2, 0.002), 'the wave train is too short or too long for its band of wavelengths'); });
ok(M.drop(2) > M.drop(1) && M.drop(1) > M.drop(0), 'blue light must take the most energy');
// how strong the light of a lamp is, added up over the wall's whole side of the room, against the photons that it is said to send out
{ const q = M.lampAt(2); let s = 0; for (let x = -9; x < 9; x += 0.05) for (let y = -12; y < 9; y += 0.05) s += M.lands(2, [x, y, 0], [0, 0, 1]) * 0.0025; ok(near(s * M.RAIN[2], M.SENT[2], 0.06), `the wall's side of the room gets ${(s * M.RAIN[2]).toExponential(2)} photons of ${M.SENT[2].toExponential(2)}`); void q; }

// ---- the wave in the chip
const waves = [0, 1, 2].map((l) => { const w = wave(l), { ns, nx } = GRID; let before = 1, top = 0; while (w.falls < 1 || w.now) { w.step(1); const p = w.pairs.find((q) => q.left < 1); if (p) { ok(p.left <= before + 1e-9, 'an electron gains energy'); before = p.left; } top = Math.max(top, w.E.reduce((m, v) => Math.max(m, Math.abs(v)), 0)); if (w.t > 200) break; }
  ok(before < 0.01 && w.falls === 1, `an electron keeps ${(before * 100).toFixed(0)}% of its energy`); ok(Array.from({ length: nx }, (_, j) => w.E[j * ns]).every((v) => v === 0), 'the field is not 0 at the mirror');
  // the length of the wave straight up from the electron, in the crystal and in the drop: from how often the field changes sign, over a whole period
  const v = wave(l), rate = 0.2998 / (M.LAMPS[l].nm / 1000), p = (v.step(1), v.now), j0 = Math.round(p.x / GRID.d + (nx - 1) / 2); while (v.t < p.at + 4) v.step(1); const sums = [], steps = Math.round(1 / rate / DT); const re = new Float64Array(ns), im = new Float64Array(ns); for (let n = 0; n < steps; n++) { for (let i = 0; i < ns; i++) { const e = v.E[j0 * ns + i], a = 2 * Math.PI * n / steps; re[i] += e * Math.cos(a); im[i] += e * Math.sin(a); } v.step(1); }
  const turn = (s0, s1) => { const a = Math.round((s0 - GRID.from) / GRID.d), b = Math.round((s1 - GRID.from) / GRID.d); let t = 0; for (let i = a; i < b; i++) t += Math.atan2(re[i] * im[i + 1] - im[i] * re[i + 1], re[i] * re[i + 1] + im[i] * im[i + 1]); return Math.abs(t) / (2 * Math.PI) / (s1 - s0); }, per = turn(0.6, 2.1), want = M.INDEX[l] / (M.LAMPS[l].nm / 1000); sums.push(per); ok(near(per, want, 0.05), `in the ${M.LAMPS[l].name} chip a wave is ${(1000 / per).toFixed(0)} nm long, not ${(1000 / want).toFixed(0)}`);
  // with no current the light that is left goes away, and no more comes
  w.on = false; const now = w.E.reduce((s, e) => s + e * e, 0); w.step(Math.round(250 / DT)); const then = w.E.reduce((s, e) => s + e * e, 0); ok(then < 0.08 * now + 1e-6 && w.falls === 1, `with the lamp off ${(100 * then / now).toFixed(0)}% of the light stays, after ${w.falls} electrons`); ok(top < 1, `the field grows to ${top}`); return 1000 / per; });
{ const m = []; for (let x = -3; x < 3; x += 0.01) m.push(faceAt(x)); ok(Math.min(...m) > M.LAYER.face - M.LAYER.rough && Math.max(...m) < M.LAYER.face + M.LAYER.rough, 'the rough face is rougher than its layer allows'); ok(sAt(GRID.ns - 1) > M.LAYER.face + 2 && xAt(GRID.nx - 1) > 3, 'the grid is too small for the view'); }

// ---- the photons on their way
{ ok(M.PACE.length === 5 && near(M.pace(2), M.PACE[2], 1e-9) && near(M.pace(0.5), Math.sqrt(M.PACE[0] * M.PACE[1]), 1e-9), 'the time at a stop is not its own'); for (let z = 0; z < 2; z += 0.1) ok(M.pace(z) < M.pace(z + 0.1), 'time must slow down on the way into the lamp'); for (let z = 2; z < 4; z += 0.1) ok(M.pace(z) > M.pace(Math.min(4, z + 0.1)) - 1e-30, 'time must slow down on the way to the wall');
  const o = { z: 4, t: 1e-9, spot: [-0.35, 1.36], on: ON, shadow: -0.3, high: 0.0044, dpr: 1 }, all = flights(o), e = all.find((s) => SETS[s.seed].every); ok(e && all.length === 1, `at the wall there are ${all.length} sets of streaks, and only the one with every photon should be left`);
  M.RAIN.forEach((rain, i) => { const drawn = e.n / 3 * e.on[i] / (e.period / M.C) / (4 * e.r[0] * e.r[1]); ok(near(drawn, rain, 0.02), `the ${M.LAMPS[i].name} lamp is drawn with ${drawn.toExponential(2)} photons a second on a square meter, not ${rain.toExponential(2)}`); });
  let most = 0; for (let i = 0; i < 3; i++) for (let x = -1.7; x <= 1.7; x += 0.05) for (let y = 0.3; y < 2.5; y += 0.05) for (const apart of [0.14, 0.42, 0.6]) most = Math.max(most, M.lands(i, [x, y, 0], [0, 0, 1], apart)); ok(most / M.START < MOST * M.FULL && most < MOST, `a lamp sends ${most.toFixed(2)} to some place on the wall, and the sets allow ${MOST}`);
  for (let z = 0; z <= 4; z += 0.05) { const high = Math.exp([[Math.log(3.8e-6), Math.log(0.12), Math.log(2.9), Math.log(0.75), Math.log(0.0044)]].map((h) => { const k = Math.min(3, Math.floor(z)); return h[k] + (h[k + 1] - h[k]) * (z - k); })[0]), f = flights({ ...o, z, high }); ok(z < 0.32 || f.some((s) => s.show > 0.3), `at ${z.toFixed(2)} there is no light on its way`); ok(f.every((s) => s.step >= 0 && s.step < 1 && s.n > 0 && s.n < 40010 && s.period >= s.most - 1e-9), `at ${z.toFixed(2)} a set is broken`); } ok(!flights({ ...o, on: [0, 0, 0] }).length, 'light leaves lamps that are off'); void standsFor; }

// ---- the words, at every scale, for every mix of lamps on, off, blocked and half blocked
{ const text = new Set(), O = [0, 0.4, 1]; ok(W.STOPS.length === 5 && W.MIXES.length === 8 && new Set(W.MIXES).size === 8, 'five stops and eight mixes');
  for (const on of [[0.7, 0.7, 0.7], [0.7, 0.7, 0], [0, 0, 1], [0, 0, 0], [1, 0.3, 0.6], [0.2, 0.2, 0.2]]) for (const r of O) for (const g of O) for (const b of O) for (let i = 0; i < 5; i++) for (const lamp of i < 2 ? [0, 1, 2] : [2]) {
    const open = [r, g, b], a = open.map((v, k) => on[k] / M.START * (v + M.STRAY_WALL)), state = W.stateOf(open, on), o = { open, a, state, lamp, on, left: 1, one: true, wall: on.map((v) => v / M.START * (1 + M.STRAY_WALL)) }, [t, p] = W.caption(i, o), all = `${t}. ${p}`; text.add(all);
    ok(t && p && !/undefined|NaN|null|  /.test(all), `a caption is broken: ${all}`); ok(/\.$/.test(p) && !/\.$/.test(t), `a caption does not end as a sentence: ${all}`); ok(t.length <= 40 && p.length <= 178, `a caption is too long (${t.length}, ${p.length}): ${all}`); ok(!/colour|grey|metre/i.test(all), `not American English: ${all}`);
    const cut = state.map((s, k) => s === 'cut' && M.LAMPS[k].name).filter(Boolean), off = state.every((s) => s === 'off'), dark = !state.some((s) => s === 'on' || s === 'part');
    if (i === 3 && !off) { for (const c of cut) ok(new RegExp(`(blocks|all of) the [^.]*${c}`).test(p), `the words do not say that ${c} is blocked: ${all}`); state.forEach((s, k) => { if (s === 'on' && !state.includes('part')) ok(new RegExp(M.LAMPS[k].name, 'i').test(p), `the words leave out ${M.LAMPS[k].name}: ${all}`); }); if (state.every((s) => s === 'on')) ok(!/shadow looks/i.test(t), 'a lit wall is called a shadow'); }
    if (i === 4 && !off) M.LAMPS.forEach((l, k) => ok(new RegExp(`from the [^.]*${l.name}`).test(p) === (!dark && (state[k] === 'on' || state[k] === 'part')), `the words are wrong about where the photons come from: ${all}`));
    if (i < 2) ok(on[lamp] < 0.02 ? /off/.test(t) : new RegExp(M.LAMPS[lamp].name).test(all), `the words are about another lamp: ${all}`);
    const n = W.numbers(i, o); ok(n.length === 3 && n.every(([v, k]) => v && k && !/NaN|undefined|Infinity/.test(v + k)), `a number is broken at stop ${i}: ${n}`); if (i === 2 || i === 3) n.forEach(([v], k) => ok(v === (on[k] < 0.02 ? 'off' : `${Math.round(open[k] * 100)}%`), `lamp ${k} shows ${v}`)); if (i === 4) n.forEach(([v], k) => ok(on[k] < 0.02 ? v === '0' : Math.abs(parseFloat(v.replace(/,/g, '')) - a[k] * M.RAIN[k] * 1e-15) <= 0.06 * a[k] * M.RAIN[k] * 1e-15 + 1, `lamp ${k} shows ${v}`)); if (i < 2) ok(n[0][0] === `${M.LAMPS[lamp].nm} nm` && near(parseFloat(n[1][0]), waves[lamp], 0.05), `the chip's wave is ${n[1][0]} long, and drawn ${waves[lamp].toFixed(0)}`);
  }
  for (let i = 0; i < 5; i++) for (const l of [0, 1, 2]) ok(/\.$/.test(W.note(i, l)) && !/undefined|NaN/.test(W.note(i, l)) && /\.$/.test(W.chartWords(i)), `the note at stop ${i} is not a sentence`); ok(W.spanOfTime(M.PACE[2]) === '4 nanoseconds' && W.spanOfTime(M.PACE[4]) === '15 picoseconds' && W.spanOfTime(4e-15) === '4 femtoseconds' && W.spanOfTime(1e-9) === '1 nanosecond', `the times are written ${M.PACE.map(W.spanOfTime)}`); ok(W.span(M.PACE[2] * M.C) === '3.9 ft' && W.span(4.5e-3) === '4.5 mm', 'the distances are written wrong'); for (const m of W.MIXES) ok(W.mixName(m).split(/red|green|blue/).length - 1 === (m & 1) + (m >> 1 & 1) + (m >> 2 & 1), `a button is misnamed: ${W.mixName(m)}`); console.log(`  ${text.size} different captions; ${hands.length} places for the hand; the forearm's shadow has an edge ${(blur * 100).toFixed(1)} cm wide; waves in the chips are ${waves.map((v) => v.toFixed(0)).join(', ')} nm long`); }
void PARTS; void pose;
console.log(fails ? `${fails} checks failed` : 'shadows model: all checks passed'); process.exit(fails ? 1 : 0);
