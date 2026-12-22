// Shoulder: checks of the model at many arm positions, with no browser. node tests/shoulder/model.mjs [count]
// (SHOW=1000 lists that many failures, not the first 40.)
// It samples arm positions at random (seeded, so a failure can be replayed with the same seed) and fails if:
//  - a muscle at rest is not exactly the muscle fitted to the scans;
//  - the shoulder blade or the arm enters the ribs, or the arm bone comes nearer the acromion than the model allows;
//  - a muscle point is pushed into a bone it was not in at rest (more than a few, by more than 1 mm);
//  - a muscle folds back on itself along its length, or its length leaves a believable range;
//  - the bursa is not on the tendon's outer side, or impingement lights anything with the arm at rest;
//  - a muscle lengthens or shortens the wrong way for a movement whose direction is textbook knowledge
//    (turning out shortens infraspinatus and teres minor and lengthens subscapularis; turning in the reverse;
//    lifting the arm out to the side shortens supraspinatus and the middle deltoid; taking it back shortens the back of
//    the deltoid; turning it out with the arm forward shortens infraspinatus);
//  - any of these fails at a pose that an exercise passes through, or where one muscle pulling alone takes the arm;
//  - one muscle pulling alone moves the arm another way than the sources say it does, or lengthens along its pull;
//  - one muscle pulling alone on a lifted arm drops it further than its measured leverage allows;
//  - a muscle's leverage points more than 20° away from the measured leverage, on average over the measured poses, or
//    is under 0.8 or over 1.35 times its size (Axford 2024, tests/shoulder/axford.mjs);
//  - a muscle's length changes by more than 1.5 mm for one degree of the arm (no real muscle has that much leverage);
//  - the subscapularis's middle line passes more than 3 mm inside the shoulder blade;
//  - slices of a muscle lean over (a face turned more than LEAN.deg further from square to the muscle's middle line
//    than it is at rest) in more than LEAN.share of the muscles and poses tried, or a muscle's drawn volume leaves
//    VOL.hard of its volume at rest anywhere, or VOL.soft in more than VOL.share of them (the deltoid is one sheet, and
//    its slices are only where the scan was cut: for it, only the volume counts, and it keeps to VOL.delt);
//  - too many corners of one muscle are inside another (PARTS), at the poses where the parts of the deltoid once crossed;
//  - a gap opens between two parts of the deltoid: a slice of one stands more than PARTS.gap mm further from the
//    surface of the part beside it than at rest (the deltoid is one sheet);
//  - the deltoid's ends leave their bones: a corner at its end on the arm bone moves more than ENDS mm on that bone, or
//    the middle of one of its parts at the origin moves more than ENDS mm on the shoulder blade or the collarbone;
//  - the deltoid jumps: a corner moves more than STEP mm for one degree of the arm, along any slider or exercise (ROOT
//    for its under side where it lies against the bone it starts from, out of sight);
//  - a bone lies between a corner of a cuff muscle and the middle of its slice, where none does at rest;
//  - the deltoid's fibers as drawn are far longer or shorter than the model's length for that part;
//  - the healthy supraspinatus tendon is drawn thinner than THIN of its thickness under the acromion, with the arm
//    in the plane of the shoulder blade and turned 0° or 30° out;
//  - the bursa has a fold (a bend over BURSA.bend along it) or a corner deeper than BURSA.deep in bone, at those turns,
//    and turned 60° in or out up to a lift of 90°;
//    (These limits are what the model reaches, not what a shoulder does. Slices still lean, and parts still overlap a little, in some poses.)
//  - the gap goes under what the model allows while the front or the middle of the deltoid pulls alone and the ball
//    rides up (as main.js poses it);
//  - a muscle that an exercise's words say does the work is not shorter half way through it than at its start;
//  - the arm bone's middle line comes nearer the ribs than RIB_FAR in an exercise (the bone is inside the arm);
//  - the sleeper stretch does not start with the forearm across the chest;
//  - a partial tear drawn from below closes up at some lift;
//  - a rib, its cartilage or a disk of the spine is not joined to the bones beside it;
//  - over the reach of the page's Lift and Turn sliders (CUFF), the infraspinatus or the teres minor passes over the acromion and not under it, two
//    cuff muscles that lie side by side share space, one folds back on itself or is inside bone, or a corner of one jumps from one half degree
//    to the next;
//  - the collarbone or the shoulder blade starts or stops with a jerk as the arm lifts, or the note on the page gives
//    other angles for them than the model uses.
import { model, bones } from './load.mjs';
import { solid } from '../../js/shoulder/solid.js';
import { CLEAR, ROTS, TEAR, TORN as TEARS, closest } from '../../js/shoulder/model.js';
import { V, K, binU, fineBand } from '../../js/shoulder/geom.js';
import { EX_POSE } from '../../js/shoulder/exercises.js';
import { EXERCISES, MODEL_NOTE } from '../../js/shoulder/facts.js';
import { measured, inRange, DIAM } from './axford.mjs';
import { leverage, asVector } from './isb.mjs';

const N = +(process.argv[2] || 120), SEED = +(process.env.SEED || 7);
let seed = SEED; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const fails = []; const fail = (what, P) => { fails.push(`${what}  at ${JSON.stringify(P)}`); };
const pts = (f) => Array.from({ length: f.length / 3 }, (_, i) => [f[3 * i], f[3 * i + 1], f[3 * i + 2]]);
const HC = model.marks.HC, DELT = ['deltA', 'deltM', 'deltP'];
// the limits of the shape checks (9 to 14 below)
const LEAN = { deg: 25, share: 0.025 }, VOL = { hard: [0.72, 1.12], soft: [0.88, 1.14], share: 0.02, delt: [0.92, 1.04] }, PARTS = { share: 0.12, deep: 2, gap: 4 }, ENDS = 3, STEP = 4, ROOT = 6, FAR = { supra: 8, rest: 20 }, THIN = 0.75, TORN = 0.3, BURSA = { bend: 110, deep: 1.5 }, RIB_FAR = 37;
const deg = (c) => Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
const ringOf = (p, i) => p.slice(i * 32, i * 32 + 32);
// the way a slice faces: the normal of its outline
const facing = (r) => { const m = V.mean(r); let A = [0, 0, 0]; for (let j = 0; j < r.length; j++) A = V.add(A, V.cross(V.sub(r[j], m), V.sub(r[(j + 1) % r.length], m))); return V.norm(A); };
// how far each slice's face is turned from square to the middle line, in degrees
const leans = (b, p) => { const c = b.sl.map((_, i) => V.mean(ringOf(p, i))); return c.map((_, i) => (i < 1 || i > c.length - 2 ? 0 : deg(Math.abs(V.dot(facing(ringOf(p, i)), V.norm(V.sub(c[i + 1], c[i - 1]))))))); };
const volumeOf = (p, idx) => { let v = 0; for (let i = 0; i < idx.length; i += 3) v += V.dot(p[idx[i]], V.cross(p[idx[i + 1]], p[idx[i + 2]])) / 6; return Math.abs(v); };
const AT_REST = {};

// 1. at rest, every muscle is its fitted shape
{
  const T = model.pose({ elev: 0, plane: 30, rot: 0, elbow: 0 });
  for (const b of model.built) {
    const p = pts(model.muscle(b, T).pos); let worst = 0;
    p.forEach((q, i) => { worst = Math.max(worst, V.len(V.sub(q, b.rest[i]))); });
    if (worst > 1e-3) fail(`${b.id} at rest is ${worst.toFixed(3)} mm from its fitted shape`, { elev: 0 });
    AT_REST[b.id] = { lean: leans(b, p), vol: volumeOf(p, b.mesh.idx), p };
  }
}

