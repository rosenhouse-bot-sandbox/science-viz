// Refractive indices. Everything the game bends light with gets its index from here.
// Wavelengths are in nanometres in air.

// Sellmeier equation with the makers' published coefficients (C in µm²).
function sellmeier(B, C) {
  return (nm) => {
    const l2 = (nm / 1000) ** 2;
    let s = 1;
    for (let i = 0; i < B.length; i++) s += B[i] * l2 / (l2 - C[i]);
    return Math.sqrt(s);
  };
}

// Two-term Cauchy fit n = A + B/λ² through an index at 587.6 nm and an Abbe number. Used where no
// Sellmeier fit is to hand; it is right at the yellow line and close across the visible.
function cauchy(nd, V) {
  const inv2 = (nm) => 1 / (nm * nm);
  const B = (nd - 1) / V / (inv2(486.13) - inv2(656.27));
  const A = nd - B * inv2(587.56);
  return (nm) => A + B * inv2(nm);
}

export const AIR = { name: 'Air', n: () => 1 };          // air's index (1.0003) is taken as 1
export const BK7 = { name: 'Crown glass (N-BK7)',
  n: sellmeier([1.03961212, 0.231792344, 1.01046945], [0.00600069867, 0.0200179144, 103.560653]) };
export const F2 = { name: 'Flint glass (F2)',
  n: sellmeier([1.34533359, 0.209073176, 0.937357162], [0.00997743871, 0.0470450767, 111.886764]) };
// N-SF10, the lead-free glass, not the older leaded SF10: their curves differ a little.
export const NSF10 = { name: 'Dense flint (N-SF10)',
  n: sellmeier([1.62153902, 0.256287842, 1.64447552], [0.0122241457, 0.0595736775, 147.468793]) };
// Calcium fluoride crystal (Malitson 1963): very low dispersion, the "fluorite" of telephoto lenses.
export const CAF2 = { name: 'Fluorite (CaF2)',
  n: sellmeier([0.5675888, 0.4710914, 3.8484723], [0.050263605 ** 2, 0.1003909 ** 2, 34.649040 ** 2]) };
export const CR39 = { name: 'Spectacle plastic (CR-39)', n: cauchy(1.498, 58) };
// The "reduced eye": the whole eye's bending done by one surface into water-like fluid. n = 4/3.
export const EYE = { name: 'Eye (reduced model)', n: () => 4 / 3 };

export const GREEN = 550;      // the one wavelength the first levels trace

// Three wavelengths to stand for white light: the two lines opticians quote dispersion between
// (486 and 656 nm) and one between them. `rgb` is the colour each is drawn in, roughly as we see it.
export const WHITE = [{ nm: 486.13, rgb: [70, 130, 255] }, { nm: 546.07, rgb: [60, 225, 90] }, { nm: 656.27, rgb: [255, 70, 55] }];

// White light for the insets: fourteen wavelengths across what we see. `rgb` is what each adds to a screen's red,
// green and blue, in linear light. It is the CIE 1931 observer's color for that wavelength (the fits of Wyman, Sloan
// and Shirley, JCGT 2(2), 2013), scaled so that the fourteen in one place add up to white. A pure wavelength is more
// vivid than a screen can show, so some numbers are negative. They are added up before anything is cut off.
const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
const observer = (l) => [1.056 * lobe(l, 599.8, 0.0264, 0.0323) + 0.362 * lobe(l, 442.0, 0.0624, 0.0374) - 0.065 * lobe(l, 501.1, 0.0490, 0.0382),
  0.821 * lobe(l, 568.8, 0.0213, 0.0247) + 0.286 * lobe(l, 530.9, 0.0613, 0.0322), 1.217 * lobe(l, 437.0, 0.0845, 0.0278) + 0.681 * lobe(l, 459.0, 0.0385, 0.0725)];
const screen = ([X, Y, Z]) => [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z];
export const SPECTRUM = (() => {
  const L = Array.from({ length: 14 }, (_, i) => ({ nm: 420 + 20 * i, rgb: screen(observer(420 + 20 * i)) }));
  const sum = [0, 1, 2].map((c) => L.reduce((a, q) => a + q.rgb[c], 0));
  return L.map((q) => ({ nm: q.nm, rgb: q.rgb.map((v, c) => v / sum[c]) }));
})();

// The Abbe number: how little a glass's index varies with wavelength. Higher spreads less.
export const abbe = (mat) => (mat.n(587.56) - 1) / (mat.n(486.13) - mat.n(656.27));
