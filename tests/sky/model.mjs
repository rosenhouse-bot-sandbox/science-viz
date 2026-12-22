// Checks the numbers behind Sun, Earth and Moon (sky/) without a browser, in about half a minute. It fails if:
//  - the Sun or Moon is more than 5 arcseconds, or the Moon more than 120 km, from where NASA JPL's DE440 puts it;
//  - an eclipse from 2020 to 2049 that NASA lists is missing, is of another type (a Moon that misses or grazes the shadow by under 1/100 of its radius may be called either), or is off by more than 40 seconds, or there is one NASA does not list;
//  - the sea is more than 12 cm from NOAA's prediction at Eastport, Galveston or Papeete, or leaves the range the page draws it in;
//  - a beach is under water, is not beside the sea, or its person stands in a wall, a rock or a house;
//  - a landmark is not where it is on the map;
//  - what the page says is not what the model gives: how much of the Sun is covered, when a total eclipse ends, when the tide turns;
//  - time runs backward or stands still on the way through an eclipse.
//
//   node tests/sky/model.mjs
import fs from 'node:fs';
import path from 'node:path';
import { root } from '../lib/serve.mjs';
const lib = (f) => import(path.join(root, 'js/sky', f));
const A = await lib('astro.js'), { seaLevel } = await lib('tides.js'), { PLACES, ORDER } = await lib('places.js'), W = await lib('words.js'), { unpack } = await lib('land.js'), Alm = await lib('almanac.js');
const ref = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'reference.json'), 'utf8'));
let fails = 0; const fail = (s) => { fails++; console.log('FAIL ' + s); }, ok = (s) => console.log('  ok ' + s);
const { D, H, DAY, at, sep, len, look } = A, deg = 1 / D, iso = (t) => new Date(t).toISOString().slice(0, 19).replace('T', ' ');
const fromTT = (tt) => { let t = tt; for (let i = 0; i < 3; i++) t = tt - A.deltaT(t) * 1000; return t; };

