// What the screen shows in the candle challenges. The candle is drawn at the size and place the
// traced light gives it (from where the ray through the middle of the opening lands, for its tip
// and for its foot), then every point of it is spread into the spot that the traced rays make, and
// once more by the width the wave nature of light gives the spot. Nothing is blurred by a made-up
// amount. Light that misses the screen is missing from the picture. The picture is as bright as the
// model says (it dims as the hole shrinks and as the picture grows), but compressed, so that a dim
// picture can still be seen.

import { roundSpot, glow } from './spot.js';

// The candle: the one on the bench and the one in the picture are the same drawing. Its light is in linear red,
// green and blue, where 1 is about as bright as a screen can show. A flame is far brighter than the wax it lights:
// by about 12 times near the top of the wax, and more further down. So in a blurred picture it is mostly the flame that shows.
const FLAME = [3.6, 1.7, 0.4], CORE = [6, 4.6, 2.4], WAX = [[0.3, 0.22, 0.13], [0.09, 0.066, 0.042]], WICK = [0.02, 0.014, 0.01], PEAK = 6;
// A brightness as the screen shows it: compressed, so that the brightest parts keep their color and the dim ones can be seen.
const shown = (v) => Math.sqrt(1 - Math.exp(-v));
const lit = (c) => `rgb(${c.map((v) => Math.round(255 * shown(v)))})`;
// Draws the candle in millimeters, y up, with the tip of the flame at y = tip and the foot at −tip. `paint` turns a brightness into a fill.
export function drawCandle(g, tip, paint = lit) {
  const top = tip - 6.8, wax = g.createLinearGradient(0, top, 0, -tip);
  wax.addColorStop(0, paint(WAX[0])); wax.addColorStop(1, paint(WAX[1]));
  g.fillStyle = wax; g.fillRect(-1.6, -tip, 3.2, top + tip);
  g.fillStyle = paint(WICK); g.fillRect(-0.2, top, 0.4, 1.6);
  g.fillStyle = paint(FLAME); g.beginPath(); g.moveTo(0, tip);
  g.bezierCurveTo(0.5, tip - 1.8, 1.45, tip - 3, 1.45, tip - 4.5); g.bezierCurveTo(1.45, tip - 5.6, 0.8, tip - 6.1, 0, tip - 6.1);
  g.bezierCurveTo(-0.8, tip - 6.1, -1.45, tip - 5.6, -1.45, tip - 4.5); g.bezierCurveTo(-1.45, tip - 3, -0.5, tip - 1.8, 0, tip); g.fill();
  g.fillStyle = paint(CORE); g.beginPath(); g.ellipse(0, tip - 4, 0.7, 1.5, 0, 0, 7); g.fill();
}

const sharp = document.createElement('canvas'), scratch = document.createElement('canvas');