// 1b. the chest hangs together: each rib meets its vertebra and its cartilage, each cartilage the breastbone, and each
// disk the vertebrae above and below it (they were once ribs with nothing behind them)
{
  const near = (a, b) => { const p = bones[a].pos, q = bones[b].pos; let m = 1e9; for (let i = 0; i < p.length; i += 6) for (let j = 0; j < q.length; j += 6) m = Math.min(m, (p[i] - q[j]) ** 2 + (p[i + 1] - q[j + 1]) ** 2 + (p[i + 2] - q[j + 2]) ** 2); return Math.sqrt(m); };
  const joints = []; for (let i = 1; i <= 7; i++) joints.push([`rib${i}`, `t${i}`], [`rib${i}`, `cart${i}`], [`cart${i}`, i === 1 ? 'manubrium' : 'sternum']); for (let i = 1; i <= 6; i++) joints.push([`disk${i}`, `t${i}`], [`disk${i}`, `t${i + 1}`]);
  for (const [a, b] of joints) { const d = near(a, b); if (d > 1) fail(`${a} is ${d.toFixed(1)} mm from ${b}`, {}); }
}
// 1c. the collarbone and the shoulder blade move evenly with the lift (a stored fit once swung them 3° and back)
{
  const turnOf = (A, B) => { let t = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) t += A[i][j] * B[i][j]; return deg((t - 1) / 2); };
  for (const k of ['clavicle', 'scapula']) { const Rs = Array.from({ length: 151 }, (_, elev) => model.pose({ elev, plane: 30, rot: 0 })[k].R), step = Rs.slice(1).map((R, i) => turnOf(R, Rs[i])); const mean = turnOf(Rs[150], Rs[0]) / 150;
    step.forEach((s, i) => { if (s > 2 * mean + 0.05) fail(`the ${k} turns ${s.toFixed(2)}° for one degree of lift, ${mean.toFixed(2)}° on average`, { elev: i }); }); }
  for (const [k, v] of Object.entries(model.GIRDLE)) if (!MODEL_NOTE.includes(`${v}°`)) fail(`the note on the page does not give ${k} as ${v}°`, {});
}

// How many corners of a cuff muscle have a bone between them and the middle of their slice, where none is at rest. (The
// tendon was once pushed out on the far side of the coracoid, and lay across it: 33 corners at a lift of 135°, turned
// in 45°. The few that are left graze a bone's edge.)
function across(b, T, p, mids) {
  let far = 0;
  for (const k of Object.keys(model.SOL)) { const f = model.SOL[k], inv = model.invT(T[k]), mid = mids.map((o) => applyT(inv, o)); p.forEach((q, i) => {
    const m = mid[b.at[i].cap ?? b.at[i].i]; if (b.behind[k][i] > 1 || f.depth(m) > 0) return;
    const e = applyT(inv, q), n = Math.ceil(V.len(V.sub(e, m))); for (let u = 1; u < n; u++) if (f.depth(V.add(m, V.mul(V.sub(e, m), u / n))) > 1.6) { far++; break; }
  }); }
  return far;
}

// 2. random arm positions
const centers = (b, pos) => b.sl.map((_, i) => { let m = [0, 0, 0]; for (let j = 0; j < 32; j++) m = V.add(m, [pos[3 * (i * 32 + j)], pos[3 * (i * 32 + j) + 1], pos[3 * (i * 32 + j) + 2]]); return V.mul(m, 1 / 32); });
let worstNew = {}, lens = {}; const worstLean = {}, vols = {}, tally = { n: 0, lean: 0, vol: 0 };
const poses = [];
for (let n = 0; n < N; n++) {
  // the planes worked out (0, 30, 90), and every fourth position a plane between them or a little past 90 (the pendulum)
  poses.push({ elev: Math.round(rnd() * 150), plane: n % 4 === 3 ? Math.round(rnd() * 102) : [0, 30, 90][Math.floor(rnd() * 3)], rot: Math.round(ROTS[0] + rnd() * (ROTS.at(-1) - ROTS[0])), elbow: 90 });
}
// and every exercise through its round, which reaches planes the random ones do not (back, and across the body)
for (const [ex, f] of Object.entries(EX_POSE)) for (let k = 0; k < 24; k++) poses.push({ ex, ...f(k / 24) });
// and where one muscle pulling alone takes the arm (model.contract), from a spread of starting poses
const STARTS = [{ elev: 0, plane: 30, rot: 0 }, { elev: 0, plane: 30, rot: -60 }, { elev: 0, plane: 30, rot: 60 }, { elev: 90, plane: 30, rot: 0 }, { elev: 150, plane: 30, rot: 0 }, { elev: 120, plane: 30, rot: 0 },
  ...Object.entries(EX_POSE).map(([ex, f]) => ({ ex, ...f(0.5) }))];
