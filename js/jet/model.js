// Jet engine: the model. The engine is the size of a CFM56-7B, the engine of a Boeing 737-800, at cruise. Every number on
// screen, every blade's shape and every dot of air comes from here.
//
// The shape of the air's path (hub and casing, meters) is typed in below. The rest is worked out from it:
//   1. the cycle: pressure and temperature after each part, from the pressure ratios, the efficiencies and the
//      balance of power on the two shafts; the gas is as hot at the turbine as the thrust needed at cruise asks for;
//   2. the speed along the engine at each point, from the mass that must pass there and the room there is;
//   3. the turning of the air in each row of blades, from the work that row does (Euler: work = blade speed x change of swirl);
//   4. the shape of each blade: at every radius it follows the air as seen by the blade;
//   5. the path of each dot of air through all of it.
//
// Axes: x runs from the front of the engine to the back, y up, z to the left of the airplane (toward the viewer).
// An angle a about the shaft is 0 at the top and grows the way both shafts turn: y = r cos a, z = -r sin a.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = 2 * Math.PI;

// ---- air: how much heat it takes to warm it (J/kg K, dry air), so enthalpy and entropy
const TT = [200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1800, 2000, 2200, 2500, 3000];
const CP = [1002.5, 1003.1, 1004.9, 1008.2, 1013.5, 1029.5, 1051.1, 1075, 1098.7, 1120.9, 1141.1, 1158.8, 1174.6, 1188.6, 1200.9, 1211.7, 1221.2, 1237, 1249.5, 1260, 1272, 1288];
export const R = 287.05;
export function cp(T) {
  if (T <= TT[0]) return CP[0];
  for (let i = 1; i < TT.length; i++) if (T <= TT[i]) return mix(CP[i - 1], CP[i], (T - TT[i - 1]) / (TT[i] - TT[i - 1]));
  return CP[CP.length - 1];
}
const HT = [0], ST = [0];                       // from 100 K up, a kelvin apart
for (let T = 100; T < 3000; T++) { const c = cp(T + 0.5); HT.push(HT[T - 100] + c); ST.push(ST[T - 100] + c / (T + 0.5)); }
const look = (A, T) => { const i = Math.min(A.length - 2, Math.max(0, Math.floor(T - 100))); return A[i] + (A[i + 1] - A[i]) * (T - 100 - i); };
const back = (A, v) => { let a = 0, b = A.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (A[m] <= v) a = m; else b = m; } return 100 + a + (v - A[a]) / (A[b] - A[a]); };
export const enthalpy = (T) => look(HT, T);
const ent = (T) => look(ST, T), tempOfH = (v) => back(HT, v), tempOfS = (v) => back(ST, v);
export const soundSpeed = (T) => Math.sqrt(cp(T) / (cp(T) - R) * R * T);

// ---- the flight: 35,000 ft, a day of standard temperature, 0.785 of the speed of sound
export const T_AMB = 218.8, P_AMB = 23842, MACH = 0.785, FEET = 35000;
export const V0 = MACH * soundSpeed(T_AMB);
export const THRUST = 19300;                    // N each: a 65 t airplane that needs a seventeenth of its weight in push
// ---- the shafts: 100% is 5,175 and 14,460 turns a minute; a cruise is flown near 90% and 94%
export const RPM1 = 0.90 * 5175, RPM2 = 0.94 * 14460;
export const W1 = RPM1 * TAU / 60, W2 = RPM2 * TAU / 60;
export const OMEGA = [0, W1, W2];               // by shaft: 0 stands still, 1 turns with the fan, 2 turns with the core

// ---- the cycle
export const M_ALL = 132, BYPASS = 5.3;         // kg/s into the engine, and how many go around for each that goes through
export const M_CORE = M_ALL / (1 + BYPASS), M_BYP = M_ALL - M_CORE;
const LHV = 43.1e6, ETA_M = 0.99;               // J in a kg of jet fuel; what is lost in the bearings
const E = { fanB: 0.90, fanC: 0.88, lpc: 0.88, hpc: 0.90, hpt: 0.88, lpt: 0.90 };      // small-step efficiencies
const PR = { fanB: 1.62, fanC: 1.33, lpc: 1.75, hpc: 11.5 };
const squeezeT = (T, pr, e) => tempOfS(ent(T) + R * Math.log(pr) / e);
const squeezeP = (T1, T2, e) => Math.exp(e * (ent(T2) - ent(T1)) / R);
const expandP = (T1, T2, e) => Math.exp((ent(T2) - ent(T1)) / (R * e));
export const Tt0 = tempOfH(enthalpy(T_AMB) + V0 * V0 / 2), Pt0 = P_AMB * Math.exp((ent(Tt0) - ent(T_AMB)) / R);
const Tt13 = squeezeT(Tt0, PR.fanB, E.fanB), Tt21 = squeezeT(Tt0, PR.fanC, E.fanC), Tt25 = squeezeT(Tt21, PR.lpc, E.lpc), Tt3 = squeezeT(Tt25, PR.hpc, E.hpc);
const Pt13 = Pt0 * PR.fanB, Pt21 = Pt0 * PR.fanC, Pt25 = Pt21 * PR.lpc, Pt3 = Pt25 * PR.hpc;
export const DH = { fanB: enthalpy(Tt13) - enthalpy(Tt0), fanC: enthalpy(Tt21) - enthalpy(Tt0), lpc: enthalpy(Tt25) - enthalpy(Tt21), hpc: enthalpy(Tt3) - enthalpy(Tt25) };
// what a jet reaches once it has spread to the pressure outside
const jet = (Tt, Pt) => { const T = tempOfS(ent(Tt) + R * Math.log(P_AMB / Pt)); return { v: 0.99 * Math.sqrt(2 * (enthalpy(Tt) - enthalpy(T))), T, choked: Pt / P_AMB > 1.87 }; };
function rest(Tt4) {
  const far = (enthalpy(Tt4) - enthalpy(Tt3)) / (LHV * 0.995 - enthalpy(Tt4) + enthalpy(298)), hot = M_CORE * (1 + far);
  const hpt = M_CORE * DH.hpc / (ETA_M * hot), Tt45 = tempOfH(enthalpy(Tt4) - hpt), Pt4 = Pt3 * 0.95, Pt45 = Pt4 * expandP(Tt4, Tt45, E.hpt);
  const lpt = (M_BYP * DH.fanB + M_CORE * (DH.fanC + DH.lpc)) / (ETA_M * hot), Tt5 = tempOfH(enthalpy(Tt45) - lpt), Pt5 = Pt45 * expandP(Tt45, Tt5, E.lpt);
  const jc = jet(Tt5, Pt5), jb = jet(Tt13, Pt13), Fc = hot * jc.v - M_CORE * V0, Fb = M_BYP * (jb.v - V0);
  return { Tt4, far, hot, hpt, lpt, Tt45, Pt4, Pt45, Tt5, Pt5, jc, jb, Fc, Fb, F: Fc + Fb };
}
// the fuel is set by the push that is needed
export const CYCLE = (() => { let a = 1120, b = 1700; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (rest(m).F < THRUST) a = m; else b = m; } return rest((a + b) / 2); })();
export const M_HOT = CYCLE.hot, M_FUEL = CYCLE.hot - M_CORE;
Object.assign(CYCLE, { Tt0, Pt0, Tt13, Pt13, Tt21, Pt21, Tt25, Pt25, Tt3, Pt3 });
export const POWER = { hpt: M_HOT * CYCLE.hpt, lpt: M_HOT * CYCLE.lpt, fan: M_BYP * DH.fanB + M_CORE * DH.fanC, lpc: M_CORE * DH.lpc, hpc: M_CORE * DH.hpc };   // W

