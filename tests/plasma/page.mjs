// Opens the Plasma globe page at a desktop and a phone size (and the phone again with reduced motion), then, in two parts:
// `press`: presses every scale button, Play and the three electrons, works the slider by hand and by keyboard, touches the glass
//    with the arrow keys and with a press on the globe itself, and checks
//  - that the streamers move by themselves, but not with reduced motion;
//  - that each scale has its own words and picture, and that time is slower further in;
//  - that a finger on the glass gets a streamer, which follows it and lets go;
//  - that time waits while the zoom moves, that a link with #z= opens there, and that nothing is wider than the screen;
//  - that flashes too quick to follow are never drawn one by one (no flicker over 3 a second);
//  - that the closed form for a streamer's glow, as the graphics card works it out, is the sum it stands for.
// `sweep`: moves the Zoom slider end to end in small steps, and lets time run a frame at a time at every scale, comparing each
//    picture with the one before. A step that changes the picture far more than its neighbors do is a jump. It also checks that
//    neither the slider nor Play moves or changes size.
// Fails on any of these, on a console error, or on a blank picture.
//
//   node tests/plasma/page.mjs                    # everything, a few minutes without a graphics card
//   node tests/plasma/page.mjs desktop sweep      # one size, one part: run several side by side to finish sooner
//   node tests/plasma/page.mjs --quick            # desktop only, coarser sweeps
import { staleStamp } from '../stamp.mjs';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';

{ const e = staleStamp('plasma'); if (e) { console.error(e); process.exit(1); } }
const args = process.argv.slice(2), quick = args.includes('--quick'), only = args.filter((a) => !a.startsWith('--'));
const SIZES = [['desktop', 1280, 800, 'no-preference'], ['phone', 390, 844, 'no-preference'], ['reduced', 390, 844, 'reduce']], PARTS = ['press', 'sweep'];
for (const a of only) if (!PARTS.includes(a) && !SIZES.some((s) => s[0] === a)) { console.error(`No size or part called ${a}`); process.exit(2); }
const sizes = SIZES.filter((s) => (quick ? s[0] === 'desktop' : !only.some((a) => SIZES.some((t) => t[0] === a)) || only.includes(s[0]))), parts = PARTS.filter((p) => !only.some((a) => PARTS.includes(a)) || only.includes(p));

let fails = 0;
const fail = (what) => { fails++; console.log('FAIL ' + what); };
const { server, base } = await serve({ at: 'plasma/' }), browser = await findChromium().launch({ args: SOFT_GL });

