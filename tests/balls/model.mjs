// Checks the Floating balls page's model without a browser. It fails if
//  - the air gains or loses momentum other than what the balls take, or a stream that is pushed one way does not push the ball the other;
//  - a ball does not come to rest where the push equals its weight, rises when the air is turned down, or is not brought back when it is pulled aside;
//  - one or two balls do not stay up, three stay up by themselves, or the balls sway far from the rate measured in the film;
//  - a ball enters another, the tube, the table or the panel, or bounces back higher than it fell;
//  - a dot of air enters a ball, jumps, or rises faster or slower than the room that the balls leave it says it must;
//  - the pressure is not highest under the ball and lowest at its side;
//  - the air round a ball, in the middle or aside, does not go where the flow simulation has it (tests/balls/les.c), or takes another time to get there, or has another pressure there;
//  - the stream leaves a gap to a ball that it runs along, goes round one side of it only, or turns sharply; or its rim is not slower than its middle, or its eddies do not grow with height;
//  - the push on a ball that is held aside is far from the simulation's;
//  - molecules gather or thin out anywhere, pass the ball's skin or each other, fly at the wrong speed, hit the skin at the wrong rate, or spread at the wrong rate;
//  - a view has too many dots, or a sentence or a number on the page is not the model's.
//
//   node tests/balls/model.mjs        # under a minute
import * as M from '../../js/balls/model.js';
import * as A from '../../js/balls/air.js';
import * as G from '../../js/balls/gas.js';
import * as W from '../../js/balls/words.js';
import { dots, byPressure, MAX, SIZE } from '../../js/balls/dots.js';
import { staleStamp } from '../stamp.mjs';
import * as T from '../../js/balls/around.js';
import { PART, HEIGHTS, middling } from './bake.mjs';
import fs from 'node:fs';

let fails = 0; const seen = new Set();
const ok = (cond, what) => { if (cond) return; fails++; const k = what.replace(/[\d.−-]+/g, '#'); if (seen.has(k)) return; seen.add(k); console.log('FAIL ' + what); };      // each kind of fault once
const near = (a, b, part) => Math.abs(a - b) <= part * Math.abs(b), len = (a) => Math.hypot(...a), steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const { R, TUBE, SPEEDS } = M, START = SPEEDS.start; { const e = staleStamp('balls'); if (e) ok(false, e); }

// ---- the stream by itself keeps its momentum while it widens and slows
{ const J = M.momentum(START); ok(near(J, M.RHO * START ** 2 * Math.PI * TUBE.ri ** 2, 1e-9), 'the momentum at the mouth'); let was = 1e9;
  for (const s of steps(0, 1, 60)) { const b = M.widthAt(s), U = M.speedOf(J, b); ok(near(M.RHO * U * U * Math.PI * b * b * M.shape(b), J, 1e-9), 'the stream keeps its momentum'); ok(U <= was + 1e-9, 'the stream slows as it rises'); was = U; ok(near(M.widthAt(M.lengthFor(b)), b, 1e-6), 'width and length agree'); }
  ok(near(M.widthAt(1) - M.widthAt(0.9), 0.0094, 0.03), 'far from the tube it widens by 9.4 cm in a meter'); ok(near(M.speedOf(J, TUBE.ri), START, 1e-9), 'it starts at the speed of the air in the tube'); }

// ---- the push on a ball, and what it does to the stream
for (const U of [15, START, 25]) for (const ex of steps(-0.09, 0.09, 9)) for (const y of [0.13, 0.2, 0.35]) {
  const b = M.newBall([ex, y, 0.01]), S = M.stream(U, [b]), s = S[0], out = S[1]; ok(near(out.J, s.J - s.F[1], 1e-6) || s.F[1] > 0.9 * s.J, 'the stream loses the push that the ball gets');
  if (Math.abs(out.m[0]) < 0.89) ok(Math.abs(s.J * s.m[0] - s.F[0] - out.J * out.m[0]) < 1e-9, 'sideways, what the ball gets the stream loses'); if (Math.abs(ex) > 0.005) { ok(s.F[0] * ex < 0, `a ball ${ex.toFixed(3)} m aside is pushed back`); ok(out.m[0] * ex > 0, 'the air leaves toward the side the ball is on'); } ok(s.F[1] > 0, 'the air pushes up');
}
{ const up = steps(0.115, 0.7, 60).map((y) => M.stream(START, [M.newBall([0, y, 0])])[0].F[1]); for (let i = 1; i < up.length; i++) ok(up[i] < up[i - 1], 'the push gets weaker with height'); }
{ let was = 0; for (const U of steps(12, SPEEDS.max, 14)) { const [b] = M.rest(U, 1), F = M.stream(U, [b])[0].F[1]; ok(b.p[1] >= was - 1e-4, 'more air lifts a ball higher'); was = b.p[1]; if (b.p[1] > R + 0.004) ok(near(F, M.WEIGHT, 0.02), `at rest the push is ${(F / M.WEIGHT).toFixed(3)} of the weight`); }
  const [lo, hi] = M.rest(START, 2), S = M.stream(START, [lo, hi]); ok(near(S[0].F[1], M.WEIGHT, 0.03) && near(S[1].F[1], M.WEIGHT, 0.03), 'each of two balls gets a push equal to its weight'); ok(near(S[2].J, S[0].J - 2 * M.WEIGHT, 0.03), 'the stream above two balls has lost the weight of both'); ok(hi.p[1] - lo.p[1] > 2 * R + 0.005, 'two balls rest apart'); }