// ---- the shape of the air's path
// a smooth curve through points that never overshoots them (Fritsch and Carlson)
export function curve(pts) {
  const n = pts.length, x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) { if (d[i - 1] * d[i] <= 0) m[i] = 0; else { const a = x[i] - x[i - 1], b = x[i + 1] - x[i]; m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); } }
  return (v) => {
    if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1];
    let i = 0; while (v > x[i + 1]) i++;
    const w = x[i + 1] - x[i], t = (v - x[i]) / w, t2 = t * t, t3 = t2 * t;
    return y[i] * (2 * t3 - 3 * t2 + 1) + m[i] * w * (t3 - 2 * t2 + t) + y[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * w * (t3 - t2);
  };
}
export const X = { far: -4.2, lip: -0.85, split: 0.33, diff: 1.50, dome: 1.545, ngv: 1.725, fanOut: 1.75, coreOut: 2.55, plug: 2.98, end: 8 };
export const FAN_R = 0.7785;                    // a fan 1.55 m across
export const inTip = curve([[-0.85, 0.800], [-0.80, 0.777], [-0.64, 0.754], [-0.35, 0.766], [-0.1, 0.778], [0, FAN_R + 0.003], [0.17, FAN_R + 0.003], [0.33, 0.776]]);
export const inHub = curve([[-0.33, 0], [-0.325, 0.022], [-0.30, 0.055], [-0.20, 0.128], [-0.10, 0.185], [0, 0.232], [0.20, 0.300], [0.33, 0.322]]);
const splitR = Math.sqrt(inHub(X.split) ** 2 + (inTip(X.split) ** 2 - inHub(X.split) ** 2) / (1 + BYPASS));
export const SPLIT_R = splitR;
// the core of the engine: the hub and the casing on either side of the air that goes through it
const coreHub0 = [[X.split, 0.322], [0.42, 0.325], [0.66, 0.325], [0.72, 0.318], [0.88, 0.222], [0.93, 0.2125], [1.05, 0.220], [1.20, 0.2355], [1.35, 0.2475], [1.457, 0.2520], [X.diff, 0.2420]];
const coreTip0 = [[X.split, splitR], [0.42, 0.427], [0.66, 0.400], [0.72, 0.392], [0.88, 0.318], [0.93, 0.3115], [1.05, 0.3025], [1.20, 0.2905], [1.35, 0.2795], [1.457, 0.2740], [X.diff, 0.2850]];
const hub1 = [[X.ngv, 0.3150], [1.768, 0.3170], [1.782, 0.3170], [1.814, 0.3125], [1.86, 0.3140], [2.05, 0.3240], [2.20, 0.3300], [2.30, 0.3250], [X.coreOut, 0.2350], [2.80, 0.1050], [X.plug, 0]];
const tip1 = [[X.ngv, 0.3550], [1.768, 0.3530], [1.782, 0.3530], [1.814, 0.3600], [1.86, 0.3740], [1.95, 0.4000], [2.05, 0.4330], [2.15, 0.4700], [2.20, 0.4840], [2.30, 0.4860]];
// a nozzle's mouth is as wide as it must be for the air to leave at the speed of sound, or at the jet's own speed if that is less
function mouth(m, Tt, Pt, j) {
  let T = j.T;
  if (j.choked) { let a = 0.6 * Tt, b = Tt; for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (Math.sqrt(2 * (enthalpy(Tt) - enthalpy(c))) > soundSpeed(c)) a = c; else b = c; } T = b; }
  const v = Math.sqrt(2 * (enthalpy(Tt) - enthalpy(T))), rho = Pt * Math.exp((ent(T) - ent(Tt)) / R) / (R * T);
  return { A: m / (rho * v), v, T };
}
export const MOUTH = { core: mouth(M_HOT, CYCLE.Tt5, CYCLE.Pt5, CYCLE.jc), byp: mouth(M_BYP, Tt13, Pt13, CYCLE.jb) };
const coreOutR = Math.sqrt(MOUTH.core.A * 1.004 / Math.PI + 0.235 ** 2);
const cowl0 = [[X.split, splitR + 0.003], [0.40, 0.450], [0.60, 0.490], [0.90, 0.535], [1.40, 0.560], [X.fanOut, 0.552], [2.10, 0.535], [2.35, 0.480], [X.coreOut, coreOutR + 0.006]];
export const cowl = curve(cowl0);                // the outside of the core's cover: the inside wall of the duct round it
const fanOutR = Math.sqrt(MOUTH.byp.A * 1.004 / Math.PI + 0.552 ** 2);
export const ductTip = curve([[X.split, 0.776], [0.50, 0.784], [0.90, 0.812], [1.30, 0.818], [X.fanOut, fanOutR]]);
const hubA = curve(coreHub0), tipA = curve(coreTip0), hubB = curve(hub1), tipB = curve([...tip1, [X.coreOut, coreOutR]]);
export const coreHub = (x) => (x < X.ngv ? hubA(x) : hubB(x)), coreTip = (x) => (x < X.ngv ? tipA(x) : tipB(x));
// the burner: a ring-shaped liner with a passage outside it and one inside it, between walls that hold the pressure
export const liner = { out: curve([[X.dome, 0.352], [1.60, 0.3555], [1.66, 0.3550], [1.70, 0.3530], [X.ngv, 0.3550]]), in: curve([[X.dome, 0.258], [1.60, 0.2560], [1.66, 0.2680], [1.70, 0.2920], [X.ngv, 0.3150]]) };
export const wall = { out: curve([[X.diff, 0.285], [1.53, 0.373], [1.56, 0.385], [1.68, 0.385], [1.712, 0.374], [X.ngv, 0.357]]), in: curve([[X.diff, 0.242], [1.53, 0.232], [1.56, 0.226], [1.66, 0.236], [1.70, 0.260], [X.ngv, 0.313]]) };
export const CUPS = 20, CUP_R = 0.305, CUP_HOLE = 0.024;              // fuel nozzles, each in the middle of a hole with vanes that swirl the air
export const HOLES = 40, HOLE_ROWS = [{ x: 1.602, r: 0.0085 }, { x: 1.655, r: 0.0110 }];      // the liner's two rows of air holes

