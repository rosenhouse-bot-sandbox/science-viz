// Water bottle: sizes, air pressure, the lid and its springs, and the air that goes through the opening. SI units throughout.
// The bottle's own frame: y runs up its axis from the inside of the bottom, x points to the front (the button), z to the viewer.
// The bottle is the same on both sides of the plane z = 0, so everything is worked out for one half.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mm = 1e-3;

// ---- air
export const G = 9.81, RHO = 998, R_AIR = 287.05, GAMMA = 1.4, T_ROOM = 294, SEA = 101325, PSI = 6894.757, FT = 0.3048, MPH = 2.236936, OZ = 29.5735e-6;
export const CABIN_FT = 6309;                              // the mean cabin altitude measured on 113 airline flights (README)
export const airAt = (feet) => SEA * Math.pow(1 - 2.25577e-5 * feet * FT, 5.25588);      // the standard atmosphere
export const CABIN = airAt(CABIN_FT);

// ---- the bottle: 24 ounces, 10.68 in tall and 3.12 in wide, as sold. Inside sizes are read off the patent's drawings and photos.
export const B = {
  outer: 39.6 * mm, foot: -6 * mm, bodyTop: 204 * mm, top: 265 * mm,
  r: 33.4 * mm, shoulder: 194 * mm, neck: 29.6 * mm, brim: 212 * mm, ceil: 230 * mm, rim: 250 * mm,
  hole: { x: 8 * mm, r: 12 * mm, flat: 15.5 * mm },        // the wide opening: a circle with its front cut off flat
  straw: { x: 20 * mm, r: 3.6 * mm, R: 4.5 * mm, foot: 6 * mm, slot: 72e-6, slotW: 16 * mm },
};
const box2 = (r, y, R, a, b, c) => { const qx = r - (R - c), qy = Math.abs(y - (a + b) / 2) - ((b - a) / 2 - c); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - c; };
export const holeAt = (x, z) => Math.max(Math.hypot(x - B.hole.x, z) - B.hole.r, x - B.hole.flat);      // below 0 inside the wide opening
// How far a point is from the wall: below 0 where water or air can be. The straw lid has no wide opening, only a vent too small for the grid.
export function room(x, y, z, wide = true) {
  const r = Math.hypot(x, z), a = box2(r, y, B.r, 0, B.shoulder, 6 * mm), b = box2(r, y, B.neck, 0.15, B.ceil, 7 * mm);
  return wide ? Math.min(a, b, Math.max(holeAt(x, z), B.ceil - 8 * mm - y)) : Math.min(a, b);
}
export const HOLE_AREA = (() => { let n = 0; const s = 0.1 * mm; for (let x = -5 * mm; x < 21 * mm; x += s) for (let z = -13 * mm; z < 13 * mm; z += s) if (holeAt(x + s / 2, z + s / 2) < 0) n++; return n * s * s; })();
export const HOLE_EDGE = (() => { const { r, x, flat } = B.hole, c = (flat - x) / r, a = Math.acos(c); return r * (2 * Math.PI - 2 * a) + 2 * r * Math.sin(a); })();
export const VENT = { x: 6 * mm, r: 1.5 * mm, area: Math.PI * (1.0 * mm) ** 2, pad: 20e-6 };      // the straw lid's air hole, what its small flap lets through (our estimate), and the patch of gasket over it
export const STRAW_AREA = Math.PI * B.straw.r ** 2, SLOT_EDGE = 2 * (B.straw.slotW + 4.5 * mm);

// ---- how full. The surface is flat and level, so tipped by `tilt` it is a slanted plane in the bottle's frame:
// a point is under water when y + x tan(tilt) ... is below `level`, measured straight up.
export const upAt = (tilt) => [-Math.sin(tilt), Math.cos(tilt)];      // straight up, in the bottle's x and y. Tipped forward, the front goes down.
const VOX = { v: 2 * (1.5 * mm) ** 3 }; for (const wide of [true, false]) { const s = 1.5 * mm, p = []; for (let y = s / 2; y < B.rim; y += s) for (let x = -B.r + s / 2; x < B.r; x += s) for (let z = s / 2; z < B.r; z += s) if (room(x, y, z, wide) < 0) p.push(x, y); VOX[wide] = new Float32Array(p); }
export const spaceIn = (wide) => VOX[wide].length / 2 * VOX.v;      // all the room inside, up to the lid's gasket
export const TO_BRIM = (() => { let n = 0; for (let i = 1; i < VOX.false.length; i += 2) if (VOX.false[i] < B.brim) n++; return n * VOX.v; })();      // filled to the top of the metal, before the lid goes on
export const FILL = { half: 12 * OZ, full: 24 * OZ }, LIE = -89.9 * Math.PI / 180;      // the page's two amounts of water, and the bottle on its side with the button up
// The height, straight up from the middle of the bottom, that `water` cubic meters reach.
export function levelOf(water, tilt, wide = true) {
  const [ux, uy] = upAt(tilt), p = VOX[wide], n = p.length / 2; let a = -0.05, b = 0.3;
  for (let k = 0; k < 26; k++) { const m = (a + b) / 2; let c = 0; for (let i = 0; i < n; i++) if (p[2 * i] * ux + p[2 * i + 1] * uy < m) c++; if (c * VOX.v < water) a = m; else b = m; }
  return (a + b) / 2;
}

