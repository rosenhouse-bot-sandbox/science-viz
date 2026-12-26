// Checks the Plasma globe page's model without a browser. It fails if
//  - the globe, the voltage or the tip leaves what was measured (PPPL-4485, see js/plasma/model.js), or the tip is late or speeds up;
//  - a streamer stays lit too long or is brighter behind its tip, or its light is not blue along the way and redder at the glass;
//  - the number of free electrons does not follow from the current, or an electron moves the wrong way or faster than the tip;
//  - an electron is drawn without the atom it came from, or the other way round;
//  - a streamer goes through the ball, the glass or the stem, does not start on the ball and end on the glass, has a kink, jumps,
//    sinks, or stands still; or a finger does not get one with more current, or its streamer folds when it is dragged;
//  - the drawn finger is in the glass or the table, or swings round while it is dragged;
//  - the electron at the last scale goes through an atom, or gains or loses energy it should not; or the gas is too thick or thin;
//  - a sentence or a number on the page is not the model's.
//
//   node tests/plasma/model.mjs        # about ten seconds
import * as M from '../../js/plasma/model.js';
import * as C from '../../js/plasma/close.js';
import * as W from '../../js/plasma/words.js';
import { globe, curve, N, FORK, COUNT, WITH_FINGER } from '../../js/plasma/streamers.js';
import { OUT, SEAT, TOP, LONG, finger, lie, stand } from '../../js/plasma/shape.js';
import { widthAt, show, ballGlow } from '../../js/plasma/scene.js';
import { staleStamp } from '../stamp.mjs';

let fails = 0; const seen = new Set();
const ok = (cond, what) => { if (cond) return; fails++; const k = what.replace(/[\d.−-]+/g, '#'); if (seen.has(k)) return; seen.add(k); console.log('FAIL ' + what); };      // each kind of fault once
const near = (a, b, part) => Math.abs(a - b) <= part * Math.abs(b), len = (a) => Math.hypot(...a), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = (a) => a.map((v) => v / len(a));
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), median = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
{ const e = staleStamp('plasma'); if (e) ok(false, e); }

// ---- the globe and the voltage, against the report
ok(near(M.R_GLASS - M.R_BALL, 6, 0.01) && M.WIDE === 0.1 && M.KHZ === 26 && M.KILOVOLTS === 5 && M.MILLIAMPS === 1 && M.TORR === 740, 'the globe has the sizes and the numbers of the one that was measured');
ok(near(M.PERIOD, 38.5, 0.01), `one cycle lasts ${M.PERIOD.toFixed(1)} µs`);
for (const [t, v] of M.WAVE) ok(Math.abs(M.voltage(t) - v) < 1e-9 && Math.abs(M.voltage(t + 3 * M.PERIOD) - v) < 1e-9, `the voltage passes the point read off at ${t} µs`);
{ const v = steps(0, M.PERIOD, 4000).map(M.voltage); ok(Math.max(...v) < 1.005 && Math.min(...v) > -0.66, 'the voltage stays between its peaks'); for (let i = 1; i < v.length; i++) ok(Math.abs(v[i] - v[i - 1]) < 0.01, 'the voltage has no step'); const up = v.slice(0, Math.round(7.8 / M.PERIOD * 4000)); ok(up.every((q, i) => !i || q >= up[i - 1] - 1e-6), 'the voltage climbs all the way through its jump'); }

// ---- the tip
{ let r = M.R_BALL, t = 0, a = 0, b = 0; const dt = 1e-4; while (r < M.R_GLASS) { const v = M.tipSpeed(r); ok(v > 0.5 && v < 3, `the tip moves at ${(v * 10).toFixed(0)} km/s`); r += v * dt; t += dt; if (!a && r > M.R_BALL + M.GAP / 2) a = t; } b = t;
  ok(near(M.GAP / t, 1.3, 0.02), `its mean speed is ${(M.GAP / t * 10).toFixed(1)} km/s, not the 13 that was measured`); ok(near(t, M.CROSS, 0.02), `it crosses in ${t.toFixed(2)} µs`); ok(b - a > a * 1.2, 'the tip slows on its way out'); ok(M.LAUNCH + t < 8, 'it is at the glass by the time the voltage peaks'); }

