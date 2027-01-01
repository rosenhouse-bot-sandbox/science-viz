// Opens the two Sun, Earth and Moon pages (the long zoom and the two beaches) at a desktop and a phone size, the phone with reduced motion, then:
//  - checks that time stands still until Play is pressed, runs after it, and never moves in a frame in which the zoom moves;
//  - sweeps the zoom end to end in small steps, comparing each picture with the one before: a step that changes the picture far more than
//    the steps either side of it is a jump;
//  - steps time through a day at the beach and through a total eclipse, comparing pictures in the same way;
//  - presses every stop, beach, eclipse, thing to look at and button, drags the strip of time and the picture, and taps a beach on the globe;
//  - checks that no control moves or changes size on the way, that nothing is wider than the screen, and that no text holds a broken number.
// Fails on any of these, a blank picture or a console error.
//
//   node tests/sky/page.mjs                         # needs Node 22 and Playwright, installed outside the repository; about 8 minutes without a graphics card
//   node tests/sky/page.mjs one desktop zoom        # one page (one, two), one size (desktop, phone), some parts (play, zoom, time, beaches, press); a few of these can run at the same time
//   node tests/sky/page.mjs --quick                 # desktop only, coarser steps
import { staleStamp } from '../stamp.mjs';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';
{ const e = staleStamp('sky'); if (e) { console.error(e); process.exit(1); } }
const args = process.argv.slice(2), quick = args.includes('--quick'), has = (list) => { const some = list.filter((k) => args.includes(k)); return some.length ? some : list; };
const { base, close } = await serve({ at: 'sky/' }), browser = await findChromium().launch({ args: SOFT_GL });
let fails = 0; const said = []; const fail = (s) => { fails++; console.log('FAIL ' + s); };
const SNAP = () => { const s = window.__snap || (window.__snap = document.createElement('canvas')); s.width = 80; s.height = 50; const x = s.getContext('2d', { willReadFrequently: true }); window.__sky.redraw(); for (const id of ['view', 'lines']) x.drawImage(document.getElementById(id), 0, 0, 80, 50); return Array.from(x.getImageData(0, 0, 80, 50).data); };
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
const spread = (a) => { let lo = 765, hi = 0; for (let i = 0; i < a.length; i += 4) { const v = a[i] + a[i + 1] + a[i + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
const SIZES = { desktop: [1280, 800, 'no-preference'], phone: [390, 844, 'reduce'] };
const PAGE = { one: ['', 'p=cadiz'], two: ['beaches.html', 'p=cadiz.sydney'] };

const PARTS = ['play', 'zoom', 'time', 'beaches', 'press'];
async function run(which, size, parts) {
  const [width, height, motion] = SIZES[size], [file, p] = PAGE[which], name = `${which}, ${size}`, t0 = Date.UTC(2027, 7, 2, 8, 0) / 1000;
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 600 });
  page.on('console', (m) => { if (m.type() === 'error') fail(`${name}: console: ${m.text()}`); }); page.on('pageerror', (e) => fail(`${name}: ${e.stack.split('\n').slice(0, 3).join(' ')}`));
  await page.goto(`${base}${file}?res=${size === 'desktop' ? .22 : .28}#z=5&t=${t0}&${p}&look=sea`); await opened(page); await page.waitForFunction(() => window.__sky && (window.__sky.st.ready || window.__sky.st.failed), null, { timeout: 90000 });
  if (!(await page.$eval('#oops', (e) => e.hidden))) { fail(`${name}: the picture could not start`); return page.close(); }
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))), st = () => page.evaluate(() => { const { z, t, play, ids, look } = window.__sky.st; return { z, t, play, ids: [...ids], look, flying: window.__sky.app.flying }; });
  const settle = async () => { await page.evaluate(() => window.__sky.settle()); await frame(); }, till = (f, arg = null, ms = 40000) => page.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
  const IDS = which === 'one' ? ['zoom', 'play', 'tape', 'date', 'capTitle', 'n0k', 'n0v', 'n1v', 'n2v', 'today', 'events'] : ['zoom', 'play', 'tape', 'date', 'capA', 'today', 'events', 'pickA', 'pickB', 'levelA', 'levelB'];
  const boxes = () => page.evaluate((ids) => { const panel = document.getElementById('panel'), side = document.querySelector('.side'); return ids.map((id) => { const el = document.getElementById(id), top = (panel.contains(el) ? panel.scrollTop : 0) + (side && side.contains(el) ? side.scrollTop : 0), r = el.getBoundingClientRect(), text = /^(date|cap|n\d|level)/.test(id); return [id, Math.round(r.x), Math.round(r.y + top), ...(text ? [] : [Math.round(r.width), Math.round(r.height)])].join(' '); }); }, IDS);
  const same = async (b0, when) => { const b1 = await boxes(), d = b0.map((b, i) => (b === b1[i] ? '' : `${b} -> ${b1[i]}`)).filter(Boolean); if (d.length) fail(`${name}: a control moved ${when}: ${d.join('; ')}`); };
  const tidy = async (when) => { const w = await page.evaluate(() => { const p = document.getElementById('panel'); return { page: document.documentElement.scrollWidth, a: p.scrollWidth, b: p.clientWidth, bad: /NaN|undefined|null|Infinity/.test(document.body.innerText) }; }); if (w.page > width || w.a > w.b + 1) fail(`${name}: something is wider than the screen ${when} (${w.page}, ${w.a} in ${w.b})`); if (w.bad) fail(`${name}: a broken number in the text ${when}`); };
  // A step much larger than those beside it is taken again in ten: a fast move spreads over them, and a jump stays in one.
  const jumps = async (ds, what, go) => { for (let k = 0; k < ds.length; k++) { const near = ds.filter((_, j) => j !== k && Math.abs(j - k) <= 3).sort((a, b) => a - b), med = near[near.length >> 1] ?? 0; if (ds[k] <= Math.max(7, 2.5 * med)) continue; let prev = null, top = 0; for (let i = 0; i <= 10; i++) { await go(k + i / 10); const s = await page.evaluate(SNAP); if (prev) top = Math.max(top, diff(prev, s)); prev = s; } if (top > Math.max(5, .5 * ds[k])) fail(`${name}: a jump ${what(k)} (${top.toFixed(1)} of ${ds[k].toFixed(1)} in one tenth of the step)`); } };

  const b0 = await boxes();
  if (parts.includes('play')) { // time waits for Play, and never moves with the zoom
    const a = await st(); await page.waitForTimeout(400); const b = await st(); if (a.play || b.t !== a.t) fail(`${name}: time ran by itself`); await page.click('#play'); if (!(await till((t) => window.__sky.st.t > t, b.t + 3e5))) fail(`${name}: Play does not run time`); await same(b0, 'while time ran');
    await page.evaluate(() => { const S = window.__sky.st; window.__both = 0; let z = S.z, t = S.t, n = 0; const f = () => { if (S.z !== z && S.t !== t) window.__both++; z = S.z; t = S.t; if (n++ < 9000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await page.click('#stops button:nth-child(4)'); if (!(await till(() => Math.abs(window.__sky.st.z - 3) < 1e-6))) fail(`${name}: the Earth stop does not take the zoom to Earth`); const t1 = (await st()).t; if (!(await till((t) => window.__sky.st.t > t, t1))) fail(`${name}: time does not go on after a zoom`); const both = await page.evaluate(() => window.__both); if (both) fail(`${name}: the zoom and the time moved in the same frame ${both} times`); await page.click('#play'); if ((await st()).play) fail(`${name}: Play does not pause`);
  }
  const dstep = quick ? .1 : .05;
  if (parts.includes('zoom')) for (const [when, t] of quick ? [['by day', t0]] : [['by day', t0], ['in the total eclipse', Date.UTC(2027, 7, 2, 8, 46, 40) / 1000]]) { // the zoom, end to end
    await page.evaluate((t) => window.__sky.app.setTime(t * 1000), t); const ds = []; let prev = null; const Z = Array.from({ length: Math.round(5 / dstep) + 1 }, (_, i) => +(5 - i * dstep).toFixed(3)); let slowest = 0;
    const go = (z) => page.$eval('#zoom', (el, z) => { el.value = z; el.dispatchEvent(new Event('input', { bubbles: true })); }, z);
    for (const z of Z) { await go(z); const s = await page.evaluate(SNAP); if (prev) ds.push(diff(prev, s)); prev = s; if (Number.isInteger(z)) { await frame(); await same(b0, `at stop ${z} ${when}`); await tidy(`at stop ${z}`); if (spread(s) < 60) fail(`${name}: the picture is blank at stop ${z} ${when}`); } slowest++; }
    await jumps(ds, (k) => `zooming ${when}, between ${Z[k]} and ${Z[k + 1]}`, (x) => go(5 - x * dstep)); said.push(`${name}: ${slowest} zoom steps ${when}, largest change ${Math.max(...ds).toFixed(1)}`);
  }
  await page.click('#stops button:nth-child(6)'); await settle();
  if (parts.includes('time')) for (const [what, t, step, n] of [['a day', t0 + 42 * 3600, 1200, quick ? 18 : 72], ['a total eclipse', Date.UTC(2027, 7, 2, 8, 44) / 1000, 6, quick ? 20 : 40]]) { // time, step by step
    const ds = [], go = (i) => page.evaluate((t) => { window.__sky.app.setTime(t * 1000); window.__sky.settle(); }, t + i * step * (quick && step > 60 ? 4 : 1)); let prev = null; for (let i = 0; i <= n; i++) { await go(i); const s = await page.evaluate(SNAP); if (prev) ds.push(diff(prev, s)); prev = s; } await jumps(ds, (k) => `in ${what}, after ${((k + 1) * step / 60).toFixed(1)} min`, go); await same(b0, `through ${what}`); await tidy(`in ${what}`);
  }
  // every beach
  await page.evaluate((t) => window.__sky.app.setTime(t * 1000), t0); await settle();
  const all = await page.evaluate(async () => (await import(document.getElementById('pageScript').href.replace(/(main|beaches)\.js.*/, 'places.js'))).ORDER);
  if (parts.includes('beaches')) for (const id of all) { if (which === 'one') await page.click(`.chip:nth-child(${all.indexOf(id) + 1})`); else await page.selectOption('#pickA', id); await till((id) => window.__sky.app.flying || window.__sky.st.ids[0] === id, id, 5000); if (!(await till((id) => !window.__sky.app.flying && window.__sky.st.ids[0] === id && window.__sky.st.ready, id, 60000))) { fail(`${name}: the view does not get to ${id}`); await settle(); } const s = await page.evaluate(SNAP), q = await st(); if (spread(s) < 60) fail(`${name}: the picture is blank at ${id}`); if (Math.abs(q.z - 5) > 1e-6) fail(`${name}: the flight to ${id} ends at zoom ${q.z}`); await same(b0, `at ${id}`); await tidy(`at ${id}`); }
  if (which === 'two' && parts.includes('beaches')) { await page.selectOption('#pickA', 'eastport'); await settle(); await page.selectOption('#pickB', 'eastport'); await settle(); const q = await st(); if (q.ids[1] !== 'eastport' || q.ids[0] === 'eastport') fail(`${name}: choosing the other half's beach does not trade the two (${q.ids})`); }
  // what to look at, the eclipses, and the button for now
  if (!parts.includes('press')) return page.close();
  for (const k of ['sun', 'moon', 'sea']) { await page.click(`#looks button[data-look="${k}"]`); await settle(); const q = await st(); if (q.look !== k) fail(`${name}: ${k} is not looked at`); if (k !== 'sea') { const alt = await page.evaluate(() => Math.max(...window.__sky.st.lens.map((q) => (q ? 1 : 0)))); if (!alt) fail(`${name}: the ${k} is down after pressing its button`); } await same(b0, `looking at ${k}`); }
  await till(() => [...document.querySelectorAll('.ev')].every((b) => !b.disabled), null, 20000); const n = await page.$$eval('.ev', (l) => l.length);
  for (let i = 0; i < n; i++) { const was = (await st()).t; await page.$eval(`.ev:nth-child(${i + 1})`, (b) => b.scrollIntoView({ block: 'nearest' })); await page.click(`.ev:nth-child(${i + 1})`); await frame(); const q = await st(); if (q.t === was) fail(`${name}: eclipse ${i + 1} does nothing`); if (motion !== 'reduce' && !q.play) fail(`${name}: eclipse ${i + 1} does not run`); await page.evaluate(() => { window.__sky.st.play = false; }); await settle(); await same(b0, `at eclipse ${i + 1}`); await tidy(`at eclipse ${i + 1}`); await till(() => [...document.querySelectorAll('.ev')].every((b) => !b.disabled), null, 20000); }
  await page.click('#today'); await frame(); if (Math.abs((await st()).t - Date.now()) > 6e4) fail(`${name}: Now is not now`);
  // the strip of time and the picture under a finger or mouse
  await page.$eval('#panel', (p) => { p.scrollTop = 0; });
  { const r = await page.$eval('#tape', (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), t = (await st()).t; await page.mouse.move(r[0] + r[2] * .8, r[1] + r[3] / 2); await page.mouse.down(); await page.mouse.move(r[0] + r[2] * .6, r[1] + r[3] / 2, { steps: 4 }); await page.mouse.move(r[0] + r[2] * .3, r[1] + r[3] / 2, { steps: 4 }); await page.mouse.up(); await frame(); if (!((await st()).t > t + 36e5)) fail(`${name}: dragging the strip to the left does not take time on`); }
  { const v = await page.evaluate(() => { const p = document.getElementById('panel').getBoundingClientRect(), side = p.width < innerWidth * .7; return [side ? (p.right + innerWidth) / 2 : innerWidth * .4, side ? innerHeight / 2 : p.top * .36, window.__sky.app.eye[0].az]; }); await page.mouse.move(v[0], v[1]); await page.mouse.down(); await page.mouse.move(v[0] - 90, v[1] + 10, { steps: 5 }); await page.mouse.up(); await frame(); const az = await page.evaluate(() => window.__sky.app.eye[0].az); if (Math.abs(az - v[2]) < 2) fail(`${name}: dragging the picture does not turn the view`); }
  if (which === 'one') { await page.click('.chip:nth-child(1)'); await settle(); await page.evaluate((t) => { window.__sky.app.setTime(t * 1000); window.__sky.app.setZoom(3); window.__sky.settle(); }, t0); const at = await page.evaluate(async () => { const src = document.querySelector('script[src*="js/sky/"]').src, u = (f) => src.replace(/main\.js.*/, f), m = window.__sky, v = m.app.views()[0]; const [{ project, hidden }, { frame }, { PLACES }] = await Promise.all([import(u('camera.js')), import(u('astro.js')), import(u('places.js'))]); for (const id of ['coruna', 'cadiz', 'tahiti']) { if (m.st.ids.includes(id)) continue; const p = frame(PLACES[id], m.st.t).u.map((x) => x * 6378137); if (hidden(v, p)) continue; const q = project(v, p); return [id, q.x, q.y]; } return null; }); if (at) { await page.mouse.click(at[1], at[2]); if (!(await till((id) => window.__sky.st.ids[0] === id, at[0], 15000))) fail(`${name}: a tap on ${at[0]} on the globe does not choose it`); } else fail(`${name}: no other beach on this side of the globe`); }
  await page.close();
}
await Promise.all(has(['one', 'two']).flatMap((w) => (quick ? ['desktop'] : has(['desktop', 'phone'])).map((s) => run(w, s, has(PARTS)).catch((e) => fail(`${w}, ${s}: ${String(e.message).split('\n')[0]}`)))));
await browser.close(); close(); console.log(said.join('\n')); console.log(fails ? `${fails} failures` : 'Sun, Earth and Moon pages: all checks passed'); process.exit(fails ? 1 : 0);