const pulls = [];
for (const S of STARTS) for (const b of model.built) {
  const path = model.contract(b, { elbow: 90, ...S }); pulls.push({ b, S, path });
  for (const k of [Math.floor((path.length - 1) / 2), path.length - 1]) if (k > 0) poses.push({ pull: b.id, ...path[k], len: undefined });
}
// the chest's bones, and every tenth point of the arm's, for checking that the arm stays out of the chest
const CHEST = ['rib1', 'rib2', 'rib3', 'rib4', 'rib5', 'rib6', 'rib7', 'manubrium', 'sternum'].map((r) => solid(bones[r], 1));
const every = (b) => { const p = bones[b].pos, o = []; for (let i = 0; i < p.length; i += 30) o.push([p[i], p[i + 1], p[i + 2]]); return o; };
const ARM = { humerus: every('humerus'), forearm: [...every('radius'), ...every('ulna')] };
const seen = new Set();           // (two exercises can pass through one pose)
for (const P of poses) {
  const key = [P.elev, P.plane, P.rot, P.elbow].map((x) => (x ?? 0).toFixed(3)).join(); if (seen.has(key)) continue; seen.add(key);
  const T = model.pose(P);
  const inChest = Object.entries(ARM).reduce((n, [k, ps]) => n + ps.filter((q) => CHEST.some((c) => c.depth(applyT(T[k], q)) > 1)).length, 0);
  if (inChest) fail(`the arm is in the chest (${inChest} points)`, P);
  if (model.ribPen({ scapula: T.scapula, clavicle: T.clavicle }) > 0) fail('the shoulder blade is in the ribs', P);
  const g = model.gap(T).mm; if (g < CLEAR - 0.05) fail(`gap ${g.toFixed(2)} mm, under ${CLEAR}`, P);
  for (const b of model.built) {
    const m = model.muscle(b, T), p = pts(m.pos);
    if (p.some((q) => q.some((x) => !Number.isFinite(x)))) { fail(`${b.id} has a corner that is not a number`, P); continue; }
    const r = m.length / m.rest; (lens[b.id] ||= []).push(r);
    if (r < 0.6 || r > 1.6) fail(`${b.id} length ${r.toFixed(2)} of rest`, P);
    // folds: the line through the slices' middles never turns back on itself (the last slice lies on the arm bone)
    const c = centers(b, m.pos);
    for (let i = 2; i < c.length - 1; i++) { const a = V.sub(c[i - 1], c[i - 2]), d = V.sub(c[i], c[i - 1]); if (V.len(a) > 0.3 && V.len(d) > 0.3 && V.dot(V.norm(a), V.norm(d)) < -0.2) { fail(`${b.id} folds back at slice ${i}`, P); break; } }
    // new points inside bone
    let deep = 0;
    for (const k of Object.keys(model.SOL)) { const f = model.SOL[k], inv = model.invT(T[k]); p.forEach((q, i) => { if (!b.restIn[k][i] && f.depth(applyT(inv, q)) > 1) deep++; }); }
    // no bone between a corner of a cuff muscle and the middle of its slice
    if (b.cuff) { const far = across(b, T, p, c); if (far > (b.id === 'supra' ? FAR.supra : FAR.rest)) fail(`${b.id}: ${far} of its corners have a bone between them and the middle of their slice`, P); }
    worstNew[b.id] = Math.max(worstNew[b.id] || 0, deep / p.length);
    if (deep / p.length > 0.02) fail(`${b.id}: ${(100 * deep / p.length).toFixed(1)}% of its corners are more than 1 mm inside a bone they were not in at rest`, P);
    // 9. slices stay square to the muscle's line, and the muscle keeps its volume
    const ln = leans(b, p), over = Math.max(...ln.map((x, i) => x - AT_REST[b.id].lean[i])), vr = volumeOf(p, b.mesh.idx) / AT_REST[b.id].vol;
    if (DELT.includes(b.id)) { (vols[b.id] ||= []).push(vr); if (vr < VOL.delt[0] || vr > VOL.delt[1]) fail(`${b.id}: its drawn volume is ${vr.toFixed(2)} of its volume at rest`, P); continue; }
    worstLean[b.id] = Math.max(worstLean[b.id] || 0, over);
    tally.n++; if (over > LEAN.deg) tally.lean++;
    (vols[b.id] ||= []).push(vr);
    if (vr < VOL.soft[0] || vr > VOL.soft[1]) tally.vol++;
    if (vr < VOL.hard[0] || vr > VOL.hard[1]) fail(`${b.id}: its drawn volume is ${vr.toFixed(2)} of its volume at rest`, P);
  }
  // the bursa lies on the tendon as posed, whatever the condition: no corner of its underside more than 2 mm from the
  // tendon's top face (it once lifted off at a high lift, and a worn tendon came up through it)
  const su = model.built[0];
  for (const [cond, shape] of [['healthy', null], ['tendinopathy', (t) => (t > 0.72 ? { thick: 1.5 } : null)]]) {
    const tp = pts(model.muscle(su, T, shape ? { shape } : {}).pos), bu = model.bursa(0.8), tris = [];
    for (let i = Math.floor(0.6 * (su.S - 1)); i + 1 < su.S; i++) for (let j = 0; j + 1 < 16; j++) { const a = tp[i * 32 + j], b = tp[i * 32 + j + 1], c = tp[(i + 1) * 32 + j], d = tp[(i + 1) * 32 + j + 1]; tris.push([a, b, c], [b, d, c]); }
    // its underside within the tendon's width (past the edges it carries on beyond the tendon)
    const bp = pts(model.bursaOn(bu, tp.flat()).pos).filter((_, i) => bu.at[i].cap === undefined && !bu.at[i].top && bu.at[i].s > 0.1 && bu.at[i].s < 0.9);
    const off = Math.max(...bp.map((q) => Math.min(...tris.map(([a, b, c]) => V.len(V.sub(q, closest(q, a, b, c)))))));
    if (off > 2) fail(`the bursa (${cond}) is ${off.toFixed(1)} mm off the tendon`, P);
  }
}
if (tally.lean / tally.n > LEAN.share) fail(`in ${(100 * tally.lean / tally.n).toFixed(0)}% of the muscles and poses tried a slice leans more than ${LEAN.deg}° further than at rest (the limit is ${100 * LEAN.share}%)`, {});
if (tally.vol / tally.n > VOL.share) fail(`in ${(100 * tally.vol / tally.n).toFixed(1)}% of the muscles and poses tried the drawn volume is outside ${VOL.soft.join(' to ')} of rest (the limit is ${100 * VOL.share}%)`, {});
function applyT(T, p) { return V.add([V.dot(T.R[0], p), V.dot(T.R[1], p), V.dot(T.R[2], p)], T.t); }

// 3. the bursa lies on the tendon's outer side, and nothing is pressed at rest
{
  const T = model.pose({ elev: 0, plane: 30, rot: 0, elbow: 0 }), su = model.built[0], bu = model.bursa(0.8);
  const bp = pts(model.muscle(bu, T).pos), sp = pts(model.muscle(su, T).pos);
  const far = (ps) => ps.reduce((a, q) => a + V.len(V.sub(q, HC)), 0) / ps.length;
  const tendon = sp.filter((_, i) => su.t[i] > 0.62);
  if (far(bp) <= far(tendon)) fail('the bursa is not on the outer side of the tendon', { elev: 0 });
  const m = model.muscle(su, T); if (m.pressed.some((x) => x > 0)) fail('impingement lights the tendon with the arm at rest', { elev: 0 });
}

// 4. which way each muscle's length goes, against textbook directions
const len = (P) => Object.fromEntries(model.built.map((b) => { const m = model.muscle(b, model.pose({ elbow: 90, ...P })); return [b.id, m.length / m.rest]; }));
const rest = len({ elev: 0, plane: 30, rot: 0 }), out = len({ elev: 0, plane: 30, rot: 60 }), inn = len({ elev: 0, plane: 30, rot: -60 }), abd = len({ elev: 90, plane: 0, rot: 0 });
const back = len({ elev: 25, plane: -90, rot: 0, elbow: 0 }), fwd90 = len({ elev: 90, plane: 90, rot: 0, elbow: 0 }), side90 = len({ elev: 90, plane: 0, rot: 0, elbow: 0 });
const fwdIn = len({ elev: 90, plane: 90, rot: -80 }), fwdOut = len({ elev: 90, plane: 90, rot: 0 });
const want = [
  ['turning out shortens infraspinatus', out.infra < rest.infra], ['turning out shortens teres minor', out.tminor < rest.tminor], ['turning out lengthens subscapularis', out.subscap > rest.subscap],
  ['turning in lengthens infraspinatus', inn.infra > rest.infra], ['turning in lengthens teres minor', inn.tminor > rest.tminor], ['turning in shortens subscapularis', inn.subscap < rest.subscap],
  ['lifting out to the side shortens supraspinatus', abd.supra < rest.supra], ['lifting out to the side shortens the middle deltoid', abd.deltM < rest.deltM],
  // the movements the newer exercises add: the arm back, from forward to out to the side at shoulder height, and turning
  // out with the arm forward
  ['the arm back shortens the back of the deltoid', back.deltP < rest.deltP], ['the arm back lengthens the front of the deltoid', back.deltA > rest.deltA],
  ['forward to out at shoulder height shortens the back of the deltoid', side90.deltP < fwd90.deltP], ['forward to out at shoulder height lengthens the front of the deltoid', side90.deltA > fwd90.deltA],
  ['turning out with the arm forward shortens infraspinatus', fwdOut.infra < fwdIn.infra], ['turning out with the arm forward lengthens subscapularis', fwdOut.subscap > fwdIn.subscap],
];
// 5. one muscle pulling alone, from the arm hanging, moves it the way the sources say that muscle does; and along
// every pull the muscle only ever shortens
const end = Object.fromEntries(pulls.filter((p) => p.S === STARTS[0]).map((p) => [p.b.id, p.path.at(-1)]));
want.push(
  ['the supraspinatus lifts the arm out to the side', end.supra.elev > 20 && Math.abs(end.supra.plane) < 60],
  ['the infraspinatus turns the arm out', end.infra.rot > 20], ['the teres minor turns the arm out', end.tminor.rot > 20],
  ['the subscapularis turns the arm in', end.subscap.rot < -20],
  ['the front of the deltoid lifts the arm forward and turns it in', end.deltA.elev > 15 && end.deltA.plane > 45 && end.deltA.plane < 135 && end.deltA.rot < 0],
  ['the middle of the deltoid lifts the arm out to the side', end.deltM.elev > 20 && Math.abs(end.deltM.plane) < 30],
  ['the back of the deltoid takes the arm back and turns it out', end.deltP.elev > 10 && end.deltP.plane < -45 && end.deltP.rot > 0]);
