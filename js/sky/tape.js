// The strip of time under the date. What it shows goes with the zoom: eclipses over ten years, the length of the day over a
// year, the Moon's shape over a month, or light, dark and tide over a day. Now is always the line in the middle.
import { look, phase, daylight, D, H, DAY, clamp, mix } from './astro.js?v=c070c1af';
import { PLACES } from './places.js?v=c070c1af';
import { seaLevel } from './tides.js?v=c070c1af';
import { between } from './almanac.js?v=c070c1af';
const { max, min, abs, cos, PI, round, ceil } = Math;
export function seasonColor(hours, a = 1) { const f = clamp((hours - 8.8) / 6.4, 0, 1), A = [86, 126, 232], B = [214, 222, 240], C = [255, 180, 74], q = f < .5 ? A.map((x, i) => mix(x, B[i], f * 2)) : B.map((x, i) => mix(x, C[i], f * 2 - 1)); return `rgba(${q.map(round).join(',')},${a})`; }
export const spanAt = (z) => (z < .5 ? 10 * 365.25 * DAY : z < 1.5 ? 420 * DAY : z < 2.5 ? 34 * DAY : 27 * H);
const zones = new Map(), fmt = (tz, o) => { const k = tz + JSON.stringify(o); let f = zones.get(k); if (!f) zones.set(k, (f = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }))); return f; };
export const say = (t, tz, o) => fmt(tz, o).format(t);
const offs = new Map(); export function offset(t, tz) { const k = tz + Math.floor(t / 9e5); let v = offs.get(k); if (v === undefined) { if (offs.size > 4000) offs.clear(); const p = Object.fromEntries(fmt(tz, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(t).map((x) => [x.type, +x.value])); v = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 6e4) * 6e4; offs.set(k, v); } return v; }      // local time less universal time, ms
export function moonShape(g, x, y, r, angle, south, dark = '#232b45', lit = '#e9edf7') {      // the Moon as it looks in the sky: south of the equator it is the other way up
  const a = (angle % 360 + 360) % 360, wax = a < 180, k = (wax ? a : 360 - a) * D, right = wax !== south, w = cos(k) * r; g.fillStyle = dark; g.beginPath(); g.arc(x, y, r, 0, 2 * PI); g.fill();
  g.fillStyle = lit; g.beginPath(); g.arc(x, y, r, -PI / 2, PI / 2, !right); g.ellipse(x, y, abs(w), r, 0, PI / 2, -PI / 2, w > 0 === right); g.fill();
}
const lengths = new Map(); export function dayLength(id, t) { const d = round(t / DAY), k = id + d; let v = lengths.get(k); if (v === undefined) { if (lengths.size > 9000) lengths.clear(); v = daylight(PLACES[id], d * DAY); lengths.set(k, v); } return v; }      // hours, kept by the day
const levels = new Map(), sea = (id, t) => { const k = id + t; let v = levels.get(k); if (v === undefined) { if (levels.size > 9000) levels.clear(); v = seaLevel(PLACES[id].gauge, t); levels.set(k, v); } return v; };
const alts = new Map(), sunAlt = (id, t) => { const k = id + t; let v = alts.get(k); if (v === undefined) { if (alts.size > 9000) alts.clear(); v = look(PLACES[id], t, 'sun').alt; alts.set(k, v); } return v; };
const FONT = '500 10.5px "JetBrains Mono",ui-monospace,Menlo,monospace';

