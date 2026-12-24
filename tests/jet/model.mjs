// Checks the Jet engine page's model without a browser. It fails if
//  - the engine leaves the sizes and speeds of the real one (EASA type certificate E.004, CFM56-7B), or its thrust, fuel use,
//    pressures or temperatures leave their ranges;
//  - air is made or lost, moves faster than its passage lets it, or energy is not kept: the turbines must give what the
//    fan and the compressors take, and the rows of blades must add up to it;
//  - a blade touches the next one or the next row, or a wall crosses another;
//  - a dot of air enters a blade, a vane, a fuel nozzle's stem, the pylon or a wall, goes into the burner anywhere but
//    through a hole, jumps, goes backward, or moves faster than the gas;
//  - fuel is drawn anywhere but between its nozzle and the flame;
//  - two temperatures share a color, or a ring of blades would seem to turn backward;
//  - a sentence or a number on the page is not the model's, or a label points away from the part it names.
//
//   node tests/jet/model.mjs        # about half a minute
import * as M from '../../js/jet/model.js';
import * as S from '../../js/jet/shape.js';
import * as W from '../../js/jet/words.js';
import { heatColor, blurOf } from '../../js/jet/scene.js';
import { staleStamp } from '../stamp.mjs';

let fails = 0; const seen = new Set();
const ok = (cond, what) => { if (cond) return; fails++; const k = what.replace(/[\d.−-]+/g, '#'); if (seen.has(k)) return; seen.add(k); console.log('FAIL ' + what); };      // each kind of fault once
const near = (a, b, part) => Math.abs(a - b) <= part * Math.abs(b), TAU = 2 * Math.PI, { X, ROWS, CYCLE: C } = M;
{ const e = staleStamp('jet'); if (e) ok(false, e); }
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

// ---- the size and speed of the real engine
const count = (re) => ROWS.filter((r) => re.test(r.id)).length;
ok(count(/^fan$/) === 1 && count(/^lr/) === 3 && count(/^hr/) === 9 && count(/^hpt$/) === 1 && count(/^tr\d/) === 4, 'one fan, 3 + 9 rings of compressor blades, 1 + 4 rings of turbine blades');
ok(M.rowOf('fan').n === 24 && M.rowOf('hpt').n === 80 && ROWS.filter((r) => /^hr/.test(r.id)).map((r) => r.n).join() === '38,53,60,68,75,82,82,80,76', 'the counts of blades that are published');
ok(M.RPM1 < 5382 && M.RPM2 < 15183 && M.RPM1 > 4200 && M.RPM2 > 12500, `the shafts turn at ${M.RPM1} and ${M.RPM2} a minute, under their limits of 5,382 and 15,183`);
ok(near(2 * M.FAN_R, 1.55, 0.01), 'the fan is 1.55 m across');
ok(ROWS.every((r) => !r.w === (r.k === 'S')) && ROWS.every((r) => r.om === [0, M.W1, M.W2][r.w || 0]), 'only blades turn, each at its shaft\'s speed');
ok(near(C.F, M.THRUST, 1e-3) && M.THRUST > 17000 && M.THRUST < 24500, `each engine pushes with ${Math.round(C.F)} N`);
{ const tsfc = M.M_FUEL * 3600 * 2.20462 / (C.F * 0.224809); ok(tsfc > 0.55 && tsfc < 0.68, `fuel for each pound of push: ${tsfc.toFixed(3)} lb an hour (0.6 is usual at cruise)`); }
ok(C.Pt3 / C.Pt0 > 24 && C.Pt3 / C.Pt0 < 33, `the air is squeezed ${(C.Pt3 / C.Pt0).toFixed(1)} times`);
ok(C.Tt4 > 1150 && C.Tt4 < 1500 && M.T_FLAME > 2000 && M.T_FLAME < 2500 && C.Tt3 > 640 && C.Tt3 < 780, 'temperatures are in the usual range at cruise');