// a muscle that lifts does so from its first degrees (every pull from hanging once began by only turning the arm:
// poseOf could not tell which way a lift of under half a degree went)
const early = Object.fromEntries(pulls.filter((p) => p.S === STARTS[0]).map((p) => [p.b.id, p.path[Math.min(5, p.path.length - 1)]]));
for (const id of ['supra', 'deltA', 'deltM', 'deltP']) want.push([`${id} moves the hanging arm away from the body within its first 5°`, early[id].elev > 3]);
// the front of the deltoid still lifts an arm that is turned in as far as it goes (the pull once stopped dead at a limit)
{ const e = pulls.find((p) => p.S === STARTS[1] && p.b.id === 'deltA').path.at(-1); want.push(['the front of the deltoid lifts an arm that is turned in 60°', e.elev > 15 && e.rot > -61]); }
// a muscle with nowhere to go does not creep (the subscapularis with the arm turned in as far as it goes)
{ const e = pulls.find((p) => p.S === STARTS[1] && p.b.id === 'subscap').path.at(-1); want.push(['the subscapularis leaves the arm within 3° of where it is with the arm turned in 60°', e.elev < 3 && Math.abs(e.rot + 60) < 1]); }
// the deltoid turns the arm about its length far less than the cuff does (Hik and Ackland 2019, pooled leverage:
// back of the deltoid 7 mm, infraspinatus 25 mm). Its slices once went round the arm with every turn, which made
// the back of it as strong a turner as the infraspinatus.
{ const mmOf = (id, P) => { const b = model.built.find((x) => x.id === id); return model.length(b, model.pose({ elbow: 90, plane: 30, elev: 0, ...P })) * b.L0; };
  const turn = (id) => Math.abs(mmOf(id, { rot: 20 }) - mmOf(id, { rot: -20 }));
  for (const id of ['deltA', 'deltM', 'deltP']) want.push([`turning the hanging arm changes the length of ${id} less than half as much as the infraspinatus's`, turn(id) < 0.5 * turn('infra')]); }
for (const { b, S, path } of pulls) {
  if (path.some((q, i) => i && q.len > path[i - 1].len + 1e-6)) fail(`${b.id} lengthens somewhere along its own pull`, S);
  if (S === STARTS[0] && path.length < 30) fail(`${b.id} pulls the arm only ${path.length - 1}° from hanging`, S);
}
// With the arm lifted, the infraspinatus, the teres minor and the back of the deltoid have little leverage for lowering
// it (Ackland 2008, Axford 2024): pulling alone, each mostly turns the arm or takes it back. They once dropped it
// 10° to 25°, because a muscle's bend followed the bone's turn and not a taut line.
for (const [S, least] of [[STARTS[3], { infra: 88, tminor: 80, deltP: 78 }], [STARTS[5], { infra: 115, tminor: 105, deltP: 102 }]]) for (const [id, lo] of Object.entries(least)) {
  const e = pulls.find((p) => p.S === S && p.b.id === id).path.at(-1); want.push([`${id} pulling alone from a lift of ${S.elev}° leaves the arm above ${lo}° (it ends at ${e.elev.toFixed(0)}°)`, e.elev >= lo]);
}
for (const [what, ok] of want) if (!ok) fail(what + ' (it does not)', {});

// 6. each muscle's leverage against the measured leverage (Axford 2024), over the poses that were measured: the same
// joint angles, the shoulder blade still, the measured figures scaled to this ball. Leverage has a direction (the axis
// the muscle turns the arm about) and a size; the direction is compared from 20° of elevation up, because below that
// the plane and the turn are nearly one angle.
const AXFORD = { supra: ['Supra'], infra: ['Infra'], tminor: ['TMinor'], subscap: ['SubSup', 'SubInf'], deltA: ['AntDelt'], deltM: ['LatDelt'], deltP: ['PostDelt'] };
const against = {};
for (const b of model.built) {
  const names = AXFORD[b.id]; if (!names) continue;
  let ang = 0, size = 0, n = 0;
  for (const E of [20, 30, 40, 50, 60]) for (const P of [-20, 0, 20, 40, 60]) for (const f of [0.15, 0.5, 0.85]) {
    const R = -0.5 * P - 50 + 60 * f; if (!inRange(E, P, R)) throw new Error('a pose outside the measured range');
    const m = measured(E, P, R), their = {}; for (const k of ['elev', 'plane', 'rot']) their[k] = (2 * model.headR / DIAM) * names.reduce((s, x) => s + m[k][x], 0) / names.length;
    const a = asVector(leverage(b, E, P, R), E, P), t = asVector(their, E, P);
    ang += Math.acos(Math.max(-1, Math.min(1, V.dot(a, t) / (V.len(a) * V.len(t))))) * 180 / Math.PI; size += V.len(a) / V.len(t); n++;
  }
  against[b.id] = { ang: ang / n, size: size / n };
  if (ang / n > 20) fail(`${b.id}: its leverage points ${(ang / n).toFixed(0)}° away from the measured leverage, on average`, {});
  if (size / n < 0.8 || size / n > 1.35) fail(`${b.id}: its leverage is ${(size / n).toFixed(2)} times the measured leverage, on average`, {});
}

// 7. no jumps: one degree of the arm never changes a muscle's length by more than 1.5 mm (that would be 86 mm of
// leverage, twice the ball's width). A taut line over a ball can flip to the ball's other side; this catches it.
const jump = {};
{
  const mmOf = (b, P) => model.lineMm(b, model.pose({ ...P, elbow: 90, quick: true }));
  for (let elev = 0; elev <= 149; elev += 10) for (let plane = -30; plane <= 100; plane += 10) for (let rot = -60; rot <= 89; rot += 10) for (const b of model.built) {
    if (b.id === 'bursa') continue;
    const P = { elev, plane, rot }, l0 = mmOf(b, P);
    for (const k of ['elev', 'plane', 'rot']) { const d = Math.abs(mmOf(b, { ...P, [k]: P[k] + 1 }) - l0); jump[b.id] = Math.max(jump[b.id] || 0, d); if (!(d <= 1.5)) fail(`${b.id} changes length by ${d.toFixed(1)} mm for one degree of ${k}`, P); }
  }
}

// 8. the subscapularis lies on the front of the shoulder blade, so its middle line must not pass through the blade
{
  const b = model.built.find((x) => x.id === 'subscap'), sol = model.SOL.scapula; let worst = 0;
  for (const elev of [0, 30, 60, 90, 120, 150]) for (const plane of [-30, 0, 30, 60, 90]) for (const rot of [-60, -30, 0, 30, 60, 90]) {
    const P = { elev, plane, rot, elbow: 90 }, T = model.pose({ ...P, quick: true }), inv = model.invT(T.scapula);
    const d = Math.max(...model.lineOf(b, T).map((p) => sol.depth(applyT(inv, p)))); worst = Math.max(worst, d);
    if (d > 3) fail(`the subscapularis's middle line is ${d.toFixed(1)} mm inside the shoulder blade`, P);
  }
  jump.subscapInBlade = worst;
}

