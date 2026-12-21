// The tree in three dimensions: its branches, where each leaf hangs and how it is turned, each
// leaf's own timetable, and the outline of a leaf. Built once from a fixed seed, so every visit
// shows the same tree. Lengths are in metres; x is to the right, y is up, z is toward the viewer,
// and the foot of the trunk is at (0, 0, 0). No DOM.
import { add, sub, mul, dot, cross, unit, len, quatOf, qmul, qaxis, slerp } from './gl.js?v=a882d4bd';
import { timetable, FOCUS, pigments, mix, smooth, clamp } from './model.js?v=a882d4bd';

const UP = [0, 1, 0];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- one leaf's outline, in units of its own length: stalk end at (0,0), middle tip at (1,0) ----
export const LOBES = [[0, 1], [40, 0.9], [-40, 0.9], [80, 0.66], [-80, 0.66], [126, 0.34], [-126, 0.34]].map(([deg, len]) => ({ a: deg * Math.PI / 180, len }));
const HALF = 0.165;                                        // a lobe's greatest half-width, as a share of its length
const profile = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 1.25);
// Points round one lobe. `teeth` > 0 gives the saw-toothed edge.
function lobe(L, n, teeth) {
  const pts = [], c = Math.cos(L.a), s = Math.sin(L.a);
  for (let side = 1; side >= -1; side -= 2) for (let i = 0; i <= n; i++) {
    const t = side > 0 ? i / n : 1 - i / n;
    const at = (t) => { const w = HALF * L.len * profile(t) + 0.02 * (1 - t), u = t * L.len; return [u * c - side * w * s, u * s + side * w * c]; };
    const p = at(t);
    if (teeth && t > 0.08 && t < 0.93) {                    // each tooth stands out from the edge and leans toward the lobe's tip
      const a = at(t - 1e-3), b = at(t + 1e-3), l = Math.hypot(b[0] - a[0], b[1] - a[1]), T = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], N = [side * -T[1], side * T[0]];
      const saw = (f) => { f -= Math.floor(f); return f < 0.82 ? f / 0.82 : (1 - f) / 0.18; };      // a long side toward the stalk and a short one toward the tip
      const g = (0.72 * saw(t * teeth) + 0.42 * saw(t * teeth * 2 + 0.3)) * 0.016 * L.len * Math.min(1, (t - 0.08) / 0.05, (0.93 - t) / 0.05);      // a small tooth on the back of each large one
      p[0] += N[0] * g + T[0] * g * 1.5; p[1] += N[1] * g + T[1] * g * 1.5;
    }
    pts.push(p);
  }
  return pts;
}
export const leafShape = {
  tiny: LOBES.map((L) => lobe(L, 3, 0)),
  shade: LOBES.map((L) => lobe(L, 2, 0)),
  mid: LOBES.map((L) => lobe(L, 5, 0)),
  plain: LOBES.map((L) => lobe(L, 12, 0)),
  toothed: LOBES.map((L) => lobe(L, 320, 22)),
  veins: LOBES.map((L) => [[0, 0], [0.97 * L.len * Math.cos(L.a), 0.97 * L.len * Math.sin(L.a)]]),
  side: LOBES.flatMap((L) => {                             // side veins, running forward from each lobe's middle vein
    const out = [], c = Math.cos(L.a), s = Math.sin(L.a), n = Math.round(9 * L.len);
    for (let i = 1; i <= n; i++) for (const side of [1, -1]) {
      const t = 0.12 + 0.74 * i / (n + 1), u = t * L.len, w = HALF * L.len * profile(Math.min(1, t + 0.1)) * 0.92, f = 0.1 * L.len;
      out.push([[u * c, u * s], [(u + f) * c - side * w * s, (u + f) * s + side * w * c]]);
    }
    return out;
  }),
};
// The point on the leaf that the Cells and Molecules scales look into: on the middle lobe, between two side veins.
export const SPOT = [0.47, 0.062];

