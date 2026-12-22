// The spot that one point of light makes on the sensor, worked out from the traced rays and from the width
// that the wave nature of light gives it (trace.js). The insets put it at every star.
//
// On the axis of a round lens, a ray that lands r from the middle stands for a ring of that radius. The wave
// spreads each ring by a Gaussian, and a ring spread by a Gaussian has a formula: the light at a distance q is
// exp(−(q² + r²) / 2σ²) · I0(q·r / σ²) / (2πσ²). Between one ray and the next the light is spread evenly, so
// the spot is smooth however few rays are traced.

// exp(−x)·I0(x), x ≥ 0 (Abramowitz and Stegun 9.8.1 and 9.8.2).
export function i0e(x) {
  if (x < 3.75) { const t = (x / 3.75) ** 2; return Math.exp(-x) * (1 + t * (3.5156229 + t * (3.0899424 + t * (1.2067492 + t * (0.2659732 + t * (0.0360768 + t * 0.0045813)))))); }
  const t = 3.75 / x;
  return (0.39894228 + t * (0.01328592 + t * (0.00225319 + t * (-0.00157565 + t * (0.00916281 + t * (-0.02057706 + t * (0.02635537 + t * (-0.01647633 + t * 0.00392377)))))))) / Math.sqrt(x);
}

// The light at each distance from the middle of a round spot, in steps of `step` out to `reach`: red, green and
// blue for each. `kinds` lists the kinds of light: `rays`, (distance, weight) pairs in the order they cross the
// lens; `rgb`, the color it adds; `sigma`, its Gaussian spread. The light of a kind adds up to its rgb.
export function roundSpot(kinds, reach, step) {
  const n = Math.ceil(reach / step) + 2, out = new Float32Array(n * 3);
  for (const { rays, rgb, sigma } of kinds) {
    let tot = 0; const one = new Float64Array(n), s2 = sigma * sigma;
    const ring = (r, w) => {
      if (r > reach + 4 * sigma) return;
      const a = Math.max(0, Math.floor((r - 4 * sigma) / step)), b = Math.min(n - 1, Math.ceil((r + 4 * sigma) / step));
      for (let i = a; i <= b; i++) { const q = i * step; one[i] += w * Math.exp(-((q - r) ** 2) / (2 * s2)) * i0e(q * r / s2); }
    };
    for (let i = 0; i < rays.length; i++) {
      const [r1, w1] = rays[i], [r0, w0] = rays[i - 1] || rays[i];
      const m = i ? Math.min(400, Math.max(1, Math.ceil(Math.abs(r1 - r0) / (0.7 * sigma)))) : 1;
      for (let j = 0; j < m; j++) { const t = (j + 1) / m; ring(r0 + (r1 - r0) * t, (w0 + (w1 - w0) * t) / m); }
      tot += i ? w0 + (w1 - w0) * (m + 1) / (2 * m) : w1;
    }
    if (!tot) continue;
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] += one[i] / (tot * 2 * Math.PI * s2) * rgb[c];
  }
  return { n, step, at: out };
}
// The light of a round spot at a distance r, for color c.
export const glow = (spot, r, c) => { const i = r / spot.step, k = Math.floor(i); return k + 1 >= spot.n ? 0 : spot.at[k * 3 + c] + (spot.at[k * 3 + 3 + c] - spot.at[k * 3 + c]) * (i - k); };