// 10. parts that lie side by side do not share space: at the poses where the parts of the deltoid, and the
// infraspinatus and teres minor, once ran through each other, no more than PARTS.share of one part's corners are more
// than PARTS.deep mm inside another part
const shape = { torn: 9, parts: 0, partsAt: '', gap: 0, gapAt: '', thin: 9, bend: 0, deep: 0, pullGap: 9, rib: 1e9, ribAt: '' };
for (const [elev, plane, rot, elbow = 90] of [[60, 30, 0], [90, 30, 0], [90, 30, 60], [120, 30, 0], [150, 30, 0], [150, 30, 60], [25, -90, 0], [0, 30, 60], [90, 90, 0], [90, 0, 90], [35, 105, -90, 45], [90, 90, -90], [30, -90, 0, 0]]) {
  const P = { elev, plane, rot, elbow }, T = model.pose(P), at = model.built.map((b) => { const m = model.muscle(b, T); return { b, p: pts(m.pos), sol: solid({ pos: m.pos, idx: b.mesh.idx }, 1.5) }; });
  for (const x of at) for (const y of at) if (x !== y) {
    const n = x.p.filter((q) => y.sol.depth(q) > PARTS.deep).length / x.p.length;
    if (n > shape.parts) { shape.parts = n; shape.partsAt = `${x.b.id} in ${y.b.id} at lift ${elev}, plane ${plane}, turn ${rot}`; }
    if (n > PARTS.share) fail(`${(100 * n).toFixed(0)}% of the corners of ${x.b.id} are more than ${PARTS.deep} mm inside ${y.b.id}`, P);
  }
}
// 10b. the deltoid is one sheet: no gap opens between its parts. A slice's gap is 0 if a corner of it is inside the
// other part, and otherwise how far its nearest corner is from the other part's surface (its triangles), against rest,
// over the middle of the part (20% to 90% of its length: at the ends the parts are fixed to bone, apart).
{
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
  const triD = (p, a, b, c) => {                                    // from a point to a triangle (Ericson, Real-Time Collision Detection 5.1.5)
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return len(ap);
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return len(bp);
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(sub(ap, V.mul(ab, d1 / (d1 - d3))));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return len(cp);
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(sub(ap, V.mul(ac, d2 / (d2 - d6))));
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return len(sub(bp, V.mul(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)))));
    const den = 1 / (va + vb + vc); return len(sub(ap, V.add(V.mul(ab, vb * den), V.mul(ac, vc * den))));
  };
  const B = Object.fromEntries(model.built.map((b) => [b.id, b]));
  const inc = Object.fromEntries(DELT.map((id) => { const idx = B[id].mesh.idx, m = Array.from({ length: B[id].rest.length }, () => []); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) m[idx[t + k]].push(t); return [id, m]; }));
  const gaps = (x, px, y, py) => { const idx = B[y].mesh.idx, so = solid({ pos: new Float32Array(py.flat()), idx }, 1.5);
    return Array.from({ length: B[x].S }, (_, i) => { const near = [];
      for (let j = 0; j < 32; j++) { const q = px[i * 32 + j]; if (so.depth(q) > 0.3) return 0; let d = 1e9; for (const r of py) d = Math.min(d, len(sub(q, r))); near.push([d, q]); }
      near.sort((a, b) => a[0] - b[0]); let best = 1e9;
      for (const [d, q] of near.slice(0, 4)) { const tris = new Set(); py.forEach((r, v) => { if (len(sub(q, r)) < d + 10) for (const t of inc[y][v]) tris.add(t); }); for (const t of tris) best = Math.min(best, triD(q, py[idx[t]], py[idx[t + 1]], py[idx[t + 2]])); }
      return best; }); };
  const PAIRS = [['deltA', 'deltM'], ['deltM', 'deltA'], ['deltP', 'deltM'], ['deltM', 'deltP']];
  const G0 = PAIRS.map(([x, y]) => gaps(x, AT_REST[x].p, y, AT_REST[y].p));
  const mid = (b, i) => i >= 0.2 * b.S && i <= 0.9 * b.S;
  const list = [[60, 30, 0], [90, 30, 0], [90, 30, 60], [90, 30, -60], [90, 30, -30], [90, 30, 30], [105, 30, 0], [120, 30, 0], [135, 30, 0], [150, 30, 0], [150, 30, -30], [149, 30, 20], [145, 30, -51],
    [25, -90, 0], [0, 30, 60], [90, 90, 0], [90, 0, 90], [35, 105, -90, 45], [90, 90, -90], [90, 90, -130], [30, -90, 0, 0]].map(([elev, plane, rot, elbow = 90]) => ({ elev, plane, rot, elbow }));
  for (const f of Object.values(EX_POSE)) for (const ph of [0, 0.25, 0.5]) list.push(f(ph));
  const seen = new Set();
  for (const P of list) {
    const key = JSON.stringify(P); if (seen.has(key)) continue; seen.add(key);
    const T = model.pose(P), M = Object.fromEntries(DELT.map((id) => [id, pts(model.muscle(B[id], T).pos)])), where = `at lift ${P.elev.toFixed(0)}, plane ${P.plane.toFixed(0)}, turn ${P.rot.toFixed(0)}`;
    PAIRS.forEach(([x, y], k) => { let worst = 0; gaps(x, M[x], y, M[y]).forEach((g, i) => { if (mid(B[x], i)) worst = Math.max(worst, g - G0[k][i]); });
      if (worst > shape.gap) { shape.gap = worst; shape.gapAt = `${x} from ${y} ${where}`; }
      if (worst > PARTS.gap) fail(`a gap opens between ${x} and ${y}: ${worst.toFixed(1)} mm more than at rest`, P); });
  }
}
// 10c. the deltoid moves smoothly, its ends stay on their bones, and its fibers change length as the model says
const sheet = { step: 0, stepAt: '', ends: 0, len: [9, 0] };
{
  const seq = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), SH = () => model.SHEET, paths = [];
  for (const r of [-60, 0, 60]) for (const e0 of [0, 25, 55, 85, 115, 145]) paths.push(seq(e0, e0 + 5, 5).map((elev) => ({ elev, plane: 30, rot: r })));
  for (const e of [0, 90, 120, 150]) for (const r0 of [-60, -40, -5, 30, 80]) paths.push(seq(r0, r0 + 5, 5).map((rot) => ({ elev: e, plane: 30, rot })));
  for (const f of Object.values(EX_POSE)) for (const p0 of [0.1, 0.25, 0.4]) paths.push(seq(p0, p0 + 0.02, 4).map((ph) => f(ph)));
  for (const ps of paths) {
    let last = null;
    ps.forEach((P, n) => {
      const T = model.pose(P), o = model.sheet(T), where = `at lift ${P.elev.toFixed(0)}, plane ${P.plane.toFixed(0)}, turn ${P.rot.toFixed(0)}`;
      if (last) { const Q = ps[n - 1], turn = (() => { const a = model.orient(P), b = model.orient(Q); let t = 0; for (let i = 0; i < 3; i++) t += V.dot(a[i], b[i]); return deg((t - 1) / 2); })();
        for (const id of DELT) { const a = o.pos.get(id).pos, b = last.pos.get(id).pos; for (let k = 0; k < a.length; k += 3) { const m = Math.hypot(a[k] - b[k], a[k + 1] - b[k + 1], a[k + 2] - b[k + 2]) / Math.max(1, turn); if (m > sheet.step) { sheet.step = m; sheet.stepAt = `${id} ${where}`; } const c = model.built.find((x) => x.id === id).at[k / 3]; if (m > (!c.top && (c.i ?? 0) <= 8 ? ROOT : STEP)) { fail(`a corner of ${id} jumps ${m.toFixed(1)} mm for one degree`, P); break; } } } }
      last = o;
      if (n) return;
      // the ends, on their own bones
      const { X0, NA, NT, at } = SH(), back = { h: model.invT(T.humerus), s: model.invT(T.scapula), c: model.invT(T.clavicle) };
      for (let j = 0; j < NA; j++) { const e = (NT - 1) * NA + j, d = Math.max(V.len(V.sub(applyT(back.h, at(o.g.X, e)), at(X0, e))), Math.min(...['s', 'c'].map((k) => V.len(V.sub(applyT(back[k], at(o.g.X, j)), at(X0, j)))))); sheet.ends = Math.max(sheet.ends, d); if (d > ENDS) fail(`an end of the deltoid's sheet is ${d.toFixed(1)} mm from its place on the bone`, P); }
      // the length of the fibers in the middle of each part, against the model's length for that part
      const lenOf = (X, j) => { let l = 0; for (let i = 1; i < NT; i++) l += V.len(V.sub(at(X, i * NA + j), at(X, (i - 1) * NA + j))); return l; };
      for (const [id, a] of [['deltP', 0.2], ['deltM', 0.55], ['deltA', 0.85]]) { const j = Math.round(a * (NA - 1)), b = model.built.find((x) => x.id === id), q = lenOf(o.g.X, j) / lenOf(X0, j) / model.length(b, T); sheet.len = [Math.min(sheet.len[0], q), Math.max(sheet.len[1], q)]; if (q < 0.75 || q > 1.3) fail(`the fibers drawn in ${id} are ${q.toFixed(2)} times as long as the model's`, P); }
    });
  }
}
// 11. the healthy tendon keeps its thickness under the acromion, and the bursa on it has no fold and is not in bone
{
  const su = model.built[0], th = (p, i, j) => V.len(V.sub(p[i * 32 + j], p[i * 32 + 31 - j])), p0 = AT_REST.supra.p;
  for (const rot of [-60, 0, 30, 60]) for (let elev = 0; elev <= (Math.abs(rot) > 30 ? 90 : 150); elev += 15) {
    const P = { elev, plane: 30, rot, elbow: 90 }, T = model.pose(P), m = model.muscle(su, T), p = pts(m.pos);
    if (rot === 0 || rot === 30) {
      let thin = 9; for (let i = Math.round(0.72 * (su.S - 1)); i < su.S - 2; i++) for (let j = 3; j <= 12; j++) thin = Math.min(thin, th(p, i, j) / th(p0, i, j));
      shape.thin = Math.min(shape.thin, thin);
      if (thin < THIN) fail(`the healthy supraspinatus tendon is drawn ${thin.toFixed(2)} of its thickness`, P);
    }
    // a tear from below stays open: its under side is off the arm bone by a good share of the thickness it was torn from
    {
      const torn = (t, s) => t > 0.88 && s > 0.2 && s < 0.7, tp = pts(model.muscle(su, T, { tear: (t, s) => (torn(t, s) ? { from: 0.5, to: 1 } : null) }).pos), inv = model.invT(T.humerus); let gap = 0, full = 0;
      for (let i = 0; i < su.S; i++) for (let j = 0; j < 16; j++) {
        const k = i * 32 + 31 - j, c = su.at[k]; if (V.len(V.sub(tp[i * 32 + j], p[i * 32 + j])) > 1e-4) fail('a tear from below moves the top of the tendon', P);
        if (su.t[k] < 0.97 && torn(su.t[k], c.s)) { gap += Math.max(0, -model.SOL.humerus.signed(...applyT(inv, tp[k]))); full += th(p, i, j); }
      }
      shape.torn = Math.min(shape.torn, gap / full);
      if (gap / full < TORN) fail(`a partial tear is open by only ${(100 * gap / full).toFixed(0)}% of the tendon's thickness`, P);
    }
    // (a step under 0.7 mm is not counted: on the inside of a bend the slices, 5 mm apart at rest, nearly meet)
    for (const mm of [0.8, 3]) {
      const bu = model.bursa(mm), bp = pts(model.bursaOn(bu, m.pos, T).pos); let bend = 0, deep = 0;
      for (let j = 2; j < 14; j++) for (let i = 2; i < bu.S; i++) { const a = V.sub(bp[(i - 1) * 32 + j], bp[(i - 2) * 32 + j]), d = V.sub(bp[i * 32 + j], bp[(i - 1) * 32 + j]); if (V.len(a) > 0.7 && V.len(d) > 0.7) bend = Math.max(bend, deg(V.dot(V.norm(a), V.norm(d)))); }
      for (const k of ['scapula', 'humerus']) { const inv = model.invT(T[k]); for (const q of bp) deep = Math.max(deep, model.SOL[k].depth(applyT(inv, q))); }
      shape.bend = Math.max(shape.bend, bend); shape.deep = Math.max(shape.deep, deep);
      if (bend > BURSA.bend) fail(`the bursa (${mm} mm) has a fold of ${bend.toFixed(0)}°`, P);
      if (deep > BURSA.deep) fail(`the bursa (${mm} mm) is ${deep.toFixed(1)} mm inside bone`, P);
    }
  }
}
// 11b. with the arm high and turned in, where the tendon crosses beside the coracoid, it goes round the bone and the
// bursa stays out of it
for (const rot of [-60, -45, -30]) for (const elev of [105, 120, 135, 150]) {
  const P = { elev, plane: 30, rot, elbow: 90 }, T = model.pose(P), su = model.built[0], m = model.muscle(su, T), far = across(su, T, pts(m.pos), centers(su, m.pos)), bp = pts(model.bursaOn(model.bursa(0.8), m.pos, T).pos);
  if (far > FAR.supra) fail(`supra: ${far} of its corners have a bone between them and the middle of their slice`, P);
  let deep = 0; for (const k of ['scapula', 'humerus']) { const inv = model.invT(T[k]); for (const q of bp) deep = Math.max(deep, model.SOL[k].depth(applyT(inv, q))); }
  if (deep > BURSA.deep) fail(`the bursa is ${deep.toFixed(1)} mm inside bone`, P);
}
// 12. the gap holds while the front or the middle of the deltoid pulls alone and the ball rides up 3 mm with the
// pull, as main.js poses it (poseNow)
for (const { b, S, path } of pulls) {
  if (!['deltA', 'deltM'].includes(b.id) || S.ex) continue;
  path.forEach((q, i) => {
    if (i % 2 && i !== path.length - 1) return;
    const g = model.gap(model.pose({ elev: q.elev, plane: q.plane, rot: q.rot, elbow: 90, up: 3 * i / Math.max(1, path.length - 1) })).mm; shape.pullGap = Math.min(shape.pullGap, g);
    if (g < CLEAR - 0.05) fail(`gap ${g.toFixed(2)} mm at step ${i} of the pull of ${b.id}, with the ball riding up`, S);
  });
}
// 13. in an exercise whose words say which muscles do the work, each of them is shorter half way through than at the start
for (const ex of EXERCISES) {
  if (ex.role !== 'works' || !EX_POSE[ex.id]) continue;
  const at = (ph) => { const T = model.pose(EX_POSE[ex.id](ph)); return Object.fromEntries(ex.works.map((id) => [id, model.length(model.built.find((b) => b.id === id), T)])); };
  const a = at(0), h = at(0.5);
  for (const id of ex.works) if (!(h[id] < a[id])) fail(`${ex.name}: ${id} is marked as working and is not shorter half way (${a[id].toFixed(3)} to ${h[id].toFixed(3)})`, {});
}
// 14. the arm bone is inside the arm, so in an exercise its middle line (below the ball) stays RIB_FAR mm from the
// ribs; and the sleeper stretch starts with the forearm across the chest (pointing toward the body's middle line)
{
  const RIBP = []; for (const r of ['rib1', 'rib2', 'rib3', 'rib4', 'rib5', 'rib6', 'rib7', 'sternum', 'manubrium']) { const p = bones[r].pos; for (let i = 0; i < p.length; i += 9) RIBP.push([p[i], p[i + 1], p[i + 2]]); }
  const EL = model.marks.EL, axis = [0.3, 0.45, 0.6, 0.75, 0.9, 1].map((f) => V.add(HC, V.mul(V.sub(EL, HC), f)));
  for (const [ex, f] of Object.entries(EX_POSE)) for (let k = 0; k < 12; k++) {
    const P = f(k / 12), T = model.pose(P); let near = 1e9;
    for (const a of axis) { const q = applyT(T.humerus, a); for (const r of RIBP) near = Math.min(near, V.len(V.sub(q, r))); }
    if (near < shape.rib) { shape.rib = near; shape.ribAt = `${ex} at ${(k / 12).toFixed(2)}`; }
    if (near < RIB_FAR) fail(`${ex}: the arm bone's middle line is ${near.toFixed(0)} mm from the ribs`, P);
  }
  // the forearm's direction: from the elbow to the far end of the radius
  const rp = pts(bones.radius.pos), wrist = rp.reduce((a, q) => (V.len(V.sub(q, EL)) > V.len(V.sub(a, EL)) ? q : a));
  const T = model.pose(EX_POSE.sleeper(0)), dir = V.norm(V.sub(applyT(T.forearm, wrist), applyT(T.forearm, EL)));
  const mid = V.norm([-HC[0], 0, 0]);                              // from the shoulder toward the body's middle line
  if (V.dot(dir, mid) < 0.8) fail(`the sleeper stretch starts with the forearm ${deg(V.dot(dir, mid)).toFixed(0)}° from across the chest`, EX_POSE.sleeper(0));
}

