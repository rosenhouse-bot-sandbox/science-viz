// Opens the Holotheater page at a desktop and a phone size (and the phone again with reduced motion), then, in three parts:
// `press`: presses every view button, every way to light the dinosaur, every tick box and Play, works the sliders by hand and by
//    keyboard, and checks
//  - that the film starts by itself, but not with reduced motion;
//  - that each view and each way has its own words, that each control changes the picture, and that no control moves;
//  - that the camera stays inside the room and above the heads once it is in, and that dots of light are drawn only at the gauze;
//  - that pushing the side slider right moves the viewer to their own right at every view;
//  - that time waits while the zoom moves, and that a link with #z= opens there;
//  - that nothing is wider than the screen.
// `sweep`: moves the Zoom slider end to end, then the other two, in small steps, and lets time run a frame at a time at every view,
//    comparing each picture with the one before. A step that changes the picture far more than its neighbors do is a jump.
// `sea`: changes to the whale and back, checks that the picture, the words and the names on the controls change and that no control moves,
//    presses her controls, opens a link to her, and does a shorter sweep with her.
// Fails on any of these, on a console error, or on a blank picture.
//
//   node tests/holo/page.mjs                    # everything
//   node tests/holo/page.mjs desktop sweep      # one size, one part: run several side by side to finish sooner
//   node tests/holo/page.mjs --quick            # desktop only, coarser sweeps
import { staleStamp } from '../stamp.mjs';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';

{ const e = staleStamp('holo'); if (e) { console.error(e); process.exit(1); } }
const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.filter((a) => !a.startsWith('--'));
const SIZES = [['desktop', 1280, 800, 'no-preference'], ['phone', 390, 844, 'no-preference'], ['reduced', 390, 844, 'reduce']], PARTS = ['press', 'sweep', 'sea'];
for (const a of only) if (!PARTS.includes(a) && !SIZES.some((s) => s[0] === a)) { console.error(`No size or part called ${a}`); process.exit(2); }
const sizes = SIZES.filter((s) => (quick ? s[0] === 'desktop' : !only.some((a) => SIZES.some((t) => t[0] === a)) || only.includes(s[0]))), parts = PARTS.filter((p) => !only.some((a) => PARTS.includes(a)) || only.includes(p));

let fails = 0;
const fail = (what) => { fails++; console.log('FAIL ' + what); };
const { server, base } = await serve({ at: 'holo/' }), browser = await findChromium().launch({ args: SOFT_GL });

