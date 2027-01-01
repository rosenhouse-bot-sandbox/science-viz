// Opens the Colored shadows page at a desktop and a phone size (and the phone again with reduced motion), then, in seven parts:
// `press`: presses every stop and every color button, drags the hand and presses the wall, and checks
//  - that each stop has its own words, controls, clock and picture, and that nothing is wider than the screen;
//  - that the light drawn at 80 places on the wall is the light that straight lines from the lamps give there (worked out again without the graphics card);
//  - that each color button goes to a place with just that light, and that the wall there is drawn in the button's color;
//  - that the hand follows a drag, that a press on the wall moves the chosen place to that spot, and that the arrow keys move both;
// `light`: checks the drawn light itself:
//  - the sheet in the air is lit by each lamp only where a straight line from it gets past the person;
//  - the wave in the chip is drawn where the model has it, and in the chosen lamp's color;
//  - the photons on the wall have the colors of the lamps that reach the place, and no others but a few;
// `work`: works the sliders by hand and by keyboard, presses Play and the lamp buttons, and checks
//  - that the words, the numbers and the buttons follow the lamps' sliders, down to all lamps off;
//  - that going from inside one lamp to inside another goes out, along the row and in again;
//  - that light moves only while Play is on, never by itself with reduced motion, and never while the zoom moves.
// `zoom`, `hand`, `apart`, `lamps`: move the slider that follows the light end to end in small steps, the two distances at two stops, and the lamps, comparing each
//    picture with the one before. A step that changes the picture far more than its neighbors do is a jump. It also checks that no control moves or changes size.
// Fails on any of these, on a console error, or on a blank picture.
//
//   node tests/shadows/page.mjs                    # everything, a few minutes without a graphics card
//   node tests/shadows/page.mjs desktop zoom       # one size, one part: run several side by side to finish sooner
//   node tests/shadows/page.mjs --quick            # desktop only, coarser sweeps
import { staleStamp } from '../stamp.mjs';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';

{ const e = staleStamp('shadows'); if (e) { console.error(e); process.exit(1); } }
const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.filter((a) => !a.startsWith('--'));
const SIZES = [['desktop', 1280, 800, 'no-preference'], ['phone', 390, 844, 'no-preference'], ['reduced', 390, 844, 'reduce']], PARTS = ['press', 'light', 'work', 'zoom', 'hand', 'apart', 'lamps'];
for (const a of only) if (!PARTS.includes(a) && !SIZES.some((s) => s[0] === a)) { console.error(`No size or part called ${a}`); process.exit(2); }
const sizes = SIZES.filter((s) => (quick ? s[0] === 'desktop' : !only.some((a) => SIZES.some((t) => t[0] === a)) || only.includes(s[0]))), parts = PARTS.filter((p) => !only.some((a) => PARTS.includes(a)) || only.includes(p));

let fails = 0;
const fail = (what) => { fails++; console.log('FAIL ' + what); };
const { server, base } = await serve({ at: 'shadows/' }), browser = await findChromium().launch({ args: SOFT_GL });

