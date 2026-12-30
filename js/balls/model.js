// Floating balls: the physics of beach balls in a jet of air. Lengths are in meters, times in seconds, forces in newtons.
// The origin is the middle of the tube's mouth, y points up and z toward the viewer.
//
// The jet is followed as a stream that carries upward momentum. Each ball takes some of it, and the stream goes on with what is
// left, so the air loses exactly the push that the balls get. How much a ball takes, and how hard it is pushed back when it
// drifts off the middle, are fits to measurements of a single ball in a jet (Davoust and Jacquin 2009, "The suspension of a
// sphere in a turbulent jet", TSFP-6). Close to the tube, and for what two balls do to each other, there is no such
// measurement: those terms are fits to a flow simulation made for this page (tests/balls/les.c) and to a film of the exhibit.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export const G = 9.81, RHO = 1.2, NU = 1.5e-5, P0 = 101325, KB = 1.380649e-23, KELVIN = 295;
export const R = 0.10, MASS = 0.035;                       // a beach ball sold as 12 inches: 8 inches across when blown up; its vinyl weighs about 35 g
export const WEIGHT = MASS * G, VOLUME = 4 / 3 * Math.PI * R ** 3;
export const INERT = MASS + RHO * VOLUME * 1.5;            // what has to be sped up with it: the vinyl, the air inside, and half as much air again outside
export const SPIN_INERT = 2 / 3 * MASS * R * R;            // a hollow ball
export const TUBE = { ri: 0.03895, ro: 0.04445, h: 0.20 };   // 3-inch PVC pipe, and how far it stands above the table
export const TABLE = -TUBE.h, BACK = -0.27, SIDE = 0.37, FRONT = 0.25;      // the table's height, the wall behind, the clear sides and the clear strip along the front
export const SPEEDS = { min: 10, max: 24, start: 20.5 };   // m/s at the tube's mouth
export const MPH = 2.236936;

// ---- the jet by itself. b is the distance from its middle at which the air goes half as fast.
const SPREAD = 0.094;                                      // Hussein, Capp and George 1994
export const widthAt = (s) => (TUBE.ri ** 4 + (SPREAD * Math.max(0, s)) ** 4) ** 0.25;
export const lengthFor = (b) => (b <= TUBE.ri ? 0 : (b ** 4 - TUBE.ri ** 4) ** 0.25 / SPREAD);
export const shape = (b) => mix(1, 0.72, smooth(1, 1.6, b / TUBE.ri));      // momentum against that of a stream with one speed right across
export const momentum = (U) => RHO * U * U * Math.PI * TUBE.ri ** 2;
export const speedOf = (J, b) => Math.sqrt(Math.max(J, 0) / (RHO * Math.PI * b * b * shape(b)));

// ---- one ball in the stream. x is b / R, gap the distance from the ball's bottom to the tube's mouth.
const D2 = 2 * TUBE.ri;
const plug = (gap) => 0.45 * Math.exp(-gap / 0.007);        // a ball that all but shuts the tube: the pressure builds up under it, in the tube too
export const liftShare = (x, gap = 1, e = 0) => 0.0755 * x ** -0.6 / Math.sqrt(1 + (x / 2.2) ** 2) + 0.252 * Math.exp(-gap / (1.2 * D2)) * (1 - 0.55 * smooth(0.02, 0.08, e)) + plug(gap);      // the part of the momentum it takes
export const steer = (x, gap = 1) => 0.44 * (0.64 / x) ** 1.6 / Math.sqrt(1 + (x / 1.7) ** 4) + 1.5 * Math.exp(-gap / (0.6 * D2));      // how stiffly it is held to the middle, in units of momentum / diameter
export const catchOf = (e, l) => Math.exp(-((e / (0.102 + 0.088 * Math.min(l, 0.45))) ** (6.5 - 8 * clamp(l - 0.13, 0, 0.25))));      // how much of the stream still meets a ball that is e off its middle, l along a free jet: the farther up, the wider the stream
const ASIDE = 0.13, aside = (e, l) => ASIDE * smooth(0.02, 0.07, e) * (1 - 0.6 * smooth(0.2, 0.45, l));      // off the middle the stream is thicker where it runs up the ball, and does not cling to it as far round: it lifts more
// The highest pressure on a ball, where the stream is stopped, and the pressure over the tube's mouth when a ball nearly shuts it. Against the room's, as shares of 1/2 rho U^2 at the tube.
export const backed = (st) => 2 * plug(st.gap) * st.take, topPressure = (U, st) => 0.98 * (st.Uc / U) ** 2 + backed(st);
const steerFade = (e, l) => 1 / Math.cbrt(1 + (e / (0.028 + 0.035 * Math.min(l, 0.45))) ** 3);      // the push back to the middle grows with e at first, and from about 3 cm on it stays the same
const POCKET = 0.20, POCKET_HOLD = 0.2, POCKET_GAP = 0.035;                    // the higher pressure in the gap between two balls: the push it gives, as a share of the momentum there; how much more stiffly the upper ball is held where the stream has just closed over the lower one; and the gap over which both die away
const SLIP = 1.12;                                          // how much wider the stream is after a ball than its slower speed alone would make it