// ---- energy: what the turbines give is what the fan and the compressors take
ok(near(M.POWER.hpt * 0.99, M.POWER.hpc, 1e-6) && near(M.POWER.lpt * 0.99, M.POWER.fan + M.POWER.lpc, 1e-6), 'each turbine gives what its shaft takes, and the bearings lose 1%');
const rowWork = (re, m) => ROWS.filter((r) => re.test(r.id)).reduce((s, r) => { const b = M.blade(r, 0.5); return s + m * r.om * (b.Kout - b.Kin); }, 0);      // Euler: blade speed x change of swirl
ok(near(rowWork(/^hr/, M.M_CORE), M.POWER.hpc, 0.002), `the nine rings do ${(rowWork(/^hr/, M.M_CORE) / 1e6).toFixed(2)} MW of ${(M.POWER.hpc / 1e6).toFixed(2)}`);
ok(near(rowWork(/^lr/, M.M_CORE), M.POWER.lpc, 0.01), 'the three rings behind the fan do their share');
ok(near(-rowWork(/^hpt$/, M.M_HOT), M.POWER.hpt, 0.002) && near(-rowWork(/^tr\d/, M.M_HOT), M.POWER.lpt, 0.002), 'the rings of turbine blades take the power out of the gas');
{ const fan = M.rowOf('fan'), n = 400; let b = 0, c = 0; for (let i = 0; i < n; i++) { const s = (i + 0.5) / n, w = M.W1 * fan.K(s) * M.M_ALL / n; if (s < 1 / (1 + M.BYPASS)) c += w; else b += w; }
  ok(near(b + c, M.POWER.fan, 0.03), `the fan blade does ${((b + c) / 1e6).toFixed(2)} MW of ${(M.POWER.fan / 1e6).toFixed(2)}`); ok(M.FAN_SWIRL.core < M.FAN_SWIRL.byp && M.FAN_SWIRL.core > 0.75 * M.FAN_SWIRL.byp, 'the root of the fan blade does a little less than the rest'); }
{ const out = M.M_HOT * (M.enthalpy(C.Tt5) - M.enthalpy(C.Tt0)) + M.M_BYP * (M.enthalpy(C.Tt13) - M.enthalpy(C.Tt0)), put = M.M_FUEL * 43.1e6; ok(out > 0.93 * put && out < put * 1.02, `the air leaves with ${(100 * out / put).toFixed(1)}% of the fuel's heat`); }

// ---- the air: the same mass passes everywhere, and it fits
for (const [st, a, b, m] of [['in', -0.8, X.split - 1e-6, () => M.M_ALL], ['byp', X.split + 0.002, 7, () => M.M_BYP], ['core', X.split + 0.002, 7, (x) => (x < X.dome ? M.M_CORE : M.M_HOT)]]) {
  let last = null;
  for (const x of steps(a, b, 900)) {
    const f = M.flowAt(st, x), [h, t] = M.bounds(st, x), A = Math.PI * (t * t - h * h);
    ok(t > h && h >= 0, `the ${st} passage is open at x = ${x.toFixed(3)}`);
    ok(!f.full, `the ${st} air fits through at x = ${x.toFixed(3)}`);
    ok(near(f.rho * f.cx * A, m(x), 0.004) || (st === 'core' && x > X.diff && x < X.ngv), `${(f.rho * f.cx * A).toFixed(2)} kg/s of ${m(x).toFixed(2)} pass at x = ${x.toFixed(3)} (${st})`);
    ok(near(f.p, f.rho * M.R * f.T, 1e-6) && f.T > 200, `pressure, density and temperature agree at x = ${x.toFixed(3)} (${st})`);
    ok(f.cx > 40 && f.cx < 620, `the air goes along at ${f.cx.toFixed(0)} m/s at x = ${x.toFixed(3)} (${st})`);
    if (last && !(st === 'core' && x > X.diff && x - 0.02 < X.ngv)) ok(Math.abs(f.cx - last) < 60, `the air's speed steps by ${(f.cx - last).toFixed(0)} m/s at x = ${x.toFixed(3)} (${st})`);
    last = f.cx;
  }
}
// the walls, from the middle out
for (const x of steps(X.split + 0.01, X.fanOut, 300)) {
  const inner = x > X.diff && x < X.ngv ? [M.wall.in(x), M.wall.out(x)] : [M.coreHub(x), M.coreTip(x)];
  ok(inner[0] < inner[1] && inner[1] + 0.008 < M.cowl(x) + (x < 0.42 ? 0.008 : 0), `the casing is inside the core's cover at x = ${x.toFixed(3)}`);
  ok(M.cowl(x) < M.ductTip(x) - 0.1 && M.ductTip(x) < S.COVER(x) - 0.003, `the duct is inside the cover at x = ${x.toFixed(3)}`);
  if (x > X.dome && x < X.ngv - 0.004) ok(M.wall.in(x) + 0.001 < M.liner.in(x) && M.liner.in(x) < M.liner.out(x) && M.liner.out(x) < M.wall.out(x) - 0.001, `the liner is between the burner's walls at x = ${x.toFixed(3)}`);
}