// ---- the rows of blades and vanes, front to back. k: 'R' turns (shaft w), 'S' stands still. n: how many. le, te: where its front and
// back edges are along x, by how far out (s: 0 at the hub, 1 at the tip). K: r x swirl speed the air leaves with, m2/s. t: how thick, as a part of its length.
const all = (x) => () => x, lin = (a, b) => (s) => mix(a, b, s);
export const ROWS = [];
const row = (o) => { o.i = ROWS.length; o.om = OMEGA[o.w || 0]; ROWS.push(o); return o; };
// The fan gives nearly the same swirl speed to the air at every radius, a little more near the hub. Its size is set by the work needed.
const fanS = (x, s) => Math.sqrt(inHub(x) ** 2 + s * (inTip(x) ** 2 - inHub(x) ** 2));      // where a layer of air is: s of the air is inside it
const FAN_TE = lin(0.190, 0.165), swirlOf = (r) => Math.pow(r / 0.6, -0.3);
const sSplit = 1 / (1 + BYPASS);
const fanWork = (() => { let b = 0, c = 0; for (let i = 0; i < 200; i++) { const sb = mix(sSplit, 1, (i + 0.5) / 200), sc = sSplit * (i + 0.5) / 200, rb = fanS(FAN_TE(sb), sb), rc = fanS(FAN_TE(sc), sc); b += W1 * rb * swirlOf(rb) / 200; c += W1 * rc * swirlOf(rc) / 200; } return { b, c }; })();
const cB = DH.fanB / fanWork.b, cC = DH.fanC / fanWork.c;             // the same blade does both: its root, near the hub, squeezes the air less than the rest of it
export const FAN_SWIRL = { byp: cB, core: cC };
const fanK = (s) => { const r = fanS(FAN_TE(s), s); return r * swirlOf(r) * mix(cC, cB, smooth(sSplit * 0.5, sSplit * 1.6, s)); };
row({ id: 'fan', k: 'R', w: 1, n: 24, zone: 'in', le: lin(0.010, 0.045), te: FAN_TE, K: fanK, t: 0.045, name: 'Fan' });
row({ id: 'ogv', k: 'S', n: 76, zone: 'byp', le: lin(0.50, 0.56), te: lin(0.62, 0.66), K: all(0), t: 0.07 });
row({ id: 'pylon', k: 'S', n: 1, zone: 'byp', le: all(1.00), te: all(3.10), K: all(0), t: 0, half: 0.070 });      // what hangs the engine from the wing: the air goes round it
{ // the first compressor, on the fan's shaft: three rows of blades between four of vanes
  const dK = DH.lpc / 3 / W1; let x = 0.375;
  row({ id: 'ls0', k: 'S', n: 72, zone: 'core', le: all(x), te: all(x + 0.034), K: all(0), t: 0.08 }); x += 0.042;
  [[70, 80], [68, 82], [66, 60]].forEach(([nr, ns], i) => { row({ id: 'lr' + (i + 1), k: 'R', w: 1, n: nr, zone: 'core', le: all(x), te: all(x + 0.032), K: all(dK), t: 0.06 }); x += 0.040; row({ id: 'ls' + (i + 1), k: 'S', n: ns, zone: 'core', le: all(x), te: all(x + 0.032), K: all(0), t: 0.07 }); x += 0.040; });
  row({ id: 'strut', k: 'S', n: 12, zone: 'core', le: all(0.745), te: all(0.845), K: all(0), t: 0.16 });      // struts that hold the core to the rest of the engine
}
export const HPC_X = [0.932, 0];
{ // the main compressor, on the outer shaft: nine rows of blades, each with vanes behind it, and vanes in front of the first
  const R_N = [38, 53, 60, 68, 75, 82, 82, 80, 76], S_N = [82, 84, 72, 78, 86, 94, 100, 106, 112];
  const R_C = [0.0315, 0.0295, 0.0275, 0.0250, 0.0225, 0.0200, 0.0180, 0.0165, 0.0155], S_C = [0.0300, 0.0275, 0.0250, 0.0225, 0.0200, 0.0180, 0.0165, 0.0155, 0.0200], GAP = 0.0048;
  const K1 = 0.262 * 72, share = R_N.map((_, i) => 1.12 - 0.03 * i), sum = share.reduce((a, b) => a + b); let x = HPC_X[0];
  row({ id: 'igv', k: 'S', n: 42, zone: 'core', le: all(x), te: all(x + 0.032), K: all(K1), t: 0.08 }); x += 0.032 + GAP;
  for (let i = 0; i < 9; i++) {
    const c = R_C[i], d = S_C[i], x0 = x, x1 = x + c + GAP;
    row({ id: 'hr' + (i + 1), k: 'R', w: 2, n: R_N[i], zone: 'core', le: all(x0), te: all(x0 + c), K: all(K1 + DH.hpc * share[i] / sum / W2), t: 0.055 });
    row({ id: 'hs' + (i + 1), k: 'S', n: S_N[i], zone: 'core', le: all(x1), te: all(x1 + d), K: all(i < 8 ? K1 : 0), t: 0.07 }); x = x1 + d + GAP;
  }
  HPC_X[1] = x - GAP;
}
{ // the turbines
  const dH = CYCLE.hpt / W2, dL = CYCLE.lpt / 4 / W1, out = -16, KL = 0.72 * dL;
  row({ id: 'ngv', k: 'S', n: 42, zone: 'hot', le: all(1.7330), te: all(1.7690), K: all(dH + out), t: 0.098, name: 'Fixed vanes' });
  row({ id: 'hpt', k: 'R', w: 2, n: 80, zone: 'hot', le: all(1.7790), te: all(1.8110), K: all(out), t: 0.16, name: 'Turbine blades' });
  let x = 1.840;
  [[108, 150], [126, 144], [122, 138], [116, 130]].forEach(([ns, nr], i) => {
    const c = 0.034 + 0.002 * i, d = 0.031 + 0.002 * i;
    row({ id: 'ts' + (i + 1), k: 'S', n: ns, zone: 'hot', le: all(x), te: all(x + c), K: all(KL), t: 0.10 }); x += c + 0.010;
    row({ id: 'tr' + (i + 1), k: 'R', w: 1, n: nr, zone: 'hot', le: all(x), te: all(x + d), K: all(KL - dL), t: 0.09 }); x += d + 0.010;
  });
  row({ id: 'trf', k: 'S', n: 14, zone: 'hot', le: all(2.215), te: all(2.300), K: all(0), t: 0.12 });
}
export const rowOf = (id) => ROWS.find((r) => r.id === id);
const ZONE = { in: [], byp: [], core: [], hot: [] };
for (const r of ROWS) ZONE[r.zone].push(r);
// how much of a row's turning is done by u of the way through it: none of it at the front edge, and it ends smoothly at the back edge
const turned = (u) => u * u * (3 - 2 * u);
// half the thickness of a blade at u of the way through it, as a part of its greatest half thickness (a NACA four-digit section, closed at the back)
export const section = (u) => 2.969 * Math.sqrt(u) - 1.26 * u - 3.516 * u * u + 2.843 * u ** 3 - 1.036 * u ** 4;

