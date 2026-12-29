// Colored shadows: every sentence and number on the page. Numbers and color names come from the model.
import * as M from './model.js?v=99e01544';
export const STOPS = ['Room', 'Shadows', 'Eye', 'Cones'];
export const num = (v) => Math.round(v).toLocaleString('en-US'), about = (v, d = 3) => (v < 1 ? '0' : num(+v.toPrecision(d)));
const list = (a) => (a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`), cap = (s) => s[0].toUpperCase() + s.slice(1);

// The name of a color, from its lightness, colorfulness and hue. a: how much of each lamp's light there is.
const HUES = [[10, 'pink'], [42, 'red'], [76, 'orange'], [118, 'yellow'], [168, 'green'], [222, 'cyan'], [276, 'blue'], [322, 'violet'], [352, 'magenta'], [361, 'pink']];
export function colorName(a) { const [l, c, h] = M.lch(a); return l < 0.32 ? 'black' : c < 0.045 ? (l > 0.8 ? 'white' : 'gray') : (c < 0.14 && l > 0.6 ? 'pale ' : '') + HUES.find(([to]) => h < to)[1]; }

// What each lamp does at the place looked at: 'on' reaches it, 'part' reaches it in part, 'cut' is blocked, 'off' is switched off
export const stateOf = (open, on) => open.map((o, i) => (on[i] < 0.02 ? 'off' : o > 0.96 ? 'on' : o < 0.04 ? 'cut' : 'part'));
const named = (state, kind) => state.map((s, i) => (s === kind ? M.LAMPS[i].name : '')).filter(Boolean), lamps = (n) => `the ${list(n)} lamp${n.length > 1 ? 's' : ''}`;
export function caption(i, o) {
  const { state, a, one } = o, plain = !state.includes('cut') && !state.includes('part'), whole = (v) => { const m = Math.max(...v); return m > 0.03 ? v.map((q) => q / m) : v; }, look = colorName(plain ? whole(a) : a), on = named(state, 'on'), part = named(state, 'part'), cut = named(state, 'cut'), off = named(state, 'off'), lit = [...on, ...part];
  if (i === 0) {
    const wall = colorName(whole(o.wall));      // a white wall with less light on it is still seen as white
    if (off.length === 3) return ['The lamps are off', 'Slide a lamp up to light the wall.'];
    return [off.length === 2 ? `One lamp, ${wall} light` : `${off.length ? 'Two' : 'Three'} lamps shine on one wall`, `${off.length === 2 ? 'The wall looks' : 'Together, their light looks'} ${wall}. Drag the hand to move its shadows. Press the wall to choose where the person looks.`];
  }
  if (i === 1) {
    if (off.length === 3) return ['The lamps are off', 'Slide a lamp up to see the shadows.'];
    if (!lit.length) return ['This shadow looks black', `The person blocks ${lamps(cut)} here${off.length ? ', and no other lamp is on' : ''}. Almost no light is left.`];
    if (!cut.length && !part.length) return [`No shadow here: it looks ${look}`, `${cap(list(on))} light ${on.length > 1 ? 'reach' : 'reaches'} this place. ${on.length > 1 ? `Your eye sees the mix as ${look}.` : ''}`.trim()];
    if (part.length) return [`This soft edge looks ${look}`, `From here, the person hides part of ${lamps(part)}${cut.length ? ` and all of ${lamps(cut)}` : ''}. A lamp is not a point, so its shadow has a soft edge.`];
    return [`This shadow looks ${look}`, `The person blocks ${lamps(cut)} here. ${cap(list(on))} light still ${on.length > 1 ? 'reach' : 'reaches'} the wall${on.length > 1 ? `, and the mix looks ${look}` : ''}.`];
  }
  if (i === 2) return lit.length ? ['The eye makes a picture of the wall', `Light from the ${look} place enters all over the pupil. The front of the eye and the lens bend it back to one point. The picture is upside down.`] : ['Almost no light comes from here', 'The person looks at a black shadow. The rest of the wall still makes a picture on the back of the eye.'];
  if (!lit.length) return ['Almost nothing to catch', 'Very few photons come from this place. All three kinds of cones catch little, and it looks black.'];
  if (one) return [`One wavelength looks ${look} too`, `This is light of ${num(o.alone.nm)} nm only. The three kinds of cones catch almost the same as they did from the lamps, so it looks almost the same.`];
  return ['Three kinds of cones catch the light', `A cone cannot tell the wavelength of a photon it catches. The brain compares the three kinds, and this mix looks ${look}.${o.alone ? '' : ' No single wavelength looks the same.'}`];
}
const pct = (s, o) => (s === 'off' ? 'off' : `${Math.round(100 * o)}%`);
export const numbers = (i, o) => (i < 2 ? M.LAMPS.map((l, k) => [pct(o.state[k], o.open[k]), `of the ${l.name} lamp’s light gets here`])
  : i === 2 ? [[`${M.PUPIL} mm`, 'width of the pupil'], [`${(o.away / 0.3048).toFixed(1)} ft`, 'from the eye to this place'], [`1/${num(o.away * 1000 / M.FOCAL)}`, 'size of the picture in the eye']]
    : M.KINDS.map((k, n) => [about(o.catches[n]), `photons a second in each ${k} cone`]));
export const note = (i) => [
  'Drawn after a museum exhibit called Shadow Play. The lamps have the colors of ordinary red, green and blue LEDs. Their size, spacing and brightness are our choice. The thin lines show where light goes. You would not see them in clean air.',
  'LED light is purer than any color a screen can show, so the strongest colors look paler here than on a real wall.',
  'The head and the near side of the eye are cut away. Sizes are those of an average adult eye. The picture in the eye is drawn brighter than it is.',
  'The colors only mark the kind of cone. Real cones are clear, and so are the layers in front of them, which fade away here. A cone flashes when it catches a photon. Its steady glow shows how much it catches on average. The very middle of the retina has no S cones, so these are drawn as they are just beside it.',
][i];
export const chartWords = (i) => (i < 3 ? 'The light at this place, by wavelength in nanometers. Dashed: light that is blocked.' : 'Left: how likely each kind of cone is to catch a photon, by wavelength. Right: how much each kind catches, next to what it catches from the white wall.');
export const MIXES = [7, 3, 5, 6, 1, 2, 4, 0];      // the order of the buttons. 1 red, 2 green, 4 blue, added up
export const mixName = (bits) => (bits ? `Look at a place lit by ${list(M.LAMPS.map((l) => l.name).filter((_, i) => bits >> i & 1))}` : 'Look at a place that no lamp lights');
export const TIME = `${+(1e6 / M.SLOW).toPrecision(2)} microseconds`;