// ---- the light from one place, and from the whole streamer
{ const L = steps(0, M.PERIOD - 0.01, 8000).map((t) => M.light(t)), top = Math.max(...L); ok(L.indexOf(top) * M.PERIOD / 8000 < 0.1, 'a place is brightest as the tip passes'); ok(L.at(-1) < 0.01 * top, 'the light falls by 99% before the next flash'); const lit = L.filter((v) => v > 0.1).length / L.length; ok(lit > 0.10 && lit < 0.25, `a place is lit ${(lit * 100).toFixed(0)}% of the time; about 20% was measured`); const peak = L.indexOf(top); for (let i = peak + 1; i < L.length; i++) ok(L[i] <= L[i - 1], 'the light only fades once the tip has passed'); ok(M.light(-0.2) < 1e-4, 'nothing shines well ahead of the tip'); }

// ---- the light's color
ok(near(M.WAVELENGTH_NM, M.XE.line * 1.00028, 1e-4), `the two levels give ${M.WAVELENGTH_NM.toFixed(2)} nm and the line is at ${M.XE.line} nm in air`);
ok(near(1239.842 / (M.NE.lit - M.NE.first), 640.225 * 1.00028, 1e-4), 'neon\'s level gives its red line');
ok(M.XE_LIGHT[2] === 1 && M.XE_LIGHT[0] < 0.4 && M.XE_LIGHT[1] < 0.6, `xenon's light is blue (${M.XE_LIGHT.map((v) => v.toFixed(2))})`); ok(M.NE_LIGHT[0] === 1 && M.NE_LIGHT[1] < 0.4 && M.NE_LIGHT[2] < 0.2, `neon's light is red (${M.NE_LIGHT.map((v) => v.toFixed(2))})`);
for (const u of steps(0, 1, 50)) { const n = M.neonAt(u); ok(n >= 0 && n <= 1, 'a share is a share'); if (u > 0.12 && u < 0.6) ok(n < 0.2, `blue most of the way (${n.toFixed(2)} neon at ${u.toFixed(2)})`); } ok(M.neonAt(1) > 0.5, 'redder where it meets the glass');
ok(M.XE.first < M.XE.lit && M.XE.lit < M.XE.free && M.XE.free < M.NE.first && M.NE.first < M.NE.lit && M.NE.lit < M.NE.free, 'xenon gives in to less energy than neon');