// ---- the balls in time
const apart = (S) => { for (const b of S.balls) { const [x, y, z] = b.p, r = Math.hypot(x, z); ok(y > M.TABLE + R - 0.004 && z > M.BACK + R - 0.004 && Math.abs(x) < M.SIDE - R + 0.004, 'a ball is in the table, the panel or a side'); const q = Math.min(Math.max(r, 0), TUBE.ro), rim = r < TUBE.ri ? TUBE.ri : q; ok(y > 0 ? Math.hypot(y, r - rim) > R - 0.004 : r > TUBE.ro + R - 0.004, 'a ball is in the tube'); }
  for (let i = 0; i < S.balls.length; i++) for (let j = 0; j < i; j++) ok(Math.hypot(...S.balls[i].p.map((v, c) => v - S.balls[j].p[c])) > 2 * R - 0.004, 'two balls are in one place'); };
const go = (U, n, seed, secs, each) => { const S = { U, balls: M.rest(U, n), rnd: M.randomness(seed) }; let t = 0; for (; t < secs; t += 1 / 120) { M.step(S, 1 / 120); if (each) each(S, t); if (Math.round(t * 120) % 12 === 0) { apart(S); if (!S.balls.every(M.isUp)) return { t, S }; } } return { t: secs, S }; };
const rate = (a) => { const m = mean(a); let n = 0; for (let i = 1; i < a.length; i++) if ((a[i - 1] - m) * (a[i] - m) < 0) n++; return n / 2 / (a.length / 120); };
for (const U of [15, START, 25]) for (const seed of [1, 2]) ok(go(U, 1, seed, 40).t >= 40, `one ball falls out at ${U} m/s`);
{ let held = 0; const lo = [], hi = []; for (let seed = 1; seed <= 6; seed++) { const a = [], b = []; if (go(START, 2, seed, 30, (S) => { a.push(S.balls[0].p[0]); b.push(S.balls[1].p[0]); }).t >= 30) { held++; lo.push(rate(a)); hi.push(rate(b)); } } ok(held >= 5, `two balls stay up for 30 s in ${held} of 6 runs`);
  ok(mean(lo) > 2.3 && mean(lo) < 4, `the lower ball sways ${mean(lo).toFixed(1)} times a second; the film has 3.4`); ok(mean(hi) > 1 && mean(hi) < 2.4, `the upper ball sways ${mean(hi).toFixed(1)} times a second; the film has 1.5`); console.log(`  sway: ${mean(lo).toFixed(2)} and ${mean(hi).toFixed(2)} a second; two balls up in ${held} of 6 runs`); }
{ const t = [1, 2, 3, 4, 5, 6].map((s) => go(START, 3, s, 40).t), fast = [1, 2, 3, 4, 5, 6].map((s) => go(SPEEDS.max, 3, s, 40).t); ok(Math.max(...t) < 30, 'three balls stay up by themselves'); ok(mean(fast) > mean(t), 'more air does not help three balls'); console.log(`  three balls stay up ${t.map((v) => v.toFixed(0)).join(', ')} s, and ${fast.map((v) => v.toFixed(0)).join(', ')} s with the most air`); }
{ const S = { U: 0.001, balls: [M.newBall([0.22, 0.4, 0])], rnd: M.randomness(4) }; let top = 0.4, was = 9, vy = 0; const tops = []; for (let k = 0; k < 900; k++) { M.step(S, 1 / 120); const b = S.balls[0]; if (vy > 0 && b.v[1] <= 0) tops.push(b.p[1]); vy = b.v[1]; } was = top; for (const t of tops) { ok(t <= was + 1e-6, 'a ball bounces higher than it fell'); was = t; } ok(tops.length > 2 && Math.abs(S.balls[0].p[1] - M.TABLE - R) < 0.003, 'a dropped ball bounces and comes to rest on the table'); }
{ const b = M.newBall([0.02, 0.2, 0]), slow = 33; b.held = [0.12, 0.2, 0]; for (let k = 0; k < 60; k++) M.carry(b, 1 / 60, slow); ok(len(b.p.map((v, c) => v - b.held[c])) < 1e-3, 'a held ball goes where the hand is'); b.p = [0, 0.2, 0]; M.carry(b, 1 / 60, slow); ok(near(b.v[0], b.p[0] * 60 / slow, 1e-6), 'a hand in slowed time is slowed too'); }

