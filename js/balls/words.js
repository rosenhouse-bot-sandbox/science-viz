// Floating balls: every sentence and number on the page. Numbers come from the model.
import * as M from './model.js?v=2f7cc713';
import { MARK } from './dots.js?v=2f7cc713';
const num = (v) => Math.round(v).toLocaleString('en-US'), about = (v, d = 2) => num(+v.toPrecision(d)), OZ = 1 / (0.45359237 * 9.80665 / 16);      // ounces of push in a newton
export const FACTS = { ounces: M.WEIGHT * OZ, oneIn: Math.round(M.ONE_IN), fast: M.FAST * M.MPH, hits: M.HITS * 1e-12 * 1e-9 / 1e6 };
export const STOPS = ['Exhibit', 'Air', 'Skin', 'Molecules'];
const ONE = 'Each dot is one molecule picked out of a great many, drawn far larger than life. It drifts with the air and wanders because others hit it.';
export const upText = (o) => (o.up < o.n ? `${o.up} of ${o.n} up` : `${Math.floor(o.time)} s up`);
// o: { n: balls, up: how many are in the stream, here: pressure at the lowest point of the lower ball against the room's, as a share }
export function caption(i, o) {
  if (i === 0) {
    if (o.up < o.n) return [o.n - o.up > 1 ? 'They fell' : 'One fell', 'Drag it back over the tube. Or press the number again, and every ball goes back.'];
    if (o.n === 3) return ['Can you keep three up?', 'Each ball takes some of the stream, so less is left for the one above. Give them plenty of air, and catch a ball before it falls out.'];
    return [o.n > 1 ? 'Why don’t they fly away?' : 'Why doesn’t it fly away?', `The stream gets slower as it rises, so it pushes less higher up. ${o.n > 1 ? 'Each ball sits' : 'The ball sits'} where the push equals its weight. Drag a ball aside and let go.`];
  }
  if (i === 1) return ['The room’s air pushes the ball back', 'Drag a ball to one side. The stream bends round it, and the pressure there drops. The room’s air presses harder on the other side, so the ball goes back.'];
  if (i === 2) return ['The push comes from below', `The air under the ball slows down and turns aside. That raises the pressure here by ${pct(o.here)}, and this holds the ball up. The low pressure at the sides pulls evenly all round.`];
  return [`One extra hit in ${num(FACTS.oneIn)}`, `Take the whole ball. For every ${num(FACTS.oneIn)} molecules that hit it from above, ${num(FACTS.oneIn + 1)} hit it from below, and that one extra holds it up. Here at the very bottom the extra is larger, about one in ${about(1 / o.here)}.`];
}
const pct = (v) => `${(100 * v).toFixed(2)}%`;
export const oz = (newtons) => `${(newtons * OZ).toFixed(1)} oz`;
// o: also { time: seconds they have all been up, push: N on the lower ball, side: pressure at its side, thin: m, layer: speed 1 mm out }
export const numbers = (i, o) => [
  [[oz(M.WEIGHT), 'weight of a ball'], [`${(M.R * 200 / 2.54).toFixed(0)} in`, 'from side to side'], [`${Math.floor(o.best)} s`, `longest with ${['', 'one', 'two', 'three'][o.n]}`]],
  [[oz(M.WEIGHT), 'weight of a ball'], [oz(o.push), o.n > 1 ? 'push up on the lower one' : 'push up on it'], [`+${pct(o.over)}`, 'highest pressure on it']],
  [[`+${pct(o.here)}`, 'pressure here'], [`${num(o.speed)} mph`, 'air on its way up'], [`${(o.thin * 1000).toFixed(1)} mm`, 'air slowed by the skin']],
  [[`${about(FACTS.fast, 3)} mph`, 'a molecule, on average'], [`${(M.FREE * 1e9).toFixed(0)} nm`, 'from one hit to the next'], [`${FACTS.hits.toFixed(1)} million`, 'hits on 1 µm² each ns']],
][i];
// slice: how thick a slice of air is drawn with every molecule in it, m, or 0
export const note = (i, slice = 0) => [
  'Drawn after a museum exhibit. How the balls move is fitted to lab measurements of one ball, to a film of the exhibit and to a flow simulation.',
  'Each streak is a bit of air. The room’s air is shown only in a thin slice through the middle. Slow air gets a longer streak than its speed gives, and the room is drawn darker.',
  ONE,
  slice ? `This is a slice of air ${(slice * 1e9).toFixed(0)} nm thick, with every molecule in it. They are drawn as balls, blurred by their motion. The ball’s own atoms, chlorine in green, are placed at random and held still.` : ONE,
][i];
export const keysAt = (z) => (z < 0.5 ? [] : z < MARK ? ['high', 'low'] : ['n2', 'o2', 'ar', 'skin']);
// what one second on the screen is
const UNITS = [[1, 'second'], [1e-3, 'millisecond'], [1e-6, 'microsecond'], [1e-9, 'nanosecond'], [1e-12, 'picosecond']];
export function timeText(slow) { if (slow < 1.05) return 'one second, real time'; const s = 1 / slow, [k, name] = UNITS.find(([k]) => s >= k * 0.9995) || UNITS[4], p = +(s / k).toPrecision(2); return `${p} ${name}${p === 1 ? '' : 's'}`; }
export function slowText(slow) { if (slow < 1.05) return 'real time'; const p = +slow.toPrecision(2); if (p < 1e6) return `slowed ${num(p)} times`; const [k, name] = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']].find(([k]) => p >= k) || [1e6, 'million']; return `slowed ${+(p / k).toPrecision(2)} ${name} times`; }
export { num };
