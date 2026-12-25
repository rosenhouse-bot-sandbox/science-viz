// Plasma globe: the physics. Lengths are in centimeters and times in microseconds unless a name says otherwise.
// Most numbers are measurements of a tabletop globe made at the Princeton Plasma Physics Laboratory
// (Campanell, Laird, Provost, Vasquez and Zweben 2010, PPPL-4485, doi 10.2172/973080), called "the report" below.
// Energy levels and neon's lines are from the NIST Handbook of Basic Atomic Spectroscopic Data, and xenon's lines from NIST's
// compilation (Saloman 2004, J. Phys. Chem. Ref. Data 33, 765). Both list strengths on the same rough scale.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- the globe. The gap from the ball to the glass is the report's 6 cm.
export const R_GLASS = 7.5, WALL = 0.2, R_BALL = 1.5, GAP = R_GLASS - R_BALL, WIDE = 0.1;      // WIDE: how wide a streamer looks, 1 mm
export const KILOVOLTS = 5, KHZ = 26, MILLIAMPS = 1, TORR = 740, PERIOD = 1000 / KHZ;          // PERIOD: one cycle, 38 µs

// ---- one cycle of the voltage. Its shape was picked up by an antenna beside the ball (the report's figure 7a), read off the
// printed trace. 1 is the peak. Time starts where the voltage starts to jump.
export const WAVE = [[0, -0.63], [0.9, -0.54], [2.2, -0.27], [3.7, 0.18], [5.3, 0.60], [6.8, 0.93], [7.8, 1], [9.3, 0.97], [11.2, 0.72], [13.4, 0.41], [15.6, 0.30], [17.4, 0.41], [18.8, 0.455], [20.5, 0.37], [23, 0.22], [26.2, 0.07], [29.3, -0.12], [32.4, -0.28], [34.9, -0.42], [37, -0.55]];
export function voltage(ph) {
  const n = WAVE.length, at = (i) => { const q = Math.floor(i / n), w = WAVE[i - q * n]; return [w[0] + q * PERIOD, w[1]]; };
  ph = ((ph % PERIOD) + PERIOD) % PERIOD; let i = n - 1; while (i > 0 && WAVE[i][0] > ph) i--;
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], h = c[0] - b[0], t = (ph - b[0]) / h, m1 = (c[1] - a[1]) / (c[0] - a[0]) * h, m2 = (d[1] - b[1]) / (d[0] - b[0]) * h;
  return b[1] * (2 * t * t * t - 3 * t * t + 1) + m1 * (t * t * t - 2 * t * t + t) + c[1] * (3 * t * t - 2 * t * t * t) + m2 * (t * t * t - t * t);
}

// ---- the tip. It sets out from the ball about 2 µs after the voltage starts to jump. Its mean speed across the gap is 13 km/s,
// and it slows on the way out: the report's light sensors were passed at 1.7 and then 3.6 µs apart.
export const LAUNCH = 2.0, SPEED_KMS = 13;
const V0 = SPEED_KMS * 0.1 * 2 * Math.LN2;                                     // cm/µs at the ball; half as much at the glass
export const tipSpeed = (r) => V0 * (1 - 0.5 * clamp((r - R_BALL) / GAP, 0, 1));      // cm/µs, by the distance from the middle of the globe
export const CROSS = GAP / (SPEED_KMS * 0.1);                                  // µs for a straight streamer

// ---- the light from one place on a streamer, dt µs after the tip got there: brightest as the tip passes, then dying away in about
// 2.3 µs (the report's sensors), with a faint tail. Each part is [how much, how many µs it lasts].
export const LIGHT = [[3.0, 0.08], [0.95, 2.3], [0.05, 8]], RISE = 0.012;
export const light = (dt, rise = RISE) => (dt > 0 ? 1 - 0.5 * Math.exp(-dt / rise) : 0.5 * Math.exp(dt / rise)) * LIGHT.reduce((s, [k, tau]) => s + k * Math.exp(-Math.max(dt, 0) / tau), 0);