// r x swirl at x, for the layer of air s: what the last row left it with, or part of the way through a row
function swirlAt(zone, x, s, K0) {
  let K = K0;
  for (const r of ZONE[zone]) { if (r.id === 'pylon') continue; const a = r.le(s), b = r.te(s); if (x <= a) break; const Kn = r.K(s); if (x >= b) { K = Kn; continue; } return K + (Kn - K) * turned((x - a) / (b - a)); }
  return K;
}
const fanKm = { byp: DH.fanB / W1, core: DH.fanC / W1 };
// the pressure and heat the air would have if it were brought to rest at x, and its mean r x swirl
function restAt(stream, x) {
  if (stream === 'in' || (x <= X.split && stream !== 'hot')) {      // through the fan: the two streams, by their shares
    const u = turned(clamp((x - 0.03) / 0.145, 0, 1)), Tb = tempOfH(enthalpy(Tt0) + DH.fanB * u), Tc = tempOfH(enthalpy(Tt0) + DH.fanC * u);
    if (stream === 'core') return { Tt: Tc, Pt: Pt0 * squeezeP(Tt0, Tc, E.fanC), K: fanKm.core * u };
    return { Tt: Tb, Pt: Pt0 * squeezeP(Tt0, Tb, E.fanB), K: fanKm.byp * u };
  }
  if (stream === 'byp') return { Tt: Tt13, Pt: Pt13, K: swirlAt('byp', x, 0.5, fanKm.byp) };
  if (x < X.ngv) {
    let Tt = Tt21, Pt = Pt21, K = fanKm.core;
    for (const r of ZONE.core) {
      const a = r.le(0.5), b = r.te(0.5); if (x <= a) break;
      const u = x >= b ? 1 : turned((x - a) / (b - a)), Kn = K + (r.K(0.5) - K) * u;
      if (r.k === 'R') { const T2 = tempOfH(enthalpy(Tt) + r.om * (Kn - K)); Pt *= squeezeP(Tt, T2, r.w === 1 ? E.lpc : E.hpc); Tt = T2; }
      K = Kn; if (x < b) break;
    }
    return { Tt, Pt, K };
  }
  let Tt = CYCLE.Tt4, Pt = CYCLE.Pt4, K = 0;
  for (const r of ZONE.hot) {
    const a = r.le(0.5), b = r.te(0.5); if (x <= a) break;
    const u = x >= b ? 1 : turned((x - a) / (b - a)), Kn = K + (r.K(0.5) - K) * u;
    if (r.k === 'R') { const T2 = tempOfH(enthalpy(Tt) + r.om * (Kn - K)); Pt *= expandP(Tt, T2, r.w === 2 ? E.hpt : E.lpt); Tt = T2; }
    K = Kn; if (x < b) break;
  }
  return { Tt, Pt, K };
}
const rhoAt = (o, T) => o.Pt * Math.exp((ent(T) - ent(o.Tt)) / R) / (R * T);
const upR = Math.sqrt(M_ALL / (P_AMB / (R * T_AMB) * V0) / Math.PI);      // how wide the tube of air is, far ahead, that will go into the engine
export const UPSTREAM_R = upR;
const reach = (x) => upR + (0.800 - upR) * Math.exp((x - X.lip) / 0.55);
// the two edges of the air's path at x
export function bounds(stream, x) {
  if (x <= X.split) {
    const tip = x < X.lip ? reach(x) : inTip(x), hub = x < -0.33 ? 0 : inHub(x);
    if (stream === 'in') return [hub, tip];
    const mid = Math.sqrt(hub * hub + (tip * tip - hub * hub) * sSplit); return stream === 'core' ? [hub, mid] : [mid, tip];
  }
  if (stream === 'core') {
    if (x <= X.coreOut) return [coreHub(x), coreTip(x)];
    const hub = x < X.plug ? coreHub(x) : 0; return [hub, Math.sqrt(hub * hub + flowAt('core', x).A / Math.PI)];
  }
  if (x <= X.fanOut) return [cowl(x), ductTip(x)];
  const hub = x < X.coreOut ? cowl(x) : bounds('core', x)[1] + 0.006 * (1 - smooth(X.coreOut, X.coreOut + 0.3, x));
  return [hub, Math.sqrt(hub * hub + flowAt('byp', x).A / Math.PI)];
}
// Speed along the engine, density, temperature and pressure of the air at x. The mass that passes is fixed, so the speed follows from the room there is.
const keep = { in: new Map(), core: new Map(), byp: new Map() };
export function flowAt(stream, x) {
  if (x <= X.split && stream !== 'in') { const f = flowAt('in', x); if (stream === 'byp') return f; const o = restAt('core', x), K = o.K, rm = 0.35, T = tempOfH(enthalpy(o.Tt) - (f.cx * f.cx + (K / rm) ** 2) / 2); return { ...f, T, p: rhoAt(o, T) * R * T, rho: rhoAt(o, T) }; }
  const key = Math.round(x * 1e5), had = keep[stream].get(key); if (had) return had;
  let out;
  const mouthX = stream === 'core' ? X.coreOut : stream === 'byp' ? X.fanOut : 1e9;
  if (x > mouthX) {      // out of the nozzle: the jet speeds up until its pressure is that of the air outside
    const m = stream === 'core' ? MOUTH.core : MOUTH.byp, j = stream === 'core' ? CYCLE.jc : CYCLE.jb, o = restAt(stream, x), cx = mix(m.v, Math.max(j.v, m.v), smooth(mouthX, mouthX + 0.7, x));
    const T = tempOfH(enthalpy(o.Tt) - cx * cx / 2), rho = rhoAt(o, T); out = { cx, T, rho, p: rho * R * T, A: (stream === 'core' ? M_HOT : M_BYP) / (rho * cx), full: false };
  } else {
    const [hub, tip] = bounds(stream, x), A = Math.PI * (tip * tip - hub * hub), o = restAt(stream, x), rm = Math.sqrt((hub * hub + tip * tip) / 2);
    const m = stream === 'in' ? M_ALL : stream === 'byp' ? M_BYP : x < X.dome ? M_CORE : M_HOT, sw = (o.K / rm) ** 2;
    const G = (cx) => { const T = tempOfH(Math.max(100, enthalpy(o.Tt) - (cx * cx + sw) / 2)), rho = rhoAt(o, T); return [rho * cx * A, T, rho]; };
    let lo = 0, hi = 5; while (G(hi + 5)[0] > G(hi)[0]) hi += 5;      // up to the most that can pass
    const full = G(hi)[0] < m; if (full) lo = hi; else for (let i = 0; i < 40; i++) { const c = (lo + hi) / 2; if (G(c)[0] < m) lo = c; else hi = c; }
    const [, T, rho] = G(lo); out = { cx: lo, T, rho, p: rho * R * T, A, full, sw: Math.sqrt(sw) };
  }
  keep[stream].set(key, out); return out;
}