// `m` is the tally (hits as (height on the screen, weight, group) triples; groups 0 and 1 are the
// tip and the foot). `pic` gives the candle's half height and the screen's (mm), where the middle of
// the tip's light and of the foot's lands (`at`), whether the picture is too small to have a shape
// (`dot`), and how brightly each part of it is lit (`light`). `sigma` is the wave's Gaussian spread (mm).
export function drawPicture(g, x, y, w, h, dpr, m, pic, sigma = 0) {
  const A = m.groups[0], B = m.groups[1], ok = A && B && (A.w || B.w) && isFinite(pic.at[0]) && isFinite(pic.at[1]);
  const ca = ok ? pic.at[0] : 0, cb = ok ? pic.at[1] : 0, mag = (ca - cb) / (2 * pic.tip), mid = (ca + cb) / 2;
  // the spot: how far each ray lands from the middle of its point's light
  const rays = [];
  let tot = 0, r2 = 0, far = 0;
  const full = Math.round(h * dpr) / (2 * pic.half);                  // device pixels per mm of screen
  if (ok) for (let i = 0; i < m.hits.length; i += 3) {
    const r = Math.abs(m.hits[i] - (m.hits[i + 2] ? cb : ca)) * full, wt = m.hits[i + 1];
    rays.push([r, wt]); tot += wt; r2 += wt * r * r; far = Math.max(far, r);
  }
  rays.sort((p, q) => p[0] - q[0]);
  const f = Math.min(10, Math.max(1, Math.round(Math.sqrt(r2 / (tot || 1) + 2 * (sigma * full) ** 2) / 5)));   // a wide blur needs fewer pixels
  const W = Math.max(8, Math.round(w * dpr / f)), H = Math.max(8, Math.round(h * dpr / f)), S = full / f;
  // the sharp picture, its brightness stored as a square root and against the brightest part
  if (sharp.width !== W || sharp.height !== H) { sharp.width = W; sharp.height = H; }
  const s = sharp.getContext('2d', { willReadFrequently: true });
  s.setTransform(1, 0, 0, 1, 0, 0); s.fillStyle = '#000'; s.fillRect(0, 0, W, H);
  if (ok && pic.dot) {
    // too small to have a shape (the model says when): a dot, drawn just big enough to see
    s.fillStyle = 'rgb(255,190,110)'; s.beginPath(); s.arc(W / 2, H / 2 - mid * S, Math.max(1, 1.7 * dpr / f), 0, 7); s.fill();
  } else if (ok) {
    s.setTransform(mag * S, 0, 0, -mag * S, W / 2, H / 2 - mid * S);           // candle millimetres to pixels; a negative `mag` turns it over
    drawCandle(s, pic.tip, (c) => `rgb(${c.map((v) => Math.round(255 * Math.sqrt(v / PEAK)))})`);
  }
  // Every lit pixel of the sharp picture gives its light to the pixels around it, as the spot does.
  const src = s.getImageData(0, 0, W, H).data, out = new Float32Array(W * H * 3);
  const sg = Math.max(0.5, sigma * S), reach = far / f + 4 * sg, spot = roundSpot([{ rays: rays.map(([r, wt]) => [r / f, wt]), rgb: [1, 1, 1], sigma: sg }], reach, 0.25), R = Math.ceil(reach), n = 2 * R + 1;
  const ker = Float32Array.from({ length: n * n }, (_, i) => m.share * glow(spot, Math.hypot(i % n - R, Math.floor(i / n) - R), 0));      // only the light that landed
  for (let y0 = 0, i = 0; y0 < H; y0++) for (let x0 = 0; x0 < W; x0++, i += 4) {
    if (!(src[i] | src[i + 1] | src[i + 2])) continue;
    const c = [0, 1, 2].map((q) => PEAK * (src[i + q] / 255) ** 2), a = Math.max(0, x0 - R), b = Math.min(W - 1, x0 + R);
    for (let yy = Math.max(0, y0 - R); yy <= Math.min(H - 1, y0 + R); yy++) for (let xx = a, o = (yy * W + a) * 3, q = (yy - y0 + R) * n + a - x0 + R; xx <= b; xx++, q++) { const v = ker[q]; out[o++] += c[0] * v; out[o++] += c[1] * v; out[o++] += c[2] * v; }
  }
  if (scratch.width !== W || scratch.height !== H) { scratch.width = W; scratch.height = H; }
  const sc = scratch.getContext('2d'), img = sc.createImageData(W, H), d = img.data, gain = pic.light ** 0.6;
  for (let i = 0, j = 0; i < d.length; i += 4) {
    d[i] = 14 + 241 * shown(out[j++] * gain); d[i + 1] = 17 + 238 * shown(out[j++] * gain); d[i + 2] = 30 + 225 * shown(out[j++] * gain); d[i + 3] = 255;
  }
  sc.putImageData(img, 0, 0);
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, 8); g.clip();
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(scratch, x, y, w, h);
  g.restore();
}