// ---- the dots of air
const pose = (list) => list.map((p) => M.newBall(p)), POSES = [[[0, 0.21, 0], [0, 0.44, 0]], [[0.05, 0.2, 0], [0.01, 0.44, 0]], [[0.004, 0.12, -0.003], [0.02, 0.33, 0.01], [-0.02, 0.54, 0]], [[-0.08, 0.17, 0.02], [0.06, 0.33, 0]], [[0, 0.112, 0]], [[0.3, -0.1, 0.05], [0.01, 0.25, 0]]];
for (const p of POSES) for (const U of [12, START, 26]) {
  const balls = pose(p), F = A.flow(U, balls), L = A.trace(F, A.lines(90, 3)); let high = -9, low = 9;
  for (const l of L) for (let k = 0; k < 7; k++) { A.eddies(F, l, k * 0.013); let was = null; const end = l.t[A.NY - 1]; for (const tau of steps(1e-5, end * 0.999, 90)) { if (!A.find(F, l, tau)) continue; const [x, y, z, cp, a] = A.bit; ok([x, y, z, cp, a].every(isFinite), 'a dot has a place'); for (const b of balls) if (b.p[1] > 0) ok(Math.hypot(x - b.p[0], y - b.p[1], z - b.p[2]) > R - 1e-4, 'a dot of air is in a ball'); if (y < 0) ok(Math.hypot(x, z) < TUBE.ri + 1e-3, 'air goes through the wall of the tube'); if (y > 0.004) { high = Math.max(high, cp); low = Math.min(low, cp); } if (was) { const d = Math.hypot(x - was[0], y - was[1], z - was[2]) / (end / 90); ok(d < 3.2 * U, `a dot moves at ${(d / U).toFixed(1)} times the speed in the tube`); } was = [x, y, z]; } }
  ok(high > 0.3 && high < 1.35, `the highest pressure is ${high.toFixed(2)} of the stream's`); ok(low < -0.05 && low > -1.3, `the lowest pressure is ${low.toFixed(2)} of the stream's`);
}
// ---- the air against the flow simulation: the middle place, time and pressure of the air from each part of the tube, at each height, in nine poses
const passing = (balls, U, heights, lines, times) => { const F = A.flow(U, balls), L = A.trace(F, A.lines(lines, 1)), out = []; for (const l of L) for (let j = 0; j < times; j++) { A.eddies(F, l, j * 0.0137 + 5); for (const y of heights) { let a = 0, b = l.t[A.NY - 1] * 0.9999; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (!A.find(F, l, m) || A.bit[1] > y) b = m; else a = m; } if (A.find(F, l, a)) out.push({ y, l, c: l.c, s: l.s, r: l.r, x: A.bit[0], z: A.bit[2], t: a * U + A.LOW, cp: A.bit[3] }); } } return out; };
{ const D = JSON.parse(fs.readFileSync(new URL('./flow.json', import.meta.url))), off = [[], [], [], []], Y = HEIGHTS.map((k) => 0.0125 * (k + 1)); let n = 0;
  for (const [p, H] of Object.entries(D)) { const [e, h] = p.split(',').map(Number), P = passing([M.newBall([e, h, 0])], 15, Y, 200, 6); for (const [key, v] of Object.entries(H)) { const [k, part] = key.split(','), q = P.filter((d) => d.y === Y[HEIGHTS.indexOf(+k)] && PART[part](d.c, d.s)); n++; [middling(q.map((d) => d.x * 1000)), middling(q.map((d) => Math.abs(d.z) * 1000)), middling(q.map((d) => d.t * 1000)), 100 * middling(q.map((d) => d.cp))].forEach((w, i) => off[i].push(Math.abs(w - v[i]))); } }
  ok(n > 230, `only ${n} numbers from the simulation`); const text = off.map((a, i) => { a.sort((p, q) => p - q); const mid = a[a.length >> 1], far = a[Math.floor(a.length * 0.95)], [m, f] = [[5, 28], [5, 28], [14, 95], [5, 16]][i], what = ['toward the ball', 'across', 'late', 'pressure'][i]; ok(mid < m && far < f, `${what}: the air is typically ${mid.toFixed(0)}, and in one case of 20 ${far.toFixed(0)}, from the simulation`); return `${what} ${mid.toFixed(0)} (${far.toFixed(0)})`; }); console.log(`  off the simulation, typically (one in 20): ${text.join(', ')}; mm, and hundredths of the stream's pressure`); }