// ---- blades: none touches the next, and no row touches the one behind it
for (const r of ROWS) for (const s of [0, 0.25, 0.5, 0.75, 1]) {
  const b = M.blade(r, s); ok(b.b > b.a && b.ha.every((h) => h >= 0 && h < 0.33) && b.th.every(isFinite), `the blades of ${r.id} have room between them (${Math.max(...b.ha).toFixed(2)} of the gap)`);
  if (!r.half) ok(b.beta.every((v) => Math.abs(v) < 1.33), `a blade of ${r.id} lies ${Math.max(...b.beta.map((v) => Math.abs(v * 57.3))).toFixed(0)}° over`);
}
for (const z of ['core', 'hot']) { const q = ROWS.filter((r) => r.zone === z); for (let i = 1; i < q.length; i++) for (const s of [0, 1]) ok(q[i].le(s) - q[i - 1].te(s) > 0.003, `${q[i].id} is clear of ${q[i - 1].id} by ${((q[i].le(s) - q[i - 1].te(s)) * 1000).toFixed(1)} mm`); }
// a compressor's blades push the air the way they turn, a turbine's are pushed by it
for (const r of ROWS.filter((q) => q.k === 'R')) { const b = M.blade(r, 0.5), up = b.Kout > b.Kin; ok(up === /^(fan|lr|hr)/.test(r.id), `${r.id} ${up ? 'gives to' : 'takes from'} the air`); }

