// Jet engine: every sentence and number on the page. Numbers come from the model.
import * as M from './model.js?v=4462cdc8';
const F = (K) => K * 9 / 5 - 459.67, num = (v) => Math.round(v).toLocaleString('en-US').replace('-', '−'), about = (v, to) => num(Math.round(v / to) * to);
const MPH = 2.236936, LBF = 0.2248089, HP = 745.7;
const C = M.CYCLE, hpt = M.rowOf('hpt'), ngv = M.rowOf('ngv'), hr1 = M.rowOf('hr1');
export const FACTS = {
  mph: M.V0 * MPH, push: M.THRUST * LBF, around: C.Fb / C.F, squeeze: C.Pt3 / C.Pt25, squeezed: C.Pt3 / C.Pt0,
  outF: F(C.Tt3), flameF: F(M.T_FLAME), gasF: F(C.Tt4), fuelLb: M.M_FUEL * 2.20462 * 60, skip: 1 - M.DOME,
  gas: (() => { const f = M.flowAt('core', ngv.te(0.5) + 0.002), r = M.layerR(ngv, 0.5, ngv.te(0.5)); return Math.hypot(f.cx, ngv.K(0.5) / r) * MPH; })(),
  blade: hpt.om * M.layerR(hpt, 0.5, 1.795) * MPH, tips: hr1.om * M.layerR(hr1, 1, hr1.le(1)) * MPH, each: M.POWER.hpt / hpt.n / HP,
};
// how long the air takes from the front of the fan to the end of the core, ms (read off the paths once they are made)
export const through = (paths) => { const a = paths.filter((p) => p.stream === 'core'); let s = 0, w = 0; for (const p of a) { s += p.kg * (M.timeAt(p, M.X.coreOut) - M.timeAt(p, 0)); w += p.kg; } return s / w * 1000; };