// ---- free electrons
{ const area = Math.PI * (M.WIDE / 2) ** 2, amps = M.FREE_CM3 * 1.602177e-19 * M.DRIFT_KMS * 1e5 * area; ok(near(amps, M.MILLIAMPS * 1e-3 / 2, 1e-6), `the electrons carry ${(amps * 1e3).toFixed(2)} mA`); ok(near(M.PER_CM3, 2.38e19, 0.01), 'the gas has the atoms its pressure asks for'); ok(M.ONE_IN > 1e7 && M.ONE_IN < 5e7, `one atom in ${(M.ONE_IN / 1e6).toFixed(0)} million has lost an electron`); ok(near(M.SPACING_NM, 3.48, 0.01), 'the atoms are 3.5 nm apart'); }
ok(M.DRIFT_KMS < M.SPEED_KMS / 2, 'electrons drift much slower than the tip moves');
{ const v = 1.3; let was = 0; for (const t of steps(-0.05, 4, 800)) { const x = C.moved(t, -0.06, v); ok(x >= was - 1e-12, 'electrons only move toward the ball while the tip passes'); was = x; } }
// the ones left over from the last flash: they drift toward the ball while the voltage is up, ahead of the tip too, and go back in the other half of the cycle
{ const v = 1.3, speed = (t) => (C.swung(t + 1e-3, v) - C.swung(t - 1e-3, v)) / 2e-3, top = M.DRIFT_KMS * 0.1; for (const t of steps(-0.45, -0.05, 20)) ok(speed(t) > 0.1 * top && speed(t) < 2.5 * top, `ahead of the tip an electron moves at ${(speed(t) / top).toFixed(2)} of its speed in the streamer`);
  for (const t of steps(10, 35, 50)) ok(speed(t) < 0, 'in the other half of the cycle an electron is pushed back'); let was = C.swung(-19, v), least = 9, most = -9; for (const t of steps(-19, 60, 60000)) { const x = C.swung(t, v); ok(Math.abs(x - was) < 0.02, `a left-over electron jumps ${Math.abs(x - was).toFixed(2)} cm`); was = x; least = Math.min(least, x); most = Math.max(most, x); } ok(least > -1e-6 && most < 1.4, `it swings ${most.toFixed(2)} cm`); }
{ let n = 0, out = 0; for (let id = 1; id < 60000; id += 7) for (const t of [-0.5, -0.02, 0, 0.02, 0.3, 2, 9, 18]) { const e = C.pair(id, t, 1.3, 0); if (!e) continue; ok(isFinite(e.x) && e.x >= 0 && e.x < 1.4 && e.a >= 0 && e.a <= 1, `an electron is ${e.x.toFixed(2)} cm from its atom`); if (t === -0.5) n++; if (t === 0.3) out++; } ok(out > 7 * n && out < 13 * n, `the tip leaves ${(out / n).toFixed(1)} times as many electrons free as there were`); }
// what is drawn beside the tip: as many electrons as atoms that lost one, whatever the zoom
const view = (h, W = h * 0.6) => ({ V: { h, W, H: h / 2, cam: [0, 0, h * 2.08], F0: [0, 0, 0], fw: [0, 0, -1], rt: [1, 0, 0], up: [0, 1, 0], dist: h * 2.08, sizeAtom: 1, sizeE: 4 }, T: [1, 0, 0], A: [0, 1, 0], B: [0, 0, 1], path: (d) => [d, 0, 0], v: 1.3, a: 0.06, lag: 0.67, whole: 1, pairs: 1, rate: 0 });
{ const b = new Float32Array(8 * 9000);
  for (const h of [0.29, 0.1, 0.03, 0.006, 1e-3, 1e-4]) for (const now of [-0.2, 0.05, 0.25, 19, -19]) {
    const o = view(h), n = C.beside(b, 0, 9000, o.V, { ...o, now }); let ions = 0, free = 0, whole = 0; for (let i = 0; i < n; i++) { const k = Math.floor(b[8 * i + 3] / 100), a = b[8 * i + 7]; if (k === 2) ions += a; else if (k === 1) free += a; else whole += a; ok(b.subarray(8 * i, 8 * i + 8).every(isFinite), 'every dot has a place'); }
    ok(n < 9000, `the dots fit (${n} at ${h} cm)`); ok(whole > 5, `atoms are drawn at ${h} cm`); ok(Math.abs(ions - free) < 0.20 * (ions + free) + 9, `${ions.toFixed(0)} atoms that lost an electron and ${free.toFixed(0)} electrons, ${h} cm across, ${now} µs after the tip`);
  } }

// about as many dots at every zoom, and in the streamer a few more atoms that lost an electron than electrons, because it is charged: the current has left (current / tip speed) of charge on each centimeter
{ const b = new Float32Array(8 * 9000), got = [], share = 1 / (1 + M.DRIFT_KMS * 0.1 / 1.3); let ions = 0, free = 0;
  for (let i = 0; i <= 40; i++) { const h = 0.5 * 0.88 ** i, o = view(h), n = C.beside(b, 0, 9000, o.V, { ...o, now: 0.6, whole: 0 }); let a = 0, e = 0; for (let k = 0; k < n; k++) { if (Math.floor(b[8 * k + 3] / 100) === 2) a += b[8 * k + 7]; else e += b[8 * k + 7]; } if (h > 0.003) got.push(a + e); ions += a; free += e; }
  ok(Math.max(...got) < 6 * Math.min(...got), `from ${Math.min(...got).toFixed(0)} to ${Math.max(...got).toFixed(0)} dots as the view narrows`); ok(free / ions > share - 0.15 && free / ions < 1.05, `${(free / ions).toFixed(2)} electrons for each atom that lost one; ${share.toFixed(2)} to 1 is right while the current runs`); }
