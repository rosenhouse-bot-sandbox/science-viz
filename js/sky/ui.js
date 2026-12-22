// The controls both pages share: the zoom, the strip of time, what to look at, the eclipses coming up, the scale bar and the address.
import { play, reduced } from './play.js?v=106c643f';
import { STOPS } from './camera.js?v=106c643f';
import { PLACES, ORDER } from './places.js?v=106c643f';
import { tape, spanAt, moonShape } from './tape.js?v=106c643f';
import { next } from './almanac.js?v=106c643f';
import { eventText, kindOf, day, clock, FULL } from './words.js?v=106c643f';
import { D, H, RE, T_MIN, T_MAX, clamp, len, left } from './astro.js?v=106c643f';
import { gamepad } from '../gamepad/gamepad.js?v=106c643f';
import { touchSliders } from '../touch/slider.js?v=106c643f';
const { round, abs, min, max, tan } = Math;
const STAMP = '106c643f';
export const $ = (id) => document.getElementById(id);
export const put = (el, s) => { if (el && el.textContent !== s) el.textContent = s; };
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

// A small picture of an eclipse as it looks at its fullest from the beach.
export function icon(cv, e) {
  const k = 2, g = cv.getContext('2d'); cv.width = cv.height = 26 * k; g.setTransform(k, 0, 0, k, 0, 0); const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (e.body === 'moon') { disc(13, 13, 9, e.kind === 'total' ? '#c4502f' : '#e9edf7'); if (e.kind !== 'total') { g.save(); g.beginPath(); g.arc(13, 13, 9, 0, 7); g.clip(); const R = 9 * 2.65, lo = [0, 9 + R]; for (let i = 0; i < 24; i++) { const m = (lo[0] + lo[1]) / 2; if (1 - left(9, R, m) > e.cov) lo[0] = m; else lo[1] = m; } disc(13 - lo[0] * .75, 13 + lo[0] * .66, R, '#4a2219'); g.restore(); } else { disc(10, 10, 2.6, '#a23e22'); disc(15.5, 14.5, 3, '#a23e22'); } return; }
  if (e.kind === 'total') { disc(13, 13, 12, 'rgba(255,255,255,.12)'); disc(13, 13, 10.4, 'rgba(255,255,255,.3)'); disc(13, 13, 8.8, '#fff'); disc(13, 13, 8, '#0a0e1c'); return; }
  disc(13, 13, 9, '#ffc35a'); if (e.kind === 'ring') return disc(13, 13, 7.6, '#0a0e1c'); const lo = [0, 18.2]; for (let i = 0; i < 24; i++) { const m = (lo[0] + lo[1]) / 2; if (1 - left(9, 9.2, m) > e.cov) lo[0] = m; else lo[1] = m; } g.save(); g.beginPath(); g.arc(13, 13, 9.4, 0, 7); g.clip(); disc(13 + lo[0] * .8, 13 - lo[0] * .6, 9.2, '#0a0e1c'); g.restore();
}

const GEAR = { sea: 'Beach', sun: 'Sun', moon: 'Moon' };
/* opts: first (the state a fresh visit opens in), layout, paint(app) (what only this page shows), rows (how many eclipses to list),
   merge(lists) (how the eclipses of the page's beaches make one list), name (the page's test handle) */
