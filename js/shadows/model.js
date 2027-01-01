// Colored shadows: the room, the lamps, what is inside a lamp, and the light, as numbers. Nothing here draws. Lengths are in meters unless a name says otherwise.
// x runs to the right of someone who faces the wall, y runs up, and z runs from the wall (0) into the room.
import { EYE, FROM, STEP } from './colordata.js?v=8d01f04c';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---- the lamps. Three LED reflector lamps (PAR38, 12 cm across) in a bar near the ceiling behind the visitor. Seen by someone who faces the
// wall, the red one is on the right, the blue one in the middle and the green one on the left. 0, 1, 2 below are red, green, blue.
export const LAMPS = [{ name: 'red', nm: 630, wide: 17, side: 1 }, { name: 'green', nm: 525, wide: 32, side: -1 }, { name: 'blue', nm: 465, wide: 23, side: 0 }];      // the width is where the light has fallen to half
export const BAR = { y: 2.55, z: 3.0 }, LENS = 0.055, APART = 0.42, AIM = [0, 1.35, 0];      // how high and how far from the wall the lamps are; the radius that shines; how far apart; the place they all point at
export const lampAt = (i, apart = APART) => [LAMPS[i].side * apart, BAR.y, BAR.z];
export const WALL = { w: 3.4, h: 2.55, rho: 0.85 }, ROOM = { w: 7.2, d: 5.4, h: 3.0 };      // the white wall and its paint; the room round it
const HALF = 21 * Math.PI / 180, STRAY = 0.02;                                               // the beam has fallen to half this far off its middle; a little light goes wider
export const beam = (c) => (c <= 0 ? 0 : Math.pow(0.5, (Math.acos(Math.min(1, c)) / HALF) ** 2) * (1 - STRAY) + STRAY * c);      // c: the cosine of the angle off the middle
// how much of lamp i's light lands on a place p that faces n, with nothing in the way. 1 is what lands at AIM from the middle lamp.
const REF = (() => { const q = lampAt(2), d = sub(AIM, q); return -unit(d)[2] / dot(d, d); })();
export function lands(i, p, n, apart = APART) { const q = lampAt(i, apart), d = sub(p, q), r2 = dot(d, d), u = unit(d), c = -dot(u, n); return c <= 0 ? 0 : beam(dot(u, unit(sub(AIM, q)))) * c / r2 / REF; }
// Where on the wall lamp i throws the shadow of the point p, and how soft its edge is there.
export const shadowOf = (i, p, apart = APART) => { const q = lampAt(i, apart), k = q[2] / (q[2] - p[2]); return [q[0] + (p[0] - q[0]) * k, q[1] + (p[1] - q[1]) * k]; };
export const shift = (d, apart = APART) => apart * d / (BAR.z - d);      // from one lamp's shadow of a thing d from the wall to the next lamp's
export const blur = (d) => 2 * LENS * d / (BAR.z - d);
// The lamps are tipped down to face the wall at AIM, and the outer two are turned in. TIP: how far down, as a cosine and a sine. lensAt: the place on lamp i's lens that is a and b (-1 to 1) from its middle.
export const TIP = (() => { const d = unit(sub(AIM, [0, BAR.y, BAR.z])); return [-d[2], -d[1]]; })();
export const lensAt = (i, a, b, apart = APART) => { const f = frameOf(LAMPS[i].side, apart); return add(add(f.q, f.X, a * LENS), f.Y, b * LENS); };
// points spread evenly over a lamp's lens, for soft edges: n of them, as places across it (-1 to 1)
export const onLens = (n) => Array.from({ length: n }, (_, k) => { const r = Math.sqrt((k + 0.5) / n), a = k * 2.399963; return [r * Math.cos(a), r * Math.sin(a)]; });

