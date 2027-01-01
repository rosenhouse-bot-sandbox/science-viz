// Plays every challenge of the Optics workshop through a real browser, once with a mouse at a
// desktop size and once with a finger at a phone size, and fails if a challenge cannot be won, if
// a knob does not follow the pointer, if a control is off the screen when a challenge opens, if
// Submit shows at the wrong time, or if the page logs an error. A last pass opens every challenge
// on a short phone screen and checks the controls again.
//
//   node tests/optics/run.mjs            # needs Node 22 and Playwright, installed outside the repository
//   node tests/optics/run.mjs desktop    # one pass only: desktop, phone or short
//
// Screenshots of each challenge, before and after, go to tests/optics/out/ (not committed).

import fs from 'node:fs';
import path from 'node:path';
import { findChromium, opened, serve } from '../lib/serve.mjs';
import { PLAYS } from './plays.mjs';      // a known solution of each challenge

const here = import.meta.dirname, out = path.join(here, 'out');

const { server, origin: base } = await serve();
fs.mkdirSync(out, { recursive: true });

// When a challenge opens, every control must be on the screen and inside the visible part of the panel.
const landing = (page) => page.evaluate(() => {
  const p = document.getElementById('panel').getBoundingClientRect();
  return [...document.querySelectorAll('#controls input, #controls button, .meter')].every((e) => { const r = e.getBoundingClientRect(); return r.top >= p.top - 1 && r.bottom <= Math.min(innerHeight, p.bottom) + 1; });
});

const only = process.argv[2], wanted = (name) => !only || only === name;
const fails = [];
const check = (ok, msg) => { if (!ok) { fails.push(msg); console.log('  FAIL ' + msg); } };