export async function open(opts) {
  const q = new URLSearchParams(location.hash.slice(1)), first = { ...opts.first }, num = (k, a, b) => { const v = parseFloat(q.get(k)); return isFinite(v) && v >= a && v <= b ? v : null; };
  const readHash = (into) => { if (num('z', 0, 5) !== null) into.z = num('z', 0, 5); if (num('t', T_MIN / 1000, T_MAX / 1000) !== null) into.t = num('t', T_MIN / 1000, T_MAX / 1000) * 1000; const ids = (q.get('p') || '').split('.'); if (ids.length === into.ids.length && ids.every((k) => PLACES[k])) into.ids = ids; if (GEAR[q.get('look')]) into.look = q.get('look'); return into; };
  readHash(first);
  let app; const shown = {}, strip = $('tape'), sg = strip.getContext('2d'), zoom = $('zoom'), time = $('time'); let sw = 0, sh = 0, hashAt = 0, hashT = 0, listAt = 0, grab = null, rows = [], over = false;

  function size() { const r = strip.getBoundingClientRect(), k = min(devicePixelRatio || 1, 2); sw = r.width; sh = r.height; if (!sw) return; const w = round(sw * k), h = round(sh * k); if (strip.width !== w || strip.height !== h) { strip.width = w; strip.height = h; } sg.setTransform(k, 0, 0, k, 0, 0); }
  function sync(S) {
    if (!app) return; const now = performance.now(), stop = round(S.z);
    if (S.lost || S.failed) { $('oops').hidden = false; if (S.failed) put($('oopsText'), 'Part of the picture could not be loaded. Check the connection and load again.'); }
    if (!zoom.classList.contains('held') || zoom.dataset.page) { const v = S.z.toFixed(3); if (zoom.value !== v) zoom.value = v; } zoom.style.setProperty('--v', S.z / 5 * 100 + '%'); zoom.setAttribute('aria-valuetext', FULL[stop]); put($('zoomV'), FULL[stop]);
    if (shown.stop !== stop) { shown.stop = stop; document.querySelectorAll('.stops button').forEach((b, i) => { if (i === stop) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); }
    const p = PLACES[S.ids[0]]; put($('date'), day(S.t, p)); if ($('clock')) put($('clock'), `${clock(S.t, p)} in ${p.short}`); $('play').setAttribute('aria-pressed', String(S.play)); $('play').setAttribute('aria-label', S.play ? 'Pause' : 'Play');
    const said = `${day(S.t, p)}, ${clock(S.t, p)} in ${p.short}`; if (shown.said !== said) { shown.said = said; time.setAttribute('aria-valuetext', said); }
    tape(sg, sw, sh, S.z, S.t, S.ids);
    const beach = S.z > 4.45; $('looks').hidden = !beach; if (beach) for (const b of $('looks').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.look === S.look));
    $('wait').hidden = !(S.wait || (S.z > 4.3 && !S.ready && !S.failed));
    if (now - listAt > 260 || !S.play) { listAt = now; if (!over) list(S); } opts.paint(app, now); scaleBar(S);
    if (now - hashAt > 700 && !S.busy) writeHash(S); else { clearTimeout(hashT); hashT = setTimeout(() => writeHash(app.S), 800); }
  }
  function writeHash(S) { hashAt = performance.now(); clearTimeout(hashT); const h = `#z=${S.z.toFixed(3)}&t=${round(S.t / 1000)}&p=${S.ids.join('.')}` + (GEAR[S.look] ? `&look=${S.look}` : ''); if (location.hash !== h) try { history.replaceState(history.state, '', h); } catch { /* the browser limits how often */ } }

  // ---- the eclipses coming up: always the same number of rows, so nothing moves ----
  const box = $('events'); for (let i = 0; i < opts.rows; i++) { const b = make('button', 'ev'), c = make('canvas'), dots = make('i'); c.width = c.height = 52; b.type = 'button'; b.append(c, make('span'), dots, make('em')); b.addEventListener('click', () => { if (rows[i]) { over = false; app.goto(rows[i].e); } }); box.append(b); }
  box.addEventListener('pointerdown', () => { over = true; }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { over = false; });
  function list(S) {
    const from = S.t - 5 * H, L = opts.merge(S.ids.map((id) => next(id, from, opts.rows + 2))); rows = L.slice(0, opts.rows);
    [...box.children].forEach((b, i) => { const r = rows[i], key = r ? r.e.t + kindOf(r.e) + r.who.map((w) => w.id + w.same).join() : ''; if (b.dataset.key !== key) { b.dataset.key = key; b.disabled = !r; b.children[0].style.visibility = r ? '' : 'hidden'; if (r) icon(b.children[0], r.e); put(b.children[1], r ? eventText(r.e) : ''); put(b.children[3], r ? day(r.e.t, PLACES[S.ids[0]]) : ''); b.children[2].replaceChildren(...(r && S.ids.length > 1 ? r.who.map((w) => { const u = make('u', w.same ? '' : 'less'); u.style.setProperty('--c', PLACES[w.id].color); u.title = PLACES[w.id].short; return u; }) : [])); if (r && S.ids.length > 1) b.setAttribute('aria-label', `${eventText(r.e)}, ${day(r.e.t, PLACES[S.ids[0]])}, seen from ${r.who.map((w) => PLACES[w.id].short + (w.same ? '' : ' in part')).join(' and ')}`); } b.classList.toggle('on', !!r && S.t > r.e.from - 2 * H && S.t < r.e.to + H); });
  }

  // ---- how big things are in the picture ----
  const NICE = [1, 2, 5]; function scaleBar(S) {
    const v = app.views()[0], el = $('scaleBar'); if (!v || !el) return; const far = S.z > 4.3 ? v.dist : S.z > 3.02 ? max(v.alt, v.dist) : S.z < 1.98 ? v.dist : len(v.cam.pos) - (S.z > 2.98 ? RE : 0), perPx = 2 * far * tan(v.fov * D / 2) / v.h; if (abs(perPx - shown.pp) < perPx * 1e-3) return; shown.pp = perPx; let e = Math.floor(Math.log10(perPx * 90)), n = NICE.filter((k) => k * 10 ** e <= perPx * 90).pop() || 1; const m = n * 10 ** e;
    el.style.width = (m / perPx).toFixed(1) + 'px'; put($('scaleText'), m < 1 ? `${round(m * 100)} cm` : m < 1000 ? `${round(m)} m` : m < 1e9 ? `${(m / 1000).toLocaleString('en-US')} km` : m < 1e12 ? `${(m / 1e9).toLocaleString('en-US')} million km` : `${(m / 1e12).toLocaleString('en-US')} billion km`);
  }

  app = await play({ canvas: $('view'), lines: $('lines'), base: '../sky/data/', stamp: STAMP && '?v=' + STAMP, first, layout: opts.layout, sync });
  const { S } = app;
  STOPS.forEach((s, i) => { const b = make('button', '', s); b.type = 'button'; b.style.left = i / 5 * 100 + '%'; b.addEventListener('click', () => app.zoomTo(i)); $('stops').append(b); const t = make('i'); t.style.left = i / 5 * 100 + '%'; $('zticks').append(t); });
  zoom.addEventListener('input', () => app.setZoom(+zoom.value));
  zoom.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); app.setZoom(S.z + d * .05); });
  $('play').addEventListener('click', () => app.toggle());
  // The strip is dragged under the line that marks now, as a tape would be. The slider in it is for the keyboard, a screen reader and a controller.
  const step = (k) => { S.play = false; app.setTime(S.t + k * spanAt(S.z)); }, tapeBox = strip.parentElement;
  time.addEventListener('input', () => { step((+time.value - 500) / 1000); time.value = 500; });
  time.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 12, PageDown: -12 }[e.key]; if (!d) return; e.preventDefault(); step(d / 160); });
  tapeBox.addEventListener('pointerdown', (e) => { if (e.button) return; grab = { x: e.clientX, id: e.pointerId, went: 0, was: S.play }; S.held = true; tapeBox.setPointerCapture(e.pointerId); tapeBox.classList.add('held'); });
  tapeBox.addEventListener('pointermove', (e) => { if (!grab || e.pointerId !== grab.id) return; const dx = e.clientX - grab.x; grab.x = e.clientX; grab.went += abs(dx); app.setTime(S.t - dx / sw * spanAt(S.z)); });
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) tapeBox.addEventListener(k, (e) => { if (!grab) return; if (k === 'pointerup' && grab.went < 5) { const r = tapeBox.getBoundingClientRect(); app.setTime(S.t + ((e.clientX - r.left) / r.width - .5) * spanAt(S.z)); } grab = null; S.held = false; tapeBox.classList.remove('held'); app.touch(); });
  for (const k in GEAR) { const b = make('button', '', GEAR[k]); b.type = 'button'; b.dataset.look = k; b.addEventListener('click', () => app.lookAt(k)); $('looks').append(b); }
  $('today').addEventListener('click', () => { S.play = false; app.setTime(Date.now()); app.aimHome(); });
  $('reload').addEventListener('click', () => location.reload());
  addEventListener('resize', size); new ResizeObserver(() => { size(); app.touch(); }).observe(strip); size(); document.fonts?.ready.then(() => app.touch());
  addEventListener('hashchange', () => { const n = new URLSearchParams(location.hash.slice(1)); for (const k of ['z', 't', 'p', 'look']) if (n.has(k)) q.set(k, n.get(k)); else q.delete(k); const to = readHash({ z: S.z, t: S.t, ids: [...S.ids], look: S.look }); app.settle(); S.t = to.t; S.look = to.look; to.ids.forEach((id, k) => { S.ids[k] = id; }); app.setZoom(to.z); app.aimHome(); app.settle(); });
  touchSliders({ zoom: { glideTo: app.zoomTo } });
  gamepad({
    look: { label: () => (S.z > 4.5 ? 'Look around' : 'Turn the view'), move: (x, y, dt) => { S.ids.forEach((_, k) => app.pan(k, -x * dt * 420, -y * dt * 420, 800)); } },
    zoom: { label: ['Zoom out', 'Zoom in'], move: (v, dt) => app.setZoom(S.z + v * dt * 1.1) },
    prev: { label: 'Out one stop', press: () => app.zoomTo(max(0, Math.ceil(S.z - .02) - 1)) }, next: { label: 'In one stop', press: () => app.zoomTo(min(5, Math.floor(S.z + .02) + 1)) },
  });
  if (/[?&]res=([\d.]+)/.test(location.search)) app.res(clamp(+RegExp.$1, .1, 1));
  window.__sky = { app, st: S, drawn: app.drawn, get busy() { return app.flying || S.play; }, settle: () => app.settle(), redraw: () => app.now(), reduced };
  sync(S); app.touch(); return app;
}
export { make, ORDER, moonShape };
