// The whole maple as one nested model, drawn with one camera: the lawn and far hills, the tree and
// its leaves, the followed leaf with a small window cut in it, the cells in the wall of that
// window, one cell's chloroplasts and vacuole, one chloroplast's stacks of membrane, and the
// pigment molecules on one membrane and in the vacuole. Each part is built at its true size in its
// own units (metres, leaf lengths, micrometres, nanometres) and placed inside the part above.
import { program, instanced, ball, tube, square, box, pillow, pipe, add, sub, mul, dot, cross, unit, len, quatOf, qmul, qaxis, qrot, qconj, qalong, rng } from './gl.js?v=c55b1873';
import * as SH from './shaders.js?v=c55b1873';
import { leafRGB, leafLight, beamRGB, sapRGB, pigments, bandTable, wavelengthRGB, bright, encode, clamp, smooth, mix, NM0, NSTEP, sunAt, lightAt, thickness } from './model.js?v=c55b1873';
import { buildTree, woodMesh, shelter, leafShape, place, SPOT, LOBES, DROOP, bladeAt, foldOf, FOLD } from './tree.js?v=c55b1873';
import { pigmentShapes } from './molecules.js?v=c55b1873';
import { makeSunlight, wakeChance, DOT } from './light.js?v=c55b1873';

// The leaf cut through, in micrometres. In the frame of the cut: x runs along the wall of the window,
// y into the leaf behind the wall, z up through the leaf's thickness. (0, CELL_Y, 0) is the middle of the followed cell.
export const SEC = { top: 35, skin: 21.5, tall: 41, r: 5.5, pitch: 12.4, loose: -27, lower: -91, bottom: -101, veinX: 92, veinZ: -53, veinR: 21, veinEvery: 390, pore: 47.5, poreEvery: 76 };
export const CUT = { half: 420, slide: 0.3 };              // the cells built reach this many micrometres either side of the followed cell along the cut; and how far apart the two parts of the cut leaf are moved, in leaf lengths
const CELL_Y = 6, WALL_R = 4.6;                            // the followed cell's middle is 6 um behind the wall; chloroplasts sit 4.6 um from a cell's axis
// A grown leaf cell is mostly vacuole (about four fifths of a spinach leaf cell: Winter, Robinson and Heldt 1994, Planta 193: 530-535).
// It presses the chloroplasts and the rest of the cell into a thin layer against the wall. In micrometres: a tall cell's inside radius,
// its chloroplasts' half sizes (across the wall, round it, along the cell), and the vacuole's radius and how far its ends stay from the cell's.
export const CELL = { r: SEC.r * 0.97, plast: [0.6, 2.0, 2.4], vacR: 5.1, vacGap: 0.25, wallR: WALL_R };
const PLASTID = [0, CELL_Y - WALL_R, 0], MEMBRANE_Y = PLASTID[1] - 0.0785;   // the followed chloroplast, and the outer face of its middle stack
// The Cells scale looks at the followed cell's middle. The way into the vacuole runs 4 um above it, through the gap between the followed
// chloroplast and those of the next rings up, so that the camera does not pass through a chloroplast on its way in.
export const TARGETS = { cell: [0, CELL_Y, 0], membrane: [0, MEMBRANE_Y, 0], vacuole: [0, CELL_Y, 4] };
const NORTH = [-0.201, -0.98], WEST = [-0.98, 0.201];      // compass points on the ground (x, z): the view is to the north, so the afternoon Sun is on the left and shines on the side of the tree that is seen, where the followed leaf hangs
const DIRECT_MOST = (() => { let m = 0; for (let d = 1; d <= 365; d++) { const L = lightAt(d); m = Math.max(m, L.beam / (L.beam + L.sky)); } return m; })();   // the share of the light that comes straight from the Sun, at its most
const NEAR_NM = 11.5, VAC_NM = 15, VAC_PITCH = 4.2, PITCH = 2.9;

// The way to the Sun at 4 PM on a day of the year, in the park (x right, y up, z toward the viewer).
export function sunWay(day) { const s = sunAt(day), out = (k) => (Math.cos(s.az) * NORTH[k] + Math.sin(s.az) * WEST[k]) * Math.cos(s.el); return [out(0), Math.sin(s.el), out(1)]; }