for (const [name, width, height, motion] of sizes) for (const part of parts) {
  const still = ['press', 'light', 'work'].includes(part); if (name === 'reduced' && (!still || part === 'light')) continue;            // the same pictures as the phone without it
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 600 });
  page.on('console', (m) => { if (m.type() === 'error') fail(`${name}: console: ${m.text()}`); });
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  await page.goto(base + (part === 'light' ? '?res=1' : still ? '?res=0.6' : '?res=0.25')); await opened(page);
  await page.waitForFunction(() => window.__shadows && (window.__shadows.still() || !document.getElementById('oops').hidden), null, { timeout: 120000 });
  if (!(await page.$eval('#oops', (e) => e.hidden))) { fail(`${name}: the picture could not start`); await page.close(); continue; }
  const state = () => page.evaluate(() => { const P = window.__shadows; return { ...P.st, busy: P.busy, side: P.side, bits: P.now.state.reduce((s, v, k) => s + (v === 'on' ? 1 << k : 0), 0), lamps: P.now.state, a: P.now.a }; });
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))), calm = () => page.waitForFunction(() => window.__shadows.still(), null, { timeout: 120000 });
  const put = async (id, v) => { await page.$eval('#' + id, (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); await frame(); await calm(); };
  const landed = (z) => page.waitForFunction((z) => window.__shadows.st.z === z && window.__shadows.still(), z, { timeout: 120000 });
  const text = (id) => page.textContent('#' + id);
  const fits = async (when) => { const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('panel').scrollWidth, document.getElementById('panel').clientWidth]); if (w[0] > width || w[1] > w[2]) fail(`${name}: something is wider than the screen ${when} (${w.join(', ')})`); };

  if (part === 'press') {
    { const s = await state(); if (motion === 'reduce' ? s.play : !s.play) fail(`${name}: light ${motion === 'reduce' ? 'would move by itself with reduced motion' : 'would wait for Play'}`); if (s.z !== 2 || s.bits !== 3) fail(`${name}: the page does not start in the room, with a yellow place (${s.z}, ${s.bits})`); }
    if (motion !== 'reduce') await page.click('#play');      // paused from here on, so that pictures can be compared
    // every stop
    const stops = await page.$$('#stops button'), titles = new Set(), notes = new Set(); if (stops.length !== 5) fail(`${name}: expected five stops, found ${stops.length}`);
    for (let i = 4; i >= 0; i--) {
      await stops[i].click();
      if (motion === 'reduce') { await frame(); if ((await state()).z !== i) fail(`${name}: with reduced motion the zoom did not go straight to stop ${i}`); }
      await landed(i); await frame();
      if (await page.getAttribute(`#stops button:nth-child(${i + 1})`, 'aria-current') !== 'true') fail(`${name}: stop button ${i} is not marked as the current one`);
      titles.add(await text('capTitle')); notes.add(await text('note')); await fits(`at stop ${i}`);
      const pic = await page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'), P = window.__shadows, f = P.free(), k = c.width / innerWidth; s.width = 64; s.height = 40; const x = s.getContext('2d'); P.redraw(); x.drawImage(c, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, 64, 40); const d = x.getImageData(0, 0, 64, 40).data; let lo = 765, hi = 0; for (let k = 0; k < d.length; k += 4) { const v = d[k] + d[k + 1] + d[k + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { spread: hi - lo, ...P.info, sets: P.flying.length, err: P.gl.getError() }; });
      if (pic.spread < 90) fail(`${name}: nothing much is drawn at stop ${i} (${pic.spread})`); if (pic.err) fail(`${name}: WebGL error ${pic.err} at stop ${i}`); if (i && !pic.sets) fail(`${name}: no light on its way at stop ${i}`); if ((pic.lines > 0) !== (i === 2 || i === 3)) fail(`${name}: ${pic.lines} rays at stop ${i}`);
      const row = await page.evaluate(() => [document.getElementById('look').hidden, document.getElementById('pick').hidden, document.getElementById('time').textContent, document.getElementById('goes').textContent]); if (row[0] !== i < 2 || row[1] !== i > 1) fail(`${name}: the wrong controls show at stop ${i}`); { const want = [['4 femtoseconds', '1.2 µm'], ['200 picoseconds', '2.4 in'], ['4 nanoseconds', '3.9 ft'], ['1.2 nanoseconds', '1.2 ft'], ['15 picoseconds', '4.5 mm']][i]; if (row[2] !== want[0] || row[3] !== want[1]) fail(`${name}: the clock at stop ${i} says ${row[2]} and ${row[3]}`); }
      const cut = await page.evaluate(() => [...document.querySelectorAll('.nums dd, .nums dt, .which button, .clock b, .clock span, .lamps label, .two label')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)); if (cut.length) fail(`${name}: text is cut off at stop ${i}: ${cut.join('; ')}`);
    }
    if (titles.size !== 5 || notes.size !== 5) fail(`${name}: the words did not change at every stop`);

    // the light drawn on the wall against straight lines from the lamps
    await stops[3].click(); await landed(3); const wall = await page.evaluate(() => {
      const P = window.__shadows, M = P.model, c = document.getElementById('view'), k = c.width / innerWidth, out = []; P.bare = true; P.redraw(); const g = document.createElement('canvas'); g.width = c.width; g.height = c.height; const x = g.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); const f = P.free(), s = M.shadowOf(2, P.F.T.hand, P.st.apart); let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      while (out.length < 80) { const p = [s[0] + (r() - 0.42) * 0.42, s[1] + (r() - 0.55) * 0.36], q = P.project([...p, 0]); if (q[0] < f.x + 8 || q[0] > f.x + f.w - 8 || q[1] < 8 || q[1] > f.y + f.h - 8 || P.under(q[0], q[1])?.what !== 'wall') { seed++; if (seed % 5000 === 0) break; continue; } const L = P.F.light(p, P.st.on, 48), want = M.onScreen(L.a).map((v) => 255 * M.curve(v)), got = [...x.getImageData(Math.round(q[0] * k), Math.round(q[1] * k), 1, 1).data].slice(0, 3); out.push({ off: Math.max(...want.map((v, i) => Math.abs(v - got[i]))), edge: L.open.some((o) => o > 0.02 && o < 0.98), want: want.map(Math.round), got }); }
      P.bare = false; P.redraw(); return out; });
    { const clear = wall.filter((w) => !w.edge).map((w) => w.off).sort((a, b) => a - b), bad = wall.filter((w) => !w.edge && w.off > 26); if (clear.length < 25) fail(`${name}: only ${clear.length} places to compare`); if (bad.length > clear.length * 0.06 || clear[clear.length >> 1] > 9) fail(`${name}: the wall is not lit as straight lines say: ${JSON.stringify(bad.slice(0, 3))}, middle difference ${clear[clear.length >> 1].toFixed(1)}`); }

    // every color button, at the Shadows stop: where it goes, what lights it, what it looks like
    for (const b of await page.$$('#mixes button')) {
      const m = +(await b.getAttribute('data-m')); if (await b.isDisabled()) { fail(`${name}: no place for mix ${m} at the start`); continue; } await b.click(); await calm(); await frame(); const s = await state(); if (s.bits !== m || s.lamps.includes('part')) fail(`${name}: the button for mix ${m} goes to a place with lamps ${s.lamps}`); if (await b.getAttribute('aria-pressed') !== 'true') fail(`${name}: the button for mix ${m} does not show that it is on`);
      const c = await page.evaluate((m) => { const P = window.__shadows, c = document.getElementById('view'), k = c.width / innerWidth; P.bare = true; P.redraw(); const q = P.project([...P.st.spot, 0]), g = document.createElement('canvas'); g.width = g.height = 3; const x = g.getContext('2d'); x.drawImage(c, Math.floor(q[0] * k) - 1, Math.floor(q[1] * k) - 1, 3, 3, 0, 0, 3, 3); const got = [...x.getImageData(1, 1, 1, 1).data].slice(0, 3), i = getComputedStyle(document.querySelector(`#mixes button[data-m="${m}"] i`)).backgroundColor.match(/\d+/g).map(Number), under = P.under(q[0], q[1])?.what; P.bare = false; P.redraw(); return { got, want: i, under, in: q[0] > P.free().x && q[0] < innerWidth && q[1] > 0 && q[1] < P.free().y + P.free().h }; }, m);
      if (!c.in) fail(`${name}: the place for mix ${m} is off the picture`); if (c.under === 'wall' && Math.max(...c.want.map((v, i) => Math.abs(v - c.got[i]))) > 45) fail(`${name}: the place for mix ${m} is drawn ${c.got}, and its button ${c.want}`);
    }

    // the hand, by drag
    const hand = async () => page.evaluate(() => window.__shadows.project(window.__shadows.F.T.hand));
    let under = null; const drag = async (from, to) => { if (width >= 600) { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2); await page.mouse.move(...to); await frame(); under = await hand(); await page.mouse.up(); } else { const fire = (type, p) => page.evaluate(([type, x, y]) => document.getElementById('view').dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })), [type, ...p]); await fire('pointerdown', from); await fire('pointermove', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]); await fire('pointermove', to); await frame(); under = await hand(); await fire('pointerup', to); } await calm(); await frame(); };
    for (const z of [3, 2]) { await stops[z].click(); await landed(z); const h = await hand(), s0 = await state(), by = z > 2 ? [22, -26] : [5, -9]; await drag([h[0], h[1]], [h[0] + by[0], h[1] + by[1]]); const s1 = await state(); if (!(s1.hand[1] > s0.hand[1] + 0.01) || !(s1.hand[0] > s0.hand[0] + 0.003)) fail(`${name}: a drag at stop ${z} moves the hand from ${s0.hand} to ${s1.hand}`); if (Math.hypot(under[0] - h[0] - by[0], under[1] - h[1] - by[1]) > 6) fail(`${name}: at stop ${z} the hand is ${(under[0] - h[0]).toFixed(1)}, ${(under[1] - h[1]).toFixed(1)} from where it was, and the pointer ${by}`); }
    // a press on the wall
    await stops[3].click(); await landed(3); { const at = await page.evaluate(() => { const P = window.__shadows, f = P.free(), h = P.project(P.F.T.hand); for (let v = 0.1; v < 0.9; v += 0.05) for (let u = 0.9; u > 0.4; u -= 0.05) { const q = [f.x + f.w * u, f.y + f.h * v]; if (P.under(q[0], q[1], 24)?.what === 'wall' && Math.hypot(q[0] - h[0], q[1] - h[1]) > 60) return q; } return null; }); if (!at) fail(`${name}: no wall to press`); else { await drag(at, at); const q = await page.evaluate(() => window.__shadows.project([...window.__shadows.st.spot, 0])); if (Math.hypot(q[0] - at[0], q[1] - at[1]) > 3) fail(`${name}: a press at ${at.map(Math.round)} puts the chosen place at ${q.slice(0, 2).map(Math.round)}`); } }
    // the keyboard
    await page.focus('.back'); await page.keyboard.press('Shift+Tab'); await frame(); { const s0 = await state(); if (await page.evaluate(() => document.activeElement.id) !== 'view' || await page.isHidden('#ring')) fail(`${name}: no ring round the hand with the keyboard on the picture`); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Shift+ArrowUp'); await calm(); const s1 = await state(); if (!(s1.hand[1] < s0.hand[1]) || !(s1.spot[1] > s0.spot[1])) fail(`${name}: the arrow keys do not move the hand and the place`); await page.keyboard.press('Tab'); await frame(); if (await page.isVisible('#ring')) fail(`${name}: the ring stays when the keyboard leaves the picture`); }
  }

  if (part === 'light') {
    await page.click('#play'); await calm();
    // the sheet: one lamp at a time, at places in its plane. How bright it should be follows from the picture without it, and from straight lines from the lamp's lens.
    // where a beam starts it is as wide as the glass
    const start = await page.evaluate(() => {
      const P = window.__shadows, M = P.model, c = document.getElementById('view'), k = c.width / innerWidth, g = document.createElement('canvas'), x = g.getContext('2d', { willReadFrequently: true }), out = []; g.width = c.width; g.height = c.height;
      for (const i of [0, 1, 2]) {
        const on = [0, 0, 0]; on[i] = 0.7; P.set(1.5, { on, lamp: i, spot: [0.1, 1.5] }); const shot = (b) => { P.bare = b; P.redraw(); x.drawImage(c, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }, off = shot(true), lit = shot('air'); P.bare = false; const f = M.frameOf(M.LAMPS[i].side, P.st.apart), s = M.sliceOf(P.st.spot);
        const at = (u) => { const q = P.project(M.add(M.add(f.q, f.X, u * M.LENS), s.D, 0.02)), n = 4 * (Math.round(q[1] * k) * c.width + Math.round(q[0] * k)); return [0, 1, 2].reduce((t, v) => t + lit[n + v] - off[n + v], 0); }; out.push([-1.6, -0.7, 0, 0.7, 1.6].map(at));
      } return out;
    });
    start.forEach((v, i) => { if (!(v[2] > 25 && v[1] > 0.4 * v[2] && v[3] > 0.4 * v[2] && v[0] < 0.5 * v[2] && v[4] < 0.5 * v[2])) fail(`${name}: lamp ${i}'s beam is not as wide as its glass where it starts (${v})`); }); console.log(`  ${name}: beams at the glass ${JSON.stringify(start)}`);
    const air = await page.evaluate(() => {
      const P = window.__shadows, M = P.model, c = document.getElementById('view'), k = c.width / innerWidth, g = document.createElement('canvas'), x = g.getContext('2d', { willReadFrequently: true }), out = []; g.width = c.width; g.height = c.height; const f = P.free(), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, grab = () => { P.redraw(); x.drawImage(c, 0, 0); return x.getImageData(0, 0, c.width, c.height); }, y = (im, q) => { const v = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const n = 4 * ((Math.round(q[1] * k) + a) * c.width + Math.round(q[0] * k) + b); v.push(0.2126 * lin(im.data[n]) + 0.7152 * lin(im.data[n + 1]) + 0.0722 * lin(im.data[n + 2])); } return v.sort((a, b) => a - b)[4]; };
      let seed = 11; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      for (const z of [2, 3]) for (const i of [0, 1, 2]) {
        const on = [0, 0, 0]; on[i] = 0.7; P.set(z, { on, spot: [-0.35, 1.36] }); P.bare = true; const without = grab(); P.bare = 'air'; const withIt = grab(); P.bare = false; const q0 = M.lampAt(i, P.st.apart), s = M.sliceOf(P.st.spot);
        for (let tries = 0, got = 0; got < 60 && tries < 4000; tries++) {
          const w = s.L * (0.55 + 0.43 * r()), px = -0.9 + 1.5 * r(), p = [px, q0[1] + s.D[1] * w, q0[2] + s.D[2] * w], q = P.project(p); if (q[0] < f.x + 4 || q[0] > f.x + f.w - 4 || q[1] < 4 || q[1] > f.y + f.h - 4 || P.F.S.hit(P.view.cam, p) < 1) continue;
          let open = 0; for (let n = 0; n < 16; n++) open += P.F.S.hit(p, [q0[0] + (n + 0.5) / 8 * M.LENS - M.LENS, q0[1], q0[2]]) >= 0.9995 ? 1 / 16 : 0;
          const all = Math.min(1.2, M.lands(i, [q0[0] + (px - q0[0]) * s.L / w, P.st.spot[1], 0], [0, 0, 1], P.st.apart)), a = P.SHEET * M.smooth(0.05, 0.5, all), want = y(without, q) * (1 - a) + 0.7 * a * all * open * M.EXPOSE * M.XYZ[i][1]; got++; out.push({ z, i, open, want: +want.toFixed(4), got: +y(withIt, q).toFixed(4), full: +(0.7 * a * all * M.EXPOSE * M.XYZ[i][1]).toFixed(4) });
        }
      }
      return out; });
    { const off = (w) => Math.abs(w.want - w.got) / Math.max(w.full, 0.004), clear = air.filter((w) => w.full > 0.004 && (w.open === 0 || w.open === 1)), bad = clear.filter((w) => off(w) > 0.35), dark = clear.filter((w) => w.open === 0); if (clear.length < 200 || dark.length < 20) fail(`${name}: only ${clear.length} places in the air to compare, ${dark.length} of them in shadow`); if (bad.length > 0.05 * clear.length) fail(`${name}: the light in the air is not where straight lines put it, at ${bad.length} of ${clear.length} places: ${JSON.stringify(bad.slice(0, 4))}`); console.log(`  ${name}: ${clear.length} places in the air, ${dark.length} in shadow, ${bad.length} off`); }
    // the wave in the chip
    for (const lamp of [0, 1, 2]) {
      const r = await page.evaluate((lamp) => {
        const P = window.__shadows, M = P.model; P.set(0, { lamp, on: [0.7, 0.7, 0.7] }); for (let n = 0; n < 12; n++) P.step(0.1); const c = document.getElementById('view'), k = c.width / innerWidth, g = document.createElement('canvas'), x = g.getContext('2d', { willReadFrequently: true }); g.width = c.width; g.height = c.height; x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, f = P.free(), F = M.frameOf(M.LAMPS[lamp].side, P.st.apart), w = P.sim, a = [], b = [], sum = [0, 0, 0];
        for (let j = 60; j < 280; j += 3) for (let i = 30; i < 150; i += 3) { const s = (w.E.length / 340, (M.LAYER.mirror - 0.018 + i * 0.018) * 1e-6), u = (j - 169.5) * 0.018e-6, q = P.project(M.add(M.add(F.O, F.X, u), F.A, s)); if (q[0] < f.x + 2 || q[0] > f.x + f.w - 2 || q[1] < 2 || q[1] > f.y + f.h - 2) continue; const n = 4 * (Math.floor(q[1] * k) * c.width + Math.floor(q[0] * k)), v = w.E[j * 372 + i]; if (Math.abs(v) < 0.008) continue; a.push(Math.sign(v)); b.push(Math.max(d[n], d[n + 1], d[n + 2])); if (v > 0) for (let e = 0; e < 3; e++) sum[e] += d[n + e]; }
        const ma = a.reduce((s, v) => s + v, 0) / a.length, mb = b.reduce((s, v) => s + v, 0) / b.length; let ab = 0, aa = 0, bb = 0; a.forEach((v, n) => { ab += (v - ma) * (b[n] - mb); aa += (v - ma) ** 2; bb += (b[n] - mb) ** 2; }); return { n: a.length, fit: ab / Math.sqrt(aa * bb), top: sum.indexOf(Math.max(...sum)) }; }, lamp);
      if (r.n < 100) fail(`${name}: only ${r.n} points of the wave in view for lamp ${lamp}`); else if (r.fit < 0.6) fail(`${name}: the wave of lamp ${lamp} is not drawn where it is (${r.fit.toFixed(2)})`); if (r.top !== lamp) fail(`${name}: the wave of lamp ${lamp} is drawn in the wrong color`);
    }
    // the photons on the wall
    for (const m of [7, 3, 5, 6, 1, 2, 4, 0]) {
      const r = await page.evaluate((m) => { const P = window.__shadows, c = document.getElementById('view'), g = document.createElement('canvas'), x = g.getContext('2d', { willReadFrequently: true }), f = P.free(), k = c.width / innerWidth, n = [0, 0, 0], part = [0, 0, 0, 0]; P.set(4, { on: [0.7, 0.7, 0.7], hand: [-0.32, 1.57], d: 0.37, mix: m }); g.width = c.width; g.height = c.height; for (let t = 0; t < 4; t++) { for (let i = 0; i < 6; i++) P.step(0.1); x.drawImage(c, 0, 0); const w = Math.floor(f.w * k), h = Math.floor(f.h * k), d = x.getImageData(f.x * k, f.y * k, w, h).data; for (let i = 0; i < d.length; i += 4) { const v = [d[i], d[i + 1], d[i + 2]], top = v.indexOf(Math.max(...v)), next = Math.max(...v.filter((_, e) => e !== top)); if (v[top] > 90 && v[top] > next * 1.5) { n[top]++; part[((i / 4) % w > w / 2 ? 1 : 0) + (i / 4 / w > h / 2 ? 2 : 0)]++; } } } return { n, part, lamps: P.now.state, a: P.now.a.map((v, i) => v * P.model.RAIN[i]) }; }, m), total = r.a.reduce((s, v) => s + v, 0), seen = r.n.reduce((s, v) => s + v, 0);
      if (m && seen < 200) fail(`${name}: hardly any photons at the place for mix ${m} (${r.n})`); if (m && Math.min(...r.part) < 0.12 * seen) fail(`${name}: at the place for mix ${m} the photons land in only part of the picture (${r.part})`); r.n.forEach((v, i) => { const lit = m >> i & 1; if (m && (lit ? v < 0.08 * seen : v > 0.12 * seen)) fail(`${name}: at the place for mix ${m}, ${(100 * v / seen).toFixed(0)}% of the colored dots are ${['red', 'green', 'blue'][i]}, and ${(100 * r.a[i] / total).toFixed(0)}% of the photons`); });
    }
  }

  if (part === 'work') {
    const stops = await page.$$('#stops button'); if (motion !== 'reduce') await page.click('#play');
    // the lamps' sliders
    await stops[2].click(); await landed(2); await page.$$eval('#mixes button', (b) => b.find((e) => e.dataset.m === '7').click()); await calm(); if (!/white/.test(await text('capBody'))) fail(`${name}: with all lamps on the words do not say white: ${await text('capBody')}`); await put('on2', 0); if (!/yellow/.test(await text('capBody'))) fail(`${name}: without blue the wall is not called yellow: ${await text('capBody')}`); if (await text('n3v') !== 'off') fail(`${name}: the blue lamp is off, and its number says ${await text('n3v')}`);
    if (await page.$$eval('#mixes button', (b) => b.some((e) => (+e.dataset.m & 4) && !e.disabled))) fail(`${name}: a mix with blue can be chosen while the blue lamp is off`); await put('on0', 0); await put('on1', 0); if (!/off/.test(await text('capTitle'))) fail(`${name}: with every lamp off the title says ${await text('capTitle')}`); for (const i of [0, 1, 3, 4]) { await stops[i].click(); await landed(i); if (!/ off$/.test(await text('capTitle'))) fail(`${name}: with every lamp off, stop ${i} says ${await text('capTitle')}`); if (await page.evaluate(() => window.__shadows.flying.length)) fail(`${name}: light is on its way with every lamp off, at stop ${i}`); } { const d = await page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'), P = window.__shadows; P.set(3); s.width = s.height = 8; const x = s.getContext('2d'); x.drawImage(c, 0, 0, 8, 8); return Math.max(...x.getImageData(0, 0, 8, 8).data.filter((_, i) => i % 4 < 3)); }); if (d > 12) fail(`${name}: the room is lit (${d}) with every lamp off`); } for (const k of [0, 1, 2]) await put(`on${k}`, 0.7);

    // from inside one lamp to inside another
    await stops[0].click(); await landed(0); await page.evaluate(() => { const P = window.__shadows; let s = P.side; window.__through = 0; window.__out = 0; const tick = () => { if (P.side !== s && P.st.z < 0.99) window.__through++; window.__out = Math.max(window.__out, P.st.z); s = P.side; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    for (const [i, word] of [[0, 'red'], [1, 'green'], [2, 'blue']]) { await page.click(`#lampPick button[data-i="${i}"]`); await page.waitForFunction((side) => window.__shadows.side === side && window.__shadows.still() && window.__shadows.st.z === 0, [1, -1, 0][i], { timeout: 120000 }).catch(() => fail(`${name}: pressing ${word} does not end in the ${word} lamp's chip`)); await frame(); if (!new RegExp(word).test(await text('capBody')) || await page.getAttribute(`#lampPick button[data-i="${i}"]`, 'aria-pressed') !== 'true') fail(`${name}: the words do not follow to the ${word} lamp: ${await text('capBody')}`); }
    if (motion !== 'reduce') { const [t, o] = await page.evaluate(() => [window.__through, window.__out]); if (t || o < 0.99) fail(`${name}: the view goes from lamp to lamp through their walls (${t}, ${o})`); }
    await put('on2', 0); if (!/off/.test(await text('capTitle'))) fail(`${name}: the blue lamp is off, and in its chip the title says ${await text('capTitle')}`); await put('on2', 0.7);

    // at the wall, a color button goes out to the shadows, over to the new place and in again
    await stops[4].click(); await landed(4); await page.evaluate(() => { const P = window.__shadows; let s = P.st.spot.join(); window.__near = 0; const tick = () => { const n = P.st.spot.join(); if (n !== s && P.st.z > 3.45) window.__near++; s = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    for (const m of [6, 1, 3]) { await page.click(`#mixes button[data-m="${m}"]`); await page.waitForFunction((m) => { const P = window.__shadows; return P.still() && P.st.z === 4 && P.now.state.every((s, k) => (s === 'on') === !!(m >> k & 1)); }, m, { timeout: 120000 }).catch(() => fail(`${name}: at the wall, the button for mix ${m} does not get to its place`)); }
    if (motion !== 'reduce') { const n = await page.evaluate(() => window.__near); if (n) fail(`${name}: the place changes ${n} times while the view is close to the wall`); await page.click('#mixes button[data-m="6"]'); await page.waitForTimeout(60); await stops[2].click(); await landed(2); await calm(); if ((await state()).bits !== 6 || (await state()).z !== 2) fail(`${name}: a stop pressed on the way to a new place does not win`); }

    // light moves only while Play is on
    const pic = () => page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'), P = window.__shadows; s.width = 128; s.height = 80; P.redraw(); const x = s.getContext('2d'); x.drawImage(c, 0, 0, 128, 80); return [...x.getImageData(0, 0, 128, 80).data].reduce((h, v) => (h * 31 + v) % 1000000007, 7); });
    for (const i of [0, 1, 2, 3, 4]) { await stops[i].click(); await landed(i); await page.waitForTimeout(550); const t0 = (await state()).t, a = await pic(); await page.waitForTimeout(250); if ((await state()).t !== t0 || await pic() !== a) fail(`${name}: something moves at stop ${i} while time waits`); await page.click('#play'); await page.waitForFunction((t) => window.__shadows.st.t > t, t0, { timeout: 60000 }).catch(() => fail(`${name}: Play does nothing at stop ${i}`)); if (await page.getAttribute('#play', 'aria-label') !== 'Pause') fail(`${name}: the Play button is not named Pause while time runs`); await page.waitForTimeout(300); await page.click('#play'); await frame(); if (await pic() === a) fail(`${name}: nothing moved at stop ${i} while time ran`); if (await page.getAttribute('#play', 'aria-label') !== 'Play') fail(`${name}: the Play button's name did not change back`); }
    // the zoom and time never move in the same frame
    await page.click('#play'); await page.evaluate(() => { const d = window.__shadows.drawn; let z = d.z, t = d.t; window.__both = 0; const tick = () => { if (d.z !== z && d.t !== t) window.__both++; z = d.z; t = d.t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); await page.focus('#zoom'); for (let i = 0; i < 4; i++) { await page.keyboard.press(i % 2 ? 'ArrowRight' : 'ArrowLeft'); await page.waitForTimeout(60); } await page.waitForTimeout(700); { const n = await page.evaluate(() => window.__both); if (n) fail(`${name}: the zoom and time moved together in ${n} frames`); }

    // a press on the Zoom line glides there; the arrow keys work
    await stops[0].click(); await landed(0); const r = await page.$eval('#zoom', (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }), want = (r[2] * 0.6 - 9) / (r[2] - 18) * 4; if (width < 600) await page.touchscreen.tap(r[0] + r[2] * 0.6, r[1] + r[3] / 2); else await page.mouse.click(r[0] + r[2] * 0.6, r[1] + r[3] / 2);
    if (motion !== 'reduce') { const z = (await state()).z; if (z > want * 0.8) fail(`${name}: a press on the Zoom line jumped to ${z} instead of gliding`); } await page.waitForFunction((w) => Math.abs(window.__shadows.st.z - w) < 0.12, want, { timeout: 60000 }).catch(() => fail(`${name}: a press on the Zoom line did not go to ${want.toFixed(2)}`)); await calm();
    await put('zoom', 3); await page.focus('#zoom'); await page.keyboard.press('ArrowRight'); await frame(); if (!((await state()).z > 3)) fail(`${name}: the arrow key did not move the Zoom slider`); if (!/Shadows, scale bar/.test(await page.getAttribute('#zoom', 'aria-valuetext'))) fail(`${name}: the Zoom slider has no spoken value`);
    await page.goto('about:blank'); await page.goto(base + '?res=0.4#z=2.5'); await opened(page); await page.waitForFunction(() => window.__shadows && window.__shadows.still(), null, { timeout: 60000 }); if ((await state()).z !== 2.5) fail(`${name}: a link to #z=2.5 opened at ${(await state()).z}`); await page.evaluate(() => { location.hash = '#z=nonsense'; }); await frame(); if (!isFinite((await state()).z)) fail(`${name}: a broken link broke the zoom`);
  }

  if (!still) {
    const sweep = async (what, z, key, list) => {
      const r = await page.evaluate(([z, key, list]) => {
        window.requestAnimationFrame = () => 0; const P = window.__shadows, c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; P.st.play = false;
        const x = s.getContext('2d', { willReadFrequently: true }), d = [], boxes = () => ['play', 'zoom', 'stops', 'mixes', 'on0', 'far', 'apart'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return (key === 'z' && i === 'mixes' ? [0] : key === 'z' && !['zoom', 'stops', 'play'].includes(i) ? [r.x, r.width] : [r.x, r.y, r.width, r.height]).map((v) => Math.round(v * 10) / 10).join(','); }).join(' | '); let prev = null, moved = null; P.set(key === 'z' ? list[0] : z, { quick: 1 }); const home = boxes(), keep = P.st[key[0] === 'o' ? 'on' : key];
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
    const to = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), scales = quick ? [3] : [2, 3];
    if (part === 'zoom') await sweep('a zoom in', 0, 'z', to(0, 4, quick || name === 'phone' ? 200 : 400));
    if (part === 'hand') for (const z of scales) await sweep(`the hand's distance at stop ${z}`, z, 'd', to(0.06, 1.2, 38));
    if (part === 'apart') for (const z of scales) await sweep(`the lamps' distance at stop ${z}`, z, 'apart', to(0.14, 0.6, 23));
    if (part === 'lamps') for (const k of [0, 1, 2]) { await sweep(`lamp ${k} at the Shadows stop`, 3, `on${k}`, to(0, 1, 20)); if (k === 2) await sweep('the blue lamp at the Lamp stop', 1, 'on2', to(0, 1, 20)); }
    await fits('at the end');
  }
  await page.close();
}
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : `shadows page (${sizes.map((s) => s[0]).join(', ')}; ${parts.join(', ')}): all checks passed`);
process.exit(fails ? 1 : 0);