ok(ballGlow(4) > 0.5 && steps(16, M.PERIOD, 50).every((t) => ballGlow(t) < 0.02) && ballGlow(0) < 0.02, 'the glow on the ball goes out with the streamers');

// ---- the streamers, for two minutes with nobody there and then with a finger
const stem = 0.41, stats = { mid: [], rise: [], count: [] };
function watch(S, sec, held) {
  let was = new Map(), k = 0;
  for (let i = 0; i < sec * 60; i++) {
    S.run(1 / 60 + 1e-9); const now = new Map();
    for (const f of S.list) {
      const p = f.p; ok(p.length === N && p.every((q) => q.every(isFinite)), 'every point has a place'); ok(near(len(p[0]), M.R_BALL, 1e-6) && near(len(p[N - 1]), M.R_GLASS, 1e-6), 'a streamer runs from the ball to the glass');
      for (let j = 1; j < N - 1; j++) { const r = len(p[j]); ok(r > M.R_BALL && r < M.R_GLASS, `a streamer goes through the ${r < 3 ? 'ball' : 'glass'}`); if (p[j][1] < -M.R_BALL) ok(Math.hypot(p[j][0], p[j][2]) > stem + widthAt(3, 3), 'a streamer goes through the stem'); }
      if (i % 6 === 0 && f.age > 0.5 && !f.dying) {
        const c = curve(p, steps(0, 1, 60)), dirs = c.slice(1).map((q, j) => unit(sub(q.slice(0, 3), c[j].slice(0, 3)))); for (let j = 1; j < dirs.length; j++) ok(dot(dirs[j], dirs[j - 1]) > 0.86, `a streamer has a kink of ${(Math.acos(Math.min(1, dot(dirs[j], dirs[j - 1]))) * 57.3).toFixed(0)}°`);
        ok(dot(dirs[0], unit(p[0])) > 0.86, `a streamer leaves the ball ${(Math.acos(dot(dirs[0], unit(p[0]))) * 57.3).toFixed(0)}° from straight out`); ok(c[60][4] < 14, 'the tip reaches the glass while the voltage is up');
        ok(c.every((q, j) => !j || q[4] > c[j - 1][4]), 'the tip only goes outward along a streamer');
      }
      if (f.fork) { ok(f.fork.length === FORK && f.fork.every((q) => q.every(isFinite) && len(q) > M.R_BALL && len(q) < M.R_GLASS + 1e-6), 'a fork stays between the ball and the glass'); ok(len(sub(f.fork[0], p[f.forkAt])) < 0.35, `a fork starts ${len(sub(f.fork[0], p[f.forkAt])).toFixed(2)} cm off its streamer`); }
      now.set(f.id, p.map((q) => [...q])); const old = was.get(f.id);
      if (old && !held && f.age > 0.7) { const m = N >> 1; let d = [9, 9, 9]; for (let j = 1; j < N; j++) { const e = sub(p[j], p[j - 1]), t = M.clamp(dot(sub(old[m], p[j - 1]), e) / dot(e, e), 0, 1), q = p[j - 1].map((v, c) => v + e[c] * t - old[m][c]); if (len(q) < len(d)) d = q; } k++;      // from the middle of the old one to the nearest place on the new one
        ok(len(d) < 0.10, `a streamer jumps ${len(d).toFixed(2)} cm in a sixtieth of a second`); if (k % 5 === 0) { stats.mid.push(len(d) * 60); stats.rise.push(d[1] * 60); } }
    }
    if (!held) { const live = S.list.filter((f) => !f.dying).length; stats.count.push(live); ok(live <= COUNT && live >= COUNT - 5, `${live} streamers`); } was = now;
  }
}
const S = globe(5); watch(S, 120, false);
ok(median(stats.mid) > 0.4 && median(stats.mid) < 2.2, `streamers drift at ${median(stats.mid).toFixed(2)} cm/s; about 1 cm/s was measured`); ok(stats.rise.reduce((a, b) => a + b, 0) > 0, 'on the whole they are carried up');
ok(JSON.stringify(globe(5).list.map((f) => f.p)) === JSON.stringify(globe(5).list.map((f) => f.p)), 'the same start gives the same run');
for (const dir of [[0.74, 0.3, 0.6], [-0.7, -0.35, 0.6], [0.1, 0.95, 0.3], [0.05, 0.1, 1], [-0.95, 0.2, -0.2]].map(unit)) {
  S.finger.on = true; S.finger.dir = dir; watch(S, 1, true); const h = S.list.filter((f) => f.held && !f.dying); ok(h.length === 1, `${h.length} streamers go to the finger`); if (!h.length) continue;
  ok(len(sub(h[0].p[N - 1], dir.map((v) => v * M.R_GLASS))) < 0.05, 'it ends under the finger'); const rest = S.list.filter((f) => !f.held && !f.dying); ok(rest.every((f) => f.power < h[0].power / 3), 'it carries more current than the others'); ok(rest.length <= WITH_FINGER, `${rest.length} others are left`);
  const to = unit(dir.map((v, i) => v + [0.3, 0.2, -0.1][i])); for (let i = 0; i < 60; i++) { S.finger.dir = unit(dir.map((v, c) => M.mix(v, to[c], i / 59))); watch(S, 1 / 60, true); } watch(S, 0.3, true); const g = S.list.find((f) => f.held && !f.dying); ok(g && len(sub(g.p[N - 1], to.map((v) => v * M.R_GLASS))) < 0.1, 'it follows the finger'); S.finger.on = false; watch(S, 2, true); ok(!S.list.some((f) => f.held), 'it lets go');
}

