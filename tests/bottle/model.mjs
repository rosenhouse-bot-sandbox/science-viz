// Checks the Bottle page's numbers and words without a browser, in under a minute:
//  - the air: the cabin's pressure is the standard atmosphere's at the measured cabin height, and the gap is what the page says;
//  - the solver (flow.mjs), run here on a coarse grid: an empty straw in still water fills, overshoots and swings as a published
//    experiment and its equation say; no water is made or lost;
//  - every file in bottle/data: it was made with the sizes in js/bottle/model.js; it starts at the pressure the bottle was sealed at
//    and ends at the pressure around it; air that cannot get out thins as a gas does; water that is out of the bottle is missing in it;
//    no water leaves faster than the pressure can drive it; the lid opens as fast as in the film and comes to rest open;
//  - the dots of air: each stands for the same amount of air, none is in the steel, in the water or outside the bottle;
//  - the flying water: it starts at an opening, does not rise higher than its speed allows, and goes through neither the tray nor the bottle;
//  - every sentence: what it says about a case is so in that case's data, at the time it is shown.
//
//   node tests/bottle/model.mjs
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
process.env.DX ||= '6e-3';
const M = await import('../../js/bottle/model.js'), P = await import('../../js/bottle/play.js'), W = await import('../../js/bottle/words.js'), { lidParts, SPIN } = await import('../../js/bottle/parts.js'), { Flow } = await import('./flow.mjs'), { DOT } = await import('./air.mjs');
const { B, LID } = M, data = path.resolve(import.meta.dirname, '../../bottle/data');
let fails = 0, checks = 0; const ok = (good, what) => { checks++; if (!good) { fails++; console.log('FAIL ' + what); } }, near = (a, b, tol, what) => ok(Math.abs(a - b) <= tol, `${what}: ${+a.toPrecision(4)}, expected ${+b.toPrecision(4)} within ${tol}`);

// ---- air
near(M.airAt(0), 101325, 1, 'pressure at sea level'); near(M.airAt(8000), 75262, 60, 'pressure at 8,000 feet (the highest a cabin may be)'); near(M.CABIN, 80260, 60, 'cabin pressure');
near((M.SEA - M.CABIN) / M.PSI, 3, 0.1, 'the 3 psi in the captions'); near(M.jetSpeed(M.SEA, M.CABIN), 195, 2, 'speed of air driven by the gap (m/s)');
near(M.jet(M.SEA, M.SEA / (M.R_AIR * M.T_ROOM), M.CABIN, 1e-6), 0.194e-3 , 0.01e-3, 'air through 1 mm² (g/s)');
// ---- the bottle and the lid
near(M.TO_BRIM / M.OZ, 24, 1.2, 'the bottle holds 24 ounces to the brim'); near((B.top - B.foot) / 0.0254, 10.68, 0.05, 'height (in)'); near(2 * B.outer / 0.0254, 3.12, 0.02, 'width (in)');
for (const wide of [true, false]) for (const tilt of [0, M.LIE]) for (const v of [M.FILL.half, M.FILL.full]) { const [ux, uy] = M.upAt(tilt), l = M.levelOf(v, tilt, wide), s = 1.7e-3; let n = 0; for (let x = -0.035; x < 0.035; x += s) for (let y = 0; y < B.rim; y += s) for (let z = s / 2; z < 0.035; z += s) if (x * ux + y * uy < l && M.room(x, y, z, wide) < 0) n++; near(2 * n * s ** 3 / v, 1, 0.03, `water under the level sheet (tilt ${tilt.toFixed(1)}, wide ${wide})`); }
{ const gap = M.SEA - M.CABIN; for (const s of ['wide', 'straw']) ok(M.tug(gap, 0, M.SEAL[s]) === 0, `the ${s} lid must open by itself when the pressure is inside`); const t = M.tug(-gap, 0, M.SEAL.wide); ok(t > 1.5 && t < 8, `the wide lid must need a push of a few newtons against the outside air (${t.toFixed(1)})`); ok(M.tug(-gap, 0, M.SEAL.straw) < 0.05, 'the straw lid must open by itself on the ground');
  ok(gap * M.SEAL.wide.A * M.SEAL.wide.lever > LID.spring * 1.2, 'the caption says the spring is too weak for the outside air; it is not'); near(W.FACTS.hold * 4.44822, gap * M.SEAL.wide.A, 0.01, 'the pounds that hold the lid down'); }
{ const parts = lidParts(new Uint8Array(zlib.inflateSync(fs.readFileSync(path.join(data, 'lid.bin'))))); for (const n of ['dome', 'whiteWide', 'whiteStraw', 'cover', 'gasketWide', 'gasketStraw', 'button', 'loop', 'washer', 'flap']) { const p = parts[n]; ok(!!p, `lid.bin has no ${n}`); if (!p) continue; let out = 0, up = 0; for (let i = 0; i < p.pos.length; i += 3) { if (p.pos[i + 2] > 2e-5) up++; if (Math.hypot(p.pos[i], p.pos[i + 2]) > 0.045 || p.pos[i + 1] < 0.18 || p.pos[i + 1] > 0.28) out++; } ok(!up, `${n}: ${up} points are in front of the cut`); ok(!out, `${n}: ${out} points are nowhere near the lid`); ok(p.idx.every((i) => i < p.pos.length / 3), `${n}: a triangle has no corner`); }
  ok(SPIN.cover[0] === LID.x && SPIN.cover[1] === LID.y, 'the cover turns about another place than in the model'); }

