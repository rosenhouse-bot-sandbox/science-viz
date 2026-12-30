// Colored shadows: the chart in the panel. In the lamps: how far an electron falls in each one's crystal, and the wave that it makes. From the room on: the light at the chosen place, by wavelength.
import * as M from './model.js?v=80a78aef';
const { mix, clamp } = M, SIZE = { w: 672, h: 206 }, DIM = 'rgba(234,240,255,.30)', TEXT = '#D5DDF3';
// the screen's nearest color to light of one wavelength
export function hueOf(nm) { const f = clamp((nm - 400) / 5, 0, M.N - 1.001), k = Math.floor(f), xyz = [0, 1, 2].map((c) => mix(M.TABLE[k][c], M.TABLE[k + 1][c], f - k)); let c = M.toScreen(xyz); const y = Math.max(0, M.dot(c, M.LUM)), lo = Math.min(...c); if (lo < 0) c = c.map((v) => Math.max(0, y + (v - y) * y / (y - lo))); const m = Math.max(...c, 1e-6); return c.map((v) => v / m); }
export const FALL = 46, NM_PX = 0.108;      // how the falls and the waves are drawn: dots for each electron volt and for each nanometer, the same for all three lamps
export function chart(cv) {
  const g = cv.getContext('2d'); cv.width = SIZE.w; cv.height = SIZE.h; const font = (s) => { g.font = `500 ${s}px 'JetBrains Mono',ui-monospace,Menlo,monospace`; }, B = 168;
  const peak = Math.max(...M.NM.map((nm) => Math.max(...[0, 1, 2].map((i) => M.spectrumOf(i, nm)))));
  function falls(i, o) {      // o.left: how much of its energy the falling electron still has
    M.LAMPS.forEach((l, k) => {
      const x = 8 + 226 * k, here = k === o.lamp, c = M.css(hueOf(l.nm)), low = 158, high = low - FALL * M.drop(k), left = here ? o.left : 1, y = mix(low, high, left), out = i ? 1 : 1 - left; g.globalAlpha = here ? 1 : 0.42; g.lineWidth = 3; g.strokeStyle = TEXT; g.beginPath(); for (const q of [low, high]) { g.moveTo(x, q); g.lineTo(x + 58, q); } g.stroke();
      g.strokeStyle = g.fillStyle = c; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 29, high + 12); g.lineTo(x + 29, low - 14); g.stroke(); g.beginPath(); g.moveTo(x + 29, low - 5); g.lineTo(x + 22, low - 18); g.lineTo(x + 36, low - 18); g.fill();
      g.strokeStyle = TEXT; g.lineWidth = 2.5; g.beginPath(); g.arc(x + 29, low, 8, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 29, y, 7, 0, 7); g.fill();
      const mid = (low + high) / 2; g.strokeStyle = c; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); for (let q = 0; q <= 136; q += 2) { const v = mid - 22 * (here ? out : 1) * Math.sin(2 * Math.PI * q / (l.nm * NM_PX)); if (q) g.lineTo(x + 72 + q, v); else g.moveTo(x + 72, v); } g.stroke();
      font(21); g.fillStyle = TEXT; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(`${M.drop(k).toFixed(2)} eV`, x, 196); g.textAlign = 'right'; g.fillText(`${l.nm} nm`, x + 208, 196);
    }); g.globalAlpha = 1;
  }
  // o: { a: how much of each lamp's light is here, full: how much there would be with nothing in the way, lamp, left }
  return (i, o) => {
    g.clearRect(0, 0, SIZE.w, SIZE.h); if (i < 2) return falls(i, o); const sum = (a) => (nm) => a.reduce((s, v, k) => s + v * M.spectrumOf(k, nm), 0) / peak / M.FULL, L = 16, R = 656, H = 156, at = (nm) => mix(L, R, (nm - 400) / 300);
    g.strokeStyle = DIM; g.lineWidth = 2; g.beginPath(); g.moveTo(L, B); g.lineTo(R, B); g.stroke(); font(21); g.fillStyle = TEXT; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; for (let nm = 400; nm <= 700; nm += 50) g.fillText(nm, clamp(at(nm), L + 18, R - 18), B + 27);
    const fill = g.createLinearGradient(L, 0, R, 0), f = sum(o.a); for (let nm = 400; nm <= 700; nm += 10) fill.addColorStop((nm - 400) / 300, M.css(hueOf(nm))); g.fillStyle = fill; g.globalAlpha = 0.95; g.beginPath(); g.moveTo(L, B); for (let nm = 400; nm <= 700; nm += 1.5) g.lineTo(at(nm), B - H * f(nm)); g.lineTo(R, B); g.closePath(); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = TEXT; g.lineWidth = 2.5; g.setLineDash([6, 7]); o.full.forEach((v, k) => { if (v < 0.02 || o.a[k] > 0.96 * v) return; g.beginPath(); let on = false; for (let nm = 400; nm <= 700; nm += 1.5) { const y = v * M.spectrumOf(k, nm) / peak / M.FULL; if (y < 0.004) { on = false; continue; } if (on) g.lineTo(at(nm), B - H * y); else g.moveTo(at(nm), B - H * y); on = true; } g.stroke(); }); g.setLineDash([]);
  };
}
