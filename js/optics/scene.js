// A night scene as the sensor records it, for the inset: white stars, two of them close together,
// and a lit window. Every point of the scene is spread into the spot the traced rays make, so a
// soft lens gives soft stars and a lens that separates the wavelengths gives coloured fringes.
// The spot has the width that the wave nature of light gives it too (spot.js). Nothing is blurred by a
// made-up amount. Brightness is compressed so a faint smear still shows.

import { roundSpot, glow } from './spot.js';

const scratch = document.createElement('canvas');

// Positions in thirty-seconds of the inset's height (so 3.2 is a tenth of it) from the top left; the last number is brightness.
const STARS = [[0.5, 0.45, 3], [1.5, 0.3, 1.5], [2.65, 0.55, 3], [0.9, 1.15, 2.5], [1.7, 1.15, 2.5], [0.45, 1.85, 1.5], [2.6, 1.3, 1.2]];
const PANES = [[1.78, 1.85], [2.36, 1.85], [1.78, 2.36], [2.36, 2.36]];      // the top left corners of the window's panes
const NARROW = [[0.45, 0.4, 3], [1.15, 0.85, 2], [0.4, 1.45, 2.5], [1.2, 1.45, 2.5], [0.8, 2.1, 1.5]];

// Spread a picture (`ch` numbers for each of W × H pixels) by a Gaussian, sx pixels across and sy up
// and down. Light spread past the picture's edge is lost. A spread under a quarter of a pixel is left out.
export function gauss(a, W, H, ch, sx, sy) {
  for (const [sigma, across] of [[sx, true], [sy, false]]) {
    if (!(sigma >= 0.25)) continue;
    const r = Math.min(60, Math.ceil(3 * sigma)), ker = new Float32Array(2 * r + 1);
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += (ker[i + r] = Math.exp(-i * i / (2 * sigma * sigma)));
    for (let i = 0; i < ker.length; i++) ker[i] /= sum;
    const src = a.slice(), n = across ? W : H, lines = across ? H : W, step = (across ? 1 : W) * ch, line = (across ? W : 1) * ch;
    for (let l = 0; l < lines; l++) for (let i = 0; i < n; i++) {
      const lo = Math.max(-r, -i), hi = Math.min(r, n - 1 - i), at = l * line + i * step;
      for (let c = 0; c < ch; c++) {
        let v = 0;
        for (let j = lo; j <= hi; j++) v += ker[j + r] * src[at + j * step + c];
        a[at + c] = v;
      }
    }
  }
  return a;
}