const hash = (i, j) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ID = [0, 0, 0, 1];
const veinNear = (x) => SEC.veinX + Math.round((x - SEC.veinX) / SEC.veinEvery) * SEC.veinEvery;
const poreNear = (x) => SEC.pore + Math.round((x - SEC.pore) / SEC.poreEvery) * SEC.poreEvery;
// The loose cells below the tall ones, with air between them: where each is and how big, in micrometres. A cell cannot hang in air:
// each is held by cells it touches, and through them by the tall cells, the lower skin or a vein. So they start on a rough grid and are
// then moved until neighbours touch: cells that overlap push each other apart and cells near each other are drawn together. Where two touch
// their walls are pressed flat; here they reach TOUCH into each other. None crosses the cut face (y = 0) or lies above a pore, where there is a hollow.
export const TOUCH = 0.35;
// How many times a ball of half size r micrometres is split (`ball` in gl.js), x micrometres along the cut from the middle. A ball built of flat
// faces must still show a round outline: the middle of its longest edges, which lie SAG of its half size inside the true round, may stand no more
// than a pixel and a half inside it. The Cells scale shows the cut out to about 100 um from the middle, at 14 pixels to a micrometre. Farther out
// the cut is seen only from the Tissue scale, at about 3.
export const NEAR_X = 100, PX_CELLS = 14, PX_TISSUE = 3, SAG = [0.293, 0.134, 0.0426, 0.0114, 0.0029];
export function splits(r, x) { const px = Math.abs(x) < NEAR_X ? PX_CELLS : PX_TISSUE; for (let n = 1; n < 4; n++) if (r * SAG[n] * px < 1.5) return n; return 4; }
let placed = null;
export function loosePlaces() {
  if (placed) return placed;
  const roof = SEC.tall / 2 - SEC.tall, P = [];
  for (let r = 0; r < 5; r++) for (let j = 0; j < 2; j++) for (let i = -36; i <= 36; i++) {
    if (hash(i * 3 + 1 + r * 131, j * 7 + 2) < 0.24) continue;
    const rad = 5.7 + 2.5 * hash(i - 7, r + 3 + j);
    P.push({ i, j, r, rad, p: [(i + (r & 1) * 0.5) * 15.5 + (hash(i, r + 30 + j) - 0.5) * 7, 7.5 + j * 14.5 + (hash(i + 17, j + r) - 0.5) * 6, SEC.loose - 2 - r * 13.6 + (hash(i + 60, r + j * 5) - 0.5) * 7] });
  }
  const keep = (c) => {                                    // inside its layer, behind the cut, out of the veins and of the hollow above each pore
    const p = c.p; p[1] = clamp(p[1], c.rad + 0.3, 32);
    const vx = p[0] - veinNear(p[0]), vz = p[2] - SEC.veinZ, vd = Math.hypot(vx, vz) || 1, vr = SEC.veinR - 0.7 + c.rad - TOUCH; if (vd < vr) { p[0] += vx * (vr / vd - 1); p[2] += vz * (vr / vd - 1); }
    const h = p[0] - poreNear(p[0]); if (p[1] < 20 && p[2] < SEC.lower + 17 && Math.abs(h) < c.rad + 6) p[0] += (h < 0 ? -1 : 1) * (c.rad + 6 - Math.abs(h)) * 0.5;
    p[2] = clamp(p[2], SEC.lower + c.rad, roof - c.rad);
  };
  let near = [];                                           // the pairs close enough to matter, found again now and then
  const find = () => {
    const G = new Map(), W = 21, key = (x, y, z) => x * 4096 + y * 64 + z, at = P.map((c) => c.p.map((v, k) => Math.floor((v + (k ? 100 : 1000)) / W))); near = [];
    at.forEach((g, n) => { const k = key(...g); (G.get(k) || G.set(k, []).get(k)).push(n); });
    at.forEach((g, n) => { for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const m of G.get(key(g[0] + x, g[1] + y, g[2] + z)) || []) if (m > n && len(sub(P[m].p, P[n].p)) < P[m].rad + P[n].rad + 7) near.push(n, m); });
  };
  const step = (pull, push) => {
    for (let q = 0; q < near.length; q += 2) {
      const a = P[near[q]], b = P[near[q + 1]], dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, gap = l - (a.rad + b.rad - TOUCH), k = gap < 0 ? push : gap < 4.5 ? pull : 0;
      if (!k) continue; const m = k * gap / l; a.p[0] += dx * m; a.p[1] += dy * m; a.p[2] += dz * m; b.p[0] -= dx * m; b.p[1] -= dy * m; b.p[2] -= dz * m;
    }
    P.forEach(keep);
  };
  for (let t = 0; t < 60; t++) { if (t % 12 === 0) find(); step(t < 45 ? 0.1 : 0, 0.32); }
  // what is left a little short of its neighbours grows until it touches two of them; what nothing holds is left out
  for (let t = 0; t < 2; t++) {
    find(); const gaps = P.map((c) => [Math.max(roof - c.rad - c.p[2], 0), Math.max(c.p[2] - c.rad - SEC.lower, 0)]);
    for (let q = 0; q < near.length; q += 2) { const a = P[near[q]], b = P[near[q + 1]], gap = Math.max(len(sub(b.p, a.p)) - (a.rad + b.rad - TOUCH), 0); gaps[near[q]].push(gap); gaps[near[q + 1]].push(gap); }
    P.forEach((c, n) => { const g = gaps[n].sort((x, y) => x - y)[1]; if (g > 0 && g < 2.4) c.rad += g * 0.5; });
    for (let k = 0; k < 40; k++) step(0, 0.36);
  }
  find();
  const NEAR = 0.3, links = P.map(() => []), held = new Set(), todo = [];
  for (let q = 0; q < near.length; q += 2) { const n = near[q], m = near[q + 1]; if (len(sub(P[m].p, P[n].p)) < P[n].rad + P[m].rad + NEAR) { links[n].push(m); links[m].push(n); } }
  P.forEach((c, n) => { if (c.p[2] + c.rad > roof - NEAR || c.p[2] - c.rad < SEC.lower + NEAR || Math.hypot(c.p[0] - veinNear(c.p[0]), c.p[2] - SEC.veinZ) < SEC.veinR - 0.7 + c.rad + NEAR) { held.add(n); todo.push(n); } });
  while (todo.length) for (const m of links[todo.pop()]) if (!held.has(m)) { held.add(m); todo.push(m); }
  placed = P.filter((c, n) => held.has(n)).map((c) => ({ cx: c.p[0], cy: c.p[1], cz: c.p[2], i: c.i, j: c.j, r: c.r, rad: c.rad, q: qaxis(unit([hash(c.i, c.j) - 0.5, hash(c.j, c.i + 5) - 0.5, 1]), hash(c.i + 4, c.r) * 3), sc: [c.rad, c.rad, c.rad] }));
  return placed;
}
// The seven chloroplasts of a loose cell: p, the middle, and d, the way out from the cell's middle in the cell's own turned frame. They lie flat
// against the wall, spread over it, seven places a golden angle apart, a little shifted.
export const LOOSE_PLAST = [1.75, 2.1, 0.7];
export function loosePlast({ cx, cy, cz, i, j, r, rad, q }) {
  return Array.from({ length: 7 }, (_, k) => {
    const u = 1 - 2 * (k + 0.5) / 7 + (hash(i * 5 + k, j + r * 9) - 0.5) * 0.14, a = k * 2.39996 + (hash(i + k * 3, j * 5 + r) - 0.5) * 0.5, w = Math.sqrt(Math.max(1 - u * u, 0)), d = [w * Math.cos(a), w * Math.sin(a), u];
    return { p: add([cx, cy, cz], qrot(q, mul(d, rad - 0.95))), d };
  });
}
const EDGE_I = Math.floor((CUT.half + 35) / SEC.pitch);     // how many cells a row has on either side of the followed one
// The tall cells in four rows, one behind the other, a little way past the window on either side (the leaf's surface hides the rest). x, y: the
// cell's middle; cz, half: the height of its middle and half its height. plast: its chloroplasts, each p, the middle, and a, the way round the
// cell's axis it lies. main: the followed cell.
export function tallPlaces() {
  const out = [];
  for (let row = 0; row < 4; row++) for (let i = -EDGE_I; i <= EDGE_I; i++) {
    const x = i * SEC.pitch + (row & 1) * 6.2, y = CELL_Y + row * 10.8, main = row === 0 && i === 0, half = main ? SEC.tall / 2 : SEC.tall / 2 - 1.5 * hash(i, 77 + row), cz = SEC.tall / 2 - half;
    const rings = row < 2 ? 7 : 4, per = row < 2 ? 5 : 3, plast = [];
    for (let j = 0; j < rings; j++) for (let m = 0; m < per; m++) {
      const a = -Math.PI / 2 + (m + ((main ? j + 1 : j) & 1) * 0.5) * 2 * Math.PI / per + (main ? 0 : (hash(i * 7 + j, m + row * 3) - 0.5) * 0.5), z = cz + (j - (rings - 1) / 2) * (2 * half - 5) / rings + (main ? 0 : (hash(i * 9 + j, m) - 0.5) * 1.2);
      plast.push({ p: [x + Math.cos(a) * WALL_R, y + Math.sin(a) * WALL_R, z], a, j, m });
    }
    out.push({ x, y, row, i, main, half, cz, plast });
  }
  return out;
}
// The front row of cells, which the dots of sunlight fall through (light.js): each cell's middle, its
// vacuole (r: its radius; z0, z1: of a tall cell, between which heights it is that wide) and its chloroplasts, each p, the middle, q, the way it is turned, and h, its half sizes.
export function sunLane() {
  return {
    tall: tallPlaces().filter((s) => s.row === 0).map((s) => ({ x: s.x, y: s.y, z0: s.cz - (s.half - CELL.vacGap - CELL.vacR), z1: s.cz + (s.half - CELL.vacGap - CELL.vacR), r: CELL.vacR, plast: s.plast.map((c) => ({ p: c.p, q: qaxis([0, 0, 1], c.a), h: CELL.plast })) })),
    loose: loosePlaces().filter((c) => c.j === 0).map((c) => ({ x: c.cx, y: c.cy, z: c.cz, r: c.rad - 0.6, plast: loosePlast(c).map((v) => ({ p: v.p, q: qmul(c.q, qalong(v.d)), h: LOOSE_PLAST })) })),
  };
}
// The two skins, each one layer of flat cells that fit together with no gaps: where each cell ends along the cut (x) and into the leaf (y), in
// micrometres. low: the lower skin, where pairs of small cells round a pore take the place of a flat cell.
export function skinCells(low) {
  const out = [], W = 19, wall = 0.2, h = low ? [SEC.bottom, SEC.lower] : [SEC.skin, SEC.top];
  for (let j = 0; j < 3; j++) {
    const edge = (i) => (i + (j & 1) * 0.45) * W + (hash(i, 5 + j + (low ? 40 : 0)) - 0.5) * 7, y0 = j * W + 0.1;
    for (let i = -31; i <= 31; i++) {
      let parts = [[edge(i), edge(i + 1)]];
      if (low && !(j & 1)) { const p = poreNear((parts[0][0] + parts[0][1]) / 2), a = p - 5, b = p + 5; parts = parts.flatMap(([x0, x1]) => x1 <= a || x0 >= b ? [[x0, x1]] : [[x0, a], [b, x1]].filter(([u, v]) => v - u > 0)); }
      for (const [x0, x1] of parts) if (x1 - x0 > 1) out.push({ at: [(x0 + x1) / 2, y0 + W / 2, (h[0] + h[1]) / 2], half: [(x1 - x0) / 2 - wall, W / 2 - wall, (h[1] - h[0]) / 2 - wall] });
    }
  }
  return out;
}
// The pipes of a vein, by where each lies in it (across, up from the vein's middle) and its radius: water pipes above, sugar pipes below.
export const PIPES = [
  ...[0.6, 1.25, 1.9, 2.55].map((a, k) => ({ x: 8.2 * Math.cos(a), z: 1 + 8.2 * Math.sin(a), r: k & 1 ? 2.5 : 2.3, water: true })),
  ...[0.87, 2.27].map((a) => ({ x: 3.6 * Math.cos(a), z: 1 + 3.6 * Math.sin(a), r: 2.1, water: true })),
  ...Array.from({ length: 8 }, (_, k) => 3.45 + k * 0.35).map((a) => ({ x: 8.6 * Math.cos(a), z: -1.5 + 8.6 * Math.sin(a), r: 1.42, water: false })),
  ...Array.from({ length: 4 }, (_, k) => 3.64 + k * 0.71).map((a) => ({ x: 5.2 * Math.cos(a), z: -1.5 + 5.2 * Math.sin(a), r: 1.42, water: false })),
];
class Batch { constructor() { this.a = []; } add(p, q, s, c, m) { this.a.push(p[0], p[1], p[2], q[0], q[1], q[2], q[3], s[0], s[1], s[2], c[0], c[1], c[2], c[3], m[0], m[1], m[2]); } data() { return new Float32Array(this.a); } }
const LAYOUT = [3, 4, 3, 4, 3];

