// What the two pages share: the clock, the zoom, the camera's aim, fingers on the picture, and drawing no more often than needed.
// Time and zoom never move together: time waits while the zoom moves.
import { stage } from './render.js?v=2ebba8fe';
import { view, lens, ball, project, hidden, homeDir } from './camera.js?v=2ebba8fe';
import { overlay, ballRim, glass, disc } from './overlay.js?v=2ebba8fe';
import { at, frame, look, sunCovered, clamp, mix, smooth, norm, dot, cross, rot, add, mul, len, D, H, DAY, RE, T_MIN, T_MAX } from './astro.js?v=2ebba8fe';
import { PLACES, ORDER } from './places.js?v=2ebba8fe';
import { between, onNews } from './almanac.js?v=2ebba8fe';
import { loaded } from '../loading/loaded.js?v=2ebba8fe';
const { min, max, abs, exp, log, hypot, round, acos, PI } = Math;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPEED = [30 * 24 * H, 15 * 24 * H, 1.5 * 24 * H, 1.5 * H, 20 * 6e4, 40 * 6e4];      // how much time goes by in a second, at each stop
const HOLD = 450, HOME = { az: 0, pitch: -3, fov: 42 };
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10), arc = (a, b) => ((b - a) % 360 + 540) % 360 - 180;
const slerp = (a, b, k) => { const w = acos(clamp(dot(a, b), -1, 1)); if (w < 1e-4) return b; let n = cross(a, b); if (len(n) < 1e-3) n = cross(a, [0, 0, 1]); return norm(rot(a, n, w * k)); };

/* canvas, lines: the picture and the 2D canvas for lines over it. layout(z): where each beach's picture goes, CSS pixels:
   { panes: [{ x, y, w, h, free: { x, y, w, h }, lens: { x, y, w, h } }], globe }. sync(S): called after each drawing. */