// ---- the shape of a blade: how far round the shaft its middle line has gone (radians) at u of the way through the row, and half its
// thickness as a part of the gap between two blades. A blade follows the air as the blade sees it, so the air slides along it.
const blades = new Map();
export const STEPS = 48;
export function layerR(row, s, x) {      // how far from the shaft the layer of air s is, in this row
  if (row.zone === 'in') return fanS(x, s);
  const [h, t] = bounds(row.zone === 'byp' ? 'byp' : 'core', x); return Math.sqrt(h * h + s * (t * t - h * h));
}
const streamOf = (row) => (row.zone === 'in' ? 'in' : row.zone === 'byp' ? 'byp' : 'core');
export function blade(row, s) {
  const key = row.i + ':' + s.toFixed(5), had = blades.get(key); if (had) return had;
  const a = row.le(s), b = row.te(s), dx = (b - a) / STEPS, th = new Float64Array(STEPS + 1), ha = new Float64Array(STEPS + 1), rr = new Float64Array(STEPS + 1), be = new Float64Array(STEPS + 1);
  const Kin = swirlBefore(row, s), Kout = row.K(s); let len = 0;
  const slope = (x, u) => { const r = layerR(row, s, x), K = mix(Kin, Kout, turned(u)); return (K / (r * r) - row.om) / flowAt(streamOf(row), x).cx; };
  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS, x = a + (b - a) * u; rr[i] = layerR(row, s, x); be[i] = row.half ? 0 : Math.atan(slope(x, u) * rr[i]);
    if (i && !row.half) { const m = slope(x - dx / 2, u - 0.5 / STEPS); th[i] = th[i - 1] + m * dx; len += dx * Math.hypot(1, m * rr[i]); }
  }
  const mid = th[STEPS / 2];
  for (let i = 0; i <= STEPS; i++) {
    const u = i / STEPS; th[i] -= mid;
    const half = row.half ? row.half * pylonShape(u) / rr[i] : 0.5 * row.t * len * Math.max(0, section(u)) / Math.cos(be[i]) / rr[i];
    ha[i] = Math.min(0.33, half * row.n / TAU);
  }
  // the air parts a little ahead of the front edge, so the gap it is given (pa) is already narrower there than the blade's own thickness asks
  const most = Math.max(...ha), nose = 0.55 * most, top = ha.indexOf(most), pa = ha.map((h, i) => (i < top ? Math.max(h, nose) : h));
  const out = { a, b, th, ha, pa, nose, r: rr, beta: be, len, Kin, Kout, slope }; blades.set(key, out); return out;
}
// The stems that carry the fuel in from outside cross the air just behind the compressor. The air goes round them, as round a blade.
export const STEM = { n: CUPS, x0: 1.510, x1: 1.532, half: 0.006, i: -2, om: 0, w: 0 };
const pylonShape = (u) => smooth(0, 0.22, u) * (1 - smooth(0.45, 1, u));
function swirlBefore(row, s) {
  if (row.zone === 'in') return 0;
  let K = row.zone === 'hot' ? 0 : row.zone === 'byp' ? fanK(mix(sSplit, 1, s)) : fanK(s * sSplit);
  for (const r of ZONE[row.zone]) { if (r === row) return K; if (r.id !== 'pylon') K = r.K(s); }
  return K;
}
const between = (A, u) => { const f = clamp(u, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(f)); return A[i] + (A[i + 1] - A[i]) * (f - i); };