// ---- the dots
const P = M.paths(), sum = (f) => P.filter(f).reduce((s, p) => s + p.kg, 0), split = 1 / (1 + M.BYPASS);
ok(near(sum((p) => p.stream === 'byp'), M.M_BYP, 1e-9) && near(sum((p) => p.stream === 'core'), M.M_CORE, 1e-9) && near(sum((p) => p.stream === 'fuel'), M.M_FUEL, 1e-9), 'the paths carry all of the air and the fuel');
ok(near(sum((p) => p.id === 'dome'), M.M_CORE * M.DOME, 1e-9), 'the part that goes in round the fuel nozzles');
for (const p of P) for (let i = 1; i < p.n; i++) ok(p.D[i * 11] > p.D[(i - 1) * 11] && p.D[i * 11 + 1] >= p.D[(i - 1) * 11 + 1] - 1e-9, `time and distance only grow along a path (${p.id}, x = ${p.D[i * 11 + 1].toFixed(3)})`);
// Follow dots of every path in small steps of time, with the shafts turning. `inside` is how far, in mm, a dot is inside the drawn
// blade, which is straight between its sections. The fan and the vanes behind it are drawn a third of a pixel to the millimeter.
const out = {}, spanOf = (p, r) => (r.zone === 'hot' ? p.sHot : r.zone === 'in' ? (p.stream === 'byp' ? M.mix(split, 1, p.s) : p.s * split) : p.s), drawnS = (r) => (r.id === 'fan' ? 12 : 5);
const at = (A, f, i) => A[i] + (A[i + 1] - A[i]) * (f - i);
let checked = 0, fastest = 0, deepest = 0, through = { hole: 0, cup: 0 };
const DT = 4e-6, seedOf = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
for (const p of P) for (let k = 0; k < 12; k++) {
  const a0 = TAU * seedOf(p.i * 31 + k), t0 = seedOf(p.i * 17 + k + 500) * 0.1, blds = new Map(); let lx = null, ly, lz, lr, la;
  for (let tau = M.timeAt(p, -0.4); tau < M.timeAt(p, 3.2); tau += DT) {
    const t = t0 + tau, ang = [0, (M.W1 * t) % TAU, (M.W2 * t) % TAU]; M.dotAt(p, tau, a0, ang, out); checked++;
    const x = out.x;
    if (out.row >= 0) {
      const r = ROWS[out.row], s = spanOf(p, r); let b = blds.get(r.i);
      if (!b) { const n = drawnS(r), j = Math.min(n - 1, Math.floor(s * n)); b = [M.blade(r, j / n), M.blade(r, (j + 1) / n), s * n - j]; blds.set(r.i, b); }      // the drawn blade is straight between its sections
      const xa = M.mix(b[0].a, b[1].a, b[2]), xb = M.mix(b[0].b, b[1].b, b[2]), f = (x - xa) / (xb - xa) * M.STEPS;
      if (f > 0 && f < M.STEPS) {
        const i = Math.min(M.STEPS - 1, Math.floor(f)), th = M.mix(at(b[0].th, f, i), at(b[1].th, f, i), b[2]), ha = M.mix(at(b[0].ha, f, i), at(b[1].ha, f, i), b[2]), per = TAU / r.n;
        let q = (out.a - th - ang[r.w || 0]) / per; q -= Math.round(q); const inside = (ha - Math.abs(q)) * per * out.r * 1000; if (inside > deepest) deepest = inside;
        ok(inside < (r.zone === 'in' || r.zone === 'byp' ? 1.5 : 0.35), `a dot is ${inside.toFixed(2)} mm inside a blade of ${r.id} at x = ${x.toFixed(4)}`);
      }
    } else if (x > M.STEM.x0 && x < M.STEM.x1 && out.r > M.CUP_R) {      // the stems
      const w = x - (M.STEM.x0 + M.STEM.x1) / 2, per = TAU / M.CUPS; let q = out.a / per - 0.5; q -= Math.round(q); const side = q * per * out.r; ok(Math.hypot(side, w) > M.STEM.half - 0.0004, `a dot is inside a fuel nozzle's stem at x = ${x.toFixed(4)}`);
    }
    // the walls
    if (x < X.split && x > X.lip) ok(out.r <= M.inTip(x) + 1e-3 && out.r >= (x < -0.33 ? 0 : M.inHub(x)) - 1e-3, `a dot is outside the front passage at x = ${x.toFixed(3)}`);
    else if (p.stream === 'byp' && x < X.fanOut) ok(out.r <= M.ductTip(x) + 1e-3 && out.r >= M.cowl(x) - 1e-3, `a dot is outside the duct at x = ${x.toFixed(3)}`);
    else if (p.stream !== 'byp' && x > X.split && x < X.coreOut) {
      const [a, b] = x > X.diff && x < X.ngv ? [M.wall.in(x), M.wall.out(x)] : [M.coreHub(x), M.coreTip(x)]; ok(out.r <= b + 1e-3 && out.r >= a - 1e-3, `a dot is outside the core at x = ${x.toFixed(3)}, r = ${out.r.toFixed(4)} (${p.id})`);
      // into the burner only through a hole
      if (lx !== null && lx > X.diff && x < X.ngv - 0.003) {
        for (const side of ['in', 'out']) { const sg = side === 'out' ? 1 : -1; if (lx > X.dome && (lr - M.liner[side](lx)) * sg > 0 && (out.r - M.liner[side](x)) * sg <= 0) { const per = TAU / M.HOLES; let q = out.a / per - 0.5; q -= Math.round(q); ok(M.HOLE_ROWS.some((H) => Math.hypot(x - H.x, q * per * out.r) < H.r), `a dot crosses the liner away from a hole, at x = ${x.toFixed(4)} (${p.id})`); through.hole++; } }
        if (lx <= X.dome && x > X.dome && out.r > M.liner.in(X.dome) && out.r < M.liner.out(X.dome)) { const per = TAU / M.CUPS; let q = out.a / per - 0.5; q -= Math.round(q); ok(Math.hypot(out.r * Math.cos(q * per) - M.CUP_R, out.r * Math.sin(q * per)) < M.CUP_HOLE, `a dot crosses the burner's front wall away from a nozzle (${p.id})`); through.cup++; }
      }
    }
    if (lx !== null) {
      const v = Math.hypot(x - lx, out.y - ly, out.z - lz) / DT; if (v > fastest) fastest = v; ok(v < 1300, `a dot moves at ${v.toFixed(0)} m/s at x = ${x.toFixed(4)} (${p.id})`);
      ok(x >= lx - 1e-7, `a dot goes backward at x = ${x.toFixed(4)} (${p.id})`);
    }
    lx = x; ly = out.y; lz = out.z; lr = out.r; la = out.a;
  }
}
ok(through.hole > 200 && through.cup > 60, `dots went into the burner by its holes (${through.hole}) and round its nozzles (${through.cup})`);
ok(near(M.STEM.n, M.CUPS, 0), 'one stem for each nozzle');
for (const p of P.filter((q) => q.stream === 'fuel')) {
  let burned = -1; for (let i = 0; i < p.n; i++) if (p.D[i * 11 + 4] > M.FUEL_BURNS) { burned = p.D[i * 11 + 1]; break; }
  ok(p.D[1] > M.STEM.x0 && p.D[1] < X.dome && Math.abs(p.D[2] - M.CUP_R) < 0.004, 'the fuel comes out of a nozzle'); ok(burned > X.dome && burned < M.CUP_BURN, `the fuel has burned by x = ${burned.toFixed(3)}, in the flame`);
}

