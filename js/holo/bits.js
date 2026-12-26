// Holotheater: the small things on the cloth. Rain and falling leaves go with the dinosaur, plankton and torn seaweed with the whale.
// They are part of the same film, so the same projectors draw them. Where each one is follows from the time alone.
// A mark is 12 numbers: where it is and how thick (feet), where it was when the film's shutter opened and how blurred, its light and how solid.
// A leaf is 12 numbers: where it is and its size, how it is turned (a quaternion), then its shape plus how blurred it is, tint, bend and how solid it is.
import * as M from './model.js?v=4f13785b';
import * as D from './dino.js?v=4f13785b';
import * as W from './whale.js?v=4f13785b';
const { SCRIM, SEAT, clamp, mix, smooth } = M, FT = M.FT, TAU = 2 * Math.PI;
const EYE = [0, SEAT.y, SEAT.z], wide = (d) => SCRIM.hw * d / EYE[2], top = (d) => EYE[1] + (SCRIM.y1 - EYE[1]) * d / EYE[2], foot = (d) => EYE[1] + (SCRIM.y0 - EYE[1]) * d / EYE[2];      // the part of the film's world seen through the cloth, d feet from the seat
const rnd = (a, b = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; }, mod = (a, b) => a - b * Math.floor(a / b);
export const SHUTTER = 1 / 48;                             // the film's shutter is open half of the time, so fast things are drawn out