// Draw into the box (x, y, w, h: CSS pixels). `kinds` lists the kinds of light that land there (see spot.js), in
// device pixels. `up`: only an up-and-down slice of the light was traced, so each star is smeared up and down only,
// by one kind of light whose `sigma` is its spread across and up. `narrow` is a panel half as wide, with no window.
export function drawScene(g, x, y, w, h, dpr, kinds, { narrow, up } = {}) {
  const W = Math.max(4, Math.round(w * dpr)), H = Math.max(4, Math.round(h * dpr)), u = H / 3.2, out = new Float32Array(W * H * 3);
  const dot = Math.max(0.9, 0.03 * u), soft = dot / Math.SQRT2;           // a star is drawn as a small round dot, so that it can be seen at all
  const add = (px, py, R, light) => {
    const x0 = Math.max(0, Math.ceil(px - R)), x1 = Math.min(W - 1, Math.floor(px + R)), y0 = Math.max(0, Math.ceil(py - R)), y1 = Math.min(H - 1, Math.floor(py + R));
    for (let j = y0; j <= y1; j++) for (let i = x0, o = (j * W + x0) * 3; i <= x1; i++, o += 3) light(i - px, j - py, o);
  };
  if (up) {
    const { rays, rgb, sigma } = kinds[0], sx = Math.hypot(sigma[0], soft), sy = Math.hypot(sigma[1], soft), n = 2 * H + 1, col = new Float64Array(n);
    let tot = 0; for (const [, wt] of rays) tot += wt;
    for (const [d, wt] of rays) for (let i = Math.max(0, Math.floor(H - d - 4 * sy)); i <= Math.min(n - 1, H - d + 4 * sy); i++) col[i] += wt / tot * Math.exp(-((i - H + d) ** 2) / (2 * sy * sy)) / (Math.sqrt(2 * Math.PI) * sy);
    let far = 0; col.forEach((v, i) => { if (v > 1e-7) far = Math.max(far, Math.abs(i - H)); });
    for (const [px, py, b] of NARROW) add(px * u, py * u, Math.max(far, 4 * sx), (dx, dy, o) => {
      if (Math.abs(dx) > 4 * sx) return;
      const v = b * Math.PI * dot * dot * (col[Math.round(dy) + H] || 0) * Math.exp(-dx * dx / (2 * sx * sx)) / (Math.sqrt(2 * Math.PI) * sx);
      for (let c = 0; c < 3; c++) out[o + c] += v * rgb[c];
    });
  } else {
    // how far the light of a point reaches, as far as the panel is wide
    let far = 0; for (const k of kinds) for (const [r] of k.rays) far = Math.max(far, r + 4 * k.sigma);
    const reach = Math.ceil(Math.min(far, Math.hypot(W, H)) + 4 * soft);
    const star = roundSpot(kinds.map((k) => ({ ...k, sigma: Math.hypot(k.sigma, soft) })), reach, 0.5);
    for (const [px, py, b] of narrow ? NARROW : STARS) add(px * u, py * u, reach, (dx, dy, o) => {
      const r = Math.hypot(dx, dy); if (r >= reach) return;
      for (let c = 0; c < 3; c++) out[o + c] += b * Math.PI * dot * dot * glow(star, r, c);
    });
    if (!narrow) {
      // The window, four lit panes. What a pane gives a pixel is the spot's light added up over the pane, and
      // a running sum of the spot over a square gives that for any rectangle from four of its corners.
      const plain = roundSpot(kinds.map((k) => ({ ...k, sigma: Math.max(0.5, k.sigma) })), reach, 0.5), R = Math.min(reach, Math.max(W, H)), n = 2 * R + 1, sum = new Float64Array((n + 1) * (n + 1) * 3);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const r = Math.hypot(i - R, j - R), o = ((j + 1) * (n + 1) + i + 1) * 3, a = o - 3, b = o - (n + 1) * 3;
        for (let c = 0; c < 3; c++) sum[o + c] = (r < reach ? glow(plain, r, c) : 0) + sum[a + c] + sum[b + c] - sum[b - 3 + c];
      }
      const hold = (v) => Math.min(n, Math.max(0, v)), wide = Math.round(0.44 * u), tall = Math.round(0.4 * u);
      for (const [px, py] of PANES) {
        const L = Math.round(px * u), T = Math.round(py * u);
        for (let j = 0; j < H; j++) {
          const v0 = hold(T - j + R), v1 = hold(T + tall - j + R); if (v0 === v1) continue;
          for (let i = 0; i < W; i++) {
            const u0 = hold(L - i + R), u1 = hold(L + wide - i + R); if (u0 === u1) continue;
            const o = (j * W + i) * 3, a = (v0 * (n + 1) + u0) * 3, b = (v0 * (n + 1) + u1) * 3, d = (v1 * (n + 1) + u0) * 3, e = (v1 * (n + 1) + u1) * 3;
            for (let c = 0; c < 3; c++) out[o + c] += 0.75 * (sum[e + c] - sum[d + c] - sum[b + c] + sum[a + c]);
          }
        }
      }
    }
  }
  if (scratch.width !== W || scratch.height !== H) { scratch.width = W; scratch.height = H; }
  const sc = scratch.getContext('2d'), img = sc.createImageData(W, H), d = img.data, tone = (v) => Math.sqrt(Math.min(1, Math.max(0, v)));
  for (let i = 0, j = 0; i < d.length; i += 4) { d[i] = 7 + 248 * tone(out[j++]); d[i + 1] = 11 + 244 * tone(out[j++]); d[i + 2] = 24 + 231 * tone(out[j++]); d[i + 3] = 255; }
  sc.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(scratch, x, y, w, h);
}