/* g: 2D canvas already scaled to CSS pixels; w, h: its size; z: zoom; t: now; ids: one beach or two */
export function tape(g, w, h, z, t, ids) {
  const span = spanAt(z), t0 = t - span / 2, X = (q) => (q - t0) / span * w, c = w / 2, id = ids[0], p = PLACES[id], two = ids.length > 1; g.clearRect(0, 0, w, h); g.font = FONT; g.textAlign = 'center'; g.lineJoin = 'round';
  const word = (s, x, col = '#9aa7cc') => { g.fillStyle = col; g.fillText(s, x, h - 4); }, tick = (x, a = .28) => { g.fillStyle = `rgba(234,240,255,${a})`; g.fillRect(x - .5, h - 19, 1, 5); };
  if (z < .5) {
    const y0 = new Date(t0).getUTCFullYear() + 1; for (let y = y0; y < y0 + 11; y++) { const x = X(Date.UTC(y, 0, 1)); tick(x); if (x > 12 && x < w - 12) word('’' + String(y).slice(2), x); }
    ids.forEach((k, i) => { for (const e of between(k, t0, t0 + span)) { const x = X(e.t), y = two ? 13 + i * 15 : e.body === 'sun' ? 14 : 28; g.beginPath(); g.arc(x, y, 2 + 2.8 * e.cov, 0, 2 * PI); g.fillStyle = e.body === 'sun' ? '#ffc35a' : '#d9603c'; g.fill(); } });
  } else if (z < 1.5) {
    const step = 6 * DAY, a = Math.floor(t0 / step) - 1; if (!two) for (let i = a; i * step < t0 + span + step; i++) { g.fillStyle = seasonColor(dayLength(id, i * step), .32); g.fillRect(X((i - .5) * step), 0, step / span * w + .6, h - 16); }
    for (const k of ids) { g.beginPath(); for (let i = a; i * step < t0 + span + step; i++) { const y = 7 + (16 - dayLength(k, i * step)) / 8 * (h - 30); g.lineTo(X(i * step), y); } g.strokeStyle = two ? PLACES[k].color : '#fff'; g.lineWidth = 2; g.stroke(); }
    const d = new Date(t0); for (let m = 0; m < 16; m++) { const q = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 15), x = X(q); if (x > 7 && x < w - 7) word('JFMAMJJASOND'[new Date(q).getUTCMonth()], x); }
  } else if (z < 2.5) {
    const step = 2 * DAY; for (let i = Math.floor(t0 / step); i * step < t0 + span + step; i++) moonShape(g, X(i * step), (h - 15) / 2, 7.6, phase(i * step).angle, !two && p.lat < 0);
    for (let k = ceil(t0 / DAY); k * DAY < t0 + span; k++) { const q = k * DAY, d = new Date(q).getUTCDate(), x = X(q); if (d % 7 === 1 && d < 29 && x > 18 && x < w - 18 && abs(x - c) > 24) word(say(q, 'UTC', { month: 'short', day: 'numeric' }), x); }
  } else {
    const q0 = Math.floor(t0 / 9e5) * 9e5, band = (k, y, hh, a) => { for (let q = q0 - 9e5; q < t0 + span; q += 18e5) { const f = clamp((sunAlt(k, q) + 8) / 16, 0, 1), x0 = X(q); g.fillStyle = `rgba(${[mix(10, 92, f), mix(14, 128, f), mix(32, 178, f)].map(round).join(',')},${a})`; g.fillRect(x0 - 18e5 / span * w / 2, y, 18e5 / span * w + .7, hh); } };
    const top = two ? 7 : 0, bot = h - (two ? 21 : 0); if (two) { band(ids[0], 0, 6, 1); band(ids[1], h - 20, 6, 1); } else band(id, 0, h, .62);
    const size = max(...ids.map((k) => PLACES[k].hi)) + .2, mid = two ? (top + bot) / 2 : (h - 15) / 2 + 1, scale = (two ? (bot - top) / 2 - 3 : (h - 30) / 2) / size;
    for (const k of ids) { const pts = []; for (let q = q0 - 9e5; q < t0 + span + 9e5; q += 9e5) pts.push([X(q), mid - scale * sea(k, q)]); g.beginPath(); for (const [x, y] of pts) g.lineTo(x, y); if (!two) { g.strokeStyle = '#bfe6ff'; g.lineWidth = 2; g.stroke(); g.lineTo(w + 9, h - 17); g.lineTo(-9, h - 17); g.fillStyle = 'rgba(63,143,208,.42)'; g.fill(); } else { g.strokeStyle = PLACES[k].color; g.lineWidth = 2.4; g.stroke(); } }
    for (const k of ids) { g.beginPath(); g.arc(c, mid - scale * seaLevel(PLACES[k].gauge, t), 4.8, 0, 2 * PI); g.fillStyle = two ? PLACES[k].color : '#fff'; g.fill(); g.strokeStyle = '#05070F'; g.lineWidth = 1.5; g.stroke(); }
    ids.forEach((k, i) => { for (const e of between(k, t0 - 3 * H, t0 + span + 3 * H)) { const y = two && i ? h - 14 : 0, hh = two ? 6 : 9; g.beginPath(); for (let j = 0; j <= 24; j++) { const q = mix(e.from, e.to, j / 24), v = 1 - abs(j / 12 - 1); g.lineTo(X(q), two && i ? y - 6 + hh * v : y + hh * v); } g.closePath(); g.fillStyle = e.body === 'sun' ? '#ffc35a' : '#e0653f'; g.fill(); } });
    const off = offset(t, p.tz), st = 6 * H; for (let q = ceil((t0 + off) / st) * st - off; q < t0 + span; q += st) { const x = X(q); tick(x); if (!two && x > 16 && x < w - 16 && abs(x - c) > 20) word(say(q, p.tz, { hour: 'numeric' }).replace(/\s/g, ''), x, '#b9c4e4'); }
  }
  g.fillStyle = '#fff'; g.fillRect(c - .8, 0, 1.6, h); g.beginPath(); g.moveTo(c - 5, 0); g.lineTo(c + 5, 0); g.lineTo(c, 6); g.fill();
}
