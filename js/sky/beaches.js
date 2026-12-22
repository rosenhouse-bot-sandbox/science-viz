// Two beaches at the same moment, side by side, and what each of them sees.
import { open, $, put, make, ORDER } from './ui.js?v=6378c046';
import { PLACES } from './places.js?v=6378c046';
import { caption, clock, meters, kindOf, NOTES } from './words.js?v=6378c046';
import { seaLevel } from './tides.js?v=6378c046';
import { mix, smooth } from './astro.js?v=6378c046';
const K = ['A', 'B'], AB = [0, 1];
let L = null, key = '';
const lerp = (a, b, q) => ({ x: mix(a.x, b.x, q), y: mix(a.y, b.y, q), w: mix(a.w, b.w, q), h: mix(a.h, b.h, q) });
// Far out both halves are one picture. As the zoom goes in, each half turns to its own beach.
function layout(z) {
  const k = innerWidth + 'x' + innerHeight;
  if (k !== key || !L) {
    key = k; const P = $('panel').getBoundingClientRect(), G = $('globe').getBoundingClientRect(), W = innerWidth, H = Math.max(120, P.top), tall = W < 700 && H > W * .8, w = tall ? W : W / 2, h = tall ? H / 2 : H, s = Math.min(150, Math.min(w * .3, h * .38)), top = parseFloat(getComputedStyle($('paneA')).getPropertyValue('--safe')) || 0;
    L = { small: Math.min(w, h) < 420, tall, all: { x: 0, y: 0, w: W, h: H }, panes: AB.map((i) => ({ x: tall ? 0 : i * w, y: tall ? i * h : 0, w, h, free: { x: 0, y: 0, w, h }, lens: { x: w - s - 10, y: (i && tall ? 8 : 10 + top), w: s, h: s } })), globe: G.width > 20 ? { x: G.left, y: G.top, w: G.width, h: G.height } : null };
    AB.forEach((i) => { const b = L.panes[i], e = $('pane' + K[i]); e.style.transform = `translate(${b.x}px,${b.y}px)`; e.style.width = w - s - 16 + 'px'; }); document.body.classList.toggle('tall', tall); document.documentElement.style.setProperty('--foot', innerHeight - P.top + 10 + 'px');
  }
  const q = smooth(2.02, 2.75, z); for (const b of L.panes) { const all = { x: -b.x, y: -b.y, w: L.all.w, h: L.all.h }; b.free = lerp(all, { x: 0, y: 0, w: b.w, h: b.h }, q); } L.apart = q; return L;
}
let told = 0;
function paint(app, now) {
  const { S } = app; document.body.classList.toggle('joined', S.z < 2.15);
  AB.forEach((i) => { const id = S.ids[i], p = PLACES[id], s = $('pick' + K[i]); const want = S.next && S.flying === i ? S.next : id; if (s.value !== want) s.value = want; $('pane' + K[i]).style.setProperty('--c', p.color); put($('clock' + K[i]), clock(S.t, p)); const l = $('level' + K[i]); l.style.color = p.color; put(l, meters(seaLevel(p.gauge, S.t))); });
  if (S.play && now - told < 140) return; told = now; $('cap').setAttribute('aria-live', S.play ? 'off' : 'polite');
  const stop = Math.round(S.z), two = S.ids.map((id) => caption(S.z, id, S.t)), shared = stop === 0 || stop === 2 || (stop === 3 && two[0][0] === two[1][0]);
  if (shared) { put($('capA'), `${two[0][0]}. ${two[0][1]}`); put($('capB'), ''); $('capA').style.removeProperty('--c'); } else AB.forEach((i) => { const [h, b] = two[i], n = PLACES[S.ids[i]].short; put($('cap' + K[i]), stop === 1 ? b : stop === 3 ? h + '.' : stop === 4 && h === PLACES[S.ids[i]].name ? b : `${n}: ${h.replace(/^(The|High|Low|Earth’s) /, (w) => (w === 'Earth’s ' ? w : w.toLowerCase()))}. ${b}`); $('cap' + K[i]).style.setProperty('--c', PLACES[S.ids[i]].color); });
  document.querySelectorAll('.cap p').forEach((e) => e.classList.toggle('dot', !shared)); put($('note'), NOTES[stop]);
}
// An eclipse both beaches see is one row. A full dot is a beach that sees it at its best, a ring one that sees less of it.
const RANK = { total: 3, ring: 2, part: 1 };
function merge(lists) {
  const rows = []; lists.forEach((l, i) => { for (const e of l) { const r = rows.find((r) => r.e.body === e.body && Math.abs(r.e.t - e.t) < 8 * 36e5); if (r) r.all.push([i, e]); else rows.push({ e, all: [[i, e]] }); } });
  for (const r of rows) { const best = r.all.reduce((a, b) => (RANK[b[1].kind] - RANK[a[1].kind] || b[1].cov - a[1].cov) > 0 ? b : a)[1]; r.who = r.all.map(([i, e]) => ({ id: ids()[i], same: kindOf(e) === kindOf(best) && (e.kind !== 'part' || best.cov - e.cov < .08) })); r.e = { ...best, from: Math.min(...r.all.map(([, e]) => e.from)), to: Math.max(...r.all.map(([, e]) => e.to)) }; }
  const done = Math.min(...lists.map((l) => l.till)) + 864e5; return rows.sort((a, b) => a.e.t - b.e.t).filter((r) => r.e.t <= done);      // no further than both lists are known
}
let app = null; const start = ['eastport', 'tahiti'], ids = () => (window.__sky ? window.__sky.st.ids : start);
AB.forEach((i) => { const s = $('pick' + K[i]); for (const k of ORDER) { const o = make('option', '', PLACES[k].name); o.value = k; s.append(o); }
  s.addEventListener('change', () => { if (!app) return; const { S } = app, other = 1 - i; if (S.ids[other] === s.value) { app.swap(); } else app.pick(i, s.value); }); });
open({ first: { z: 5, t: Date.UTC(2027, 5, 28, 18, 0), ids: [...start], look: 'sea' }, layout, paint, rows: 4, merge }).then((a) => { app = a; }, (e) => { console.error(e); $('oops').hidden = false; put($('oopsText'), 'The 3D picture could not start on this device.'); });