// ---- the tree -----------------------------------------------------------------------------------
// A blade's own axes: x along the middle vein from the stalk to the tip, z out of its upper side.
const frame = (u, n0) => { const n = unit(sub(n0, mul(u, dot(n0, u)))), v = cross(n, u); return { u, v, n, q: quatOf(u, v, n) }; };
export const DROOP = 0.16;                                 // a blade curves down away from its stalk: depth = DROOP * distance squared, in leaf lengths
// A point on a blade, given in leaf lengths, as it is in the leaf's own frame.
export const onBlade = (a, b) => [a, b, -DROOP * (a * a + b * b)];
// A leaf comes out of its bud folded like a fan: each lobe is creased along its middle vein with its two halves turned down,
// the lobes lie close together, and the whole blade hangs. fold is 1 for a leaf just out and 0 once it is flat.
export const foldOf = (size) => 1 - smooth((size - 0.07) / 0.6);
export const FOLD = { turn: 1.25, hang: 1.2, half: 20 * Math.PI / 180 };   // how far each half of a lobe is turned down (radians), how much more the blade hangs, and half the angle between two lobes
// The same point on a blade that is folded: (a, b) in leaf lengths on lobe number i (the shader does the same sum).
export function bladeAt(a, b, i, fold) {
  const ph = i ? fold * FOLD.turn : 0, A = LOBES[i].a, A2 = A * Math.atan(Math.tan(FOLD.half) * Math.cos(ph)) / FOLD.half;
  const t = a * Math.cos(A) + b * Math.sin(A), s = -a * Math.sin(A) + b * Math.cos(A), w = s * Math.cos(ph);
  return [t * Math.cos(A2) - w * Math.sin(A2), t * Math.sin(A2) + w * Math.cos(A2), Math.abs(s) * Math.sin(ph) - DROOP * (1 + FOLD.hang * fold) * (a * a + b * b)];
}

