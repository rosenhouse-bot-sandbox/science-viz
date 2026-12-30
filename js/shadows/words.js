// Colored shadows: every sentence and number on the page. Numbers and color names come from the model.
import * as M from './model.js?v=caeb45ee';
import { SETS, standsFor } from './flight.js?v=caeb45ee';
export const STOPS = ['Chip', 'Lamp', 'Room', 'Shadows', 'Wall'];
export const num = (v) => Math.round(v).toLocaleString('en-US'), about = (v, d = 2) => (v < 1 ? '0' : num(+v.toPrecision(d)));
const list = (a) => (a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`), cap = (s) => s[0].toUpperCase() + s.slice(1);

// The name of a color, from its lightness, colorfulness and hue. a: how much of each lamp's light there is.
const HUES = [[10, 'pink'], [42, 'red'], [76, 'orange'], [118, 'yellow'], [136, 'yellow-green'], [168, 'green'], [222, 'cyan'], [276, 'blue'], [322, 'violet'], [352, 'magenta'], [361, 'pink']];
export function colorName(a) { const [l, c, h] = M.lch(a); return l < 0.32 ? 'black' : c < 0.045 ? (l > 0.8 ? 'white' : 'gray') : (c < 0.14 && l > 0.6 ? 'pale ' : '') + HUES.find(([to]) => h < to)[1]; }

// What each lamp does at the chosen place: 'on' reaches it, 'part' reaches it in part, 'cut' is blocked, 'off' is switched off
export const stateOf = (open, on) => open.map((o, i) => (on[i] < 0.02 ? 'off' : o > 0.96 ? 'on' : o < 0.04 ? 'cut' : 'part'));
const named = (state, kind) => state.map((s, i) => (s === kind ? M.LAMPS[i].name : '')).filter(Boolean), lamps = (n) => `the ${list(n)} lamp${n.length > 1 ? 's' : ''}`;
export function caption(i, o) {
  const { state, a, lamp } = o, plain = !state.includes('cut') && !state.includes('part'), whole = (v) => { const m = Math.max(...v); return m > 0.03 ? v.map((q) => q / m) : v; }, look = colorName(plain ? whole(a) : a), on = named(state, 'on'), part = named(state, 'part'), cut = named(state, 'cut'), off = named(state, 'off'), lit = [...on, ...part], l = M.LAMPS[lamp];
  if (i < 2 && o.on[lamp] < 0.02) return [`The ${l.name} lamp is off`, i ? 'No current runs through its chip, so no light comes out.' : 'No current runs through the chip, so no electrons meet holes, and no light is made.'];
  if (i === 0) return ['An electron gives up energy as light', `An electron (dot) drops into a hole (ring) and gives up ${M.drop(lamp).toFixed(2)} electron volts. This energy leaves as one photon: light of ${l.nm} nm, which we see as ${l.name}.`];
  if (i === 1) return [`One chip makes all the ${l.name} light`, 'It is a crystal 1 mm wide. The mirror and the glass aim its photons (streaks) at the wall. The other lamps’ crystals have a different makeup, and give light of other wavelengths.'];
  if (off.length === 3) return ['The lamps are off', i === 4 ? 'No photons land here.' : 'Slide a lamp up to light the wall.'];
  if (i === 2) {
    const wall = colorName(whole(o.wall)), n = 3 - off.length;      // a white wall with less light on it is still seen as white
    return [`${['One lamp lights', 'Two lamps light', 'Three lamps light'][n - 1]} one wall`, `The sheet shows the light in one thin slice of air. ${n === 1 ? 'Behind the person there is none.' : `Where light from ${n === 2 ? 'both' : 'all three'} lamps meets, it looks ${wall}.`} Drag the hand, or press the wall to move the slice.`];
  }
  if (i === 3) {
    if (!lit.length) return ['This shadow looks black', `The person blocks ${lamps(cut)} here${off.length ? ', and no other lamp is on' : ''}. Almost no light is left.`];
    if (!cut.length && !part.length) return [`No shadow here: it looks ${look}`, `${cap(list(on))} light ${on.length > 1 ? 'reach' : 'reaches'} this place. ${on.length > 1 ? `We see the mix as ${look}.` : ''}`.trim()];
    if (part.length) return [`This soft edge looks ${look}`, `From here, the person hides part of ${lamps(part)}${cut.length ? ` and all of ${lamps(cut)}` : ''}. A lamp is not a point, so its shadow has a soft edge.`];
    return [`This shadow looks ${look}`, `The person blocks ${lamps(cut)} here. ${cap(list(on))} light still ${on.length > 1 ? 'reach' : 'reaches'} the wall${on.length > 1 ? `, and the mix looks ${look}` : ''}.`];
  }
  if (!lit.length) return ['Almost nothing lands here', `The person blocks ${lamps(cut)}${off.length ? ', and no other lamp is on' : ''}. The few photons that come have bounced off the room first.`];
  return [lit.length === 1 ? `Nearly all the light here is ${lit[0]}` : `${lit.length === 3 ? 'All three' : cap(list(lit))} make this ${look}`, `Each streak ${o.one ? 'is one photon' : 'stands for many photons'}. It lights a speck of paint where it lands. Almost all of these photons come from ${lamps(lit)}.`];
}
const pct = (s, o) => (s === 'off' ? 'off' : `${Math.round(100 * o)}%`);
export const numbers = (i, o) => (i < 2 ? [[`${M.LAMPS[o.lamp].nm} nm`, 'from crest to crest in air'], [`${Math.round(M.LAMPS[o.lamp].nm / M.INDEX[o.lamp])} nm`, `in the crystal, where light is ${M.INDEX[o.lamp].toFixed(1)} times slower`], [`${M.drop(o.lamp).toFixed(2)} eV`, 'of energy from each electron']]
  : i < 4 ? M.LAMPS.map((l, k) => [pct(o.state[k], o.open[k]), o.state[k] === 'off' ? `the ${l.name} lamp` : `of the ${l.name} lamp in view from here`])
    : M.LAMPS.map((l, k) => [o.state[k] === 'off' ? '0' : `${about(o.a[k] * M.RAIN[k] * 1e-6 / 1e9)} billion`, `${l.name} photons a second on each square mm`]));
const many = (v) => (v >= 1e6 ? `${+(v / 1e6).toPrecision(2)} million` : num(+v.toPrecision(1)));
export const note = (i, lamp) => [
  `This is a flat cut through the chip. From left to right: a mirror, the side with the holes (rings, places where an electron is missing), the thin layer where electrons (dots) meet them, the rest of the crystal, and clear silicone. The wave is worked out from Maxwell’s equations, in this flat cut only. It is bright where the light’s electric field points one way and dark where it points the other. We show one electron at a time. In the whole chip, about ${about(M.FALLS[lamp] * 1e-15)} give up their energy every femtosecond. The layers are typical of thin LEDs. Real ones vary.`,
  `The near half of the lamp is cut away. Each streak stands for about ${many(standsFor(SETS[1], 1))} photons. The size and shape of the lamp are our choice.`,
  `Drawn after a museum exhibit called Shadow Play. The sheet’s color is the mix of light there. You would not see it in clean air, and near the lamps the light is much brighter than we draw it. Each streak stands for about ${many(standsFor(SETS[0], 2))} photons, and only those near the sheet are drawn. The lamps have the colors of ordinary LEDs. Their size, spacing and brightness are our choice.`,
  `The sheet is the same thin slice of air as at Room. Each line runs straight from a lamp toward the place in the ring, and ends where the person blocks it. Each streak stands for about ${many(standsFor(SETS[5], 3))} photons. LED light is purer than any color a screen can show, so the strongest colors look paler here than on a real wall.`,
  'At the end of the slider, every photon that lands in this patch is drawn, as often as the lamps send them. The wall is drawn darker here, so that you can see the specks, and each speck stays lit for a moment. A photon does not look like a streak. The streak only shows its way. Photons from a blocked lamp have bounced off the room first. About 1 photon in 7 stays in the paint. The others leave in all directions, and some reach your eyes.',
][i];
export const chartWords = (i) => (i < 2 ? 'More energy makes a shorter wave. Shown as in air.' : 'The light at this place, by wavelength. Dashed: blocked.');
export const MIXES = [7, 3, 5, 6, 1, 2, 4, 0];      // the order of the buttons. 1 red, 2 green, 4 blue, added up
export const mixName = (bits) => (bits ? `Go to a place lit by ${list(M.LAMPS.map((l) => l.name).filter((_, i) => bits >> i & 1))}` : 'Go to a place that no lamp lights');
export const spanOfTime = (s) => { const [k, u] = [[1e-9, 'nanosecond'], [1e-12, 'picosecond'], [1e-15, 'femtosecond']].find(([k]) => s >= k * 0.95) || [1e-15, 'femtosecond'], v = +(s / k).toPrecision(2); return `${num(v) === String(v) || v >= 10 ? num(v) : v} ${u}${v === 1 ? '' : 's'}`; };
export const span = (m) => { const p = (v) => String(+v.toPrecision(2)); return m >= 0.3 ? `${p(m / 0.3048)} ft` : m >= 0.02 ? `${p(m / 0.0254)} in` : m >= 1e-3 ? `${p(m * 1e3)} mm` : m >= 1e-6 ? `${p(m * 1e6)} µm` : `${p(m * 1e9)} nm`; };