// The stream from the tube up through the balls, lowest first. Each stage: where it starts (y0 and the place p), which way it leans
// (m), its momentum J, its width there as a length along a free jet (s0), and the ball that it meets, with the forces on that ball.
export function stream(U, balls) {
  const order = balls.map((b, i) => i).filter((i) => balls[i].p[1] > -0.02).sort((a, b) => balls[a].p[1] - balls[b].p[1]), out = [];
  let J = momentum(U), y0 = 0, p = [0, 0], m = [0, 0], s0 = 0, under = null;
  for (const i of order) {
    const b = balls[i], c = b.p, d = c[1] - y0, A = [p[0] + m[0] * d, p[1] + m[1] * d], ex = c[0] - A[0], ez = c[2] - A[1], e = Math.hypot(ex, ez), w = widthAt(s0 + Math.max(0, d)), x = w / R, take = catchOf(e, s0 + Math.max(0, d)), Uc = speedOf(J, w);
    const gap = under ? 1 : Math.max(0, Math.hypot(c[1], e) - R), rel = 1 - b.v[1] / Uc, wind = rel * Math.abs(rel);
    const st = { ball: i, y0, p, m, J, s0, b: w, Uc, A, e: [ex, ez], off: e, take, gap, up: Math.min(0.9, liftShare(x, gap, e) + aside(e, s0 + Math.max(0, d))) * J * take * wind, side: [0, 0], F: [0, 0, 0], pocket: 0 };
    const near = under ? POCKET_HOLD * Math.exp(-Math.max(0, Math.hypot(c[0] - under.c[0], c[1] - under.c[1], c[2] - under.c[2]) - 2 * R) / POCKET_GAP) : 0, k = J * (steer(x, gap) + near) / (2 * R) * steerFade(e, s0 + Math.max(0, d)) * take ** 0.7, drag = (st.up + 0.5 * J * take) / Uc; st.side = [-k * ex - drag * b.v[0], -k * ez - drag * b.v[2]];
    st.F = [st.side[0], st.up, st.side[1]]; const taken = st.F;      // what the air gives up here; the pocket between two balls only hands push from one to the other
    if (under) {      // the pocket pushes the two apart
      const q = under.c, n = [c[0] - q[0], c[1] - q[1], c[2] - q[2]], l = Math.hypot(...n), P = J * POCKET * Math.exp(-Math.max(0, l - 2 * R) / POCKET_GAP) * under.st.take * take * Math.max(0, n[1] / l) ** 2;
      st.F = st.F.map((v, q) => v + P * n[q] / l); st.pocket = P; const S = under.st; S.F = S.F.map((v, q) => v - P * n[q] / l); S.over = P;
    }
    // Most of the stream goes past the ball. It has lost what the ball took, and it leaves turned the other way from the ball's push.
    const Jn = Math.max(0.05 * J, J - st.up); st.Jn = Jn; out.push(st);
    m = [(J * m[0] - taken[0]) / Jn, (J * m[1] - taken[2]) / Jn].map((v) => clamp(v, -0.9, 0.9)); p = A; y0 = c[1]; s0 = lengthFor(w * mix(1, Math.sqrt(J / Jn) * SLIP, take)) - R * 0.5; J = Jn; under = { c, st };
  }
  out.push({ ball: -1, y0, p, m, J, s0, b: widthAt(s0) }); return out;
}