for (const [name, width, height, motion] of sizes) for (const part of parts) {
  if (part !== 'press' && name === 'reduced') continue;            // the same pictures as the phone without it
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 600 });
  page.on('console', (m) => { if (m.type() === 'error') fail(`${name}: console: ${m.text()}`); });
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  await page.goto(base + '?res=0.2'); await opened(page);
  await page.waitForFunction(() => window.__holo && (window.__holo.ready || window.__holo.broken), null, { timeout: 120000 });
  if (!(await page.$eval('#oops', (e) => e.hidden))) { fail(`${name}: the picture could not start`); await page.close(); continue; }
  const state = () => page.evaluate(() => ({ ...window.__holo.st, busy: window.__holo.busy }));
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const put = async (v) => { await page.$eval('#zoom', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); await frame(); };
  const landed = (z) => page.waitForFunction((z) => window.__holo.st.z === z, z, { timeout: 120000 });
  const text = (id) => page.textContent('#' + id);
  const fits = async (when) => { const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('panel').scrollWidth, document.getElementById('panel').clientWidth]); if (w[0] > width || w[1] > w[2]) fail(`${name}: something is wider than the screen ${when} (${w.join(', ')})`); };

  // a small copy of the picture, and where the controls are
  const pic = () => page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; const x = s.getContext('2d'); window.__holo.redraw(); x.drawImage(c, 0, 0, 64, 40); return [...x.getImageData(0, 0, 64, 40).data]; }), change = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / (64 * 40 * 3);
    const boxes = () => page.evaluate(() => { const p = document.getElementById('panel'); return [...p.querySelectorAll('input, #play, #stops, .nums')].map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.value || e.className, r.x, r.y + p.scrollTop, r.width, r.height].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join(); }); }), home = await boxes(), still = async (when) => { const now = await boxes(), k = now.findIndex((v, i) => v !== home[i]); if (k >= 0) fail(`${name}: a control moved ${when} (${home[k]} to ${now[k]})`); };

  if (part === 'press') {
    // starting: time runs by itself unless the visitor asked for reduced motion
    await page.waitForTimeout(600); let s = await state();
    if (motion === 'reduce' ? s.play || s.t : !s.play) fail(`${name}: time ${motion === 'reduce' ? 'ran by itself with reduced motion' : 'did not start running'}`);
    if (motion === 'reduce') { await page.click('#play'); await page.waitForFunction(() => window.__holo.st.t > 0, null, { timeout: 30000 }).catch(() => fail(`${name}: Play does not start time`)); }
    if (await page.getAttribute('#play', 'aria-label') !== 'Pause') fail(`${name}: the Play button is not named Pause while time runs`);
    await page.click('#play'); await frame(); const t0 = (await state()).t; await page.waitForTimeout(300);
    if ((await state()).play || (await state()).t !== t0) fail(`${name}: Pause did not stop time`);
    if (await page.getAttribute('#play', 'aria-label') !== 'Play') fail(`${name}: the Play button's name did not change back`);

    // every view button
    const stops = await page.$$('#stops button'), titles = new Set(); if (stops.length !== 4) fail(`${name}: expected four views, found ${stops.length}`);
    for (let i = 3; i >= 0; i--) {
      await stops[i].click();
      if (motion === 'reduce') { await frame(); if ((await state()).z !== i) fail(`${name}: with reduced motion the zoom did not go straight to view ${i}`); }
      await landed(i); await frame();
      if (await page.getAttribute(`#stops button:nth-child(${i + 1})`, 'aria-current') !== 'true') fail(`${name}: view button ${i} is not marked as the current one`);
      titles.add(await text('capTitle')); await fits(`at view ${i}`); await still(`at view ${i}`);
      const p = await pic(), v = p.filter((_, k) => k % 4 < 3), dots = await page.evaluate(() => window.__holo.info.dots); if (Math.max(...v) - Math.min(...v) < 50) fail(`${name}: nothing much is drawn at view ${i}`);
      if (i === 3 ? dots < 80 : dots) fail(`${name}: ${dots} dots of light at view ${i}`);
    }
    if (titles.size !== 4) fail(`${name}: the words did not change at every view`);

    // every way to light the dinosaur, every tick box and both other sliders change the picture, and the controls keep still
    await stops[1].click(); await landed(1); const base1 = await pic(), title1 = await text('capTitle');
    for (const w of ['floor', 'ceiling', 'booth']) { await page.check(`input[value=${w}]`); await frame(); if (change(await pic(), base1) < 0.5) fail(`${name}: lighting from "${w}" does not change the picture`); if (await text('capTitle') === title1) fail(`${name}: lighting from "${w}" does not change the words`); await still(`with the light from "${w}"`); }
    await page.check('input[value=patent]'); await frame(); if (!/draws only half/.test(await text('capTitle'))) fail(`${name}: going back to both projectors does not say why there is one dinosaur`); await still('with both projectors again');
    for (const id of ['top', 'bottom', 'jungle', 'sides', 'bits']) { await page.uncheck('#' + id); await frame(); if (change(await pic(), base1) < (id === 'sides' ? 0.02 : id === 'bits' ? 0.1 : 0.3)) fail(`${name}: turning off "${id}" does not change the picture`); await still(`with "${id}" off`); await page.check('#' + id); await frame(); }
    if (change(await pic(), base1) > 0.01) fail(`${name}: turning everything back on does not give the first picture back`);
    for (const [id, v] of [['side', 0.6], ['gap', 7]]) { await page.$eval('#' + id, (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); await frame(); if (change(await pic(), base1) < 0.5) fail(`${name}: the "${id}" slider does not change the picture`); await still(`with "${id}" at ${v}`); }
    if (!/^Too close/.test(await text('capTitle')) || (await text('n2v')) === '0%') fail(`${name}: at 7 feet the page does not say that light lands on the jungle`);
    await page.evaluate(() => window.__holo.set({ side: 0, gap: 15 })); await still('with everything put back');
    { const bad = await page.evaluate(() => { const H = window.__holo, out = []; for (const z of [0, 1, 2, 3]) for (let s = -1; s < 0.99; s += 0.1) { H.st.z = z; H.st.side = s; H.aim(z); const a = [...H.view.cam], rt = [...H.view.rt]; H.st.side = s + 0.02; H.aim(z); if (H.view.cam.reduce((n, v, c) => n + (v - a[c]) * rt[c], 0) <= 0) out.push(`${z} (${s.toFixed(1)})`); } H.set({ z: 1, side: 0 }); return out; }); if (bad.length) fail(`${name}: pushing the side slider right does not move the viewer to the right at zoom ${bad.slice(0, 5).join(', ')}`); }
    for (const s of [-1, 0, 1]) { const bad = await page.evaluate((s) => { const M = window.__holo.model, out = []; for (let z = 0.5; z <= 3; z += 0.02) { window.__holo.st.z = z; window.__holo.st.side = s; window.__holo.aim(z); const c = window.__holo.view.cam, inside = Math.abs(c[0]) < M.wallX(c[2]), row = (c[2] + c[0] ** 2 / 214 - M.ROWS[0].z) / 3.55; if (c[2] > 50 || c[2] < M.SCREEN.z || c[1] > M.ceilY(c[2]) || (inside && row > 7.6 && c[1] < M.ROWS[0].y + 1.3 * row + 4.9)) out.push(z.toFixed(2)); } window.__holo.set({ z: 1, side: 0 }); return out; }, s); if (bad.length) fail(`${name}: the camera leaves the room or goes through people at zoom ${bad.slice(0, 5).join(', ')}, side ${s}`); }

    // a press on the Zoom line glides there; the arrow keys and the Play button work from the keyboard
    const r = await page.$eval('#zoom', (el) => { el.closest('.panel').scrollTop = 0; const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }), want = (r[2] * 0.6 - 9) / (r[2] - 18) * 3;
    if (width < 600) await page.touchscreen.tap(r[0] + r[2] * 0.6, r[1] + r[3] / 2); else await page.mouse.click(r[0] + r[2] * 0.6, r[1] + r[3] / 2);
    if (motion !== 'reduce') { const z = (await state()).z; if (z > want * 0.8) fail(`${name}: a press on the Zoom line jumped to ${z} instead of gliding`); }
    await page.waitForFunction((w) => Math.abs(window.__holo.st.z - w) < 0.09, want, { timeout: 60000 }).catch(() => fail(`${name}: a press on the Zoom line did not go to ${want.toFixed(2)}`));
    await put(1); await page.focus('#zoom'); await page.keyboard.press('ArrowRight'); await frame(); if (!((await state()).z > 1)) fail(`${name}: the arrow key did not move the Zoom slider`);
    if (!/Your seat, scale bar/.test(await page.getAttribute('#zoom', 'aria-valuetext'))) fail(`${name}: the Zoom slider has no spoken value`);
    await page.focus('#play'); await page.keyboard.press('Space'); await page.waitForFunction((t) => window.__holo.st.t > t, (await state()).t, { timeout: 60000 }).catch(() => fail(`${name}: Space on Play did not start time`));

    // the zoom and time never move in the same frame
    if (name === 'desktop') {
      await page.evaluate(() => { const d = window.__holo.drawn; let z = d.z, t = d.t; window.__both = 0; window.__watch = true; const tick = () => { if (d.z !== z && d.t !== t) window.__both++; z = d.z; t = d.t; if (window.__watch) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      await stops[2].click(); await page.waitForTimeout(500); const a = await state(); await page.waitForTimeout(300); const b = await state();
      if (b.t !== a.t && b.z !== 2) fail(`${name}: time ran during a flight between scales`);
      await landed(2); await page.waitForFunction((t) => window.__holo.st.t > t, b.t, { timeout: 60000 }).catch(() => fail(`${name}: time did not go on after the flight`));
      await page.focus('#zoom'); for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(40); }
      const both = await page.evaluate(() => { window.__watch = false; return window.__both; }); if (both) fail(`${name}: the zoom and time moved together in ${both} frames`);
    }
    await page.keyboard.press('Space'); await page.goto('about:blank'); await page.goto(base + '?res=0.2#z=2.5'); await opened(page); await page.waitForFunction(() => window.__holo && window.__holo.ready, null, { timeout: 60000 });
    if ((await state()).z !== 2.5) fail(`${name}: a link to #z=2.5 opened at ${(await state()).z}`);
    await page.evaluate(() => { location.hash = '#z=nonsense'; }); await frame(); if (!isFinite((await state()).z)) fail(`${name}: a broken link broke the zoom`);
  }

  const sweep = async (what, list, how) => {      // how: 'time' (one picture of the film a step), or what to set: z, side or gap (time stands still)
    const r = await page.evaluate(([list, how]) => {
      window.requestAnimationFrame = () => 0; const J = window.__holo, c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; J.st.play = true;
      const x = s.getContext('2d', { willReadFrequently: true }), d = [], boxes = () => ['zoom', 'play', 'stops', 'side', 'gap', 'top'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(','); }).join(' | '); let prev = null, moved = null; const home = boxes();
      for (const v of list) {
        if (how === 'time') J.step(1 / 24); else J.set({ [how]: v });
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
  const line = (lo, hi, n) => Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n), put0 = (o) => page.evaluate((o) => window.__holo.set({ side: 0, gap: 15, way: 'patent', t: 2, ...o }), o);
  if (part === 'sweep') {
    const coarse = quick || name === 'phone';
    await put0({ z: 0.94 }); await sweep('a zoom in from your seat', line(0.94, 3, coarse ? 200 : 400), 'z');
    await put0({ z: 0 }); await sweep('a zoom in from the theater', line(0, 1, coarse ? 14 : 24), 'z');      // the hazy beams take seconds a picture without a graphics card
    for (const z of [1, 2, 3]) { await put0({ z, side: -1 }); await sweep(`a move from left to right at zoom ${z}`, line(-1, 1, 60), 'side'); }
    await put0({ z: 1, gap: 6 }); await sweep('the cloth going away from the screen', line(6, 16, 60), 'gap');
    for (const z of [1, 2, 2.6, 3]) { await put0({ z }); await sweep(`half a minute at zoom ${z}`.replace('half a minute', '1.5 seconds'), Array.from({ length: 36 }, (_, i) => i), 'time'); }
    await fits('at the end');
  }
  if (part === 'sea') {
    if ((await state()).play) await page.click('#play'); await frame(); await page.evaluate(() => window.__holo.set({ t: 2 })); const land = await pic(), title = await text('capTitle'), box = await page.$eval('.scenes', (e) => JSON.stringify(e.getBoundingClientRect()));
    await page.check('input[value=sea]'); await page.waitForFunction(() => window.__holo.st.scene === 'sea', null, { timeout: 60000 }); await frame(); const sea = await pic();
    if (change(land, sea) < 5) fail(`${name}: the picture does not change to the sea`); if (!/whale/i.test(await text('capBody')) || !/^Whale/.test(await text('topK'))) fail(`${name}: the words do not change to the whale`); await still('with the whale'); await fits('with the whale'); if (await page.$eval('.scenes', (e) => JSON.stringify(e.getBoundingClientRect())) !== box) fail(`${name}: the scene buttons moved`);
    for (const w of ['floor', 'ceiling', 'booth']) { await page.check(`input[value=${w}]`); await frame(); if (change(await pic(), sea) < 0.3) fail(`${name}: lighting the whale from "${w}" does not change the picture`); if (!/two whales/.test(await text('capTitle'))) fail(`${name}: "${w}" does not say there are two whales`); await still(`with the whale lit from "${w}"`); } await page.check('input[value=patent]'); await frame();
    for (const id of ['top', 'bottom', 'jungle', 'sides', 'bits']) { await page.uncheck('#' + id); await frame(); if (change(await pic(), sea) < (id === 'sides' || id === 'bits' ? 0.02 : 0.3)) fail(`${name}: with the whale, turning off "${id}" does not change the picture`); await page.check('#' + id); await frame(); }
    if (change(await pic(), sea) > 0.01) fail(`${name}: turning everything back on does not give the first picture of the whale back`);
    await page.check('input[value=jungle]'); await frame(); if (change(await pic(), land) > 0.01) fail(`${name}: going back to the dinosaur does not give the first picture back`); if (/whale/i.test(await text('capBody') + await text('topK'))) fail(`${name}: the words did not go back to the dinosaur`);
    await page.goto('about:blank'); await page.goto(base + '?res=0.2#z=1.0&scene=sea'); await opened(page); await page.waitForFunction(() => window.__holo && window.__holo.ready && window.__holo.st.scene === 'sea', null, { timeout: 60000 }).catch(() => fail(`${name}: a link to the whale does not open her`)); if (!(await page.isChecked('input[value=sea]'))) fail(`${name}: a link to the whale leaves the Dinosaur button chosen`);
    await put0({ z: 0.94 }); await sweep('a zoom in on the whale', line(0.94, 3, 90), 'z'); await put0({ z: 1, side: -1 }); await sweep('a move from left to right with the whale', line(-1, 1, 24), 'side');
    for (const z of [1, 2]) { await put0({ z }); await sweep(`1.5 seconds with the whale at zoom ${z}`, Array.from({ length: 36 }, (_, i) => i), 'time'); }
  }
  await page.close();
}
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : `holo page (${sizes.map((s) => s[0]).join(', ')}; ${parts.join(', ')}): all checks passed`);
process.exit(fails ? 1 : 0);
