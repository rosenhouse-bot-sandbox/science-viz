// Colored shadows: the room, the lamps, the light and the eye, as numbers. Nothing here draws. Lengths are in meters unless a name says otherwise.
// x runs to the right of someone who faces the wall, y runs up, and z runs from the wall (0) into the room.
import { EYE, FROM, STEP } from './eyedata.js?v=aab0c94e';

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
// The lamps are tipped down to face the wall at AIM. TIP: how far, as a cosine and a sine. lensAt: the place on lamp i's lens that is a and b (-1 to 1) from its middle.
export const TIP = (() => { const d = unit(sub(AIM, [0, BAR.y, BAR.z])); return [-d[2], -d[1]]; })();
export const lensAt = (i, a, b, apart = APART) => { const q = lampAt(i, apart); return [q[0] + a * LENS, q[1] + b * LENS * TIP[0], q[2] - b * LENS * TIP[1]]; };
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
export const PUPIL = 4, FOCAL = 16.7, WINDOW = 3.0;          // mm, mm, µm: the pupil in light like this, from the eye's middle point to the retina, and how wide a cone's opening is
const LUMENS = 683;
// The light that a cone catches in a second, for each kind, when it looks at a wall that gets `amount` of each lamp's light.
// It starts from the light that leaves the wall, through the pupil and onto one cone's opening. A cone's best wavelength is caught with chance BEST (light lost in the eye is counted).
export const BEST = [0.55, 0.53, 0.18], PLANCK = 1.986e-16;      // J nm: the energy of a photon times its wavelength
const PER_W = (LUX / LUMENS) * WALL.rho / Math.PI * (Math.PI * (PUPIL / 2) ** 2) / FOCAL ** 2 * (Math.PI * (WINDOW / 2 * 1e-6) ** 2);      // watts on one cone for each unit of energy in light()
const top = [3, 4, 5].map((c) => { let m = 0; for (let nm = FROM; nm <= 700; nm++) m = Math.max(m, at(nm, c) / nm); return m; });
export const chance = (nm, c) => BEST[c] * at(nm, 3 + c) / nm / top[c];      // that a photon of this wavelength, on its way to a cone of kind c, is caught there
const per = LAMPS.map((_, i) => [0, 1, 2].map((c) => gather((nm) => spectrumOf(i, nm) * BEST[c] / top[c], 3 + c) * PER_W / PLANCK));      // catches a second, by lamp and kind of cone
const land = LAMPS.map((_, i) => { let s = 0; for (let nm = FROM; nm <= 700; nm += FINE) s += spectrumOf(i, nm) * nm * FINE; return s * PER_W / PLANCK; });      // photons a second that set out for one cone, by lamp
export const catches = (a) => [0, 1, 2].map((c) => a[0] * per[0][c] + a[1] * per[1][c] + a[2] * per[2][c]), arrivals = (a) => a.map((v, i) => v * land[i]);
export { per as PER };

// ---- one wavelength that the L and M cones answer to in the same way, if there is one. alone(a): { nm, rate, catches, off } or null.
// off: how far the three catches are from the lamps', as a share of the largest. Between red and violet there is no such wavelength.
export const sees = (nm, rate) => [0, 1, 2].map((c) => rate * chance(nm, c));      // rate: photons a second that set out for one cone
export function alone(a) {
  const want = catches(a), most = Math.max(...want); if (most < 1) return null; let best = null;
  for (let nm = 420; nm <= 680; nm += 0.5) { const s = sees(nm, 1), k = dot(s, want) / dot(s, s), off = Math.hypot(...s.map((v, c) => (v * k - want[c]) / most)); if (!best || off < best.off) best = { nm, rate: k, off, catches: s.map((v) => v * k) }; }
  return best.off < 0.09 ? best : null;
}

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

// ---- the eye, in millimeters. X to the owner's right, Y up, Z out through the pupil, from the middle of the ball.
export const BALL = 11.6, RETINA = 10.45, CORNEA = { r: 7.8, z: 4.84 }, FRONT = CORNEA.z + CORNEA.r, IRIS = { z: 9.05, r: 5.9 }, LENS_AT = { z: 7.1, front: 1.9, back: 1.9, r: 4.6 }, NODE = FOCAL - RETINA;      // NODE: the point that lines from a thing to its picture on the retina go through
const WET = 1.336, BEND = 0.043;      // how much slower light is in the eye, and how strongly the front of the eye bends it (per mm)
// A ray that comes in from the spot at height h above the middle, as the places where it bends: the front of the eye, the lens, the retina.
export function ray(h, far = 800) {
  const zc = CORNEA.z + Math.sqrt(CORNEA.r ** 2 - h * h), u0 = h / far, u1 = (u0 - h * BEND) / WET, hl = h + u1 * (zc - LENS_AT.z), u2 = -hl / (LENS_AT.z + RETINA);
  return { at: [[h, zc], [hl, LENS_AT.z], [0, -RETINA]], lens: h ? (u1 - u2) * WET / hl * 1000 : 0 };      // lens: how strongly the lens has to bend it, in diopters
}
export const onRetina = (mm, away) => mm * FOCAL / away;      // how large something is on the retina
// Cones near the middle of the retina, in micrometers. w runs back from the cones' tips, the way the light goes.
export const CONE = { gap: 3.8, inner: 30, outer: 68, r: 1.5, rOuter: 0.72, skin: 82, choroid: 330, white: 1230 }, KINDS = ['L', 'M', 'S'], SHARE = [0.62, 0.34, 0.04];
export const SLOW = 5e4;                      // at the Cones stop a second on the screen is 20 millionths of a second
export const STRAY_WALL = 0.02;               // light from the rest of the room that reaches even a full shadow, as a share of each lamp's light