export function buildTree(seed = 20261113) {
  const R = rng(seed), limbs = [], segs = [], nodes = [], leaves = [];
  const rv = () => [R() - 0.5, R() - 0.5, R() - 0.5];
  const perp = (d) => { const h = cross(d, UP); return len(h) > 0.2 ? unit(h) : unit(cross(d, [1, 0, 0])); };
  const twig = (p, d, length, w) => {                      // a leafy shoot: pairs of leaves along it and one pair at its end
    const n = 2 + Math.floor(length / 0.05), side = perp(d);
    for (let i = 1; i <= n; i++) {
      const at = add(p, mul(d, length * i / n));
      nodes.push({ p: at, d, tip: i === n });
      for (const s of [1, -1]) {
        if (R() < 0.12) continue;
        const sd = unit(add(add(mul(d, 0.55), mul(side, s * 0.8)), add([0, -0.25 - 0.3 * R(), 0], mul(rv(), 0.5))));   // the stalk leaves the twig at about 50 degrees
        const u = unit(add(sd, add([0, -0.45 - 0.6 * R(), 0], mul(rv(), 0.3))));                                     // and the blade droops
        leaves.push({ node: at, sd, pl: 0.022 + 0.02 * R(), ...frame(u, add(UP, mul(rv(), 0.7))), len: 0.07 + 0.028 * R(), r1: R(), r2: R(), r3: R(), r4: R() });
      }
    }
  };
  const TOP = 8, girth = (depth) => 0.0026 * Math.pow(1.72, depth);        // a twig is 2.6 mm thick, the trunk 20 cm
  const grow = (p, d, length, depth) => {
    const out = len([p[0], 0, p[2]]) > 0.15 ? unit([p[0], 0.4 * Math.hypot(p[0], p[2]), p[2]]) : unit([d[0], 0.5, d[2]]), to = depth > 5 ? unit(add(UP, mul(out, 0.5))) : out;      // limbs rise, then branches level out into flat layers
    const d2 = unit(add(add(d, mul(rv(), 0.3)), depth < TOP ? mul(sub(to, d), depth > 5 ? 0.25 : 0.34) : [0, 0, 0]));
    const mid = add(p, mul(d, length * 0.5)), end = add(mid, mul(d2, length * 0.5)), w = girth(depth), w1 = girth(depth - 0.6), wm = (w + w1) / 2;
    segs.push({ a: p, b: mid, w0: w, w1: wm }, { a: mid, b: end, w0: wm, w1 });
    limbs.push({ at: [p, mid, end], d: [d, unit(add(d, d2)), d2], w: [w, wm, w1] });
    if (depth <= 2) twig(mid, d2, length * 0.5, w1);
    else if (depth <= 5 && R() < 0.75) {                    // a short leafy shoot from the side of an older branch
      const sa = unit(add(d2, mul(unit(add(mul(perp(d2), R() < 0.5 ? 1 : -1), mul(rv(), 0.8))), 0.9))), sl = 0.16 + 0.2 * R(), e = add(mid, mul(sa, sl + 0.08));
      segs.push({ a: mid, b: e, w0: girth(0.6), w1: girth(0) });                            // the wood runs out to the shoot's last pair of leaves
      limbs.push({ at: [mid, e], d: [sa, sa], w: [girth(0.6), girth(0)] });
      twig(add(mid, mul(sa, sl * 0.5)), sa, sl * 0.5 + 0.08, girth(0));
    }
    if (depth === 0) return;
    const kids = depth === TOP ? 5 : R() < (depth > 4 ? 0.4 : 0.12) ? 3 : 2, side = perp(d2), other = cross(d2, side), turn = R() * 6.283;
    for (let i = 0; i < kids; i++) {
      const az = turn + i * 6.283 / kids + (R() - 0.5) * 0.6, tilt = (depth === TOP ? 0.62 : depth > 4 ? 0.5 : 0.42) + (R() - 0.5) * 0.25;
      let c = unit(add(mul(d2, Math.cos(tilt)), mul(add(mul(side, Math.cos(az)), mul(other, Math.sin(az))), Math.sin(tilt))));
      if (c[1] < 0.02) c = unit([c[0], 0.02, c[2]]);       // no branch points below level
      const dn = depth < TOP - 1 && depth > 1 && R() < 0.3 ? depth - 2 : depth - 1;
      grow(end, c, depth === TOP ? 0.75 + 0.25 * R() : length * (0.7 + 0.24 * R()), dn);
    }
  };
  grow([0, 0, 0], unit([0.04, 1, 0.02]), 0.5, TOP);

  // how much sun a leaf gets: 0 deep in the crown, 1 on its outside and top
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const l of leaves) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], l.node[k]); hi[k] = Math.max(hi[k], l.node[k]); }
  const c = [(lo[0] + hi[0]) / 2, mix(lo[1], hi[1], 0.42), (lo[2] + hi[2]) / 2], rx = (hi[0] - lo[0]) / 2, rz = (hi[2] - lo[2]) / 2, ry = hi[1] - c[1];
  for (const l of leaves) {
    const dx = (l.node[0] - c[0]) / rx, dz = (l.node[2] - c[2]) / rz, dy = (l.node[1] - c[1]) / (l.node[1] > c[1] ? ry : (c[1] - lo[1]) * 1.5);
    l.sunny = clamp((Math.hypot(dx, dy, dz) - 0.45) / 0.5 + (l.r3 - 0.5) * 0.35);
    l.T = timetable(l.sunny, l.r1, l.r2);
  }

  // the leaf the page follows: at the end of a low twig on the near left, hanging clear of the others
  const fu = unit([-0.9, -0.3, 0.1]), ff = frame(fu, [-0.25, 0.85, 0.3]), fsd = unit(add(fu, [0, -0.5, 0]));   // held out nearly flat, its upper side tipped toward the afternoon Sun, as most of the crown's are, so that it is lit like its neighbours
  const AWAY = [-1, 0, 0.15], look = unit(sub(AWAY, mul(ff.n, dot(AWAY, ff.n))));              // the way the close-up views look across the blade: out from the tree's left side and down the slope of the blade, so that only lawn is behind
  const fpl = 0.04, flen = 0.085;
  const want = [c[0] - 0.95 * rx, lo[1] + 0.3 * (hi[1] - lo[1]), c[2] + 0.3 * rz];
  let tip = nodes[0], best = 1e9;
  for (const n of nodes) {
    if (!n.tip) continue;
    const mid = add(add(n.p, mul(fsd, fpl)), mul(fu, flen * 0.45)); let crowd = 0;          // branches near the blade, or between it and where it is watched from, would fill the close-up
    for (const s of segs) { const m = sub(mul(add(s.a, s.b), 0.5), mid), along = dot(m, ff.n), off = len(sub(m, mul(ff.n, along))); if ((along > -0.4 && along < 0.6 && off < 0.1 + s.w0 + Math.abs(along) * 0.3) && len(sub(s.b, n.p)) > 0.02) crowd++; }
    const d = len(sub(n.p, want)) + crowd * 0.25;
    if (d < best) { best = d; tip = n; }
  }
  const focus = { look, node: tip.p, sd: fsd, pl: fpl, ...ff, len: flen, r1: 0.5, r2: 0.5, r3: 0.5, r4: 0.5, sunny: 1, T: FOCUS, focus: true };
  const fm = add(add(focus.node, mul(fsd, fpl)), mul(fu, flen * 0.45));
  const kept = leaves.filter((l) => { const m = sub(add(add(l.node, mul(l.sd, l.pl)), mul(l.u, l.len * 0.45)), fm), along = dot(m, ff.n), off = len(sub(m, mul(ff.n, along))); const al = dot(m, look), ol = len(sub(m, mul(look, al))); return !(along > -0.5 && along < 0.6 && off < 0.2 + Math.abs(along) * 0.36) && !(al > 0 && ol < 0.12 + al * 0.5); });
  kept.push(focus);
  for (const l of kept) {                                   // where it comes to rest on the lawn, and how it lies there
    const b = add(l.node, mul(l.sd, l.pl)), a = l.focus ? 2.2 : l.r3 * 6.283;
    const up = DROOP * l.len + 0.009;                       // a blade curves down to its tips, so it rests on them with its middle this far above the lawn
    l.g = l.focus ? [b[0] - 0.3, up + 0.002, b[2] + 0.45] : [b[0] + (l.r2 - 0.5) * 2.4 + 0.25, up + 0.004 * l.r1, b[2] + (l.r4 - 0.5) * 2.4];
    l.rest = frame([Math.cos(a), 0, Math.sin(a)], l.focus ? [0.04, 1, 0.06] : [(l.r1 - 0.5) * 0.16, 1, (l.r2 - 0.5) * 0.16]).q;
    l.spin = unit([l.r2 - 0.5, l.r3 - 0.5, l.r4 - 0.5 + 0.01]);
  }
  for (const l of kept) if (!l.focus) {                     // no other leaf comes to rest on or under the followed one: the close-ups there would be of two leaves at once
    const dx = l.g[0] - focus.g[0], dz = l.g[2] - focus.g[2], d = Math.hypot(dx, dz), CLEAR = 0.2;
    if (d < CLEAR) { l.g[0] = focus.g[0] + (d > 1e-6 ? dx / d : 1) * CLEAR; l.g[2] = focus.g[2] + (d > 1e-6 ? dz / d : 0) * CLEAR; }
  }
  return { segs, limbs, nodes, leaves: kept, focus, bounds: { x0: lo[0], x1: hi[0], y0: lo[1], y1: hi[1], z0: lo[2], z1: hi[2] }, centre: c };
}