// the push on a ball that is held aside
{ const J = M.momentum(15); let bad = [0]; T.OFF.forEach((e, i) => T.HIGH.forEach((h, j) => { if (e < 0.05 || e > 0.13) return; const k = i * T.HIGH.length + j, s = M.stream(15, [M.newBall([e, h, 0])])[0], a = Math.abs(s.up / J - T.UP[k]), b = Math.abs(s.side[0] / J - T.SIDE[k]); for (const v of [a, b]) if (v > bad[0]) bad = [v, e, h]; })); ok(bad[0] < 0.075, `with the ball ${bad[1]} m aside and ${bad[2]} m up, the push is ${bad[0].toFixed(2)} of the stream's momentum off the simulation`); }
// the stream runs along a ball that is pulled aside, in front of it and behind it too, and does not turn sharply
for (const [e, h] of [[0.04, 0.15], [0.05, 0.25], [0.06, 0.11], [0.07, 0.2], [0.08, 0.13], [0.093, 0.102], [0.09, 0.18]]) for (const way of [0, 2.2]) {
  const b = M.newBall([e * Math.cos(way), h, e * Math.sin(way)]), P = passing([b], START, [h - 0.02], 240, 5).map((d) => { const x = d.x - b.p[0], z = d.z - b.p[2]; return { gap: Math.hypot(x, z) - Math.sqrt(R * R - 0.0004), aside: -x * Math.sin(way) + z * Math.cos(way), toward: x * Math.cos(way) + z * Math.sin(way) }; }), close = P.filter((d) => d.gap < 0.03);
  const facing = P.filter((d) => Math.abs(d.aside) < 0.02 && d.toward < 0).map((d) => d.gap), at5 = facing.sort((p, q) => p - q)[Math.floor(facing.length * 0.05)]; ok(facing.length > 20 && at5 < 0.004, `pulled ${e} m aside, there is a gap of ${(at5 * 1000).toFixed(0)} mm between the ball and the stream`);
  for (const s of [-1, 1]) { const part = close.filter((d) => d.aside * s > 0.045).length / P.length; ok(part > 0.05, `pulled ${e} m aside at ${h} m, only ${(100 * part).toFixed(0)}% of the air goes round ${s > 0 ? 'one' : 'the other'} side of the ball`); }
  const F = A.flow(START, [b]); for (const l of A.trace(F, A.lines(80, 2))) for (let k = 8; k < A.NY - 22; k++) { const y = A.LOW + k * A.DY; if (y < h + 0.12) continue; const bend = Math.hypot(l.x[k + 1] - 2 * l.x[k] + l.x[k - 1], l.z[k + 1] - 2 * l.z[k] + l.z[k - 1]) / A.DY; ok(bend < 0.45, `above a ball ${e} m aside the air turns by ${bend.toFixed(2)} in ${(A.DY * 100).toFixed(1)} cm`); }
}
// the stream by itself: as wide as such a stream is, slower at its rim, with eddies that are bigger higher up and stronger at the rim
{ const P = passing([], START, [0.05, 0.2, 0.5], 240, 12), at = (y) => P.filter((d) => d.y === y), part = (y, f) => { const a = at(y).map((d) => Math.hypot(d.x, d.z) * 1000).sort((p, q) => p - q); return a[Math.floor(a.length * f)]; }, stray = (y, lo, hi) => Math.sqrt(mean(at(y).filter((d) => d.r > lo && d.r < hi).map((d) => { const k = Math.min(A.NY - 2, Math.floor((y - A.LOW) / A.DY)); return ((d.x - d.l.x[k]) ** 2 + (d.z - d.l.z[k]) ** 2) * 1e6; }))), late = (y, lo, hi) => mean(at(y).filter((d) => d.r > lo && d.r < hi).map((d) => d.t));
  ok(part(0.05, 0.9) < 46 && part(0.2, 0.5) > 25 && part(0.2, 0.5) < 32 && part(0.2, 0.9) > 45 && part(0.2, 0.9) < 60 && part(0.5, 0.5) > 29 && part(0.5, 0.5) < 45 && part(0.5, 0.9) > 58 && part(0.5, 0.9) < 90, `the stream alone is ${[0.05, 0.2, 0.5].map((y) => `${part(y, 0.5).toFixed(0)} and ${part(y, 0.9).toFixed(0)} mm`).join(', ')} wide`);
  ok(late(0.5, 0.9, 1) > 1.3 * late(0.5, 0, 0.4), 'the rim of the stream is not slower than its middle'); ok(stray(0.2, 0.8, 1) > 2 * stray(0.05, 0.8, 1) && stray(0.5, 0, 0.4) > 2 * stray(0.2, 0, 0.4), 'the eddies do not grow with height'); ok(stray(0.2, 0.8, 1) > 2 * stray(0.2, 0, 0.4), 'the eddies are not strongest at the rim'); }
{ // where the pressure is highest and lowest
  const balls = pose([[0, 0.21, 0]]), F = A.flow(START, balls), L = A.trace(F, A.lines(200, 1)); let hi = [-9], lo = [9]; for (const l of L) for (let k = 0; k < A.NY; k++) { const y = A.LOW + k * A.DY; if (l.cp[k] > hi[0]) hi = [l.cp[k], y]; if (l.cp[k] < lo[0]) lo = [l.cp[k], y]; } ok(hi[1] < 0.12 && hi[1] > 0.02, `the highest pressure is at ${hi[1].toFixed(2)} m, not just under the ball`); ok(Math.abs(lo[1] - 0.21) < 0.06, `the lowest pressure is at ${lo[1].toFixed(2)} m, not at the ball's side`); }
{ // no air is made or lost: where the balls leave less room, it goes faster by just that much
  const balls = pose([[0.02, 0.21, 0], [0, 0.44, 0.01]]), F = A.flow(START, balls), h = 2e-5; for (const y of steps(0.03, 0.62, 40)) for (const [x, z] of [[0.012, 0.01], [-0.03, 0.02], [0.05, -0.04], [-0.07, -0.06]]) { const at = (a, b) => { A.at[0] = a; A.at[1] = b; const s = A.place(F, y, 0); return [A.at[0], A.at[1], s]; }, a = at(x - h, z), b = at(x + h, z), c = at(x, z - h), d = at(x, z + h), s = at(x, z)[2], jac = ((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])) / (4 * h * h); if (jac > 0.2) ok(near(s, jac, 0.12), `at ${y.toFixed(2)} m the air has ${jac.toFixed(2)} of the room and slows to ${s.toFixed(2)}`); } }
{ const tone = (cp) => [...byPressure(cp)]; ok(tone(0.5)[0] > 2 * tone(0.5)[2] && tone(-0.5)[2] > 2 * tone(-0.5)[0], 'orange is higher pressure, blue lower'); ok(Math.max(...tone(0)) - Math.min(...tone(0)) < 0.2, 'air at the room\'s pressure is white'); }

