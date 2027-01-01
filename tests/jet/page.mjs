// Opens the Jet engine page at a desktop and a phone size (and the phone again with reduced motion), then, in two parts:
// `press`: presses every scale button and Play, works the slider by hand and by keyboard, and checks
//  - that the engine starts by itself, but not with reduced motion;
//  - that each scale has its own words, that they name what one second is there, and that time is slower further in;
//  - that the labels are on the screen, clear of the panel and of each other;
//  - that time waits while the zoom moves, and that a link with #z= opens there;
//  - that nothing is wider than the screen.
// `sweep`: moves the Zoom slider end to end in small steps at two moments, and lets time run a frame at a time at every scale,
//    comparing each picture with the one before. A step that changes the picture far more than its neighbors do is a jump.
//    It also checks that neither the slider nor Play moves or changes size.
// Fails on any of these, on a console error, or on a blank picture.
//
//   node tests/jet/page.mjs                    # everything, about 4 minutes without a graphics card
//   node tests/jet/page.mjs desktop sweep      # one size, one part: run several side by side to finish sooner
//   node tests/jet/page.mjs --quick            # desktop only, coarser sweeps
import { staleStamp } from '../stamp.mjs';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';

{ const e = staleStamp('jet'); if (e) { console.error(e); process.exit(1); } }
const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.filter((a) => !a.startsWith('--'));
const SIZES = [['desktop', 1280, 800, 'no-preference'], ['phone', 390, 844, 'no-preference'], ['reduced', 390, 844, 'reduce']], PARTS = ['press', 'sweep'];
for (const a of only) if (!PARTS.includes(a) && !SIZES.some((s) => s[0] === a)) { console.error(`No size or part called ${a}`); process.exit(2); }
const sizes = SIZES.filter((s) => (quick ? s[0] === 'desktop' : !only.some((a) => SIZES.some((t) => t[0] === a)) || only.includes(s[0]))), parts = PARTS.filter((p) => !only.some((a) => PARTS.includes(a)) || only.includes(p));

let fails = 0;
const fail = (what) => { fails++; console.log('FAIL ' + what); };
const { server, base } = await serve({ at: 'jet/' }), browser = await findChromium().launch({ args: SOFT_GL });