// ---- light as a list of numbers: how much there is of each wavelength, every 5 nm from 400 to 700
export { EYE as TABLE };
export const N = EYE.length, NM = Array.from({ length: N }, (_, k) => FROM + k * STEP);
const FINE = 0.5;      // nm: an LED's peak is narrow, so what the eye makes of it is added up in fine steps
const at = (nm, c) => { const f = clamp((nm - FROM) / STEP, 0, N - 1 - 1e-9), k = Math.floor(f); return mix(EYE[k][c], EYE[k + 1][c], f - k); };
const peak = (l, nm) => { const w = l.wide / (2 * Math.sqrt(Math.log(2))); return Math.exp(-(((nm - l.nm) / w) ** 2)); };
const gather = (f, c) => { let s = 0; for (let nm = FROM; nm <= 700; nm += FINE) s += f(nm) * at(nm, c) * FINE; return s; };
const inv3 = (m) => { const [a, b, c, d, e, f, g, h, i] = m, k = 1 / (a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)); return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((v) => v * k); };
export const mul3 = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const toScreen = ([x, y, z]) => [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.2040 * y + 1.0570 * z];      // the screen's own red, green and blue, before its curve; below 0 where the screen has no such color
const WHITE = [0.9505, 1, 1.089];                                                        // the white of a screen
const raw = LAMPS.map((l) => [0, 1, 2].map((c) => gather((nm) => peak(l, nm), c)));      // each lamp's X, Y, Z for a peak of 1
// The lamps are set so that all three together look white when their sliders match: this much energy from each.
export const POWER = mul3(inv3([raw[0][0], raw[1][0], raw[2][0], raw[0][1], raw[1][1], raw[2][1], raw[0][2], raw[1][2], raw[2][2]]), WHITE);
export const XYZ = raw.map((v, i) => v.map((c) => c * POWER[i])), RGB = XYZ.map(toScreen);
export const spectrumOf = (i, nm) => POWER[i] * peak(LAMPS[i], nm);
export const light = (amount) => NM.map((nm) => amount.reduce((s, a, i) => s + a * spectrumOf(i, nm), 0));      // amount: how much of each lamp's light

// ---- brightness. All three sliders at START give LUX on the wall, about what three such lamps give at this distance.
export const START = 0.7, LUX = 100, FULL = 1 / START;      // amounts are counted so that 1 is a lamp at START
export const STRAY_WALL = 0.02;                              // light from the rest of the room that reaches even a full shadow, as a share of each lamp's light
const LUMENS = 683, PLANCK = 1.986e-16, C = 2.998e8;         // lumens in a watt of light at 555 nm; J nm, the energy of a photon times its wavelength; m/s
export { C };
// photons a second on each square meter of the wall at AIM, from each lamp at START
export const RAIN = LAMPS.map((_, i) => { let s = 0; for (let nm = FROM; nm <= 700; nm += FINE) s += spectrumOf(i, nm) * nm * FINE; return s * LUX / LUMENS / PLANCK; });

// ---- color: what the eye makes of the mix
export const rgbOf = (a) => [0, 1, 2].map((c) => a[0] * RGB[0][c] + a[1] * RGB[1][c] + a[2] * RGB[2][c]), LUM = [0.2126, 0.7152, 0.0722];
// What the screen shows for light this strong. First the nearest color that a screen has: the same hue and brightness, only paler. Then light too bright for the screen is held back.
export const EXPOSE = 0.68, KNEE = 0.72;      // how bright a wall lit by all three lamps at START is drawn (1 is the screen's brightest), and where holding back begins
export function onScreen(a) { let c = rgbOf(a).map((v) => v * EXPOSE); const y = Math.max(0, dot(c, LUM)), low = Math.min(...c); if (low < 0) c = c.map((v) => Math.max(0, y + (v - y) * y / (y - low))); const m = Math.max(...c); if (m > KNEE) c = c.map((v) => v * (KNEE + (1 - KNEE) * (1 - Math.exp(-(m - KNEE) / (1 - KNEE)))) / m); return c; }
export const curve = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
export const css = (c) => `rgb(${c.map((v) => Math.round(255 * curve(clamp(v)))).join(' ')})`;
export function lch(a) {      // lightness, colorfulness and hue (OKLab), against a wall lit by all three lamps at START
  const [x, y, z] = [0, 1, 2].map((c) => a[0] * XYZ[0][c] + a[1] * XYZ[1][c] + a[2] * XYZ[2][c]), l = Math.cbrt(0.8189330101 * x + 0.3618667424 * y - 0.1288597137 * z), m = Math.cbrt(0.0329845436 * x + 0.9293118715 * y + 0.0361456387 * z), s = Math.cbrt(0.0482003018 * x + 0.2643662691 * y + 0.6338517070 * z);
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s; return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}