// ---- the air just under the ball
{ ok(G.along(0) === 0 && G.toward(0) === 0, 'at the skin the air stands still'); ok(near(G.along(1.98), 0.99, 0.004), 'the slowed layer ends where Homann found'); ok(near(G.toward(12), 12 - 0.5689, 1e-3), 'far out the air comes up as if there were no friction');
  const w = G.under(20, [0, 0]), o = [0, 0, 0], q = [0, 0, 0], r = [0, 0, 0]; for (const d of [4e-5, 1e-4, 4e-4, 2e-3]) { const h = d * 0.2; G.drift(w, 1e-3, d, 0, o); G.drift(w, 1e-3, d + h, 0, q); G.drift(w, 1e-3, d - h, 0, r); ok(near(-(q[1] - r[1]) / 2 / h, 2 * o[0] / 1e-3, 0.03), 'what comes up goes out at the sides'); ok(o[1] < 0 && o[0] > 0, 'the air comes up and spreads'); } }
const VIEW = 16e-9;
{ const w = G.under(20, [0.004, 0.002]);
  for (const [h, dt, n] of [[5e-3, 1e-3 / 60, 200], [2e-5, 3e-7 / 60, 200], [4e-7, 1.4e-9 / 60, 240], [6e-8, 1e-10 / 60, 300], [VIEW, 15e-12 / 60, 1500]]) {
    const g = G.gas(3, VIEW), view = { w: h * 1.1, h, top: 0.27 }; g.fit(view, 420); let hits = 0, room = 0, v = 0, m = 0; const tally = new Map(); for (let k = 0; k < n; k++) { const a = g.hits; g.run(dt, w); hits += g.hits - a; for (const s of g.sets.values()) { let T = tally.get(s.k); if (!T) tally.set(s.k, T = Array(6).fill(0)); for (let i = 0; i < s.n; i++) { const d = s.p[3 * i + 1]; ok(d >= 0 && d <= s.D && Math.abs(s.p[3 * i]) <= s.X && Math.abs(s.p[3 * i + 2]) <= s.Z, 'a molecule is past the skin or out of its box'); T[Math.min(5, Math.floor(d / s.D * 6))]++; if (k === n - 1) { v += len([s.v[3 * i], s.v[3 * i + 1], s.v[3 * i + 2]]); m++; } } } }
    for (const [k, T] of tally) { const s = g.sets.get(k); if (s.n > 250) ok(Math.max(...T) < 1.3 * Math.min(...T), `at ${h} m molecules gather: ${T.map((t) => (t / n).toFixed(0)).join(' ')}`); } if (h < 1e-6) ok(near(v / m, M.FAST, 0.05), `molecules fly at ${(v / m).toFixed(0)} m/s, not ${M.FAST.toFixed(0)}`);
    if (h === VIEW) { for (const s of g.sets.values()) room += s.n * 0 + 4 * s.X * s.Z * (s.n / (4 * s.X * s.Z * s.D)) / M.NUMBER; const want = M.HITS * room * dt * n; ok(near(hits, want, 0.12), `${hits} hits on the skin where ${want.toFixed(0)} are due`);
      const last = [...g.sets.values()].find((s) => s.all); let count = 0; for (const s of g.sets.values()) for (let i = 0; i < s.n; i++) if (Math.abs(s.p[3 * i]) < last.X && Math.abs(s.p[3 * i + 2]) < last.Z && s.p[3 * i + 1] < last.D) count++; ok(near(count, M.NUMBER * 4 * last.X * last.Z * last.D, 0.06), `${count} molecules where there should be ${(M.NUMBER * 4 * last.X * last.Z * last.D).toFixed(0)}`); }
  }
  // how fast they spread out, in straight flights and in the steps that stand for many of them
  const spread = (h, dt, n) => { const g = G.gas(9, VIEW), still = { a: 0, e: [0, 0], thin: 1 }; g.fit({ w: h * 1.1, h, top: 0.27 }, 420); let sum = 0, m = 0; const at = new Map([...g.sets].map(([k, s]) => [k, new Float64Array(s.n * 3)])); for (let k = 0; k < n; k++) { g.run(dt, still); for (const [q, s] of g.sets) { const D = at.get(q); for (let i = 0; i < 3 * s.n; i += 3) D[i] += s.p[i] - s.q[i]; } } for (const D of at.values()) for (let i = 0; i < D.length; i += 3) { sum += D[i] ** 2; m++; } return sum / m / (2 * dt * n); };
  const fine = spread(2e-6, 4e-10, 40), coarse = spread(2e-5, 5e-9, 40); ok(fine > 1.5e-5 && fine < 2.4e-5, `molecules spread at ${fine.toExponential(1)} m²/s; air has about 2e-5`); ok(near(fine, coarse, 0.25), 'the two ways of moving molecules spread them alike'); }