for (const [name, width, height, motion] of sizes) for (const part of parts) {
  if (part === 'sweep' && name === 'reduced') continue;            // the same pictures as the phone without it
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 600 });
  page.on('console', (m) => { if (m.type() === 'error') fail(`${name}: console: ${m.text()}`); });
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  await page.goto(base + '?res=0.2'); await opened(page);
  await page.waitForFunction(() => window.__jet && document.getElementById('capTitle').textContent, null, { timeout: 120000 });
  await page.waitForFunction(() => window.__jet.paths, null, { timeout: 120000 });      // the dots' paths are worked out while the airplane is on the screen
  if (!(await page.$eval('#oops', (e) => e.hidden))) { fail(`${name}: the picture could not start`); await page.close(); continue; }
  const state = () => page.evaluate(() => ({ ...window.__jet.st, busy: window.__jet.busy }));
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const put = async (v) => { await page.$eval('#zoom', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); await frame(); };
  const landed = (z) => page.waitForFunction((z) => window.__jet.st.z === z, z, { timeout: 120000 });
  const text = (id) => page.textContent('#' + id);
  const fits = async (when) => { const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('panel').scrollWidth, document.getElementById('panel').clientWidth]); if (w[0] > width || w[1] > w[2]) fail(`${name}: something is wider than the screen ${when} (${w.join(', ')})`); };

  if (part === 'press') {
    // starting: time runs by itself unless the visitor asked for reduced motion
    await page.waitForTimeout(600); let s = await state();
    if (motion === 'reduce' ? s.play || s.t : !s.play) fail(`${name}: time ${motion === 'reduce' ? 'ran by itself with reduced motion' : 'did not start running'}`);
    if (motion === 'reduce') { await page.click('#play'); await page.waitForFunction(() => window.__jet.st.t > 0, null, { timeout: 30000 }).catch(() => fail(`${name}: Play does not start time`)); }
    if (await page.getAttribute('#play', 'aria-label') !== 'Pause') fail(`${name}: the Play button is not named Pause while time runs`);
    await page.click('#play'); await frame(); const t0 = (await state()).t; await page.waitForTimeout(300);
    if ((await state()).play || (await state()).t !== t0) fail(`${name}: Pause did not stop time`);
    if (await page.getAttribute('#play', 'aria-label') !== 'Play') fail(`${name}: the Play button's name did not change back`);

    // every scale button
    const stops = await page.$$('#stops button'), titles = new Set(), seconds = []; if (stops.length !== 5) fail(`${name}: expected five scales, found ${stops.length}`);
    for (let i = 4; i >= 0; i--) {
      await stops[i].click();
      if (motion === 'reduce') { await frame(); if ((await state()).z !== i) fail(`${name}: with reduced motion the zoom did not go straight to scale ${i}`); }
      await landed(i); await frame();
      if (await page.getAttribute(`#stops button:nth-child(${i + 1})`, 'aria-current') !== 'true') fail(`${name}: scale button ${i} is not marked as the current one`);
      titles.add(await text('capTitle')); seconds[i] = await text('time'); await fits(`at scale ${i}`);
      const pic = await page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; const x = s.getContext('2d'); window.__jet.redraw(); x.drawImage(c, 0, 0, 64, 40); const d = x.getImageData(0, 0, 64, 40).data; let lo = 765, hi = 0; for (let k = 0; k < d.length; k += 4) { const v = d[k] + d[k + 1] + d[k + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { spread: hi - lo, dots: window.__jet.info.dots }; });
      if (pic.spread < 150) fail(`${name}: nothing much is drawn at scale ${i}`);
      if (i ? pic.dots < 400 : pic.dots) fail(`${name}: ${pic.dots} dots of air at scale ${i}`);
      const L = await page.evaluate(() => { const pr = document.getElementById('panel').getBoundingClientRect(), box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }; return { panel: [pr.left, pr.top, pr.right, pr.bottom], back: box(document.querySelector('.back')), bar: box(document.querySelector('.scalebar')), tags: [...document.querySelectorAll('#labels .tag')].filter((e) => e.style.display !== 'none' && +e.style.opacity > 0.5).map((e) => ({ t: e.firstChild.textContent, r: box(e) })) }; });
      const hit = (a, b) => a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1, want = [1, 6, 2, 3, 2][i];
      if (L.tags.length !== want) fail(`${name}: ${L.tags.length} labels at scale ${i}, not ${want} (${L.tags.map((t) => t.t).join(', ')})`);
      for (const t of L.tags) {
        if (t.r[0] < -1 || t.r[1] < -1 || t.r[2] > width + 1 || t.r[3] > height + 1) fail(`${name}: the label "${t.t}" runs off the screen at scale ${i}`);
        for (const [what, r] of [['panel', L.panel], ['back button', L.back], ['scale bar', L.bar]]) if (hit(t.r, r)) fail(`${name}: the label "${t.t}" is over the ${what} at scale ${i}`);
        for (const u of L.tags) if (u !== t && hit(t.r, u.r)) fail(`${name}: the labels "${t.t}" and "${u.t}" overlap at scale ${i}`);
      }
    }
    if (titles.size !== 5) fail(`${name}: the words did not change at every scale`);
    const ms = seconds.map((v) => (/real time/.test(v) ? 1000 : parseFloat(v))); for (let i = 1; i < 5; i++) if (!(ms[i] < ms[i - 1])) fail(`${name}: time is not slower at scale ${i} (${seconds.join('; ')})`);
    if (await text('capPhase') !== 'real time') fail(`${name}: the airplane does not fly in real time`);

    // a press on the Zoom line glides there; the arrow keys and the Play button work from the keyboard
    const r = await page.$eval('#zoom', (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }), want = (r[2] * 0.6 - 9) / (r[2] - 18) * 4;
    if (width < 600) await page.touchscreen.tap(r[0] + r[2] * 0.6, r[1] + r[3] / 2); else await page.mouse.click(r[0] + r[2] * 0.6, r[1] + r[3] / 2);
    if (motion !== 'reduce') { const z = (await state()).z; if (z > want * 0.8) fail(`${name}: a press on the Zoom line jumped to ${z} instead of gliding`); }
    await page.waitForFunction((w) => Math.abs(window.__jet.st.z - w) < 0.12, want, { timeout: 60000 }).catch(() => fail(`${name}: a press on the Zoom line did not go to ${want.toFixed(2)}`));
    await put(1); await page.focus('#zoom'); await page.keyboard.press('ArrowRight'); await frame(); if (!((await state()).z > 1)) fail(`${name}: the arrow key did not move the Zoom slider`);
    if (!/Engine, slowed .*scale bar/.test(await page.getAttribute('#zoom', 'aria-valuetext'))) fail(`${name}: the Zoom slider has no spoken value`);
    await page.focus('#play'); await page.keyboard.press('Space'); await page.waitForFunction((t) => window.__jet.st.t > t, (await state()).t, { timeout: 60000 }).catch(() => fail(`${name}: Space on Play did not start time`));

    // the zoom and time never move in the same frame
    if (name === 'desktop') {
      await page.evaluate(() => { const d = window.__jet.drawn; let z = d.z, t = d.t; window.__both = 0; window.__watch = true; const tick = () => { if (d.z !== z && d.t !== t) window.__both++; z = d.z; t = d.t; if (window.__watch) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      await stops[3].click(); await page.waitForTimeout(500); const a = await state(); await page.waitForTimeout(300); const b = await state();
      if (b.t !== a.t && b.z !== 3) fail(`${name}: time ran during a flight between scales`);
      await landed(3); await page.waitForFunction((t) => window.__jet.st.t > t, b.t, { timeout: 60000 }).catch(() => fail(`${name}: time did not go on after the flight`));
      await page.focus('#zoom'); for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(40); }
      const both = await page.evaluate(() => { window.__watch = false; return window.__both; }); if (both) fail(`${name}: the zoom and time moved together in ${both} frames`);
    }
    await page.keyboard.press('Space'); await page.goto('about:blank'); await page.goto(base + '?res=0.2#z=2.5'); await opened(page); await page.waitForFunction(() => window.__jet, null, { timeout: 60000 });
    if ((await state()).z !== 2.5) fail(`${name}: a link to #z=2.5 opened at ${(await state()).z}`);
    await page.evaluate(() => { location.hash = '#z=nonsense'; }); await frame(); if (!isFinite((await state()).z)) fail(`${name}: a broken link broke the zoom`);
  }

  if (part === 'sweep') {
    const sweep = async (what, list, how) => {      // how: 'zoom' (time stands still) or 'time' (a sixtieth of a second a step)
      const r = await page.evaluate(([list, how]) => {
        window.requestAnimationFrame = () => 0; const J = window.__jet, c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; J.st.play = true;
        const x = s.getContext('2d', { willReadFrequently: true }), d = [], boxes = () => ['zoom', 'play', 'stops'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(','); }).join(' | '); let prev = null, moved = null; const home = boxes();
        for (const v of list) {
          if (how === 'zoom') J.set(v); else J.step(1 / 60);
          x.drawImage(c, 0, 0, 64, 40); const pic = x.getImageData(0, 0, 64, 40).data;
          if (prev) { let t = 0; for (let i = 0; i < pic.length; i += 4) t += Math.abs(pic[i] - prev[i]) + Math.abs(pic[i + 1] - prev[i + 1]) + Math.abs(pic[i + 2] - prev[i + 2]); d.push([t / (pic.length / 4) / 3, v]); } prev = pic;
          if (moved === null && boxes() !== home) moved = v;
        }
        return { d, moved };
      }, [list, how]), d = r.d;
      if (r.moved !== null) fail(`${name}: a control moved during ${what}, at ${r.moved}`);
      for (let i = 0; i < d.length; i++) { const near = d.slice(Math.max(0, i - 6), i + 7).map((q) => q[0]).sort((a, b) => a - b), med = near[near.length >> 1]; if (d[i][0] > 6 && d[i][0] > 3 * med + 3) fail(`${name}: the picture jumps during ${what}, at ${d[i][1].toFixed(3)} (changed ${d[i][0].toFixed(1)}, neighbors ${med.toFixed(1)})`); }
      if (how === 'time' && !(Math.max(...d.map((q) => q[0])) > 0)) fail(`${name}: nothing moves during ${what}`);
      console.log(`  ${name}: ${what}: ${d.length} steps, largest change ${Math.max(...d.map((q) => q[0])).toFixed(1)}`);
    };
    const step = quick || name === 'phone' ? 0.02 : 0.01, list = Array.from({ length: Math.round(4 / step) + 1 }, (_, i) => i * step);
    for (const t of quick || name === 'phone' ? [0.02] : [0.02, 0.0337]) { await page.evaluate((t) => window.__jet.set(0, t), t); await sweep(`a zoom in at ${t} s`, list, 'zoom'); }
    for (const z of [0, 0.6, 1, 1.5, 2, 3, 4]) { await page.evaluate((z) => window.__jet.set(z, 0.02), z); await sweep(`half a second at zoom ${z}`, Array.from({ length: 30 }, (_, i) => i), 'time'); }
    await fits('at the end');
  }
  await page.close();
}
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : `jet page (${sizes.map((s) => s[0]).join(', ')}; ${parts.join(', ')}): all checks passed`);
process.exit(fails ? 1 : 0);