// 15. the tendon as it is drawn from close by (fineBand): it runs through the model's slices, a line along its last part has no corner, and a
// full tear leaves a round closed end with nothing across the hole
const close = { bend: 0, was: 0, film: 0 };
{
  const F = 4, M = 2 * K, su = model.built.find((b) => b.id === 'supra'), f = fineBand(su, F), at = (o, r, j) => { const q = 3 * (r * M + j); return [o[q], o[q + 1], o[q + 2]]; };
  const angle = (a, b, c) => deg(Math.min(1, V.dot(V.norm(V.sub(b, a)), V.norm(V.sub(c, b))))), from = Math.ceil(0.7 * (f.rings - 1) / F) * F;
  for (const elev of [0, 40, 80, 120]) {
    const P = { elev, plane: 30, rot: 0, elbow: 90 }, w = model.muscle(su, model.pose(P)).whole, o = f.fill(w, null, new Float32Array(3 * f.n));
    for (let i = 0; i < su.S; i++) for (let j = 0; j < M; j++) if (V.len(V.sub(at(o, i * F, j), at(w, i, j))) > 1e-3) fail('the close view of the tendon leaves the model\'s slices', P);
    if (elev === 0) for (let j = 3; j < K - 3; j++) {
      for (let r = from + 1; r < f.rings - F; r++) close.bend = Math.max(close.bend, angle(at(o, r - 1, j), at(o, r, j), at(o, r + 1, j)));
      for (let i = from / F + 1; i < su.S - 1; i++) close.was = Math.max(close.was, angle(at(w, i - 1, j), at(w, i, j), at(w, i + 1, j)));
    }
    const t = f.fill(w, TEARS.full, new Float32Array(3 * f.n)), thick = (q, r, j) => V.len(V.sub(at(q, r, j), at(q, r, M - 1 - j)));
    for (let r = 0; r < f.rings; r++) for (let j = 0; j < K; j++) {
      const u = r / (f.rings - 1), s = binU(j), left = thick(t, r, j), full = thick(o, r, j), inside = u >= TEAR.from - 1e-9 && s >= TEAR.s0 - 1e-9 && s <= TEAR.s1 + 1e-9;
      if (inside) { close.film = Math.max(close.film, left); if (left > 1e-3) fail(`something is left in a full tear: ${left.toFixed(2)} mm`, P); }
      else if (left < 0.4 * full) fail(`beside a full tear the tendon thins to a film (${(left / full).toFixed(2)} of its thickness at ${u.toFixed(3)}, ${s.toFixed(2)})`, P);
    }
  }
  if (close.bend > 10) fail(`the tendon has a corner of ${close.bend.toFixed(0)}° in the close view`, {});
}