export function makeWorld(gl) {
  const tree = buildTree(), L = tree.leaves, F = tree.focus, fi = L.indexOf(F);
  L.splice(fi, 1); L.push(F);                             // the followed leaf last, so the others can be drawn without it
  const S = L.map(() => ({})), fo = S[S.length - 1];
  const DEEP = gl.getParameter(gl.DEPTH_BITS) >= 24;
  const prog = { sky: program(gl, SH.SKY_VS, SH.SKY_FS), land: program(gl, SH.LAND_VS, SH.LAND_FS), leaf: program(gl, SH.LEAF_VS, SH.LEAF_FS), leafCast: program(gl, SH.LEAF_VS, SH.CAST_FS), wood: program(gl, SH.WOOD_VS, SH.WOOD_FS), woodCast: program(gl, SH.WOOD_VS, SH.CAST_FS), solid: program(gl, SH.SOLID_VS, SH.SOLID_FS), memb: program(gl, SH.MEMB_VS, SH.MEMB_FS) };
  const M = { box: box(), ball3: ball(3), ball4: ball(4), ball1: ball(1), ball2: ball(2), tube: tube(8, 1, false), disc: tube(20, 1, true), stick: tube(6, 1, false), sq: square() };
  const INK = { chl: leafRGB({ chl: 1, car: 0, anth: 0 }, 1, 2.4), car: leafRGB({ chl: 0, car: 1.3, anth: 0 }, 1, 1.9), anth: leafRGB({ chl: 0, car: 0, anth: 1 }, 1, 2.3) };

  // ---- shapes used once ---------------------------------------------------------------------------
  const quad = instanced(gl, M.sq, [3]); quad.set(new Float32Array([0, 0, 0]));
  // a leaf: each lobe is a strip between its two edges
  function leafMesh(lobes, fine) {
    const P = [], I = [], lobeOf = [];
    lobes.forEach((pts, li) => { const n = pts.length / 2 - 1, b = P.length / 3; for (const p of pts) { P.push(p[0], p[1], 0); lobeOf.push(li); } for (let i = 0; i < n; i++) { const a0 = b + i, a1 = b + i + 1, b0 = b + 2 * n + 1 - i, b1 = b + 2 * n - i; I.push(a0, a1, b1, a0, b1, b0); } });
    if (fine) {                                            // the blade is curved, and flat triangles cut across the curve: split every long edge, most finely round the window
      const mid = new Map(), want = (a, b) => { const mx = (P[a * 3] + P[b * 3]) / 2 - SPOT[0], my = (P[a * 3 + 1] + P[b * 3 + 1]) / 2 - SPOT[1]; const r = Math.hypot(mx, my); return r < 0.02 ? 0.003 : r < 0.08 ? 0.012 : 0.045; };
      const L = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1]);
      const m = (a, b) => { const key = a < b ? a * 65536 + b : b * 65536 + a; if (!mid.has(key)) { mid.set(key, P.length / 3); lobeOf.push(lobeOf[a]); P.push((P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, 0); } return mid.get(key); };
      const todo = []; for (let i = 0; i < I.length; i += 3) todo.push([I[i], I[i + 1], I[i + 2]]);
      I.length = 0;
      while (todo.length) {
        const [a, b, c] = todo.pop(), e = [[a, b, c], [b, c, a], [c, a, b]].map(([u, v, w]) => [L(u, v) / want(u, v), u, v, w]).sort((x, y) => y[0] - x[0])[0];
        if (e[0] <= 1) { I.push(a, b, c); continue; }
        const n = m(e[1], e[2]); todo.push([e[1], n, e[3]], [n, e[2], e[3]]);
      }
      if (P.length / 3 > 65535) throw new Error('leaf mesh too fine: ' + P.length / 3);
    }
    const nor = new Float32Array(P.length); lobeOf.forEach((li, k) => { nor[k * 3] = li; });   // which lobe each point is on, for the fold of a young leaf
    return { pos: new Float32Array(P), nor, idx: new Uint16Array(I) };
  }
  const LEAF = [3, 4, 4, 4], LN = 15, leaves = instanced(gl, leafMesh(leafShape.mid), LEAF), leafCasts = instanced(gl, leafMesh(leafShape.shade), LEAF), leafData = new Float32Array(L.length * LN);      // a copy's place, turn, light sent back and size, light let through and how open to the sky it hangs
  const oneLeaf = instanced(gl, leafMesh(leafShape.toothed, true), LEAF);
  // the face of the cut, away from the middle where the cells are built one by one: a ribbon as deep as the leaf is thick, wherever the cut line crosses the blade
  const cutFace = (() => {
    const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) c = !c; return c; };
    const lobeAt = (x, y) => { let best = -1, bs = 9; LOBES.forEach((l, li) => { const sd = Math.abs(y * Math.cos(l.a) - x * Math.sin(l.a)); if (sd < bs && inPoly(leafShape.toothed[li], x, y)) { best = li; bs = sd; } }); return best; };   // where two lobes overlap, the one whose middle vein is nearer: it lies on top when the leaf is folded
    const P = [], I = [], Lb = [], X = cutLocalAlong(), STEP = 0.002; let prev = -1;
    for (let t = -1.2; t <= 1.2; t += STEP) {
      const x = SPOT[0] + X[0] * t, y = SPOT[1] + X[1] * t, on = lobeAt(x, y);
      if (on >= 0) { const b = P.length / 3; P.push(x, y, 0, x, y, 1); Lb.push(on, 0, 0, on, 0, 0); if (prev === on) I.push(b - 2, b - 1, b, b, b - 1, b + 1); }
      prev = on;
    }
    const m = instanced(gl, { pos: new Float32Array(P), nor: new Float32Array(Lb), idx: new Uint16Array(I) }, LEAF); m.set(new Float32Array([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]));
    return m;
  })();
  const stalks = instanced(gl, M.tube, LAYOUT), stalkData = new Float32Array(L.length * 17);
  const lobeAngles = new Float32Array(LOBES.map((l) => l.a));
  const lobeDirs = new Float32Array(LOBES.flatMap((l) => [Math.cos(l.a) * l.len, Math.sin(l.a) * l.len]));

  // ---- the tree's wood ------------------------------------------------------------------------------
  const under = shelter(L, tree.bounds);                  // how much foliage lies between a place and the sky
  L.forEach((l) => { l.under = under(add(l.node, mul(l.n, 0.03))); });
  const wood = (() => {
    const m = woodMesh(tree.limbs), n = m.pos.length / 3, bark = new Float32Array(n * 4), vao = gl.createVertexArray();
    for (const r of m.rings) { const u = under(r.at); for (let i = r.first; i < r.first + r.n; i++) { bark.set(m.bark.subarray(i * 3, i * 3 + 3), i * 4); bark[i * 4 + 3] = u; } }
    gl.bindVertexArray(vao);
    [[m.pos, 3], [m.nor, 3], [bark, 4]].forEach(([data, size], loc) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { draw() { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_INT, 0); } };
  })();

  // ---- the cut leaf: cells, in micrometres ----------------------------------------------------------
  const cells = { ball1: new Batch(), ball2: new Batch(), disc: new Batch(), glassBall: new Batch(), glassCaps: new Batch(), vac2: new Batch(), vac3: new Batch(), vacCaps: new Batch(), env: new Batch(), back: new Batch(), ball3: new Batch(), glassCapsFine: new Batch(), vacCapsFine: new Batch(), glassFine: new Batch(), skin: new Batch(), skinFine: new Batch(), wide: new Batch(), narrow: new Batch() };
  // behind the four rows of cells that are drawn, the rest of the leaf: one slab, clear at the two skins
  for (const [z0, z1, c] of [[SEC.lower, SEC.skin, 0], [SEC.skin, SEC.top, 1], [SEC.bottom, SEC.lower, 1]]) cells.back.add([0, CELL_Y + 3 * 10.8 + 7.5, (z0 + z1) / 2], [0, 0, 0, 1], [CUT.half + 44, 1.2, (z1 - z0) / 2], c ? [0.4, 0.46, 0.4, 1] : [0, 0, 0, 1], [15, 0, 0]);
  const toneOf = (x, low) => Math.round(clamp(1 - Math.abs(x - veinNear(x)) / 75) * 3) + (low ? 4 : 0);   // cells beside a vein run a few days behind; loose cells make little anthocyanin
  const WALL = [0.86, 0.94, 0.82, 0.035], rotZ = (a) => qaxis([0, 0, 1], a), toX = qaxis([0, 1, 0], Math.PI / 2);
  // where cells are: behind the wall of the window, and behind its two side walls. Each gives a place and how many cells deep it is from a cut face.
  const lane = sunLane();
  for (const s of tallPlaces()) {
    const { main, half, cz } = s, tone = toneOf(s.x, false), pos = [s.x, s.y, cz];
    const close = s.row < 2 && Math.abs(s.i) <= 3, fine = s.row < 2 && Math.abs(s.x) < NEAR_X;          // the cells the zoom passes close to are built from finer shapes
    (fine ? cells.glassCapsFine : cells.glassCaps).add(pos, ID, [SEC.r * 0.97, SEC.r * 0.97, half], WALL, [1, 0, 0]);
    (fine ? cells.vacCapsFine : cells.vacCaps).add(pos, ID, [CELL.vacR, CELL.vacR, half - CELL.vacGap], [0, 0, 0, 1], [2, 0, tone]);
    const big = s.row < 2 ? 1 : 1.45;
    for (const { p, a, j, m } of s.plast) {
      const q = rotZ(a), sc = [CELL.plast[0], CELL.plast[1] * big, CELL.plast[2] * big];
      if (!main) { (close ? cells.ball3 : cells['ball' + splits(sc[2], s.x)]).add(p, q, sc, [0, 0, 0, 1], [4, 0, tone]); continue; }
      // the followed cell's chloroplasts are built in full: a clear envelope round stacks of membrane
      const followed = j === 3 && m === 0, rnd = rng(1000 + j * 10 + m);
      cells.env.add(p, q, sc, [0, 0, 0, 1], [6, 0, tone]);
      for (let g = 0; g < 26; g++) {
        const v = (rnd() - 0.5) * 3.0, w = (rnd() - 0.5) * 4.2, u = (rnd() - 0.5) * 0.64, rad = 0.17 + 0.07 * rnd(), hh = 0.05 + 0.08 * rnd(), th = 0.06 + 0.9 * rnd();
        if ((u / 0.45) ** 2 + (v / 1.55) ** 2 + (w / 2.1) ** 2 > 1 || (followed && Math.hypot(v, w) < 0.47)) continue;
        cells.disc.add(add(p, qrot(q, [u, v, w])), qmul(q, toX), [rad, rad, hh], [0, 0, 0, 1], [5, th, 0]);
      }
      for (let g = 0; g < 16; g++) {                      // drops of fat that fill with carotenoids as the stacks are taken apart
        const v = (rnd() - 0.5) * 3.2, w = (rnd() - 0.5) * 4.2, u = (rnd() - 0.5) * 0.7, rad = 0.15 + 0.12 * rnd();
        if ((u / 0.4) ** 2 + (v / 1.7) ** 2 + (w / 2.1) ** 2 > 1 || (followed && Math.hypot(v, w) < 0.5)) continue;
        cells.ball3.add(add(p, qrot(q, [u, v, w])), ID, [rad, rad, rad], [0, 0, 0, 1], [14, 0.1 + 0.8 * rnd(), tone]);
      }
      if (followed) for (let k = 0; k < 7; k++) {         // single sheets of the same membrane run out from the stack's edge to the stacks round it
        const a = k * 2.4 + 0.4, l = 0.3 + 0.12 * rnd(), lq = qmul(qmul(q, toX), rotZ(a));
        cells.disc.add(add(p, qrot(lq, [0.2 + l, 0, 0.012 + 0.02 * k])), lq, [l, 0.07 + 0.05 * rnd(), 0.0045], [0, 0, 0, 1], [5, 0.15 + 0.1 * k, 0]);
      }
      if (followed) for (let k = 0; k < 8; k++) cells.disc.add(add(p, qrot(q, [(3.5 - k) * 0.02, 0, 0])), qmul(q, toX), [0.24, 0.24, 0.0085], [0, 0, 0, 1], [5, k === 0 ? -1 : 0.1 * k, 0]);   // the stack the zoom goes into; its outer disc stays to the end
    }
  }
  // loose cells with air between them, below the tall ones
  for (const c of loosePlaces()) {
    const { cx, cy, cz, rad, q, sc } = c, tone = toneOf(cx, true);
    const close = cy < 16 && Math.abs(cx) < 170;          // these are seen from close by: finer shapes
    (close ? cells.glassFine : cells.glassBall).add([cx, cy, cz], q, sc, WALL, [1, 0, 0]);
    cells['vac' + splits(rad - 0.6, cx)].add([cx, cy, cz], q, sc.map((v) => v - 0.6), [0, 0, 0, 1], [2, 0, tone]);       // the vacuole fills the cell inside a thin layer that holds the chloroplasts
    for (const { p, d } of loosePlast(c)) (close ? cells.ball3 : cells['ball' + splits(2.1, cx)]).add(p, qmul(q, qalong(d)), LOOSE_PLAST, [0, 0, 0, 1], [4, 0, tone]);
  }
  // the two skins: one layer of clear cells each, with pores in the lower one
  for (const low of [false, true]) for (const c of skinCells(low)) (c.at[1] < 20 && Math.abs(c.at[0]) < 110 ? cells.skinFine : cells.skin).add(c.at, ID, c.half, [0.9, 0.95, 0.88, 0.08], [1, 0, 0]);
  for (let x = poreNear(-CUT.half - 60); x < CUT.half + 60; x += SEC.poreEvery) for (const y of [9.6, 47.6]) for (const g of [1, -1]) {      // a pore: a gap between two small cells that hold chloroplasts
    const p = [x + g * 2.95, y, (SEC.lower + SEC.bottom) / 2]; cells.glassFine.add(p, ID, [1.95, 6.6, 3.8], WALL, [1, 0, 0]);
    for (const k of [-1, 0, 1]) cells.ball3.add(add(p, [0.1 * g, k * 3.1, 0]), ID, [0.8, 1.3, 1.6], [0, 0, 0, 1], [4, 0, 4]);
  }
  // veins: water pipes (thick walls) above, sugar pipes (small) below, inside a ring of cells. They run back from the cut, which goes through them.
  for (let v = veinNear(-CUT.half - 20); v <= CUT.half + 20; v += SEC.veinEvery) {
    const along = qaxis([1, 0, 0], -Math.PI / 2);                                           // turns z to point along y
    for (let k = 0; k < 12; k++) for (let j = 0; j < 3; j++) { const a = k * 6.283 / 12; cells.glassCaps.add([v + (SEC.veinR - 5) * Math.cos(a), 11 + j * 21, SEC.veinZ + (SEC.veinR - 5) * Math.sin(a)], along, [4.3, 4.3, 10.2], [0.9, 0.95, 0.88, 0.12], [1, 0, 0]); }
    for (const p of PIPES) (p.water ? cells.wide : cells.narrow).add([v + p.x, 27.6, SEC.veinZ + p.z], along, [p.r, p.r, 27], p.water ? [0.86, 0.8, 0.6, 1] : [0.62, 0.72, 0.55, 1], [18, 0, 0]);
  }
  const capsuleMesh = (sides, rings) => {                  // a ball cut at its middle; the shader pulls the halves apart into a capsule
    const P = [], N = [], I = [];
    for (const sg of [1, -1]) { const b = P.length / 3;
      for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) { const t = j / rings * Math.PI / 2, a = i / sides * 6.2832, n = [Math.cos(t) * Math.cos(a), Math.cos(t) * Math.sin(a), sg * Math.sin(t)]; P.push(n[0], n[1], n[2] + sg); N.push(...n); }
      for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = b + j * (sides + 1) + i, c = a + sides + 1; sg > 0 ? I.push(a, a + 1, c, c, a + 1, c + 1) : I.push(a, c, a + 1, c, c + 1, a + 1); } }
    for (let i = 0; i < sides; i++) { const a = i, c = (rings + 1) * (sides + 1) + i; I.push(a, c, a + 1, c, c + 1, a + 1); }
    return { pos: new Float32Array(P), nor: new Float32Array(N), idx: new Uint16Array(I) };
  };
  const capsule = capsuleMesh(12, 4), capsuleFine = capsuleMesh(48, 10);
  const mk = (mesh, batch) => { const o = instanced(gl, mesh, LAYOUT); o.set(batch.data()); return o; };
  const C = { back: mk(M.box, cells.back), ball1: mk(M.ball1, cells.ball1), ball2: mk(M.ball2, cells.ball2), disc: mk(M.disc, cells.disc), glassBall: mk(M.ball3, cells.glassBall), glassCaps: mk(capsule, cells.glassCaps), vac2: mk(M.ball2, cells.vac2), vac3: mk(M.ball3, cells.vac3), vacCaps: mk(capsule, cells.vacCaps), env: mk(M.ball4, cells.env), ball3: mk(M.ball3, cells.ball3), skin: mk(pillow(2, 6), cells.skin), skinFine: mk(pillow(4, 6), cells.skinFine), glassFine: mk(M.ball4, cells.glassFine), wide: mk(pipe(28, 0.72), cells.wide), narrow: mk(pipe(18, 0.84), cells.narrow), glassCapsFine: mk(capsuleFine, cells.glassCapsFine), vacCapsFine: mk(capsuleFine, cells.vacCapsFine) };

  // ---- molecules, in nanometres -------------------------------------------------------------------
  const EL_PALE = { C: [[0.86, 0.84, 0.88], 0.062], O: [[0.36, 0.02, 0.1], 0.075] };   // in the red water of the vacuole the usual greys and reds would not show
  const shapes = pigmentShapes(), EL = { C: [[0.32, 0.35, 0.38], 0.062], N: [[0.3, 0.45, 1.0], 0.075], O: [[1.0, 0.3, 0.24], 0.075], Mg: [[0.85, 1.0, 0.78], 0.13] };
  function molecule(balls, sticks, shape, at, q, kind, th, id, ink, el = EL) {
    for (const [a, b] of shape.conj) { const d = [b[0] - a[0], b[1] - a[1], 0], l = len(d); sticks.add(add(at, qrot(q, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0])), qmul(q, qalong(d)), [0.052, 0.052, l / 2], [ink[0], ink[1], ink[2], 1], [kind, th, id]); }
    for (const [a, b] of shape.rest) { const d = [b[0] - a[0], b[1] - a[1], 0], l = len(d); sticks.add(add(at, qrot(q, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0])), qmul(q, qalong(d)), [0.02, 0.02, l / 2], [...el.C[0].map((v) => Math.min(1, v * 1.9)), 0], [kind, th, id]); }
    for (const a of shape.atoms) { const [c, r] = el[a.el]; balls.add(add(at, qrot(q, [a.p[0], a.p[1], 0])), ID, [r, r, r], [c[0], c[1], c[2], 0], [kind, th, id]); }
  }
  // on the membrane: chlorophylls and carotenoids, about three to one. Those near the middle are built atom by atom; the rest, far off, are flat outlines.
  // One carotenoid lies just above the middle of the view, where it stays in sight while the carotenoids last.
  const mem = { balls: new Batch(), sticks: new Batch(), flat: new Batch(), list: [] };
  for (let j = -84; j <= 84; j++) for (let i = -84; i <= 84; i++) {
    const h = hash(i * 3 + 1, j * 5 + 2), first = i === 0 && j === 0, th = first ? 0 : 0.04 + 0.92 * hash(i + 77, j - 19);
    const x = first ? 0 : (i + (hash(i, j + 3) - 0.5) * 0.45) * PITCH, y = first ? 0 : (j + (hash(i + 9, j) - 0.5) * 0.45) * PITCH, r = Math.hypot(x, y);
    if (r > 236 || (!first && h > 0.9)) continue;
    const isChl = first || (h < 0.66 && !(i === 0 && j === 1)), q = first ? qmul(rotZ(0.5), qaxis([1, 0, 0], 0.5)) : qmul(rotZ(hash(i - 5, j + 13) * 6.283), qaxis([1, 0, 0], 0.35 + 0.75 * hash(i + 31, j - 7))), at = [x, y, 0.62];
    if (r < NEAR_NM && mem.list.length < 63) { const id = mem.list.length; mem.list.push({ x, y, z: at[2], kind: isChl ? 'chl' : 'car', th: isChl ? th : th * 0.9, id }); molecule(mem.balls, mem.sticks, isChl ? shapes.chl : shapes.car, at, q, isChl ? 7 : 8, isChl ? th : th * 0.9, id, isChl ? INK.chl : INK.car); }
    else if (isChl) mem.flat.add(at, q, [0.5, 0.5, 1], [...INK.chl, 1], [10, th, 0]);
    else mem.flat.add(at, q, [1.2, 0.05, 1], [...INK.car, 1], [11, th * 0.9, 0]);
  }
  // in the vacuole: anthocyanin in water, drawn far more crowded than it is
  const vac = { balls: new Batch(), sticks: new Batch(), list: [] };
  { const n = Math.ceil(VAC_NM / VAC_PITCH), all = [];
    for (let k = -n; k <= n; k++) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const first = !i && !j && !k, p = first ? [0, 0, 0] : [(i + (hash(i, j * 7 + k) - 0.5) * 0.7) * VAC_PITCH, (j + (hash(j, k * 5 + i) - 0.5) * 0.7) * VAC_PITCH, (k + (hash(k, i * 3 + j) - 0.5) * 0.7) * VAC_PITCH];
      if (len(p) < VAC_NM && (first || len(p) > 3.2) && (first || hash(i * 11 + k, j * 13 - k) < 0.8)) all.push({ p, th: first ? 0.02 : 0.04 + 0.92 * hash(i + 77 + k * 3, j - 19), q: first ? qmul(rotZ(0.3), qaxis([1, 0, 0], 0.45)) : qaxis(unit([hash(i, j) - 0.5, hash(j, k) - 0.5, hash(k, i) - 0.5]), hash(i + j, k) * 6.283) });
    }
    all.sort((a, b) => len(a.p) - len(b.p));
    all.forEach((m, n2) => { const id = Math.min(n2, 63); if (n2 < 63) vac.list.push({ x: m.p[0], y: m.p[1], z: m.p[2], kind: 'anth', th: m.th, id }); molecule(vac.balls, vac.sticks, shapes.anth, m.p, m.q, 9, m.th, id, INK.anth.map((v) => mix(v, 1, 0.82)), EL_PALE); }); }   // drawn pale so that it shows against the red of the water round it
  // Beyond those, out to a quarter of a micrometre: the same molecules as flat outlines, thinning with distance, so that the water is not empty on the way in
  const vacFar = new Batch();
  for (const [r0, r1, pitch] of [[VAC_NM, 40, 5.5], [40, 100, 7.5], [100, 250, 10]]) { const n = Math.ceil(r1 / pitch), pale = INK.anth.map((v) => mix(v, 1, 0.82));
    for (let k = -n; k <= n; k++) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const p = [(i + (hash(i + r0, j * 7 + k) - 0.5) * 0.8) * pitch, (j + (hash(j, k * 5 + i + r0) - 0.5) * 0.8) * pitch, (k + (hash(k + r0, i * 3 + j) - 0.5) * 0.8) * pitch], r = len(p);
      if (r < r0 || r >= r1 || hash(i * 11 + k, j * 13 - k + r0) > 0.8) continue;
      vacFar.add(p, qaxis(unit([hash(i, j + r0) - 0.5, hash(j, k) - 0.5, hash(k, i + r0) - 0.5]), hash(i + j, k + r0) * 6.283), [0.62, 0.24, 1], [...pale, 1], [16, 0.04 + 0.92 * hash(i + 77 + k * 3, j - 19 + r0), 0]);
    } }
  const N = { vacFar: mk(M.sq, vacFar), memBalls: mk(M.ball2, mem.balls), memSticks: mk(M.stick, mem.sticks), memFlat: mk(M.sq, mem.flat), vacBalls: mk(M.ball2, vac.balls), vacSticks: mk(M.stick, vac.sticks), light: instanced(gl, M.sq, LAYOUT), sun: instanced(gl, M.sq, LAYOUT), mid: instanced(gl, M.sq, LAYOUT), rings: instanced(gl, M.sq, LAYOUT) };

  // ---- light: dots that each stand for a little light of one wavelength ---------------------------
  // How many dots fall goes with the light reaching the leaf on the date shown (sun.k, from lightAt in model.js). A dot that has
  // finished falling waits before it sets out again: not at all in the most light of the year, longer the less light there is.
  const wake = (dt, fall) => wakeChance(dt, sun.k, fall);
  const PH = 34, PH_FALL = 32 / 7, photons = Array.from({ length: PH }, () => ({ y: 99 })), flash = new Float32Array(64), R = rng(77);
  const absorbs = (kind, l) => { const t = bandTable(kind), i = clamp(Math.round((l - NM0) / NSTEP), 0, t.length - 1); let mx = 0; for (let k = 0; k < t.length; k++) mx = Math.max(mx, t[k]); return 1 - Math.exp(-3 * t[i] / mx); };
  const fresh = (p, where, spread) => { p.idle = false; p.l = 400 + 300 * R(); p.c = bright(wavelengthRGB(p.l), 1.7).map(encode); p.x = (R() - 0.5) * 2 * (where === 'membrane' ? 5 : 4.5); p.z = where === 'membrane' ? 0.45 + 0.9 * R() : (R() - 0.5) * 5; p.y = spread ? (R() - 0.5) * 32 : 16; p.tried = -1; if (spread && R() >= sun.k) p.idle = true; };
  let lightWhere = '';
  // Moves the light on by dt seconds. Light comes down through the leaf, which is along -y here. p: the followed leaf's pigments.
  function stepLight(dt, where, p) {
    if (where !== lightWhere) { lightWhere = where; for (const ph of photons) fresh(ph, where, true); flash.fill(0); }
    const list = where === 'membrane' ? mem.list : vac.list, amount = { chl: p.chl, car: p.car, anth: p.anth }, w = wake(dt, PH_FALL);
    for (let i = 0; i < 64; i++) flash[i] *= Math.exp(-dt * 2.6);
    for (const ph of photons) {
      if (ph.idle) { if (R() < w) fresh(ph, where, false); continue; }
      const y0 = ph.y; ph.y -= dt * 7;
      for (const m of list) {
        if (m.y > y0 || m.y <= ph.y || m.id === ph.tried || amount[m.kind] < m.th + 0.06) continue;
        if (Math.hypot(ph.x - m.x, where === 'membrane' ? 0 : ph.z - m.z) > (m.kind === 'car' ? 1.0 : 0.8)) continue;
        ph.tried = m.id;
        if (R() < absorbs(m.kind, ph.l)) { flash[m.id] = 1; ph.idle = true; break; }
      }
      if (ph.y < -16) ph.idle = true;
    }
  }
  const lightData = new Float32Array(PH * 17);
  function loadLight() { if (cam.where !== lightWhere) { lightWhere = cam.where; for (const ph of photons) fresh(ph, cam.where, true); flash.fill(0); }
    photons.forEach((ph, i) => lightData.set([ph.x, ph.y, ph.z, 0, 0, 0, 1, 0.24, 0.24, 1, ph.c[0], ph.c[1], ph.c[2], ph.idle ? 0 : 1, 12, 0, 0], i * 17)); N.light.set(lightData, gl.DYNAMIC_DRAW); }

  // ---- sunlight coming down through the cut leaf, in micrometres (light.js) ----------------------------
  const sunlight = makeSunlight(lane, () => sun.k), beams = sunlight.beams, SUN_R = DOT.r, SUN_END = DOT.end, sunData = new Float32Array(beams.length * 17);
  let beamsSet = false;
  function stepSun(dt, p) { beamsSet = true; stepMid(dt); sunlight.step(dt, p); }      // moves the sunlight on by dt seconds. p: the followed leaf's pigments
  // Between the dots drawn among the cells and the ones drawn among the molecules the scale changes several thousand times, and a dot
  // big enough to see at one end is far too big at the other. So the same falling light is drawn at three sizes in between as well, each a tenth of the one before, each
  // round the place being looked at, each in sight only while its dots are between a pixel and a few dozen pixels across. These fall straight through.
  const MID_R = [0.26, 0.025, 0.0025], MID_N = 40, RM = rng(523), midData = new Float32Array(MID_R.length * MID_N * 17);
  const mids = MID_R.map(() => Array.from({ length: MID_N }, () => { const l = 400 + 300 * RM(); return { u: RM(), x: (RM() - 0.5) * 80, y: (RM() - 0.5) * 16, c: bright(wavelengthRGB(l), 1.7).map(encode), idle: null }; }));
  function stepMid(dt) { const w = wake(dt, 12); for (const tier of mids) for (const m of tier) {
    if (m.idle === null) m.idle = RM() >= sun.k;          // at the start, as many are falling as the light gives
    if (m.idle) { if (RM() < w) { m.idle = false; m.u = 0; } else continue; }
    m.u += dt / 12; if (m.u >= 1) { m.u -= 1; m.x = (RM() - 0.5) * 80; m.y = (RM() - 0.5) * 16; const l = 400 + 300 * RM(); m.c = bright(wavelengthRGB(l), 1.7).map(encode); if (RM() >= w) m.idle = true; } } }
  function loadMid(wall, ks) {                              // drawn round the place looked at, in its own nanometres: x along, y up the leaf, z toward the viewer. wall: there is a membrane at z = 0, and the light is kept in front of it
    mids.forEach((tier, t) => tier.forEach((m, i) => { const r = MID_R[t] * 1000, v = m.idle ? 0 : ks[t] * smooth(m.u / 0.15) * smooth((1 - m.u) / 0.15); midData.set([m.x * r, (60 - 120 * m.u) * r, (wall ? (m.y + 9) * 0.5 : m.y) * r, 0, 0, 0, 1, r, r, 1, m.c[0], m.c[1], m.c[2], v, 12, 0, 0], (t * MID_N + i) * 17); }));
    N.mid.set(midData, gl.DYNAMIC_DRAW);
  }
  function loadSun(k) {                                    // k: how strongly the dots are drawn. A dot comes into sight above the leaf and goes out of sight below it gradually.
    beams.forEach((b, i) => { const t = b.dying, r = SUN_R * (1 + 2.2 * t), v = b.idle ? 0 : k * (t ? 1.5 * (1 - t) * (1 - t) : smooth((b.z0 - b.z) / 18) * smooth((b.z - SUN_END) / 18)), g = Math.max(1, v); sunData.set([b.x || 0, b.y || 0, b.z || 0, 0, 0, 0, 1, r, r, 1, b.c ? b.c[0] * g : 0, b.c ? b.c[1] * g : 0, b.c ? b.c[2] * g : 0, Math.min(1, v), 12, 0, 0], i * 17); });
    N.sun.set(sunData, gl.DYNAMIC_DRAW);
  }

  // ---- the season -----------------------------------------------------------------------------------
  let day = -1, castDay = NaN; const tmp = { chl: 0, car: 0, anth: 0 }, pal = { body: new Float32Array(32), dot: new Float32Array(32), vac: new Float32Array(32), size: new Float32Array(8), back: new Float32Array(3), water: new Float32Array(3) };
  const focusAt = (dd) => dd ? pigments(day + dd, F.T) : fo.p;
  // The followed leaf's light a few days earlier or later, and in a vein, which holds less pigment and keeps its green longest.
  const lightThen = (dd, k = 1, less = 1) => { const p = pigments(day + dd, F.T); tmp.chl = p.chl * less; tmp.car = p.car * less; tmp.anth = p.anth * less; const l = leafLight(tmp); return { R: l.R.map((v) => v * k), T: l.T.map((v) => v * k) }; };
  const sun = { dir: [0, 1, 0], light: [0, 1, 0], sky: 0, lit: 0, cover: 1, sin: 0, k: 1, direct: 1, beam: [1, 1, 1], skyE: [1, 1, 1], gnd: [0, 0, 0] };
  // How the eye sets itself to the light: a white face turned half toward the Sun is always near the top of what the screen can show, a little
  // darker on a dim day than on a bright one (the eye does not make up for all of a change).
  const SKY_BLUE = [0.78, 1.0, 1.57], face = (L) => 0.5 * L.beam + L.sky, FACE_MOST = (() => { let m = 0; for (let d = 1; d <= 365; d++) m = Math.max(m, face(lightAt(d))); return m; })();
  function update(d) {
    if (d === day) return; day = d;
    { const s = sunAt(d), L = lightAt(d), hx = Math.cos(s.az) * NORTH[0] + Math.sin(s.az) * WEST[0], hz = Math.cos(s.az) * NORTH[1] + Math.sin(s.az) * WEST[1], e = Math.max(s.el, 0.07);
      sun.dir = sunWay(d); sun.light = [hx * Math.cos(e), Math.sin(e), hz * Math.cos(e)]; sun.sin = Math.sin(s.el);
      // The light on the leaf from the model (lightAt): the dots of light fall at a rate in step with it, and the tree, lawn and hills
      // are drawn brighter the more there is, on a scale of how much it is against the year's most (the eye judges light by its ratios).
      // The sky's colours go by the Sun's height: day-blue until it is near the horizon, darkening through twilight to 8 degrees below.
      // Light straight from the Sun gives lit and shaded sides and shadows; once the Sun has set only the even light of the sky is left.
      sun.k = L.rel; sun.lit = smooth(1 + Math.log10(Math.max(L.rel, 1e-6)) / 2); sun.sky = smooth((L.deg + 8) / 12);
      sun.direct = L.beam / (L.beam + L.sky) / DIRECT_MOST;
      const see = 1.6 / face(L) * Math.pow(face(L) / FACE_MOST, 0.1), level = (L.beam * Math.max(sun.sin, 0) + L.sky) * see;
      sun.beam = beamRGB(L.deg).map((v) => v * L.beam * see); sun.skyE = SKY_BLUE.map((v) => mix(1, v, L.blue) * L.sky * see); sun.gnd = [0.055, 0.095, 0.026].map((v) => v * level); }
    let cover = 0;      // how much leaf the crown holds, against the full crown: the share of light it stops
    for (let i = 0; i < L.length; i++) {
      const l = L[i], o = place(l, d, S[i]), c = leafLight(o.p), lit = 0.86 + 0.28 * l.r3, sc = l.len * o.size, k = i * LN;
      if (!o.state) cover += o.size * o.size;
      leafData.set(o.pos, k); leafData.set(o.q, k + 3); for (let j = 0; j < 3; j++) { leafData[k + 7 + j] = c.R[j] * lit; leafData[k + 11 + j] = c.T[j] * lit; } leafData[k + 10] = sc;
      const m = l.pl * o.size, back = qrot(o.q, [-1, 0, 0]), foot = o.state ? add(o.pos, mul(back, m)) : l.node, dv = sub(o.pos, foot), dl = len(dv) || 1e-6;   // the stalk falls with the leaf
      const w = 0.00055 * (0.4 + 0.6 * o.size);
      stalkData.set([(foot[0] + o.pos[0]) / 2, (foot[1] + o.pos[1]) / 2, (foot[2] + o.pos[2]) / 2, ...qalong(dv), w, w, dl / 2, 0.2 * lit, 0.035 * lit, 0.03 * lit, 1, 17, 1, 0], i * 17);
    }
    sun.cover = cover / L.length;
    for (let i = 0; i < L.length; i++) { const open = S[i].state ? Math.exp(-0.4 * sun.cover) : Math.exp(-L[i].under * sun.cover); leafData[i * LN + 14] = open; stalkData[i * 17 + 15] = open; }      // a leaf on the lawn has the crown over it
    leaves.set(leafData, gl.DYNAMIC_DRAW); leafCasts.set(leafData, gl.DYNAMIC_DRAW); castDay = NaN; stalks.set(stalkData, gl.DYNAMIC_DRAW);
    oneLeaf.set(new Float32Array([0, 0, 0, 0, 0, 0, 1, ...leafData.subarray((L.length - 1) * LN + 7, (L.length - 1) * LN + 10), 1, ...leafData.subarray((L.length - 1) * LN + 11, L.length * LN)]), gl.DYNAMIC_DRAW);
    // the colours of a cell's parts, for cells near a vein (which run behind) and far from one, tall and loose
    for (let key = 0; key < 8; key++) {
      const p = focusAt(-2.5 * (key & 3)), share = key < 4 ? 1 : 0.2, pl = { chl: p.chl, car: p.car, anth: 0 }, vc = { chl: 0, car: 0, anth: p.anth * share };
      const body = leafRGB(pl, 2.0, 1.6), dotc = leafRGB(pl, 3.4, 1.35), v = leafRGB(vc, 1.25, 1.6);
      pal.body.set([...body, 1], key * 4); pal.dot.set([...dotc, p.chl], key * 4); pal.vac.set([...v, 0.05 + 0.9 * vc.anth], key * 4); pal.size[key] = mix(0.7, 1, smooth(p.chl * 1.6));
      if (key === 0) pal.water.set(sapRGB(vc.anth, 1.25, 1.6).map((c) => c * 0.7));   // seen from inside the vacuole: its sap, clear until anthocyanin colors it
    }
    pal.back.set(leafRGB(fo.p).map((c) => c * 0.3));        // the rest of the leaf behind the cells that are drawn, in shade: the leaf's own color
  }

  function cutLocalAlong() { const n0 = unit([2 * DROOP * SPOT[0], 2 * DROOP * SPOT[1], 1]), wl = qrot(qconj(F.q), F.look), Y = unit(sub(wl, mul(n0, dot(wl, n0)))), X = cross(Y, n0); return unit([X[0], X[1], 0]); }
  // ---- frames -----------------------------------------------------------------------------------------
  // The followed leaf, and the frame of the cut in it (x along the wall, y into the leaf, z up through it), in the world.
  const cutLocal = { along: cutLocalAlong(), q: ID, y: [0, 1, 0], n: [0, 0, 1], top: [0, 0, 0], fold: -1 };   // the frame of the cut, in the leaf's own axes; it turns with the blade while a young leaf is still folded
  function setCut(fold) {
    if (fold === cutLocal.fold) return; cutLocal.fold = fold;
    const e = 1e-4, A = cutLocal.along, p0 = bladeAt(SPOT[0], SPOT[1], 0, fold), tx = sub(bladeAt(SPOT[0] + A[0] * e, SPOT[1] + A[1] * e, 0, fold), p0), ty = sub(bladeAt(SPOT[0] - A[1] * e, SPOT[1] + A[0] * e, 0, fold), p0);
    let n = unit(cross(tx, ty)); if (n[2] < 0) n = mul(n, -1);
    const X = unit(tx), Y = cross(n, X);
    cutLocal.q = quatOf(X, Y, n); cutLocal.y = Y; cutLocal.n = n; cutLocal.top = p0; cutLocal.stretch = len(tx) / e;   // the blade's curve stretches the drawn surface a little along the cut, most while it hangs folded
  }
  setCut(0);
  const SKIN_GAP = 1.5;                                    // the tops of the skin cells lie this far (micrometres) under the leaf's drawn surface, which stands for its waxy coat
  function frames(calm, cut = 0) {                         // cut: how far the part of the leaf beyond the cut has been moved off, in leaf lengths
    const unit = 1e-6 * Math.sqrt(fo.size);                 // a young leaf's cells are smaller: the cut and its cells are drawn at the square root of the leaf's size
    const fold = foldOf(fo.size); setCut(fold);
    const q = calm ? fo.calm : fo.q, sc = F.len * fo.size, tq = qmul(q, cutLocal.q), top = add(fo.pos, qrot(q, mul(add(cutLocal.top, mul(cutLocal.y, cut)), sc)));
    return { leafPos: fo.pos, leafQ: q, leafScale: sc, cutQ: tq, unit, cutO: sub(top, mul(qrot(tq, [0, 0, 1]), (SEC.top + SKIN_GAP) * unit)), centre: add(fo.pos, qrot(q, mul(bladeAt(0.42, 0, 0, fold), sc))), fold };
  }

  // Light bends as it goes into a leaf (Snell's law, with 1.4 for a wet wall), so inside it comes down from the upper face at no more than 46 degrees
  // from square, however low the Sun is. The cells are shaded by light from there, with some from the viewer's side, since the cut face is open to it.
  function lightInside(q) {
    const n = qrot(q, [0, 0, 1]), flat = sub(sun.light, mul(n, dot(sun.light, n))), d = add(mul(flat, 1 / 1.4), mul(n, Math.sqrt(Math.max(1 - dot(flat, flat) / 1.96, 0)))), l = unit(add(d, mul(cam.b, 0.75)));
    sunV.set([dot(l, cam.r), dot(l, cam.u), dot(l, cam.b)]);
  }
  // ---- drawing ----------------------------------------------------------------------------------------
  const mv = new Float32Array(16), sm = new Float32Array(16), pm = new Float32Array(16), ray = new Float32Array(9), sunV = new Float32Array(3), n3 = new Float32Array(9);
  let cam = null;
  // Sets the camera for one part of the model: where its own origin is, how it is turned, the size of its unit in metres,
  // and the nearest and farthest distances drawn, in metres.
  let gq = ID;
  function group(o, q, s, near, far, keepDepth) {
    gq = q;
    const ax = [qrot(q, [1, 0, 0]), qrot(q, [0, 1, 0]), qrot(q, [0, 0, 1])], rel = sub(o, cam.eye);
    for (let i = 0; i < 3; i++) { mv[i * 4] = dot(ax[i], cam.r) * s; mv[i * 4 + 1] = dot(ax[i], cam.u) * s; mv[i * 4 + 2] = dot(ax[i], cam.b) * s; mv[i * 4 + 3] = 0; }
    mv[12] = dot(rel, cam.r); mv[13] = dot(rel, cam.u); mv[14] = dot(rel, cam.b); mv[15] = 1;
    pm.fill(0); pm[0] = cam.P00; pm[5] = cam.P11; pm[8] = -cam.ox; pm[9] = -cam.oy; pm[10] = (far + near) / (near - far); pm[11] = -1; pm[14] = 2 * far * near / (near - far);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) n3[i * 3 + j] = mv[i * 4 + j] / s;
    for (let i = 0; i < 3; i++) { sm[i * 4] = dot(ax[i], cast.r) * s / cast.half; sm[i * 4 + 1] = dot(ax[i], cast.u) * s / cast.half; sm[i * 4 + 2] = -dot(ax[i], cast.s) * s / cast.deep; sm[i * 4 + 3] = 0; }
    { const w = sub(o, cast.c); sm[12] = dot(w, cast.r) / cast.half; sm[13] = dot(w, cast.u) / cast.half; sm[14] = -dot(w, cast.s) / cast.deep; sm[15] = 1; }
    if (!keepDepth) gl.clear(gl.DEPTH_BUFFER_BIT);
  }
  const use = (p) => { gl.useProgram(p.p); if (p.u.uMV) gl.uniformMatrix4fv(p.u.uMV, false, mv); if (p.u.uP) gl.uniformMatrix4fv(p.u.uP, false, pm); if (p.u.uSun) gl.uniform3fv(p.u.uSun, sunV); if (p.u.uDirect) gl.uniform1f(p.u.uDirect, clamp(sun.direct));
    if (p.u.uSunM) gl.uniformMatrix4fv(p.u.uSunM, false, sm); if (p.u.uUp) gl.uniform3f(p.u.uUp, cam.r[1], cam.u[1], cam.b[1]);
    if (p.u.uBeam) gl.uniform3fv(p.u.uBeam, sun.beam); if (p.u.uSkyE) gl.uniform3fv(p.u.uSkyE, sun.skyE); if (p.u.uGndE) gl.uniform3fv(p.u.uGndE, sun.gnd);
    if (p.u.uSunMap) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cast.map); gl.uniform1i(p.u.uSunMap, 1); gl.activeTexture(gl.TEXTURE0); }
    return p.u; };
  const solid = (shape, fog) => { const u = use(prog.solid); gl.uniform1i(u.uShape, shape); gl.uniform4fv(u.uCamQ, qmul(qconj(gq), cam.q)); gl.uniform1f(u.uFogMax, 0); gl.uniform4fv(u.uBody, pal.body); gl.uniform4fv(u.uDot, pal.dot); gl.uniform4fv(u.uVac, pal.vac); gl.uniform3fv(u.uBack, pal.back); gl.uniform1fv(u.uSize, pal.size); gl.uniform3f(u.uPig, fo.p.chl, fo.p.car, fo.p.anth); gl.uniform1fv(u.uFlash, flash); gl.uniform4fv(u.uFog, fog || [0, 0, 0, 0]); gl.uniform1f(u.uFade, 1); gl.uniform1f(u.uBend, 0); gl.uniform1f(u.uNear, 0); gl.uniform1f(u.uDent, 0); gl.uniform1f(u.uSkin, 0); return u; };
  const leafForm = (u, fold) => { gl.uniform1f(u.uDroop, DROOP); gl.uniform1fv(u.uLobeA, lobeAngles); gl.uniform3f(u.uFold, fold, FOLD.turn, FOLD.hang); };
  // What the Sun sees of the tree, taken again whenever the date changes: how far each line of sunlight gets (for the shadows on the leaves and the
  // wood), and which of four bands of height each leaf and limb is in (for the shadow on the lawn; the higher the band, the more the Sun's disc blurs it).
  const CAST_N = 2048, LAWN_N = 1024, BANDS = [0.5, 1.5, 2.6], BAND_AT = [0.25, 1, 2.05, 3.4];
  const cast = { half: 1, deep: 1, r: [1, 0, 0], u: [0, 1, 0], s: [0, 0, 1], c: [0, 0, 0], map: null, lawn: null };
  {
    const tex = (levels, format, n) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, format, n, n); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; };
    cast.map = tex(1, gl.DEPTH_COMPONENT24, CAST_N); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    cast.lawn = tex(Math.log2(LAWN_N) + 1, gl.RGBA8, LAWN_N); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    cast.mapF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, cast.mapF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, cast.map, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    cast.lawnF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, cast.lawnF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cast.lawn, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function castShadows() {
    if (castDay === day) return; castDay = day;
    const s = sun.dir, r = unit(cross([0, 1, 0], s)), u = cross(s, r), B = tree.bounds, P = [];
    for (const x of [B.x0 - 0.15, B.x1 + 0.15]) for (const z of [B.z0 - 0.15, B.z1 + 0.15]) { for (const y of [B.y0 - 0.15, B.y1 + 0.12]) P.push([x, y, z]); P.push([x + Math.sign(x) * 1.2, 0, z + Math.sign(z) * 1.2]); }      // the crown, and the lawn the leaves fall on
    const span = (a) => { const v = P.map((p) => dot(p, a)); return [Math.min(...v), Math.max(...v)]; }, [r0, r1] = span(r), [u0, u1] = span(u), [s0, s1] = span(s);
    cast.r = r; cast.u = u; cast.s = s; cast.half = Math.max(r1 - r0, u1 - u0) / 2 * 1.03; cast.deep = (s1 - s0) / 2 * 1.03; cast.c = add(add(mul(r, (r0 + r1) / 2), mul(u, (u0 + u1) / 2)), mul(s, (s0 + s1) / 2));
    const was = cam; cam = { eye: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], b: [0, 0, 1], P00: 1, P11: 1, ox: 0, oy: 0 };
    const shapes = (lawn) => {
      group([0, 0, 0], ID, 1, 1, 2, true);
      let p = use(prog.woodCast); gl.uniform1i(p.uFromSun, 1); gl.uniform1i(p.uWood, 1); gl.uniform1f(p.uWide, lawn ? cast.half / LAWN_N : 0); gl.uniform3fv(p.uBands, BANDS); wood.draw();
      p = use(prog.leafCast); gl.uniform1i(p.uFromSun, 1); gl.uniform1i(p.uWood, 0); gl.uniform3fv(p.uBands, BANDS); leafForm(p, foldOf(fo.size)); leafCasts.draw();
    };
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cast.mapF); gl.viewport(0, 0, CAST_N, CAST_N); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); shapes(false); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cast.lawnF); gl.viewport(0, 0, LAWN_N, LAWN_N); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); shapes(true); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, cast.lawn); gl.generateMipmap(gl.TEXTURE_2D); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    cam = was;
  }
  let baking = false;                                      // while the picture of the cut face is taken, how clear each part is is kept too
  const blend = (on, additive) => { if (on) { gl.enable(gl.BLEND); if (baking) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); else gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); } };

  function drawCells(sol) {
    sol(0); C.back.draw(); C.ball1.draw(); C.ball2.draw(); C.ball3.draw(); C.disc.draw(); C.wide.draw(); C.narrow.draw();
    blend(true);
    sol(0); gl.depthMask(true); C.env.draw(); gl.depthMask(false);          // the followed cell's chloroplast envelopes hide what is behind them, as the other chloroplasts do
    // a chloroplast sits as much as 1.35 um (tall cells) or 1.9 um (loose cells) inside the vacuole's smooth shape; seen slantwise, up to its length (5 um) further
    gl.uniform1f(sol(1).uDent, 4.5); C.vacCaps.draw(); C.vacCapsFine.draw(); gl.uniform1f(sol(0).uDent, 4.5); C.vac2.draw(); C.vac3.draw();
    sol(1); C.glassCaps.draw(); C.glassCapsFine.draw(); sol(0); C.glassBall.draw(); C.glassFine.draw(); C.skin.draw(); C.skinFine.draw();
    blend(false);
  }
  // The face of the cut is far longer than the stretch of it whose cells are built. The rest shows a picture of those same cells, taken
  // square on to the face with no perspective, and repeated along the cut. It is taken again whenever the date changes.
  const FACE = { w: 2048, h: 320, half: (EDGE_I + 0.5) * SEC.pitch, day: NaN, tex: null, fbo: null };
  function bakeFace(f) {
    // the picture is taken along the same slant the camera looks down the face at, so that the rows of cells behind the front one show through the clear skin as they do in the cells that are built
    const eye = mul(qrot(qconj(f.cutQ), sub(cam.eye, f.cutO)), 1 / f.unit), slant = Math.round(clamp((eye[2] - (SEC.top + SEC.bottom) / 2) / Math.min(eye[1], -1e-6), -1.2, 0.4) * 40) / 40;
    if (FACE.day === day && FACE.slant === slant) return; FACE.day = day; FACE.slant = slant;
    if (!FACE.tex) {
      FACE.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, FACE.tex); gl.texStorage2D(gl.TEXTURE_2D, 12, gl.RGBA8, FACE.w, FACE.h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      FACE.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, FACE.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, FACE.tex, 0);
      const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, FACE.w, FACE.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, FACE.fbo); gl.viewport(0, 0, FACE.w, FACE.h);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const was = cam, wasQ = gq, bq = qmul(f.cutQ, quatOf([1, 0, 0], [0, 0, 1], [0, -1, 0]));     // looking into the face: x along it, the leaf's upper side up
    cam = { ...cam, q: bq, r: qrot(bq, [1, 0, 0]), u: qrot(bq, [0, 1, 0]), b: qrot(bq, [0, 0, 1]) }; gq = f.cutQ;
    lightInside(f.cutQ);
    const FAR = 20000, zc = (SEC.top + SEC.bottom) / 2, hh = (SEC.top - SEC.bottom) / 2 + SKIN_GAP, a = -2 / 120;       // seen from so far off that every line of sight is as good as parallel
    mv.fill(0); mv[0] = 1; mv[6] = -1; mv[9] = 1; mv[13] = -zc; mv[14] = -FAR; mv[15] = 1;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) n3[i * 3 + j] = mv[i * 4 + j];
    mv[5] = -slant;
    pm.fill(0); pm[0] = 1 / FACE.half; pm[5] = 1 / hh; pm[10] = a; pm[14] = -1 + a * (FAR - 30); pm[15] = 1;      // from 30 micrometres in front of the face to 90 behind it
    baking = true; drawCells((shape) => solid(shape, null)); baking = false;
    gl.bindTexture(gl.TEXTURE_2D, FACE.tex); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); cam = was; gq = wasQ;
    sunV.set([dot(sun.light, cam.r), dot(sun.light, cam.u), dot(sun.light, cam.b)]); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  }

  // view: { eye, q (the camera's turn: its x is right, y up, z back toward the viewer), W, H, dpr, P11, ox, oy, k (pixels per metre at what it looks at), dist, where, light }
  function draw(view) {
    cam = { ...view, r: qrot(view.q, [1, 0, 0]), u: qrot(view.q, [0, 1, 0]), b: qrot(view.q, [0, 0, 1]), P00: view.P11 * view.H / view.W };
    sunV.set([dot(sun.light, cam.r), dot(sun.light, cam.u), dot(sun.light, cam.b)]);
    castShadows();
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    gl.clearColor(0.02, 0.03, 0.06, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const f = frames(false, view.cut || 0), um = view.k * f.unit, kn = view.k * 1e-9, d = view.dist, diag = Math.hypot(view.W, view.H), rings = new Batch();
    if (view.cut > 0 && (!FACE.tex || view.W / um > FACE.half * 0.5)) bakeFace(f);   // close in, only built cells are in view: the picture of them is not needed, and taking it on every date would halve the frame rate
    const ring = (at, r, unitPx) => { const px = r * unitPx; if (px < 0.4 || px > diag) return; rings.add(at, ID, [r, r, 1], [1, 1, 1, Math.min(1, px / 3.2)], [13, 1 / px, 0]); };
    const drawRings = (unitPx) => { if (!rings.a.length) return; N.rings.set(rings.data(), gl.DYNAMIC_DRAW); solid(2); gl.disable(gl.DEPTH_TEST); blend(true); N.rings.draw(); blend(false); gl.enable(gl.DEPTH_TEST); rings.a.length = 0; };

    // the sky
    { const u = use(prog.sky); for (let i = 0; i < 3; i++) { ray[i] = cam.r[i] / cam.P00; ray[3 + i] = cam.u[i] / cam.P11; ray[6 + i] = -cam.b[i] - cam.r[i] * cam.ox / cam.P00 - cam.u[i] * cam.oy / cam.P11; }
      gl.uniformMatrix3fv(u.uRay, false, ray); gl.uniform3fv(u.uSunW, sun.dir); gl.uniform1f(u.uDay, sun.sky); gl.uniform1f(u.uLit, sun.lit); gl.uniform1f(u.uPx, 2 / (cam.P11 * gl.drawingBufferHeight)); gl.depthMask(false); quad.draw(); gl.depthMask(true); }

    // the park and the tree, in metres
    group([0, 0, 0], ID, 1, clamp(d * 0.05, 1e-3, 2), 400);
    { const u = use(prog.land), low = Math.max(sun.sin, 0.05); gl.uniform1f(u.uSize, 200); gl.uniform1f(u.uSin, Math.max(sun.sin, 0)); gl.uniform1f(u.uCover, sun.cover); gl.uniform1f(u.uFocus, d);
      gl.uniform3fv(u.uHaze, [0.21, 0.43, 0.79].map((v) => v * mix(0.3, 1, sun.sky))); gl.uniform4fv(u.uPen, BAND_AT.map((h) => 0.0093 * h / low / (2 * cast.half) * LAWN_N));      // the Sun's disc is 0.0093 radians across
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cast.lawn); gl.uniform1i(u.uCast, 0); quad.draw(); }
    { const u = use(prog.wood); gl.uniform1i(u.uFromSun, 0); gl.uniform1f(u.uWide, 0); gl.uniform1f(u.uCover, sun.cover); wood.draw(); }
    if (0.0011 * view.k > 0.2) { solid(0); stalks.draw(); }
    { const u = use(prog.leaf); gl.uniform1i(u.uFromSun, 0); leafForm(u, f.fold); gl.uniform1i(u.uDetail, 0); gl.uniform2fv(u.uLobe, lobeDirs); gl.uniform1f(u.uVeinW, 0.011);
      gl.bindVertexArray(leaves.vao); gl.drawElementsInstanced(gl.TRIANGLES, leaves.n, gl.UNSIGNED_SHORT, 0, L.length - 1); }
    ring(f.centre, 0.17, view.k); drawRings();

    // the followed leaf, in leaf lengths
    const leafDetail = () => { const u = use(prog.leaf); gl.uniform1i(u.uFromSun, 0); leafForm(u, f.fold); gl.uniform1i(u.uDetail, 1); gl.uniform2fv(u.uLobe, lobeDirs);
      const mm = 1e-3 / f.leafScale, hl = f.unit / f.leafScale;
      gl.uniform1f(u.uVeinW, 0.011); gl.uniform1f(u.uSideW, 0.004); gl.uniform1f(u.uNetW, 0.016 * mm); gl.uniform1f(u.uNetCell, 0.55 * mm);
      { const t = [lightThen(-5, 1.08), lightThen(4, 0.84), lightThen(-9, 1.0, 0.6)]; gl.uniform3fv(u.uBack, t.flatMap((v) => v.R)); gl.uniform3fv(u.uThrough, t.flatMap((v) => v.T)); }
      gl.uniform2f(u.uCutO, SPOT[0], SPOT[1]); gl.uniform2f(u.uCutX, cutLocal.along[0], cutLocal.along[1]);
      gl.uniform3fv(u.uThick, mul(cutLocal.n, (SEC.top - SEC.bottom + 2 * SKIN_GAP) * hl)); gl.uniform1f(u.uMic, hl / cutLocal.stretch); gl.uniform1f(u.uCells, FACE.half - 8);                // the picture begins a little inside the last built cells and in front of them, so that no gap opens between the two from any side
      if (!(view.cut > 0)) { gl.uniform1i(u.uKeep, 0); gl.uniform3f(u.uSlide, 0, 0, 0); oneLeaf.draw(); return; }
      // the leaf is cut across: the part beyond the cut is moved off along the leaf, and its cut face shows the layers inside
      gl.uniform1i(u.uKeep, 1); gl.uniform3fv(u.uSlide, mul(cutLocal.y, view.cut)); oneLeaf.draw();
      gl.uniform1i(u.uDetail, 2); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, FACE.tex); gl.uniform1i(u.uFace, 0); gl.uniform1f(u.uFaceHalf, FACE.half); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); cutFace.draw(); gl.disable(gl.BLEND); gl.uniform1i(u.uDetail, 1);
      gl.uniform1i(u.uKeep, -1); gl.uniform3f(u.uSlide, 0, 0, 0); oneLeaf.draw(); };
    group(f.leafPos, f.leafQ, f.leafScale, Math.max(d * 0.05, 2e-5), Math.max(d * 40, 1));
    leafDetail();

    // the cells round the window, in micrometres. The leaf's surface is laid down again first, unseen, so that it hides the cells under it.
    const cn = Math.max(d * 0.05, DEEP ? 2e-11 : 2e-8), cf = Math.max(d * 60, 3e-3);   // near enough for the molecules on the membrane too, where the screen can tell such depths apart
    group(f.leafPos, f.leafQ, f.leafScale, cn, cf);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -4);                             // the surface wins wherever a cell's top comes level with it
    gl.colorMask(false, false, false, false); leafDetail(); gl.colorMask(true, true, true, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    group(f.cutO, f.cutQ, f.unit, cn, cf, true);
    // Inside the followed cell's vacuole the view is through its water: the deeper in, the more the water's own colour hides the cell round it.
    // The water's colour is taken as thick as 3/8 of the eye's depth, so that it builds up over the first few micrometres and the view does not
    // change in a step as the eye crosses the vacuole's skin (in the zoom the eye moves about a micrometre a step there); 5 um in, it hides 98%.
    const eyeC = mul(qrot(qconj(f.cutQ), sub(cam.eye, f.cutO)), 1 / f.unit), deep = Math.min(CELL.vacR - Math.hypot(eyeC[0], eyeC[1] - TARGETS.vacuole[1]), SEC.tall / 2 - CELL.vacGap - Math.abs(eyeC[2]));
    const water = [pal.water[0], pal.water[1], pal.water[2], 1 / (0.5 * f.unit)];
    const bend = DROOP * (1 + FOLD.hang * f.fold) * f.unit / f.leafScale;             // the blade's curve, in the cut's own units: a young leaf is as curved as a grown one but its cells are nearly as big, so it matters most in spring
    const sol = (shape) => { const u = solid(shape, deep > 0 ? water : null); if (deep > 0) gl.uniform1f(u.uFogMax, deep * 0.375 * f.unit); gl.uniform1f(u.uBend, bend); gl.uniform1f(u.uSkin, 1.5 * f.unit); return u; };
    if (um > 0.002) {
      lightInside(f.cutQ); drawCells(sol);
    }
    // the sunlight coming down through the cells: dots, far too small to see from the Leaf scale and too big to draw from close to
    { const px = SUN_R * um, k = 1 - smooth((px - 48) / 45);
      if (view.light && beamsSet && px > 0.25 && k > 0) { loadSun(k); solid(2); gl.disable(gl.DEPTH_TEST); blend(true); N.sun.draw(); blend(false); gl.enable(gl.DEPTH_TEST); } }
    ring([0, 0, SEC.top], 700, um); ring(TARGETS.vacuole, 45, um); drawRings();
    // the molecules, in nanometres. Nothing is switched on at a zoom: what is smaller than a pixel shows only as its share of that pixel.
    if (kn > 0.004) {
      const tq = f.cutQ, at = (p) => add(f.cutO, qrot(tq, mul(p, f.unit)));
      const nq = qmul(tq, quatOf([1, 0, 0], [0, 0, 1], [0, -1, 0]));                       // on the membrane: x along it, y up it (toward the top of the leaf), z out of it toward the window
      const near = Math.max(d * 0.05, 2e-11), far = Math.max(d * 60, 1e-6), fog = [0, 0, 0, 1 / 120e-9];   // the water's own colour hides what is more than a hundred or so nanometres off
      const fade = smooth((kn - 0.3) / 1.5), seeThrough = (on) => { if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND); };
      if (DEEP) group(at([0, MEMBRANE_Y - 0.0003, 0]), nq, 1e-9, cn, cf, true); else group(at([0, MEMBRANE_Y - 0.0003, 0]), nq, 1e-9, near, far);   // the membrane is the face of a stack inside a chloroplast: what is in front of it hides it
      { const u = use(prog.memb); gl.uniform1f(u.uR, 240); gl.uniform1f(u.uChl, fo.p.chl); gl.uniformMatrix3fv(u.uN, false, n3); gl.uniform3fv(u.uTint, pal.dot.subarray(0, 3).map((v) => v * 1.2 / 0.85)); quad.draw(); }
      blend(true); solid(0); N.memFlat.draw(); blend(false);
      if (fade > 0) { seeThrough(fade < 1); gl.uniform1f(solid(0).uFade, fade); N.memBalls.draw(); N.memSticks.draw(); seeThrough(false); }
      const ks = MID_R.map((r) => smooth((r * 1000 * kn - 0.5) / 1.5) * (1 - smooth((r * 1000 * kn - 48) / 45))), mid = (wall) => { if (!view.light || !beamsSet || !ks.some((k) => k > 0)) return; loadMid(wall, ks); solid(2); gl.disable(gl.DEPTH_TEST); blend(true); N.mid.draw(); blend(false); gl.enable(gl.DEPTH_TEST); };
      if (view.where === 'membrane') mid(true);
      if (view.light && view.where === 'membrane') { loadLight(); solid(2); blend(true); N.light.draw(); blend(false); }
      if (view.where === 'membrane') ring([0, 0, 0], 340, kn); drawRings();
      group(at(TARGETS.vacuole), nq, 1e-9, Math.max(d * 0.55, 2e-11), far);
      seeThrough(true); if (d < 1.5e-6) { gl.uniform1f(solid(0, fog).uNear, Math.max(d * 0.55, 2e-11)); gl.depthMask(false); N.vacFar.draw(); gl.depthMask(true); } gl.uniform1f(solid(0, fog).uNear, Math.max(d * 0.55, 2e-11)); N.vacBalls.draw(); N.vacSticks.draw(); seeThrough(false);
      if (view.where === 'vacuole') mid(false);
      if (view.light && view.where === 'vacuole') { loadLight(); solid(2); blend(true); N.light.draw(); blend(false); }
      if (view.where === 'vacuole') ring([0, 0, 0], 340, kn); drawRings();
    }
    gl.bindVertexArray(null);
  }
  return { tree, update, draw, frames, focus: () => fo, focusAt, stepLight, stepSun, sun, count: L.length, INK, flash };
}