// ---- the pictures: enough dots at every zoom, and never more than fit
{ const D = dots(), balls = M.rest(START, 2), s = M.stream(START, balls)[0], hero = { Uc: s.Uc, e: [0, 0], y: balls[0].p[1] - R, cp: 0.95 }; for (const h of steps(Math.log(0.62), Math.log(VIEW), 60).map(Math.exp)) { const z = h > 0.0044 ? 1 + Math.log(0.62 / h) / Math.log(0.62 / 0.0044) : 2 + Math.log(0.0044 / h) / Math.log(0.0044 / VIEW); D.fill({ P: [0, hero.y, 0], h, w: h * 1.12, box: h > 0.3 ? [-0.4, 0.4, -0.1, 0.8] : [-0.7 * h, 0.7 * h, hero.y - 0.85 * h, hero.y + 0.4 * h], top: 0.27, px: 800, z, U: START, A: 40, blur: 1e-4 * h, dot: 1.8, many: 2000, mols: 430, last: VIEW }, balls, hero, 0); let on = 0; for (let i = 0; i < D.n; i++) { const w = i * SIZE; ok(D.out.subarray(w, w + SIZE).every(isFinite), 'a dot is drawn nowhere'); if (Math.abs(D.out[w + 3]) < h * 0.56 && D.out[w + 4] > -0.73 * h && D.out[w + 4] < 0.3 * h) on += D.out[w + 9]; } ok(D.n < MAX, `${D.n} dots are too many at a view of ${h.toPrecision(2)} m`); ok(on > 60 && on < 3200, `${on.toFixed(0)} dots in a view of ${h.toPrecision(2)} m`); } }