// ---- colors and blur
{ const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Ts = steps(220, 2160, 97); for (const a of Ts) for (const b of Ts) if (b - a > 260) ok(far(heatColor(a), heatColor(b)) > 0.09, `${Math.round(a)} K and ${Math.round(b)} K are drawn in different colors`); }
for (const hz of [30, 60]) for (let z = 0; z <= 4; z += 0.05) { const i = Math.min(3, Math.floor(z)), S = [1, 100, 1000, 2000, 10000], slow = S[i] * (S[i + 1] / S[i]) ** (z - i); for (const r of ROWS.filter((q) => q.k === 'R')) { const f = r.om / TAU * r.n / slow / hz; if (f > 0.5) ok(blurOf(r, slow, hz) > 0.6, `${r.id} goes ${f.toFixed(2)} of the way to its next blade in a frame at zoom ${z.toFixed(2)} and is drawn sharp`); } }
ok(ROWS.every((r) => blurOf(r, r.id === 'fan' ? 100 : 1000) < 0.05 || r.id !== 'fan' && !/^hr/.test(r.id)), 'the fan is sharp at the Engine stop and the nine rings at the Compressor stop');
{ const p = (x) => M.flowAt('core', x).p, after = (z) => ROWS.filter((r) => r.zone === z).map((r) => p(r.te(0.5) + 1e-4)); const c = after('core'), h = after('hot').slice(0, -1); ok(c.slice(-18).every((v, i, a) => !i || v > a[i - 1]), 'the pressure rises behind every ring of the compressor'); ok(h.every((v, i) => !i || v < h[i - 1]), 'the pressure falls behind every ring of the turbine'); }