// a finger dragged round the glass, slowly and fast: its streamer never folds, and goes out for a new one when it is drawn out too long
for (const speed of [0.3, 1, 3, 8]) { S.finger.on = true; const used = new Set(); for (let i = 0; i < 480; i++) { const a = speed * i / 60; S.finger.dir = unit([Math.cos(a), 0.35 * Math.sin(a * 0.7), Math.sin(a)]); watch(S, 1 / 60, true); const h = S.list.find((f) => f.held && !f.dying); if (!h) continue; used.add(h.id); ok(h.long < 2 * M.GAP, `a streamer is drawn out to ${h.long.toFixed(1)} cm`); if (h.age > 0.1) for (let j = 2; j < N; j++) { const g = Math.acos(Math.min(1, dot(unit(sub(h.p[j], h.p[j - 1])), unit(sub(h.p[j - 1], h.p[j - 2]))))) * 57.3; ok(g < 30, `a streamer folds by ${g.toFixed(0)}° behind a finger that moves`); } } ok(used.size < 9 * speed + 4, `${used.size} streamers in 8 s behind a finger that moves ${speed} rad/s`); S.finger.on = false; watch(S, 1, true); }
{ S.finger.on = false; watch(S, 3, true); const was = new Map(); for (let i = 0; i < 3600; i++) { S.run(1 / 60 + 1e-9); for (const f of S.list) { const e = f.p[N - 1], o = was.get(f.id); if (o) ok(len(sub(e, o)) < 0.6, `the end of a streamer jumps ${len(sub(e, o)).toFixed(2)} cm over the glass`); was.set(f.id, [...e]); } } }

