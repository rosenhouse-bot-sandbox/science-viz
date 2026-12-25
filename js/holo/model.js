// Holotheater: the theater of US patent application 2026/0059078 in numbers, and where its light goes.
// Lengths are in feet, as in the patent. x runs to the audience's right, y up from the stage floor, z toward the audience.
// z = 0 is where the scrim hangs when it is 15 ft in front of the jungle screen. The screen does not move; the scrim does.
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const FT = 0.3048, MM = 0.001 / FT, C_LIGHT = 299792458 / FT;      // meters in a foot, feet in a millimeter, feet per second

// Sizes the patent gives in words or writes on its drawings.
export const GAP = 15;                                    // scrim to screen
export const SCRIM = { hw: 31, y0: 10, y1: 47 };          // 62 ft wide; 15 + 22 ft of gauze over 10 ft of black cloth (Fig. 9)
export const JOIN = (SCRIM.y0 + SCRIM.y1) / 2;            // the floor projector draws the top half, the ceiling projector the bottom half
export const SCRIM_TRUSS = 63, NEW_TRUSS = 14, THROW = 0.45, GAIN = 0.15;      // Fig. 7; the patent's limit on the lens; the maker's figure for the gauze

// Sizes measured off its scale drawings (1/8 in. to the foot): Figs. 2A, 2B, 2C and 9.
export const SCREEN = { hw: 37.25, y0: 9.1, y1: 49.7, z: -15, R: 216 };      // a slightly curved screen: its edges are 3 ft nearer the audience
export const screenZ = (x) => SCREEN.z + x * x / (2 * SCREEN.R);
export const ROOM = { ceil: 53.5, ceilBack: 48, bend: 6.7, back: 51.5, stage: 7 };
export const wallX = (z) => 40 - (z + 11.3) * 12.2 / 61.8;
export const ceilY = (z) => (z < ROOM.bend ? ROOM.ceil : mix(ROOM.ceil, ROOM.ceilBack, (z - ROOM.bend) / (ROOM.back - ROOM.bend)));
export const SIDE = { z0: -10.5, z1: 29.3, y1: 41, y0: (z) => Math.max(9.3, 6.6 + (z - 5.5) * 0.45) };
export const ROWS = Array.from({ length: 12 }, (_, i) => ({ i, z: 9.3 + 3.55 * i, y: 2.5 + 1.3 * i, R: 82 + 3.55 * i, hw: Math.min(21.4 + 2.5 * i, wallX(9.3 + 3.55 * i) - 3.2) }));
export const rowZ = (r, x) => r.z - x * x / (2 * r.R);
export const LENS = { floor: [0, 5.9, 9.35], ceiling: [0, 47, 9.9], booth: [0, 34, 51.0] };      // the first two move with the scrim
export const REAR = [-24, 0, 24].map((x) => [x, 2.2, -2.7]);                 // three projectors on the stage light the screen, a third each
export const SIDES = [{ lens: [-6.9, 34.4, 51.0], wall: 1 }, { lens: [6.9, 34.4, 51.0], wall: -1 }];      // from the booth, each across to the other wall

// Where you sit: the eighth row.
export const SEAT = { row: 7, eye: 3.9, reach: 22, z: ROWS[7].z, y: ROWS[7].y + 3.9 };
export const seatAt = (side) => { const x = side * SEAT.reach; return [x, SEAT.y, rowZ(ROWS[SEAT.row], x)]; };

// ---- ways to light the scrim
export const WAYS = ['patent', 'floor', 'ceiling', 'booth'];
export const scrimZ = (gap) => gap - GAP;
// each projector: where its lens is, and the part of the scrim it draws
export function projectors(way, gap) {
  const zs = scrimZ(gap), at = (l) => [l[0], l[1], l[2] + zs];
  if (way === 'patent') return [{ id: 'floor', lens: at(LENS.floor), y0: JOIN, y1: SCRIM.y1 }, { id: 'ceiling', lens: at(LENS.ceiling), y0: SCRIM.y0, y1: JOIN }];
  if (way === 'floor') return [{ id: 'floor', lens: at(LENS.floor), y0: SCRIM.y0, y1: SCRIM.y1 }];
  if (way === 'ceiling') return [{ id: 'ceiling', lens: at(LENS.ceiling), y0: SCRIM.y0, y1: SCRIM.y1 }];
  return [{ id: 'booth', lens: LENS.booth, y0: SCRIM.y0, y1: SCRIM.y1 }];
}

// With half of the picture turned off, a projector draws only what is left of its part, and one with nothing left is off.
export const halves = (beams, top, bottom) => beams.map((b) => ({ ...b, y0: top && !bottom ? Math.max(b.y0, JOIN) : b.y0, y1: bottom && !top ? Math.min(b.y1, JOIN) : b.y1 })).filter((b) => (top || bottom) && b.y1 > b.y0);

