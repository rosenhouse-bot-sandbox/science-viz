// Plays the machining on the workshop page and checks, from the picture alone, that the metal goes only where the tool
// is. Between two frames, as played, it looks for the points on the part that have gone, and measures how far each one
// was from the drawn cutter or bit as it moved from the one frame to the other. A part and a tool that are each right
// alone fail here if they are not right together: a cut that runs on while the bit is on the far side of its circle,
// or a groove that opens all round before the work has turned.
//
//   node tests/gears/contact.mjs                 # needs Node 22 and Playwright, installed outside the repository
//   node tests/gears/contact.mjs octa core       # only these shapes and parts (a minute or two each; run them side by side)
//   node tests/gears/contact.mjs cube4 core Face # and only the steps whose title starts like this
import { staleStamp } from '../stamp.mjs';
import { findChromium, opened, serve, SOFT_GL } from '../lib/serve.mjs';

{ const e = staleStamp('gears'); if (e) { console.error(e); process.exit(1); } }
const LIMIT = 0.12;                        // mm: how far from the tool metal may be when it goes (the steps in the drawn curves)
const SHAPES = ['cube4', 'octa'], PARTS = ['gear', 'core', 'spacer', 'screw'], args = process.argv.slice(2);
const pick = (all) => (all.some((x) => args.includes(x)) ? all.filter((x) => args.includes(x)) : all), title = args.find((x) => !SHAPES.includes(x) && !PARTS.includes(x)) || '';

const { server, base } = await serve({ at: 'gears/' });
let fails = 0; const fail = (what) => { fails++; console.log('FAIL ' + what); };
const browser = await findChromium().launch({ args: SOFT_GL });
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, reducedMotion: 'reduce' });
page.on('pageerror', (e) => fail(e.message));
await page.goto(base + 'make.html?res=0.25&look=0#v=make'); await opened(page);
await page.waitForFunction(() => window.__make?.cur && document.querySelector('#parts button'), null, { timeout: 120000 });
for (const shape of pick(SHAPES)) for (const part of pick(PARTS)) {
  await page.click(`#shapes button[data-id="${shape}"]`); await page.click(`#parts button[data-id="${part}"]`);
  const n = await page.evaluate(() => window.__make.cur.steps.length);
  for (let i = 0; i < n; i++) {
    const r = await page.evaluate(async ([i, title]) => {
      const { gone } = await import('/tests/gears/contact-page.js');
      const M = window.__make, c = M.cur, s = c.steps[i]; if (!s.s.title.startsWith(title)) return null;
      const segs = c.tl.segs.filter((g) => g.op === s.op && g.step === s.si && g.p.eng && g.p.k !== 'tap' && g.p.k !== 'thread'), tools = new Map();
      // the first pass of each tool, a later one and the last
      for (const g of segs) { const k = JSON.stringify(g.tool || g.p.tool || ''); if (!tools.has(k)) tools.set(k, []); tools.get(k).push(g); }
      const out = [];
      for (const list of tools.values()) for (const g of new Set([list[0], list[list.length >> 1], list[list.length - 1]])) {
        const e = g.p.eng || [0, 1], d = g.t1 - g.t0, a = g.t0 + e[0] * d, b = g.t0 + e[1] * d;
        // A cutter with many teeth takes a thin shaving with each. Its cut is drawn as all of them together leave it, so there
        // the metal may be up to one tooth's shaving ahead: the tooth before counts too.
        const teeth = { gearcutter: 14, saw: 48 }[(g.tool || g.p.tool || s.s.tool).type], tooth = teeth ? d / g.turns.n / teeth : 0, N = teeth ? 8 : 14; let points = 0, worst = { worst: 0 };
        for (let k = 0; k < N; k++) {
          // a frame, as played: a sixtieth of a second, wherever the edge happens to be (or the few frames in which a slow
          // feed takes off enough to see)
          const t = a + (b - a) * ((k + 0.5 + 0.3 * Math.sin(k * 7.1)) / N), h = Math.max(M.rateAt(t) / 60, (teeth ? 0.1 : 0.03) / g.p.feed), q = gone((x, places) => M.frame(x, false, places), t, Math.min(t + h, g.t1 - 1e-6), teeth ? 60 : 24, teeth ? { before: tooth, most: 150, thin: h * g.p.feed > 0.3 ? 0.03 : 0.015 } : {});
          points += q.points; if (q.worst > worst.worst) worst = { ...q, t };
        }
        out.push({ pass: g.pass + 1, points, ...worst });
      }
      return { title: s.s.title, out, threads: !segs.length };
    }, [i, title]);
    if (!r) continue;
    const w = r.out.reduce((a, q) => (q.worst > a.worst ? q : a), { worst: 0 });
    if (r.threads) continue;                            // (a thread is painted on: its metal is not drawn going)
    if (!r.out.some((q) => q.points)) fail(`${shape} ${part}, "${r.title}": no metal was seen to go`);
    for (const q of r.out) if (q.worst > LIMIT) fail(`${shape} ${part}, "${r.title}", pass ${q.pass}: metal goes ${q.worst >= 30 ? 'over 30' : q.worst.toFixed(2)} mm from the tool, at [${q.at}] (t ${q.t.toFixed(2)} s)`);
    console.log(`  ${shape} ${part}, "${r.title}": at most ${w.worst.toFixed(2)} mm from the tool (${r.out.map((q) => q.points).join(', ')} points)`);
  }
}
await browser.close(); server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
