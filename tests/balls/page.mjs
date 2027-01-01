// Opens the Floating balls page at a desktop and a phone size (and the phone again with reduced motion), then, in two parts:
// `press`: presses every scale button, Play and the three numbers of balls, works both sliders by hand and by keyboard, pulls a ball
//    with the arrow keys, a mouse and a finger, and checks
//  - that the balls move by themselves, but not with reduced motion;
//  - that each scale has its own words and picture, and that time is slower further in;
//  - that a ball goes where it is dragged, turns the air, goes back when it is let go near the middle and falls when it is let go far from it;
//  - that fallen balls are put back by the buttons and on the way to a closer scale;
//  - that time waits while the zoom moves, that a link with #z= opens there, and that nothing is wider than the screen.
// `sweep`: moves the Zoom slider end to end in small steps, and lets time run a frame at a time at every scale, comparing each
//    picture with the one before. A step that changes the picture far more than its neighbors do is a jump. It also checks that
//    neither the slider nor Play moves or changes size.
// Fails on any of these, on a console error, or on a blank picture.
//
//   node tests/balls/page.mjs                    # everything, a few minutes without a graphics card
//   node tests/balls/page.mjs desktop sweep      # one size, one part: run several side by side to finish sooner
//   node tests/balls/page.mjs --quick            # desktop only, coarser sweeps
import { staleStamp } from '../stamp.mjs';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';

{ const e = staleStamp('balls'); if (e) { console.error(e); process.exit(1); } }
const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.filter((a) => !a.startsWith('--'));
const SIZES = [['desktop', 1280, 800, 'no-preference'], ['phone', 390, 844, 'no-preference'], ['reduced', 390, 844, 'reduce']], PARTS = ['press', 'sweep'];
for (const a of only) if (!PARTS.includes(a) && !SIZES.some((s) => s[0] === a)) { console.error(`No size or part called ${a}`); process.exit(2); }
const sizes = SIZES.filter((s) => (quick ? s[0] === 'desktop' : !only.some((a) => SIZES.some((t) => t[0] === a)) || only.includes(s[0]))), parts = PARTS.filter((p) => !only.some((a) => PARTS.includes(a)) || only.includes(p));

let fails = 0;
const fail = (what) => { fails++; console.log('FAIL ' + what); };
const { server, base } = await serve({ at: 'balls/' }), browser = await findChromium().launch({ args: SOFT_GL });

