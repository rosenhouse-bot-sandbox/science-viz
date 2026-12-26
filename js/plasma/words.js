// Plasma globe: every sentence and number on the page. Numbers come from the model.
import * as M from './model.js?v=c81e4d9c';
const num = (v) => Math.round(v).toLocaleString('en-US'), about = (v, d = 2) => num(+v.toPrecision(d)), MPH = 2236.936, one = (v) => v.toFixed(1);
export const FACTS = { volts: M.KILOVOLTS * 1000, cycles: M.KHZ * 1000, mA: M.MILLIAMPS, cycle: M.PERIOD, cross: M.CROSS, tip: M.SPEED_KMS * MPH, drift: M.DRIFT_KMS * MPH, oneIn: M.ONE_IN, lit: M.XE.lit, free: M.XE.free, nm: M.XE.line };
export const STOPS = ['Globe', 'One flash', 'Tip', 'Atom'];
export const TRIES = M.ENERGIES.map((e) => ({ eV: e, text: `${e} eV` }));
export function caption(i, o) {
  if (i === 0) return o.finger ? ['The current goes through the glass to you', `The voltage on the ball swings up and down ${num(FACTS.cycles)} times a second. A voltage that changes this fast drives a current through glass. It flows into you more easily than into the air, so the streamer goes to your finger.`]
    : ['Touch the glass', `${o.keys ? 'Press the arrow keys to put a finger on the globe and move it. A streamer jumps to it.' : 'Press anywhere on the globe, and a streamer jumps to your finger.'} Each streamer warms the gas around it. Warm gas rises and carries the streamer up.`];
  if (i === 1) return [`It flashes ${num(FACTS.cycles)} times a second`, 'Each time the voltage jumps, a bright tip runs from the ball to the glass. Then the streamer goes dark. The next tip takes the same path, so your eye sees a steady line.'];
  if (i === 2) return ['The tip frees electrons as it goes', 'The tip pulls in electrons from the gas ahead. On the way they hit atoms and knock more electrons off. The gas just ahead joins the streamer, and the tip moves on.'];
  return { bounce: ['Too slow to change the atom', `This electron has ${o.eV} eV of energy. A xenon atom cannot take in so little, so the electron bounces off and keeps nearly all of it.`],
    light: ['Fast enough to make light', `The atom takes in ${one(FACTS.lit)} eV, and one of its electrons moves farther out. When that electron falls part of the way back, the atom gives off light at ${num(FACTS.nm)} nanometers. We see it as blue.`],
    free: ['Fast enough to knock an electron off', `It takes ${one(FACTS.free)} eV to pull an electron off a xenon atom. Now two electrons are loose, and each can hit more atoms.`] }[M.outcome(o.eV)];
}
export const numbers = (i, o) => [
  [[`${num(FACTS.volts)} V`, 'on the ball, at most'], [`${num(FACTS.cycles)}`, 'cycles a second'], [`${num(FACTS.mA)} mA`, 'through a streamer to a finger']],
  [[`${num(FACTS.cycle)} µs`, 'from one flash to the next'], [`${num(FACTS.cross)} µs`, 'straight from the ball to the glass'], [`${about(FACTS.tip)} mph`, 'speed of the tip']],
  [[`${num(M.WIDE * 10)} mm`, 'width of a streamer'], [`1 in ${num(FACTS.oneIn / 1e6)} million`, 'atoms has lost an electron'], [`${about(FACTS.drift)} mph`, 'electrons, toward the ball']],
  [[`${o.eV} eV`, 'this electron'], [`${one(FACTS.lit)} eV`, 'lights xenon up'], [`${one(FACTS.free)} eV`, 'pulls an electron off']],
][i];
export const note = (i) => [
  'Drawn like a museum globe, at the size and with the numbers of a tabletop globe measured at Princeton. The gas is neon with some xenon. How the gas swirls is made up.',
  'As time slows, less of the room’s light reaches the camera in each picture, so the room gets darker.',
  'Each dot stands for a great many. The share of atoms that lost an electron is far smaller than it looks. The number of electrons left over for the next flash is a guess.',
  'The colors mark the kind of atom. Real electrons usually pass hundreds of atoms before they hit one. The share of xenon was not measured.',
][i];
export const KEYS = [[['xe', 'xenon’s light'], ['ne', 'xenon’s and neon’s light together']], [['xe', 'xenon’s light'], ['ne', 'xenon’s and neon’s light together']], [['e', 'electron'], ['ion', 'atom that lost one'], ['whole', 'whole atoms']], [['e', 'electron'], ['xenon', 'xenon atom'], ['neon', 'neon atom'], ['ion', 'atom that lost one']]];
export const chartWords = (i) => (i < 3 ? 'One cycle. The line is the voltage on the ball, and the blue area is the light.' : 'The energy it takes to light up an atom, or to pull an electron off.');
export const SKIPS = { pulse: 'the next flash', light: 'when it gives off light', free: 'when an electron comes back', next: 'the next electron' };
// what one second on the screen is
export function timeText(slow) {
  if (slow < 1.05) return 'one second, real time'; const s = 1 / slow, u = [[1, 'second'], [1e-3, 'millisecond'], [1e-6, 'microsecond'], [1e-9, 'nanosecond'], [1e-12, 'picosecond'], [1e-15, 'femtosecond']], [k, name] = u.find(([k]) => s >= k * 0.9995) || u[5], p = +(s / k).toPrecision(2); return `${p} ${name}${p === 1 ? '' : 's'}`;
}
export function slowText(slow) {
  if (slow < 1.05) return 'real time'; const p = +slow.toPrecision(2); if (p < 1e6) return `slowed ${num(p)} times`; const [k, name] = [[1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']].find(([k]) => p >= k); return `slowed ${+(p / k).toPrecision(2)} ${name} times`;
}
export { num };