{ let th = 0, w = 0, t = 0; const h = 1e-5; while (th < LID.stop && t < 0.2) { w += M.lidTurn(th, 0, 0, 0) / LID.I * h; th += w * h; t += h; } ok(t > 0.03 && t < 0.047, `with no pressure the lid opens in ${(t * 1e3).toFixed(0)} ms; the film shows 35 to 45`); }

// ---- the solver against an experiment: Lorenceau, Quéré, Ollitrault and Clanet 2002 (README). An empty straw whose foot is H under water fills. It
// passes the level by half of H (1.52 H measured), 3 √(H / g) after the start.
{ const f = new Flow({ water: M.FILL.half, inside: M.SEA, outside: M.SEA, wide: true }), H = f.level - B.straw.foot, w0 = f.n; f.lid = LID.stop; f.z = 0; f.zv = 0; f.classify(); f.openings(); let top = 0, at = 0; while (f.t < 4.2 * Math.sqrt(H / 9.81)) { f.step(); if (f.z > top) { top = f.z; at = f.t; } }
  near(top / H, 1.5, 0.12, 'a straw that fills overshoots, in depths'); near(at / Math.sqrt(H / 9.81), 3, 0.35, 'when it is highest'); near(f.n + 0, w0 - f.z * M.STRAW_AREA / (2 * 6e-3 ** 3 / 8), 6, 'water in the bottle after the straw has filled (particles)'); }