for (const [name, width, height, motion] of sizes) for (const part of parts) {
  if (part === 'sweep' && name === 'reduced') continue;            // the same pictures as the phone without it
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 600 });
  page.on('console', (m) => { if (m.type() === 'error') fail(`${name}: console: ${m.text()}`); });
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  await page.goto(base + '?res=0.2'); await opened(page);
  await page.waitForFunction(() => window.__balls && document.getElementById('capTitle').textContent, null, { timeout: 120000 });
  if (!(await page.$eval('#oops', (e) => e.hidden))) { fail(`${name}: the picture could not start`); await page.close(); continue; }
  const state = () => page.evaluate(() => ({ ...window.__balls.st, busy: window.__balls.busy }));
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const put = async (v) => { await page.$eval('#zoom', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); await frame(); };
  const landed = async (z) => { await page.waitForFunction((z) => window.__balls.st.z === z, z, { timeout: 120000 }); await frame(); };      // the panel changes with the next picture
  const text = (id) => page.textContent('#' + id);
  const fits = async (when) => { const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('panel').scrollWidth, document.getElementById('panel').clientWidth]); if (w[0] > width || w[1] > w[2]) fail(`${name}: something is wider than the screen ${when} (${w.join(', ')})`); };

  if (part === 'press') {
    // starting: time runs by itself unless the visitor asked for reduced motion
    await page.waitForTimeout(600); let s = await state();
    if (motion === 'reduce' ? s.play || s.t : !s.play) fail(`${name}: time ${motion === 'reduce' ? 'ran by itself with reduced motion' : 'did not start running'}`);
    if (motion === 'reduce') { await page.click('#play'); await page.waitForFunction(() => window.__balls.st.t > 0, null, { timeout: 30000 }).catch(() => fail(`${name}: Play does not start time`)); }
    if (await page.getAttribute('#play', 'aria-label') !== 'Pause') fail(`${name}: the Play button is not named Pause while time runs`);
    await page.click('#play'); await frame(); const t0 = (await state()).t; await page.waitForTimeout(300);
    if ((await state()).play || (await state()).t !== t0) fail(`${name}: Pause did not stop time`);
    if (await page.getAttribute('#play', 'aria-label') !== 'Play') fail(`${name}: the Play button's name did not change back`);

    // every scale button
    const stops = await page.$$('#stops button'), titles = new Set(), seconds = []; if (stops.length !== 4) fail(`${name}: expected four scales, found ${stops.length}`);
    for (let i = 3; i >= 0; i--) {
      await stops[i].click();
      if (motion === 'reduce') { await frame(); if ((await state()).z !== i) fail(`${name}: with reduced motion the zoom did not go straight to scale ${i}`); }
      await landed(i); await frame();
      if (await page.getAttribute(`#stops button:nth-child(${i + 1})`, 'aria-current') !== 'true') fail(`${name}: scale button ${i} is not marked as the current one`);
      titles.add(await text('capTitle')); seconds[i] = await text('time'); await fits(`at scale ${i}`);
      const pic = await page.evaluate(() => { const c = document.getElementById('view'), s = document.createElement('canvas'), P = window.__balls, f = P.free(), k = c.width / innerWidth; s.width = 64; s.height = 40; const x = s.getContext('2d'); P.redraw(); x.drawImage(c, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, 64, 40); const d = x.getImageData(0, 0, 64, 40).data; let lo = 765, hi = 0; for (let k = 0; k < d.length; k += 4) { const v = d[k] + d[k + 1] + d[k + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { spread: hi - lo, dots: P.D.n }; });
      if (pic.spread < 150) fail(`${name}: nothing much is drawn at scale ${i}`); if (i ? pic.dots < 100 : pic.dots) fail(`${name}: ${pic.dots} dots at scale ${i}`);
      const cut = await page.evaluate(() => [...document.querySelectorAll('.nums dd, .nums dt, .key span, .act button, .clock b')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)); if (cut.length) fail(`${name}: text is cut off at scale ${i}: ${cut.join('; ')}`);
    }
    if (titles.size !== 4) fail(`${name}: the words did not change at every scale`);
    const unitOf = { second: 1, seconds: 1, milliseconds: 1e-3, millisecond: 1e-3, picoseconds: 1e-12 }, sec = seconds.map((v) => (/real time/.test(v) ? 1 : parseFloat(v) * unitOf[v.split(' ').pop()])); for (let i = 1; i < 4; i++) if (!(sec[i] < sec[i - 1])) fail(`${name}: time is not slower at scale ${i} (${seconds.join('; ')})`);

    // the balls: numbers of them, dragging, letting go
    const balls = () => page.evaluate(() => { const B = window.__balls; return { p: B.S.balls.map((b) => [...b.p]), up: B.S.balls.filter(B.model.isUp).length, held: !!B.grab, hands: B.hands, spot: B.hero ? [...B.hero.p] : null }; }), settled = (want, what) => page.waitForFunction((want) => { const B = window.__balls; return !B.hands && !B.grab && B.S.balls.length === want && B.S.balls.every(B.model.isUp); }, want, { timeout: 60000 }).catch(() => fail(`${name}: ${what}`));
    const run = (s) => page.evaluate((s) => { const B = window.__balls; B.st.play = false; B.skip(s); B.redraw(); }, s);
    // where a ball is on the screen: found by trying places, as a hand would
    const onScreen = (which) => page.evaluate((which) => { const B = window.__balls, b = which === 'low' ? B.hero : [...B.S.balls].sort((p, q) => q.p[1] - p.p[1])[0], v = B.view, d = b.p.map((x, c) => x - v.cam[c]), dot = (a, c) => a.reduce((s, x, i) => s + x * c[i], 0), z = dot(d, v.fw); const x = (v.cx + 1) * innerWidth / 2 + dot(d, v.rt) / z / v.tan * innerHeight / 2, y = (1 - v.cy) * innerHeight / 2 - dot(d, v.up) / z / v.tan * innerHeight / 2, perM = innerHeight / 2 / v.tan / z; return { x, y, perM, on: B.ballAt(x, y) === b }; }, which);
    await stops[0].click(); await landed(0); await frame();
    for (const n of [3, 1, 2]) { await page.click(`#many button:nth-child(${n})`); await settled(n, `pressing ${n} does not put ${n} up`); await page.evaluate(() => { window.__balls.st.play = false; }); await frame(); if (await page.getAttribute(`#many button:nth-child(${n})`, 'aria-pressed') !== 'true') fail(`${name}: button ${n} does not show that it is on`); await fits(`with ${n} balls`); }
    { let most = 0; for (const n of [3, 1, 3, 2, 3, 1, 3, 2]) { await page.click(`#many button:nth-child(${n})`); for (let k = 0; k < 3; k++) await frame(); most = Math.max(most, await page.evaluate(() => window.__balls.S.balls.length)); } if (most > 3) fail(`${name}: quick presses make ${most} balls`); await settled(2, 'quick presses do not end with two balls up'); await page.evaluate(() => { window.__balls.st.play = false; }); }
    { const at = await onScreen('low'); if (!at.on) fail(`${name}: the lower ball is not where it is drawn`);
      const fire = (type, x, y) => page.evaluate(([type, x, y]) => document.getElementById('view').dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })), [type, x, y]);
      const hand = width >= 600 ? { down: async (x, y) => { await page.mouse.move(x, y); await page.mouse.down(); }, move: (x, y) => page.mouse.move(x, y, { steps: 5 }), up: () => page.mouse.up() } : { down: (x, y) => fire('pointerdown', x, y), move: (x, y) => fire('pointermove', x, y), up: () => fire('pointerup', 0, 0) };
      const there = () => page.waitForFunction(() => { const g = window.__balls.grab; return !g || Math.hypot(...g.b.p.map((v, c) => v - g.b.held[c])) < 0.004; }, null, { timeout: 20000 }).catch(() => fail(`${name}: a held ball does not come to the hand`));
      const before = await balls(); await hand.down(at.x, at.y); if (!(await balls()).held) fail(`${name}: a press on a ball does not take hold of it`); await hand.move(at.x + 0.05 * at.perM, at.y); await there(); const pulled = await balls(); if (!pulled.spot || Math.abs(pulled.spot[0] - before.spot[0] - 0.05) > 0.012) fail(`${name}: the ball is ${pulled.spot && (pulled.spot[0] - before.spot[0]).toFixed(3)} m aside after a drag of 0.05`);
      { const lean = await page.evaluate(() => { const B = window.__balls, S = B.model.stream(B.S.U, B.S.balls); return S[1].m[0]; }); if (!(lean > 0.02)) fail(`${name}: the air does not turn when a ball is pulled aside`); }
      await hand.up(); if ((await balls()).held) fail(`${name}: letting go does not let go`); await run(1.5); { const b = await balls(); if (b.spot === null || Math.abs(b.spot[0]) > 0.035) fail(`${name}: a ball let go 5 cm aside does not go back (${b.spot})`); }
      // the top one, right out of the stream
      await page.click('#many button:nth-child(2)'); await settled(2, 'the balls are not put back'); await page.evaluate(() => { window.__balls.st.play = false; }); await frame(); const top = await onScreen('top'); await hand.down(top.x, top.y); await hand.move(top.x + 0.24 * top.perM, top.y); await there(); await hand.up();
      // it falls to the table. About one time in eight it then bounces back into the stream and is blown up again, so look while it is down, then put it back
      { let b, down = false; for (let k = 0; k < 60 && !down; k++) { await run(0.016); b = await balls(); down = b.up === 1 && Math.min(...b.p.map((p) => p[1])) < -0.06; } if (!down) fail(`${name}: a ball let go outside the stream does not fall to the table (${JSON.stringify(b)})`); else if (!/fell/.test(await text('capTitle'))) fail(`${name}: the words do not say that a ball fell`); }
      await page.click('#many button:nth-child(2)'); await settled(2, 'the ball that fell is not put back'); await page.evaluate(() => { window.__balls.st.play = false; }); await frame();
      // empty space takes hold of nothing
      await hand.down(at.x + 0.3 * at.perM, at.y); if ((await balls()).held) fail(`${name}: a press beside the balls takes hold of one`); await hand.up(); }
    // both down: going closer puts them back
    await page.evaluate(() => { const B = window.__balls; B.S.balls.forEach((b, i) => { b.p = [i ? 0.2 : -0.2, -0.1, 0]; b.v = [0, 0, 0]; }); B.redraw(); }); await stops[2].click(); await landed(2); { const b = await balls(); if (b.up !== 2 || b.hands) fail(`${name}: going closer does not put the balls back (${b.up} up)`); } if (await page.evaluate(() => document.getElementById('view').tabIndex) !== -1) fail(`${name}: the keyboard stops on the picture where no ball can be pulled`);
    await stops[0].click(); await landed(0); await frame(); await page.click('#many button:nth-child(2)'); await settled(2, 'the balls are not put back');
    // the arrow keys pull the lower ball, and it is let go when they rest
    await page.focus('.back'); await page.keyboard.press('Shift+Tab'); if (await page.evaluate(() => document.activeElement.id) !== 'view') fail(`${name}: the keyboard does not reach the balls`); { const x0 = (await balls()).spot[0]; for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight'); if (!(await balls()).held) fail(`${name}: the arrow keys do not take hold of a ball`); await page.waitForTimeout(350); const b = await balls(); if (!b.spot || b.spot[0] - x0 < 0.02) fail(`${name}: the arrow keys do not pull the ball`); await page.waitForFunction(() => !window.__balls.grab, null, { timeout: 10000 }).catch(() => fail(`${name}: the ball is not let go when the keys rest`)); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Escape'); if ((await balls()).held) fail(`${name}: Escape does not let the ball go`); }
    // more air lifts them
    { const setAir = (v) => page.$eval('#air', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v), mid = () => page.evaluate(() => { const B = window.__balls; B.st.play = false; let s = 0; for (let k = 0; k < 90; k++) { B.skip(0.032); s += B.S.balls[0].p[1]; } return s / 90; }); await page.click('#many button:nth-child(1)'); await settled(1, 'one ball is not put up'); await setAir(15); await run(2); const lo = await mid(); await setAir(23); await run(2); const hi = await mid(); if (!(hi > lo + 0.05)) fail(`${name}: more air does not lift the ball (${lo.toFixed(2)} to ${hi.toFixed(2)} m)`); if (await text('airV') !== '51 mph') fail(`${name}: the air slider says ${await text('airV')} for 23 m/s`); await setAir(20.5); await page.click('#many button:nth-child(2)'); await settled(2, 'two balls are not put up'); }
    await page.evaluate(() => { window.__balls.st.play = false; }); await fits('after all that');

    await stops[0].click(); await landed(0); await frame();
    // a press on the Zoom line glides there; the arrow keys and the Play button work from the keyboard
    const r = await page.$eval('#zoom', (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }), want = (r[2] * 0.6 - 9) / (r[2] - 18) * 3;
    if (width < 600) await page.touchscreen.tap(r[0] + r[2] * 0.6, r[1] + r[3] / 2); else await page.mouse.click(r[0] + r[2] * 0.6, r[1] + r[3] / 2);
    if (motion !== 'reduce') { const z = (await state()).z; if (z > want * 0.8) fail(`${name}: a press on the Zoom line jumped to ${z} instead of gliding`); }
    await page.waitForFunction((w) => Math.abs(window.__balls.st.z - w) < 0.12, want, { timeout: 60000 }).catch(() => fail(`${name}: a press on the Zoom line did not go to ${want.toFixed(2)}`));
    await put(1); await page.focus('#zoom'); await page.keyboard.press('ArrowRight'); await frame(); if (!((await state()).z > 1)) fail(`${name}: the arrow key did not move the Zoom slider`);
    if (!/Air, slowed .*scale bar/.test(await page.getAttribute('#zoom', 'aria-valuetext'))) fail(`${name}: the Zoom slider has no spoken value`);
    await page.focus('#play'); await page.keyboard.press('Space'); await page.waitForFunction((t) => window.__balls.st.t > t, (await state()).t, { timeout: 60000 }).catch(() => fail(`${name}: Space on Play did not start time`));

    // the zoom and time never move in the same frame
    if (name === 'desktop') {
      await page.evaluate(() => { const d = window.__balls.drawn; let z = d.z, t = d.t; window.__both = 0; window.__watch = true; const tick = () => { if (d.z !== z && d.t !== t) window.__both++; z = d.z; t = d.t; if (window.__watch) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      await page.evaluate(() => { window.__balls.st.play = true; }); await stops[3].click(); await page.waitForTimeout(500); const a = await state(); await page.waitForTimeout(300); const b = await state();
      if (b.t !== a.t && b.z !== 3) fail(`${name}: time ran during a flight between scales`);
      await landed(3); await page.waitForFunction((t) => window.__balls.st.t > t, b.t, { timeout: 60000 }).catch(() => fail(`${name}: time did not go on after the flight`));
      await page.focus('#zoom'); for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(40); }
      const both = await page.evaluate(() => { window.__watch = false; return window.__both; }); if (both) fail(`${name}: the zoom and time moved together in ${both} frames`);
    }
    await page.keyboard.press('Space'); await page.goto('about:blank'); await page.goto(base + '?res=0.2#z=2.5'); await opened(page); await page.waitForFunction(() => window.__balls, null, { timeout: 60000 });
    if ((await state()).z !== 2.5) fail(`${name}: a link to #z=2.5 opened at ${(await state()).z}`);
    await page.evaluate(() => { location.hash = '#z=nonsense'; }); await frame(); if (!isFinite((await state()).z)) fail(`${name}: a broken link broke the zoom`);
  }

  if (part === 'sweep') {
    const changes = (list, how) => page.evaluate(([list, how]) => {      // how: 'zoom' (time stands still) or 'time' (a sixtieth of a second a step)
        window.requestAnimationFrame = () => 0; const J = window.__balls, c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; J.st.play = true;
        const x = s.getContext('2d', { willReadFrequently: true }), d = [], boxes = () => ['zoom', 'play', 'stops'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(','); }).join(' | '); let prev = null, moved = null; const home = boxes();
        for (const v of list) {
          if (how === 'zoom') J.set(v); else J.step(1 / 60);
          x.drawImage(c, 0, 0, 64, 40); const pic = x.getImageData(0, 0, 64, 40).data;
          if (prev) { let t = 0; for (let i = 0; i < pic.length; i += 4) t += Math.abs(pic[i] - prev[i]) + Math.abs(pic[i + 1] - prev[i + 1]) + Math.abs(pic[i + 2] - prev[i + 2]); d.push([t / (pic.length / 4) / 3, v]); } prev = pic;
          if (moved === null && boxes() !== home) moved = v;
        }
        return { d, moved };
      }, [list, how]);
    const sweep = async (what, list, how) => {
      const r = await changes(list, how), d = r.d;
      if (r.moved !== null) fail(`${name}: a control moved during ${what}, at ${r.moved}`);
      for (let i = 0; i < d.length; i++) { const near = d.slice(Math.max(0, i - 6), i + 7).map((q) => q[0]).sort((a, b) => a - b), med = near[near.length >> 1]; if (!(d[i][0] > 6 && d[i][0] > 3 * med + 3)) continue;
        // An edge between two colors of a ball can cross the view in one step. Go over that step again in eighths: a jump stays in one of them, and a thing that moves is spread over them.
        if (how === 'zoom') { const v1 = d[i][1], v0 = i ? d[i - 1][1] : list[0], fine = await changes(Array.from({ length: 9 }, (_, k) => v0 + (v1 - v0) * k / 8), how); if (Math.max(...fine.d.map((q) => q[0])) < 0.5 * d[i][0]) continue; }
        fail(`${name}: the picture jumps during ${what}, at ${d[i][1].toFixed(3)} (changed ${d[i][0].toFixed(1)}, neighbors ${med.toFixed(1)})`); }
      if (how === 'time' && !(Math.max(...d.map((q) => q[0])) > 0)) fail(`${name}: nothing moves during ${what}`);
      console.log(`  ${name}: ${what}: ${d.length} steps, largest change ${Math.max(...d.map((q) => q[0])).toFixed(1)}`);
    };
    const step = quick || name === 'phone' ? 0.02 : 0.01, list = Array.from({ length: Math.round(3 / step) + 1 }, (_, i) => i * step);
    await page.evaluate(() => { window.__balls.set(0); window.__balls.st.play = false; }); await sweep('a zoom in', list, 'zoom');
    if (name === 'desktop' && !quick) { await page.evaluate(() => { window.__balls.set(0); window.__balls.put(3); window.__balls.skip(1.5); }); await sweep('a zoom in on three balls', list.filter((_, i) => i % 2 === 0), 'zoom'); await page.evaluate(() => { window.__balls.set(0); window.__balls.put(2); window.__balls.skip(2); }); }
    for (const z of [0, 0.6, 1, 1.4, 1.75, 2, 2.4, 2.7, 3]) { await page.evaluate((z) => { window.__balls.set(z); }, z); await sweep(`half a second at zoom ${z}`, Array.from({ length: 30 }, (_, i) => i), 'time'); }
    await fits('at the end');
  }
  await page.close();
}
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : `balls page (${sizes.map((s) => s[0]).join(', ')}; ${parts.join(', ')}): all checks passed`);
process.exit(fails ? 1 : 0);