// 16. the supraspinatus, the infraspinatus and the teres minor over the reach of the page's Lift and Turn sliders. (With the arm overhead and turned
// in, the teres minor once ran through the acromion and came out on top of it, neighbors ran through each other by up to 9 mm, the supraspinatus
// folded, and single corners jumped 45 mm for one degree of the arm.)
const CUFF = { corners: 8, fold: 8, bone: 0.015, step: 15, mean: 2.5 }, side = { over: 0, corners: 0, fold: 0, bone: 0, step: {}, mean: {} };
{
  const M = 2 * K, trio = ['supra', 'infra', 'tminor'].map((id) => model.built.find((b) => b.id === id)), pairs = [[0, 1], [1, 0], [1, 2], [2, 1]];
  // the slices as outlines in their own planes, and how deep a point is inside the nearest of them
  const outlines = (b, p) => { const rings = b.sl.map((_, i) => ringOf(p, i)), c = rings.map((r) => V.mean(r)); return rings.map((r, i) => {
    const t = V.norm(V.sub(c[Math.min(b.S - 1, i + 1)], c[Math.max(0, i - 1)])), e = V.sub(r[K - 1], r[0]), u = V.norm(V.sub(e, V.mul(t, V.dot(e, t)))), v = V.cross(t, u);
    return { c: c[i], t, u, v, r: Math.max(...r.map((q) => V.len(V.sub(q, c[i])))), xy: r.map((q) => { const d = V.sub(q, c[i]); return [V.dot(d, u), V.dot(d, v)]; }) }; }); };
  const depthIn = (q, o) => { let best = 0; for (const s of o) {
    const d = V.sub(q, s.c); if (V.len(d) > s.r || Math.abs(V.dot(d, s.t)) > 2.2) continue; const x = V.dot(d, s.u), y = V.dot(d, s.v); let inside = false, near = 1e9;
    for (let i = 0, j = M - 1; i < M; j = i++) { const [a, b] = s.xy[i], ex = s.xy[j][0] - a, ey = s.xy[j][1] - b; if ((b > y) !== (b + ey > y) && x < ex * (y - b) / ey + a) inside = !inside; const f = Math.max(0, Math.min(1, ((x - a) * ex + (y - b) * ey) / (ex * ex + ey * ey || 1e-9))); near = Math.min(near, Math.hypot(x - a - f * ex, y - b - f * ey)); }
    if (inside) best = Math.max(best, near);
  } return best; };
  // points all through a muscle, and how far its surface runs backward along it
  const through = (b, p) => { const o = []; for (let i = 1; i < b.S - 1; i++) for (let j = 1; j < K - 1; j++) for (const f of [0.2, 0.5, 0.8]) { const a = p[i * M + j], c = p[i * M + M - 1 - j]; o.push(V.add(a, V.mul(V.sub(c, a), f))); } return o; };
  const folded = (b, p) => { const c = b.sl.map((_, i) => V.mean(ringOf(p, i))); let mm = 0; for (let i = 2; i < b.S - 3; i++) { const t = V.norm(V.sub(c[i + 1], c[i])); for (let j = 0; j < M; j++) mm += Math.max(0, -V.dot(V.sub(p[(i + 1) * M + j], p[i * M + j]), t) - 0.05); } return mm; };
  const own = pairs.map(([a, b]) => { const o = outlines(trio[b], trio[b].rest); return trio[a].rest.map((q, i) => (i < trio[a].S * M ? depthIn(q, o) : 0)); });
  const inBone = trio.map((b) => { const q = through(b, b.rest); return Object.fromEntries(Object.entries(model.SOL).map(([k, f]) => [k, q.map((x) => f.depth(x) > 0.5)])); });
  for (const elev of [0, 45, 90, 110, 130, 150]) for (const rot of [-60, -30, 0, 30, 60]) {
    const P = { elev, plane: 30, rot, elbow: 90 }, T = model.pose(P), at = trio.map((b) => pts(model.muscle(b, T).pos)), outline = trio.map((b, n) => outlines(b, at[n]));
    const inv = Object.fromEntries(Object.keys(model.SOL).map((k) => [k, model.invT(T[k])])), ball = applyT(inv.scapula, applyT(T.humerus, HC));
    for (const n of [1, 2]) outline[n].forEach((s, i) => {
      const q = applyT(inv.scapula, s.c), d = V.sub(q, ball), l = V.len(d); if (l > 60) return;
      for (let x = 20; x < l; x += 0.7) { const z = V.add(ball, V.mul(d, x / l)); if (z[1] > HC[1] + 12 && model.SOL.scapula.depth(z) > 0.3) { side.over++; fail(`${trio[n].id}: slice ${i} is over the acromion, not under it`, P); break; } }
    });
    pairs.forEach(([a, b], n) => { let c = 0; for (let i = 0; i < trio[a].S * M; i++) if (depthIn(at[a][i], outline[b]) - own[n][i] > 1) c++; side.corners = Math.max(side.corners, c); if (c > CUFF.corners) fail(`${c} corners of ${trio[a].id} are inside ${trio[b].id}`, P); });
    trio.forEach((b, n) => {
      const mm = folded(b, at[n]); side.fold = Math.max(side.fold, mm); if (mm > CUFF.fold) fail(`${b.id}: its surface turns back on itself (${mm.toFixed(0)} mm in all)`, P);
      const q = through(b, at[n]); let c = 0; for (const [k, f] of Object.entries(model.SOL)) q.forEach((x, i) => { if (!inBone[n][k][i] && f.depth(applyT(inv[k], x)) > 1) c++; });
      side.bone = Math.max(side.bone, c / q.length); if (c / q.length > CUFF.bone) fail(`${b.id}: ${(100 * c / q.length).toFixed(1)}% of it is inside bone`, P);
    });
  }
  // half a degree at a time: how far the corner that moves furthest goes, in mm for one degree
  const sums = trio.map(() => []);
  const step = (P, Q) => { const A = model.pose(P), B = model.pose(Q); trio.forEach((b, n) => { const p = model.muscle(b, A).pos, q = model.muscle(b, B).pos; let most = 0; for (let i = 0; i < 3 * b.S * M; i += 3) if ((i / 3) % M < K) most = Math.max(most, 2 * Math.hypot(p[i] - q[i], p[i + 1] - q[i + 1], p[i + 2] - q[i + 2])); sums[n].push(most); if (most > CUFF.step) fail(`${b.id}: a corner jumps ${most.toFixed(0)} mm for one degree`, P); }); };
  const base = { plane: 30, elbow: 90 };
  for (const rot of [-60, -30, 0]) for (let elev = 2.5; elev < 149; elev += 7.5) step({ ...base, elev, rot }, { ...base, elev: elev + 0.5, rot });
  for (const elev of [90, 120, 150]) for (let rot = -60; rot < 59; rot += 7.5) step({ ...base, elev, rot }, { ...base, elev, rot: rot + 0.5 });
  trio.forEach((b, n) => { side.step[b.id] = Math.max(...sums[n]); side.mean[b.id] = sums[n].reduce((a, x) => a + x, 0) / sums[n].length; if (side.mean[b.id] > CUFF.mean) fail(`${b.id}: the corner that moves furthest goes ${side.mean[b.id].toFixed(1)} mm for one degree, on average`, {}); });
}