// ---- inside a lamp. Everything is measured from the middle of the layer that gives light: s runs toward the glass, along the way the lamp points. The chip sits where a mirror of this
// shape turns its light straight forward, and the bumps on the glass spread it into the beam. The lamp's own sizes are the page's choice; the chip and its layers have ordinary sizes.
export const CUP = { f: 0.0095, r: 0.050, glass: 0.0623 };                      // the mirror's focal length and its radius at the front; from the chip to the glass
export const cupAt = (r) => r * r / (4 * CUP.f) - CUP.f;                          // how far forward the mirror is at radius r: 0 beside the chip, where r is 2 f
export const DIE = { w: 1e-3, thick: 150e-6, dome: 1.7e-3, base: 3.45e-3, board: 0.8e-3 };      // the chip, the clear drop over it, the ceramic square under it and how thick that is
// The chip's layers, in micrometers along s from the middle of the wells: the mirror, the p side, the wells, the n side with a rough face, then the clear drop.
export const LAYER = { mirror: -0.30, wells: -0.10, n: 0.10, face: 2.70, rough: 0.55 };
export const INDEX = [3.5, 2.43, 2.47], DROP = 1.41;                             // how many times slower light is in each lamp's crystal (AlGaInP, then GaN twice), and in the drop
export const drop = (i) => 1239.84 / LAMPS[i].nm;                                // electron volts: what an electron gives up to make light of this wavelength
export const train = (i) => 0.4413 * LAMPS[i].nm ** 2 / LAMPS[i].wide / (C * 1e-6);      // femtoseconds: how long a wave train is that has the lamp's band of wavelengths and no more
// The lamp's own directions in the room: X along the row of lamps, Y out of the plane that all three lamps' middles lie in, A the way it points. side: -1 to 1, along the row.
export function frameOf(side, apart = APART) { const q = [side * apart, BAR.y, BAR.z], A = unit(sub(AIM, q)), Y = unit(cross([1, 0, 0], unit(sub(AIM, [0, BAR.y, BAR.z])))), X = cross(A, Y).map((v) => v); return { q, A, Y: Y[1] < 0 ? Y.map((v) => -v) : Y, X, O: add(q, A, -CUP.glass) }; }
// photons a second that a lamp at START sends out, counted over the whole beam, and electrons that fall in its chip for them (the rest of the light is lost in the lamp)
export const SENT = RAIN.map((v) => { let s = 0; const k = sub(AIM, lampAt(2)), far = dot(k, k), cs = -unit(k)[2]; for (let j = 0; j < 400; j++) { const t = (j + 0.5) / 400 * Math.PI / 2; s += beam(Math.cos(t)) * 2 * Math.PI * Math.sin(t) * (Math.PI / 800); } return v / cs * far * s; }), GOT_OUT = 0.6;
export const FALLS = SENT.map((v) => v / GOT_OUT);

// ---- how much time passes in the picture in one second at each stop, in seconds. Between two stops it changes evenly with the zoom.
export const PACE = [4e-15, 2e-10, 4e-9, 1.2e-9, 15e-12];
export const pace = (z) => { const i = Math.min(PACE.length - 2, Math.max(0, Math.floor(z))); return Math.exp(mix(Math.log(PACE[i]), Math.log(PACE[i + 1]), clamp(z - i))); };
// The slice through the light: the plane through the three lamps and the place on the wall that was chosen. D: from the lamps to the place. N: straight out of the slice.
export const SLAB = 0.01;                                                        // the moving light that is drawn is what flies within this distance of the slice (m)
export const sliceOf = (spot) => { const d = [0, spot[1] - BAR.y, -BAR.z], L = len(d), D = unit(d); return { D, L, N: [0, -D[2], D[1]] }; };