// The wood as one skin of triangles. Each limb is a smooth tube through its points that starts inside the limb it grows from, a
// little swollen there, and has a round end inside the ones that grow from it. The foot of the trunk spreads into its roots.
// Per corner: its place, the way the surface faces, and for the bark its distance along the limb, its bearing round it and the radius (metres).
export function woodMesh(limbs) {
  const pos = [], nor = [], bark = [], idx = [], rings = [];
  let seed = 0;
  for (const L of limbs) {
    const big = L.w[0], sides = big > 0.15 ? 28 : big > 0.05 ? 16 : big > 0.015 ? 9 : 5, per = big > 0.15 ? 10 : big > 0.05 ? 6 : big > 0.015 ? 4 : 2, trunk = big > 0.15, off = 3.7 * seed++;
    const C = [];                                           // the rings: middle, direction, radius, how fast the radius changes, distance along
    let along = 0;
    for (let i = 0; i + 1 < L.at.length; i++) {
      const a = L.at[i], b = L.at[i + 1], l = len(sub(b, a)), n = L.at.length === 2 ? 2 : per;
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2], g = [6 * t2 - 6 * t, 3 * t2 - 4 * t + 1, 6 * t - 6 * t2, 3 * t2 - 2 * t];
        const at = [0, 1, 2].map((j) => h[0] * a[j] + h[1] * l * L.d[i][j] + h[2] * b[j] + h[3] * l * L.d[i + 1][j]), d = unit([0, 1, 2].map((j) => g[0] * a[j] + g[1] * l * L.d[i][j] + g[2] * b[j] + g[3] * l * L.d[i + 1][j]));
        C.push({ at, d, r: mix(L.w[i], L.w[i + 1], t) / 2, s: along + l * t });
      }
      along += l;
    }
    if (trunk) C.splice(0, 1, ...[-0.03, 0, 0.012, 0.03, 0.055, 0.09, 0.14].map((s) => ({ at: add(L.at[0], mul(L.d[0], s)), d: L.d[0], r: L.w[0] / 2, s })));
    C.sort((a, b) => a.s - b.s);
    for (const c of C) c.r *= trunk ? 1 + 0.5 * Math.exp(-Math.max(c.s, 0) / 0.055) : 1 + 0.28 * Math.exp(-c.s / (0.7 * L.w[0]));
    const last = C[C.length - 1], capN = big > 0.015 ? 4 : 2, r1 = last.r;
    for (let k = 1; k <= capN; k++) { const e = k / capN * Math.PI / 2; C.push({ at: add(last.at, mul(last.d, r1 * Math.sin(e))), d: last.d, r: r1 * Math.max(Math.cos(e), 1e-3), s: last.s + r1 * e, cap: e }); }
    let x = unit(cross(Math.abs(C[0].d[1]) < 0.9 ? UP : [1, 0, 0], C[0].d));
    const first = pos.length / 3;
    C.forEach((c, j) => {
      x = unit(sub(x, mul(c.d, dot(x, c.d)))); const y = cross(c.d, x), p = C[Math.max(j - 1, 0)], q = C[Math.min(j + 1, C.length - 1)], dr = c.cap ? 0 : clamp((q.r - p.r) / Math.max(q.s - p.s, 1e-6), -2, 2);
      rings.push({ at: c.at, r: c.r, first: pos.length / 3, n: sides + 1 });
      for (let i = 0; i <= sides; i++) {
        const a = i / sides * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), root = trunk ? Math.exp(-Math.max(c.s, 0) / 0.05) * 0.16 * (Math.cos(5 * a + 0.6) + 0.5 * Math.cos(3 * a + 2)) : 0;     // the ridges that run down into the roots
        const out = add(mul(x, ca), mul(y, sa)), side = add(mul(x, -sa), mul(y, ca)), r = c.r * (1 + root), dra = trunk ? Math.exp(-Math.max(c.s, 0) / 0.05) * 0.16 * (-5 * Math.sin(5 * a + 0.6) - 1.5 * Math.sin(3 * a + 2)) : 0;
        pos.push(...add(c.at, mul(out, r))); nor.push(...unit(c.cap ? add(mul(out, Math.cos(c.cap)), mul(c.d, Math.sin(c.cap))) : sub(sub(out, mul(c.d, dr)), mul(side, dra)))); bark.push(c.s + off, a, c.r);
      }
      if (j) for (let i = 0; i < sides; i++) { const a = first + (j - 1) * (sides + 1) + i, b = a + sides + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    });
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), bark: new Float32Array(bark), idx: new Uint32Array(idx), rings };
}