// ---- the finger, everywhere that it can touch the glass: outside the glass, above the table, nail on top, and it turns smoothly
{ const cam = unit([0.20, 0.62, 1]), rt = unit([cam[2], 0, -cam[0]]), up = [cam[1] * rt[2] - cam[2] * rt[1], cam[2] * rt[0] - cam[0] * rt[2], cam[0] * rt[1] - cam[1] * rt[0]], { v } = finger(), low = (TOP + 1.3) / OUT;
  ok(up[1] > 0, 'up is up'); let far = 9;
  for (let a = -Math.PI; a < Math.PI; a += 0.12) for (let q = low; q < 0.99; q += 0.08) {
    const n = [Math.sqrt(1 - q * q) * Math.cos(a), q, Math.sqrt(1 - q * q) * Math.sin(a)]; if (dot(n, cam) < -0.1) continue; const F = lie(n, rt, up), put = (i) => [0, 1, 2].map((c) => F.x[c] * v[i] + F.y[c] * v[i + 1] + F.z[c] * v[i + 2] + F.off[c]);
    ok(near(len(F.x), 1, 1e-6) && near(len(F.y), 1, 1e-6) && Math.abs(dot(F.x, F.y)) < 1e-6, 'the finger keeps its shape'); ok(dot(F.x, n) > 0.4, 'the finger comes from outside'); let least = 99;
    for (let i = 0; i < v.length; i += 9 * 7) { const p = put(i), r = len(p); least = Math.min(least, r); ok(p[1] > TOP + 0.1, `the finger is ${(TOP - p[1]).toFixed(2)} cm inside the table`); ok(r > OUT - 0.30, `the finger is ${(OUT - r).toFixed(2)} cm inside the glass`); } ok(least < OUT + 0.05, `the finger stops ${(least - OUT).toFixed(2)} cm short of the glass`); far = Math.min(far, least);
    for (const d of [[0.01, 0, 0], [0, 0.01, 0], [0, 0, 0.01]]) { const G = lie(unit(n.map((u, c) => u + d[c])), rt, up); for (const k of ['x', 'y']) { const g = Math.acos(Math.min(1, dot(F[k], G[k]))) * 57.3; ok(g < 6, `the finger turns ${g.toFixed(0)}° when it moves by less than a millimeter`); } }
  } }

// ---- the stand: the ball, the stem and the well stay inside or below the glass
{ const { v } = stand(); for (let i = 0; i < v.length; i += 9) { const p = [v[i], v[i + 1], v[i + 2]], r = len(p), m = v[i + 6]; ok(v.subarray(i, i + 9).every(isFinite), 'the stand has a shape'); if (m <= 1 && Math.hypot(p[0], p[2]) > SEAT + 0.04 && p[1] > TOP - 0.05) ok(r > OUT - 0.05, `the table or its ring is ${(OUT - r).toFixed(2)} cm inside the glass`); } ok(near(Math.hypot(SEAT, TOP), OUT, 1e-9), 'the glass rests on the edge of the hole'); }

// ---- one electron and one atom
{ const { GUARD, START, TURN, HIT } = C.PLACES, segs = [[START, TURN], [TURN, HIT]], G = C.atoms(), box = { n: 0 };
  for (const a of G) { const r = a.xe ? M.XE.r : M.NE.r; for (const [p, q] of segs) { const d = sub(q, p), t = M.clamp(dot(sub(a.p, p), d) / dot(d, d), 0, 1); ok(len(sub(a.p, p.map((v, i) => v + d[i] * t))) > r - 1e-3, 'the electron goes through an atom on its way in'); } if (Math.max(Math.abs(a.p[0]), Math.abs(a.p[1])) < 16 && a.p[2] > 4 && a.p[2] < 34) box.n++; }
  for (const a of G) for (const b of G) if (a !== b && Math.abs(a.p[0] - b.p[0]) < 0.4 && Math.abs(a.p[1] - b.p[1]) < 0.4) ok(len(sub(a.p, b.p)) > (a.xe ? M.XE.r : M.NE.r) + (b.xe ? M.XE.r : M.NE.r), 'two atoms share space');
  ok(near(box.n / (32 * 32 * 30), M.SPACING_NM ** -3, 0.08), `${(box.n / 30720).toFixed(4)} atoms in a cubic nanometer, not ${(M.SPACING_NM ** -3).toFixed(4)}`); const xe = G.filter((a) => a.xe).length / G.length; ok(near(xe, C.SHARE, 0.2), `${(xe * 100).toFixed(0)}% of them are xenon`);
  ok(near(len(sub(TURN, GUARD)), M.NE.r, 1e-6) && near(len(HIT), M.XE.r, 1e-6), 'the electron touches the two atoms it meets');
  ok(M.ENERGIES.map(M.outcome).join() === 'bounce,light,free', 'the three energies do three different things');
  for (const eV of M.ENERGIES) {
    const r = C.tryOf(eV), used = r.kind === 'light' ? M.XE.lit : r.kind === 'free' ? M.XE.free : 0, left = (r.kind === 'free' ? 2 : 1) * 0.5 * 9.109384e-31 * (r.v2 * 1e6) ** 2 / 1.602177e-19; ok(near(left + used, eV, 1e-6), `${eV} eV came in and ${(left + used).toFixed(2)} went out`); ok(near(r.hit * C.FS * r.v, r.d1 + r.d2, 1e-9), 'the electron comes in at its own speed');
    let was = null; for (let q = 0; q < r.end; q += 1 / 120) { const m = C.moment(r, q), e = m.e.filter(([, i]) => i === 0); ok(e.length <= (r.kind === 'free' ? 2 : 1), 'no more electrons than there should be'); if (q > 0.05 && q < r.hit - 0.02) ok(e.length === 1, 'the electron is there all the way in'); ok(m.xe.big * m.xe.ion === 0, 'an atom is lit or has lost an electron, not both'); if (was && e.length && was.length === e.length && q - r.hit > 0.05) { const go = Math.max(...e.map((p, j) => len(sub(p[0], was[j][0])))) * 120 / C.FS; ok(m.skipping || go < 1.5 * r.v2, `an electron goes ${(go / r.v2).toFixed(1)} times its speed and the page does not say that it skips ahead`); } if (r.kind === 'light' && q > r.hit + 0.3 && q < r.end - 0.61) ok(m.xe.size > 1.25 * M.XE.r && m.xe.big > 0.9, 'the atom stays larger until its electron has fallen all the way'); if (was && e.length === 1 && was.length === 1 && !m.skipping && Math.abs(q - r.hit) > 0.02) ok(len(sub(e[0][0], was[0][0])) < 0.12, `the electron jumps ${len(sub(e[0][0], was[0][0])).toFixed(2)} nm`); was = e.length ? e : null; }
    ok(C.moment(r, r.end + 0.01).done, 'a try ends');
  } }