// ---- rain. How fast a drop falls and how many there are follow from its size (Atlas and Ulbrich; Marshall and Palmer).
export const dropSpeed = (mm) => (9.65 - 10.3 * Math.exp(-0.6 * mm)) / FT;                          // feet a second
export const dropsPerFoot = (rate, mm) => { const k = 4.1 * rate ** -0.21; return 8000 / k * Math.exp(-k * mm) * FT ** 3; };      // drops of mm millimeters or more in a cubic foot, in rain of `rate` mm an hour
export const RAIN = { rate: 20, mm: 4, near: 5, far: 79, slant: 0.05 };      // only the largest drops of heavy rain are drawn
RAIN.count = (() => { let v = 0; for (let d = RAIN.near; d < RAIN.far; d += 0.5) v += 2 * wide(d) * (top(d) - Math.max(d > EYE[2] ? D.GROUND : -99, foot(d))) * 0.5; return Math.round(v * dropsPerFoot(RAIN.rate, RAIN.mm)); })();
const DROPS = Array.from({ length: RAIN.count }, (_, i) => { const u = rnd(i, 1), d = Math.cbrt(mix(RAIN.near ** 3, RAIN.far ** 3, u)), mm = Math.min(6, RAIN.mm - Math.log(1 - 0.98 * rnd(i, 2)) / (4.1 * RAIN.rate ** -0.21)), z = EYE[2] - d, lo = z < 0 ? D.GROUND : foot(d) - 1, hi = top(d) + 1; return { d, z, lo, hi, mm, v: dropSpeed(mm), w: wide(d) + 2.5, phase: rnd(i, 3) }; });
const SPLASH = 0.09;                                       // seconds the water thrown up by a drop is drawn
// the dinosaur's back, neck and head as tubes, for the drops that land on her
export function tubes(m, out = []) {
  const at = (k, j, x, y) => [0, 1, 2].map((r) => m[j * 12 + r * 4] * x + m[j * 12 + r * 4 + 1] * y + m[j * 12 + r * 4 + 3]), S = D.SPINE; out.length = 0; let last = null;
  for (let k = 0; k < S.length; k++) { const p = D.toWorld(at(k, k, S[k][0], S[k][1])), r = [S[k][3], S[k][2]]; if (last) out.push([last[0], p, last[1], r]); last = [p, r]; }
  const h = D.HEAD.balls, a = D.toWorld(at(0, D.TOP + 1, h[0][0], h[0][1])), b = D.toWorld(at(0, D.TOP + 1, h[3][0], h[3][1])); out.push([a, b, [0.68, 0.8], [0.6, 0.46]]); return out;
}
export function roof(T, x, z) {      // the highest part of her above (x, z), or -1
  let y = -1; for (const [a, b, ra, rb] of T) { const bx = b[0] - a[0], bz = b[2] - a[2], px = x - a[0], pz = z - a[2], l = bx * bx + bz * bz, t = l < 1e-9 ? 0 : clamp((px * bx + pz * bz) / l, 0, 1), r = mix(ra[0], rb[0], t), d2 = (px - bx * t) ** 2 + (pz - bz * t) ** 2; if (d2 >= r * r) continue; y = Math.max(y, mix(a[1], b[1], t) + mix(ra[1], rb[1], t) * Math.sqrt(1 - d2 / (r * r))); } return y;
}
const SKY = [0.56, 0.66, 0.60], lit = (x, d) => { const g = 0.55 + 1.0 * smooth(-0.35, 0.75, x / d); return [SKY[0] * g * 1.08, SKY[1] * g, SKY[2] * g * 0.92]; };      // a drop bends light forward, so it is brightest where the low sun is behind it, on the right
// The lens is sharp from FOCUS feet on. A nearer thing is spread over a circle: this many feet around it, where it is.
const FOCUS = 26, LENS_R = 0.075, blur = (d) => LENS_R * Math.max(0, 1 - d / FOCUS);
export function rain(t, T, out, max) {
  let n = 0; const put = (x, y, z, r, x2, y2, z2, c, a, soft = 0) => { if (n >= max) return; const o = n++ * 12; out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = r; out[o + 4] = x2; out[o + 5] = y2; out[o + 6] = z2; out[o + 7] = soft; for (let i = 0; i < 3; i++) out[o + 8 + i] = c[i]; out[o + 11] = a; };
  let x0 = 1e9, x1 = -1e9; for (const [a, b, ra] of T) { x0 = Math.min(x0, a[0] - ra[0], b[0] - ra[0]); x1 = Math.max(x1, a[0] + ra[0], b[0] + ra[0]); }
  for (let i = 0; i < DROPS.length; i++) {
    const p = DROPS[i], H = p.hi - p.lo + p.v * SPLASH, s = p.phase * H + p.v * t, k = Math.floor(s / H), y = p.hi - (s - k * H), x = (rnd(i, k * 4 + 5) * 2 - 1) * p.w + RAIN.slant * (p.hi - y - 20); let land = p.z < 0 ? p.lo : -1e9;
    if (x > x0 && x < x1) land = Math.max(land, roof(T, x, p.z)); const r = p.mm / 2000 / FT;
    if (y > land) { const tail = Math.min(p.hi, y + p.v * SHUTTER); put(x, y, p.z, r, x - RAIN.slant * (tail - y), tail, p.z, lit(x, p.d), 0.95, blur(p.d)); continue; }
    const age = (land - y) / p.v; if (age > SPLASH) continue; for (let j = 0; j < 3; j++) { const a = TAU * rnd(i * 3 + j, k), g = 3 + 3 * rnd(i * 3 + j, k + 9), u = [Math.cos(a) * g, 4 + 3 * rnd(j, i), Math.sin(a) * g], at = (s) => [x + u[0] * s, land + 0.05 + u[1] * s - 16 * s * s, p.z + u[2] * s], q = at(age), w = at(Math.max(0, age - SHUTTER)); put(...q, r * 0.6, ...w, SKY, 0.9); }
  }
  return n;
}
// ---- leaves of ginkgos and tree ferns, let go by the rain. 5 feet a second, rocking as thin plates do.
// All of them fall in front of the dinosaur. Some fall close to the lens; the rest keep out of the way of her neck.
export const LEAVES = 56, LEAF_FALL = 5; const ROCK = 0.85;
const REACH = { d: 18.5, x: 1.5 };      // her head comes no nearer the seats than d, and stays to the left of x
const LEAF = Array.from({ length: LEAVES }, (_, i) => { const u = (i + rnd(i, 11)) / LEAVES, d = u < 0.45 ? mix(4.5, REACH.d, u / 0.45) : mix(REACH.d, 33, (u - 0.45) / 0.55), fan = rnd(i, 12) < 0.62; return { d, z: EYE[2] - d, hi: top(d) + 1.2, lo: foot(d) - 1.2, fan, size: fan ? 0.13 + 0.06 * rnd(i, 13) : 0.22 + 0.24 * rnd(i, 13) ** 2, v: LEAF_FALL * (0.8 + 0.4 * rnd(i, 14)), phase: rnd(i, 15), rock: ROCK * (0.8 + 0.5 * rnd(i, 16)), turn: (rnd(i, 17) - 0.5) * 2.4 }; });
const haze = (d, size) => Math.min(0.9, blur(d) / size);      // how blurred a sheet is, as a part of its size
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], spin = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export function leaves(t, out) {
  let n = 0; for (let i = 0; i < LEAF.length; i++) {
    const p = LEAF[i], H = p.hi - p.lo, s = p.phase * H + p.v * t, k = Math.floor(s / H), g = s - k * H, w = TAU * (p.rock * t + p.phase), side = p.turn * t + TAU * rnd(i, 18), sway = 0.45 * Math.sin(w);
    const r = rnd(i, k * 3 + 19), wd = wide(p.d) + 1, x = (p.d < REACH.d ? (r * 2 - 1) * wd : mix(REACH.x + 3.5, Math.max(wd, REACH.x + 6), r)) + 0.8 * (g / p.v - H / p.v / 2) + sway * Math.cos(side), y = p.hi - g - 0.16 * Math.cos(2 * w) + 0.16, z = p.z + sway * Math.sin(side) * 0.5, q = qmul(spin(0, 1, 0, -side), qmul(spin(0, 0, 1, 0.95 * Math.cos(w)), spin(1, 0, 0, 1.05 + 0.3 * Math.sin(w * 0.5))));
    const o = n++ * 12; out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = p.size; for (let c = 0; c < 4; c++) out[o + 4 + c] = q[c]; out[o + 8] = (p.fan ? 0 : 1) + haze(p.d, p.size); out[o + 9] = rnd(i, 20); out[o + 10] = 0.25 + 0.3 * rnd(i, 21); out[o + 11] = 1;
  } return n;
}