// ---- a dot goes on from where it was: with a blur as long as a frame, the tail of each dot is where a dot was in the frame before
for (const [h, slow] of [[0.62, 33], [0.2, 80], [0.08, 200], [0.03, 400], [0.012, 700], [0.004, 1100], [1e-6, 1.3e8], [VIEW, 1 / 15e-12]]) {
  const D = dots(), S = { U: START, balls: M.rest(START, 2), rnd: M.randomness(5) }, dt = 1 / 60 / slow; let A0 = 40, was = null, P0 = null, off = 0, all = 0; M.step(S, 0.4);
  for (let k = 0; k < 12; k++) {
    if (k) { M.step(S, dt); A0 += START * dt; } const b = S.balls[0], s = M.stream(START, S.balls)[0], P = [b.p[0], b.p[1] - R, b.p[2]], hero = { Uc: s.Uc, e: [-s.e[0], -s.e[1]], y: P[1], cp: 0.95 };
    D.fill({ P, h, w: h * 1.12, box: h > 0.3 ? [-0.35, 0.35, -0.03, 0.6] : [P[0] - 0.7 * h, P[0] + 0.7 * h, P[1] - 0.85 * h, P[1] + 0.4 * h], top: 0.27, px: 800, z: h > 0.0044 ? 1.5 : h > 2e-8 ? 2.5 : 3, U: START, A: A0, blur: dt, dot: 1.8, many: 1200, mols: 300, last: VIEW }, S.balls, hero, k ? dt : 0);
    const cell = h * 0.004, heads = new Map(), key = (x, y, z) => `${x},${y},${z}`, at = (v) => Math.floor(v / cell); const shift = P0 ? P.map((v, c) => v - P0[c]) : null;
    if (was) for (let i = 0; i < D.n; i++) { const w = i * SIZE, q = [0, 1, 2].map((c) => D.out[w + c] + (h > 1e-3 ? shift[c] : 0)); if (D.out[w + 9] < 0.3 || Math.abs(q[0]) > 0.45 * h || q[1] < -0.6 * h || h > 0.3 && P[1] + q[1] < 0.02) continue; all++; let hit = false; for (let a = -1; a < 2 && !hit; a++) for (let b2 = -1; b2 < 2 && !hit; b2++) for (let c = -1; c < 2 && !hit; c++) hit = (was.get(key(at(q[0]) + a, at(q[1]) + b2, at(q[2]) + c)) || []).some((o) => Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]) < cell); if (!hit) off++; }
    for (let i = 0; i < D.n; i++) { const w = i * SIZE, q = [D.out[w + 3], D.out[w + 4], D.out[w + 5]], k2 = key(...q.map(at)); if (!heads.has(k2)) heads.set(k2, []); heads.get(k2).push(q); } was = heads; P0 = P;
  }
  ok(all > 200 && off < 0.04 * all, `at a view of ${h.toPrecision(2)} m ${off} of ${all} dots start where no dot was`);
}