// ---- the gauze: a square net, 10 holes to the centimeter, that lets 78% of light straight through (sellers' figures for silvered gauze like this)
export const NET = { pitch: 1 * MM, open: 0.78 };
NET.d = NET.pitch * (1 - Math.sqrt(NET.open));            // how thick a thread must be for that
// The part of the light that gets through, for light going along d. Seen at a slant, a thread hides more of the hole beside it.
export function pass(d) { const f = NET.d / NET.pitch, c = (s) => Math.max(0, 1 - f * Math.sqrt(1 + s * s)); return c(d[0] / d[2]) * c(d[1] / d[2]); }

// Where light that left `lens` and went through the scrim at (x, y) lands: the first surface it meets behind the scrim.
export function lands(lens, x, y, zs) {
  const d = [x - lens[0], y - lens[1], zs - lens[2]]; let best = { t: Infinity, on: '' };
  const hit = (t, on) => { if (t > 1 + 1e-9 && t < best.t) best = { t, on }; };
  if (d[1] > 0) hit((ROOM.ceil - lens[1]) / d[1], 'ceiling'); else if (d[1] < 0) hit(-lens[1] / d[1], 'floor');
  { // the side wall it heads for: |x| = wallX(z)
    const k = 12.2 / 61.8, s = Math.sign(d[0]); if (s) { const den = s * d[0] + k * d[2], t = (40 - k * (lens[2] + 11.3) - s * lens[0]) / den; if (den > 0) { const y = lens[1] + d[1] * t, z = lens[2] + d[2] * t; hit(t, z > SIDE.z0 && z < SIDE.z1 && y > SIDE.y0(z) && y < SIDE.y1 ? 'side' : 'wall'); } }
  }
  { // the curved screen and the wall it hangs on: z = -15 + x^2 / 2R
    const a = d[0] * d[0] / (2 * SCREEN.R), b = lens[0] * d[0] / SCREEN.R - d[2], c = SCREEN.z + lens[0] * lens[0] / (2 * SCREEN.R) - lens[2];
    const t = a < 1e-12 ? -c / b : 2 * c / (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c)));
    const py = lens[1] + d[1] * t, px = lens[0] + d[0] * t; hit(t, py > SCREEN.y0 && py < SCREEN.y1 && Math.abs(px) < SCREEN.hw ? 'screen' : 'backwall');
  }
  best.p = d.map((v, i) => lens[i] + v * best.t); return best;
}
// With the scrim lit evenly: the part of the light that gets through it (`through`), and the parts of that which land on each surface.
export function stray(way, gap, nx = 124, ny = 74, beams = projectors(way, gap)) {
  const zs = scrimZ(gap), sum = { screen: 0, side: 0, ceiling: 0, floor: 0, wall: 0, backwall: 0 }; let all = 0, got = 0;
  for (const p of beams) {
    const m = Math.max(4, Math.round(ny * (p.y1 - p.y0) / (SCRIM.y1 - SCRIM.y0))), da = (p.y1 - p.y0) / m;
    for (let j = 0; j < m; j++) for (let i = 0; i < nx; i++) {
      const x = mix(-SCRIM.hw, SCRIM.hw, (i + 0.5) / nx), y = p.y0 + (j + 0.5) * da, T = pass([x - p.lens[0], y - p.lens[1], zs - p.lens[2]]);
      all += da; got += T * da; sum[lands(p.lens, x, y, zs).on] += T * da;
    }
  }
  const out = { through: all ? got / all : 0 }; for (const k in sum) out[k] = got ? sum[k] / got : 0; return out;
}
// The smallest gap at which no light from the pair of projectors lands on the jungle screen.
export function clearGap() { let a = 4, b = 20; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (edgeOnScreen(m)) a = m; else b = m; } return b; }
const edgeOnScreen = (gap) => projectors('patent', gap).some((p) => { for (let i = 0; i <= 62; i++) { if (lands(p.lens, i / 2, JOIN, scrimZ(gap)).on === 'screen') return true; } return false; });
// How wide a lens each of the pair needs: the throw ratio (distance over picture width) that just spans the scrim, aimed at the join.
export function throwNeeded(lens, zs = 0) { const a = [0, JOIN - lens[1], zs - lens[2]], L = Math.hypot(...a); return L / (2 * SCRIM.hw); }
// Two eyes see the scrim against the screen from places 63 mm apart. How far apart they put the screen, once they agree on the scrim (arcminutes).
export const EYES = 0.063 / FT, ACUITY = 20 / 60;          // 20 arcseconds: what half of adults can still tell (Frisby test)
export const disparity = (gap, dist = SEAT.z - scrimZ(gap)) => EYES * (1 / dist - 1 / (dist + gap)) * 180 / Math.PI * 60;

// How light brightens a surface at p, for each unit on the scrim: it spreads with distance and with the slant.
export function spread(lens, q, p, n) {
  const a = [q[0] - lens[0], q[1] - lens[1], q[2] - lens[2]], b = [p[0] - lens[0], p[1] - lens[1], p[2] - lens[2]], ra = Math.hypot(...a), rb = Math.hypot(...b);
  return (ra / rb) ** 2 * Math.abs((b[0] * n[0] + b[1] * n[1] + b[2] * n[2]) / rb) / Math.abs(a[2] / ra);
}