// ---- the lid: a cover on a hinge, a wound spring that throws it open, and a gasket that is squeezed while it is shut.
// The spring is set so that the cover opens by itself in the 1/25 second seen in a film of a real one (README).
export const LID = { x: -17 * mm, y: 246 * mm, I: 1.0e-5, mass: 0.014, spring: 0.032, rest: 3.6, stop: 1.92, bounce: 0.42, squeeze: 0.6 * mm, stiff: 8000, face: 251 * mm };
// what the gasket covers: the straw's slot and the wide opening, or the slot and the vent
const sealOf = (A, x) => ({ A: A + B.straw.slot, lever: (A * x + B.straw.slot * B.straw.x) / (A + B.straw.slot) - LID.x });
export const SEAL = { wide: sealOf(HOLE_AREA, 7 * mm), straw: sealOf(VENT.pad, VENT.x) }, LEVER = 0.026, FRONT = 52 * mm;      // the gasket's own middle, and the cover's front edge, from the hinge
export const springTurn = (th) => LID.spring * (1 - th / LID.rest);
// How far the gasket has come off the rim at x (the front lifts most).
export const gapAt = (x, th) => Math.max(0, (x - LID.x) * Math.sin(th) - LID.squeeze * Math.min(1, (x - LID.x) / LEVER));
export const gapHole = (th) => { const a = B.hole.x - B.hole.r, b = B.hole.flat; let s = 0; for (let i = 0; i < 6; i++) s += gapAt(mix(a, b, (i + 0.5) / 6), th); return s / 6 * HOLE_EDGE; };      // the area round the edge of the wide opening
export const gapVent = (th) => gapAt(VENT.x, th) * 2 * Math.PI * VENT.r;
export const gapSlot = (th) => gapAt(B.straw.x, th) * SLOT_EDGE;
// The turning force on the cover. over: how much higher the pressure under the gasket is than outside; hand: a thumb's push at the front edge (N)
export function lidTurn(th, over, hand, tilt, lid = SEAL.wide) {
  const c = LID.squeeze - LEVER * Math.sin(th), gasket = c > 0 ? LID.stiff * c * LEVER : 0;
  return springTurn(th) + gasket + over * lid.A * lid.lever + hand * FRONT - LID.mass * G * 0.024 * Math.cos(th + tilt);
}
// What a thumb must push with, at the front edge, to get the cover off the rim against the air outside.
export const tug = (dp, tilt = 0, lid = SEAL.wide) => { let f = 0; for (let th = 0; th < 0.03; th += 0.0005) if (gapAt(B.straw.x, th) < 2e-5) f = Math.max(f, -lidTurn(th, dp, 0, tilt, lid) / FRONT); return f; };

// ---- air through an opening: mass flow (kg/s) from pressure p1, density r1 to pressure p2, through an area A that is already allowed for its shape
export function jet(p1, r1, p2, A) {
  const q = Math.max(p2 / p1, 0.528282);
  return A * Math.sqrt(2 * GAMMA / (GAMMA - 1) * p1 * r1 * (Math.pow(q, 2 / GAMMA) - Math.pow(q, (GAMMA + 1) / GAMMA)));
}
export const jetSpeed = (p1, p2, T = T_ROOM) => Math.sqrt(Math.max(0, 2 * GAMMA / (GAMMA - 1) * R_AIR * T * (1 - Math.pow(Math.max(p2 / p1, 0.528282), (GAMMA - 1) / GAMMA))));
export const CD = 0.65;                                    // how much of an opening with sharp edges a flow fills