export const STOPS = ['Plane', 'Engine', 'Compressor', 'Burner', 'Turbine'];
export const caption = (i, ms) => [
  [`Cruising at ${num(M.FEET)} feet`, `The airplane is doing ${num(FACTS.mph)} mph. Each engine pushes with about ${about(FACTS.push, 100)} pounds. Slide Zoom to go inside. Time slows down as you go in.`],
  ['The core powers the fan', `The fan blows air out the back, which pushes the airplane. Most of the air goes around the core. The rest goes through it and burns fuel to turn the fan.${ms ? ` That trip takes ${num(ms)} milliseconds.` : ''}`],
  ['Nine rings squeeze the air', `The violet blades spin and fling the air sideways. The gray vanes behind them straighten it out. Each ring squeezes the air a little more. Squeezing also heats it, to ${about(FACTS.outF, 10)} °F.`],
  ['Fuel burns in the squeezed air', `${M.CUPS === 20 ? 'Twenty' : M.CUPS} nozzles spray fuel. The flame is hotter than the melting point of the metal around it. So two thirds of the air goes around the outside and comes in through the holes. That air cools the gas before the turbine.`],
  ['The gas pushes the blades', `The gray vanes turn the hot gas sideways. The violet blades turn it back, and that pushes them. Each of the ${hpt.n} blades takes ${num(FACTS.each)} horsepower from the gas. That power turns the compressor.`],
][i];
export const numbers = (i) => [
  [[`${num(M.FEET)} ft`, 'altitude'], [`${num(FACTS.mph)} mph`, 'airspeed'], [`${about(FACTS.push, 100)} lb`, 'push from each engine']],
  [[`${about(M.RPM1, 10)}`, 'turns a minute, fan'], [`${about(M.RPM2, 10)}`, 'turns a minute, core'], [`${num(FACTS.around * 100)}%`, 'of the push is from air that skips the core']],
  [[`${FACTS.squeeze.toFixed(1)}×`, 'the pressure, across these nine rings'], [`${about(FACTS.outF, 10)} °F`, 'air coming out'], [`${about(FACTS.tips, 10)} mph`, 'tips of the first blades']],
  [[`${about(FACTS.flameF, 100)} °F`, 'in the flame'], [`${about(FACTS.gasF, 10)} °F`, 'at the turbine'], [`${num(FACTS.fuelLb)} lb`, 'of fuel a minute, one engine']],
  [[`${about(FACTS.gas, 10)} mph`, 'gas leaving the vanes'], [`${about(FACTS.blade, 10)} mph`, 'blades'], [`${about(M.POWER.hpt / HP, 100)} hp`, 'from this one ring']],
][i];
export const note = (i) => [
  'A plain airplane the size of a Boeing 737-800.',
  'The near half of the cover and casing is left out, with the air between them. Each dot is a gram of air. Only air that goes through the engine is drawn. Blades too fast to see are a blur.',
  'The casing that holds the vanes is left out on this side. Three green rings behind the fan have already squeezed the air some. Each dot is now less air. Air also slows at the walls, which is not drawn.',
  'The outer wall of the burner is left out on this side. Real flames flicker and swirl far more. A pink dot is far less fuel than a white dot is air, or there would be too few to see.',
  'The casing is left out on this side. Real vanes and blades are hollow, with cooler air blown through them. That is not drawn.',
][i];
export const LABELS = [
  // z: the zooms it shows at; at: the place it points to; d: where the words go, as a part of the picture's height
  { z: [-0.2, 0.62], text: 'Engine', sub: 'one under each wing', at: [0.25, -0.96, 0.25], d: [-0.05, 0.15] },
  { z: [0.92, 1.42], text: 'Fan', sub: 'blows the air back', at: [0.08, 0.52, 0.45], d: [-0.17, -0.20], side: 'r' },
  { z: [0.92, 1.42], text: 'Air that goes around', at: [0.95, -0.69, -0.06], d: [-0.12, 0.15] },
  { z: [0.92, 1.42], text: 'Compressor', sub: 'squeezes the air', at: [1.18, 0.16, 0.24], d: [-0.10, -0.36] },
  { z: [0.92, 1.42], text: 'Burner', sub: 'heats it', at: [1.62, -0.16, 0.25], d: [0.05, 0.34] },
  { z: [0.92, 1.42], text: 'Turbine', sub: 'turns the compressor', at: [1.795, 0.10, 0.33], d: [0.10, -0.32] },
  { z: [0.92, 1.42], text: 'Fan’s turbine', sub: 'turns the fan', at: [2.08, -0.04, 0.44], d: [0.16, 0.14] },
  { z: [1.70, 2.45], text: 'Spinning blades', at: [0.984, 0.12, 0.2826], d: [-0.02, -0.17] },
  { z: [1.70, 2.45], text: 'Fixed vanes', at: [1.1513, -0.0256, 0.2927], d: [0.06, 0.27] },
  { z: [2.72, 3.40], text: 'Fuel nozzle', at: [1.521, 0.0532, 0.3358], d: [-0.07, -0.26], side: 'r' },
  { z: [2.72, 3.40], text: 'Flame', at: [1.60, 0.048, 0.301], d: [0.06, -0.24] },
  { z: [2.72, 3.40], text: 'Air holes', at: [1.655, -0.066, 0.258], d: [0.06, 0.20] },
  { z: [3.72, 4.10], text: 'Fixed vanes', at: [1.748, 0.012, 0.353], d: [-0.05, -0.27], side: 'r' },
  { z: [3.72, 4.10], text: 'Turbine blades', at: [1.795, -0.006, 0.356], d: [0.10, -0.25] },
];
// what one second on the screen is in the engine
export function timeText(slow) {
  if (slow < 1.05) return 'one second, real time';
  const ms = 1000 / slow, p = +ms.toPrecision(2); return ms >= 999 ? 'one second' : `${+p} millisecond${p === 1 ? '' : 's'}`;
}
export const slowText = (slow) => (slow < 1.05 ? 'real time' : `slowed ${slow < 9.95 ? +slow.toPrecision(2) : num(+slow.toPrecision(2))} times`);
export { num, F };