// ---- the paths of the dots of air
// The air is followed along a set of layers: 18 that go round the core, and 6 for each way through the burner. A path holds,
// at a list of times since the air was far in front of the engine: x, r, how far round the swirl has carried it, its
// temperature, and, inside a row, where the blades' middle line is and how thick they are there.
// Ways through the burner: through the swirling holes round the fuel nozzles (dome), or along the passage outside or
// inside the liner and in through one of its two rows of holes.
export const DOME = 0.34;                       // the part of the core's air that goes in round the fuel nozzles
const WAYS = [
  { id: 'in1', s: [0, 0.16], hole: 0, side: 'in' }, { id: 'in2', s: [0.16, 0.33], hole: 1, side: 'in' },
  { id: 'dome', s: [0.33, 0.33 + DOME] },
  { id: 'out2', s: [0.33 + DOME, 0.84], hole: 1, side: 'out' }, { id: 'out1', s: [0.84, 1], hole: 0, side: 'out' },
];
// where the fuel burns: the air from the dome takes all of the fuel
export const T_FLAME = tempOfH(enthalpy(Tt3) + M_FUEL * LHV * 0.98 / (M_CORE * DOME + M_FUEL));
const COL = 11;                                 // t, x, r, swirl, T, blade line, blade half thickness, focus k, focus turn, focus r, speed
class Track {
  constructor(o) { Object.assign(this, o); this.d = []; this.rows = []; this.a = 0; this.t = 0; this.last = null; }
  push(x, r, T, extra = {}) {      // extra: row, line, half, k, phi, rc, nf, slope (d swirl / dx), v
    this.d.push(this.t, x, r, this.a, T, extra.line || 0, extra.half || 0, extra.k === undefined ? 1 : extra.k, extra.phi || 0, extra.rc || 0.3, extra.v || 0); this.rows.push(extra.row ? extra.row.i : -1); (this.nfs ||= []).push(extra.nf || 0);
  }
  done() {
    this.D = new Float64Array(this.d); this.n = this.rows.length; this.R = new Int16Array(this.rows); this.N = new Uint8Array(this.nfs); this.L = this.t; delete this.d; delete this.rows; delete this.nfs;
    const G = 1024; this.look = new Int32Array(G + 1); let i = 0; for (let g = 0; g <= G; g++) { const t = this.L * g / G; while (i < this.n - 2 && this.D[(i + 1) * COL] <= t) i++; this.look[g] = i; } return this;
  }
}
// Carries a track along from x0 to x1 in a stream of the engine, in the layer s of it.
function carry(tr, stream, x0, x1, layer, zone, Kstart, tempOff = 0) {
  const rows = zone ? ZONE[zone].filter((r) => r.te(0.5) > x0 && r.le(0.5) < x1) : [];
  let x = x0, K = Kstart;
  const go = (to, step, row, bl) => {
    const n = Math.max(1, Math.ceil((to - x) / step)), from = x, a = row ? bl.a : 0, w = row ? bl.b - bl.a : 1;
    for (let i = 1; i <= n; i++) {
      const xa = x, xb = from + (to - from) * i / n, xm = (xa + xb) / 2, f = flowAt(stream, xm), rm = layer.r(xm), dx = xb - xa;
      const Km = row && !row.half ? mix(bl.Kin, bl.Kout, turned((xm - a) / w)) : K;
      tr.t += dx / f.cx; tr.a += Km / (rm * rm) * dx / f.cx; x = xb;
      const u = row ? (xb - a) / w : 0, fb = flowAt(stream, xb);
      tr.push(xb, layer.r(xb), fb.T + tempOff, row ? { row, line: between(bl.th, u), half: between(bl.pa, u), v: fb.cx } : { v: fb.cx });
    }
  };
  // the last part of the gap in front of a row: the air heads for the space between two blades, along the way the blades see it come
  const near = (r, bl) => { const from = x, n = 10; let line = bl.th[0]; const L = []; for (let i = n; i >= 0; i--) { L[i] = line; if (i) { const xm = from + (bl.a - from) * (i - 0.5) / n; const rm = layer.r(xm); line -= r.half ? 0 : (bl.Kin / (rm * rm) - r.om) / flowAt(stream, xm).cx * (bl.a - from) / n; } }
    tr.d[tr.d.length - COL + 5] = L[0]; for (let i = 1; i <= n; i++) { const xb = from + (bl.a - from) * i / n, xm = (x + xb) / 2, f = flowAt(stream, xm), rm = layer.r(xm), dx = xb - x, fb = flowAt(stream, xb); tr.t += dx / f.cx; tr.a += K / (rm * rm) * dx / f.cx; x = xb; tr.push(x, layer.r(x), fb.T, { row: r, line: L[i], half: bl.nose * smooth(0, 1, i / n), v: fb.cx }); } };
  for (const r of rows) {
    const s = layer.s, bl = blade(r, s), half = Math.max(mix(x, bl.a, 0.2), bl.a - 0.05);
    if (bl.a > x) { go(half, 0.01); near(r, bl); }
    go(bl.b, (bl.b - bl.a) / STEPS * 1.0001, r, bl); K = r.half ? K : bl.Kout;
  }
  if (x < x1) go(x1, 0.012);
  return K;
}
const upTo = (tr, layer) => { const r0 = layer.r(X.far); tr.push(X.far, r0, T_AMB); let x = X.far; const go = (to, step) => { while (x < to - 1e-9) { const b = Math.min(to, x + step), f = flowAt('in', (x + b) / 2); tr.t += (b - x) / f.cx; x = b; tr.push(x, layer.r(x), flowAt('in', x).T, { v: f.cx }); } }; go(-0.4, 0.05); go(-0.08, 0.02); };
// from just in front of the fan to where the air divides
const throughFan = (tr, S) => carry(tr, S < sSplit ? 'core' : 'byp', -0.08, X.split, { s: S, r: (x) => fanS(x, S) }, 'in', 0);
// Through the burner: a line through points [x, r, speed, focus k, turn, T], smoothed.
function burner(tr, pts, rc, nf) {
  const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) + 1e-4);
  const f = [0, 1, 2, 3, 4, 5].map((c) => curve(pts.map((p, i) => [at[i], p[c]]))), end = at[at.length - 1], n = 160; let px = pts[0][0], pr = pts[0][1];
  for (let i = 1; i <= n; i++) { const u = end * i / n, x = f[0](u), r = f[1](u), v = f[2](end * (i - 0.5) / n); tr.t += Math.hypot(x - px, r - pr) / v; px = x; pr = r; const w = (x - STEM.x0) / (STEM.x1 - STEM.x0); tr.push(x, r, f[5](u), { k: f[3](u), phi: f[4](u), rc, nf, v, line: Math.PI / CUPS, ...(w > -0.2 && w < 1.2 ? { row: STEM, half: STEM.half * 1.25 * Math.sqrt(Math.max(0, 4 * w * (1 - w))) / r * CUPS / TAU } : {}) }); }
}
const layerIn = (s) => ({ s, r: (x) => { const [h, t] = bounds('core', x); return Math.sqrt(h * h + s * (t * t - h * h)); } });
function finish(tr, s) {      // the turbines, the nozzle and the jet
  const L = layerIn(s); tr.sHot = s; carry(tr, 'core', X.ngv, X.coreOut, L, 'hot', 0); carry(tr, 'core', X.coreOut, X.end, { s, r: L.r }, null, 0); return tr.done();
}
const cupPts = (q, so, start) => { const e = q - 0.5, Tm = CYCLE.Tt4, end = layerIn(so).r; return [...start,
  [1.566, CUP_R + e * 0.040, 68, 0.50, 0.30 * TAU, 1250], [1.584, CUP_R + e * 0.058, 52, 0.62, 0.66 * TAU, 2050], [1.604, CUP_R + e * 0.070, 45, 0.74, TAU, T_FLAME],
  [1.640, mix(CUP_R + 0.004 + e * 0.074, mix(liner.in(1.64) + 0.008, liner.out(1.64) - 0.008, so), 0.5), 50, 0.86, TAU, T_FLAME - 150], [1.690, mix(liner.in(1.69) + 0.003, liner.out(1.69) - 0.003, so), 78, 0.97, TAU, mix(T_FLAME, Tm, 0.8)], [X.ngv, end(X.ngv), flowAt('core', X.ngv).cx, 1, TAU, flowAt('core', X.ngv).T]]; };