// ---- how many electrons are free. The current through a streamer, the speed the electrons drift at and the width give it.
export const DRIFT_KMS = 4;                                                    // electrons in neon at a field of about 0.4 Td (Boyle et al. 2014, table II). The field in the streamer was not measured.
export const PER_CM3 = 101325 * TORR / 760 / (1.380649e-23 * 300) / 1e6;       // atoms in a cubic centimeter of the gas
export const FREE_CM3 = MILLIAMPS * 1e-3 / 2 / (1.602177e-19 * DRIFT_KMS * 1e5 * Math.PI * (WIDE / 2) ** 2);      // half a milliamp in a streamer that nobody touches
export const ONE_IN = PER_CM3 / FREE_CM3;                                      // one atom in this many has lost an electron
export const SPACING_NM = Math.cbrt(1 / PER_CM3) * 1e7;                        // from one atom to the next

// ---- the atoms: energies in eV (NIST)
const CM = 1 / 8065.544;
export const XE = { first: 67067.547 * CM, lit: 89162.355 * CM, low: 68045.156 * CM, free: 97833.787 * CM, line: 473.4152, r: 0.216 };      // r: van der Waals radius, nm
export const NE = { first: 134041.84 * CM, lit: 149657.04 * CM, free: 173929.75 * CM, r: 0.154 };      // lit: the level that its strong red line, 640 nm, starts from
export const LIFE_NS = 40;                                                     // how long the atom stays excited; levels like this one last some tens of ns
export const speedOf = (eV) => Math.sqrt(2 * eV * 1.602177e-19 / 9.109384e-31) * 1e-6;      // of an electron, nm per femtosecond
export const WAVELENGTH_NM = 1239.842 / (XE.lit - XE.low);                     // the light's wavelength, from the two levels it falls between

// ---- the color of the light, from the lines that each gas gives off (NIST: wavelength in nm, strength), through the eye's response
export const LINES = {
  xe: [[450.10, 50], [452.47, 40], [458.27, 30], [462.43, 100], [467.12, 200], [469.10, 10], [469.70, 30], [473.42, 60], [479.26, 15], [480.70, 50], [482.97, 40], [484.33, 30], [491.65, 50], [492.32, 50], [502.83, 20]],
  ne: [[585.25, 200], [588.19, 100], [594.48, 50], [603.00, 100], [607.43, 100], [609.62, 30], [614.31, 100], [616.36, 100], [621.73, 100], [626.65, 100], [633.44, 100], [638.30, 100], [640.22, 200], [650.65, 150], [659.90, 100], [667.83, 50]],
};
const lobe = (w, m, a, b) => Math.exp(-0.5 * ((w - m) * (w < m ? a : b)) ** 2);      // the CIE 1931 curves as fitted by Wyman, Sloan and Shirley (2013)
export const eye = (w) => [1.056 * lobe(w, 599.8, 0.0264, 0.0323) + 0.362 * lobe(w, 442.0, 0.0624, 0.0374) - 0.065 * lobe(w, 501.1, 0.0490, 0.0382),
  0.821 * lobe(w, 568.8, 0.0213, 0.0247) + 0.286 * lobe(w, 530.9, 0.0613, 0.0322), 1.217 * lobe(w, 437.0, 0.0845, 0.0278) + 0.681 * lobe(w, 459.0, 0.0385, 0.0725)];
export function colorOf(lines) {      // linear sRGB with the strongest part 1. A screen cannot show a pure line, so what falls below 0 is lifted by adding white.
  const X = [0, 0, 0]; for (const [w, k] of lines) eye(w).forEach((v, i) => { X[i] += k * v; });
  const c = [3.2406 * X[0] - 1.5372 * X[1] - 0.4986 * X[2], -0.9689 * X[0] + 1.8758 * X[1] + 0.0415 * X[2], 0.0557 * X[0] - 0.2040 * X[1] + 1.0570 * X[2]], lo = Math.min(0, ...c), hi = Math.max(...c) - lo;
  return c.map((v) => (v - lo) / hi);
}
export const XE_LIGHT = colorOf(LINES.xe), NE_LIGHT = colorOf(LINES.ne);
// how much of a streamer's light is neon's, along it (0 at the ball, 1 at the glass): blue most of the way and red where it meets the glass, as the report describes
export const neonAt = (u) => 0.08 + 0.50 * smooth(0.66, 0.98, u) + 0.20 * (1 - smooth(0, 0.10, u));

// ---- what an electron does to the atoms it meets (the last scale). It glances off a neon atom, then hits a xenon atom.
// Times are in femtoseconds from when it comes in, places in nm from the xenon atom.
export const ENERGIES = [5, 11.5, 15];
export const outcome = (eV) => (eV < XE.first ? 'bounce' : eV < XE.lit ? 'dark' : eV < XE.free ? 'light' : 'free');