// ---- the zoom
export const NECK_X = -3.6;                                 // the neck crosses the join here, however the dinosaur moves
export const STOPS = ['Theater', 'Your seat', 'The join', 'The gauze'], LAST = 3;
export const CLOSE = 0.036;                                // the height of the picture at the gauze, feet (11 mm)
export const CROSSING = 2.6;                               // seconds for light to cross that picture, on the screen
export const SLOWEST = C_LIGHT * CROSSING / CLOSE;         // how many times slower than real that is
export const slowAt = (z) => Math.exp(Math.log(SLOWEST) * smooth(2.0, 2.55, z));

// ---- dots of light at the gauze
const hash = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
// Where a ray first meets a thread, or null. Threads run along x at every y = pitch * k and along y at every x = pitch * k; all lie in the plane z = 0.
export function hitThread(o, d, tMin = 1e-9) {
  const r = NET.d / 2, P = NET.pitch; let best = null;
  if (Math.abs(d[2]) < 1e-9) return null;
  const ta = (-r - o[2]) / d[2], tb = (r - o[2]) / d[2], t0 = Math.max(tMin, Math.min(ta, tb)), t1 = Math.max(ta, tb); if (t1 < t0) return null;
  for (const ax of [0, 1]) {      // ax: the direction across the threads (0: x, 1: y)
    const a = o[ax] + d[ax] * t0, b = o[ax] + d[ax] * t1, k0 = Math.floor((Math.min(a, b) - r) / P), k1 = Math.ceil((Math.max(a, b) + r) / P);
    for (let k = k0; k <= k1; k++) {
      const u = o[ax] - k * P, A = d[ax] ** 2 + d[2] ** 2, B = u * d[ax] + o[2] * d[2], C = u * u + o[2] ** 2 - r * r, D = B * B - A * C; if (D < 0) continue;
      const t = (-B - Math.sqrt(D)) / A; if (t < tMin || (best && t >= best.t)) continue;
      const p = o.map((v, i) => v + d[i] * t), n = [0, 0, p[2] / r]; n[ax] = (p[ax] - k * P) / r; best = { t, p, n };
    }
  }
  return best;
}
// One dot's way: corners it passes, in feet from the middle of the picture (x, y) and from the gauze (z). It comes straight from a projector or from the
// jungle screen, goes on through a hole, or bounces off a thread any way the thread faces.
export function lightPath(seed, size, middle, way = 'patent') {
  const h = (k) => hash(seed * 31 + k * 7919), jungle = seed % 3 === 2, reach = size * 1.25;
  const q = [(h(1) - 0.5) * 1.7 * size, (h(2) - 0.5) * 1.5 * size, 0]; let d;
  if (jungle) d = unit([(h(3) - 0.5) * 1.1, (h(4) - 0.5) * 0.7 - 0.05, 1]);      // from the screen, toward the seats
  else { const y = middle[1] + q[1], b = projectors(way, GAP), { lens } = b.find((p) => y > p.y0 && y <= p.y1) || b[0]; d = unit([middle[0] + q[0] - lens[0], y - lens[1], -lens[2]]); }
  const pts = [q.map((v, i) => v - d[i] * reach)], off = [middle[0], middle[1], 0]; let o = pts[0].map((v, i) => v + off[i]), left = 2 * reach, hits = 0;
  for (; hits < 4; hits++) {
    const H = hitThread(o, d, 1e-8); if (!H || H.t > left) break;
    pts.push(H.p.map((v, i) => v - off[i])); left -= H.t; if (left < reach) left = reach;
    const a = 2 * Math.PI * h(10 + hits), s = Math.sqrt(h(20 + hits)), t1 = unit(Math.abs(H.n[2]) < 0.9 ? [H.n[1], -H.n[0], 0] : [0, H.n[2], -H.n[1]]), t2 = [H.n[1] * t1[2] - H.n[2] * t1[1], H.n[2] * t1[0] - H.n[0] * t1[2], H.n[0] * t1[1] - H.n[1] * t1[0]], c = Math.sqrt(1 - s * s);
    d = unit(H.n.map((v, i) => v * c + (t1[i] * Math.cos(a) + t2[i] * Math.sin(a)) * s)); o = H.p.map((v, i) => v + H.n[i] * 1e-7);
  }
  pts.push(o.map((v, i) => v + d[i] * left - off[i])); const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(...pts[i].map((v, c) => v - pts[i - 1][c])));
  return { pts, at, len: at[at.length - 1], jungle, top: q[1] > 0, hits, phase: h(5) };
}
// where it is after going s feet
export function along(p, s, out) { let i = 1; while (i < p.at.length - 1 && p.at[i] < s) i++; const f = (s - p.at[i - 1]) / (p.at[i] - p.at[i - 1] || 1); for (let c = 0; c < 3; c++) out[c] = mix(p.pts[i - 1][c], p.pts[i][c], f); return out; }