export const LAYERS = { byp: 18, way: 6 };
let tracks = null;
export function paths() { const g = buildPaths(); let r; do r = g.next(); while (!r.done); return r.value; }
// The same work a path at a time, so that the page can do it between frames.
export function* buildPaths() {
  if (tracks) return tracks; const made = [];
  for (let i = 0; i < LAYERS.byp; i++) {
    const s = (i + 0.5) / LAYERS.byp, S = mix(sSplit, 1, s), tr = new Track({ id: 'byp', stream: 'byp', kg: M_BYP / LAYERS.byp, s });
    upTo(tr, { r: (x) => (x < X.lip ? Math.sqrt(S) * reach(x) : Math.sqrt((x < -0.33 ? 0 : inHub(x) ** 2) + S * (inTip(x) ** 2 - (x < -0.33 ? 0 : inHub(x) ** 2)))) });
    const K = throughFan(tr, S), L = { s, r: (x) => { const [h, t] = bounds('byp', x); return Math.sqrt(h * h + s * (t * t - h * h)); } };
    const K2 = carry(tr, 'byp', X.split, X.end, L, 'byp', K); tr.K = K2; made.push(tr.done()); yield;
  }
  for (const w of [...WAYS]) for (let i = 0; i < LAYERS.way; i++) {
    const q = (i + 0.5) / LAYERS.way, s = mix(w.s[0], w.s[1], q), tr = new Track({ id: w.id, stream: 'core', kg: M_CORE * (w.s[1] - w.s[0]) / LAYERS.way, s });
    const hub = (x) => (x < -0.33 ? 0 : inHub(x) ** 2);
    upTo(tr, { r: (x) => (x < X.lip ? Math.sqrt(s * sSplit) * reach(x) : Math.sqrt(hub(x) + s * sSplit * (inTip(x) ** 2 - hub(x)))) });
    const K = throughFan(tr, s * sSplit), L = layerIn(s); carry(tr, 'core', X.split, X.diff, L, 'core', K);
    const v0 = flowAt('core', X.diff).cx, r0 = L.r(X.diff), so = [0.55, 0.05, 0.75, 0.35, 0.95, 0.15][i];      // each way's air is spread over the whole height at the turbine
    if (w.id === 'dome') burner(tr, cupPts(q, so, [[X.diff, r0, v0, 1, 0, Tt3], [1.522, CUP_R + (q - 0.5) * 0.062, 60, 0.70, 0, Tt3], [1.545, CUP_R + (q - 0.5) * 0.034, 92, 0.42, 0.05 * TAU, Tt3]]), CUP_R, CUPS);
    else {
      const H = HOLE_ROWS[w.hole], out = w.side === 'out', sg = out ? 1 : -1, wal = wall[w.side], li = liner[w.side], pass = (x) => mix(li(x) + sg * 0.004, wal(x) - sg * 0.004, out ? q : 1 - q), e = (q - 0.5) * 1.1 * H.r, deep = mix(0.012, 0.040, out ? 1 - so : so);
      const hr = li(H.x + e), Tm = flowAt('core', X.ngv).T;
      burner(tr, [[X.diff, r0, v0, 1, 0, Tt3], [1.532, mix(0.353 * (out ? 1 : 0) + (out ? 0 : 0.257), wal(1.532), out ? mix(0.25, 0.8, q) : mix(0.8, 0.25, q)), 40, 1, 0, Tt3], [1.560, pass(1.56), 27, 1, 0, Tt3], [H.x - 0.018, pass(H.x - 0.018), 27, 0.8, 0, Tt3], [H.x + e, hr, 100, 0.22, 0, Tt3], [H.x + e + 0.008, hr - sg * deep * 0.6, 70, 0.26, 0, mix(Tt3, Tm, 0.35)], [H.x + e + 0.026, hr - sg * deep, 58, 0.55, 0, mix(Tt3, Tm, 0.75)], [1.700, mix(liner.in(1.70) + 0.003, liner.out(1.70) - 0.003, so), 80, 0.96, 0, Tm], [X.ngv, layerIn(so).r(X.ngv), flowAt('core', X.ngv).cx, 1, 0, Tm]], hr, HOLES);
    }
    made.push(finish(tr, so)); yield;
  }
  for (let i = 0; i < 4; i++) {      // the fuel: out of the nozzles, where it burns with the dome's air
    const q = (i + 0.5) / 4, so = [0.62, 0.12, 0.88, 0.38][i], tr = new Track({ id: 'fuel', stream: 'fuel', kg: M_FUEL / 4, s: so });
    tr.push(1.540, CUP_R + (q - 0.5) * 0.004, Tt3, { k: 0.03, rc: CUP_R, nf: CUPS });
    burner(tr, cupPts(q, so, [[1.540, CUP_R + (q - 0.5) * 0.004, 60, 0.03, 0, Tt3], [1.552, CUP_R + (q - 0.5) * 0.024, 60, 0.26, 0.08 * TAU, Tt3]]), CUP_R, CUPS); made.push(finish(tr, so)); yield;
  }
  made.forEach((t, i) => { t.i = i; }); return (tracks = made);
}
export const FUEL_BURNS = 1500, CUP_BURN = 1.62;      // K: a dot of fuel has burned once its place is this hot. All of it has burned by this x.

