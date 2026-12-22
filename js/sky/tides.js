// The height of the sea at a gauge, as a sum of waves. Each wave keeps time with one part of the Sun's and Moon's motion; how big
// it is and how late it runs at a place depends on the shape of the sea, and is measured by the gauge there (places.js).
// Meters above the mean level of the sea.
const D = Math.PI / 180, { sin, cos } = Math;
// How many times each angle goes in: day (T, 15 degrees an hour), Moon's longitude (s), Sun's (h), the Moon's nearest point (p),
// the Sun's nearest point (q), and a fixed angle. The last word says how the slow 18.6 year swing of the Moon's orbit changes it.
const WAVES = {
  M2: [2, -2, 2, 0, 0, 0, 'M2'], S2: [2, 0, 0, 0, 0, 0, ''], N2: [2, -3, 2, 1, 0, 0, 'M2'], K2: [2, 0, 2, 0, 0, 0, 'K2'], L2: [2, -1, 2, -1, 0, 180, 'L2'], T2: [2, 0, -1, 0, 1, 0, ''],
  R2: [2, 0, 1, 0, -1, 180, ''], NU2: [2, -3, 4, -1, 0, 0, 'M2'], MU2: [2, -4, 4, 0, 0, 0, 'M2'], '2N2': [2, -4, 2, 2, 0, 0, 'M2'], LAM2: [2, -1, 0, 1, 0, 180, 'M2'], EP2: [2, -5, 4, 1, 0, 0, 'M2'],
  K1: [1, 0, 1, 0, 0, 90, 'K1'], O1: [1, -2, 1, 0, 0, 270, 'O1'], P1: [1, 0, -1, 0, 0, 270, ''], Q1: [1, -3, 1, 1, 0, 270, 'O1'], J1: [1, 1, 1, -1, 0, 90, 'J1'], S1: [1, 0, 0, 0, 0, 180, ''],
  M3: [3, -3, 3, 0, 0, 0, 'M2'], M4: [4, -4, 4, 0, 0, 0, 'M4'], MN4: [4, -5, 4, 1, 0, 0, 'M4'], MS4: [4, -2, 2, 0, 0, 0, 'M2'], M6: [6, -6, 6, 0, 0, 0, 'M6'],
  SA: [0, 0, 1, 0, 0, 0, ''], SSA: [0, 0, 2, 0, 0, 0, ''], MF: [0, 2, 0, 0, 0, 0, 'MF'], MM: [0, 1, 0, -1, 0, 0, 'MM'],
};
let slow = null;
function swing(t) {      // the slow angles, and what they do to each kind of wave; good for ten days
  const key = Math.floor(t / 864e6); if (slow && slow.key === key) return slow;
  const T = ((key + .5) * 864e6 - Date.UTC(2000, 0, 1, 12)) / 864e5 / 36525, N = (125.0445 - 1934.1363 * T) * D, p = (83.3532 + 4069.0137 * T) * D, c = cos(N), s = sin(N);
  const a = 1 - .2505 * cos(2 * p) - .1102 * cos(2 * p - N) - .0156 * cos(2 * p - 2 * N) - .037 * c, b = -.2505 * sin(2 * p) - .1102 * sin(2 * p - N) - .0156 * sin(2 * p - 2 * N) - .037 * s;
  const f = { '': [1, 0], M2: [1 - .037 * c, -2.1 * s * D], K1: [1.006 + .115 * c, -8.9 * s * D], O1: [1.009 + .187 * c, 10.8 * s * D], K2: [1.024 + .286 * c, -17.7 * s * D], J1: [1.013 + .198 * c, -12.9 * s * D],
    MF: [1.043 + .414 * c, -23.7 * s * D], MM: [1 - .13 * c, 0], L2: [Math.hypot(a, b), Math.atan2(b, a)] };
  f.M4 = [f.M2[0] ** 2, 2 * f.M2[1]]; f.M6 = [f.M2[0] ** 3, 3 * f.M2[1]];
  return (slow = { key, f });
}
export function seaLevel(gauge, t) {
  const d = (t - Date.UTC(2000, 0, 1, 12)) / 864e5, T = (d - .5) % 1 * 360, s = 218.3165 + 13.17639648 * d, h = 280.4665 + .98564736 * d, p = 83.3532 + .11140353 * d, q = 282.9384 + .0000470684 * d, f = swing(t).f;
  let z = 0;
  for (const k in gauge) { const w = WAVES[k], [size, late] = gauge[k], n = f[w[6]]; z += size * n[0] * cos((w[0] * T + w[1] * s + w[2] * h + w[3] * p + w[4] * q + w[5] - late) * D + n[1]); }
  return z;
}