// ---- the balls
export const randomness = (seed) => { let s = seed >>> 0; const u = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; u.normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); return u; };
export const newBall = (p, turn = [0, 0, 0, 1]) => ({ p: [...p], v: [0, 0, 0], w: [0, 0, 0], q: [...turn], n: [0, 0, 0], held: null, F: [0, 0, 0] });
// Where n balls come to rest above the tube, if nothing shakes them. calm() goes on from where they are and says how far they still move.
export function calm(U, balls, steps) {
  const n = balls.length; let far = 0;
  for (let k = 0; k < steps; k++) { const s = stream(U, balls.map((b) => ({ ...b, v: [0, 0, 0] }))); for (const st of s) if (st.ball >= 0) { const b = balls[st.ball]; b.v[1] = (b.v[1] + (st.F[1] - WEIGHT) / INERT * 0.004) * 0.94; } for (const b of balls) { const y = clamp(b.p[1] + b.v[1] * 0.004, R + 0.002, 3); if (k === steps - 1) far = Math.max(far, Math.abs(y - b.p[1])); b.p[1] = y; } for (let i = 1; i < n; i++) if (balls[i].p[1] < balls[i - 1].p[1] + 2 * R) { const mid = (balls[i].p[1] + balls[i - 1].p[1]) / 2, v = (balls[i].v[1] + balls[i - 1].v[1]) / 2; balls[i].p[1] = mid + R; balls[i - 1].p[1] = mid - R; balls[i].v[1] = balls[i - 1].v[1] = v; } }
  return far;
}
export function rest(U, n) {
  const balls = Array.from({ length: n }, (_, i) => newBall([0, R + 0.06 + i * (2 * R + 0.03), 0])); calm(U, balls, 4000); for (const b of balls) b.v = [0, 0, 0]; return balls;
}
const GUST = [0.025, 0.020], GUST_TIME = 0.02;              // how hard the eddies shake a ball, sideways and up, as a share of the momentum; and how long one lasts
const BOUNCE = 0.62;                                        // speed after a bounce against before, for a soft beach ball
const SWIRL = 0.020, SKIN = 0.0075, SPIN_DOWN = 12;         // the blower leaves the jet turning a little, which turns the balls; how hard air drags the skin round; seconds for a spin to die away
const rub = (s) => 0.5 * RHO * s.Uc * s.Uc * SKIN * R * R * R / SPIN_INERT * s.take;
export const twist = (s) => rub(s) * SWIRL * SPIN_DOWN;        // how fast the swirl turns a ball in the end, rad/s
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function turnBy(q, w, dt) {
  const a = Math.hypot(...w) * dt; if (a < 1e-12) return q; const s = Math.sin(a / 2) / (a / dt), [x, y, z] = w.map((v) => v * s), c = Math.cos(a / 2), [X, Y, Z, C] = q, r = [c * X + x * C + y * Z - z * Y, c * Y - x * Z + y * C + z * X, c * Z + x * Y - y * X + z * C, c * C - x * X - y * Y - z * Z], l = Math.hypot(...r); return r.map((v) => v / l);
}
export const isUp = (b) => b.p[1] > R * 0.6 && Math.hypot(b.p[0], b.p[2]) < 0.3;
// Lets dt seconds pass. S: { U, balls, rnd }
export function step(S, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.0016)), h = dt / n; for (let k = 0; k < n; k++) small(S, h); return S;
}
function small(S, h) {
  const { balls, rnd } = S, st = stream(S.U, balls), ease = Math.exp(-h / GUST_TIME), kick = Math.sqrt(1 - ease * ease);
  const F = balls.map(() => null); for (const s of st) if (s.ball >= 0) F[s.ball] = s;
  balls.forEach((b, i) => {
    const s = F[i], f = [0, -WEIGHT, 0], take = s ? s.take : 0; for (let c = 0; c < 3; c++) b.n[c] = b.n[c] * ease + kick * rnd.normal();
    if (s) { for (let c = 0; c < 3; c++) f[c] += s.F[c] + b.n[c] * GUST[c === 1 ? 1 : 0] * s.J * take; b.F = [...s.F]; } else b.F = [0, 0, 0];
    const v = Math.hypot(...b.v), d = 0.5 * RHO * 0.47 * Math.PI * R * R * v * (1 - take); for (let c = 0; c < 3; c++) f[c] -= d * b.v[c];
    if (!b.held) for (let c = 0; c < 3; c++) b.v[c] += f[c] / INERT * h;      // a held ball goes where the hand takes it (carry)
    if (s) { const q = rub(s) * h; b.w[0] += q * s.e[1] / R; b.w[2] -= q * s.e[0] / R; b.w[1] += q * SWIRL; }
    const slow = Math.exp(-h / SPIN_DOWN); for (let c = 0; c < 3; c++) { b.w[c] *= slow; if (!b.held) b.p[c] += b.v[c] * h; } b.q = turnBy(b.q, b.w, h);
  });
  touch(balls, h);
}
// A hand moves a held ball toward b.held. dt is time on the screen, and slow is how much slower than real the picture runs: the hand is as slow as everything else.
export function carry(b, dt, slow, fastest = 1.6) {
  let l = 0; const go = 1 - Math.exp(-dt / 0.05), d = b.held.map((v, c) => { const x = (v - b.p[c]) * go; l += x * x; return x; }), k = Math.min(1, fastest * dt / (Math.sqrt(l) || 1)); for (let c = 0; c < 3; c++) { b.p[c] += d[c] * k; b.v[c] = d[c] * k / dt / slow; }
}
// What a ball can run into: the table, the tube, the panel behind, the clear sides, and the other balls.
export function touch(balls, h) {
  const hit = (b, n, deep, bounce = BOUNCE) => {      // n points from the thing to the ball
    for (let c = 0; c < 3; c++) b.p[c] += n[c] * deep; const vn = b.v[0] * n[0] + b.v[1] * n[1] + b.v[2] * n[2]; if (vn < 0) { const k = 1 + (vn < -0.12 ? bounce : 0); for (let c = 0; c < 3; c++) b.v[c] -= k * vn * n[c]; }
    const roll = cross(n, b.v).map((v) => v / R), g = 1 - Math.exp(-h / 0.05); for (let c = 0; c < 3; c++) { const slip = roll[c] - b.w[c]; b.w[c] += slip * g; }      // it takes up the turn of a ball that rolls
    if (n[1] > 0.9) { const g2 = Math.exp(-h / 2.5); b.v[0] *= g2; b.v[2] *= g2; }
  };
  for (const b of balls) {
    const [x, y, z] = b.p; if (y < TABLE + R) hit(b, [0, 1, 0], TABLE + R - y); if (z < BACK + R) hit(b, [0, 0, 1], BACK + R - z); if (z > FRONT - R && y < TABLE + 2.5 * R) hit(b, [0, 0, -1], z - FRONT + R);
    if (x < -SIDE + R) hit(b, [1, 0, 0], -SIDE + R - x); if (x > SIDE - R) hit(b, [-1, 0, 0], x - SIDE + R);
    const r = Math.hypot(b.p[0], b.p[2]) || 1e-9, ux = b.p[0] / r, uz = b.p[2] / r, near = r < TUBE.ri ? TUBE.ri : Math.min(r, TUBE.ro), dy = b.p[1], dr = r - near;      // the nearest place on the tube
    if (dy > 0) { const l = Math.hypot(dy, dr); if (l < R && l > 1e-9) hit(b, [ux * dr / l, dy / l, uz * dr / l], R - l, 0.4); } else if (r < TUBE.ro + R) hit(b, [ux, 0, uz], TUBE.ro + R - r);
  }
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
    const a = balls[i], b = balls[j], n = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], l = Math.hypot(...n) || 1e-9; if (l >= 2 * R) continue; for (let c = 0; c < 3; c++) n[c] /= l;
    const wa = a.held ? 0 : b.held ? 1 : 0.5, deep = 2 * R - l; let vn = 0; for (let c = 0; c < 3; c++) { a.p[c] -= n[c] * deep * wa; b.p[c] += n[c] * deep * (1 - wa); vn += (b.v[c] - a.v[c]) * n[c]; }
    if (vn < 0) { const k = (1 + (vn < -0.05 ? BOUNCE : 0)) * vn; for (let c = 0; c < 3; c++) { a.v[c] += k * n[c] * wa; b.v[c] -= k * n[c] * (1 - wa); } }
  }
}

// ---- hits. Air at rest hits each square meter this many times a second; the pressure of the moving air changes it in step.
export const NUMBER = P0 / (KB * KELVIN);                                  // molecules in a cubic meter
export const AIR_MASS = 28.97e-3 / 6.02214e23, FAST = Math.sqrt(8 * KB * KELVIN / (Math.PI * AIR_MASS));      // kg of one, and their mean speed, m/s
export const HITS = NUMBER * FAST / 4, SPACING = NUMBER ** (-1 / 3), WIDE = 0.37e-9, FREE = 1 / (Math.SQRT2 * Math.PI * WIDE * WIDE * NUMBER);      // hits on a square meter each second; from one molecule to the next; how wide one is; how far it goes between hits
export const EXTRA = WEIGHT / (Math.PI * R * R);                            // the pressure, bottom against top, that holds a ball up, Pa
export const ONE_IN = P0 / EXTRA;                                          // one more hit from below for this many from above