// Where the dot that set out `tau` seconds ago along a path, at angle a0 round the shaft, is now. ang: how far each shaft has turned.
// out: x, y, z, T, r, angle, x-speed. The gap between two blades is squeezed by their thickness, so a dot never enters a blade.
export function dotAt(P, tau, a0, ang, out) {
  const D = P.D; let i = P.look[Math.min(1024, Math.max(0, Math.floor(tau / P.L * 1024)))];
  while (i < P.n - 2 && D[(i + 1) * COL] < tau) i++;
  const o = i * COL, q = o + COL, w = clamp((tau - D[o]) / (D[q] - D[o]), 0, 1), g = (c) => D[o + c] + (D[q + c] - D[o + c]) * w;
  let r = g(2), a = a0 + g(3); const ri = P.R[i + 1], nf = P.N[i + 1];
  if (ri !== -1) {
    const R0 = ri >= 0 ? ROWS[ri] : STEM, line = g(5) + ang[R0.w || 0], h = g(6), per = TAU / R0.n, p = (a - line) / per, f = p - Math.floor(p);
    a += (h + f * (1 - 2 * h) - f) * per;
  }
  if (nf) {      // drawn together to go in at a hole, or round a fuel nozzle
    const per = TAU / nf, c = (Math.floor(a / per) + 0.5) * per, rc = g(9), k = g(7), ph = g(8), v = r - rc, u = rc * (a - c) * k;
    if (ph) { const cs = Math.cos(ph), sn = Math.sin(ph); r = rc + v * cs - u * sn; a = c + (v * sn + u * cs) / rc; } else a = c + (a - c) * k;
  }
  out.x = g(1); out.r = r; out.a = a; out.y = r * Math.cos(a); out.z = -r * Math.sin(a); out.T = g(4); out.v = g(10); out.row = ri; return out;
}
// how far round the shaft the swirl has carried a dot by then: quicker than dotAt, and never off by more than the gap between two fuel nozzles
export function turnAt(P, tau) {
  const D = P.D; let i = P.look[Math.min(1024, Math.max(0, Math.floor(tau / P.L * 1024)))]; while (i < P.n - 2 && D[(i + 1) * COL] < tau) i++;
  const o = i * COL; return D[o + 3] + (D[o + COL + 3] - D[o + 3]) * clamp((tau - D[o]) / (D[o + COL] - D[o]), 0, 1);
}
// when a path is at x (the first time), s
export function timeAt(P, x) { let a = 0, b = P.n - 1; if (x <= P.D[1]) return 0; while (b - a > 1) { const m = (a + b) >> 1; if (P.D[m * COL + 1] <= x) a = m; else b = m; } const xa = P.D[a * COL + 1], xb = P.D[b * COL + 1]; return mix(P.D[a * COL], P.D[b * COL], clamp((x - xa) / Math.max(1e-9, xb - xa), 0, 1)); }
