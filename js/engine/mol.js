// Engine: the molecules. One small group of gas at the spot the Molecules scale looks at: two fuel molecules
// with exactly the oxygen they need and the nitrogen that comes with it in air. Every atom is followed through
// the burn, so that none appears or disappears: 2 C8H18 + 25 O2 -> 16 CO2 + 18 H2O.
import { MIX, gasAt, groupEdge, freshAt, SPOT_FUEL, SPARK, wrap, smooth, mix, clamp } from './model.js?v=56cdd4ac';

export const ATOM = {      // radius in nm (about 0.85 of the van der Waals radius), and the usual model colors
  C: { r: 0.145, col: [0.17, 0.18, 0.20] }, H: { r: 0.095, col: [0.90, 0.90, 0.90] }, O: { r: 0.130, col: [0.86, 0.13, 0.10] }, N: { r: 0.133, col: [0.16, 0.32, 0.92] },
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// iso-octane (2,2,4-trimethylpentane), standing for gasoline's many hydrocarbons: 8 carbons, then 18 hydrogens set around them
const OCTANE = (() => {
  const C = [[0, 0, 0], [0.126, 0.089, 0], [0.126, 0.178, 0.126], [0.126, 0.178, -0.126], [0.252, 0, 0], [0.378, 0.089, 0], [0.504, 0, 0], [0.378, 0.178, 0.126]];
  const B = [[0, 1], [1, 2], [1, 3], [1, 4], [4, 5], [5, 6], [5, 7]], out = C.map((c) => ['C', c]);
  C.forEach((c, i) => {
    const nb = B.filter((b) => b.includes(i)).map((b) => unit(sub(C[b[0] === i ? b[1] : b[0]], c))), k = 4 - nb.length; if (!k) return;
    const base = unit(nb.reduce((a, v) => sub(a, v), [0, 0, 0]));
    let dirs;
    if (k === 1) dirs = [base];
    else if (k === 2) { const pp = unit(cross(nb[0], nb[1])); dirs = [1, -1].map((s) => unit([0, 1, 2].map((m) => base[m] * 0.58 + s * pp[m] * 0.82))); }
    else {      // a methyl group: its hydrogens sit between the bonds of the carbon it hangs on, seen along the bond
      const j0 = B.find((b) => b.includes(i)), nbr = j0[0] === i ? j0[1] : j0[0], oth = B.find((b) => b.includes(nbr) && !b.includes(i)), v = unit(sub(C[oth[0] === nbr ? oth[1] : oth[0]], C[nbr]));
      const dv = v[0] * base[0] + v[1] * base[1] + v[2] * base[2], a = unit([0, 1, 2].map((m) => v[m] - base[m] * dv)), b = cross(base, a); dirs = [0, 1, 2].map((j) => { const t = j * 2.094 + Math.PI; return unit([0, 1, 2].map((m) => base[m] * 0.334 + (a[m] * Math.cos(t) + b[m] * Math.sin(t)) * 0.943)); }); }
    for (const d of dirs) out.push(['H', [c[0] + d[0] * 0.109, c[1] + d[1] * 0.109, c[2] + d[2] * 0.109]]);
  });
  return out.map(([el, p]) => [el, [p[0] - 0.25, p[1] - 0.09, p[2]]]);
})();
export const SHAPES = {
  fuel: OCTANE,
  o2: [['O', [-0.0604, 0, 0]], ['O', [0.0604, 0, 0]]],
  n2: [['N', [-0.0549, 0, 0]], ['N', [0.0549, 0, 0]]],
  co2: [['C', [0, 0, 0]], ['O', [-0.116, 0, 0]], ['O', [0.116, 0, 0]]],
  h2o: [['O', [0, 0, 0]], ['H', [0.0958, 0, 0]], ['H', [-0.024, 0.0927, 0]]],
};
export const count = (shape, el) => SHAPES[shape].filter((a) => a[0] === el).length;

export function makeGroup() {
  let seed = 20261117; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mol = (kind, c0) => ({ kind, c0: c0 || [R(), R(), R()], amp: [0.22 + 0.2 * R(), 0.22 + 0.2 * R(), 0.22 + 0.2 * R()], w: [0.25 + 0.4 * R(), 0.25 + 0.4 * R(), 0.25 + 0.4 * R()], ph: [6.28 * R(), 6.28 * R(), 6.28 * R()],
    axis: unit([R() - .5, R() - .5, R() - .5]), spin: (R() < .5 ? -1 : 1) * (0.5 + R()), a0: 6.28 * R(), slow: { fuel: 0.5, o2: 0.94, co2: 0.8, h2o: 1.25 }[kind] || 1 });      // slow: heavier molecules move more slowly
  const before = [], after = [];
  const fuel = [mol('fuel', [0.40, 0.56, 0.42]), mol('fuel', [0.63, 0.40, 0.55])];
  fuel.forEach((m) => { m.amp = [0.05, 0.05, 0.05]; });       // the fuel stays near the middle of the view
  before.push(...fuel);
  const o2 = []; for (let i = 0; i < MIX.o2; i++) o2.push(mol('o2')); before.push(...o2);
  const n2 = []; for (let i = 0; i < MIX.n2; i++) n2.push(mol('n2')); before.push(...n2);
  // products form near the fuel molecule their carbon and hydrogen came from, and then scatter
  const co2 = [], h2o = [];
  for (let f = 0; f < 2; f++) {
    for (let i = 0; i < MIX.co2 / 2; i++) co2.push(Object.assign(mol('co2', fuel[f].c0.map((v) => v + (R() - .5) * 0.5)), { f }));
    for (let i = 0; i < MIX.h2o / 2; i++) h2o.push(Object.assign(mol('h2o', fuel[f].c0.map((v) => v + (R() - .5) * 0.5)), { f }));
  }
  after.push(...co2, ...h2o);
  // every atom: where it is before (molecule and place in it) and after
  const atoms = [];
  const win = (f) => (f === 0 ? [0.04, 0.56] : [0.44, 0.96]);      // the two fuel molecules burn one after the other
  // oxygen: the 25 pairs nearest the first fuel molecule first; each fuel molecule needs 25 oxygen atoms
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const oAtoms = [...o2].sort((a, b) => d2(a.c0, fuel[0].c0) - d2(b.c0, fuel[0].c0)).flatMap((m) => [0, 1].map((k) => ({ m, k })));
  let oi = 0;
  for (let f = 0; f < 2; f++) {
    const cs = co2.filter((m) => m.f === f), hs = h2o.filter((m) => m.f === f), w = win(f);
    let ci = 0, hi = 0;
    SHAPES.fuel.forEach(([el, off], k) => {
      if (el === 'C') { atoms.push({ el, mR: fuel[f], offR: off, mP: cs[ci], offP: SHAPES.co2[0][1], w }); ci++; }
      else { atoms.push({ el, mR: fuel[f], offR: off, mP: hs[hi >> 1], offP: SHAPES.h2o[1 + (hi & 1)][1], w }); hi++; }
    });
    for (const m of cs) for (const k of [1, 2]) { const o = oAtoms[oi++]; atoms.push({ el: 'O', mR: o.m, offR: SHAPES.o2[o.k][1], mP: m, offP: SHAPES.co2[k][1], w }); }
    for (const m of hs) { const o = oAtoms[oi++]; atoms.push({ el: 'O', mR: o.m, offR: SHAPES.o2[o.k][1], mP: m, offP: SHAPES.h2o[0][1], w }); }
  }
  for (const m of n2) SHAPES.n2.forEach(([el, off]) => atoms.push({ el, mR: m, offR: off, mP: m, offP: off, w: null }));
  const mols = [...before, ...after];      // fuel, oxygen, nitrogen, then what the burn makes: the first `before.length` are there before it, all from the nitrogen on are there after it
  mols.forEach((m, i) => { m.i = i; m.push = [0, 0, 0]; });
  return { before, after, atoms, fuel, o2, n2, co2, h2o, mols, nR: before.length, nP0: before.length - n2.length };
}

const rot = (m, off, tau) => {     // turn a place in the molecule by the molecule's own slow tumbling
  const a = m.a0 + m.spin * tau * 0.6 * m.slow, c = Math.cos(a), s = Math.sin(a), [x, y, z] = m.axis, d = x * off[0] + y * off[1] + z * off[2];
  return [off[0] * c + (y * off[2] - z * off[1]) * s + x * d * (1 - c), off[1] * c + (z * off[0] - x * off[2]) * s + y * d * (1 - c), off[2] * c + (x * off[1] - y * off[0]) * s + z * d * (1 - c)];
};
// A molecule's middle within the group's cube, in nm from the spot. tau is the molecules' own clock.
// The fuel is not at the spot until the mixing gas brings it (SPOT_FUEL, from the paths of the dots): until then its
// molecules are out of view above, and they come down into the group as it arrives.
function local(m, phi, tau, L) {
  return [0, 1, 2].map((i) => (m.c0[i] - 0.5 + m.amp[i] * Math.sin(m.w[i] * tau * m.slow + m.ph[i])) * L);
}
// ---- molecules do not pass through each other. Where two come nearer than they can, each is pushed out of the other, the lighter
// one farther. The push grows from nothing as they meet, so they turn aside and nothing jumps.
export const REACH = { fuel: 0.40, o2: 0.19, n2: 0.19, co2: 0.25, h2o: 0.19 };      // nm: how far a molecule's atoms reach from its middle
const MASS = { fuel: 114, o2: 32, n2: 28, co2: 44, h2o: 18 };
const CELL = 0.8, HASH = 1 << 15;      // the widest two can be and still touch (nm); how many bins the cells share
const SOFT = 0.05;                     // nm: two that meet head-on turn aside over a few frames, not in one
const heads = new Int32Array(HASH);
let work = null;                       // x, y, z, reach and mass of every molecule in every copy, and the next one in its bin
const bin = (i, j, k) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & (HASH - 1);
// at: x y z of N molecules in each of nc copies; lists[c] is the range of molecules that copy c holds. Adds up the pushes in D.
function apart(mols, at, nc, lists, D) {
  const N = mols.length; if (!work || work.length < nc * N) work = new Int32Array(nc * N);
  heads.fill(-1); D.fill(0, 0, nc * N * 3);
  for (let c = 0; c < nc; c++) for (let m = lists[c][0]; m < lists[c][1]; m++) {
    const a = c * N + m, x = at[a * 3], y = at[a * 3 + 1], z = at[a * 3 + 2], i = Math.floor(x / CELL), j = Math.floor(y / CELL), k = Math.floor(z / CELL), rA = REACH[mols[m].kind], wA = MASS[mols[m].kind];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) for (let b = heads[bin(i + di, j + dj, k + dk)]; b >= 0; b = work[b]) {
      const X = x - at[b * 3], Y = y - at[b * 3 + 1], Z = z - at[b * 3 + 2]; if (Math.floor(at[b * 3] / CELL) !== i + di || Math.floor(at[b * 3 + 1] / CELL) !== j + dj || Math.floor(at[b * 3 + 2] / CELL) !== k + dk) continue;      // another cell in the same bin
      const o = mols[b % N], need = rA + REACH[o.kind], d2 = X * X + Y * Y + Z * Z; if (d2 >= need * need) continue;
      const d = Math.sqrt(d2), f = (need - d) / (d + SOFT), wB = MASS[o.kind], fa = f * wB / (wA + wB), fb = f - fa;
      D[a * 3] += X * fa; D[a * 3 + 1] += Y * fa; D[a * 3 + 2] += Z * fa; D[b * 3] -= X * fb; D[b * 3 + 1] -= Y * fb; D[b * 3 + 2] -= Z * fb;
    }
    const h = bin(i, j, k); work[a] = heads[h]; heads[h] = a;
  }
}
// how many cubes above its place in the group the fuel still is, at one angle
const late = (phi) => { const p = wrap(phi); return p < SPARK ? 3 * (1 - smooth(SPOT_FUEL - 12, SPOT_FUEL + 12, p)) : 0; };
// Where a molecule's middle is, in nm from the spot (in the copy of the group at the spot itself).
export function centre(m, phi, tau, L) { const c = local(m, phi, tau, L); if (m.kind === 'fuel') c[1] += late(phi) * L; for (let i = 0; i < 3; i++) c[i] += m.push[i]; return c; }
// The group is repeated around itself, as many times as it takes to fill the view: gas goes on in every direction.
// Copies are turned, each its own way, so the repeat is hard to see. The copies in front of and behind the spot are set
// half a cube to the side, so that their fuel is not all in one line of sight: the view then holds the mixture's share of fuel.
const turn = (v, t, o) => {
  const s = t & 4 ? -1 : 1, k = t & 3;
  if (k === 0) { o[0] = s * v[0]; o[1] = s * v[1]; o[2] = v[2]; } else if (k === 1) { o[0] = v[1]; o[1] = s * v[2]; o[2] = s * v[0]; }
  else if (k === 2) { o[0] = s * v[2]; o[1] = v[0]; o[2] = s * v[1]; } else { o[0] = -v[0]; o[1] = s * v[2]; o[2] = s * v[1]; }
};
const turnOf = (ix, iy, iz) => { if (!(ix || iy || iz)) return 0; let h = (ix * 374761393 + iy * 668265263 + iz * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) % 8; };
export const LAYERS = 3;      // copies along the line of sight
// The copies that cover a view. box: how far the view reaches from the spot to the left, right, bottom and top (x0 x1 y0 y1,
// in nm, at the spot's own distance) and how far the eye is from the spot (dist). The farthest copies must cover a little more.
// One more column of copies stands out of view at each side: where one gas replaces another, copies leave and enter there.
export function tiles(box, L) {
  const f = 1 + 1.5 * L / box.dist, n = (v) => Math.max(1, Math.ceil((v * f + 0.5) / L - 0.5));
  return { x0: -n(-box.x0) - 1, x1: n(box.x1) + 1, y0: -n(-box.y0), y1: n(box.y1) };
}
export const copies = (t) => (t.x1 - t.x0 + 1) * ((t.y1 - t.y0 + 1) + (LAYERS - 1) * (t.y1 - t.y0 + 2));
// Fills out (x y z radius, r g b a per atom) from the place `start` on and returns how many atoms it now holds.
// alpha is 1 (drawn fully) or less while the molecules come into view.
// Early in each cycle the burned gas at the spot is replaced by fresh air (model.js, freshAt). Both move across the view
// together, the fresh gas following the burned: every copy slides sideways, and a copy that has left at one side comes
// in at the other as fresh gas. So the view holds as many molecules as the gas's density gives all through the change.
let at = null, D = null, E = null;      // where the molecules are, and how far each is pushed: before the burn (or all the gas, outside it), and after it
export function place(group, phi, tau, out, box, alpha = 1, start = 0) {
  const p = wrap(phi), L = groupEdge(phi), x = gasAt(phi).burn, t = tiles(box, L), al = 1 + clamp(alpha, 0, 1);
  const u = p < SPARK ? freshAt(phi) : 0, nx = t.x1 - t.x0 + 1, slide = u > 0 && u < 1 ? u * nx : 0;
  const v = [0, 0, 0], up = late(phi) * L, { mols } = group, N = mols.length, R = [0, group.nR], P = [group.nP0, N];
  const cs = [], lists = [], burning = p >= SPARK && x > 0 && x < 1;      // the copies of the group: how each is turned, where it is, whether it is fresh gas
  let base = 0;
  for (let iz = -1; iz <= 1; iz++) { const off = iz ? 0.5 : 0, ya = iz ? t.y0 - 1 : t.y0;
    for (let ix = t.x0; ix <= t.x1; ix++) for (let iy = ya; iy <= t.y1; iy++) {
      let xs = ix + slide, fresh = p < SPARK && u >= 1;
      if (xs > t.x1 + 0.5) { xs -= nx; fresh = true; }      // this copy has left at one side: it is fresh gas coming in at the other
      if (!ix && !iy && !iz) base = cs.length;
      cs.push({ t: turnOf(ix, iy, iz), x: (xs + off) * L, y: (iy + off) * L, z: iz * L, fresh }); lists.push(p >= SPARK ? (x >= 1 ? P : R) : fresh ? R : P);
    } }
  const nc = cs.length; if (!at || at.length < nc * N * 3) { at = new Float32Array(nc * N * 3); D = new Float32Array(nc * N * 3); E = new Float32Array(nc * N * 3); }
  const mid = mols.map((m) => local(m, phi, tau, L));
  for (let c = 0; c < nc; c++) { const C = cs[c]; for (let m = 0; m < N; m++) { turn(mid[m], C.t, v); const o = (c * N + m) * 3; at[o] = v[0] + C.x; at[o + 1] = v[1] + C.y + (C.fresh && mols[m].kind === 'fuel' ? up : 0); at[o + 2] = v[2] + C.z; } }
  apart(mols, at, nc, lists, D); if (burning) apart(mols, at, nc, lists.map(() => P), E);
  const eN = burning ? smooth(0.04, 0.96, x) : 0;      // the nitrogen is there all through the burn, and passes from one set of neighbors to the other
  let n = start;
  for (const a of group.atoms) {
    const el = ATOM[a.el], cR = mid[a.mR.i], oR = rot(a.mR, a.offR, tau), qR = [cR[0] + oR[0], cR[1] + oR[1], cR[2] + oR[2]];
    let qP = qR, qB = qR, e = burning ? eN : 0;      // in its molecule after the burn; and part way, while the group burns
    if (a.w) { const cP = mid[a.mP.i], oP = rot(a.mP, a.offP, tau); qP = [cP[0] + oP[0], cP[1] + oP[1], cP[2] + oP[2]]; e = smooth(a.w[0], a.w[1], x); qB = e <= 0 ? qR : e >= 1 ? qP : [0, 1, 2].map((i) => mix(qR[i], qP[i], e)); }
    for (let c = 0; c < nc; c++) {
      const C = cs[c], o = n * 8, before = p >= SPARK ? !burning && x <= 0 : C.fresh; turn(p >= SPARK ? qB : C.fresh ? qR : qP, C.t, v);
      const r = (c * N + a.mR.i) * 3, q = (c * N + a.mP.i) * 3, w = burning ? e : before ? 0 : 1, F = burning ? E : D;      // pushed as its molecule is
      for (let i = 0; i < 3; i++) v[i] += (w < 1 ? D[r + i] * (1 - w) : 0) + (w > 0 ? F[q + i] * w : 0);
      out[o] = v[0] + C.x; out[o + 1] = v[1] + C.y + (C.fresh && a.mR.kind === 'fuel' ? up : 0); out[o + 2] = v[2] + C.z; out[o + 3] = el.r; out[o + 4] = el.col[0]; out[o + 5] = el.col[1]; out[o + 6] = el.col[2]; out[o + 7] = al; n++;
    }
  }
  for (const m of mols) { const o = (base * N + m.i) * 3; for (let i = 0; i < 3; i++) m.push[i] = !burning ? D[o + i] : m.i >= group.nR ? E[o + i] : m.i < group.nP0 ? D[o + i] : mix(D[o + i], E[o + i], eN); }
  return n;
}
export const ATOMS = 2 * 26 + 25 * 2 + 94 * 2, MAX_COPIES = 330, MAX_ATOMS = MAX_COPIES * ATOMS;