console.log(`${N} random arm positions, seed ${SEED}, and ${poses.length - N} from the exercises`);
for (const b of model.built) { const l = lens[b.id]; console.log(`  ${b.id.padEnd(8)} length ${Math.min(...l).toFixed(2)} to ${Math.max(...l).toFixed(2)} of rest; worst new points in bone ${(100 * worstNew[b.id]).toFixed(1)}%`); }
console.log('  leverage against measured (Axford 2024): ' + Object.entries(against).map(([id, a]) => `${id} ${a.ang.toFixed(0)}° off, ${a.size.toFixed(2)} times`).join('; '));
console.log('  largest change of length for one degree: ' + model.built.filter((b) => b.id !== 'bursa').map((b) => `${b.id} ${jump[b.id].toFixed(2)} mm`).join(', ') + `; the subscapularis's line at most ${jump.subscapInBlade.toFixed(1)} mm inside the blade`);
console.log(`  a slice leans over ${LEAN.deg}° more than at rest in ${(100 * tally.lean / tally.n).toFixed(1)}% of muscles and poses, and the volume is outside ${VOL.soft.join(' to ')} in ${(100 * tally.vol / tally.n).toFixed(1)}%`);
console.log('  slices lean at most (more than at rest): ' + model.built.filter((b) => !DELT.includes(b.id)).map((b) => `${b.id} ${worstLean[b.id].toFixed(0)}°`).join(', ') + '; volume of rest: ' + model.built.map((b) => `${b.id} ${Math.min(...vols[b.id]).toFixed(2)} to ${Math.max(...vols[b.id]).toFixed(2)}`).join(', '));
console.log(`  the deltoid: a corner moves at most ${sheet.step.toFixed(1)} mm for one degree (${sheet.stepAt}); its ends stay within ${sheet.ends.toFixed(1)} mm of their places on the bones; its fibers are ${sheet.len.map((x) => x.toFixed(2)).join(' to ')} times as long as the model's`);
console.log(`  most of one part inside another: ${(100 * shape.parts).toFixed(0)}% (${shape.partsAt}); widest gap between parts of the deltoid, more than at rest: ${shape.gap.toFixed(1)} mm (${shape.gapAt}); healthy tendon thinnest ${shape.thin.toFixed(2)} of rest; bursa's sharpest bend ${shape.bend.toFixed(0)}°, deepest in bone ${shape.deep.toFixed(1)} mm; a partial tear open by at least ${(100 * shape.torn).toFixed(0)}% of the thickness; smallest gap in a pull with the ball riding up ${shape.pullGap.toFixed(2)} mm; arm bone nearest the ribs in an exercise ${shape.rib.toFixed(0)} mm (${shape.ribAt})`);
console.log(`  the cuff over the sliders' reach: slices over the acromion ${side.over}; at most ${side.corners} corners of one inside its neighbor, ${side.fold.toFixed(0)} mm folded back, ${(100 * side.bone).toFixed(1)}% inside bone; the corner that moves furthest goes, for one degree, ${Object.keys(side.step).map((k) => `${k} ${side.mean[k].toFixed(1)} mm (at most ${side.step[k].toFixed(0)})`).join(', ')}`);
console.log(`  from close by, the tendon turns at most ${close.bend.toFixed(1)}° at one place along it (${close.was.toFixed(1)}° from slice to slice in the model)`);
console.log(`  at rest, out 60°, in 60°, out to the side 90°: ` + ['infra', 'tminor', 'subscap', 'supra', 'deltM'].map((k) => `${k} ${rest[k].toFixed(2)}/${out[k].toFixed(2)}/${inn[k].toFixed(2)}/${abd[k].toFixed(2)}`).join(', '));
if (fails.length) { console.log(`\n${fails.length} failed:`); for (const f of fails.slice(0, +(process.env.SHOW || 40))) console.log('  ' + f); process.exit(1); }
console.log('all passed');