const browser = await findChromium().launch();
for (const [name, viewport, touch] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 844 }, true]].filter(([name]) => wanted(name))) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const cdp = touch ? await ctx.newCDPSession(page) : null;
  const point = async (type, x, y) => {
    if (!touch) { if (type === 'down') { await page.mouse.move(x, y); await page.mouse.down(); } else if (type === 'move') await page.mouse.move(x, y); else await page.mouse.up(); return; }
    await cdp.send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y }] });
  };
  const val = (id) => page.evaluate((k) => window.__optics.S.p[k], id);

  for (const [id, play] of Object.entries(PLAYS)) {
    console.log(`${name}: ${id}`);
    // The challenges are played in order: each one is locked until those before it are solved.
    await page.goto(`${base}/optics/#l=${id}`);
    await page.reload(); await opened(page);
    await page.waitForFunction(() => window.__optics && window.__optics.S.out);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(out, `${name}-${id}-start.png`) });
    check((await page.evaluate(() => window.__optics.LEVELS[window.__optics.S.i].id)) === id, `${name}/${id}: did not open although every challenge before it is solved`);
    const ahead = await page.evaluate(() => {
      const o = window.__optics, i = o.S.i, btns = [...document.querySelectorAll('#levels button')];
      if (i === o.LEVELS.length - 1) return true;
      btns[i + 1].click(); document.getElementById('next').click(); location.hash = 'l=' + o.LEVELS[i + 1].id;
      return new Promise((r) => setTimeout(() => r(o.S.i === i && btns[i + 1].getAttribute('aria-disabled') === 'true' && document.getElementById('next').getAttribute('aria-disabled') === 'true'), 60));
    });
    check(ahead, `${name}/${id}: the next challenge can be reached before this one is solved`);
    await page.evaluate((h) => { history.replaceState(null, '', '#l=' + h); }, id);
    check(!(await page.evaluate(() => window.__optics.S.out.score.solved)), `${name}/${id}: already solved at the start`);
    check(await page.evaluate(() => document.getElementById('submit').hidden), `${name}/${id}: Submit shows before the goal is met`);
    check(await landing(page), `${name}/${id}: a control is cut off or hidden when the challenge opens`);
    // the bench must sit clear of the panel and inside the screen
    const clear = await page.evaluate(() => {
      const o = window.__optics, [x0, y0, x1, y1] = o.LEVELS[o.S.i].bounds, a = o.toScreen(x0, y1), b = o.toScreen(x1, y0), p = document.getElementById('panel').getBoundingClientRect();
      const wide = innerWidth >= 900;
      return a[0] >= (wide ? p.right : 0) - 0.5 && b[0] <= innerWidth + 0.5 && a[1] >= 0 && b[1] <= (wide ? innerHeight : p.top) + 0.5 && b[0] - a[0] > 200;
    });
    check(clear, `${name}/${id}: the bench is under the panel or off the screen`);

    for (const [k, v] of Object.entries(play.clicks || {})) {  // a choice, pressed where it is on screen
      await (touch ? page.tap(`#p-${k}-${v}`) : page.click(`#p-${k}-${v}`));
      check((await val(k)) === v, `${name}/${id}: could not choose ${k}`);
    }
    for (const [k, v] of Object.entries(play.keys)) {          // keyboard only
      await page.focus('#p-' + k);
      for (let n = 0; n < 400 && Math.abs((await val(k)) - v) > 1e-6; n++) await page.keyboard.press((await val(k)) < v ? 'ArrowRight' : 'ArrowLeft');
      check(Math.abs((await val(k)) - v) < 1e-6, `${name}/${id}: could not set ${k} by keyboard`);
    }
    for (const d of play.drags) {                              // pointer on the picture
      const [x, y] = await page.evaluate((at) => window.__optics.toScreen(at[0], at[1]), d.at);
      const before = await val(d.param);
      await point('down', x, y);
      let px = x, py = y, moved = false;
      for (let n = 0; n < 600; n++) {
        const v = await val(d.param);
        if (Math.abs(v - d.to) < (touch ? 0.3 : 1e-6)) break;       // a finger's events land a step late
        // which way the value goes when the pointer moves right (or up, for the iris)
        const dir = Math.sign(d.to - v) * (d.param === 'D' ? 0 : d.rev ? -1 : 1), dy = d.param === 'D' ? -Math.sign(d.to - v) : 0;
        px += dir; py += dy; moved = true;
        await point('move', px, py);
      }
      check(moved && (await val(d.param)) !== before, `${name}/${id}: dragging the ${d.param} knob did nothing`);
      check(Math.abs((await val(d.param)) - d.to) < 0.6, `${name}/${id}: dragging could not reach ${d.param} = ${d.to} (got ${await val(d.param)})`);
      await point('up', px, py);
    }
    await page.waitForTimeout(200);
    const meters = await page.evaluate(() => [...document.querySelectorAll('.meter')].map((m) => m.textContent));
    console.log('  ' + meters.join(' | '));
    check(await page.evaluate(() => window.__optics.S.out.score.solved), `${name}/${id}: the known solution does not solve it`);
    check(!(await page.evaluate(() => window.__optics.solved.has(window.__optics.LEVELS[window.__optics.S.i].id))), `${name}/${id}: counted as solved before Submit was pressed`);
    const sub = page.locator('#submit');
    check(await sub.isVisible(), `${name}/${id}: Submit did not appear when the goal was met`);
    check(await page.evaluate(() => { const r = document.getElementById('submit').getBoundingClientRect(); const n = document.getElementById('next'); return r.bottom <= innerHeight && r.bottom > innerHeight - 90 && n.hidden; }), `${name}/${id}: Submit is not at the bottom of the screen`);
    await page.screenshot({ path: path.join(out, `${name}-${id}-goal.png`) });
    await (touch ? sub.tap() : sub.click());
    await page.waitForTimeout(150);
    const said = await page.evaluate(() => { const o = window.__optics, L = o.LEVELS[o.S.i], n = document.getElementById('next'), r = n.getBoundingClientRect(), last = o.S.i === o.LEVELS.length - 1;
      return { note: document.getElementById('capBody').textContent === L.learned && L.learned.length > 80, marked: document.querySelector('#levels [aria-current]').classList.contains('done'),
        modal: !!document.querySelector('dialog[open]'), next: !n.hidden && document.getElementById('submit').hidden && r.bottom <= innerHeight && (last || (n.getAttribute('aria-disabled') === 'false' && n.classList.contains('primary'))) }; });
    check(said.note && said.marked, `${name}/${id}: Submit did not show the note or mark the challenge solved`);
    check(!said.modal, `${name}/${id}: something opened over the page on Submit`);
    check(said.next, `${name}/${id}: Next is not offered at the bottom of the screen after Submit`);
    await page.screenshot({ path: path.join(out, `${name}-${id}-solved.png`) });
    // the page must not scroll sideways, and every control must be big enough for the input
    const layout = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1 || document.getElementById('panel').scrollWidth > document.getElementById('panel').clientWidth + 1,
      small: [...document.querySelectorAll('button, input, a.back')].filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < (matchMedia('(pointer:coarse)').matches ? 44 : 24) - 0.5; }).map((e) => e.id || e.textContent.trim()) }));
    check(!layout.wide, `${name}/${id}: something overflows sideways`);
    check(!layout.small.length, `${name}/${id}: controls too small: ${layout.small.join(', ')}`);
    // light from far off comes in at the edge of the screen: it is not drawn starting in the open
    const dark = await page.evaluate(() => {
      const o = window.__optics, cv = document.querySelector('canvas'), k = cv.width / cv.clientWidth, X = 3, missing = [];
      const copy = document.createElement('canvas'); copy.width = 1; copy.height = cv.height;
      const g = copy.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, -Math.round(X * k), 0);
      o.S.out.b.draw.forEach((r) => {
        if (!r.far) return;
        const a = o.toScreen(r.x, r.y), b = o.toScreen(r.x + r.dx, r.y + r.dy), y = a[1] + (X - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
        if (y < 3 || y > innerHeight - 3 || a[0] <= X) return;
        const d = g.getImageData(0, Math.round((y - 2) * k), 1, Math.round(5 * k)).data; let top = 0; for (let i = 0; i < d.length; i += 4) top = Math.max(top, d[i + 3]);
        if (top < 40) missing.push(Math.round(y));
      });
      return missing;
    });
    check(!dark.length, `${name}/${id}: light starts in the open: none at the edge of the screen at y = ${dark.join(', ')}`);
    if (id === 'burn') {                                       // a match that has burned is not new again until Start over
      const head = () => page.evaluate(() => { const o = window.__optics, cv = document.querySelector('canvas'), k = cv.width / cv.clientWidth, [x, y] = o.toScreen(0, 0), r = Math.max(3, (o.toScreen(1, 0)[0] - x) * 0.75); const copy = document.createElement('canvas'); copy.width = copy.height = 1; const g = copy.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, -Math.round((x + r) * k), -Math.round(y * k)); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); });
      await page.evaluate(() => { const o = window.__optics; o.S.p.x = -20; o.update(); }); await page.waitForTimeout(150);
      const out1 = await head(); await page.click('#reset'); await page.waitForTimeout(150); const fresh = await head();
      check(Math.max(...out1) < 80, `${name}/burn: the match is unburned (${out1}) after it has burned`);
      check(fresh[0] > 180 && fresh[0] > 2 * fresh[2], `${name}/burn: Start over does not bring a new match (${fresh})`);
    }
  }
  check(!errors.length, `${name}: console: ${errors.join(' ; ')}`);
  await ctx.close();
}
if (wanted('short')) { // a phone with the browser's bars showing
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  await ctx.addInitScript((ids) => { try { localStorage.setItem('optics.solved', JSON.stringify(ids)); } catch { /* none */ } }, Object.keys(PLAYS));
  const page = await ctx.newPage();
  for (const id of Object.keys(PLAYS)) {
    await page.goto(`${base}/optics/#l=${id}`); await page.reload(); await opened(page);
    await page.waitForFunction(() => window.__optics && window.__optics.S.out);
    await page.waitForTimeout(150);
    check(await landing(page), `short phone/${id}: a control is cut off or hidden when the challenge opens`);
    await page.screenshot({ path: path.join(out, `short-${id}-start.png`) });
  }
  await ctx.close();
}
await browser.close(); server.close();
console.log(fails.length ? `\n${fails.length} failure(s)` : '\nAll challenges can be won with mouse, finger and keyboard.');
process.exit(fails.length ? 1 : 0);
