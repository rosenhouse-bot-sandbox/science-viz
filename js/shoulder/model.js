// Shoulder: the model. Everything the page shows is worked out here, from the scanned bones and the built
// muscles (shoulder/data/), so that the tests can run it in Node without a browser.
//
// Units are millimetres. The page's axes: x to the body's left (the right arm lies at -x), y up, z forward.
// A pose is { elev, plane, rot, elbow, up }:
//   elev   how far the arm is lifted from hanging at the side, in degrees (0 to 150)
//   plane  which way it is lifted: 0 straight out to the side, 90 straight forward, in degrees
//   rot    turning the arm about its own length: + turns out (the forearm swings out), - turns in
//   elbow  elbow bend, in degrees (0 straight, 90 the forearm level)
//   up     how far the ball of the arm bone has moved up toward the acromion, in mm (a large cuff tear)
import { V, K, bandMesh, binU } from './geom.js?v=75555b2f';
import { solid } from './solid.js?v=75555b2f';
import { makeSheet } from './sheet.js?v=75555b2f';

// ---- reading the packed meshes -------------------------------------------------------------------
export function unpack(json, buf) {
  const out = {};
  for (const m of json.meshes) {
    const q = new Uint16Array(buf, m.off, m.nv * 3), idx = new Uint16Array(buf, m.off + m.nv * 6, m.ni), pos = new Float32Array(m.nv * 3);
    for (let j = 0; j < m.nv; j++) for (let i = 0; i < 3; i++) pos[3 * j + i] = m.lo[i] + q[3 * j + i] / 65535 * (m.hi[i] - m.lo[i]);
    out[m.name] = { pos, idx };
  }
  return out;
}

// ---- rigid transforms: a 3 × 3 rotation R (rows) and a shift t; p -> R p + t --------------------------
export const I3 = () => ({ R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] });
const mv = (R, p) => [V.dot(R[0], p), V.dot(R[1], p), V.dot(R[2], p)];
export const apply = (T, p) => V.add(mv(T.R, p), T.t);
export const turn = (T, d) => mv(T.R, d);
const mm = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const tr = (A) => [0, 1, 2].map((i) => [A[0][i], A[1][i], A[2][i]]);
export const compose = (A, B) => ({ R: mm(A.R, B.R), t: apply(A, B.t) });   // first B, then A
// rotation by angle a (radians) about unit axis k
export function axisR(k, a) {
  const c = Math.cos(a), s = Math.sin(a), C = 1 - c, [x, y, z] = k;
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
}
// turning about an axis through point o
export const about = (o, k, a) => { const R = axisR(k, a); return { R, t: V.sub(o, mv(R, o)) }; };
// the smallest rotation taking unit vector a to unit vector b
function between(a, b) {
  const c = V.cross(a, b), s = V.len(c), d = V.dot(a, b);
  if (s < 1e-9) return d > 0 ? I3().R : axisR(V.norm(V.cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), Math.PI);
  return axisR(V.mul(c, 1 / s), Math.atan2(s, d));
}
const rad = (d) => d * Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const sstep = (a, b, x) => smooth((x - a) / (b - a));

// principal axes of a point list (power iteration); the last is the direction it is thinnest in
function axes(ps) {
  const m = V.mean(ps), C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of ps) { const d = V.sub(p, m); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j]; }
  const out = []; let M = C.map((r) => r.slice());
  for (let n = 0; n < 2; n++) {
    let x = V.norm([1, 0.6, 0.3 + n]); for (let it = 0; it < 100; it++) x = V.norm(mv(M, x));
    const l = V.dot(x, mv(M, x)); out.push(x); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] -= l * x[i] * x[j];
  }
  out.push(V.norm(V.cross(out[0], out[1])));
  return { m, ax: out };
}
const pts = (pos) => { const o = []; for (let i = 0; i < pos.length; i += 3) o.push([pos[i], pos[i + 1], pos[i + 2]]); return o; };

// ---- the muscles -----------------------------------------------------------------------------------
// Names on the page, what each attaches to, and what it does (sources in facts.js).
export const MUSCLES = [
  { id: 'supra', name: 'Supraspinatus', cuff: true, from: 'scapula' },
  { id: 'infra', name: 'Infraspinatus', cuff: true, from: 'scapula' },
  { id: 'tminor', name: 'Teres minor', cuff: true, from: 'scapula' },
  { id: 'subscap', name: 'Subscapularis', cuff: true, from: 'scapula' },
  { id: 'deltA', name: 'Deltoid, front part', cuff: false, from: 'clavicle' },
  { id: 'deltM', name: 'Deltoid, middle part', cuff: false, from: 'scapula' },
  { id: 'deltP', name: 'Deltoid, back part', cuff: false, from: 'scapula' },
];
// which body each bone moves with
const BODY = { scapula: 'scapula', clavicle: 'clavicle', humerus: 'humerus', radius: 'forearm', ulna: 'forearm' };