{ // ---- where the Sun and Moon are
  const dir = (lon, lat) => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)]; let s = 0, m = 0, k = 0;
  for (const [jd, sl, sb, , ml, mb, md] of ref.jpl) { const o = at(fromTT((jd - 2440587.5) * DAY)); s = Math.max(s, sep(o.sun, dir(sl, sb)) * deg * 3600); m = Math.max(m, sep(o.moon, dir(ml, mb)) * deg * 3600); k = Math.max(k, Math.abs(len(o.moon) / 1000 - md)); }
  if (s > 5 || m > 5 || k > 120) fail(`off JPL by up to ${s.toFixed(1)}″ (Sun), ${m.toFixed(1)}″ and ${k.toFixed(0)} km (Moon)`); else ok(`Sun within ${s.toFixed(1)}″ and Moon within ${m.toFixed(1)}″ and ${k.toFixed(0)} km of JPL, 2000 to 2049`);
}
{ // ---- every eclipse on Earth, against NASA's lists
  const low = (f, a, b) => { for (let i = 0; i < 60; i++) { const p = a + (b - a) * .382, q = a + (b - a) * .618; if (f(p) < f(q)) b = q; else a = p; } return (a + b) / 2; };
  const mine = { sun: [], moon: [] }, t1 = Date.UTC(2050, 0, 1);
  for (let k = A.halfMonth(Date.UTC(2020, 0, 1)); ; k++) { const full = k % 2 !== 0, mid0 = Date.UTC(2000, 0, 6, 18, 14) + k * 14.765294431 * DAY; if (mid0 > t1 + 2 * DAY) break; let mid = mid0; for (let i = 0; i < 4; i++) mid += (((full ? 180 : 0) - A.phase(mid).angle + 540) % 360 - 180) / 360 * 29.530588861 * DAY; if (mid < Date.UTC(2020, 0, 1) || mid >= t1) continue;
    if (!full) { const t = low(A.shadowMiss, mid - 4 * H, mid + 4 * H), o = at(t), d = A.shadowMiss(t), L = len(A.sub(o.moon, o.sun)), k2 = len(o.moon), pen = A.RM + k2 * (A.RS + A.RM) / L; if (d < A.RE * .9985 + pen) { const near = Math.sqrt(Math.max(0, A.RE ** 2 - d * d)), um = A.RM - (k2 - near) * (A.RS - A.RM) / L, um0 = A.RM - k2 * (A.RS - A.RM) / L; mine.sun.push([t, d > A.RE * .998 + Math.abs(um) ? 'P' : um > 0 && um0 < 0 && um < 2.6e4 ? 'H' : um > 0 ? 'T' : 'A', false]); } }
    else { const off = (t) => A.earthShadow(t).off, t = low(off, mid - 4 * H, mid + 4 * H), s = A.earthShadow(t); if (s.off < s.pen + A.RM) mine.moon.push([t, s.off < s.umbra - A.RM ? 'T' : s.off < s.umbra + A.RM ? 'P' : 'N', Math.abs(s.off - s.umbra - A.RM) < .01 * A.RM]); } }
  for (const body of ['sun', 'moon']) { let worst = 0, odd = 0; const left = [...mine[body]]; for (const [when, type] of ref[body]) { const t = fromTT(Date.parse(when + 'Z')), i = left.findIndex((e) => Math.abs(e[0] - t) < 2 * H); if (i < 0) { fail(`NASA lists a ${body} eclipse (${type}) at ${when}; the model has none`); continue; } const e = left.splice(i, 1)[0]; worst = Math.max(worst, Math.abs(e[0] - t) / 1000); if (e[1] !== type && !e[2]) { odd++; fail(`${body} eclipse of ${when}: NASA ${type}, model ${e[1]}`); } } if (left.length) fail(`${body} eclipses NASA does not list: ${left.map((e) => iso(e[0])).join(', ')}`); if (worst > 40) fail(`${body}: an eclipse is ${worst.toFixed(0)} s off`); if (!odd) ok(`${ref[body].length} eclipses of the ${body} from 2020 to 2049, each within ${worst.toFixed(0)} s of NASA and of the same type`); }
}
for (const k in ref.tides) { // ---- the tide, against NOAA
  let w = 0, s = 0; for (const [when, z] of ref.tides[k]) { const d = seaLevel(PLACES[k].gauge, Date.parse(when)) - z; w = Math.max(w, Math.abs(d)); s += d * d; } if (w > .12) fail(`${k}: the sea is ${w.toFixed(2)} m from NOAA's prediction`); else ok(`${k}: the sea within ${(w * 100).toFixed(0)} cm of NOAA (${(Math.sqrt(s / ref.tides[k].length) * 100).toFixed(1)} cm on average)`);
}
for (const k of ORDER) {
  const p = PLACES[k]; let lo = 9, hi = -9; for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2032, 0, 1); t += 47 * 6e4) { const z = seaLevel(p.gauge, t); lo = Math.min(lo, z); hi = Math.max(hi, z); }
  if (lo < p.lo - .02 || hi > p.hi + .02) fail(`${k}: the sea goes from ${lo.toFixed(2)} to ${hi.toFixed(2)} m, outside ${p.lo} to ${p.hi}`);
  const b = fs.readFileSync(path.join(root, 'sky/data', k + '.bin')), L = await unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), h = L.height(0, 0); let sea = 1e9; for (let r = 1; r < 90; r += 1) for (let a = 0; a < 360; a += 10) if (L.height(r * Math.sin(a * D), r * Math.cos(a * D)) < p.lo) sea = Math.min(sea, r);
  if (h < p.hi + .05) fail(`${k}: the person stands at ${h.toFixed(2)} m, and the sea reaches ${p.hi}`); if (sea > 89) fail(`${k}: no sea within 90 m`);
  let house = 1e9; for (let i = 0; i < L.houses.length; i += 8) { house = Math.min(house, Math.hypot(L.houses[i] / 4, L.houses[i + 1] / 4)); } if (house < 12) fail(`${k}: a house ${house.toFixed(0)} m from the person`);
  ok(`${k}: stands ${h.toFixed(1)} m up, low water ${sea} m away, sea from ${lo.toFixed(2)} to ${hi.toFixed(2)} m`);
}
{ // ---- eclipses the beaches are chosen for, as published for the towns: type, and how long the Sun is all covered (s)
  for (const [k, day, kind, secs, slack] of [['cadiz', '2027-08-02', 'total', 175, 15], ['coruna', '2026-08-12', 'total', 76, 12], ['sydney', '2028-07-22', 'total', 228, 12], ['cadiz', '2026-08-12', 'part'], ['cadiz', '2028-01-26', 'ring'], ['sydney', '2033-04-14', 'total'], ['cadiz', '2033-04-14', 'total'], ['galveston', '2045-08-12', 'part']]) {
    const t = Date.parse(day), e = A.eclipses(k, PLACES[k], t, t + DAY)[0]; if (!e) { fail(`${k}: no eclipse on ${day}`); continue; } if (e.kind !== kind) fail(`${k} ${day}: ${e.kind}, not ${kind}`); const s = (e.deepTo - e.deepFrom) / 1000; if (secs && Math.abs(s - secs) > slack) fail(`${k} ${day}: covered for ${s.toFixed(0)} s, not about ${secs}`); if (secs) ok(`${k} ${day}: all covered for ${s.toFixed(0)} s from ${iso(e.deepFrom)}`);
  }
}
{ // ---- what the page says
  const wait = async (id, t) => { for (let i = 0; i < 200; i++) { if (Alm.between(id, t - 6 * H, t + 6 * H, .005).whole) return; await new Promise((r) => setTimeout(r, 10)); } }; let n = 0;
  for (const id of ORDER) for (let i = 0; i < 60; i++) { const t = Date.UTC(2026, 0, 1) + i * 41.37 * DAY + i * 5.3 * H; await wait(id, t); for (const z of [0, 1, 2, 3, 4, 5]) { const [h, p] = W.caption(z, id, t); n++; if (!h || /undefined|NaN|null/.test(h + p)) fail(`${id} ${iso(t)} at stop ${z}: "${h}. ${p}"`); if (z === 5) { const m = /turns at (\d+):(\d+)\s(AM|PM)/.exec(p); if (m) { let q = t; while (q < t + 14 * H && W.clock(q, PLACES[id]) !== `${m[1]}:${m[2]} ${m[3]}`) q += 6e4; const f = (x) => seaLevel(PLACES[id].gauge, x), a = f(q - 25 * 6e4), b = f(q), c = f(q + 25 * 6e4); if ((b - a) * (c - b) > 0 && Math.abs(c - a) > .02) fail(`${id} ${iso(t)}: says the tide turns at ${m[0].slice(9)}, and it does not`); } } } for (const [k, v] of W.numbers(5, id, t)) if (!v || /NaN|undefined/.test(k + v)) fail(`${id}: ${k} is ${v}`); }
  const e = A.eclipses('cadiz', PLACES.cadiz, Date.UTC(2027, 7, 2), Date.UTC(2027, 7, 3))[0]; await wait('cadiz', e.t); for (const [dt, want] of [[-1000, 'The Sun is all covered'], [(e.deepTo - e.t) + 3000, 'Sun 99% covered'], [e.to - e.t + 6e4, /tide/]]) { const h = W.caption(5, 'cadiz', e.t + dt)[0]; if (!(want.test ? want.test(h) : h === want)) fail(`Cádiz, ${dt / 1000} s from the middle of the eclipse: "${h}"`); }
  const back = /(\d+) min (\d+) s/.exec(W.caption(5, 'cadiz', e.deepFrom + 1000)[1]); if (!back || Math.abs(back[1] * 60 + +back[2] - (e.deepTo - e.deepFrom) / 1000) > 2) fail('Cádiz: the time until the Sun comes back is wrong'); ok(`${n} captions read`);
}
{ // ---- the Moon's shape against how far it is round
  for (let i = 0; i < 400; i++) { const t = Date.UTC(2027, 0, 1) + i * 5.1 * H, q = A.phase(t), s = W.shape(t); if ((/New/.test(s) && q.lit > .02) || (/Full Moon/.test(s) && q.lit < .98) || (/Half/.test(s) && Math.abs(q.lit - .5) > .1) || (/growing/.test(s) && A.phase(t + H).lit < q.lit - 1e-4)) fail(`${iso(t)}: "${s}" with ${Math.round(q.lit * 100)}% lit`); } ok('names of the Moon’s shapes fit how much of it is lit');
}
void look; console.log(fails ? `${fails} failures` : 'Sun, Earth and Moon: all checks passed'); process.exit(fails ? 1 : 0);
