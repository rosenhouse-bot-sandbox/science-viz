// Opens the Colored shadows page at a desktop and a phone size (and the phone again with reduced motion), then, in six parts:
// `press`: presses every scale button and every color button, drags the hand and presses the wall, and checks
//  - that each scale has its own words and picture, and that nothing is wider than the screen;
//  - that the light drawn at 80 places on the wall is the light that straight lines from the lamps give there (worked out again without the graphics card);
//  - that each color button goes to a place with just that light, and that the wall there is drawn in the button's color;
//  - that the hand follows a drag, that a press on the wall moves the place looked at to that spot, and that the arrow keys move both;
// `work`: works the sliders by hand and by keyboard, presses Play and the two kinds of light, and checks
//  - that the words, the numbers and the buttons follow the lamps' sliders, down to all lamps off;
//  - that the retina's picture is upside down and in the colors of the wall;
//  - that photons come only close to the cones, never with reduced motion until Play, and never while the zoom moves.
// `zoom`, `hand`, `apart`, `lamps`: move the Zoom slider end to end in small steps, the two distances at three scales, and the lamps, comparing each
//    picture with the one before. A step that changes the picture far more than its neighbors do is a jump. It also checks that no control moves or changes size.
// Fails on any of these, on a console error, or on a blank picture.
//
//   node tests/shadows/page.mjs                    # everything, a few minutes without a graphics card
//   node tests/shadows/page.mjs desktop zoom       # one size, one part: run several side by side to finish sooner
//   node tests/shadows/page.mjs --quick            # desktop only, coarser sweeps
import { staleStamp } from '../stamp.mjs';
import { findChromium, serve, SOFT_GL } from '../lib/serve.mjs';

{ const e = staleStamp('shadows'); if (e) { console.error(e); process.exit(1); } }
const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.filter((a) => !a.startsWith('--'));
const SIZES = [['desktop', 1280, 800, 'no-preference'], ['phone', 390, 844, 'no-preference'], ['reduced', 390, 844, 'reduce']], PARTS = ['press', 'work', 'zoom', 'hand', 'apart', 'lamps'];
for (const a of only) if (!PARTS.includes(a) && !SIZES.some((s) => s[0] === a)) { console.error(`No size or part called ${a}`); process.exit(2); }
const sizes = SIZES.filter((s) => (quick ? s[0] === 'desktop' : !only.some((a) => SIZES.some((t) => t[0] === a)) || only.includes(s[0]))), parts = PARTS.filter((p) => !only.some((a) => PARTS.includes(a)) || only.includes(p));

let fails = 0;
const fail = (what) => { fails++; console.log('FAIL ' + what); };
const { server, base } = await serve({ at: 'shadows/' }), browser = await findChromium().launch({ args: SOFT_GL });