export async function play({ canvas, lines, base, stamp, first, layout, sync, moved = () => {} }) {
  const G = await stage(canvas, base, stamp), g2 = lines.getContext('2d');
  const S = { z: 3, t: Date.now(), time: 3.3, play: false, ids: ['cadiz'], look: 'sea', busy: false, ready: false, wait: false, alone: [null, null], ...first };
  const eye = S.ids.map(() => ({ ...HOME, orbit: [0, 0], coast: 24 * D, earthDir: null, free: false }));
  let raf = 0, last = 0, dirty = true, fly = null, movedAt = -1e9, scale = matchMedia('(pointer:coarse)').matches ? .62 : .75, fixed = 0, sharpAt = 0, sharp = false, slow = 0, quick = 0, dpr = 1, W = 1, HT = 1, L = null, views = [], broken = false, ticking = false, maps = false;
  const beaches = (k) => G.beaches[S.ids[k]], touch = () => { dirty = true; if (!raf && !ticking && !broken) { last = 0; raf = requestAnimationFrame(tick); } };
  const load = (id) => { const b = G.beach(id); if (!b.told) { b.told = true; b.loading.then(touch, (e) => { console.error(e); S.failed = true; touch(); }); } return b; };
  const home = (k) => homeDir(PLACES[S.ids[k]], S.t);

  function measure() { W = innerWidth; HT = innerHeight; dpr = min(devicePixelRatio || 1, 2); for (const c of [canvas, lines]) { c.width = round(W * dpr); c.height = round(HT * dpr); } touch(); }

  // ---- where the person looks ----
  // Toward the Sun or Moon the view takes in both it and the ground, and follows only when it nears the edge.
  function aimAt(k, body) {
    const l = look(PLACES[S.ids[k]], S.t, body), h = clamp(l.alt, 0, 90), fov = clamp(h + 21, 31, 76); return { az: l.az, pitch: h < 55 ? h + 7 - max(fov, h + 21) / 2 : h + 7 - fov / 2, fov, alt: l.alt };
  }
  const goal = (k) => { const e = eye[k], p = PLACES[S.ids[k]]; if (e.free) return e.goal; if (S.look !== 'free') S.aim = S.look; const body = S.aim; if (body !== 'sun' && body !== 'moon') return { ...HOME, az: p.face };
    const a = aimAt(k, body), was = e.goal; if (!was || was.body !== body || was.id !== S.ids[k]) return a.alt < -1.5 ? { ...HOME, az: was ? was.az : p.face, body: null } : { ...a, body, id: S.ids[k] }; if (a.alt < -1.5) return was;
    const slack = was.fov * .22, dz = arc(was.az, a.az); return { ...a, az: abs(dz) > slack ? a.az - Math.sign(dz) * slack : was.az, pitch: abs(a.pitch - was.pitch) > 2 ? a.pitch - Math.sign(a.pitch - was.pitch) * 2 : was.pitch, fov: abs(a.fov - was.fov) > 3 ? a.fov - Math.sign(a.fov - was.fov) * 3 : was.fov, body, id: S.ids[k] }; };
  function turnEyes(dt) {      // the eyes swing to where they should look; true while they still move
    let more = false; eye.forEach((e, k) => { e.goal = goal(k); const f = dt === Infinity ? 1 : 1 - exp(-dt * 4.2), da = arc(e.az, e.goal.az); if (abs(da) + abs(e.goal.pitch - e.pitch) + abs(e.goal.fov - e.fov) > .02) more = true; e.az += da * f; e.pitch += (e.goal.pitch - e.pitch) * f; e.fov += (e.goal.fov - e.fov) * f; if (dt === Infinity || !more) { e.az = e.goal.az; e.pitch = e.goal.pitch; e.fov = e.goal.fov; } }); return more;
  }

  // ---- how fast time goes ----
  // By zoom, and slower while an eclipse can be seen: a few minutes a second while the Moon slides over, and seconds when all is covered.
  function rate() {
    const i = min(4, Math.floor(S.z)), base_ = exp(mix(log(SPEED[i]), log(SPEED[i + 1]), S.z - i)); let r = base_; if (S.z < 1.55) return r; const t = S.t, near = S.z > 2.55;
    for (const id of S.ids) for (const e of between(id, t - 4 * H, t + DAY, .02)) {
      const far = max(e.from - t, t - e.to, 0), deep = e.kind === 'part' ? 1e12 : max(e.deepFrom - t, t - e.deepTo, 0), long = e.deepTo - e.deepFrom;
      if (!near) { r = min(r, .9 * H + far * 1.1); continue; }
      const calm = e.body === 'sun' ? 2.6 * 6e4 : 4.5 * 6e4; r = min(r, calm + far * 1.1, (e.body === 'sun' ? 15e3 : max(4e5, long / 14)) + deep * .75);
    }
    return r;
  }

  // ---- the zoom ----
  const zoomOf = (k) => S.alone[k] ?? S.z;      // one of two beaches may be on its way to another by itself
  function put(z, only = -1) {
    z = clamp(z, 0, 5); const was = only < 0 ? S.z : zoomOf(only); if (only < 0) S.z = z; else S.alone[only] = z; movedAt = performance.now(); if (z > 3.2 && only < 0) S.ids.forEach(load);
    eye.forEach((e, k) => { if (only >= 0 && k !== only) return; if (!e.earthDir || (z < 2.4 && was < 2.4)) e.earthDir = home(k); else if (z > was && z > 2.4) e.earthDir = slerp(e.earthDir, home(k), min(1, (z - was) * 3.2)); if (z > was && z > 2.6 || z > 3.4) e.orbit = e.orbit.map((x) => x * (1 - min(1, abs(z - was) * 3.2))); if (z < 4.3) e.free = false; }); if (S.z < 4.3 && S.look === 'free') S.look = S.aim || 'sea';
    moved(S); touch();
  }
  const setZoom = (z) => { if (fly && fly.swap) finish(); fly = null; put(z); };
  function zoomTo(z) { if (fly && fly.swap) finish(); if (reduced) { fly = null; return put(z); } fly = { from: S.z, to: clamp(z, 0, 5), at: 0, long: .75 + .55 * min(4, abs(z - S.z)) }; touch(); }
  function finish() { const f = fly; if (!f || !f.swap) return; fly = null; S.next = null; S.wait = false; S.alone[f.k] = null; S.ids[f.k] = f.swap; eye[f.k].earthDir = home(f.k); eye[f.k].goal = null; eye[f.k].free = false; if (eye.length < 2) put(f.back); turnEyes(Infinity); }
  // To another beach: up until the whole Earth is in view, around it, and down again. Nothing is swapped in sight.
  function pick(k, id) {
    if (S.ids[k] === id && !fly) return; load(id); if (fly && fly.swap) finish(); if (S.ids[k] === id) return touch(); const top = min(S.z, 3);
    if (reduced || (eye.length > 1 && S.z < 2.2)) { S.ids[k] = id; eye[k].earthDir = homeDir(PLACES[id], S.t); eye[k].free = false; eye[k].goal = null; turnEyes(Infinity); return touch(); }
    fly = { swap: id, k, from: S.z, top, back: S.z, at: 0, up: S.z > 3.02 ? .5 + .45 * (S.z - 3) : 0, over: S.z < 2.2 ? .01 : 1.1, dirA: null }; S.next = id; S.flying = k; touch();
  }
  function flight(dt) {
    const f = fly; f.at += dt;
    if (!f.swap) { const x = clamp(f.at / f.long, 0, 1); put(mix(f.from, f.to, ease(x))); if (x === 1) fly = null; return; }
    const e = eye[f.k], only = eye.length > 1 ? f.k : -1, A = f.up, B = f.up + f.over, dn = f.up * 1.1;
    if (f.at < A) { const w = e.earthDir; put(mix(f.from, f.top, ease(f.at / A)), only); e.earthDir = w || home(f.k); return; }
    if (!f.dirA) { put(f.top, only); f.dirA = e.earthDir || home(f.k); S.ids[f.k] = f.swap; S.next = null; e.free = false; e.goal = null; sync(S); }
    if (f.at < B) { movedAt = performance.now(); e.earthDir = slerp(f.dirA, homeDir(PLACES[f.swap], S.t), ease((f.at - A) / f.over)); e.orbit = e.orbit.map((x) => x * .9); return touch(); }
    if (f.back > 3.02) { const b = G.beaches[f.swap]; if (!b.ready && !S.failed) { S.wait = true; f.at = B; movedAt = performance.now(); return; } S.wait = false; if (!f.down) { f.down = true; turnEyes(Infinity); } const x = clamp((f.at - B) / dn, 0, 1); put(mix(f.top, f.back, ease(x)), only); if (x === 1) { fly = null; S.alone[f.k] = null; } } else { S.alone[f.k] = null; e.earthDir = homeDir(PLACES[f.swap], S.t); fly = null; touch(); }
  }

  // ---- the frame ----
  function tick(now) {
    raf = 0; ticking = true; const gap = last ? now - last : 0, dt = min(.1, gap / 1000); last = now; let busy = false;
    if (fly) { flight(dt); busy = true; }
    const still = fly || now - movedAt < HOLD || S.wait;
    if (S.play && !still && !S.held) { const t = S.t + min(rate() * dt, 6 * 864e5 * dt * 10); S.t = clamp(t, T_MIN, T_MAX); if (S.t >= T_MAX) S.play = false; S.time += dt; busy = true; }
    if (S.play && still) busy = true;
    if (S.z > 4.2 && !(fly && fly.swap && !fly.down && eye.length < 2)) { if (turnEyes(reduced ? Infinity : dt || .016)) busy = true; }
    S.busy = busy; if (S.z > 3.2 && S.ids.some((id) => !G.beaches[id] || !G.beaches[id].ready)) S.ids.forEach(load);
    if (busy) { sharp = false; sharpAt = now + 170; if (gap > 0 && gap < 400 && !fixed) { if (gap > 24) { slow++; quick = 0; } else if (gap < 18.5) { quick++; slow = max(0, slow - .34); } if (slow > 7 && scale > .34) { scale = max(.34, scale * .84); slow = 0; quick = 0; } if (quick > 150 && scale < 1) { scale = min(1, scale * 1.12); quick = 0; } } }
    if (busy || dirty) { dirty = false; draw(busy); sync(S); if (S.ready && (maps || S.z > 4.3) && !S.failed) loaded(G.gl); }      // from a beach the whole Earth is not in view, so its pictures may come later
    ticking = false; if (broken) return; if (busy || dirty) raf = requestAnimationFrame(tick); else if (!sharp) { if (now >= sharpAt) { sharp = true; draw(false); } else raf = requestAnimationFrame(tick); }
  }
  // Which body the round picture magnifies: the one looked at, or else the Sun during an eclipse and the Moon the rest of the time.
  function lensBody(k) { const p = PLACES[S.ids[k]]; if ((S.look === 'sun' || S.look === 'moon') && S.z > 4.3) return S.look; return sunCovered(p, S.t) > 0 && look(p, S.t, 'sun').alt > -.5 ? 'sun' : 'moon'; }
  function draw(busy) {
    if (broken) return; L = layout(S.z); const s = fixed || (busy ? scale : 1); views = []; const round_ = [];
    L.panes.forEach((b, k) => { const e = eye[k], v = view({ z: zoomOf(k), id: S.ids[k], t: S.t, time: S.time, az: e.az, pitch: e.pitch, fov: e.fov, orbit: e.orbit, earthDir: e.earthDir || home(k), coast: e.coast }, b, G.beaches[S.ids[k]]); v.pane = k; views.push(v); });
    L.panes.forEach((b, k) => { S.lens = S.lens || []; S.lens[k] = null; const z = zoomOf(k); if (!b.lens || z < 1.6) return; const body = lensBody(k), l = look(PLACES[S.ids[k]], S.t, body); if (z > 4.45 && l.alt < -.8) return; const q = smooth(1.6, 1.95, z), box = { x: b.x + b.lens.x + b.lens.w * (1 - q) / 2, y: b.y + b.lens.y + b.lens.h * (1 - q) / 2, w: b.lens.w * q, h: b.lens.h * q }; if (box.w < 8) return; const v = lens(S.ids[k], S.t, body, box); round_.push(v); S.lens[k] = { body, box, v }; });
    // Earth, bigger than life, from the first ring of the zoom until it can be seen for itself
    const v0 = views[0], E = disc(v0, [0, 0, 0], RE), big = smooth(.35, .85, S.z) * (1 - smooth(1.4, 1.8, S.z)); S.ball = null;
    if (E && big > .02) for (const v of views.filter((v, i) => !i || L.panes[i].x !== L.panes[0].x || L.panes[i].y !== L.panes[0].y)) { const c = disc(v, [0, 0, 0], RE), r = max(3, (L.small ? 30 : 38) * big); if (!c || c.x < v.x - r || c.x > v.x + v.w + r || c.y < v.y - r || c.y > v.y + v.h + r) continue; const d = norm(v.cam.pos), b = ball(S.t, d, v.cam.up, { x: c.x - r, y: c.y - r, w: 2 * r, h: 2 * r }); b.within = v; round_.push(b); S.ball = b; }
    let globe = null; if (L.globe) { const f = S.ids.map((id) => frame(PLACES[id], S.t).u); let d = add(add(f[0], f[1] || f[0]), mul(norm(at(S.t).sun), .3)); if (len(d) < .3) d = add(cross(f[0], [0, 0, 1]), mul(f[0], .1)); S.globeDir = S.globeDir && !L.reset ? slerp(S.globeDir, norm(d), busy ? .12 : 1) : norm(d); globe = ball(S.t, S.globeDir, at(S.t).earth[2], L.globe); round_.push(globe); }
    G.draw([...views, ...round_.filter((v) => !v.within || inside(v, v.within))], s);
    g2.setTransform(dpr, 0, 0, dpr, 0, 0); g2.clearRect(0, 0, W, HT);
    views.forEach((v, k) => { overlay(g2, v, zoomOf(k), S.ids[k], S.ids); }); for (const v of round_) if (v.within && inside(v, v.within)) ballRim(g2, v, S.t, big);
    views.forEach((v, k) => { const q = S.lens[k]; if (!q) return; const c = PLACES[S.ids[k]].color; if (zoomOf(k) > 4.45) glass(g2, v, q.body, q.box, c); else { g2.beginPath(); g2.arc(q.box.x + q.box.w / 2, q.box.y + q.box.h / 2, q.box.w / 2, 0, 2 * PI); g2.strokeStyle = c; g2.lineWidth = 2.4; g2.stroke(); } });
    if (globe) { ballRim(g2, globe, S.t, 1, 'rgba(234,240,255,.35)'); S.ids.forEach((id) => { const p = mul(frame(PLACES[id], S.t).u, RE); if (hidden(globe, p)) return; const q = project(globe, p); if (!q) return; g2.beginPath(); g2.arc(q.x, q.y, 6, 0, 2 * PI); g2.lineWidth = 4.6; g2.strokeStyle = 'rgba(3,6,16,.6)'; g2.stroke(); g2.lineWidth = 2.4; g2.strokeStyle = PLACES[id].color; g2.stroke(); }); }
    S.views = views; drawn.z = S.z; drawn.t = S.t; drawn.scale = s; drawn.n++; S.ready = S.z < 3.2 || S.ids.every((id) => G.beaches[id] && G.beaches[id].ready);
  }
  const inside = (b, v) => b.x > v.x - 1 && b.y > v.y - 1 && b.x + b.w < v.x + v.w + 1 && b.y + b.h < v.y + v.h + 1;
  const drawn = { z: -1, t: -1, scale: 1, n: 0 };

  // ---- time ----
  function setTime(t) { S.t = clamp(t, T_MIN, T_MAX); touch(); }
  function goto(e) {      // to an eclipse: a little before it, looking the right way, and then time runs (with reduced motion, right to the middle of it)
    if (fly && fly.swap) finish(); fly = null; const lead = e.kind === 'part' ? .72 : .8; S.t = reduced ? e.t : e.t - (e.t - e.from) * lead; if (S.z > 4.3) { S.look = e.body; eye.forEach((q) => { q.free = false; q.goal = null; }); } eye.forEach((q, k) => { q.earthDir = home(k); q.orbit = [0, 0]; }); if (S.z > 4.3) turnEyes(Infinity); S.play = !reduced; touch();
  }
  // Look at the sea, the Sun or the Moon. If it is down, time goes on until it is well up.
  function lookAt(what) {
    S.look = what; eye.forEach((q) => { q.free = false; if (q.goal) q.goal = { ...q.goal, body: null }; }); if (what !== 'sea') { const up = () => S.ids.some((id) => look(PLACES[id], S.t, what).alt > 1); if (!up()) { let t = S.t; for (let i = 0; i < 200; i++) { t += 6e5; if (S.ids.some((id) => look(PLACES[id], t, what).alt > 9)) break; } S.t = clamp(t, T_MIN, T_MAX); } } touch();
  }

  // ---- fingers and mouse on the picture ----
  const on = new Map(); let span = 0, travelled = 0, start = null;
  const paneAt = (x, y) => max(0, L ? L.panes.findIndex((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) : 0);
  function pan(k, dx, dy, px) {      // dx, dy: how far, in pixels of a picture px high
    const all = S.z < 2.2 ? eye : [eye[k]]; for (const e of all) { if (S.z > 4.5) { e.free = true; const q = e.fov / (px * .55); e.goal = { az: e.az - dx * q, pitch: clamp(e.pitch + dy * q, -28, 80), fov: e.fov, body: null }; e.az = e.goal.az; e.pitch = e.goal.pitch; e.fov = e.goal.fov; if (S.look !== 'free') { S.look = 'free'; } } else if (S.z > 3.5) e.coast -= dx / px * 2.4; else e.orbit = [e.orbit[0] - dx / px * 3, clamp(e.orbit[1] + dy / px * 3, -1.5, 1.5)]; } touch();
  }
  const spanOf = () => { const [a, b] = [...on.values()]; return hypot(a[0] - b[0], a[1] - b[1]); };
  canvas.addEventListener('pointerdown', (e) => { if (e.button) return; on.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ } if (on.size === 1) { travelled = 0; start = paneAt(e.clientX, e.clientY); } span = on.size === 2 ? spanOf() : 0; if (on.size > 1) travelled = 99; });
  canvas.addEventListener('pointermove', (e) => { const was = on.get(e.pointerId); if (!was) return; const dx = e.clientX - was[0], dy = e.clientY - was[1]; on.set(e.pointerId, [e.clientX, e.clientY]); if (window.visualViewport && visualViewport.scale > 1.01) return; if (on.size === 2) { const s = spanOf(); if (span > 0 && s > 0) setZoom(S.z + log(s / span) * .85); span = s; } else if (on.size === 1) { travelled += abs(dx) + abs(dy); if (travelled > 6 && !(fly && fly.swap)) { pan(start, dx, dy, L.panes[start].h); } } });
  const up = (e) => { if (!on.delete(e.pointerId)) return; span = 0; if (e.type === 'pointerup' && travelled <= 6 && S.z > 2.5 && S.z < 3.9 && !fly) { const v = views[start]; let best = null; for (const id of ORDER) { const p = mul(frame(PLACES[id], S.t).u, RE); if (hidden(v, p)) continue; const q = project(v, p), d = q ? hypot(q.x - e.clientX, q.y - e.clientY) : 1e9; if (d < 26 && (!best || d < best[1])) best = [id, d]; } if (best && !S.ids.includes(best[0])) { pick(start, best[0]); sync(S); } } };
  for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(S.z - e.deltaY * (e.deltaMode ? .03 : .0012)); }, { passive: false });
  if (window.visualViewport) { const f = () => canvas.classList.toggle('pagezoom', visualViewport.scale > 1.01); visualViewport.addEventListener('resize', f); f(); }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); broken = true; S.lost = true; sync(S); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  addEventListener('resize', measure); document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) touch(); }); onNews(touch);
  G.first.then(() => { maps = true; touch(); }, (e) => { console.error(e); S.failed = true; touch(); });
  eye.forEach((e, k) => { e.earthDir = home(k); }); if (S.z > 3.2) S.ids.forEach(load); turnEyes(Infinity); measure();

  return { S, eye, G, drawn, touch, setZoom, zoomTo, pick, setTime, goto, lookAt, pan, rate, toggle() { S.play = !S.play; if (S.play && S.t >= T_MAX) S.play = false; touch(); }, swap() { finish(); S.ids.reverse(); eye.reverse(); touch(); }, aimHome() { eye.forEach((e, k) => { e.earthDir = home(k); }); touch(); }, views: () => views, get flying() { return !!fly; }, res(k) { fixed = k; touch(); },
    now() { if (raf) cancelAnimationFrame(raf); raf = 0; draw(false); sync(S); const px = new Uint8Array(4); G.gl.readPixels(0, 0, 1, 1, G.gl.RGBA, G.gl.UNSIGNED_BYTE, px); }, settle() { if (fly) { if (fly.swap) finish(); else { const to = fly.to; fly = null; put(to); } } turnEyes(Infinity); this.now(); } };
}