// ---- the page's words
const words = [0, 1, 2, 3, 4].map((i) => [...W.caption(i, W.through(P)), ...W.numbers(i).flat(), W.note(i)].join(' ')), all = words.join(' ') + W.LABELS.map((l) => ` ${l.text} ${l.sub || ''}`).join('');
ok(!/[—–]|NaN|undefined|Infinity/.test(all), 'no dash, gap or broken number in the words'); ok(!/colour|litre|metre|aeroplane/.test(all), 'American spelling');
const need = (i, re, what) => ok(re.test(words[i]), `${W.STOPS[i]} says ${what}: "${words[i]}"`), F = W.F, r10 = (v, k = 10) => W.num(Math.round(v / k) * k);
need(0, new RegExp(`${W.num(M.FEET)} feet.*${W.num(M.V0 * 2.23694)} mph.*${r10(M.THRUST * 0.224809, 100)} pounds`), 'height, speed and push');
{ const ms = W.through(P); ok(ms > 10 && ms < 40, `the trip through the core takes ${ms.toFixed(1)} ms`); need(1, new RegExp(`${Math.round(ms)} milliseconds`), 'how long the trip takes'); need(1, new RegExp(`${r10(M.RPM1)} .*${r10(M.RPM2)} .*${Math.round(100 * C.Fb / C.F)}%`), 'the shaft speeds and the fan\'s part of the push'); ok(M.BYPASS > 1, 'most of the air goes around the core'); }
ok(count(/^hr/) === 9, 'nine rings'); need(2, new RegExp(`Nine rings.*${r10(F(C.Tt3))} °F.*${(C.Pt3 / C.Pt25).toFixed(1)}×`), 'the squeeze and the heat');
{ const r = M.rowOf('hr1'), v = r.om * M.layerR(r, 1, r.le(1)) * 2.23694; ok(Math.abs(v - W.FACTS.tips) < 1, 'the speed of the first blades\' tips'); }
ok(M.CUPS === 20 && Math.abs(1 - M.DOME - 2 / 3) < 0.02 && F(M.T_FLAME) > 2600, 'twenty nozzles, two thirds of the air, and a flame hotter than nickel alloys melt (2,500 °F)');
need(3, new RegExp(`Twenty nozzles.*two thirds.*${r10(F(M.T_FLAME), 100)} °F.*${r10(F(C.Tt4))} °F.*${Math.round(M.M_FUEL * 2.20462 * 60)} lb`), 'the heat and the fuel');
{ const each = M.POWER.hpt / 80 / 745.7; need(4, new RegExp(`80 blades takes ${Math.round(each)} horsepower.*${r10(M.POWER.hpt / 745.7, 100)} hp`), 'the power'); ok(W.FACTS.gas > W.FACTS.blade * 1.3, 'the gas is faster than the blades it pushes'); }
ok([[1, 'one second, real time'], [100, '10 milliseconds'], [1000, '1 millisecond'], [2000, '0.5 milliseconds'], [10000, '0.1 milliseconds']].every(([s, t]) => W.timeText(s) === t), 'what one second is at each stop');
for (let s = 1; s < 10000; s *= 1.07) { const t = W.timeText(s), ms = /real time/.test(t) ? 1000 : parseFloat(t), n = W.slowText(s) === 'real time' ? 1 : +W.slowText(s).replace(/[^\d.]/g, ''); ok(Math.abs(ms * n / 1000 - 1) < 0.08, `"${t}" and "${W.slowText(s)}" agree`); }
for (const [k, g] of [['Fan', [ROWS[0]]], ['Turbine', [M.rowOf('hpt')]], ['Compressor', ROWS.filter((r) => /^h[rs]/.test(r.id))], ['Fan’s turbine', ROWS.filter((r) => /^t[rs]\d/.test(r.id))], ['Turbine blades', [M.rowOf('hpt')]], ['Spinning blades', ROWS.filter((r) => /^hr/.test(r.id))], ['Fixed vanes', ROWS.filter((r) => /^(hs|ngv)/.test(r.id))]])
  for (const L of W.LABELS.filter((l) => l.text === k)) { const [x, y, z] = L.at, r = Math.hypot(y, z), hit = g.some((q) => x > q.le(0.5) + 0.12 * (q.te(0.5) - q.le(0.5)) && x < q.te(0.5) - 0.12 * (q.te(0.5) - q.le(0.5)) && r > M.layerR(q, 0, x) - 0.03 && r < M.layerR(q, 1, x) + 0.004); ok(hit, `the label "${k}" points at (${L.at.join(', ')}), which is not on it`); }
{ const L = W.LABELS.find((l) => l.text === 'Air that goes around'), r = Math.hypot(L.at[1], L.at[2]); ok(r > M.cowl(L.at[0]) && r < M.ductTip(L.at[0]), 'the label "Air that goes around" is in the duct'); }
{ const L = W.LABELS.find((l) => l.text === 'Air holes'), a = Math.atan2(-L.at[2], L.at[1]), H = M.HOLE_ROWS[1]; const per = TAU / M.HOLES; let q = a / per - 0.5; q -= Math.round(q); ok(Math.hypot(L.at[0] - H.x, q * per * 0.27) < H.r * 1.3, 'the label "Air holes" is on a hole'); }
{ const L = W.LABELS.find((l) => l.text === 'Fuel nozzle'), a = Math.atan2(-L.at[2], L.at[1]), per = TAU / M.CUPS; let q = a / per - 0.5; q -= Math.round(q); ok(L.at[0] > M.STEM.x0 && L.at[0] < M.STEM.x1 && Math.abs(q * per * 0.34) < M.STEM.half, 'the label "Fuel nozzle" is on a stem'); }
{ const p = S.plane(); let lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (let i = 0; i < p.v.length; i += 9) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p.v[i + c]); hi[c] = Math.max(hi[c], p.v[i + c]); } ok(near(hi[2] - lo[2], 35.8, 0.01) && near(hi[0] - lo[0], 39.5, 0.03), `the airplane is ${(hi[0] - lo[0]).toFixed(1)} m long and ${(hi[2] - lo[2]).toFixed(1)} m across (39.5 and 35.8)`); }

console.log(`${(checked / 1e6).toFixed(1)} million places of dots: the fastest moved at ${fastest.toFixed(0)} m/s, the deepest was ${deepest.toFixed(2)} mm inside a drawn blade`);
console.log(fails ? `${fails} failed` : 'jet model: all checks passed'); process.exit(fails ? 1 : 0);
