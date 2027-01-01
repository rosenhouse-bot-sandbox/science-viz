// The loading screen (css/loading.css, js/loading/). Opens each page on a slow connection with nothing cached, looks at
// every frame it draws, and fails if:
//  - a control can be seen before the first picture is drawn, or anything but the loading screen is painted first;
//  - the loading screen does not fill the screen, the way back home cannot be pressed, or it stays when the page is ready;
//  - the picture is empty when the loading screen has gone.
// Then it breaks the page on purpose and fails if a control shows, or the message or its button cannot be seen:
//  - the page's code does not arrive, or takes more than 20 s (the clock of the animation is moved on, not waited for);
//  - its data does not arrive (pages that load some); the browser has no WebGL (pages that use it).
//
//   node tests/loading/run.mjs                  # every page
//   node tests/loading/run.mjs maple shoulder   # some pages only (names as in tests/lib/pages.mjs)
//   node tests/loading/run.mjs --shots          # also writes pictures to tests/loading/out/
//
// Without a graphics card a page takes up to half a minute; run a few at a time side by side.
import fs from 'node:fs';
import path from 'node:path';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';
import { PAGES as ALL, chosen } from '../lib/pages.mjs';

// The pages that draw a picture. The home page is a list of links and has none.
const { home, ...PAGES } = ALL;
const FLAT = ['optics', 'graph'];                                                 // drawn without WebGL
const DATA = { shoulder: 'bones.bin', holo: 'dino.bin', shadows: 'body.bin', bottle: 'lid.bin', sky: 'cadiz.bin', skybeaches: 'tahiti.bin' };   // a file the first picture needs
const SIZES = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1280, height: 800 } };
const SLOW = { offline: false, latency: 150, downloadThroughput: 400e3, uploadThroughput: 100e3 };      // bytes a second: about a weak 4G signal

const args = process.argv.slice(2), shots = args.includes('--shots'), out = path.join(import.meta.dirname, 'out');
if (shots) fs.mkdirSync(out, { recursive: true });
let fails = 0;
const fail = (what) => { fails++; console.log('FAIL ' + what); };

const { base, close } = await serve();
const browser = await findChromium().launch({ args: SOFT_GL });
const eye = await browser.newPage();

// Runs in the page before its own code: notes when the picture is first drawn, and what can be seen in every frame.
function watch() {
  const L = window.__loading = { drawn: 0, first: null, early: '', frames: 0, left: 0 };
  const note = (P, names) => { for (const n of names) { const f = P[n]; P[n] = function (...a) {
    if (!L.drawn && this.canvas && this.canvas.id === 'view' && (!this.getParameter || this.getParameter(this.FRAMEBUFFER_BINDING) === null)) L.drawn = performance.now();
    return f.apply(this, a); }; } };
  note(WebGL2RenderingContext.prototype, ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'blitFramebuffer']);
  note(CanvasRenderingContext2D.prototype, ['fill', 'stroke', 'fillRect']);
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  L.controls = () => [...document.querySelectorAll('button, input, select, summary, .panel, a[href]')].filter((e) => !e.closest('#loading, .back, .oops, .fail') && shown(e)).map((e) => e.id || e.className || e.textContent.trim().slice(0, 20));
  const look = () => {
    const box = document.getElementById('loading');
    if (document.body) { L.frames++; if (!L.first) L.first = { screen: !!box, controls: L.controls().length }; }
    if (box && !box.classList.contains('done')) {                                 // the loading screen as it is in this frame; the last one stays
      const b = box.getBoundingClientRect(), r = box.querySelector('.loading-ring').getBoundingClientRect(), back = document.querySelector('.back');
      L.screen = { full: b.left <= 0 && b.top <= 0 && b.right >= innerWidth && b.bottom >= innerHeight, text: box.querySelector('p').textContent,
        middle: Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2 && Math.abs(r.top + r.height / 2 - innerHeight / 2) < 60 };
      if (back) { const k = back.getBoundingClientRect(), t = document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2); L.screen.back = !!t && back.contains(t) && k.width >= 44 && k.height >= 40; }
    }
    if (!L.drawn && !L.early) L.early = L.controls().slice(0, 4).join(', ');
    if (document.readyState !== 'loading' && !box && !L.left) L.left = performance.now();
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

async function open(name, size, { slow = true, before } = {}) {
  const ctx = await browser.newContext({ viewport: SIZES[size], hasTouch: size !== 'desktop' }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.addInitScript(watch);
  if (slow) { const c = await ctx.newCDPSession(page); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', SLOW); }
  if (before) await before(page);
  page.goto(base + PAGES[name]).catch(() => {});
  return { page, ctx, errors };
}
// what is at the middle of an element: the element itself, if nothing covers it
const pressable = (page, sel) => page.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return 'is missing'; const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  if (!b.width || !t || !(t === e || e.contains(t))) return 'cannot be pressed'; return b.width < 44 || b.height < 40 ? `is ${Math.round(b.width)} × ${Math.round(b.height)} px` : ''; }, sel);
// how many different colors a picture of part of the screen has
async function colors(page, clip) {
  const png = (await page.screenshot({ clip, timeout: 120000 })).toString('base64');
  return eye.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let k = 0; k < d.length; k += 4) s.add((d[k] >> 3) << 10 | (d[k + 1] >> 3) << 5 | d[k + 2] >> 3); return s.size; }, png);
}
const shoot = async (page, file) => { if (shots) await page.screenshot({ path: path.join(out, file + '.png'), timeout: 120000 }); };
const ms = (v) => (v / 1000).toFixed(1) + ' s';