// ---- what shows at each zoom: something always does, and nothing pops
{ let was = show(0); for (const z of steps(0, 3, 3000)) { const s = show(z); for (const k in s) ok(Math.abs(s[k] - was[k]) < 0.03, `${k} steps at zoom ${z.toFixed(2)}`); ok(s.room > 0.02 || s.glow > 0.02 || s.whole > 0.5 || s.atoms > 0.5, `something is drawn at zoom ${z.toFixed(2)}`); was = s; } }

// ---- the page's words
const all = [0, 1, 2, 3].flatMap((i) => M.ENERGIES.flatMap((eV) => [{ finger: true }, { finger: false }, { finger: false, keys: true }].map((o) => [i, [...W.caption(i, { eV, ...o }), ...W.numbers(i, { eV, ...o }).flat(), W.note(i), W.chartWords(i)].join(' ')]))), text = all.map((q) => q[1]).join(' ') + Object.values(W.SKIPS).join(' ') + W.KEYS.flat(2).join(' ');
ok(!/[—–]|NaN|undefined|Infinity/.test(text), 'no dash, gap or broken number in the words'); ok(!/colour|centre|metre|neighbour/.test(text), 'American spelling');
const has = (i, s) => ok(all.some(([k, t]) => k === i && t.includes(s)), `scale ${i} says "${s}"`);
has(0, '5,000 V'); has(0, '26,000'); has(0, '1 mA'); has(1, '38 µs'); has(1, `${Math.round(M.CROSS)} µs`); has(1, '29,000 mph'); has(2, '1 mm'); has(2, `1 in ${Math.round(M.ONE_IN / 1e6)} million`); has(2, '8,900 mph'); has(3, '11.1 eV'); has(3, '12.1 eV'); has(3, '473 nanometers');
ok(Math.abs(M.SPEED_KMS * 2236.936 - 29000) < 500 && Math.abs(M.DRIFT_KMS * 2236.936 - 8900) < 60, 'the speeds in mph');
ok([1, 2e5, 2.5e7, 1e15 / 3].map(W.timeText).join() === 'one second, real time,5 microseconds,40 nanoseconds,3 femtoseconds', `one second is ${[1, 2e5, 2.5e7, 1e15 / 3].map(W.timeText).join()}`);

console.log(fails ? `${fails} failed` : `plasma model: all checks passed (${stats.mid.length} speeds, median ${median(stats.mid).toFixed(2)} cm/s, ${median(stats.count)} streamers)`);
process.exit(fails ? 1 : 0);