// ---- the 16 cases
const cases = {}, names = []; for (const trip of ['up', 'down']) for (const lid of ['straw', 'wide']) for (const fill of ['half', 'full']) for (const pose of ['stand', 'lie']) names.push({ trip, lid, fill, pose });
for (const o of names) {
  const name = P.nameOf(o), file = path.join(data, name + '.bin'); if (!fs.existsSync(file)) { ok(false, `${name}.bin is missing`); continue; }
  const run = P.known(P.decode(new Uint8Array(zlib.inflateSync(fs.readFileSync(file))))), T = run.track, n = T.t.length, e = P.at(run, run.end), up = o.trip === 'up', wide = o.lid === 'wide', room = M.spaceIn(wide), say = (s) => `${name}: ${s}`; cases[name] = { o, run, e };
  near(run.inside, up ? M.SEA : M.CABIN, 1, say('sealed at')); near(run.outside, up ? M.CABIN : M.SEA, 1, say('opened at')); near(T.p[0], run.inside, 5, say('pressure at the start')); near(run.water, M.FILL[o.fill], 1e-9, say('water')); near(run.tilt, o.pose === 'lie' ? M.LIE : 0, 1e-9, say('tilt'));
  near(T.V[0], room - run.water, 0.02 * room, say('air at the start')); ok([T.p, T.V, T.lid, T.z].every((a) => a.every(isFinite)), say('a number is missing'));
  // At the end the pressure may differ from the outside only by what a column of water, or the last of a spray, holds.
  ok(Math.abs(e.p - run.outside) < 2600, say(`the pressure at the end is ${(e.p - run.outside).toFixed(0)} Pa off`)); let worst = 0; for (let i = 0; i < n; i++) worst = Math.max(worst, up ? run.outside - T.p[i] : T.p[i] - run.outside); ok(worst < (o.fill === 'full' && !up ? 42000 : 9000), say(`the pressure swings past the outside by ${worst.toFixed(0)} Pa`));
  // Air that cannot leave thins as it spreads: between a gas that keeps its warmth and one that keeps its heat.
  if (up && !wide && o.pose === 'stand') { let bad = 0; for (let i = 0; i < n && T.airIn[i] < 1e-9; i++) { const r = T.V[0] / T.V[i], a = run.inside * r, b = run.inside * Math.pow(r, 1.4); if (T.p[i] > Math.max(a, b) + 400 || T.p[i] < Math.min(a, b) - 400) bad++; } ok(!bad, say(`the air's pressure does not fit its room at ${bad} of ${n} moments`)); ok(e.airOut < 1e-9, say('air got out past the water')); }
  // Water that is out, or up in the straw, has left its room to air.
  { let bad = 0; for (let i = 0; i < n; i++) { const left = T.straw[i] + T.hole[i] + (T.z[i] - T.z[0]) * M.STRAW_AREA, air = T.V[i] + T.bV[i] - T.V[0]; if (Math.abs(left - air) > 7e-6) bad = Math.max(bad, Math.abs(left - air)); } ok(!bad || wide, say(`${(bad * 1e6).toFixed(1)} mL of water is unaccounted for`)); }
  { let v = 0, s = 0; for (const d of ['vol']) for (const x of run.drops[d]) s += x; for (let i = 0; i < n; i++) if (T.z[i] > B.rim - B.straw.foot - 1e-3) v = Math.max(v, T.zv[i]); near(s, e.straw + e.hole, 0.35e-6 + 0.02 * (e.straw + e.hole), say('water in the drops')); let most = 0; for (const p of T.p) most = Math.max(most, p - run.outside); if (up) ok(v <= Math.sqrt(2 * most / M.RHO) + 0.05, say(`the spray leaves at ${v.toFixed(2)} m/s, faster than its pressure can drive it`)); }
  // The lid: 35 to 45 thousandths of a second in the film, less with a push or with pressure under it. It is at rest at the end.
  { let t = run.end; for (let i = 0; i < n; i++) if (T.lid[i] > LID.stop - 0.12) { t = T.t[i]; break; } ok(t > 0.012 && t < 0.047, say(`the lid takes ${(t * 1e3).toFixed(0)} ms to open`)); let still = 0; for (let i = 0; i < n; i++) if (T.t[i] > 0.6) still = Math.max(still, Math.abs(T.lid[i] - LID.stop)); ok(still < 0.12, say(`the lid is still ${still.toFixed(2)} from rest after 0.6 s`)); for (let i = 0; i < n; i++) if (T.lid[i] > LID.stop + 0.01 || T.lid[i] < -0.01) { ok(false, say('the lid turns past its stop')); break; } }
  // The picture's water: the field's volume is what is left.
  { const f = new Uint8Array(run.N), vol = (t) => { P.surface(run, t, f); let v = 0; const [nx, ny, nz] = run.n; for (let j = 0, m = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++, m++) if (f[m] < 128 && M.room(run.x0 + (i + 0.5) * run.dx, run.y0 + (j + 0.5) * run.dx, (k + 0.5) * run.dx, wide) < 0) v += 2 * run.dx ** 3; return v; }, a = vol(0), b = vol(run.end), left = e.straw + e.hole; near(b, a - left, 0.07 * run.water, say('water in the picture at the end')); }
  // The dots of air
  { const o3 = new Float32Array(9000), k0 = P.dotsAt(run, 0, o3), f = new Uint8Array(run.N); near(k0 * DOT * 2 * M.R_AIR * M.T_ROOM / (run.inside * T.V[0]), 1, 0.05, say('dots for the air at the start')); let metal = 0, all = 0, wet = 0; for (const t of run.T) { const k = P.dotsAt(run, t, o3); P.surface(run, t, f); for (let i = 0; i < k; i++) { const x = o3[3 * i], y = o3[3 * i + 1], z = -o3[3 * i + 2]; all++; if (y < B.rim && M.room(x, y, z, true) > 0.6e-3) metal++; const c = Math.floor((x - run.x0) / run.dx) + run.n[0] * (Math.floor(z / run.dx) + run.n[2] * Math.floor((y - run.y0) / run.dx)); if (f[c] < 12) wet++; } } ok(metal === 0, say(`${metal} of ${all} places of dots are in the wall`)); ok(wet <= 0.02 * all, say(`${wet} of ${all} places of dots are deep in the water`)); }
  // The drops
  { const fl = await P.flight(run), pl = P.place(run.tilt); let below = 0, inside = 0, high = 0; for (const d of fl.list) { for (let i = 0; i < d.P.length; i += 3) { const [X, Y, Z] = [d.P[i], d.P[i + 1], d.P[i + 2]], [x, y] = pl.back(X, Y); high = Math.max(high, Y); if (Y < -1e-6 && Y > -0.010 && P.onTray(X, Z)) below++; if (y > 0.002 && y < 0.2 && Math.hypot(x, Z) < B.outer - 1.5e-3) inside++; } } ok(!below, say(`${below} places of drops are in the tray`)); ok(!inside, say(`${inside} places of drops are in the bottle`)); for (let i = 1; i < fl.list.length; i++) if (fl.list[i].t0 < fl.list[i - 1].t0) { ok(false, say('the drops are out of order')); break; }
    let v = 0; for (let i = 0; i < run.drops.t.length; i++) { v = Math.max(v, Math.hypot(run.drops.a[i], run.drops.b[i], run.drops.c[i])); } ok(high < pl.out(0, B.rim)[1] + v * v / 19.62 + 0.02, say(`a drop rises to ${high.toFixed(2)} m, higher than its speed allows`)); cases[name].high = high; }
}