for (const [name, width, height, motion] of sizes) for (const part of parts) {
  if (part !== 'press' && part !== 'work' && name === 'reduced') continue;            // the same pictures as the phone without it
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 600 });
  page.on('console', (m) => { if (m.type() === 'error') fail(`${name}: console: ${m.text()}`); });
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  await page.goto(base + (part === 'press' || part === 'work' ? '?res=0.6' : '?res=0.25'));
  await page.waitForFunction(() => window.__shadows && (window.__shadows.still() || !document.getElementById('oops').hidden), null, { timeout: 120000 });
  if (!(await page.$eval('#oops', (e) => e.hidden))) { fail(`${name}: the picture could not start`); await page.close(); continue; }
  const state = () => page.evaluate(() => { const P = window.__shadows; return { ...P.st, busy: P.busy, live: P.P.live.length, bits: P.now.state.reduce((s, v, k) => s + (v === 'on' ? 1 << k : 0), 0), lamps: P.now.state, a: P.now.a }; });
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))), calm = () => page.waitForFunction(() => window.__shadows.still(), null, { timeout: 120000 });
  const put = async (id, v) => { await page.$eval('#' + id, (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); await frame(); await calm(); };
  const landed = (z) => page.waitForFunction((z) => window.__shadows.st.z === z && window.__shadows.still(), z, { timeout: 120000 });
  const text = (id) => page.textContent('#' + id);
  const fits = async (when) => { const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('panel').scrollWidth, document.getElementById('panel').clientWidth]); if (w[0] > width || w[1] > w[2]) fail(`${name}: something is wider than the screen ${when} (${w.join(', ')})`); };

  if (part === 'press') {
    { const s = await state(); if (motion === 'reduce' ? s.play : !s.play) fail(`${name}: photons ${motion === 'reduce' ? 'would come by themselves with reduced motion' : 'would wait for Play'}`); if (s.z || s.bits !== 3) fail(`${name}: the page does not start in the room, with a yellow shadow (${s.z}, ${s.bits})`); }
    // every scale button
    const stops = await page.$$('#stops button'), titles = new Set(), notes = new Set(); if (stops.length !== 4) fail(`${name}: expected four scales, found ${stops.length}`);
    for (let i = 3; i >= 0; i--) {
      await stops[i].click();
      if (motion === 'reduce') { await frame(); if ((await state()).z !== i) fail(`${name}: with reduced motion the zoom did not go straight to scale ${i}`); }
      await landed(i); await frame();
      if (await page.getAttribute(`#stops button:nth-child(${i + 1})`, 'aria-current') !== 'true') fail(`${name}: scale button ${i} is not marked as the current one`);
      titles.add(await text('capTitle')); notes.add(await text('note')); await fits(`at scale ${i}`);
      const pic = await page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'), P = window.__shadows, f = P.free(), k = c.width / innerWidth; s.width = 64; s.height = 40; const x = s.getContext('2d'); P.redraw(); x.drawImage(c, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, 64, 40); const d = x.getImageData(0, 0, 64, 40).data; let lo = 765, hi = 0; for (let k = 0; k < d.length; k += 4) { const v = d[k] + d[k + 1] + d[k + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { spread: hi - lo, ...P.info, err: P.gl.getError() }; });
      if (pic.spread < 200) fail(`${name}: nothing much is drawn at scale ${i}`); if (pic.err) fail(`${name}: WebGL error ${pic.err} at scale ${i}`); if ((pic.cones > 0) !== (i === 3)) fail(`${name}: ${pic.cones} cones at scale ${i}`); if (i < 3 && pic.lines < 5) fail(`${name}: only ${pic.lines} lines of light at scale ${i}`);
      const row = await page.evaluate(() => [!document.getElementById('coneRow').hidden && !document.getElementById('pickRow').hidden, document.getElementById('nums').classList.contains('kinds')]); if (row[0] !== (i === 3) || row[1] !== (i === 3)) fail(`${name}: the wrong controls show at scale ${i}`);
      const cut = await page.evaluate(() => [...document.querySelectorAll('.nums dd, .nums dt, .key span, .pick button, .clock b, .lamps label, .two label')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)); if (cut.length) fail(`${name}: text is cut off at scale ${i}: ${cut.join('; ')}`);
    }
    if (titles.size !== 4 || notes.size !== 4) fail(`${name}: the words did not change at every scale`);

    // the light drawn on the wall against straight lines from the lamps
    await stops[1].click(); await landed(1); const wall = await page.evaluate(() => {
      const P = window.__shadows, M = P.model, c = document.getElementById('view'), k = c.width / innerWidth, out = []; P.bare = true; P.redraw(); const g = document.createElement('canvas'); g.width = c.width; g.height = c.height; const x = g.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); const f = P.free(), s = M.shadowOf(2, P.F.T.hand, P.st.apart); let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      while (out.length < 80) { const p = [s[0] + (r() - 0.42) * 0.42, s[1] + (r() - 0.55) * 0.36], q = P.project([...p, 0]); if (q[0] < f.x + 8 || q[0] > f.x + f.w - 8 || q[1] < 8 || q[1] > f.y + f.h - 8 || P.under(q[0], q[1])?.what !== 'wall') { seed++; if (seed % 5000 === 0) break; continue; } const L = P.F.light(p, P.st.on, 48), want = M.onScreen(L.a).map((v) => 255 * M.curve(v)), got = [...x.getImageData(Math.round(q[0] * k), Math.round(q[1] * k), 1, 1).data].slice(0, 3); out.push({ off: Math.max(...want.map((v, i) => Math.abs(v - got[i]))), edge: L.open.some((o) => o > 0.02 && o < 0.98), want: want.map(Math.round), got }); }
      P.bare = false; P.redraw(); return out; });
    { const clear = wall.filter((w) => !w.edge).map((w) => w.off).sort((a, b) => a - b), bad = wall.filter((w) => !w.edge && w.off > 26); if (clear.length < 25) fail(`${name}: only ${clear.length} places to compare`); if (bad.length > clear.length * 0.06 || clear[clear.length >> 1] > 9) fail(`${name}: the wall is not lit as straight lines say: ${JSON.stringify(bad.slice(0, 3))}, middle difference ${clear[clear.length >> 1].toFixed(1)}`); }

    // every color button, at the Shadows scale: where it goes, what lights it, what it looks like
    for (const b of await page.$$('#mixes button')) {
      const m = +(await b.getAttribute('data-m')); if (await b.isDisabled()) { fail(`${name}: no place for mix ${m} at the start`); continue; } await b.click(); await calm(); await frame(); const s = await state(); if (s.bits !== m || s.lamps.includes('part')) fail(`${name}: the button for mix ${m} goes to a place with lamps ${s.lamps}`); if (await b.getAttribute('aria-pressed') !== 'true') fail(`${name}: the button for mix ${m} does not show that it is on`);
      const c = await page.evaluate((m) => { const P = window.__shadows, c = document.getElementById('view'), k = c.width / innerWidth; P.bare = true; P.redraw(); const q = P.project([...P.st.spot, 0]), g = document.createElement('canvas'); g.width = g.height = 3; const x = g.getContext('2d'); x.drawImage(c, Math.floor(q[0] * k) - 1, Math.floor(q[1] * k) - 1, 3, 3, 0, 0, 3, 3); const got = [...x.getImageData(1, 1, 1, 1).data].slice(0, 3), i = getComputedStyle(document.querySelector(`#mixes button[data-m="${m}"] i`)).backgroundColor.match(/\d+/g).map(Number), under = P.under(q[0], q[1])?.what; P.bare = false; P.redraw(); return { got, want: i, under, in: q[0] > P.free().x && q[0] < innerWidth && q[1] > 0 && q[1] < P.free().y + P.free().h }; }, m);
      if (!c.in) fail(`${name}: the place for mix ${m} is off the picture`); if (c.under === 'wall' && Math.max(...c.want.map((v, i) => Math.abs(v - c.got[i]))) > 45) fail(`${name}: the place for mix ${m} is drawn ${c.got}, and its button ${c.want}`);
    }

    // the hand, by drag
    const hand = async () => page.evaluate(() => window.__shadows.project(window.__shadows.F.T.hand)), box = () => page.evaluate(() => { const P = window.__shadows; return P.free(); });
    const drag = async (from, to) => { if (width >= 600) { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2); await page.mouse.move(...to); await page.mouse.up(); } else { const fire = (type, p) => page.evaluate(([type, x, y]) => document.getElementById('view').dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })), [type, ...p]); await fire('pointerdown', from); await fire('pointermove', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]); await fire('pointermove', to); await fire('pointerup', to); } await calm(); await frame(); };
    for (const z of [1, 0]) { await stops[z].click(); await landed(z); const h = await hand(), s0 = await state(), by = z ? [26, -34] : [5, -9]; await drag([h[0], h[1]], [h[0] + by[0], h[1] + by[1]]); const s1 = await state(); if (!(s1.hand[1] > s0.hand[1] + 0.01) || !(s1.hand[0] > s0.hand[0] + 0.003)) fail(`${name}: a drag at scale ${z} moves the hand from ${s0.hand} to ${s1.hand}`); }
    // a press on the wall
    await stops[1].click(); await landed(1); { const f = await box(), at = [f.x + f.w * 0.72, f.y + f.h * 0.22]; if (await page.evaluate((p) => window.__shadows.under(...p)?.what, at) !== 'wall') fail(`${name}: no wall where the test presses`); await drag(at, at); const q = await page.evaluate(() => window.__shadows.project([...window.__shadows.st.spot, 0])); if (Math.hypot(q[0] - at[0], q[1] - at[1]) > 3) fail(`${name}: a press at ${at.map(Math.round)} puts the place looked at ${q.slice(0, 2).map(Math.round)}`); }
    // the keyboard
    await page.focus('.back'); await page.keyboard.press('Shift+Tab'); await frame(); { const s0 = await state(); if (await page.evaluate(() => document.activeElement.id) !== 'view' || await page.isHidden('#ring')) fail(`${name}: no ring round the hand with the keyboard on the picture`); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Shift+ArrowUp'); await calm(); const s1 = await state(); if (!(s1.hand[1] < s0.hand[1]) || !(s1.spot[1] > s0.spot[1])) fail(`${name}: the arrow keys do not move the hand and the place`); await page.keyboard.press('Tab'); await frame(); if (await page.isVisible('#ring')) fail(`${name}: the ring stays when the keyboard leaves the picture`); }

  }

  if (part === 'work') {
    const stops = await page.$$('#stops button');
    // the lamps' sliders
    await stops[0].click(); await landed(0); await page.$$eval('#mixes button', (b) => b.find((e) => e.dataset.m === '7').click()); await calm(); if (!/white/.test(await text('capBody'))) fail(`${name}: with all lamps on the words do not say white: ${await text('capBody')}`); await put('on2', 0); if (!/yellow/.test(await text('capBody'))) fail(`${name}: without blue the wall is not called yellow: ${await text('capBody')}`); if (await text('n3v') !== 'off') fail(`${name}: the blue lamp is off, and its number says ${await text('n3v')}`);
    if (await page.$$eval('#mixes button', (b) => b.some((e) => (+e.dataset.m & 4) && !e.disabled))) fail(`${name}: a mix with blue can be chosen while the blue lamp is off`); await put('on0', 0); await put('on1', 0); if (!/off/.test(await text('capTitle'))) fail(`${name}: with every lamp off the title says ${await text('capTitle')}`); for (let i = 1; i < 4; i++) { await stops[i].click(); await landed(i); } { const d = await page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'), P = window.__shadows; P.set(1); s.width = s.height = 8; const x = s.getContext('2d'); x.drawImage(c, 0, 0, 8, 8); return Math.max(...x.getImageData(0, 0, 8, 8).data.filter((_, i) => i % 4 < 3)); }); if (d > 12) fail(`${name}: the room is lit (${d}) with every lamp off`); } for (const k of [0, 1, 2]) await put(`on${k}`, 0.7);

    // the retina: the picture is upside down, and the middle of it is the color of the place looked at
    { const r = await page.evaluate(() => { const P = window.__shadows, M = P.model; P.set(2, { hand: [-0.32, 1.57], d: 0.37, mix: 3 }); const e = P.F.eye, uv = (p) => { const N = M.add(e.at, e.z, M.NODE / 1000), d = M.sub(p, N), z = M.dot(d, e.z); return [M.dot(d, e.x) / z, M.dot(d, e.y) / z]; }, back = ([u, v]) => [-u, -v], hand = uv(P.F.T.hand), spot = uv([...P.st.spot, 0]); return { hand, back: back(hand), spot }; }); if (Math.hypot(...r.spot) > 0.002) fail(`${name}: the place looked at is off the middle of the retina`); if (!(r.hand[1] * r.back[1] < 0)) fail(`${name}: the picture in the eye is upright`); }

    // the cones: photons, Play, and the two kinds of light
    await stops[3].click(); await landed(3); await page.$$eval('#mixes button', (b) => b.find((e) => e.dataset.m === '3').click()); await calm(); if (motion === 'reduce') { await page.waitForTimeout(300); if ((await state()).live) fail(`${name}: photons move with reduced motion`); await page.click('#play'); }
    await page.waitForFunction(() => window.__shadows.P.live.length > 3, null, { timeout: 60000 }).catch(() => fail(`${name}: no photons come`)); if (await page.getAttribute('#play', 'aria-label') !== 'Pause') fail(`${name}: the Play button is not named Pause while time runs`); await page.click('#play'); await frame(); const t0 = (await state()).t; await page.waitForTimeout(250); if ((await state()).t !== t0) fail(`${name}: Pause did not stop time`); if (await page.getAttribute('#play', 'aria-label') !== 'Play') fail(`${name}: the Play button's name did not change back`);
    { const nums = async () => (await page.$$eval('#n1v, #n2v, #n3v', (e) => e.map((q) => +q.textContent.replace(/,/g, '')))), before = await nums(); if (await page.isDisabled('#asOne')) fail(`${name}: yellow has no single wavelength`); await page.click('#asOne'); await frame(); if (!/ nm only/.test(await text('capBody')) || await page.getAttribute('#asOne', 'aria-pressed') !== 'true') fail(`${name}: the words do not name the single wavelength: ${await text('capBody')}`); { const now = await nums(); if (now.some((v, k) => Math.abs(v - before[k]) > 0.02 * before[0])) fail(`${name}: with one wavelength the cones catch ${now}, and with the lamps ${before}`); if (now[2] >= before[2]) fail(`${name}: light of one long wavelength reaches the S cones as much as the lamps do (${now[2]}, ${before[2]})`); } await fits('with one wavelength'); await page.$$eval('#mixes button', (b) => b.find((e) => e.dataset.m === '5').click()); await calm(); await frame(); if (!(await page.isDisabled('#asOne')) || await page.getAttribute('#asMix', 'aria-pressed') !== 'true' || !/No single wavelength/.test(await text('capBody'))) fail(`${name}: magenta is offered as one wavelength`); await page.$$eval('#mixes button', (b) => b.find((e) => e.dataset.m === '3').click()); await calm(); await page.click('#asMix'); }
    // the zoom and time never move in the same frame
    await page.click('#play'); await page.evaluate(() => { const d = window.__shadows.drawn; let z = d.z, t = d.t; window.__both = 0; const tick = () => { if (d.z !== z && d.t !== t) window.__both++; z = d.z; t = d.t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); await page.focus('#zoom'); for (let i = 0; i < 4; i++) { await page.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowLeft'); await page.waitForTimeout(60); } await page.waitForTimeout(700); { const n = await page.evaluate(() => window.__both); if (n) fail(`${name}: the zoom and time moved together in ${n} frames`); }

    // a press on the Zoom line glides there; the arrow keys work
    await stops[0].click(); await landed(0); const r = await page.$eval('#zoom', (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }), want = (r[2] * 0.6 - 9) / (r[2] - 18) * 3; if (width < 600) await page.touchscreen.tap(r[0] + r[2] * 0.6, r[1] + r[3] / 2); else await page.mouse.click(r[0] + r[2] * 0.6, r[1] + r[3] / 2);
    if (motion !== 'reduce') { const z = (await state()).z; if (z > want * 0.8) fail(`${name}: a press on the Zoom line jumped to ${z} instead of gliding`); } await page.waitForFunction((w) => Math.abs(window.__shadows.st.z - w) < 0.12, want, { timeout: 60000 }).catch(() => fail(`${name}: a press on the Zoom line did not go to ${want.toFixed(2)}`)); await calm();
    await put('zoom', 1); await page.focus('#zoom'); await page.keyboard.press('ArrowRight'); await frame(); if (!((await state()).z > 1)) fail(`${name}: the arrow key did not move the Zoom slider`); if (!/Shadows, scale bar/.test(await page.getAttribute('#zoom', 'aria-valuetext'))) fail(`${name}: the Zoom slider has no spoken value`);
    await page.goto('about:blank'); await page.goto(base + '?res=0.4#z=2.5'); await page.waitForFunction(() => window.__shadows && window.__shadows.still(), null, { timeout: 60000 }); if ((await state()).z !== 2.5) fail(`${name}: a link to #z=2.5 opened at ${(await state()).z}`); await page.evaluate(() => { location.hash = '#z=nonsense'; }); await frame(); if (!isFinite((await state()).z)) fail(`${name}: a broken link broke the zoom`);
  }

  if (part !== 'press' && part !== 'work') {
    const sweep = async (what, z, key, list) => {
      const r = await page.evaluate(([z, key, list]) => {
        window.requestAnimationFrame = () => 0; const P = window.__shadows, c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; P.st.play = false; P.P.live.length = 0; P.P.glow.fill(0);
        const x = s.getContext('2d', { willReadFrequently: true }), d = [], boxes = () => ['zoom', 'stops', 'mixes', 'on0', 'far', 'apart'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return (key === 'z' && i !== 'zoom' && i !== 'stops' ? [r.x, r.width] : [r.x, r.y, r.width, r.height]).map((v) => Math.round(v * 10) / 10).join(','); }).join(' | '); let prev = null, moved = null; P.set(key === 'z' ? list[0] : z, { quick: 1 }); const home = boxes(), keep = P.st[key[0] === 'o' ? 'on' : key];
        for (const v of list) {
          if (key === 'z') P.set(v, { quick: 1 }); else if (key[0] === 'o') { const on = [...P.st.on]; on[+key[2]] = v; P.set(z, { on, quick: 1 }); } else P.set(z, { [key]: v, quick: 1 });
          x.drawImage(c, 0, 0, 64, 40); const pic = x.getImageData(0, 0, 64, 40).data;
          if (prev) { let t = 0; for (let i = 0; i < pic.length; i += 4) t += Math.abs(pic[i] - prev[i]) + Math.abs(pic[i + 1] - prev[i + 1]) + Math.abs(pic[i + 2] - prev[i + 2]); d.push([t / (pic.length / 4) / 3, v]); } prev = pic;
          if (moved === null && boxes() !== home) moved = v;
        }
        if (key !== 'z') P.set(z, { quick: 1, [key[0] === 'o' ? 'on' : key]: keep }); return { d, moved };
      }, [z, key, list]), d = r.d;
      if (r.moved !== null) fail(`${name}: a control moved during ${what}, at ${r.moved}`);
      for (let i = 0; i < d.length; i++) { const near = d.slice(Math.max(0, i - 6), i + 7).map((q) => q[0]).sort((a, b) => a - b), med = near[near.length >> 1]; if (d[i][0] > 6 && d[i][0] > 3 * med + 3) fail(`${name}: the picture jumps during ${what}, at ${d[i][1].toFixed(3)} (changed ${d[i][0].toFixed(1)}, neighbors ${med.toFixed(1)})`); }
      if (!(Math.max(...d.map((q) => q[0])) > 0)) fail(`${name}: nothing changes during ${what}`); console.log(`  ${name}: ${what}: ${d.length} steps, largest change ${Math.max(...d.map((q) => q[0])).toFixed(1)}`);
    };
    const to = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), scales = quick ? [1] : [0, 1, 2];
    if (part === 'zoom') await sweep('a zoom in', 0, 'z', to(0, 3, quick || name === 'phone' ? 150 : 300));
    if (part === 'hand') for (const z of scales) await sweep(`the hand's distance at scale ${z}`, z, 'd', to(0.06, 1.2, 38));
    if (part === 'apart') for (const z of scales) await sweep(`the lamps' distance at scale ${z}`, z, 'apart', to(0.14, 0.6, 23));
    if (part === 'lamps') { for (const k of [0, 1, 2]) await sweep(`lamp ${k} at the Shadows scale`, 1, `on${k}`, to(0, 1, 20)); await sweep('the blue lamp at the Eye scale', 2, 'on2', to(0, 1, 20)); }
    await fits('at the end');
  }
  await page.close();
}
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : `shadows page (${sizes.map((s) => s[0]).join(', ')}; ${parts.join(', ')}): all checks passed`);
process.exit(fails ? 1 : 0);