for (const [name, width, height, motion] of sizes) for (const part of parts) {
  if (part === 'sweep' && name === 'reduced') continue;            // the same pictures as the phone without it
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, hasTouch: width < 600 });
  page.on('console', (m) => { if (m.type() === 'error') fail(`${name}: console: ${m.text()}`); });
  page.on('pageerror', (e) => fail(`${name}: ${e.message}`));
  await page.goto(base + '?res=0.2'); await opened(page);
  await page.waitForFunction(() => window.__plasma && document.getElementById('capTitle').textContent, null, { timeout: 120000 });
  if (!(await page.$eval('#oops', (e) => e.hidden))) { fail(`${name}: the picture could not start`); await page.close(); continue; }
  const state = () => page.evaluate(() => ({ ...window.__plasma.st, busy: window.__plasma.busy }));
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const put = async (v) => { await page.$eval('#zoom', (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, v); await frame(); };
  const landed = (z) => page.waitForFunction((z) => window.__plasma.st.z === z, z, { timeout: 120000 });
  const text = (id) => page.textContent('#' + id);
  const fits = async (when) => { const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('panel').scrollWidth, document.getElementById('panel').clientWidth]); if (w[0] > width || w[1] > w[2]) fail(`${name}: something is wider than the screen ${when} (${w.join(', ')})`); };

  if (part === 'press') {
    // starting: time runs by itself unless the visitor asked for reduced motion
    await page.waitForTimeout(600); let s = await state();
    if (motion === 'reduce' ? s.play || s.t : !s.play) fail(`${name}: time ${motion === 'reduce' ? 'ran by itself with reduced motion' : 'did not start running'}`);
    if (motion === 'reduce') { await page.click('#play'); await page.waitForFunction(() => window.__plasma.st.t > 0, null, { timeout: 30000 }).catch(() => fail(`${name}: Play does not start time`)); }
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
      const pic = await page.evaluate((i) => { const c = document.getElementById('view'), s = document.createElement('canvas'), P = window.__plasma, f = P.free(), k = c.width / innerWidth; s.width = 64; s.height = 40; const x = s.getContext('2d'); if (i === 1 || i === 2) P.set(i, i === 1 ? { ph: 5 } : { at: 0.05 }); else P.redraw(); x.drawImage(c, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, 64, 40); const d = x.getImageData(0, 0, 64, 40).data; let lo = 765, hi = 0; for (let k = 0; k < d.length; k += 4) { const v = d[k] + d[k + 1] + d[k + 2]; lo = Math.min(lo, v); hi = Math.max(hi, v); } return { spread: hi - lo, ...P.info }; }, i);
      if (pic.spread < 150) fail(`${name}: nothing much is drawn at scale ${i}`);
      if (i < 3 ? pic.segs < 100 : pic.segs) fail(`${name}: ${pic.segs} pieces of streamers at scale ${i}`); if (i === 2 ? pic.dots < 100 : pic.dots) fail(`${name}: ${pic.dots} dots at scale ${i}`); if (i === 3 ? pic.atoms < 20 : pic.atoms) fail(`${name}: ${pic.atoms} atoms at scale ${i}`);
      const act = await page.evaluate(() => !document.getElementById('tryRow').hidden); if (act !== (i === 3)) fail(`${name}: the wrong buttons show at scale ${i}`);
      const cut = await page.evaluate(() => [...document.querySelectorAll('.nums dd, .nums dt, .key span, .act button, .clock b')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)); if (cut.length) fail(`${name}: text is cut off at scale ${i}: ${cut.join('; ')}`);
    }
    if (titles.size !== 4) fail(`${name}: the words did not change at every scale`);
    const unitOf = { second: 1, seconds: 1, microseconds: 1e-6, nanoseconds: 1e-9, femtoseconds: 1e-15 }, sec = seconds.map((v) => (/real time/.test(v) ? 1 : parseFloat(v) * unitOf[v.split(' ').pop()])); for (let i = 1; i < 4; i++) if (!(sec[i] < sec[i - 1])) fail(`${name}: time is not slower at scale ${i} (${seconds.join('; ')})`);
    { const bad = await page.evaluate(() => { const P = window.__plasma, out = []; for (let z = 0; z <= 3; z += 0.01) if (P.instAt(z) > 0.02 && 1e6 / P.model.PERIOD / P.slowAt(z) > 3) out.push(z.toFixed(2)); return out; }); if (bad.length) fail(`${name}: more than 3 flashes a second at zoom ${bad.join(', ')}`); }

    // a finger on the glass, by the keyboard: a ring goes round the globe, the arrow keys put a finger there and move it, and Escape or leaving the globe lifts it
    const held = () => page.evaluate(() => { const S = window.__plasma.S, f = S.list.find((q) => q.held && !q.dying); if (!f) return null; const e = f.p[f.p.length - 1], d = S.finger.dir, r = Math.hypot(...e); return { off: Math.acos(Math.min(1, (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / r)), dir: [...d], power: f.power, drawn: window.__plasma.F.show }; });
    const waitHeld = (want, what) => page.waitForFunction((want) => { const f = window.__plasma.S.list.find((q) => q.held && !q.dying); return want ? !!f && f.power > 1.6 : !f; }, want, { timeout: 90000 }).catch(() => fail(`${name}: ${what}`));
    const toGlobe = async () => { await page.focus('.back'); await page.keyboard.press('Shift+Tab'); await frame(); };
    if (await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => /glass|finger/i.test(b.textContent)))) fail(`${name}: a button touches the glass; the globe itself is what is pressed`);
    await toGlobe(); { const r = await page.evaluate(() => { const P = window.__plasma, b = document.getElementById('ring').getBoundingClientRect(), f = P.free(), out = (x, y) => !P.under(x, y, false); return { on: document.activeElement.id, w: b.width, cx: b.x + b.width / 2, cy: b.y + b.height / 2, f, off: [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => [0.96, 1.03].map((k) => out(b.x + b.width / 2 * (1 + x * k), b.y + b.height / 2 * (1 + y * k)))) }; });
      if (r.on !== 'view' || !(r.w > 100) || r.off.some(([i, o]) => i || !o)) fail(`${name}: the ring does not go round the globe (${JSON.stringify(r)})`); }
    if (!/arrow keys/.test(await text('capBody'))) fail(`${name}: with the keyboard on the globe the words do not name the arrow keys`); if (await held()) fail(`${name}: a finger is on the glass before a key is pressed`);
    await page.keyboard.press('ArrowLeft'); await waitHeld(true, 'no streamer goes to the finger that the arrow keys put there'); { const h = await held(); if (!h || h.off > 0.05 || h.drawn !== 1) fail(`${name}: the streamer ends ${h ? (h.off * 57.3).toFixed(0) + '° from' : 'nowhere near'} the drawn finger`); }
    if (!/to you/.test(await text('capTitle'))) fail(`${name}: the words do not say that a finger is on the glass`);
    { const a = (await held()).dir; for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400); const b = (await held())?.dir; if (!b || Math.hypot(...a.map((v, i) => v - b[i])) < 0.1) fail(`${name}: the arrow keys do not move the finger`); }
    await page.keyboard.press('Escape'); await waitHeld(false, 'Escape does not lift the finger');
    await page.keyboard.press('ArrowUp'); await waitHeld(true, 'the arrow keys do not put the finger back'); await page.keyboard.press('Tab'); await waitHeld(false, 'the finger stays when the keyboard leaves the globe'); if (await page.isVisible('#ring')) fail(`${name}: the ring stays when the keyboard leaves the globe`);
    // at the other scales a finger cannot come or go, so the keyboard passes the globe by
    await stops[1].click(); await landed(1); await frame(); if (await page.evaluate(() => document.getElementById('view').tabIndex) !== -1) fail(`${name}: the keyboard stops on the picture where no finger can touch`); await stops[0].click(); await landed(0); await frame();
    // a press on the globe itself
    { const at = await page.evaluate(() => { const f = window.__plasma.free(), cx = f.x + f.w / 2, cy = f.y + f.h * 0.42; return [cx + Math.min(f.w, f.h) * 0.2, cy]; });
      if (width >= 600) { await page.mouse.move(...at); await page.mouse.down(); await waitHeld(true, 'a press on the glass gets no streamer'); if (!(await held())?.drawn) fail(`${name}: no finger is drawn where the mouse presses`); const a = (await held())?.dir; await page.mouse.move(at[0] - 90, at[1] - 40, { steps: 4 }); await page.waitForTimeout(300); const h = await held(); if (!a || !h || Math.hypot(...a.map((v, i) => v - h.dir[i])) < 0.1) fail(`${name}: the streamer does not follow a drag`); await page.mouse.up(); await waitHeld(false, 'letting go of the glass keeps the streamer'); }
      else { const fire = (type, x, y) => page.evaluate(([type, x, y]) => document.getElementById('view').dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })), [type, x, y]); await fire('pointerdown', ...at); await waitHeld(true, 'a finger on the glass gets no streamer'); if ((await held())?.drawn) fail(`${name}: a finger is drawn under the visitor's own`); await fire('pointermove', at[0] - 60, at[1] - 30); await fire('pointerup', at[0] - 60, at[1] - 30); await waitHeld(false, 'lifting the finger keeps the streamer'); } }
    // the three electrons
    await stops[3].click(); await landed(3); { const said = new Set(); for (const b of await page.$$('#tries button')) { await b.click(); await frame(); if (await b.getAttribute('aria-pressed') !== 'true') fail(`${name}: an energy button does not show that it is on`); said.add(await text('capTitle')); if ((await state()).q > 1) fail(`${name}: an energy button does not start a new try`); } if (said.size !== 3) fail(`${name}: the three electrons do not have their own words`); } await fits('with an electron on its way');
    await page.evaluate(() => { window.__plasma.st.play = false; });

    // a streamer's glow: the closed form in the shader against the sum it stands for
    if (name === 'desktop') {
      const worst = await page.evaluate(async () => {
        const src = [...document.querySelectorAll('link[rel=modulepreload]')].map((l) => l.href).find((h) => /look\.js/.test(h)), { GLOW } = await import(src), gl = document.createElement('canvas').getContext('webgl2'); gl.getExtension('EXT_color_buffer_float');
        const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram();
        gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}'));
        gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; out vec4 o; ${GLOW}
float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() { float n = floor(gl_FragCoord.x) + 200.0 * floor(gl_FragCoord.y) + 1.0, y, b, a = 0.05 + 0.1 * h(n + 0.1); vec3 p = vec3(h(n), h(n + 0.2), h(n + 0.3)) - 0.5, q = vec3(h(n + 0.4), h(n + 0.5), h(n + 0.6)) - 0.5, d = normalize(vec3(h(n + 0.7) - 0.5, h(n + 0.8) - 0.5, -1.5)), e = vec3(0.0, 0.0, 3.0);
  float got = piece(e, d, p, q, a, y, b), s = 0.0; for (int i = 0; i < 2000; i++) { vec3 c = p + (q - p) * (float(i) + 0.5) / 2000.0 - e; vec3 m = c - d * dot(c, d); s += pow(1.0 + dot(m, m) / (a * a), -2.5); } s *= length(q - p) / a / 2000.0; o = vec4(got, s, 0.0, 1.0); }`));
        gl.linkProgram(p); gl.useProgram(p); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 40, 10); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, 40, 10); gl.drawArrays(gl.TRIANGLES, 0, 3); const out = new Float32Array(1600); gl.readPixels(0, 0, 40, 10, gl.RGBA, gl.FLOAT, out);
        let w = 0, top = 0; for (let i = 0; i < 1600; i += 4) { w = Math.max(w, Math.abs(out[i] - out[i + 1])); top = Math.max(top, out[i + 1]); } return [w, top];
      });
      if (!(worst[1] > 0.5) || !(worst[0] < 0.01)) fail(`${name}: the glow of a streamer is off by ${worst[0].toFixed(4)} (of up to ${worst[1].toFixed(2)})`);
    }

    await stops[0].click(); await landed(0); await frame();
    // a press on the Zoom line glides there; the arrow keys and the Play button work from the keyboard
    const r = await page.$eval('#zoom', (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }), want = (r[2] * 0.6 - 9) / (r[2] - 18) * 3;
    if (width < 600) await page.touchscreen.tap(r[0] + r[2] * 0.6, r[1] + r[3] / 2); else await page.mouse.click(r[0] + r[2] * 0.6, r[1] + r[3] / 2);
    if (motion !== 'reduce') { const z = (await state()).z; if (z > want * 0.8) fail(`${name}: a press on the Zoom line jumped to ${z} instead of gliding`); }
    await page.waitForFunction((w) => Math.abs(window.__plasma.st.z - w) < 0.12, want, { timeout: 60000 }).catch(() => fail(`${name}: a press on the Zoom line did not go to ${want.toFixed(2)}`));
    await put(1); await page.focus('#zoom'); await page.keyboard.press('ArrowRight'); await frame(); if (!((await state()).z > 1)) fail(`${name}: the arrow key did not move the Zoom slider`);
    if (!/One flash, slowed .*scale bar/.test(await page.getAttribute('#zoom', 'aria-valuetext'))) fail(`${name}: the Zoom slider has no spoken value`);
    await page.focus('#play'); await page.keyboard.press('Space'); await page.waitForFunction((t) => window.__plasma.st.t > t, (await state()).t, { timeout: 60000 }).catch(() => fail(`${name}: Space on Play did not start time`));

    // the zoom and time never move in the same frame
    if (name === 'desktop') {
      await page.evaluate(() => { const d = window.__plasma.drawn; let z = d.z, t = d.t; window.__both = 0; window.__watch = true; const tick = () => { if (d.z !== z && d.t !== t) window.__both++; z = d.z; t = d.t; if (window.__watch) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      await page.evaluate(() => { window.__plasma.st.play = true; }); await stops[3].click(); await page.waitForTimeout(500); const a = await state(); await page.waitForTimeout(300); const b = await state();
      if (b.t !== a.t && b.z !== 3) fail(`${name}: time ran during a flight between scales`);
      await landed(3); await page.waitForFunction((t) => window.__plasma.st.t > t, b.t, { timeout: 60000 }).catch(() => fail(`${name}: time did not go on after the flight`));
      await page.focus('#zoom'); for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(40); }
      const both = await page.evaluate(() => { window.__watch = false; return window.__both; }); if (both) fail(`${name}: the zoom and time moved together in ${both} frames`);
    }
    await page.keyboard.press('Space'); await page.goto('about:blank'); await page.goto(base + '?res=0.2#z=2.5'); await opened(page); await page.waitForFunction(() => window.__plasma, null, { timeout: 60000 });
    if ((await state()).z !== 2.5) fail(`${name}: a link to #z=2.5 opened at ${(await state()).z}`);
    await page.evaluate(() => { location.hash = '#z=nonsense'; }); await frame(); if (!isFinite((await state()).z)) fail(`${name}: a broken link broke the zoom`);
  }

  if (part === 'sweep') {
    const sweep = async (what, list, how) => {      // how: 'zoom' (time stands still) or 'time' (a sixtieth of a second a step)
      const r = await page.evaluate(([list, how]) => {
        window.requestAnimationFrame = () => 0; const J = window.__plasma, c = document.getElementById('view'), s = document.createElement('canvas'); s.width = 64; s.height = 40; J.st.play = true;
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
      if (how === 'time' && !what.endsWith(' 0.6') && !(Math.max(...d.map((q) => q[0])) > 0)) fail(`${name}: nothing moves during ${what}`);
      console.log(`  ${name}: ${what}: ${d.length} steps, largest change ${Math.max(...d.map((q) => q[0])).toFixed(1)}`);
    };
    const step = quick || name === 'phone' ? 0.02 : 0.01, list = Array.from({ length: Math.round(3 / step) + 1 }, (_, i) => i * step);
    for (const t of quick || name === 'phone' ? [4.6] : [4.6, 20]) { await page.evaluate((t) => window.__plasma.set(0, { ph: t }), t); await sweep(`a zoom in at ${t} µs`, list, 'zoom'); }
    for (const z of [0, 0.6, 1, 1.5, 2, 2.4, 3]) { await page.evaluate((z) => window.__plasma.set(z, z > 1.4 ? { at: -0.05 } : { ph: 4 }), z); await sweep(`half a second at zoom ${z}`, Array.from({ length: 30 }, (_, i) => i), 'time'); }
    await fits('at the end');
  }
  await page.close();
}
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : `plasma page (${sizes.map((s) => s[0]).join(', ')}; ${parts.join(', ')}): all checks passed`);
process.exit(fails ? 1 : 0);