// ---- the words
const said = (o, t) => W.caption('go', o, cases[P.nameOf(o)].run.known, t), oz = (c) => (c.e.straw + c.e.hole) / M.OZ;
for (const c of Object.values(cases)) {
  const { o, run, e } = c, name = P.nameOf(o), out = oz(c), up = o.trip === 'up', seen = new Set(); for (const t of run.T) { const text = said(o, t).join(' '); if (seen.has(text)) continue; seen.add(text); const from = t; let to = run.end; for (const u of run.T) if (u > from && said(o, u).join(' ') !== text) { to = u; break; } const a = P.at(run, from), b = P.at(run, to), say = (s) => ok(false, `${name}, ${(from * 1e3).toFixed(0)} to ${(to * 1e3).toFixed(0)} ms, says "${text}", but ${s}`); checks++;
    if (/water stays in|Only air comes out|Just a puff|This time it stays in/.test(text) && out > 0.05) say(`${out.toFixed(2)} oz come out`);
    if ((/So water comes out|air pushes it out|splashes out/.test(text) && out < 0.15) || (/a little spills out of the top/.test(text) && (out < 0.02 || out > 0.3))) say(`${out.toFixed(2)} oz come out`);
    if (/can’t get out/.test(text) && (b.airOut > 1e-9 || b.straw > 0.6e-6)) say('air or water gets out while it is shown'); if (/up the straw/.test(text) && up && !(b.z > a.z + 0.03)) say('the water does not rise in the straw'); if (/spray is over/.test(text) && (e.straw - a.straw > 0.35e-6 || !(b.p > run.outside - 200))) say('it still sprays, or no pressure is left'); if (/So water comes out|^Water comes out/.test(text) && P.at(run, from + 0.02).straw < 0.2e-6) say('no water comes out yet');
    if (/drives the water down/.test(text) && !(b.z < a.z - 0.03)) say('the water does not go down the straw'); if (/bubble bursts out below/.test(text)) { let v = 0; for (let i = 0; i < run.track.t.length; i++) if (run.track.t[i] < from + 0.01) v = Math.max(v, run.track.bV[i]); if (v < 0.5e-6) say('there is no bubble yet'); } if (/swings back/.test(text) && !(P.at(run, from + 0.03).z > a.z)) say('the water still goes down');
    { const m = /(\d+) thousandths/.exec(text); if (m) near(+m[1], run.known.quick * 1e3, 1, `${name}: the time in the caption (ms)`); } { const m = /up to (\d+) mph/.exec(text); if (m) { near(+m[1], run.known.fast * M.MPH, 6, `${name}: the speed in the caption (mph)`); ok(run.known.fast <= M.jetSpeed(M.SEA, M.CABIN, 300) + 3, `${name}: the air is faster than the pressure can drive it`); } }
    ok(text.length < 200, `${name}: the caption is ${text.length} letters long`); } }
{ const h = oz(cases['up-straw-half-stand']), f = oz(cases['up-straw-full-stand']); ok(h > 2 * f, `"so it sprays a lot" and "so it stops soon": ${h.toFixed(2)} oz from a half full bottle and ${f.toFixed(2)} oz from a full one`); }
for (const o of names) for (const stage of ['open', 'shut', 'fly', 'there', 'free', 'held']) { const [a, b] = W.caption(stage, o, cases[P.nameOf(o)].run.known, 0); ok(!!a && !!b && b.length < 150, `the words for ${stage} (${P.nameOf(o)})`); }
if (process.argv.includes('--table')) for (const [n, c] of Object.entries(cases)) console.log(n.padEnd(24), `${oz(c).toFixed(2)} oz out`, `${((c.high || 0) * 100).toFixed(0)} cm high`, `pressures match after ${(c.run.known.quick * 1e3).toFixed(1)} ms`, `air ${(c.run.known.fast * M.MPH).toFixed(0)} mph`);
console.log(fails ? `${fails} of ${checks} checks failed` : `bottle model: all ${checks} checks passed`); process.exit(fails ? 1 : 0);