for (const name of chosen(PAGES)) {
  const flat = FLAT.includes(name);
  // 1. A slow first visit.
  {
    const size = 'phone', { page, ctx, errors } = await open(name, size);
    if (shots) { await page.waitForFunction(() => window.__loading.left || performance.now() > performance.getEntriesByName('first-contentful-paint')[0]?.startTime + 600, null, { polling: 30, timeout: 60000 }); await shoot(page, name + '-loading'); }
    await opened(page).catch(() => fail(`${name}: the loading screen stays`));
    await page.waitForFunction(() => window.__loading.left, null, { timeout: 60000 }).catch(() => fail(`${name}: the page did not start`));
    const L = await page.evaluate(() => ({ ...window.__loading, seen: window.__loading.controls().length, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime, late: !!document.querySelector('.done') }));
    if (!L.first.screen || L.first.controls) fail(`${name}: the first frame is not the loading screen`);
    if (!L.screen) fail(`${name}: no loading screen on a slow connection`);
    else {
      if (!L.screen.full) fail(`${name}: the loading screen does not fill the screen`);
      if (!L.screen.middle) fail(`${name}: the spinner is not in the middle`);
      if (!/^Loading .+…$/.test(L.screen.text)) fail(`${name}: the loading screen says "${L.screen.text}"`);
      if (!L.screen.back) fail(`${name}: the way back home cannot be pressed while the page loads`);
    }
    if (L.early) fail(`${name}: controls show before the picture is drawn: ${L.early}`);
    if (!L.drawn || L.left < L.drawn) fail(`${name}: the loading screen went before the picture was drawn`);
    if (!L.seen) fail(`${name}: no control shows when the page is ready`);
    await page.waitForTimeout(200);
    const n = await colors(page, { x: 60, y: 64, width: 270, height: 260 }); if (n < 12) fail(`${name}: the picture has ${n} colors when the loading screen has gone`);
    await shoot(page, name + '-ready');
    for (const e of new Set(errors)) fail(`${name}: console: ${e.slice(0, 200)}`);
    console.log(`${name}: loading screen from ${ms(L.fcp)}, picture drawn at ${ms(L.drawn)}, loading screen gone at ${ms(L.left)}, ${n} colors`);
    await ctx.close();
  }
  // 2. What goes wrong. `box` is the message, `button` what to press in it.
  const wrong = async (what, before, box, button, size = 'phone', then) => {
    const { page, ctx } = await open(name, size, { slow: false, before });
    const there = await page.waitForFunction((s) => { const e = document.querySelector(s); return e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }, box, { timeout: 120000, polling: 100 }).then(() => true, () => false);
    if (!there) fail(`${name}, ${what}: no message`);
    else {
      await page.waitForTimeout(300);
      const b = button && await pressable(page, button); if (b) fail(`${name}, ${what}: the button ${b}`);
      const seen = await page.evaluate(() => window.__loading.controls()); if (seen.length) fail(`${name}, ${what}: controls show: ${seen.slice(0, 4).join(', ')}`);
      const ring = await page.evaluate(() => document.querySelector('.loading-ring').checkVisibility()); if (ring) fail(`${name}, ${what}: the spinner still turns`);
      await shoot(page, `${name}-${what.replace(/\W+/g, '-')}`);
      if (then) await then(page);
    }
    await ctx.close();
  };
  const script = await (await fetch(base + PAGES[name])).text().then((t) => /id="pageScript" href="\.\.(\/js\/[^"?]+)/.exec(t)?.[1]);
  if (!script) { fail(`${name}: no <link id="pageScript">`); continue; }
  const code = (u) => u.pathname === script;
  await wrong('no code', (p) => p.route(code, (r) => r.abort()), '#loading.failed p', '#loading a', 'tablet', async (page) => {
    await page.unroute(code); await page.click('#loading a'); await opened(page).catch(() => fail(`${name}: "Load again" does not start the page`)); if (await page.$('#loading')) await page.waitForSelector('#loading', { state: 'detached', timeout: 60000 }).catch(() => fail(`${name}: "Load again" does not load the page`));
  });
  if (DATA[name]) await wrong('no data', (p) => p.route((u) => u.pathname.endsWith('/' + DATA[name]), (r) => r.abort()), '#oops', '#reload', 'desktop');
  if (!flat) await wrong('no WebGL', (p) => p.addInitScript(() => { const f = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : f.call(this, t, ...a); }; }), '#oops, #fail', (await (await fetch(base + PAGES[name])).text()).includes('id="reload"') ? '#reload' : '', 'phone');
  // a long wait: the code never comes
  {
    const { page, ctx } = await open(name, 'phone', { slow: false, before: (p) => p.route(code, () => {}) });
    await page.waitForSelector('#loading .loading-ring', { timeout: 60000 });
    const at = (t) => page.evaluate((t) => { for (const a of document.getAnimations()) a.currentTime = t; return document.querySelector('.loading-slow').checkVisibility({ opacityProperty: true, visibilityProperty: true }); }, t);
    if (await at(19000)) fail(`${name}: "Still loading" shows too soon`);
    if (!(await at(20800))) fail(`${name}: nothing new after 20 s`);
    const b = await pressable(page, '#loading a'); if (b) fail(`${name}, after 20 s: the button ${b}`);
    await shoot(page, name + '-slow'); await ctx.close();
  }
}
await browser.close(); close();
console.log(fails ? `${fails} failures` : 'The loading screens pass.');
process.exit(fails ? 1 : 0);