// where the supraspinatus is torn: the last part of its length, a little under half its width in the middle (the cut runs along the middle of
// it). Its edges run along lines of the drawn mesh.
export const TEAR = { from: 37 / 44, s0: binU(4), s1: binU(11) }, INSIDE = 1e-6;
// what is left of the tendon's thickness at t along it and s across it, from its under side (0) to its top (1)
export const TORN = {
  // a full tear: nothing is left in the hole (its surface is left out too: hole, in main.js). The torn end and edges are round, over about the
  // tendon's half thickness: 2.5 mm, which is 0.016 of its length and 0.13 of its width.
  full: (t, s) => { const u = Math.hypot(Math.max(0, TEAR.from - t) / 0.016, Math.max(0, TEAR.s0 - s, s - TEAR.s1) / 0.13); if (u >= 1) return null; const h = 0.5 * Math.sqrt(1 - (1 - u) ** 2); return { from: 0.5 - h, to: 0.5 + h }; },
  partial: (t, s) => (t > TEAR.from && s > TEAR.s0 + INSIDE && s < TEAR.s1 - INSIDE ? { from: 0.5 * smooth((t - TEAR.from) / 0.04), to: 1 } : null),
};
// the bursa: from how far along the supraspinatus it starts (0 origin, 1 insertion), and how much wider than the tendon
export const BURSA = { from: 0.7, wide: 1.15 };
// A muscle drawn narrower is drawn thicker by as much, but with what shortening adds (frames, k) never more than THICK
// times its thickness at rest: more than that stands up as a lobe. (Past that it is drawn with less than its volume.)
const THICK = 1.3;
const TAPER = 1;                   // how fast a muscle's width may change along it (see draw)
const BEND = 18 * Math.PI / 180;   // the sharpest bend of a muscle's middle line from one slice to the next (see frames)
export const CLEAR = 2;       // mm kept between the arm bone and the acromion as the arm lifts (see glide)
export const ROOM = 0.8;      // mm kept between the acromion and the top of the tendon's end with its healthy bursa on it (see room)
export const BURSA_MM = 0.8;  // the healthy bursa's thickness (main.js draws a swollen one thicker)
export const ROTS = [-90, -75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75, 90];   // the arm's turns the glide is worked out for
export function makeModel(bones, musclesJson, table = null) {
  const mk = musclesJson.marks, HC = mk.HC, AC = mk.AC, EL = mk.EL, headR = mk.headR;
  // The shoulder blade's own plane, measured from the scanned bone: the direction it is thinnest in.
  const sc = axes(pts(bones.scapula.pos));
  let NS = sc.ax[2]; if (NS[2] < 0) NS = V.mul(NS, -1);          // facing forward
  const DOWN = V.norm(V.sub(EL, HC));                              // the arm bone's length, shoulder to elbow, as scanned
  // the elbow bends about the axis across the arm, square to forward
  const ELB = V.norm(V.cross(DOWN, [0, 0, 1]));
  // the acromion: the part of the shoulder blade above the ball and outside the joint with the collarbone
  const acro = []; {
    const p = bones.scapula.pos, f = bones.scapula.idx;
    for (let i = 0; i < f.length; i += 3) {
      const c = [0, 1, 2].map((k) => (p[3 * f[i] + k] + p[3 * f[i + 1] + k] + p[3 * f[i + 2] + k]) / 3);
      if (c[1] > HC[1] + 0.8 * headR && c[0] < AC[0] + 12 && c[0] > HC[0] - 45) acro.push(f[i], f[i + 1], f[i + 2]);
    }
  }
  // the top of the arm bone: the part that can come near the acromion
  const humTop = []; { const p = bones.humerus.pos; for (let i = 0; i < p.length; i += 3) if (p[i + 1] > HC[1] - 30 && Math.hypot(p[i] - HC[0], p[i + 1] - HC[1], p[i + 2] - HC[2]) < headR + 16) humTop.push([p[i], p[i + 1], p[i + 2]]); }

  // ---- the pose: where each bone is ----
  // The arm is lifted two parts at the joint for each part the shoulder blade turns up (the 2:1 rhythm, Inman 1944).
  // The collarbone turns about its joint with the breastbone and carries the shoulder blade: over the whole lift it
  // swings back, rises and rolls back by GIRDLE's degrees, and the blade tips back, as measured on average in living
  // shoulders (Ludewig 2009: 16, 6, 31 and 21). The rise is 7 here, because at 6 this body's collarbone meets its
  // second rib. The shoulder blade also turns about the upright through its joint with the collarbone by the least
  // amount that keeps it off the ribs (fitBlade, below). The ball turns about its middle, found by fitting a sphere to
  // the scan.
  // In this scan the acromion sits low over the ball, and turning alone would bring the bones together, so the
  // ball also slides down in its socket by the least amount that keeps CLEAR mm between them (glide, below).
  const SCJ = mk.SCJ, UPAX = [0, 1, 0], GIRDLE = { back: 16, rise: 7, roll: 31, tilt: 21 }, GIRDLE_KEY = Object.values(GIRDLE).join();
  const FWD = V.norm(V.cross(V.sub(AC, SCJ), UPAX)), CLAV = V.norm(V.sub(AC, SCJ)), SPINE = V.norm(V.sub(AC, mk.ROOT));
  function blade(e, ir) {
    const s = e / rad(150), C = compose(about(SCJ, UPAX, -rad(GIRDLE.back) * s), compose(about(SCJ, FWD, rad(GIRDLE.rise) * s), about(SCJ, CLAV, rad(GIRDLE.roll) * s)));
    const R = mm(axisR(UPAX, rad(ir)), mm(axisR(NS, -e / 3), axisR(SPINE, rad(GIRDLE.tilt) * s)));
    return { clav: C, scap: { R, t: V.sub(apply(C, AC), mv(R, AC)) } };
  }
  function pose(P) {
    const e = rad(clamp(P.elev ?? 0, 0, 150)), pl = rad(P.plane ?? 30), up = P.up ?? 0;
    const fit = P.fit || stored(P.elev ?? 0, P.plane ?? 30), { clav, scap } = blade(e, fit.ir);
    // the arm bone's final direction: down, turned toward the chosen direction by the whole lift
    const H = V.norm([-Math.cos(pl), 0, Math.sin(pl)]), ax = V.norm(V.cross(DOWN, H)), full = axisR(ax, e);
    const rot = P.rot ?? 0;
    const twist = axisR(DOWN, rad(rot));                           // about the arm's length, + turns the forearm out
    const Rg = mm(tr(scap.R), mm(full, twist));                   // the joint's own turn: what is left after the shoulder blade's
    const joint = { R: Rg, t: V.sub(HC, mv(Rg, HC)) };
    let hum = compose(scap, joint);
    // the ball slides down to keep its room (unless told not to), and a large tear lets it ride up
    let glide = P.auto === false ? 0 : glideAt(fit, rot);
    const dir = turn(scap, [0, 1, 0]), moved = (g) => ({ R: hum.R, t: V.add(hum.t, V.mul(dir, up - g)) });
    // the stored glide is worked out on a grid of lifts and turns; between them, slide a little further if needed.
    // First with the ball where the cuff holds it (up 0): CLEAR between the bones, and ROOM over the tendon's end and
    // its bursa. Then with the ball ridden up (a large tear, a weak cuff, the deltoid pulling alone): it rides up where
    // there is room, into the tendon's room but never nearer the acromion than CLEAR.
    if (P.auto !== false && !P.quick) {
      const at = (g, u) => ({ scapula: scap, clavicle: clav, humerus: { R: hum.R, t: V.add(hum.t, V.mul(dir, u - g)) } });
      // (the least slide to within 0.05 mm: the last slide that was too little and the first that was enough are halved)
      const least = (need) => { let lo = null; for (let k = 0; k < 8; k++) { const n = need(glide); if (n <= 0.01) break; lo = glide; glide += n + 0.03; } if (lo !== null) for (let k = 0; k < 3 && glide - lo > 0.05; k++) { const m = (lo + glide) / 2; if (need(m) <= 0.01) glide = m; else lo = m; } };
      least((g) => { const T0 = at(g, Math.min(up, 0)); return Math.max(CLEAR - gap(T0).mm, ROOM - room(T0)); });
      if (up > 0) least((g) => CLEAR - gap(at(g, up)).mm);
    }
    if (glide || up) hum = moved(glide);
    const fore = compose(hum, about(EL, ELB, rad(P.elbow ?? 0)));
    return { scapula: scap, clavicle: clav, humerus: hum, forearm: fore, rest: I3(), fit, glide, elev: P.elev ?? 0 };
  }
  const bodyOf = (b) => BODY[b] || 'rest';

  // ---- the gap under the acromion: the narrowest distance from the top of the arm bone to the acromion ----
  // Worked out in the shoulder blade's own frame, where the acromion's triangles never move.
  const AT = []; {
    const p = bones.scapula.pos, P3 = (k) => [p[3 * k], p[3 * k + 1], p[3 * k + 2]];
    for (let i = 0; i < acro.length; i += 3) { const a = P3(acro[i]), b = P3(acro[i + 1]), c = P3(acro[i + 2]), m = V.mean([a, b, c]); AT.push({ a, b, c, m, n: V.norm(V.cross(V.sub(b, a), V.sub(c, a))), r: Math.max(...[a, b, c].map((q) => V.len(V.sub(q, m)))) }); }
  }
  // the acromion's triangles grouped in 10 mm cells, each with a ball round it, so that most can be skipped at once
  const cells = new Map();
  for (const t of AT) { const k = t.m.map((x) => Math.floor(x / 10)).join(); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  const groups = [...cells.values()].map((ts) => { const c = V.mean(ts.map((t) => t.m)); return { c, r: Math.max(...ts.map((t) => V.len(V.sub(t.m, c)) + t.r)), ts }; });
  const AM = V.mean(AT.map((t) => t.m));
  function gap(T) {
    const inv = { R: tr(T.scapula.R) }; inv.t = V.mul(mv(inv.R, T.scapula.t), -1);
    const rel = compose(inv, T.humerus);                       // the arm bone as seen from the shoulder blade
    const qs = humTop.map((q) => apply(rel, q)).sort((x, y) => V.len(V.sub(x, AM)) - V.len(V.sub(y, AM)));
    let best = 1e9, at = null, on = null;
    for (const q of qs) for (const g of groups) {
      if (V.len(V.sub(q, g.c)) - g.r >= best) continue;
      for (const t of g.ts) {
        if (V.len(V.sub(q, t.m)) - t.r >= best) continue;
        const cp = closest(q, t.a, t.b, t.c), d = V.len(V.sub(q, cp)); if (d < best) { best = d; at = q; on = cp; }
      }
    }
    return { mm: best, from: apply(T.scapula, at), to: apply(T.scapula, on) };
  }

  // The room over the tendon. The last part of the supraspinatus tendon is fixed to the top of the arm bone and goes
  // with it under the acromion in the middle of a lift. TOP is the top face of that part with the healthy bursa on it,
  // as points fixed to the arm bone. room() is how far the nearest of them is from the acromion's surface (less than
  // nothing when one is inside the bone: the side is told by the way the nearest triangle faces). A healthy shoulder
  // keeps ROOM there: the tendon passes at its full thickness.
  // The depth muscle() pushes a point out by (solid.js) is blended between cells, so it fades to nothing over a
  // cell's width outside the bone. That depth is taken off the distance, so that a point with ROOM is also a point
  // muscle() leaves alone. Both parts change smoothly as the ball slides, so the slide does too.
  let TOP = null;
  const ROOF = HC[1] + 0.8 * headR;           // the acromion is the part of the shoulder blade above this height (in the blade's own terms)
  function room(T) {
    if (!TOP) {
      const su = built[0], ib = (su.path ||= pathOf(su)).ib; TOP = [];
      for (let i = ib; i < su.S; i++) { const q = su.sl[i]; for (let j = 1; j < K - 1; j++) TOP.push(V.add(q.c, V.add(V.mul(q.U, q.lo + binU(j) * (q.hi - q.lo)), V.mul(q.W, q.top[j] + 0.15 + BURSA_MM)))); }
    }
    const inv = { R: tr(T.scapula.R) }; inv.t = V.mul(mv(inv.R, T.scapula.t), -1);
    const rel = compose(inv, T.humerus); let best = 1e9;
    for (const p of TOP) {
      const q = apply(rel, p), dp = q[1] > ROOF ? SOL.scapula.depth(q) : 0;
      // a point clear of the blended depth is outside, and only matters if it is nearer than the nearest so far
      let d = dp > 0 ? 1e9 : best, side = 1, lean = 0;
      for (const g of groups) { if (V.len(V.sub(q, g.c)) - g.r >= d) continue; for (const t of g.ts) { if (V.len(V.sub(q, t.m)) - t.r >= d + 1e-6) continue; const off = V.sub(q, closest(q, t.a, t.b, t.c)), dd = V.len(off), l = V.dot(off, t.n); if (dd < d - 1e-6 || (dd < d + 1e-6 && Math.abs(l) > Math.abs(lean))) { d = Math.min(d, dd); lean = l; side = l < 0 ? -1 : 1; } } }
      if (d < 1e9) best = Math.min(best, (dp > 0 ? side : 1) * d - dp);
    }
    return best;
  }

  // ---- fitting the pose: off the ribs, and room under the acromion ----
  let RIBS = null, BLADE = null;
  function ribPen(T) {
    if (!RIBS) {
      RIBS = ['rib1', 'rib2', 'rib3', 'rib4', 'rib5', 'rib6', 'rib7'].map((r) => solid(bones[r], 1));
      // the part of the shoulder blade that can reach the ribs: its inner half, every third point; and the collarbone
      BLADE = []; const p = bones.scapula.pos; for (let i = 0; i < p.length; i += 9) if (p[i] > HC[0] + 50) BLADE.push([p[i], p[i + 1], p[i + 2]]);
      const c = bones.clavicle.pos; RIBS.clav = []; for (let i = 0; i < c.length; i += 3) RIBS.clav.push([c[i], c[i + 1], c[i + 2]]);
    }
    let n = 0;
    for (const [list, Tb] of [[BLADE, T.scapula], [RIBS.clav, T.clavicle]]) for (const p of list) { const q = apply(Tb, p); for (const r of RIBS) if (r.depth(q) > 0.5) { n++; break; } }
    return n;
  }
  // At each step of lift the shoulder blade is turned in toward the front (about the upright) by the least amount that
  // keeps it off the ribs, and that turn is evened out over the lift so that the blade glides (fitBlade). Then, for each
  // of the arm's turns in ROTS, the ball is let slide down until it is CLEAR mm from the acromion.
  const STEP = 5, TURN_IN = 0.2;
  function fitBlade() {
    const n = 150 / STEP + 1, hits = (i, ir) => { const b = blade(rad(i * STEP), ir); return ribPen({ scapula: b.scap, clavicle: b.clav }); };
    let ir = Array.from({ length: n }, (_, i) => { const free = hits(i, 20); let a = 0; while (hits(i, a) > free) a += 0.25; return a && a + 0.6; });
    // (0.6° to spare between the steps, no more than TURN_IN degrees for a degree of lift, and no corner in it)
    for (const dir of [1, -1]) for (let k = 1; k < n; k++) { const i = dir > 0 ? k : n - 1 - k; ir[i] = Math.max(ir[i], ir[i - dir] - TURN_IN * STEP); }
    for (let pass = 0; pass < 2; pass++) ir = ir.map((x, i) => (i === 0 || i === n - 1 ? x : Math.max(x, (ir[i - 1] + 2 * x + ir[i + 1]) / 4)));
    return ir.map((x, i) => ({ ir: x, ribs: hits(i, x) }));
  }
  function fitPlane(plane) {
    const out = [], turn = fitBlade();
    for (let i = 0; i <= 150 / STEP; i++) {
      const elev = i * STEP, { ir, ribs } = turn[i];
      const at = { ir, glide: ROTS.map(() => 0) }, slid = ROTS.map((rot) => {
        const ok = (d) => { const T = pose({ elev, plane, rot, auto: false, up: -d, fit: at }); return gap(T).mm >= CLEAR && room(T) >= ROOM; };
        if (ok(0)) return 0;
        let lo = 0, hi = 1; while (!ok(hi) && hi < 20) { lo = hi; hi += 1; } for (let n = 0; n < 6; n++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
        return +hi.toFixed(2);
      });
      out.push({ ir: +ir.toFixed(2), glide: slid, ribs });
    }
    // The ball does not lurch. The least slide that keeps the room can come on all at once: the top of the tendon
    // meets the edge of the acromion at one lift and clears it only some millimeters lower. More slide than the
    // least still keeps the room, so either side of such a step the slide is raised until it changes by no more
    // than EASE mm for a degree of lift and EASE_TURN mm for a degree of turn.
    for (let pass = 0; pass < 3; pass++) {
      for (let k = 0; k < ROTS.length; k++) for (const dir of [1, -1]) for (let n = 1; n < out.length; n++) { const i = dir > 0 ? n : out.length - 1 - n; out[i].glide[k] = Math.max(out[i].glide[k], out[i - dir].glide[k] - EASE * STEP); }
      for (const row of out) for (const dir of [1, -1]) for (let n = 1; n < ROTS.length; n++) { const k = dir > 0 ? n : ROTS.length - 1 - n; row.glide[k] = Math.max(row.glide[k], row.glide[k - dir] - EASE_TURN * Math.abs(ROTS[k] - ROTS[k - dir])); }
    }
    for (const row of out) row.glide = row.glide.map((g) => +g.toFixed(2));
    return out;
  }
  // kept in shoulder/data/pose.json (tests/shoulder/build-pose.mjs), so that the page need not work it out
  const PLANES = [0, 30, 90], memo = {}, EASE = 0.12, EASE_TURN = 0.1;
  const rows = (plane) => (table && table.girdle === GIRDLE_KEY && table.clear === CLEAR && table.room === ROOM && table.ease === EASE && table.step === STEP && String(table.rots) === String(ROTS) && table.planes[plane]) || (memo[plane] ||= fitPlane(plane));
  function storedIn(elev, plane) {
    const R = rows(plane), e = clamp(elev, 0, 150) / STEP, i = Math.min(R.length - 2, Math.floor(e)), f = e - i, a = R[i], b = R[i + 1];
    return { ir: a.ir + (b.ir - a.ir) * f, glide: a.glide.map((g, k) => g + (b.glide[k] - g) * f) };
  }
  // between the planes worked out, the two either side are blended (beyond the last, the last is used; pose() still
  // slides the ball down further if the blend leaves less than CLEAR under the acromion)
  function stored(elev, plane) {
    if (PLANES.includes(plane)) return storedIn(elev, plane);
    const j = PLANES.findIndex((q) => q > plane);
    if (j < 0) return storedIn(elev, PLANES.at(-1));
    if (j === 0) return storedIn(elev, PLANES[0]);
    const p0 = PLANES[j - 1], p1 = PLANES[j], f = (plane - p0) / (p1 - p0), a = storedIn(elev, p0), b = storedIn(elev, p1);
    return { ir: a.ir + (b.ir - a.ir) * f, glide: a.glide.map((g, k) => g + (b.glide[k] - g) * f) };
  }
  // how far the ball slides down at this lift for a turn of the arm (between the turns worked out)
  function glideAt(fit, rot) {
    const r = clamp(rot, ROTS[0], ROTS[ROTS.length - 1]), k = Math.min(ROTS.length - 2, Math.floor((r - ROTS[0]) / (ROTS[1] - ROTS[0]))), f = (r - ROTS[k]) / (ROTS[k + 1] - ROTS[k]);
    return fit.glide[k] + (fit.glide[k + 1] - fit.glide[k]) * f;
  }
  const makeTable = (planes = PLANES) => ({ girdle: GIRDLE_KEY, clear: CLEAR, room: ROOM, ease: EASE, step: STEP, rots: ROTS, planes: Object.fromEntries(planes.map((pl) => [pl, fitPlane(pl)])) });

  // ---- the muscles at a pose ----
  // The bones a moving muscle can be pushed into, as solids (solid.js): the top of the arm bone, the shoulder
  // blade round the joint, and the collarbone.
  const SOL = {
    humerus: solid(bones.humerus, 1.5, [[-1e9, HC[1] - 170, -1e9], [1e9, 1e9, 1e9]]),
    scapula: solid(bones.scapula, 1.5, [[HC[0] - 40, HC[1] - 70, HC[2] - 70], [HC[0] + 70, 1e9, HC[2] + 70]]),
    clavicle: solid(bones.clavicle, 1.5),
  };
  const invT = (T) => { const R = tr(T.R); return { R, t: V.mul(mv(R, T.t), -1) }; };
  // How deep the straight way from a to b goes into a bone, and the last point outside the bone on it; null if it does not meet the bone.
  const SEE = 1, GRAZE = 0.7;
  const graze = (f, a, b) => {
    const n = Math.max(1, Math.ceil(V.len(V.sub(b, a)))), at = (u) => V.add(a, V.mul(V.sub(b, a), u)); let deep = 0, first = 0;
    for (let i = 1; i <= n; i++) { const d = f.depth(at(i / n)); if (d > 0 && !first) first = i; if (d > deep) deep = d; }
    if (!first) return null;
    let lo = (first - 1) / n, hi = first / n; for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; if (f.depth(at(m)) > 0) hi = m; else lo = m; }
    return { deep, at: at(lo) };
  };
  // Each corner of a built mesh, in its slice's own terms: which slice, how far across (u), the middle of the
  // outline there and its half thickness, and whether it is on the top face; so that a condition can thicken or
  // thin the outline before the muscle is moved.
  function corners(sl, mesh) {
    const S = sl.length, M = 2 * K, out = [];
    for (let i = 0; i < S; i++) for (let j = 0; j < M; j++) {
      const s = sl[i], top = j < K, jj = top ? j : M - 1 - j, u = s.lo + binU(jj) * (s.hi - s.lo);
      out.push({ i, u, mid: (s.top[jj] + s.bot[jj]) / 2, h: Math.max(0.3, (s.top[jj] - s.bot[jj]) / 2), top, s: binU(jj) });
    }
    out.push({ cap: 0 }, { cap: S - 1 });
    return out;
  }
  function makeBuilt(m, sl) {
    const mesh = bandMesh({ sl }), S = sl.length, L0 = arc(sl.map((q) => q.c));
    const rest = pts(mesh.pos), t = []; for (let i = 0; i < mesh.tt.length; i += 3) t.push(mesh.tt[i]);
    // how close the muscle comes to the middle of the ball at rest: it is never pushed in closer than that
    const near = Math.min(...rest.map((p) => V.len(V.sub(p, HC))));
    // The scans overlap the bones where a muscle attaches, and a little elsewhere. A point already inside a bone
    // at rest may be as deep in that bone as it is at rest (restDeep), and no deeper; any other point is never let
    // into a bone.
    const corners0 = corners(sl, mesh), restDeep = Object.fromEntries(Object.entries(SOL).map(([k, f]) => [k, rest.map((p) => Math.max(0, f.depth(p)))]));
    // behind: how deep the way to each corner from the middle of its slice goes into a bone at rest (or the middle is in the bone itself)
    const behind = Object.fromEntries(Object.entries(SOL).map(([k, f]) => [k, rest.map((p, i) => { const c = corners0[i], m = sl[c.cap !== undefined ? c.cap : c.i].c; return f.depth(m) > 0 ? 1e9 : graze(f, m, p)?.deep ?? 0; })]));
    const restIn = Object.fromEntries(Object.entries(restDeep).map(([k, d]) => [k, d.map((x) => x > 0)]));
    return { ...m, sl, mesh, rest, t, at: corners0, L0, S, wrap: Math.min(headR + 1.2, near), restIn, restDeep, behind };
  }
  // Each slice's W axis is turned, if need be, to point away from the ball, so that a muscle's "top" face is the
  // one away from the joint (for the supraspinatus, the side the bursa lies on). Turning U and W together by half
  // a turn leaves the shape as it is.
  function outward(sl) {
    if (sl.reduce((a, q) => a + V.dot(q.W, V.sub(q.c, HC)), 0) >= 0) return sl;
    return sl.map((q) => ({ ...q, U: V.mul(q.U, -1), W: V.mul(q.W, -1), lo: -q.hi, hi: -q.lo,
      top: q.bot.map((_, k) => -q.bot[K - 1 - k]), bot: q.top.map((_, k) => -q.top[K - 1 - k]) }));
  }
  const built = MUSCLES.map((m) => makeBuilt(m, outward(musclesJson.muscles[m.id][0])));

  // The subacromial bursa: a thin closed sac between the supraspinatus tendon and the acromion. It is not in the
  // scans; it is built as a sheet lying on the tendon's top face, over its last part (BURSA.from to the end) and
  // wider than the tendon, and it moves with the tendon. Its thickness is set by the condition.
  const supra = built[0];
  function bursaSlices(thick) {
    const out = [], S = supra.S, i0 = Math.floor(BURSA.from * (S - 1));
    for (let i = i0; i < S; i++) {
      const s = supra.sl[i], w = (s.hi - s.lo) * BURSA.wide, c0 = (s.lo + s.hi) / 2, lo = c0 - w / 2, hi = c0 + w / 2, along = (i - i0) / (S - 1 - i0);
      const end = Math.sin(Math.PI * clamp(along * 0.9 + 0.05));               // the sac closes at both ends
      const top = [], bot = [];
      for (let j = 0; j < K; j++) {
        const u = lo + binU(j) * (hi - lo), f = clamp((u - s.lo) / (s.hi - s.lo)), x = f * (K - 1), k = Math.min(K - 2, Math.floor(x)), g = x - k;
        const floor = s.top[k] + (s.top[k + 1] - s.top[k]) * g + 0.15;         // on the tendon's top face
        const across = Math.sin(Math.PI * binU(j));                             // and closes at both sides
        bot.push(floor); top.push(floor + Math.max(0.05, thick * Math.sqrt(across * end)));
      }
      out.push({ c: s.c, U: s.U, W: s.W, lo, hi, top, bot });
    }
    return out;
  }
  const bursaFor = new Map();
  function bursa(thick) {
    const key = thick.toFixed(2);
    if (!bursaFor.has(key)) {
      const sl = bursaSlices(thick), S = supra.S, i0 = Math.floor(BURSA.from * (S - 1)), b = makeBuilt({ id: 'bursa', name: 'Subacromial bursa', from: 'scapula' }, sl);
      // it moves as the tendon under it does: its t runs over the same part of the tendon
      b.t = b.t.map((t) => (i0 + t * (S - 1 - i0)) / (S - 1));
      bursaFor.set(key, b);
    }
    return bursaFor.get(key);
  }

  // The bursa at a pose, laid on the supraspinatus as it is drawn (tPos: the posed tendon, from muscle()), so that it
  // lies on the tendon's top face whatever the pose or condition (a worn tendon's thickened face). Over a tear the
  // caller gives the tendon as it would be untorn, and the sac closes over the hole.
  // The sac's floor is the tendon's top face, evened out (a sac of fluid does not copy a sharp step in what it lies
  // on) but never under that face. The sac stands off it along the face's own direction, found from the face and not
  // from the tendon's thickness, which is nothing where the tendon ends. Each corner of the sac sits over the point of
  // the floor at the same place across it (the sac is a little wider than the tendon: past the tendon's edges it
  // carries on in the same direction), 0.15 mm off it, and its top face by the sac's thickness more.
  // With the pose T given, the sac is never in bone: where the acromion leaves less room than the sac's thickness, the
  // sac is drawn as thin as the room (its fluid moves aside), down to a film.
  function bursaOn(bu, tPos, T = null) {
    const S = supra.S, M = 2 * K, i0 = Math.floor(BURSA.from * (S - 1)), N = S - i0, P = (i, j) => [tPos[3 * (i * M + j)], tPos[3 * (i * M + j) + 1], tPos[3 * (i * M + j) + 2]];
    const G = [], Nr = [];
    for (let r = 0; r < N; r++) { G.push([]); for (let k = 0; k < K; k++) G[r].push(P(i0 + r, k)); }
    const at = (A, r, k) => A[clamp(r, 0, N - 1)][clamp(k, 0, K - 1)];
    for (let r = 0; r < N; r++) { Nr.push([]); for (let k = 0; k < K; k++) {
      let n = V.cross(V.sub(at(G, r + 1, k), at(G, r - 1, k)), V.sub(at(G, r, k + 1), at(G, r, k - 1)));
      const through = V.sub(P(i0 + r, k), P(i0 + r, M - 1 - k)), ref = V.len(through) > 0.5 ? through : (r > 0 ? Nr[r - 1][k] : through);
      if (V.dot(n, ref) < 0) n = V.mul(n, -1);
      Nr[r].push(V.len(n) > 1e-9 ? V.norm(n) : V.norm(ref));
    } }
    const blur = (A, unit) => A.map((row, r) => row.map((_, k) => { let m = V.mul(A[r][k], 4); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) m = V.add(m, at(A, r + a, k + c)); m = V.mul(m, 1 / 8); return unit ? V.norm(m) : m; }));
    let Ns = Nr; for (let pass = 0; pass < 3; pass++) Ns = blur(Ns, true);
    let Gs = G; for (let pass = 0; pass < 2; pass++) Gs = blur(Gs, false);
    const bones = T ? [[SOL.scapula, T.scapula, invT(T.scapula)], [SOL.humerus, T.humerus, invT(T.humerus)]] : [];
    const inBone = (q) => bones.some(([f, , Ik]) => f.depth(apply(Ik, q)) > 0);
    const deepIn = (q) => Math.max(0, ...bones.map(([f, , Ik]) => f.depth(apply(Ik, q))));
    // (the evened face only where that keeps the floor out of bone: under the acromion the tendon's own face is the floor)
    const F = G.map((row, r) => row.map((g, k) => { const up = V.add(g, V.mul(Ns[r][k], Math.max(0, V.dot(V.sub(Gs[r][k], g), Ns[r][k])))); return inBone(up) ? g : up; }));
    // Past the tendon's edges there is no tendon under the sac to keep it out of bone. Each edge of the sac reaches out
    // only as far as there is room for it (0: to the tendon's edge, 1: its full width), and the reach changes evenly
    // from slice to slice, so that the edge is not notched.
    const across = (c) => { const s = supra.sl[i0 + c.i]; return ((c.u - s.lo) / (s.hi - s.lo) - 0.01) / 0.98 * (K - 1); };
    const onFloor = (r, x) => { const k = Math.min(K - 2, Math.max(0, Math.floor(x))); return V.add(F[r][k], V.mul(V.sub(F[r][k + 1], F[r][k]), x - k)); };
    const reach = [0, 1].map((side) => {
      const e = Array.from({ length: N }, (_, r) => {
        const x1 = across(bu.at[r * M + (side ? K - 1 : 0)]), edge = side ? K - 1 : 0, nrm = Ns[r][edge]; if (side ? x1 <= edge : x1 >= edge) return 1;
        for (let n = 1; n <= 8; n++) { const q = onFloor(r, edge + (x1 - edge) * n / 8); if (inBone(V.add(q, V.mul(nrm, 0.15))) || inBone(V.add(q, V.mul(nrm, 0.6)))) return (n - 1) / 8; }
        return 1;
      });
      for (const dir of [1, -1]) for (let n = 1; n < N; n++) { const r = dir > 0 ? n : N - 1 - n; e[r] = Math.min(e[r], e[r - dir] + 0.2); }
      return e;
    });
    const out = new Float32Array(bu.rest.length * 3), ends = [[], []], caps = [];
    // how far each corner of the top face stands off the floor: the sac's thickness, or the room there is under the bone,
    // and no step between one corner and the next
    const place = bu.at.map((c) => {
      if (c.cap !== undefined) return null;
      const r = c.i, bs = bu.sl[r]; let x = across(c); if (x < 0) x *= reach[0][r]; else if (x > K - 1) x = K - 1 + (x - K + 1) * reach[1][r];
      const floor = onFloor(r, x), nrm = Ns[r][clamp(Math.round(x), 0, K - 1)], jj = clamp(Math.round((c.s - 0.01) / 0.98 * (K - 1)), 0, K - 1);
      let off = 0.15 + (c.top ? bs.top[jj] - bs.bot[jj] : 0);
      if (c.top && inBone(V.add(floor, V.mul(nrm, off)))) { let lo = 0.2, hi = off; for (let it = 0; it < 6; it++) { const m = (lo + hi) / 2; if (inBone(V.add(floor, V.mul(nrm, m)))) hi = m; else lo = m; } off = lo; }
      return { floor, nrm, off, r, k: clamp(Math.round(x), 0, K - 1) };
    });
    for (const dir of [1, -1]) for (let n = 0; n < bu.S * M; n++) {
      const i = dir > 0 ? n : bu.S * M - 1 - n, j = i % M; if (j >= K) continue;
      if (place[i - dir * M]) place[i].off = Math.min(place[i].off, place[i - dir * M].off + 0.5);
      if (j - dir >= 0 && j - dir < K) place[i].off = Math.min(place[i].off, place[i - dir].off + 0.5);
    }
    bu.at.forEach((c, n) => {
      if (c.cap !== undefined) { caps.push(n); return; }
      const { floor, nrm, off, r, k } = place[n]; let q = V.add(floor, V.mul(nrm, off));
      // (between two corners of the tendon the floor can cut through an edge of bone: there the sac comes in to the nearer corner)
      if (deepIn(q) > 0.3) { const g = V.add(G[r][k], V.mul(nrm, 0.15)); for (let f = 0.25; f <= 1 && deepIn(q) > 0.3; f += 0.25) q = V.add(V.mul(V.add(floor, V.mul(nrm, off)), 1 - f), V.mul(g, f)); }
      out.set(q, 3 * n);
      if (c.i === 0) ends[0].push(q); else if (c.i === bu.S - 1) ends[1].push(q);
    });
    caps.forEach((n, e) => out.set(V.mean(ends[e]), 3 * n));                            // the ends close at their middle
    return { pos: out };
  }

  // ---- how a muscle bends: its middle line is pulled taut over the ball ----
  // A muscle's middle line runs on its own bone as far as the place it leaves that bone, and on the arm bone from the
  // place it joins it. Between the two it is the shortest line that stays outside a ball about the joint's middle:
  // straight where it can be, and round the ball where the ball is in the way (the method of Garner and Pandy 2000).
  // The muscle's length is the length of that line, and its leverage is how fast that length changes as the arm turns,
  // which is how leverage is measured on a shoulder (An 1984). The slices of the mesh are carried by the line.
  //
  // LINE, for each muscle: a and b, where the line leaves its bone and joins the arm bone, as shares of the muscle's
  // length; r, the ball's radius in mm (never more than the scan leaves room for). They were chosen so that the leverage
  // for lifting, swinging and turning the arm comes closest to Axford's measurements on eight shoulders (2024, tables
  // G-1 to G-3: 10 to 60° of lift at the joint, across planes and turns), then checked against Ackland 2008 up to
  // 120° of lift. README, Shoulder, says how close that is.
  //   cap: a tendon that the arm's turn winds round the ball is wound on like a rope past this angle (see lineAt).
  //   peel, pw: the supraspinatus tendon peels off the ball near the socket (see lineAt).
  //   on, hand: the front deltoid starts on the collarbone, but its line starts on the front of the shoulder, which
  //   goes with the shoulder blade. Its first slices are handed from the one bone to the other over the shares `hand`.
  // The deltoid leaves its bone well along its length: the front, side and back of the shoulder hold it, and with an
  // earlier place its three parts lose their leverage at the side and gain too much with the arm lifted.
  // The subscapularis leaves late, at the neck of the socket: it lies on the front of the shoulder blade until there,
  // and a line from further back runs through the socket.
  const LINE = {
    supra: { a: 0.43, b: 0.84, r: 23, peel: 0.91, pw: [20, 70] }, infra: { a: 0.5, b: 0.93, r: 23, cap: 140 }, tminor: { a: 0.55, b: 0.92, r: 23, cap: 130 }, subscap: { a: 0.8, b: 0.96, r: 23, cap: 120 },
    deltA: { a: 0.286, b: 1, r: 26, on: 'scapula', hand: [0.1, 0.24] }, deltM: { a: 0.163, b: 1, r: 26 }, deltP: { a: 0.238, b: 1, r: 26 },
  };
  // the shortest way from A to B that stays outside the ball (middle C, radius rho): straight, or straight to the
  // ball, round it, and straight on. Returns its length and at(u): the point a share u of the way along, with the
  // direction of travel there and the direction away from the ball's middle (square to it). u1 is where it meets the ball.
  function wrapPath(A, B, C, rho, hint) {
    let a = V.sub(A, C), b = V.sub(B, C), la = V.len(a), lb = V.len(b);
    if (la < rho * 1.0005) { a = V.mul(a, rho * 1.0005 / la); la = rho * 1.0005; }
    if (lb < rho * 1.0005) { b = V.mul(b, rho * 1.0005 / lb); lb = rho * 1.0005; }
    const e1 = V.mul(a, 1 / la); let p = V.sub(b, V.mul(e1, V.dot(b, e1)));
    if (V.len(p) < 1e-4 * lb) p = V.sub(hint, V.mul(e1, V.dot(hint, e1)));          // the ends in line with the ball's middle: go round by the side the muscle is on
    const e2 = V.norm(p), th = Math.atan2(V.dot(b, e2), V.dot(b, e1));
    const al = Math.acos(rho / la), be = Math.acos(rho / lb), phi = th - al - be;
    const frame = (q, t) => { const n = V.sub(q, V.mul(t, V.dot(q, t))); return { p: V.add(C, q), t, n: V.norm(n) }; };
    if (phi <= 1e-6) {
      const d = V.sub(b, a), L = V.len(d), t = V.mul(d, 1 / L);
      return { len: L, u1: 0.7, at: (u) => frame(V.add(a, V.mul(d, u)), t) };
    }
    const dir = (x) => V.add(V.mul(e1, Math.cos(x)), V.mul(e2, Math.sin(x))), tan = (x) => V.add(V.mul(e1, -Math.sin(x)), V.mul(e2, Math.cos(x)));
    const T1 = V.mul(dir(al), rho), T2 = V.mul(dir(th - be), rho), l1 = Math.sqrt(la * la - rho * rho), l2 = rho * phi, l3 = Math.sqrt(lb * lb - rho * rho), L = l1 + l2 + l3;
    return { len: L, u1: Math.min(0.7, l1 / L), at(u) {
      const x = u * L;
      if (x <= l1) return frame(V.add(a, V.mul(V.sub(T1, a), l1 > 1e-9 ? x / l1 : 0)), tan(al));
      if (x <= l1 + l2) { const g = al + (x - l1) / rho; return { p: V.add(C, V.mul(dir(g), rho)), t: tan(g), n: dir(g) }; }
      return frame(V.add(T2, V.mul(V.sub(b, T2), l3 > 1e-9 ? (x - l1 - l2) / l3 : 1)), tan(th - be));
    } };
  }
  const colsOf = (f) => tr([f.t, f.n, V.cross(f.t, f.n)]);            // a frame as a rotation: its columns are t, n, t × n
  // part way from one rotation to another
  function rotMix(R0, R1, w) {
    if (w <= 0) return R0; if (w >= 1) return R1;
    const D = mm(tr(R0), R1), c = clamp((D[0][0] + D[1][1] + D[2][2] - 1) / 2, -1, 1), a = Math.acos(c);
    if (a < 1e-7) return R0;
    const k = [D[2][1] - D[1][2], D[0][2] - D[2][0], D[1][0] - D[0][1]], l = V.len(k);
    if (l < 1e-9) return w < 0.5 ? R0 : R1;
    return mm(R0, axisR(V.mul(k, 1 / l), a * w));
  }
  const I3R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // how far round the axis k the point b is from the point a
  const azim = (k, a, b) => { const ap = V.sub(a, V.mul(k, V.dot(a, k))), bp = V.sub(b, V.mul(k, V.dot(b, k))); return Math.atan2(V.dot(k, V.cross(ap, bp)), V.dot(ap, bp)); };
  // the way from the ball's middle to the middle of the socket: toward the part of the shoulder blade nearest the ball
  const SOCKET = (() => { const p = bones.scapula.pos, near = []; for (let i = 0; i < p.length; i += 3) { const q = [p[i], p[i + 1], p[i + 2]]; if (V.len(V.sub(q, HC)) < headR + 5) near.push(q); } return V.norm(V.sub(V.mean(near), HC)); })();
  // the direction of a line of points at each point (from the point before to the point after), and how far it bends there
  // (for the deltoid, a sheet whose line bends sharply where it leaves the shoulder, over two slices each way and evened
  // out along the line, so that a bend shared by a few slices turns them gradually and does not leave a step)
  const tangents = (c, wide = false) => { const n = c.length, at = (i) => c[clamp(i, 0, n - 1)], w = wide ? 2 : 1; let t = c.map((_, i) => V.norm(V.sub(at(i + w), at(i - w))));
    if (wide) for (let pass = 0; pass < 2; pass++) t = t.map((_, i) => V.norm(V.add(V.add(t[Math.max(0, i - 1)], t[Math.min(n - 1, i + 1)]), V.mul(t[i], 2)))); return t; };
  const bendAt = (c, i) => { const a = V.sub(c[i], c[i - 1]), d = V.sub(c[i + 1], c[i]), la = V.len(a), ld = V.len(d); return la < 1e-6 || ld < 1e-6 ? 0 : Math.acos(clamp(V.dot(a, d) / (la * ld), -1, 1)); };
  const bends = (c) => c.map((_, i) => (i < 1 || i > c.length - 2 ? 0 : bendAt(c, i)));
  // shares out any bend of a line of slice middles that is sharper than BEND, or sharper than leaves the inner edge of the bend FAN of the
  // length its slices have in the middle (in: how far slice i reaches toward the inside of the bend), or than the bend there at rest
  function unbend(g, bend0, i0, i1, inner = null) {
    for (let pass = 0; pass < (inner ? 60 : 24); pass++) {
      const h = g.slice(); let moved = false;
      for (let i = i0; i <= i1; i++) {
        const th = bendAt(h, i); let ok = Math.max(BEND, bend0[i] + rad(4)); if (th < rad(2)) continue;
        const to = V.sub(V.mul(V.add(h[i - 1], h[i + 1]), 0.5), h[i]);
        if (inner) ok = Math.min(ok, Math.max(bend0[i] + rad(1), (1 - FAN) * 0.5 * V.len(V.sub(h[i + 1], h[i - 1])) / Math.max(1, inner(i, V.norm(to)))));
        if (th <= ok) continue;
        g[i] = V.add(h[i], V.mul(to, 0.6 * (1 - ok / th))); moved = true;
      }
      if (!moved) break;
    }
  }
  // How the slices turn about the muscle's length, from one to the next, beyond what they do at rest: a twist sharper than TWIST is shared
  // out among the slices to each side. (Between slices i0 and i1; the ends keep the turn their bones give them.)
  const TWIST = 6 * Math.PI / 180;
  function untwist(fr, i0, i1) {
    const t = tangents(fr.map((f) => f.c)), th = [0];
    for (let i = 1; i < fr.length; i++) { const D = mm(fr[i].R, tr(fr[i - 1].R)), k = V.norm(V.add(t[i], t[i - 1])); th.push(th[i - 1] + 2 * Math.atan2(V.dot(k, [D[2][1] - D[1][2], D[0][2] - D[2][0], D[1][0] - D[0][1]]), 1 + D[0][0] + D[1][1] + D[2][2])); }
    const g = th.slice(), most = Math.max(TWIST, 1.15 * Math.abs(th[i1] - th[i0]) / Math.max(1, i1 - i0));
    for (let pass = 0; pass < 200; pass++) { let moved = false; for (let i = i0; i < i1; i++) { const d = g[i + 1] - g[i], over = Math.abs(d) - most; if (over < 0.002) continue; const e = Math.sign(d) * over * 0.5; if (i > i0) g[i] += e; if (i + 1 < i1) g[i + 1] -= e; moved = true; } if (!moved) break; }
    for (let i = i0; i <= i1; i++) if (Math.abs(g[i] - th[i]) > 1e-4) fr[i].R = mm(axisR(t[i], g[i] - th[i]), fr[i].R);
  }
  const KINK = rad(30);
  const FAN = 0.3, reachIn = (b, R, k) => (i, d) => { const sl = b.sl[i], l = mv(tr(R(i)), d), a = V.dot(l, sl.U), n = V.dot(l, sl.W); let m = 0; for (const j of OVER) { const u = (sl.lo + binU(j) * (sl.hi - sl.lo)) * a; m = Math.max(m, u + sl.top[j] * n, u + sl.bot[j] * n); } return m * k(i); };
  // What a muscle's line needs that does not change with the pose: the slices' middles (cs) and the length along them
  // (s), the slices where the line leaves its bone (ia) and joins the arm bone (ib), the taut line at rest (W0), and
  // for each slice between them its share of the way along (u), the line's frame there (F0) and how far the slice's
  // middle is from the line (D). At rest the slices are where the scan has them.
  function pathOf(b) {
    const S = b.S, cs = b.sl.map((q) => q.c), s = [0]; for (let i = 1; i < S; i++) s.push(s[i - 1] + V.len(V.sub(cs[i], cs[i - 1])));
    const ln = LINE[b.id], ia = Math.round(ln.a * (S - 1)), ib = Math.round(ln.b * (S - 1));
    // the ball the line is drawn over: no bigger than the scan leaves room for
    let hint = [0, 0, 0], rho = ln.r; for (let i = ia; i <= ib; i++) { hint = V.add(hint, V.sub(cs[i], HC)); rho = Math.min(rho, V.len(V.sub(cs[i], HC)) - 0.05); }
    const W0 = wrapPath(cs[ia], cs[ib], HC, rho, hint), u = cs.map((_, i) => clamp((s[i] - s[ia]) / (s[ib] - s[ia])));
    const F0 = [], D = []; for (let i = ia + 1; i < ib; i++) { const f = W0.at(u[i]); F0[i] = [f.t, f.n, V.cross(f.t, f.n)]; D[i] = V.sub(cs[i], f.p); }
    const E = b.sl.map((q) => { const U = V.norm(q.U), W = V.norm(V.sub(q.W, V.mul(U, V.dot(q.W, U)))); return tr([U, W, V.cross(U, W)]); });   // each slice's own turn
    // how the change of length is shared out along the muscle: a cuff muscle's belly takes it, its tendon keeps its
    // length; the deltoid shares it evenly between its ends
    const wOf = (t) => (b.cuff === false ? 0.05 + 0.95 * sstep(0.02, 0.1, t) * (1 - sstep(0.85, 0.95, t)) : 0.03 + 0.97 * sstep(0.02, 0.12, t) * (1 - sstep(0.7, 0.86, t)));
    const om = []; for (let i = 0; i + 1 < S; i++) om.push(wOf((i + 0.5) / (S - 1)));
    // how far round the arm bone's long axis the line's end is from its start, at rest, and which way round
    const phi0 = azim(DOWN, V.sub(cs[ia], HC), V.sub(cs[ib], HC)), cap = ln.cap ? rad(ln.cap) : 0;
    // the way the middle line runs at each slice at rest (tau), and how sharply it bends there (bend0, radians)
    const tau = tangents(cs, b.cuff === false), bend0 = bends(cs);
    return { S, cs, s, ia, ib, rho, hint, u, F0, D, E, om, W0, tau, bend0, fixed: s[ia] + s[S - 1] - s[ib], on: ln.on || b.from, hand: ln.hand,
      cap, sense: Math.sign(phi0), gate: cap - Math.abs(phi0), ie: ln.peel ? Math.round(ln.peel * (S - 1)) : ib, pw: ln.pw };
  }
  // The taut line at a pose, in the terms of the bone its first end rides on (O). Two things are added to the plain
  // taut line, each for a place where a line over a ball goes wrong and a tendon does not.
  function lineAt(b, T) {
    const P = (b.path ||= pathOf(b)), O = T[P.on], rel = compose(invT(O), T.humerus), C = apply(rel, HC);
    const hint = V.add(P.hint, mv(rel.R, P.hint)), A = P.cs[P.ia];
    // Peeling (supraspinatus). Its tendon lies on top of the ball before it reaches its footprint, and the line joins
    // the arm bone there. With the arm lifted high that place comes round to the socket, where a tendon cannot follow.
    // As it nears the socket (from pw[1] to pw[0] degrees from the socket's middle, seen from the ball's middle) the
    // tendon peels off the ball, and the line joins the arm bone further along, up to the footprint itself (slice ie).
    let sq = P.s[P.ib], Bl = P.cs[P.ib];
    if (P.ie > P.ib) {
      const gam = Math.acos(clamp(V.dot(V.norm(mv(rel.R, V.sub(Bl, HC))), SOCKET), -1, 1)), peel = 1 - sstep(rad(P.pw[0]), rad(P.pw[1]), gam);
      if (peel > 0) { sq += peel * (P.s[P.ie] - sq); let j = P.ib; while (j < P.ie - 1 && P.s[j + 1] < sq) j++; Bl = V.add(P.cs[j], V.mul(V.sub(P.cs[j + 1], P.cs[j]), (sq - P.s[j]) / (P.s[j + 1] - P.s[j]))); }
    }
    const B = apply(rel, Bl), base = { P, O, rel, relc: rel, C, sq, fixed: P.s[P.ia] + P.s[P.S - 1] - sq, turn: 0, extra: 0 };
    if (!P.cap) return { ...base, W: wrapPath(A, B, C, P.rho, hint) };
    // Winding (infraspinatus, teres minor, subscapularis). A line drawn taut over a ball slides sideways off it once it
    // is wound far round: the shortest way then goes over the top of the ball or under it, the line loses its leverage
    // for turning the arm, and at half way round it jumps to the other side. A tendon cannot slide like that: it is
    // broad, and it is joined to the capsule under it. So the line is drawn taut only up to a turn of the arm bone about
    // its own length, P.gate (the turn that brings the hanging arm's tendon P.cap round the bone's long axis from where
    // the line starts). The rest of the turn, `over`, winds the tendon on as a rope is wound on a drum: the ball carries
    // the tendon's end round, and the length taken up is the angle times the end's distance from the long axis.
    // The arm bone's turn, as seen from the muscle's bone, is a swing of its long axis and then a turn about that axis;
    // `turned` is the second, counted the way that winds this tendon. The winding comes on over up to 30°, so that the
    // leverage has no step, and never with the arm at rest.
    const k = mv(rel.R, DOWN), bb = V.sub(B, C);
    const sax = V.len(V.cross(DOWN, k)) > 1e-9 ? V.norm(V.cross(DOWN, k)) : [1, 0, 0], Tw = mm(tr(axisR(sax, Math.acos(clamp(V.dot(DOWN, k), -1, 1)))), rel.R);
    const turned = P.sense * Math.atan2(V.dot(DOWN, [Tw[2][1] - Tw[1][2], Tw[0][2] - Tw[2][0], Tw[1][0] - Tw[0][1]]), Tw[0][0] + Tw[1][1] + Tw[2][2] - 1);
    const D = Math.min(rad(15), P.gate), x = turned - P.gate, over = x <= -D ? 0 : x >= D ? x : (x + D) * (x + D) / (4 * D);
    if (over <= 0) return { ...base, W: wrapPath(A, B, C, P.rho, hint) };
    // taut as far as the place the tendon's end would be without `over`, then round the ball with the end
    const Rc = mm(axisR(k, -P.sense * over), rel.R), relc = { R: Rc, t: V.sub(C, mv(Rc, HC)) };
    return { ...base, relc, k, turn: P.sense * over, extra: V.len(V.cross(k, bb)) * over, W: wrapPath(A, V.add(C, mv(axisR(k, -P.sense * over), bb)), C, P.rho, hint) };
  }
  // where the tendon is wound on, a point a share u of the way along the line is carried round with the ball: not at all
  // where the line meets the ball, and all the way at the tendon's end
  const spinAt = (ln, u) => (ln.turn ? axisR(ln.k, ln.turn * sstep(ln.W.u1, 1, u)) : null);
  // the line between the two bones as points in the world (for checks)
  function lineOf(b, T, n = 40) { const ln = lineAt(b, T), out = []; for (let i = 0; i <= n; i++) { const u = i / n, S = spinAt(ln, u); let p = ln.W.at(u).p; if (S) p = V.add(ln.C, mv(S, V.sub(p, ln.C))); out.push(apply(ln.O, p)); } return out; }
  // where each slice's middle and frame go at a pose (muscle() places the outline round them), and how much its
  // outline grows or shrinks (k)
  // slices that have been moved off the line lie along a longer or shorter way than before (c0: where they were): each
  // is drawn thinner or thicker by as much, so that the part keeps its volume
  function thinned(fr, c0) {
    const S = fr.length, sp = (c, i) => V.len(V.sub(c[Math.min(S - 1, i + 1)], c[Math.max(0, i - 1)])), c1 = fr.map((f) => f.c);
    for (let i = 0; i < S; i++) { const a = sp(c0, i), d = sp(c1, i); if (a > 1e-6 && d > 1e-6) fr[i].k *= Math.sqrt(clamp(a / d, 0.6, 1.5)); }
  }
  // slices that have been moved: no bend of their middle line sharper than a muscle can make (see unbend); the two
  // slices at each end stay where the bone has them
  function settle(b, fr) { const g = fr.map((f) => f.c); unbend(g, b.path.bend0, 2, b.S - 3, b.cuff ? reachIn(b, (i) => fr[i].R, (i) => fr[i].k) : null); fr.forEach((f, i) => { f.c = g[i]; }); }
  // slices that have been moved aside lie closer together in one place and further apart in another: they slide along the line they now lie on
  // until they are spaced as they were (c0)
  function spaced(fr, c0) {
    const S = fr.length, run = (c) => { const s = [0]; for (let i = 1; i < S; i++) s.push(s[i - 1] + V.len(V.sub(c[i], c[i - 1]))); return s; }, c = fr.map((f) => f.c), a = run(c0), s = run(c), f = s[S - 1] / a[S - 1];
    for (let i = 1, j = 0; i < S - 1; i++) { const x = a[i] * f; while (j < S - 2 && s[j + 1] < x) j++; fr[i].c = V.add(c[j], V.mul(V.sub(c[j + 1], c[j]), (x - s[j]) / Math.max(s[j + 1] - s[j], 1e-9))); }
  }
  const CUFF = built.filter((y) => y.cuff);
  // (the scans overlap a little where a muscle lies on a bone: only what is deeper than at rest is lifted out)
  const BESIDE = 12, ASIDE = ['supra', 'infra'], EVEN = 8, OVER = [1, 4, 8, 11, 14], REST = (y) => (y.fr0 ||= y.sl.map((q) => ({ c: q.c, R: I3R, k: 1 })));
  // A cuff muscle lies on the bone under it. Its line is drawn over a ball about the joint's middle, and when the ball
  // slides down in its socket the line goes down with it, onto the rim of the socket. Where the under side of a slice
  // would be inside a bone (deeper than the scan has it at rest), the slice is lifted whole until it lies on the bone:
  // pushing only its under side out would draw the tendon thinner, and a tendon keeps its thickness.
  function onBone(b, T, out) {
    const S = b.S, into = Object.values(SOL).map((f, n) => [f, invT(T[Object.keys(SOL)[n]])]), lift = new Array(S).fill(0);
    const under = (i, f, j) => { const sl = b.sl[i], u = sl.lo + binU(j) * (sl.hi - sl.lo); return V.add(f.c, mv(f.R, V.mul(V.add(V.mul(sl.U, u), V.mul(sl.W, sl.bot[j])), f.k))); };
    const deep = (q, fs) => Math.max(...fs.map(([f, Ik]) => f.depth(Ik ? apply(Ik, q) : q)));
    const near = (q, fs) => Math.max(...fs.map(([f, Ik]) => f.signed(...(Ik ? apply(Ik, q) : q))));      // (and below 0 outside)
    // Where a bone stands beside the muscle instead of under it, the slice moves aside whole, across itself, into the
    // widest gap that is there (the supraspinatus passes between the coracoid and the spine of the shoulder blade, and the infraspinatus
    // below the spine).
    // How far it goes is held to a few times the depth it would have, so that it comes on evenly.
    const aside = (i, f, fs) => {
      const sl = b.sl[i], bu = [], w = sl.hi - sl.lo, wide = Math.max(Math.abs(sl.lo), Math.abs(sl.hi)) * f.k; fs = fs.filter(([g, Ik]) => -g.signed(...(Ik ? apply(Ik, f.c) : f.c)) < 1.1 * (wide + BESIDE)); if (!fs.length) return 0;      // (only the bones within reach)
      const n = Math.ceil((w + 2 * BESIDE) / 2.5), at = (m) => sl.lo - BESIDE + (w + 2 * BESIDE) * m / n, v = OVER.reduce((a, j) => a + sl.top[j] + sl.bot[j], 0) / (2 * OVER.length);
      let most = 0; for (let m = 0; m <= n; m++) { const u = at(m), d = near(V.add(f.c, mv(f.R, V.mul(V.add(V.mul(sl.U, u), V.mul(sl.W, v)), f.k))), fs); bu.push(d); if (u >= sl.lo && u <= sl.hi) most = Math.max(most, d); }
      if (most <= 0) return 0;
      // (a gap's edge is where the way into the bone crosses its surface; and where two gaps are nearly as good, the slice stands between them, so
      // that it passes from one to the other gradually as the arm moves)
      const edge = (m, e) => at(m) + (at(e) - at(m)) * clamp(bu[m] / Math.max(bu[m] - bu[e], 1e-6)); let go = 0, sum = 0;
      for (let m = 0; m <= n; m++) if (bu[m] <= 0) {
        let e = m; while (e < n && bu[e + 1] <= 0) e++; const a = m > 0 ? edge(m, m - 1) : at(m), z = e < n ? edge(e, e + 1) : at(e), by = z - a >= w ? clamp(0, a - sl.lo, z - sl.hi) : (a + z - sl.lo - sl.hi) / 2, p = Math.exp(-(Math.max(0, w - (z - a)) + 0.5 * Math.abs(by)));
        go += p * by; sum += p; m = e;
      }
      return sum > 0 ? clamp(go / sum, -3 * most, 3 * most) : 0;
    };
    if (ASIDE.includes(b.id)) b.aside0 ||= b.sl.map((_, i) => aside(i, REST(b)[i], Object.values(SOL).map((f) => [f, null])));
    let slide = !ASIDE.includes(b.id) ? [] : out.map((f, i) => { const e = sstep(0.1, 0.3, i / (S - 1)) * (1 - sstep(0.85, 0.95, i / (S - 1))); return e > 0 ? e * (aside(i, f, into) - b.aside0[i]) : 0; });
    if (slide.some((x) => Math.abs(x) > 0.05)) {
      for (let pass = 0; pass < 6; pass++) slide = slide.map((x, i) => (slide[Math.max(0, i - 1)] + 2 * x + slide[Math.min(S - 1, i + 1)]) / 4);
      for (let i = 0; i < S; i++) out[i].c = V.add(out[i].c, V.mul(mv(out[i].R, b.sl[i].U), slide[i]));
    }
    b.bone0 ||= b.sl.map((_, i) => OVER.map((j) => deep(under(i, REST(b)[i], j), Object.values(SOL).map((f) => [f, null]))));
    for (let i = 0; i < S; i++) {
      const e = sstep(0.1, 0.3, i / (S - 1)) * (1 - sstep(0.9, 0.98, i / (S - 1))); if (e <= 0) continue;
      OVER.forEach((j, n) => { lift[i] = Math.max(lift[i], e * (deep(under(i, out[i], j), into) - b.bone0[i][n])); });
    }
    if (!lift.some((x) => x > 0.05)) return;
    for (const dir of [1, -1]) for (let n = 1; n < S; n++) { const i = dir > 0 ? n : S - 1 - n, j = i - dir; lift[i] = Math.max(lift[i], lift[j] - 0.3 * V.len(V.sub(out[i].c, out[j].c))); }
    for (let pass = 0; pass < 2; pass++) { const h = lift.slice(); for (let i = 1; i < S - 1; i++) lift[i] = Math.max(h[i], (h[i - 1] + 2 * h[i] + h[i + 1]) / 4); }
    for (let i = 0; i < S; i++) if (lift[i] > 0) out[i].c = V.add(out[i].c, V.mul(mv(out[i].R, b.sl[i].W), lift[i] + 0.3 * sstep(0.05, 0.5, lift[i])));
  }
  // The middle line goes round the bones too, not only round the ball. A slice's middle keeps ROUND of the slice's half thickness from the
  // shoulder blade and from the arm bone (or what it has at rest), so that a belly that comes against the root of the spine bends round it.
  // (From where along each muscle: the supraspinatus's belly lies between two bones, and aside, above, has set it between them.)
  const ROUND = 0.9, AROUND = ['scapula', 'humerus'], ROUNDS = { infra: [0.1, 0.25], tminor: [0.1, 0.25], supra: [0.6, 0.8] };
  function round(b, T, out) {
    const S = b.S, c = out.map((o) => o.c), half = (i) => { const q = b.sl[i]; return OVER.reduce((a, j) => a + q.top[j] - q.bot[j], 0) / (2 * OVER.length); }, e = 3;
    b.round0 ||= AROUND.map((k) => b.sl.map((q, i) => Math.min(-SOL[k].signed(...q.c), ROUND * half(i)) * sstep(...ROUNDS[b.id], i / (S - 1)) * (1 - sstep(0.8, 0.95, i / (S - 1)))));
    let any = false; const into = AROUND.map((k, n) => [SOL[k], T[k], invT(T[k]), b.round0[n]]);
    for (let pass = 0; pass < 8; pass++) {
      const g = c.map(() => [0, 0, 0]); let most = 0;
      for (const [f, Tk, Ik, want] of into) for (let i = 0; i < S; i++) {
        if (!(want[i] > 0)) continue; const [x, y, z] = apply(Ik, c[i]), need = want[i] + f.signed(x, y, z); if (need <= 0) continue; most = Math.max(most, need);
        g[i] = V.add(g[i], mv(Tk.R, V.mul(V.norm([f.signed(x - e, y, z) - f.signed(x + e, y, z), f.signed(x, y - e, z) - f.signed(x, y + e, z), f.signed(x, y, z - e) - f.signed(x, y, z + e)]), need)));
      }
      if (most <= 0.05) break; any = true;
      const h = g.map((_, i) => { let v = [0, 0, 0]; for (let k = -3; k <= 3; k++) { const j = i + k; if (j >= 0 && j < S) v = V.add(v, V.mul(g[j], (4 - Math.abs(k)) / 10)); } return v; });
      for (let i = 2; i < S - 2; i++) c[i] = V.add(c[i], h[i]);
    }
    if (any) for (let i = 2; i < S - 2; i++) out[i].c = c[i];
  }
  // The acromion is a roof over the ball, and the cuff passes under it. Seen from the ball's middle, a slice stays nearer than the under
  // side of the acromion. Where the line, or the lift off the bone below, would carry a slice into the acromion or over it, the slice is
  // lowered whole until it is under the roof. Where the room between the ball and the roof is less than the slice is thick, the slice is
  // pressed to fit, and the belly (not the tendon) spreads sideways as it is pressed (press: thinner along d by s, wider along e by w).
  const UNDER = 0.5, PRESS = 0.3, SPREAD = 1.5, ROOFED = ['infra', 'tminor'];      // mm between a slice and each bone; the thinnest and the widest it is pressed
  function underRoof(b, T, out) {
    if (!ROOFED.includes(b.id)) return;
    const S = b.S, Ik = invT(T.scapula), Hk = compose(invT(T.humerus), T.scapula), W = apply(T.humerus, HC), C = apply(Ik, W), roof = SOL.scapula, arm = SOL.humerus;
    const at = new Array(S).fill(null), tq = tangents(out.map((f) => f.c)); let any = false;
    for (let i = 1; i < S - 1; i++) {
      const f = out[i], sl = b.sl[i], x = V.sub(f.c, W), r = V.len(x); if (r > headR + 30) continue;
      const d = V.mul(x, 1 / r), dq = V.norm(V.sub(d, V.mul(tq[i], V.dot(d, tq[i])))), e = V.cross(tq[i], dq), U = mv(f.R, sl.U), N = mv(f.R, sl.W); let H = 0, wide = 0;
      for (let j = 0; j < K; j++) for (const v of [sl.top[j], sl.bot[j]]) { const q = V.mul(V.add(V.mul(U, sl.lo + binU(j) * (sl.hi - sl.lo)), V.mul(N, v)), f.k); H = Math.max(H, Math.abs(V.dot(q, d))); wide = Math.max(wide, Math.abs(V.dot(q, e))); }
      let under = 1e9, on = 0; for (const a of [-0.5, 0, 0.5]) {
        const y = mv(Ik.R, V.norm(V.add(x, V.mul(e, a * wide)))), P = (q) => V.add(C, V.mul(y, q)); let q = headR + 14; while (q > headR - 5 && arm.depth(apply(Hk, P(q))) <= 0) q -= 0.7; on = Math.max(on, q);
        for (q = Math.max(q, headR); q < r + H + UNDER; q += 0.7) { const z = P(q); if (z[1] > ROOF && roof.depth(z) > 0) { under = Math.min(under, q); break; } }
      }
      at[i] = { r, d, e, dq, H, on, under, s: clamp((under - on - 2 * UNDER) / (2 * H), PRESS, 1) }; if (under < 1e9) any = true;
    }
    if (!any) { for (const f of out) f.press = null; return; }
    const s = at.map((a) => (a ? a.s : 1)), low = at.map((a, i) => (a && a.under < 1e9 ? Math.max(0, a.r - (a.under - UNDER - s[i] * a.H)) : 0));
    // (it comes on along the muscle, not from one slice to the next)
    for (const dir of [1, -1]) for (let n = 1; n < S; n++) { const i = dir > 0 ? n : S - 1 - n, j = i - dir, gap = V.len(V.sub(out[i].c, out[j].c)); s[i] = Math.min(s[i], s[j] + 0.05 * gap); low[i] = Math.max(low[i], low[j] - 0.4 * gap); }
    for (let pass = 0; pass < 2; pass++) { const h = s.slice(), l = low.slice(); for (let i = 1; i < S - 1; i++) { s[i] = Math.min(h[i], (h[i - 1] + 2 * h[i] + h[i + 1]) / 4); low[i] = Math.max(l[i], (l[i - 1] + 2 * l[i] + l[i + 1]) / 4); } }
    at.forEach((a, i) => {
      const f = out[i]; f.press = null; if (!a) return; const end = 1 - sstep(0.94, 1, i / (S - 1)), z = 1 - end * (1 - s[i]);
      const go = end * (a.under < 1e9 ? low[i] : Math.min(low[i], Math.max(0, a.r - a.on - z * a.H))); if (go > 0) f.c = V.sub(f.c, V.mul(a.d, go));
      if (z < 0.999) f.press = { d: a.dq, s: z, e: a.e, w: 1 + (Math.min(SPREAD, 1 / z) - 1) * (1 - sstep(0.6, 0.8, i / (S - 1))) };
    });
  }
  const flat = (f, v) => (f.press ? V.add(v, V.add(V.mul(f.press.d, (f.press.s - 1) * V.dot(v, f.press.d)), V.mul(f.press.e, (f.press.w - 1) * V.dot(v, f.press.e)))) : v);
  // (worked out once for each muscle at a pose: the parts that lie edge to edge ask for each other's)
  const framesOf = new WeakMap();
  function frames(b, T) {
    let m = framesOf.get(T); if (!m) framesOf.set(T, m = new Map());
    if (!m.has(b)) m.set(b, frames0(b, T));
    return m.get(b);
  }
  function frames0(b, T) {
    if (b.id === 'bursa') {                                              // the bursa goes with the supraspinatus under it
      const S = supra.S, i0 = Math.floor(BURSA.from * (S - 1)), fs = frames(supra, T);
      return b.sl.map((q, i) => { const f = fs[i0 + i]; return { c: V.add(f.c, mv(f.R, V.sub(q.c, supra.sl[i0 + i].c))), R: f.R, k: f.k }; });
    }
    const ln = lineAt(b, T), { P, O, rel, relc, W: Wp } = ln, S = b.S, { cs, s, ia, ib } = P, Z = 0.3;
    // Each slice before it slides, in the terms of the bone the line's first end rides on: on that bone, on the taut
    // line, or on the arm bone. A slice on the line keeps how far it was from the line at rest (D), turned as the line
    // has turned there, and near the line's ends as the bone at that end has turned.
    const g = [], Rg = [], uB = 1 - (ln.sq - s[ib]) / Wp.len;       // where slice ib is on the line (short of its end if the tendon has peeled)
    for (let i = 0; i < S; i++) {
      if (i <= ia) { g.push(cs[i]); Rg.push(I3R); continue; }
      if (i >= ib) { g.push(s[i] < ln.sq ? Wp.at(1 - (ln.sq - s[i]) / Wp.len).p : apply(rel, cs[i])); Rg.push(rel.R); continue; }   // peeled off, or on the arm bone
      const u = P.u[i] * uB, f = Wp.at(u), Q = mm(colsOf(f), P.F0[i]);
      const Qe = rotMix(rotMix(I3R, Q, sstep(0, Z, P.u[i])), relc.R, sstep(1 - Z, 1, P.u[i])), Sp = spinAt(ln, u);
      const p = V.add(f.p, mv(Qe, P.D[i]));
      if (Sp) { g.push(V.add(ln.C, mv(Sp, V.sub(p, ln.C)))); Rg.push(mm(Sp, Qe)); } else { g.push(p); Rg.push(Qe); }
    }
    // Where the taut line meets a part that is fixed to a bone it can turn sharply (the footprint of a tendon, with the
    // arm lifted and turned out as far as it goes, points back along the tendon). A tendon has thickness and cannot
    // turn on a point: a turn sharper than about 70° is rounded off over the slices to each side of it.
    let jq = ib; while (jq < S - 1 && s[jq + 1] <= ln.sq) jq++;       // the slice where the line joins the arm bone (further along if the tendon has peeled)
    for (const j of [ia, jq]) {
      if (j < 1 || j > S - 2) continue;
      const turn = V.dot(V.norm(V.sub(g[j], g[j - 1])), V.norm(V.sub(g[j + 1], g[j])));
      // (the sharper the turn, the more slices share it: two to each side, and four where it turns right back)
      for (const [span, w] of [[2, 1 - sstep(-0.1, 0.35, turn)], [4, 1 - sstep(-0.7, -0.2, turn)]]) {
        for (let pass = 0; w > 0 && pass < span + 1; pass++) { const h = g.slice(); for (let i = Math.max(1, j - span); i <= Math.min(S - 2, j + span); i++) g[i] = V.add(h[i], V.mul(V.sub(V.mul(V.add(h[i - 1], h[i + 1]), 0.5), h[i]), 0.5 * w)); }
      }
    }
    // A muscle has thickness all along it, so its middle line cannot bend more sharply than its slices leave room for:
    // between one slice and the next it bends no more than BEND (or than it does at rest, where the scan has a sharper
    // bend). A sharper bend is shared out among the slices beside it.
    unbend(g, P.bend0, Math.max(1, ia - (b.cuff ? 10 : 4)), Math.min(S - 2, jq + 4), b.cuff ? reachIn(b, (i) => Rg[i], () => 1) : null);
    // then the slices slide along that line, so that the change of length is shared out (om)
    const sg = [0]; for (let i = 1; i < S; i++) sg.push(sg[i - 1] + V.len(V.sub(g[i], g[i - 1])));
    const L0 = s[S - 1], L1 = sg[S - 1]; let sum = 0; for (let i = 0; i + 1 < S; i++) sum += (s[i + 1] - s[i]) * P.om[i];
    const eps = (L1 - L0) / sum, fac = P.om.map((w) => Math.max(0.3, 1 + eps * w)); let tot = 0; for (let i = 0; i + 1 < S; i++) tot += (s[i + 1] - s[i]) * fac[i];
    const rel0 = P.hand ? compose(invT(O), T[b.from]) : null;       // the front deltoid's own bone, seen from the bone its line rides on
    const out = [], cL = [], RL = []; let st = 0, j = 0;
    for (let i = 0; i < S; i++) {
      if (i > 0) st += (s[i] - s[i - 1]) * fac[i - 1] * L1 / tot;
      while (j < S - 2 && sg[j + 1] < st) j++;
      const f = clamp(sg[j + 1] > sg[j] ? (st - sg[j]) / (sg[j + 1] - sg[j]) : 0);
      let c = V.add(g[j], V.mul(V.sub(g[j + 1], g[j]), f));
      let R = mm(mm(rotMix(Rg[j], Rg[j + 1], f), rotMix(P.E[j], P.E[j + 1], f)), tr(P.E[i]));
      if (rel0) { const w = 1 - sstep(...P.hand, i / (S - 1)); if (w > 0) { c = V.add(c, V.mul(V.sub(apply(rel0, c), c), w)); R = mm(rotMix(I3R, rel0.R, w), R); } }
      // a muscle keeps its volume: where it shortens, its cross-section grows
      const stretch = ((fac[Math.max(0, i - 1)] + fac[Math.min(S - 2, i)]) / 2) * L1 / tot;
      cL.push(c); RL.push(R); out.push({ k: 1 / Math.sqrt(stretch) });
    }
    // A slice is a cross-section of the muscle: it stays as square to the middle line as it is at rest. Each slice is
    // turned, by the least turn, so that the line passes through it the way it does at rest. Without this a slice near
    // a bend leans over, the muscle is drawn sheared, and it loses volume.
    for (let i = 0; i < S; i++) { out[i].c = apply(O, cL[i]); out[i].R = mm(O.R, RL[i]); }
    if (b.cuff) untwist(out, Math.round(0.15 * (S - 1)), Math.min(S - 2, jq));
    { const c0 = out.map((o) => o.c); onBone(b, T, out); if (ROUNDS[b.id]) round(b, T, out); settle(b, out); underRoof(b, T, out); if (b.cuff) spaced(out, c0); if (ROUNDS[b.id] && b.id !== "tminor") round(b, T, out); thinned(out, c0); }
    const tq = tangents(out.map((o) => o.c));
    for (let i = 0; i < S; i++) out[i].R = mm(between(mv(out[i].R, P.tau[i]), tq[i]), out[i].R);
    underRoof(b, T, out);
    return out;
  }
  // ---- parts that lie edge to edge ----
  // The infraspinatus and the teres minor lie side by side. Each is carried by its own line, and nothing in the lines
  // keeps one's edge on the other's: as the arm lifts they close on each other, and at their full width they would run
  // through each other. So where the two lie edge to edge at rest (TIES), their facing edges are kept together. Of the
  // distance one edge has gone from the other, the first takes the share given and moves aside whole, as a muscle pushed
  // by its neighbor does; the other is drawn narrower or wider between its edges and thicker or thinner by as much, so
  // that its cross-section keeps its area. The lines, and so the lengths and the leverage, are as they were. (The three
  // parts of the deltoid are one sheet, below.)
  const APART = 1, TIES = [['tminor', 'infra', 0.7, 'shift', 'squeeze'], ['supra', 'infra', 0, 'apart', 'apart', [0.55, 0.72]]], TIE_NEAR = 14, TIE_FAR = 24;
  const edge0 = (b, side) => b.sl.map((q) => { const j = side ? K - 1 : 0, u = side ? q.hi : q.lo, v = (q.top[j] + q.bot[j]) / 2; return { u, v, p: V.add(q.c, V.add(V.mul(q.U, u), V.mul(q.W, v))) }; });
  const nearOn = (p, poly) => { let d = 1e9, at = 0; for (let i = 0; i + 1 < poly.length; i++) { const a = poly[i], e = V.sub(poly[i + 1], a), l2 = V.dot(e, e), f = l2 > 1e-9 ? clamp(V.dot(V.sub(p, a), e) / l2) : 0, dd = V.len(V.sub(p, V.add(a, V.mul(e, f)))); if (dd < d) { d = dd; at = i + f; } } return { d, at }; };
  const onPoly = (poly, at) => { const i = Math.min(poly.length - 2, Math.floor(at)), f = at - i; return V.add(poly[i], V.mul(V.sub(poly[i + 1], poly[i]), f)); };
  const tiesOf = new Map(built.map((b) => [b.id, []]));
  for (const [x, y, share, hx, hy, past = [0, 0.12]] of TIES) {
    const X = built.find((b) => b.id === x), Y = built.find((b) => b.id === y);
    // which edge of each faces the other: the two that are nearest along most of their length
    let best = null;
    for (const sx of [0, 1]) for (const sy of [0, 1]) { const ex = edge0(X, sx), ey = edge0(Y, sy).map((e) => e.p), ds = ex.map((e) => nearOn(e.p, ey).d).sort((a, c) => a - c), med = ds[ds.length >> 1]; if (!best || med < best.med) best = { med, sx, sy }; }
    for (const [A, sa, B, sb, sh, how] of [[X, best.sx, Y, best.sy, share, hx], [Y, best.sy, X, best.sx, 1 - share, hy]]) {
      const ea = edge0(A, sa), eb = edge0(B, sb).map((e) => e.p);
      const rows = ea.map((e, k) => { const n = nearOn(e.p, eb); const d0 = V.sub(onPoly(eb, n.at), e.p); return { at: n.at, d0, w: 1 - sstep(TIE_NEAR, TIE_FAR, n.d), sep: Math.min(APART, V.dot(d0, A.sl[k].U) * (sa ? 1 : -1)) }; });
      // no tie at a part's two ends, where it is fixed to bone
      rows.forEach((r, i) => { r.w *= sstep(...past, i / (A.S - 1)) * (1 - sstep(0.9, 1, i / (A.S - 1))); r.w1 = r.w; r.w *= sh; });
      tiesOf.get(A.id).push({ side: sa, other: B, oside: sb, rows, shift: how === 'shift', apart: how === 'apart' });
    }
  }
  const edgeAt = (b, fr, side) => { const e0 = edge0(b, side); return fr.map((f, i) => V.add(f.c, flat(f, mv(f.R, V.mul(V.add(V.mul(b.sl[i].U, e0[i].u), V.mul(b.sl[i].W, e0[i].v)), f.k))))); };
  // A tied part at a pose: its slices' frames once it has moved aside (fr), and for each slice how far its two edges
  // then move (lo, hi) and how much thicker it is drawn (lam). null for a part with no tie.
  const tiedOf = new WeakMap();
  function tied(b, T) {
    const ts = tiesOf.get(b.id); if (!ts || !ts.length) return null;
    let m = tiedOf.get(T); if (!m) tiedOf.set(T, m = new Map());
    if (m.has(b)) return m.get(b);
    const f0 = frames(b, T), S = b.S, Z0 = [0, 0, 0], tq = tangents(f0.map((f) => f.c)), sq = f0.map(() => ({ lo: Z0, hi: Z0, lam: 1 })), sh = f0.map(() => Z0);
    for (const t of ts) {
      const mine = edgeAt(b, f0, t.side), theirs = edgeAt(t.other, frames(t.other, T), t.oside);
      t.rows.forEach((r, i) => {
        if (r.w <= 0) return;
        // (only across the part and through it: a slice stays square to the part's length)
        let d = V.mul(V.sub(V.sub(onPoly(theirs, r.at), mine[i]), mv(f0[i].R, r.d0)), r.w); d = V.sub(d, V.mul(tq[i], V.dot(d, tq[i])));
        if (t.apart) { const o = V.mul(mv(f0[i].R, b.sl[i].U), t.side ? 1 : -1), x = V.sub(onPoly(theirs, r.at), mine[i]), sep = V.dot(x, o), off = V.len(V.sub(x, V.mul(o, sep))); d = sep < r.sep ? V.mul(o, (sep - r.sep) * r.w * (1 - sstep(6, 14, off))) : Z0; }
        if (t.shift) sh[i] = V.add(sh[i], d); else if (t.side) sq[i].hi = d; else sq[i].lo = d;
      });
    }
    // (evened out along the part: where the neighbor's edge has a step, this part does not copy it)
    const even = (get, set) => { for (let pass = 0; pass < 3; pass++) { const h = f0.map((_, i) => get(i)); for (let i = 1; i < S - 1; i++) set(i, V.mul(V.add(V.add(h[i - 1], h[i + 1]), V.mul(h[i], 2)), 0.25)); } };
    even((i) => sh[i], (i, v) => { sh[i] = v; }); even((i) => sq[i].lo, (i, v) => { sq[i].lo = v; }); even((i) => sq[i].hi, (i, v) => { sq[i].hi = v; });
    // (an edge pushed in further than half the slice's width takes the other edge with it)
    for (let i = 0; i < S; i++) { const w = 0.5 * f0[i].k * (b.sl[i].hi - b.sl[i].lo), u = mv(f0[i].R, b.sl[i].U), n = V.dot(sq[i].lo, u) - V.dot(sq[i].hi, u); if (n > w) { const e = sq[i], l = V.len(e.lo), h = V.len(e.hi), f = (n - w) / n; if (h > l) e.lo = V.add(e.lo, V.mul(e.hi, f)); else e.hi = V.add(e.hi, V.mul(e.lo, f)); } }
    // what both edges of a slice do alike moves the slice whole; only the rest makes it narrower or wider
    for (let i = 0; i < S; i++) { const mid = V.mul(V.add(sq[i].lo, sq[i].hi), 0.5); sh[i] = V.add(sh[i], mid); sq[i].lo = V.sub(sq[i].lo, mid); sq[i].hi = V.sub(sq[i].hi, mid); }
    // a part moves aside smoothly: no slice moves more than 0.8 of its distance from the slice before it (and an edge
    // no more than 0.35 of it, since the slices are turned to follow the first and not the second)
    const slope = (get, set, k) => { for (const dir of [1, -1]) for (let n = 1; n < S; n++) {
      const i = dir > 0 ? n : S - 1 - n, j = i - dir, lim = k * V.len(V.sub(f0[i].c, f0[j].c)), e = V.sub(get(i), get(j)), l = V.len(e);
      if (l > lim) set(i, V.add(get(j), V.mul(e, lim / l)));
    } };
    slope((i) => sh[i], (i, v) => { sh[i] = v; }, 0.8); slope((i) => sq[i].lo, (i, v) => { sq[i].lo = v; }, 0.35); slope((i) => sq[i].hi, (i, v) => { sq[i].hi = v; }, 0.35);
    const moved = sh.some((d) => V.len(d) > 1e-6);
    let fr = f0;
    if (moved) {
      fr = f0.map((f, i) => ({ c: V.add(f.c, sh[i]), R: f.R, k: f.k, press: f.press }));
      settle(b, fr); underRoof(b, T, fr); thinned(fr, f0.map((f) => f.c));
      const tn = tangents(fr.map((f) => f.c)); fr.forEach((f, i) => { f.R = mm(between(tq[i], tn[i]), f.R); }); underRoof(b, T, fr);
    }
    const lo = edgeAt(b, fr, 0), hi = edgeAt(b, fr, 1);
    sq.forEach((o, i) => { const w0 = V.len(V.sub(hi[i], lo[i])), w1 = V.len(V.sub(V.add(hi[i], o.hi), V.add(lo[i], o.lo))); o.lam = w0 > 0.5 ? clamp(w0 / Math.max(w1, 1e-3), 0.7, 1.6) : 1; });
    // (evened out along the part, so that one slice is not drawn much thicker than the next)
    const lam = sq.map((o) => o.lam); for (let i = 0; i < S; i++) sq[i].lam = (lam[Math.max(0, i - 1)] + 2 * lam[i] + lam[Math.min(S - 1, i + 1)]) / 4;
    const out = { fr, sq }; m.set(b, out); return out;
  }

  // A muscle's length at a pose, as a share of its length at rest: the parts of its line that lie on a bone, the taut
  // line between them, and what is wound on. (The mesh's own middle line is a little longer: it keeps the scan's bends.)
  const length = (b, T) => { const { P, W, extra, fixed } = lineAt(b, T); return (fixed + W.len + extra) / (P.fixed + P.W0.len); };
  // the same in mm of the line (for checking leverage against measurements)
  const lineMm = (b, T) => { const { W, extra, fixed } = lineAt(b, T); return fixed + W.len + extra; };
  // A built mesh at a pose. opts.shape(t, s) may return { thick }: the outline's half thickness is multiplied by it.
  // opts.tear(t, s) may return the share { from, to } of the thickness that is left, counted from the under side. The
  // tendon is laid over the bones whole and the tear is then taken out of it, so that what is left stays where it was
  // and a tear stays open however the arm is held. `whole` is the tendon before that.
  const rawOf = new WeakMap(), rawAt = (b, T) => { let m = rawOf.get(T); if (!m) rawOf.set(T, m = new Map()); if (!m.has(b)) m.set(b, laid(b, T)); return m.get(b); };
  function draw(b, T, opts = {}) {
    const { out: at, clearOf, pressed, L } = opts.shape || b.id === 'bursa' ? laid(b, T, opts) : rawAt(b, T), out = at.slice(), N = b.rest.length, M = 2 * K;
    // where it would share space with the muscle beside it, each gives way by half (see beside)
    const by = b.id === 'bursa' ? null : beside(T).get(b);
    if (by) for (const [i, d] of by) { const q = clearOf([out[3 * i] + d[0], out[3 * i + 1] + d[1], out[3 * i + 2] + d[2]], i, false); out[3 * i] = q[0]; out[3 * i + 1] = q[1]; out[3 * i + 2] = q[2]; }
    const whole = out; let pos = out;
    if (opts.tear) {
      pos = out.slice();
      for (let i = 0; i < N; i++) {
        const c = b.at[i]; if (c.cap !== undefined) continue;
        const r = opts.tear(b.t[i], c.s); if (!r) continue;
        const o = i - (i % M) + M - 1 - (i % M), lo = c.top ? o : i, hi = c.top ? i : o, f = c.top ? r.to : r.from;   // (the corners under and over this place)
        for (let x = 0; x < 3; x++) pos[3 * i + x] = whole[3 * lo + x] + f * (whole[3 * hi + x] - whole[3 * lo + x]);
      }
    }
    return { pos, whole, length: L, rest: b.L0, pressed };
  }
  // moves of a mesh's corners (S slices of 2 K, then the caps), each shared some of the way with the corners round it, `passes` times
  function evened(move, S, passes) {
    const M = 2 * K, n = 3 * S * M; let h = new Float64Array(n), g = new Float64Array(n); for (let i = 0; i < S * M; i++) for (let x = 0; x < 3; x++) h[3 * i + x] = move[i][x];
    for (let pass = 0; pass < passes; pass++) {
      for (let r = 0, i = 0; r < S; r++) { const up = r > 0 ? -3 * M : 0, dn = r < S - 1 ? 3 * M : 0; for (let j = 0; j < M; j++) { const l = j ? -3 : 3 * (M - 1), q = j < M - 1 ? 3 : -3 * (M - 1); for (let x = 0; x < 3; x++, i++) g[i] = (4 * h[i] + 2 * h[i + up] + 2 * h[i + dn] + h[i + l] + h[i + q]) / 10; } }
      const o = h; h = g; g = o;
    }
    return move.map((v, i) => (i < S * M ? [h[3 * i], h[3 * i + 1], h[3 * i + 2]] : v));
  }
  // the mesh carried by its slices and laid over the bones
  function laid(b, T, opts = {}) {
    const H = T.humerus, ball = apply(H, HC), into = Object.keys(SOL).map((k) => [k, SOL[k], T[k], invT(T[k])]);
    const tie = b.id === 'bursa' ? null : tied(b, T), fr = tie ? tie.fr : frames(b, T), N = b.rest.length, M = 2 * K, S = b.S;
    const L = (b.id === 'bursa' ? 1 : length(b, T)) * b.L0;
    const out = new Float32Array(N * 3), pressed = new Float32Array(N), sliceOf = (c) => (c.cap !== undefined ? c.cap : c.i);
    // the middle of each slice in each bone's own frame, and how far it is from that bone (below 0: inside it)
    const mids = into.map(([, f, , Ik]) => fr.map((s) => { const m = apply(Ik, s.c); return { m, d: -f.signed(...m) }; }));
    // where the slices carry a corner, before any bone is in its way
    const carried = b.rest.map((p0, i) => {
      const c = b.at[i], t = b.t[i]; let p = p0;
      if (c.cap === undefined) {
        const s = b.sl[c.i], sh = opts.shape ? opts.shape(t, c.s) : null;
        p = V.add(s.c, V.add(V.mul(s.U, c.u), V.mul(s.W, c.mid + (c.top ? c.h : -c.h) * (sh?.thick ?? 1))));
      }
      const si = sliceOf(c), s = b.sl[si], f = fr[si];
      let q = V.add(f.c, flat(f, mv(f.R, V.mul(V.sub(p, s.c), f.k))));
      if (tie) {                                                   // its edges go with its neighbors' (see TIES)
        const e = tie.sq[si], a = c.cap !== undefined ? 0.5 : clamp((c.s - 0.01) / 0.98);
        q = V.add(q, V.add(V.mul(e.lo, 1 - a), V.mul(e.hi, a)));
        // thicker or thinner from its under side, which stays on what it lies on
        if (c.cap === undefined && c.top) q = V.add(q, mv(f.R, V.mul(s.W, (Math.min(e.lam, THICK / f.k) - 1) * f.k * 2 * c.h)));
      }
      return q;
    });
    // a corner kept out of the ball and the bones
    const clearOf = (q, i, press) => {
      const si = sliceOf(b.at[i]);
      // wrapped over the ball: never closer to its middle than at rest
      const d = V.sub(q, ball), l = V.len(d); if (l < b.wrap) q = V.add(ball, V.mul(d, b.wrap / l));
      // (more than once: one push can lead into another bone, and from deep in a bone one push may not reach its surface)
      for (let pass = 0, moved = true; pass < 4 && moved; pass++) { moved = false; for (let n = 0; n < into.length; n++) {
        const [kk, f, Tk, Ik] = into[n]; let loc = apply(Ik, q); const { m, d: far } = mids[n][si], air = -f.signed(...loc);
        // (most corners are far from the bone, and so is the way to them from the middle of their slice: nothing to do)
        if (air > 2 * f.h && (far < 0 || b.behind[kk][i] > 1e8 || 0.85 * (far + air) > V.len(V.sub(loc, m)))) continue;
        const base = b.restDeep[kk][i]; let dp = f.depth(loc) - (base > 0 ? base + 0.5 : 0);
        // (never on the far side of a bone: the bone must not come between a corner and the middle of its slice, unless it does at rest.
        // Such a corner goes back toward the place where the way from the middle first meets the bone: a little of the way where that way only
        // grazes the bone, and all of it where it goes well in, so that a corner does not jump as an edge of the bone comes into its way)
        const lo = Math.max(GRAZE, b.behind[kk][i] + 0.3), see = lo > 1e8 ? 0 : sstep(0, SEE, far), back = (x) => { if (see <= 0 || 0.85 * far >= V.len(V.sub(x, m))) return x; const g = graze(f, m, x), w = g ? see * sstep(lo, lo + SEE, g.deep) : 0; return w > 0 ? V.add(x, V.mul(V.sub(g.at, x), w)) : x; };
        if (pass === 0) { const by = back(loc); if (by !== loc) { q = apply(Tk, by); moved = true; } if (dp <= 0) continue; if (by !== loc) { loc = by; dp = f.depth(loc) - (base > 0 ? base + 0.5 : 0); } }
        if (dp <= 0) continue;
        { const o = f.out(loc); if (o) { q = apply(Tk, back(V.add(loc, V.mul(o, dp + Math.min(0.4, dp))))); moved = true; } }
        if (press && kk === 'scapula' && loc[1] > ROOF && pass < 2) pressed[i] = Math.max(pressed[i], dp);   // how far the acromion had to push this corner
      } }
      return q;
    };
    // How far each corner has to move. The under side comes first: where a bone holds it up, the top face over it goes
    // up by as much, so that a tendon lying over the ball is not drawn thin.
    const move = new Array(N); let most = 0;
    for (const top of [false, true]) for (let i = 0; i < N; i++) {
      const c = b.at[i]; if (!!c.top !== top) continue;
      const up = top ? move[i - (i % M) + M - 1 - (i % M)] : null;
      move[i] = V.sub(clearOf(up ? V.add(carried[i], up) : carried[i], i, true), carried[i]); most = Math.max(most, V.len(move[i]));
    }
    // A tendon is one piece: the corners round one that has moved go some of the way with it, and then none of them may
    // be in a bone.
    const mv1 = most > 0.05 ? evened(move, S, EVEN) : move;
    for (let i = 0; i < N; i++) { let q = V.add(carried[i], mv1[i]); if (most > 0.05) q = clearOf(q, i, false); out[3 * i] = q[0]; out[3 * i + 1] = q[1]; out[3 * i + 2] = q[2]; }
    // Where bones hold a belly narrow, it narrows toward them: its width changes along it by no more than TAPER mm for a millimeter of its
    // length (or than at rest), and does not end in a shoulder.
    if (most > 0.05 && b.cuff) {
      const now = (k) => [out[3 * k], out[3 * k + 1], out[3 * k + 2]], side = (i, j) => V.mul(V.add(now(i * M + j), now(i * M + M - 1 - j)), 0.5);
      const e = fr.map((_, i) => V.sub(side(i, K - 1), side(i, 0))), w = e.map((x) => V.len(x)), t = w.slice(), step = (i, j) => V.len(V.sub(fr[i].c, fr[j].c)), w0 = b.sl.map((q) => q.hi - q.lo);
      for (const dir of [1, -1]) for (let n = 1; n < S; n++) { const i = dir > 0 ? n : S - 1 - n, j = i - dir; t[i] = Math.min(t[i], t[j] + Math.max(TAPER * step(i, j), (w0[i] - w0[j]) * 1.2)); }
      for (let i = 0; i < S; i++) {
        const f = t[i] / Math.max(w[i], 1e-3) - 1; if (f > -0.01) continue; const u = V.norm(e[i]), m = V.mul(V.add(side(i, 0), side(i, K - 1)), 0.5);
        for (let j = 0; j < M; j++) { const k = i * M + j, q = now(k), z = clearOf(V.add(q, V.mul(u, f * V.dot(V.sub(q, m), u))), k, false); out[3 * k] = z[0]; out[3 * k + 1] = z[1]; out[3 * k + 2] = z[2]; }
      }
    }
    // A belly squeezed between bones bulges: where the bones have made a slice narrower than it was carried here, its top face stands out by as
    // much as gives the slice its area back, up to THICK. (The supraspinatus has the acromion over it, and is pressed thin instead.)
    if (most > 0.05 && b.cuff && b.id !== 'supra') {
      const area = (at, i) => { let n = [0, 0, 0]; const c = fr[i].c; for (let j = 0; j < M; j++) n = V.add(n, V.cross(V.sub(at(i * M + j), c), V.sub(at(i * M + (j + 1) % M), c))); return V.len(n) / 2; };
      const now = (i) => [out[3 * i], out[3 * i + 1], out[3 * i + 2]]; let g = fr.map((_, i) => clamp(area((k) => carried[k], i) / Math.max(area(now, i), 1e-3), 1, 3));
      for (let pass = 0; pass < 2; pass++) g = g.map((x, i) => (g[Math.max(0, i - 1)] + 2 * x + g[Math.min(S - 1, i + 1)]) / 4);
      for (let i = 0; i < S; i++) {
        const more = Math.min(g[i], THICK / (fr[i].k * (tie ? Math.min(tie.sq[i].lam, THICK / fr[i].k) : 1))) - 1; if (more < 0.02) continue;
        for (let j = 0; j < K; j++) { const k = i * M + j, q = clearOf(V.add(now(k), mv(fr[i].R, V.mul(b.sl[i].W, more * fr[i].k * 2 * b.at[k].h))), k, false); out[3 * k] = q[0]; out[3 * k + 1] = q[1]; out[3 * k + 2] = q[2]; }
      }
    }
    // One slice pushed aside by a bone and the next one not would leave a kink: where the middle line as it is drawn bends more than KINK,
    // the slice goes some of the way to the middle of the two beside it.
    if (most > 0.05 && b.cuff) for (let pass = 0; pass < 3; pass++) {
      const c = fr.map((_, i) => { let v = [0, 0, 0]; for (let j = 0; j < M; j++) { const k = 3 * (i * M + j); v = V.add(v, [out[k], out[k + 1], out[k + 2]]); } return V.mul(v, 1 / M); }); let any = false;
      for (let i = 2; i < S - 2; i++) {
        const w = 0.6 * sstep(KINK, 2 * KINK, bendAt(c, i)); if (w <= 0) continue; any = true; const d = V.mul(V.sub(V.mul(V.add(c[i - 1], c[i + 1]), 0.5), c[i]), w);
        for (let j = 0; j < M; j++) { const k = i * M + j, q = clearOf([out[3 * k] + d[0], out[3 * k + 1] + d[1], out[3 * k + 2] + d[2]], k, false); out[3 * k] = q[0]; out[3 * k + 1] = q[1]; out[3 * k + 2] = q[2]; }
      }
      if (!any) break;
    }
    return { out, clearOf, pressed, L };
  }
  // ---- muscles side by side ----
  // Two muscles do not share space. The supraspinatus, the infraspinatus and the teres minor lie side by side, and their tendons meet on the
  // top of the arm bone. Where a corner of one is inside the other (deeper than in the scans), the two surfaces go toward each other until
  // they meet: each corner goes half its depth by the nearest way out. beside(T) gives how far each corner moves.
  const PAIRS = [['supra', 'infra'], ['infra', 'tminor']], M2 = 2 * K;
  // the slices of a posed mesh, each as an outline in its own plane
  function outlines(b, at) {
    const S = b.S, c = [], o = []; for (let i = 0; i < S; i++) { const m = [0, 0, 0]; for (let j = 0; j < M2; j++) for (let x = 0; x < 3; x++) m[x] += at[3 * (i * M2 + j) + x] / M2; c.push(m); }
    for (let i = 0; i < S; i++) {
      const P = (j) => { const k = 3 * (i * M2 + j); return [at[k], at[k + 1], at[k + 2]]; }, t = V.norm(V.sub(c[Math.min(S - 1, i + 1)], c[Math.max(0, i - 1)])), e = V.sub(P(K - 1), P(0)), u = V.norm(V.sub(e, V.mul(t, V.dot(e, t)))), v = V.cross(t, u), xy = new Float64Array(2 * M2); let r = 0;
      for (let j = 0; j < M2; j++) { const d = V.sub(P(j), c[i]), l = V.dot(d, d); if (l > r) r = l; xy[2 * j] = V.dot(d, u); xy[2 * j + 1] = V.dot(d, v); }
      o.push({ c: c[i], t, u, v, xy, r: Math.sqrt(r), gap: 0.6 * V.len(V.sub(c[Math.min(S - 1, i + 1)], c[Math.max(0, i - 1)])) / (i > 0 && i < S - 1 ? 2 : 1) });
    }
    o.near = []; for (let i = 0; i < S; i += 6) { const ss = o.slice(i, i + 6), m = V.mean(ss.map((s) => s.c)); o.near.push({ m, r: Math.max(...ss.map((s) => V.len(V.sub(s.c, m)) + s.r)) ** 2, ss }); }
    return o;
  }
  // how deep a point is inside a posed mesh, and the nearest way out; null outside it
  function within(o, x, y, z, own = null) {
    let best = null; for (const n of o.near) { const A = x - n.m[0], B = y - n.m[1], C = z - n.m[2]; if (A * A + B * B + C * C > n.r) continue; for (const s of n.ss) {
      const a = x - s.c[0], b = y - s.c[1], c = z - s.c[2], l = a * a + b * b + c * c; if (l > s.r * s.r) continue;
      if (Math.abs(a * s.t[0] + b * s.t[1] + c * s.t[2]) > s.gap) continue;
      const p = a * s.u[0] + b * s.u[1] + c * s.u[2], q = a * s.v[0] + b * s.v[1] + c * s.v[2], P = s.xy; let ins = false, m = 1e9, X = 0, Y = 0;
      for (let i = 0, j = M2 - 1; i < M2; j = i++) {
        const xi = P[2 * i], yi = P[2 * i + 1], ex = P[2 * j] - xi, ey = P[2 * j + 1] - yi; if ((yi > q) !== (yi + ey > q) && p < ex * (q - yi) / ey + xi) ins = !ins;
        const L = ex * ex + ey * ey, f = L > 1e-9 ? clamp(((p - xi) * ex + (q - yi) * ey) / L) : 0, gx = xi + f * ex - p, gy = yi + f * ey - q, g = gx * gx + gy * gy; if (g < m) { m = g; X = gx; Y = gy; }
      }
      if (!ins) continue;
      // (it goes back toward its own muscle: where the nearest way out leads on across the other muscle, it takes the way toward the middle of its own slice)
      if (own) {
        const A = own[0] - x, B = own[1] - y, C = own[2] - z; let P1 = A * s.u[0] + B * s.u[1] + C * s.u[2], Q1 = A * s.v[0] + B * s.v[1] + C * s.v[2]; const L1 = Math.hypot(P1, Q1), g = Math.sqrt(m);
        if (L1 > 1e-6) { P1 /= L1; Q1 /= L1; const w = 1 - sstep(0.3, 0.9, (X * P1 + Y * Q1) / Math.max(g, 1e-6)) ;
          if (w > 0) { let far = 0; for (let i = 0, j = M2 - 1; i < M2; j = i++) { const xi = P[2 * i] - p, yi = P[2 * i + 1] - q, ex = P[2 * j] - p - xi, ey = P[2 * j + 1] - q - yi, D = P1 * ey - Q1 * ex; if (Math.abs(D) < 1e-9) continue; const t = (xi * ey - yi * ex) / D, r = (xi * Q1 - yi * P1) / D; if (t > 0 && r >= 0 && r <= 1 && (far === 0 || t < far)) far = t; }
            X += w * (P1 * far - X); Y += w * (Q1 * far - Y); m = X * X + Y * Y; } }
      }
      if (!best || m > best.m) best = { m, d: [X * s.u[0] + Y * s.v[0], X * s.u[1] + Y * s.v[1], X * s.u[2] + Y * s.v[2]] };
    } }
    return best && { deep: Math.sqrt(best.m), d: best.d };
  }
  let REST_IN = null; const besideOf = new WeakMap();
  function beside(T) {
    if (besideOf.has(T)) return besideOf.get(T);
    const who = CUFF.filter((b) => PAIRS.some((p) => p.includes(b.id))), get = (id) => who.find((b) => b.id === id), pairs = PAIRS.flatMap(([a, b]) => [[get(a), get(b)], [get(b), get(a)]]);
    if (!REST_IN) { const o = new Map(who.map((b) => [b, outlines(b, b.rest.flat())])); REST_IN = pairs.map(([a, b], n) => a.rest.map((q, i) => (i < a.S * M2 ? within(o.get(b), ...q, n > 1 ? o.get(a)[Math.floor(i / M2)].c : null)?.deep ?? 0 : 0))); }
    const raw = new Map(who.map((b) => [b, rawAt(b, T)])), at = new Map(who.map((b) => [b, raw.get(b).out])), sum = new Map(who.map((b) => [b, null]));
    for (let round = 0; round < 6; round++) {
      const o = new Map(who.map((b) => [b, outlines(b, at.get(b))])), go = new Map(who.map((b) => [b, null])); let any = false;
      pairs.forEach(([a, b], n) => {
        const A = at.get(a), ob = o.get(b);
        for (let i = 0; i < a.S * M2; i++) {
          const w = within(ob, A[3 * i], A[3 * i + 1], A[3 * i + 2], n > 1 ? o.get(a)[Math.floor(i / M2)].c : null); if (!w) continue; const deep = w.deep - REST_IN[n][i]; if (deep < 0.1) continue;
          let g = go.get(a); if (!g) go.set(a, g = Array.from({ length: a.S * M2 }, () => [0, 0, 0])); g[i] = V.add(g[i], V.mul(w.d, (0.5 * deep + 0.2) / w.deep)); any = true;
        }
      });
      if (!any) break;
      for (const b of who) {
        let g = go.get(b); if (!g) continue; const S = b.S, r = raw.get(b);
        // (the corners round one that gives way go some of the way with it)
        g = evened(g, S, 2);
        const sm = sum.get(b) ?? new Map(), A = at.get(b).slice(); g.forEach((v, i) => { if (V.len(v) < 0.02) return; const q = r.clearOf([A[3 * i] + v[0], A[3 * i + 1] + v[1], A[3 * i + 2] + v[2]], i, false); A[3 * i] = q[0]; A[3 * i + 1] = q[1]; A[3 * i + 2] = q[2]; sm.set(i, V.sub(q, [r.out[3 * i], r.out[3 * i + 1], r.out[3 * i + 2]])); });
        at.set(b, A); sum.set(b, sm);
      }
    }
    besideOf.set(T, sum); return sum;
  }
  // ---- the deltoid: one sheet of muscle (sheet.js) ----
  const DELT = ['deltP', 'deltM', 'deltA'].map((id) => built.find((b) => b.id === id)); let SHEET = null;
  // the arm bone's turn from the shoulder blade (or the collarbone, by the share c), taken up by the share w: a swing of
  // the bone's length, then a turn about it
  function shares(T) {
    const from = (O) => { const rel = mm(tr(O.R), T.humerus.R), k = mv(rel, DOWN), x = V.cross(DOWN, k), sax = V.len(x) > 1e-9 ? V.norm(x) : [1, 0, 0], th = Math.acos(clamp(V.dot(DOWN, k), -1, 1)), Tw = mm(tr(axisR(sax, th)), rel), ph = 2 * Math.atan2(V.dot(DOWN, [Tw[2][1] - Tw[1][2], Tw[0][2] - Tw[2][0], Tw[1][0] - Tw[0][1]]), 1 + Tw[0][0] + Tw[1][1] + Tw[2][2]); return (w) => mm(O.R, mm(axisR(sax, w * th), axisR(DOWN, w * ph))); };
    const a = from(T.scapula), b = from(T.clavicle);
    return (w, c) => (c <= 0 ? a(w) : c >= 1 ? b(w) : rotMix(a(w), b(w), c));
  }
  const boneOf = (T) => ({ ...Object.fromEntries(SHEET_ON.map((k) => [k, (p) => apply(T[k], p)])), share: shares(T) });
  // How far the under side of the sheet, h below x against the way out n, has to move out to lie on a bone: the way
  // down from x is followed until it meets the bone. Where the bone is met only at its side, the sheet rides up on it
  // no steeper than STEEP, so that it goes over an edge smoothly.
  const STEEP = 2;
  function onto(s, Ik, x, n, h) {
    const p = Ik ? apply(Ik, x) : x, d = Ik ? mv(Ik.R, n) : n; let q = 0, v = s.signed(p[0], p[1], p[2]), hit = v > 0 ? -v : null, deep = Math.max(0, v), last = v, q0 = 0;
    while (q < h) { q0 = q; last = v; q = Math.min(h, q + (hit === null ? Math.max(0.8, -0.85 * v) : 1.5)); v = s.signed(p[0] - d[0] * q, p[1] - d[1] * q, p[2] - d[2] * q); if (hit === null && v > 0) hit = q0 + (q - q0) * last / (last - v); if (v > deep) deep = v; if (hit !== null && STEEP * deep > h - hit) break; }
    return hit === null ? 0 : Math.min(h - hit, STEEP * deep);
  }
  // the same for a cuff muscle, for a point q of the under side
  function over(q, y, fy) {
    // (a ball round the whole muscle: most points are nowhere near it)
    const B = (fy.ball ||= (() => { const m = V.mean(fy.map((f) => f.c)); return { m, r: Math.max(...fy.map((f) => V.len(V.sub(f.c, m)))) }; })());
    if ((q[0] - B.m[0]) ** 2 + (q[1] - B.m[1]) ** 2 + (q[2] - B.m[2]) ** 2 > (B.r + 60) ** 2) return 0;
    let j0 = 0, d0 = 1e18; for (let j = 0; j < y.S; j++) { const c = fy[j].c, a = q[0] - c[0], b = q[1] - c[1], d = q[2] - c[2], e = a * a + b * b + d * d; if (e < d0) { d0 = e; j0 = j; } }
    const reach = (y.reach ||= y.sl.map((sl) => Math.hypot(Math.max(Math.abs(sl.lo), Math.abs(sl.hi)), Math.max(...sl.top.map(Math.abs), ...sl.bot.map(Math.abs)) + LOW, 6))); let deep = 0;
    for (let j = Math.max(0, j0 - 1); j <= Math.min(y.S - 1, j0 + 1); j++) {
      if (d0 > (reach[j] * Math.max(1, fy[j].k)) ** 2) continue;
      const sl = y.sl[j], f = fy[j], loc = V.mul(mv(tr(f.R), V.sub(q, f.c)), 1 / f.k), a = V.dot(loc, sl.U), v = V.dot(loc, sl.W), n = Math.abs(V.dot(loc, V.cross(sl.U, sl.W))), side = Math.min(a - sl.lo, sl.hi - a);
      if (n > 6 || side <= 0) continue;
      const x = clamp((a - sl.lo) / (sl.hi - sl.lo)) * (K - 1), k = Math.min(K - 2, Math.floor(x)), g = x - k, top = sl.top[k] + (sl.top[k + 1] - sl.top[k]) * g, bot = sl.bot[k] + (sl.bot[k + 1] - sl.bot[k]) * g;
      deep = Math.max(deep, f.k * Math.min(top - v, STEEP * side, STEEP * (v - bot + LOW), STEEP * (top - bot)) * clamp((6 - n) / 3));
    }
    return deep;
  }
  // The way out of a bone for a corner k at the deltoid's root: the mean of its own way and its neighbors' on the same face (NEXT times as heavy
  // together as its own), each by how deep it is. A corner in the middle of a thin edge goes out on the side its neighbors go.
  const NEXT = 3;
  function wayOut(b, s, Ik, at, k, p, dp) {
    const own = s.out(p), M = 2 * K; if (!own || b.at[k].cap !== undefined) return own;
    let v = V.mul(own, dp), n = [0, 0, 0], w = 0; const i = Math.floor(k / M), j = k % M;
    for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const r = i + a, u = j + c; if (r < 0 || r >= b.S || u < 0 || u >= M || (u < K) !== (j < K)) continue; const q = 3 * (r * M + u), x = apply(Ik, [at[q], at[q + 1], at[q + 2]]), d = s.depth(x), o = d > 0 ? s.out(x) : null; if (o) { n = V.add(n, V.mul(o, d)); w++; } }
    if (w) v = V.add(v, V.mul(n, NEXT / w)); const l = V.len(v); return l > 1e-6 ? V.mul(v, 1 / l) : own;
  }
  const LOW = 8;          // (a point this far under a cuff muscle is no longer lifted over it)
  const ROOT = 8;         // the slices of a deltoid part that lie on the bone it starts from
  const sheetOf = new WeakMap(), SHEET_ON = ['humerus', 'scapula', 'clavicle'];
  function sheet(T) {
    if (sheetOf.has(T)) return sheetOf.get(T);
    SHEET ||= makeSheet({ P: DELT[0], M: DELT[1], A: DELT[2], HC });
    const bone = boneOf(T), into = SHEET_ON.map((k) => [SOL[k], T[k], invT(T[k])]), cuff = CUFF.map((y) => [y, frames(y, T)]);
    // What is under a point of the sheet: how far it has to move out for its under side to lie on the bones and the
    // cuff muscles. (What the scan already has inside a bone, or in a cuff muscle, may stay so.)
    const N = SHEET.NA * SHEET.NT, own = (SHEET.own ||= Array.from({ length: N }, () => null));
    const lift = (x, n, h, bones, cu) => { let e = 0; for (const [s, , Ik] of bones) e = Math.max(e, onto(s, Ik, x, n, h)); const q = [x[0] - n[0] * h, x[1] - n[1] * h, x[2] - n[2] * h]; for (const [y, fy] of cu) e = Math.max(e, over(q, y, fy)); return e; };
    const touch = (x, n, h, k) => {
      const F = SHEET.F0, d0 = own[k] ??= lift(SHEET.at(SHEET.X0, k), [F[9 * k + 3], F[9 * k + 4], F[9 * k + 5]], SHEET.under[k] + SHEET.SOFT, SHEET_ON.map((m) => [SOL[m]]), CUFF.map((y) => [y, REST(y)]));
      return lift(x, n, h, into, cuff) - d0;
    };
    const { g, pos } = SHEET.draw(bone, touch);
    // no corner is left in a bone it is not in at rest: it stops where the way to it from the middle of the sheet meets the bone
    // (twice: near an edge of the bone one step goes only part of the way)
    for (const b of DELT) { const P3 = pos.get(b.id).pos, M3 = pos.get(b.id).mid; for (let k = 0; k < b.rest.length; k++) for (let m = 0; m < 2 * into.length; m++) {
      const o = m % into.length; if (b.restDeep[SHEET_ON[o]][k] > 0) continue;
      const [s, , Ik] = into[o], p = apply(Ik, [P3[3 * k], P3[3 * k + 1], P3[3 * k + 2]]), dp = s.depth(p); if (dp <= 0) continue;
      const c = apply(Ik, [M3[3 * k], M3[3 * k + 1], M3[3 * k + 2]]);
      // (at the sheet's root its middle lies on the bone or in it: there the corner goes out by the nearest way)
      if ((b.at[k].i ?? 0) <= ROOT) { const o = wayOut(b, s, Ik, P3, k, p, dp); if (o) { const q = apply(into[m % into.length][1], V.add(p, V.mul(o, dp))); P3[3 * k] = q[0]; P3[3 * k + 1] = q[1]; P3[3 * k + 2] = q[2]; } continue; }
      let lo = 0, hi = 1; for (let n = 1; n < 12; n++) if (s.depth(V.add(c, V.mul(V.sub(p, c), n / 12))) > 0) { hi = n / 12; lo = hi - 1 / 12; break; }
      for (let n = 0; n < 5; n++) { const f = (lo + hi) / 2; if (s.depth(V.add(c, V.mul(V.sub(p, c), f))) > 0) hi = f; else lo = f; }
      const w = V.sub(c, p), l = V.len(w) || 1, q = apply(into[o][1], V.add(p, V.mul(w, Math.min(1 - lo, 3 * dp / l)))); P3[3 * k] = q[0]; P3[3 * k + 1] = q[1]; P3[3 * k + 2] = q[2];
    } }
    const out = { g, pos }; sheetOf.set(T, out); return out;
  }
  function muscle(b, T, opts = {}) {
    if (b.cuff === false && b.id !== 'bursa') return { pos: sheet(T).pos.get(b.id).pos, length: length(b, T) * b.L0, rest: b.L0, pressed: new Float32Array(b.rest.length) };
    return draw(b, T, opts);
  }

  // ---- one muscle pulling alone ----
  // The arm bone's turn at a pose, and back: a pose is a swing of the arm bone's length from hanging (elev, toward
  // plane) after a turn about its length (rot), as in pose().
  const orient = (P) => { const pl = rad(P.plane ?? 30), H = V.norm([-Math.cos(pl), 0, Math.sin(pl)]); return mm(axisR(V.norm(V.cross(DOWN, H)), rad(P.elev ?? 0)), axisR(DOWN, rad(P.rot ?? 0))); };
  function poseOf(R, prev) {
    const a1 = mv(R, DOWN), c = clamp(V.dot(a1, DOWN), -1, 1), elev = Math.acos(c) / rad(1);
    let plane = prev.plane ?? 30;
    // hanging straight down there is no direction of lift, and the last one is kept. (Only straight down: this once
    // began at half a degree, which is the size of the turns contract() tries, so that from the arm hanging a pull
    // could not tell lifting forward from lifting back, and every muscle began by only turning the arm.)
    if (elev > 1e-4) {
      const ap = V.norm(V.sub(a1, V.mul(DOWN, c))); plane = Math.atan2(ap[2], -ap[0]) / rad(1);
      for (let n = 0; n < 4; n++) { const pl = rad(plane), H = [-Math.cos(pl), 0, Math.sin(pl)], hp = V.norm(V.sub(H, V.mul(DOWN, V.dot(H, DOWN)))); plane -= Math.atan2(V.dot(DOWN, V.cross(hp, ap)), V.dot(hp, ap)) / rad(1); }
      while (plane - (prev.plane ?? 30) > 180) plane -= 360; while (plane - (prev.plane ?? 30) < -180) plane += 360;
    }
    const pl = rad(plane), H = V.norm([-Math.cos(pl), 0, Math.sin(pl)]), Tw = mm(tr(axisR(V.norm(V.cross(DOWN, H)), rad(elev))), R);
    const rot = Math.atan2(V.dot(DOWN, [Tw[2][1] - Tw[1][2], Tw[0][2] - Tw[2][0], Tw[1][0] - Tw[0][1]]), Tw[0][0] + Tw[1][1] + Tw[2][2] - 1) / rad(1);
    return { ...prev, elev, plane, rot };
  }
  // Where the elbow may not go: into the side of the body. Below the shoulder, and between the back of the shoulder
  // blade and the front of the breastbone, the elbow comes no nearer the body's middle than it is with the arm hanging
  // (it hangs against the side).
  const zMax = (m) => { let z = -1e9; for (let i = 2; i < m.pos.length; i += 3) z = Math.max(z, m.pos[i]); return z; };
  const zMin = (m) => { let z = 1e9; for (let i = 2; i < m.pos.length; i += 3) z = Math.min(z, m.pos[i]); return z; };
  const SIDE = { x: apply(pose({ elev: 0, plane: 30, rot: 0, quick: true, fit: { ir: 0, glide: ROTS.map(() => 0) } }).humerus, EL)[0], back: zMin(bones.scapula), front: zMax(bones.sternum), top: HC[1] - 30 };
  const besideBody = (e) => e[1] < SIDE.top && e[2] > SIDE.back && e[2] < SIDE.front;
  // The limits of a pull: lifted up to 150°, turned up to 60° in and 90° out (the reach of the page's sliders and
  // exercises), or further only where the pull starts.
  const LIMIT = { elev: 150, rotIn: -60, rotOut: 90 };
  // How the arm moves when one muscle pulls alone, from the pose P0: a degree at a time, the arm bone turns about
  // its ball the way that shortens the muscle fastest (the way the muscle's pull turns it), until it has turned deg
  // degrees, or the muscle can shorten no further (or barely). At a limit of the joint it goes on along the limit. The arm's
  // weight and the other muscles that steady it are left out. Returns the poses a degree apart, each with the muscle's length (share of rest).
  function contract(b, P0, deg = 40) {
    const quick = (P) => pose({ ...P, quick: true }), lenAt = (P) => length(b, quick(P)), d = rad(0.5), AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const lim = { elev: Math.max(LIMIT.elev, P0.elev ?? 0), lo: Math.min(LIMIT.rotIn, P0.rot ?? 0), hi: Math.max(LIMIT.rotOut, P0.rot ?? 0) };
    const elbowOf = (P) => apply(quick(P).humerus, EL), e0 = elbowOf(P0), xMax = Math.max(SIDE.x, besideBody(e0) ? e0[0] : -1e9);
    const intoBody = (e) => besideBody(e) && e[0] > xMax + 1e-6;
    let P = { ...P0, elev: P0.elev ?? 0, plane: P0.plane ?? 30, rot: P0.rot ?? 0 };
    const out = [{ ...P, len: lenAt(P) }];
    for (let k = 0; k < deg; k++) {
      const R = orient(P), g = AX.map((a) => (lenAt(poseOf(mm(axisR(a, d), R), P)) - lenAt(poseOf(mm(axisR(a, -d), R), P))) / (2 * d)), n = V.len(g);
      if (n < 1e-3) break;
      let w = V.mul(g, -1 / n), Q = poseOf(mm(axisR(w, rad(1)), R), P);
      const e = elbowOf(Q);
      if (intoBody(e)) {
        // slide along the side of the body: turn the arm out from the side by as much as the step would take the elbow
        // in (and 0.1 mm more). The elbow's way is found by trying the step, because the shoulder blade and collarbone
        // carry the whole arm with them as it lifts.
        const r = V.sub(elbowOf(P), apply(quick(P).humerus, HC)), nc = V.cross(r, [1, 0, 0]);
        let ok = false, wl = 1;
        for (let it = 0; it < 4 && !ok; it++) {
          w = V.sub(w, V.mul(nc, (elbowOf(Q)[0] - xMax + 0.1) / rad(1) / V.dot(nc, nc)));
          wl = V.len(w); if (wl < 1e-6) break;
          w = V.mul(w, 1 / wl); Q = poseOf(mm(axisR(w, rad(1)), R), P); ok = !intoBody(elbowOf(Q));
        }
        if (!ok || -V.dot(w, g) / n < 0.2) break;                 // no way along the side, or it barely shortens that way: it stops
      }
      let slow = 0;
      if (Q.elev > lim.elev || Q.rot < lim.lo || Q.rot > lim.hi) {
        // at a limit of the joint the arm goes on the way that is left to it, along the limit (the front of the
        // deltoid still lifts an arm that is turned in as far as it goes), unless that barely shortens the muscle
        Q = { ...Q, elev: Math.min(Q.elev, lim.elev), rot: clamp(Q.rot, lim.lo, lim.hi) };
        if (intoBody(elbowOf(Q))) break;
        slow = 0.2 * n * rad(1);
      }
      // it can shorten no further, or so little for the turn (under 3 mm of leverage) that it would not move the arm
      const len = lenAt(Q); if (len >= out.at(-1).len - Math.max(slow, 3 * rad(1) / b.L0)) break;
      P = Q; out.push({ ...P, len });
    }
    return out;
  }

  return { marks: mk, headR, NS, DOWN, pose, length, contract, orient, poseOf, LIMIT, bodyOf, gap, stored, glideAt, makeTable, PLANES, built, muscle, bursa, bursaOn, bones, SOL, invT, lineOf, lineMm, blade, ribPen, frames, room, sheet, boneOf, GIRDLE, get SHEET() { return SHEET; } };
}

export function arc(cs) { let L = 0; for (let i = 1; i < cs.length; i++) L += V.len(V.sub(cs[i], cs[i - 1])); return L; }
export function closest(p, a, b, c) {
  const ab = V.sub(b, a), ac = V.sub(c, a), ap = V.sub(p, a), d1 = V.dot(ab, ap), d2 = V.dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = V.sub(p, b), d3 = V.dot(ab, bp), d4 = V.dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return V.add(a, V.mul(ab, d1 / (d1 - d3)));
  const cp = V.sub(p, c), d5 = V.dot(ab, cp), d6 = V.dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return V.add(a, V.mul(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return V.add(b, V.mul(V.sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))));
  const den = 1 / (va + vb + vc); return V.add(a, V.add(V.mul(ab, vb * den), V.mul(ac, vc * den)));
}