// How much foliage lies between a place in the crown and the sky, for the crown in full leaf: minus the logarithm of the share of an even
// sky's light that gets through to a level face there. Each leaf's area is put into a grid of cells, and rays are followed out through the grid.
export function shelter(leaves, bounds, N = 26) {
  const lo = [bounds.x0 - 0.15, bounds.y0 - 0.25, bounds.z0 - 0.15], hi = [bounds.x1 + 0.15, bounds.y1 + 0.15, bounds.z1 + 0.15], cell = lo.map((v, k) => (hi[k] - v) / N), G = new Float32Array(N * N * N), vol = cell[0] * cell[1] * cell[2];
  for (const l of leaves) { const p = add(add(l.node, mul(l.sd, l.pl)), mul(l.u, l.len * 0.45)), i = p.map((v, k) => clamp(Math.floor((v - lo[k]) / cell[k]), 0, N - 1)); G[(i[0] * N + i[1]) * N + i[2]] += 0.34 * l.len * l.len / vol; }      // a blade covers about a third of the square of its length
  const rays = [], STEP = Math.min(...cell) * 1.3;           // twelve ways out, as steps through the grid
  for (const [el, w, n] of [[0.35, 0.25, 5], [0.85, 0.5, 5], [1.35, 0.25, 2]]) for (let k = 0; k < n; k++) { const a = (k + el) * 2 * Math.PI / n; rays.push([Math.cos(el) * Math.cos(a) * STEP / cell[0], Math.sin(el) * STEP / cell[1], Math.cos(el) * Math.sin(a) * STEP / cell[2], w / n]); }
  return (p) => {
    let seen = 0;
    for (const [dx, dy, dz, w] of rays) {
      let x = (p[0] - lo[0]) / cell[0] + dx * 0.5, y = (p[1] - lo[1]) / cell[1] + dy * 0.5, z = (p[2] - lo[2]) / cell[2] + dz * 0.5, sum = 0;
      if (y < 0) { const k = -y / dy; x += dx * k; y = 0; z += dz * k; }
      for (; x >= 0 && z >= 0 && x < N && y < N && z < N; x += dx, y += dy, z += dz) sum += G[((x | 0) * N + (y | 0)) * N + (z | 0)];
      seen += w * Math.exp(-0.5 * sum * STEP);
    }
    return -Math.log(Math.max(seen, 0.02));
  };
}