// ---- the pressure under a ball can carry it, also when it all but shuts the tube
for (const U of steps(SPEEDS.min, SPEEDS.max, 8)) { const balls = M.rest(U, 2), s = M.stream(U, balls)[0], p = 0.5 * M.RHO * U * U * M.topPressure(U, s); ok(p > M.EXTRA && (s.gap > 0.02 || p * Math.PI * TUBE.ri ** 2 > 0.8 * (M.WEIGHT + (s.over || 0))), `at ${U.toFixed(1)} m/s the highest pressure, ${p.toFixed(0)} Pa, could not hold the ball up`); }
// ---- a ball let go beside the stream falls to the table, whatever the eddies do (now and then it bounces back into the stream afterwards)
{ let high = -9; for (let s = 1; s <= 24; s++) { const S = { U: SPEEDS.start, balls: M.rest(SPEEDS.start, 2), rnd: M.randomness(s) }; M.step(S, 0.5 + (s % 9) * 0.3); const b = S.balls[1]; b.p = [s % 2 ? 0.24 : -0.24, b.p[1], b.p[2]]; b.v = [0, 0, 0]; let low = 9; for (let k = 0; k < 60; k++) { M.step(S, 0.016); low = Math.min(low, b.p[1]); } high = Math.max(high, low); }
  ok(high < M.TABLE + R + 0.02, `a ball let go beside the stream gets no lower than ${high.toFixed(3)} m`); }
// ---- a few dots, as on a phone, still show a stream that fills the tube
{ let worst = 0, sum = 0, n = 0; for (let A0 = 30; A0 < 33; A0 += 0.11) { const b = M.rest(SPEEDS.max, 2), D = dots(); D.fill({ P: [0, 0, 0], h: 0.84, w: 0.8, box: [-0.4, 0.4, -0.03, 0.8], top: 0.27, px: 800, z: 1, U: SPEEDS.max, A: A0, blur: 5e-4, dot: 1.8, many: 1000, mols: 100, last: VIEW }, b, null, 0);
  for (let y = 0.0; y < 0.3; y += 0.05) { let x = 0, z = 0, k = 0; for (let i = 0; i < D.n; i++) { const w = i * SIZE; if (D.out[w + 4] < y || D.out[w + 4] > y + 0.05) continue; x += D.out[w + 3]; z += D.out[w + 5]; k++; } const off = k ? Math.hypot(x, z) / k / TUBE.ri : 9; worst = Math.max(worst, off); sum += off; n++; } }
  ok(worst < 0.5 && sum / n < 0.125, `the dots bunch up on one side of the stream: ${worst.toFixed(2)} of the tube at worst, ${(sum / n).toFixed(2)} on average`); }

// ---- the words
{ const o = { n: 2, up: 2, over: 0.0024, here: 0.0023, time: 12.4, best: 20, push: M.WEIGHT, speed: 46, thin: 4.4e-4 }, all = [0, 1, 2, 3].flatMap((i) => [...W.caption(i, o), ...W.numbers(i, o).flat(), W.note(i), W.note(i, 2.2e-8), W.upText(o)]).join(' | ');
  ok(near(M.EXTRA, M.WEIGHT / (Math.PI * R * R), 1e-9) && near(W.FACTS.oneIn, M.P0 / M.EXTRA, 1e-3) && all.includes(W.num(W.FACTS.oneIn)) && all.includes(W.num(W.FACTS.oneIn + 1)), 'one extra hit in this many holds the ball up'); ok(near(M.WEIGHT / 9.80665 / 0.45359237 * 16, +W.oz(M.WEIGHT).split(' ')[0], 0.05), 'the weight in ounces');
  ok(near(M.FAST, 464, 0.01) && all.includes('1,040 mph'), 'the mean speed of a molecule'); ok(near(W.FACTS.hits, M.P0 / Math.sqrt(2 * Math.PI * M.AIR_MASS * M.KB * M.KELVIN) * 1e-21 / 1e6, 0.01), 'hits on a square micrometer each nanosecond'); ok(near(M.SPACING, 3.4e-9, 0.02) && near(M.FREE, 66e-9, 0.03), 'the gas is ordinary air');
  ok(W.caption(0, { ...o, up: 1 })[0] === 'One fell' && W.caption(0, { ...o, n: 3, up: 1 })[0] === 'They fell' && /three/.test(W.caption(0, { ...o, n: 3, up: 3 })[0]), 'the words fit how many balls are up'); ok(!/undefined|NaN/.test(all), 'a sentence has a hole in it'); ok(W.timeText(1) === 'one second, real time' && W.timeText(1 / 0.03) === '30 milliseconds' && W.timeText(1 / 15e-12) === '15 picoseconds' && W.timeText(1000) === '1 millisecond', 'the clock'); }
console.log(fails ? `${fails} failed` : 'balls model: all checks passed'); process.exit(fails ? 1 : 0);
