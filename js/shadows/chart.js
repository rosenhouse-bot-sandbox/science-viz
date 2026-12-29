// Colored shadows: the chart in the panel. For the first three scales, the light at the place looked at, by wavelength. For the last, what each kind of cone can catch and what it does catch.
import * as M from './model.js?v=aab0c94e';
const { mix, clamp } = M, SIZE = { w: 672, h: 206 }, DIM = 'rgba(234,240,255,.30)', TEXT = '#D5DDF3';
export const CONE_COLORS = ['#ffb463', '#52dda8', '#a59cff'];
// the screen's nearest color to light of one wavelength
export function hueOf(nm) { const f = clamp((nm - 400) / 5, 0, M.N - 1.001), k = Math.floor(f), xyz = [0, 1, 2].map((c) => mix(M.TABLE[k][c], M.TABLE[k + 1][c], f - k)); let c = M.toScreen(xyz); const y = Math.max(0, M.dot(c, M.LUM)), lo = Math.min(...c); if (lo < 0) c = c.map((v) => Math.max(0, y + (v - y) * y / (y - lo))); const m = Math.max(...c, 1e-6); return c.map((v) => v / m); }
export function chart(cv) {
  const g = cv.getContext('2d'); cv.width = SIZE.w; cv.height = SIZE.h; const font = (s) => { g.font = `500 ${s}px 'JetBrains Mono',ui-monospace,Menlo,monospace`; }, B = 168, top = 10;
  const axis = (L, R, step) => { g.strokeStyle = DIM; g.lineWidth = 2; g.beginPath(); g.moveTo(L, B); g.lineTo(R, B); g.stroke(); font(21); g.fillStyle = TEXT; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; for (let nm = 400; nm <= 700; nm += step) { const x = mix(L, R, (nm - 400) / 300); g.fillText(nm, clamp(x, L + 18, R - 18), B + 27); } };
  const area = (f, L, R, high, strong) => { const fill = g.createLinearGradient(L, 0, R, 0); for (let nm = 400; nm <= 700; nm += 10) fill.addColorStop((nm - 400) / 300, M.css(hueOf(nm))); g.fillStyle = fill; g.globalAlpha = strong; g.beginPath(); g.moveTo(L, B); for (let nm = 400; nm <= 700; nm += 1.5) g.lineTo(mix(L, R, (nm - 400) / 300), B - high * f(nm)); g.lineTo(R, B); g.closePath(); g.fill(); g.globalAlpha = 1; };
  const peak = Math.max(...M.NM.map((nm) => Math.max(...[0, 1, 2].map((i) => M.spectrumOf(i, nm)))));
  // o: { a: how much of each lamp's light is here, full: how much there would be with nothing in the way, one: a single wavelength or null, catches, white }
  return (i, o) => {
    g.clearRect(0, 0, SIZE.w, SIZE.h); const sum = (a) => (nm) => a.reduce((s, v, k) => s + v * M.spectrumOf(k, nm), 0) / peak / M.FULL;
    if (i < 3) {
      const L = 16, R = 656, H = 156; axis(L, R, 50); area(sum(o.a), L, R, H, 0.95); g.strokeStyle = TEXT; g.lineWidth = 2.5; g.setLineDash([6, 7]);
      o.full.forEach((v, k) => { if (v < 0.02 || o.a[k] > 0.96 * v) return; const l = M.LAMPS[k]; g.beginPath(); let on = false; for (let nm = 400; nm <= 700; nm += 1.5) { const y = v * M.spectrumOf(k, nm) / peak / M.FULL; if (y < 0.004) { on = false; continue; } const x = mix(L, R, (nm - 400) / 300); if (on) g.lineTo(x, B - H * y); else g.moveTo(x, B - H * y); on = true; } void l; g.stroke(); }); g.setLineDash([]); return;
    }
    const L = 16, R = 424, H = 142; axis(L, R, 100); if (o.one) { const x = mix(L, R, (o.one.nm - 400) / 300); g.fillStyle = M.css(hueOf(o.one.nm)); g.globalAlpha = 0.9; g.fillRect(x - 4, top, 8, B - top); g.globalAlpha = 1; } else area(sum(o.a), L, R, H, 0.55);
    for (let c = 0; c < 3; c++) { g.strokeStyle = CONE_COLORS[c]; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); for (let nm = 400; nm <= 700; nm += 3) { const x = mix(L, R, (nm - 400) / 300), y = B - H * M.chance(nm, c) / M.BEST[0]; if (nm === 400) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
    // the bars: 1 is what the kind catches from the wall when all three lamps light it as they do at the start
    const W = 44, tall = 90; g.strokeStyle = DIM; g.lineWidth = 2; g.beginPath(); g.moveTo(462, B); g.lineTo(660, B); g.stroke();
    for (let c = 0; c < 3; c++) { const x = 472 + c * 64, h = Math.min(1.6, o.catches[c] / o.white[c]) * tall; g.fillStyle = CONE_COLORS[c]; g.fillRect(x, B - h, W, h); g.strokeStyle = TEXT; g.lineWidth = 2.5; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(x - 6, B - tall); g.lineTo(x + W + 6, B - tall); g.stroke(); g.setLineDash([]); font(21); g.fillStyle = CONE_COLORS[c]; g.textAlign = 'center'; g.fillText(M.KINDS[c], x + W / 2, B + 27); }
    font(19); g.fillStyle = TEXT; g.textAlign = 'right'; g.fillText('white wall', 660, B - tall - 12);
  };
}