// Where a leaf is on a given day and how it is turned: on its twig, in the air, or on the lawn. Writes into `o`.
// o.pos is the foot of the blade (the end of its stalk); o.q turns the blade; o.calm is o.q without the tumbling.
export function place(l, day, o = {}) {
  const p = pigments(day, l.T);
  o.p = p; o.size = p.size;
  const base = add(l.node, mul(l.sd, l.pl * p.size));
  if (p.fall <= 0) { o.pos = base; o.q = o.calm = l.q; o.state = 0; return o; }
  const t = p.fall, e = t * t * (3 - 2 * t), sway = (l.focus ? 0.05 : 0.22) * Math.sin(Math.PI * t);
  o.pos = [mix(base[0], l.g[0], e) + Math.sin(t * 9.4 + l.r3 * 6) * sway, mix(base[1], l.g[1], Math.pow(t, 1.25)), mix(base[2], l.g[2], e) + Math.cos(t * 7.7 + l.r1 * 6) * sway];
  o.calm = slerp(l.q, l.rest, e);
  o.q = qmul(qaxis(l.spin, Math.sin(t * 12 + l.r1 * 6) * (l.focus ? 0.3 : 1.1) * Math.sin(Math.PI * t)), o.calm);
  o.state = t >= 1 ? 2 : 1;
  return o;
}