// ---- plankton and torn seaweed. They hang in the water, which goes past because the camera swims along, and they go around the whale with it.
const BOX = { x: 92, z0: -46, z1: 33, y0: -8, y1: SURF() }; function SURF() { return W.SURFACE - 3; }
export const SPECKS = 8000, WEEDS = 200;
const HANG = Array.from({ length: SPECKS + WEEDS }, (_, i) => { const u = rnd(i, 31), weed = i >= SPECKS; return { x: rnd(i, 32) * 2 * BOX.x, y: mix(BOX.y0, BOX.y1, rnd(i, 33)), z: rnd(i, 34) * (BOX.z1 - BOX.z0), r: weed ? 0.14 + 0.70 * u * u * u : 0.005 + 0.014 * u * u * u + (i % 30 ? 0 : 0.022), f: 0.05 + 0.1 * rnd(i, 35), g: rnd(i, 36) }; });
// And a patch of thicker water that the camera swims through: these bits all pass near the lens. Each comes from behind the camera and is lost in the blue.
export const NEAR_SPECKS = 170, NEAR_WEEDS = 34, SHEETS = WEEDS + NEAR_WEEDS; const PASS = 15;                         // PASS: seconds before and after a bit is at its nearest
const LANE = Array.from({ length: NEAR_SPECKS + NEAR_WEEDS }, (_, i) => { const weed = i >= NEAR_SPECKS, d = weed ? mix(5, 17, rnd(i, 51)) : mix(3, 14, rnd(i, 51)); return { lane: true, x: (rnd(i, 52) * 2 - 1) * wide(d) * 0.95, y: mix(foot(d), top(d), rnd(i, 53)), z: EYE[2] - d, r: weed ? 0.13 + 0.42 * rnd(i, 54) ** 2 : 0.006 + 0.022 * rnd(i, 54) ** 2, f: 0.05 + 0.1 * rnd(i, 55), g: rnd(i, 56), late: rnd(i, 57) * 2 * PASS }; });
const FLAKES = [...HANG.slice(0, SPECKS), ...LANE.slice(0, NEAR_SPECKS)], WEED = [...HANG.slice(SPECKS), ...LANE.slice(NEAR_SPECKS)];
const SEA = [0.95, 0.98, 0.95];
function hang(p, t, F, s, q) {      // where a bit of water that belongs to p is at time t
  const w = TAU * (p.f * t + p.g); if (p.lane) { const u = mod(t + p.late, 2 * PASS) - PASS; q[0] = p.x + W.WATER[0] * u + 0.25 * Math.sin(w); q[1] = p.y + 0.30 * Math.sin(w * 0.8 + 1); q[2] = p.z + W.WATER[2] * u + 0.2 * Math.cos(w); return W.around(s, F, q); }
  q[0] = mod(p.x + W.WATER[0] * t, 2 * BOX.x) - BOX.x + 0.25 * Math.sin(w); q[1] = p.y + 0.30 * Math.sin(w * 0.8 + 1); q[2] = mod(p.z + W.WATER[2] * t, BOX.z1 - BOX.z0) + BOX.z0 + 0.2 * Math.cos(w); return W.around(s, F, q);
}
const seen = (q, r) => { const d = EYE[2] - q[2]; return d > 1.4 && Math.abs(q[0]) < wide(d) + r && q[1] < top(d) + r && q[1] > foot(d) - r; };
const back = (q) => smooth(BOX.z0, BOX.z0 + 12, q[2]);      // far bits are lost in the blue
export function plankton(t, out, max) {
  const s = W.pose(t), F = W.facing(s), s2 = W.pose(t - SHUTTER), F2 = W.facing(s2), q = [0, 0, 0, 1], b = [0, 0, 0]; let n = 0;
  for (let i = 0; i < FLAKES.length && n < max; i++) {
    const p = FLAKES[i]; hang(p, t, F, s, q); if (!seen(q, 0.6)) continue; hang(p, t - SHUTTER, F2, s2, b); if (Math.abs(b[0] - q[0]) > 1 || Math.abs(b[2] - q[2]) > 1) for (let c = 0; c < 3; c++) b[c] = q[c];
    const d = EYE[2] - q[2], l = Math.hypot(q[0], q[1] - EYE[1], d), o = n++ * 12; for (let c = 0; c < 3; c++) { out[o + c] = q[c]; out[o + 4 + c] = b[c]; out[o + 8 + c] = SEA[c] * Math.exp(-W.TAKES[c] * l) * 1.05; } out[o + 3] = p.r; out[o + 7] = blur(d); out[o + 11] = q[3] * back(q) * smooth(1.4, 3, d) * (0.55 + 0.4 * p.g);
  } return n;
}
export function weed(t, out) {
  const s = W.pose(t), F = W.facing(s), q = [0, 0, 0, 1]; let n = 0;
  for (let i = 0; i < WEED.length; i++) {
    const p = WEED[i]; hang(p, t, F, s, q); if (!seen(q, 1)) continue; const d = EYE[2] - q[2], ax = [rnd(i, 37) - 0.5, rnd(i, 38) - 0.5, rnd(i, 39) - 0.5], l = Math.hypot(...ax) || 1, o = n++ * 12, r = qmul(spin(ax[0] / l, ax[1] / l, ax[2] / l, (0.15 + 0.35 * p.g) * t + TAU * p.g), spin(0, 0, 1, TAU * rnd(i, 40)));
    for (let c = 0; c < 3; c++) out[o + c] = q[c]; out[o + 3] = p.r; for (let c = 0; c < 4; c++) out[o + 4 + c] = r[c]; out[o + 8] = (rnd(i, 41) < 0.55 ? 2 : 3) + haze(d, p.r); out[o + 9] = rnd(i, 42); out[o + 10] = 0.5 + 0.9 * rnd(i, 43); out[o + 11] = q[3] * back(q) * smooth(2, 6, d);
  } return n;
}
