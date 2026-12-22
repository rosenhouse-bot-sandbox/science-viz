// What the pages say. Every number here is worked out by the model at the moment shown; nothing is typed in but the sentences.
import { at, look, phase, sunCovered, moonCovered, earthShadow, shadowMiss, dot, norm, D, H, RE } from './astro.js?v=6378c046';
import { PLACES } from './places.js?v=6378c046';
import { seaLevel } from './tides.js?v=6378c046';
import { dayLength, say } from './tape.js?v=6378c046';
import { between } from './almanac.js?v=6378c046';
const { abs, round, floor, max, min } = Math;
export const FULL = ['Solar system', 'Earth’s year', 'Earth and Moon', 'Earth', 'Coast', 'Beach'];
export const day = (t, p) => say(t, p.tz, { month: 'short', day: 'numeric', year: 'numeric' }), clock = (t, p) => say(t, p.tz, { hour: 'numeric', minute: '2-digit' });
export const meters = (z) => (abs(z) < .05 ? '0.0' : (z < 0 ? '−' : '+') + abs(z).toFixed(1)) + ' m';
const long = (hours) => { const m = round(hours * 60); return `${floor(m / 60)} h ${m % 60} min`; };
const wait = (ms) => { const s = max(0, round(ms / 1000)); return s < 60 ? `${s} s` : s < 3600 ? `${floor(s / 60)} min ${s % 60} s` : `${floor(s / 3600)} h ${round(s % 3600 / 60)} min`; };
const ABOVE = {
  cadiz: 'An old walled port at the end of a long, thin strip of land.', coruna: 'The Tower of Hercules is a Roman lighthouse, and it still works.', sydney: 'The harbor is a river valley that the sea filled.',
  eastport: 'The sea rises and falls much farther here than at the other beaches.', galveston: 'A long, low island of sand off the coast of Texas.', tahiti: 'Point Venus is on a volcanic island. That is why its sand is black.',
};
export const kindOf = (e) => e.body + e.kind;
export const eventText = (e) => (e.body === 'sun' ? (e.kind === 'total' ? 'Sun all covered' : e.kind === 'ring' ? 'Ring of Sun' : `Sun ${pct(e.cov)} covered`) : e.kind === 'total' ? 'Red Moon' : `Moon ${pct(e.cov)} in shadow`);
export const pct = (x) => (x >= .99999 ? 100 : min(99, floor(x * 100 + 1e-9))) + '%';
const SHAPES = [[8, 'New Moon'], [82, 'Thin Moon, growing'], [98, 'Half Moon, growing'], [172, 'Nearly full, growing'], [188, 'Full Moon'], [262, 'Past full, shrinking'], [278, 'Half Moon, shrinking'], [352, 'Thin Moon, shrinking'], [361, 'New Moon']];
export const shape = (t) => SHAPES.find(([a]) => phase(t).angle < a)[1];
const eventNow = (id, t) => between(id, t - 6 * H, t + 6 * H, .005).find((e) => t >= e.from && t <= e.to);
// The next time the sea stops rising or falling, and how far it moves in the day around now.
function turn(p, t) { const f = (q) => seaLevel(p.gauge, q), up = f(t + 6e4) > f(t); let a = t; while (a < t + 26 * H && f(a + 6e5) > f(a) === up) a += 6e5; let lo = 9, hi = -9; for (let q = t - 12.4 * H; q <= t + 12.4 * H; q += 12e5) { const z = f(q); lo = min(lo, z); hi = max(hi, z); } return { up, at: a + 3e5, range: hi - lo, z: f(t), lo, hi }; }
export function caption(z, id, t) {
  const p = PLACES[id], stop = round(z);
  if (stop === 0) return ['Earth is in the blue circle', 'Everything is drawn at its true size, so Earth is far too small to see from here.'];
  if (stop === 1) {
    const o = at(t), lean = Math.asin(dot(norm(o.sun), o.earth[2])) / D * Math.sign(p.lat), h = long(dayLength(id, t));
    return ['One lap is a year', abs(lean) < 5 ? `Earth leans neither toward the Sun nor away. ${p.short} gets ${h} of daylight.` : `${p.short}’s half of Earth leans ${lean > 0 ? 'toward' : 'away from'} the Sun, so its days are ${lean > 0 ? 'long' : 'short'}: ${h}.`];
  }
  if (stop === 2) {
    const a = phase(t).angle, s = earthShadow(t), miss = shadowMiss(t);
    if (a < 8 || a > 352) { const o = at(t), near = miss < RE + 34e5; return dot(o.moon, o.sun) > 0 && near ? ['The Moon’s shadow lands on Earth', 'People under it see the Moon cover the Sun.'] : ['New Moon', `Its shadow misses the middle of Earth by ${(round(miss / 1e6) * 1000).toLocaleString('en-US')} km. The Moon’s path is tipped, so most months it misses.`]; }
    if (a > 172 && a < 188) return moonCovered(t) > 0 ? ['The Moon is in Earth’s shadow', 'It turns red. Everyone on the night side can see it.'] : ['Full Moon', s.off < s.pen + 17e5 ? 'It is close to Earth’s shadow.' : 'It passes above or below Earth’s shadow. Most months it does.'];
    return [shape(t), 'The Sun always lights half of the Moon. From Earth we see only part of that half.'];
  }
  if (stop === 3) {
    if (shadowMiss(t) < RE + 34e5 && dot(at(t).moon, at(t).sun) > 0) return ['The Moon’s shadow is on Earth', 'People inside it see the Moon cover some of the Sun. In the dark middle, it covers the most.'];
    const h = look(p, t, 'sun').alt; return [h > 6 ? `Day in ${p.short}` : h < -6 ? `Night in ${p.short}` : look(p, t + 6e5, 'sun').alt > h ? `Sunrise in ${p.short}` : `Sunset in ${p.short}`, `Earth turns once a day. That carries ${p.short} from light to dark and back.`];
  }
  const e = eventNow(id, t), c = e && e.body === 'sun' ? sunCovered(p, t) : 0, m = e && e.body === 'moon' ? moonCovered(t) : 0;
  if (stop === 4) return e && c > .02 ? [`Sun ${pct(c)} covered`, c > .99999 ? 'It is dark here, and light all around the edge.' : 'The Moon’s shadow is passing over.'] : [p.name, ABOVE[id]];
  if (c > .99999) return ['The Sun is all covered', `It comes back in ${wait(e.deepTo - t)}.`];
  if (e && e.kind === 'ring' && t >= e.deepFrom && t <= e.deepTo) return ['A ring of Sun', 'The Moon is a little too far away to cover all of it.'];
  if (c > .005) return [`Sun ${pct(c)} covered`, e.kind === 'total' && t < e.deepFrom ? `The Moon covers all of it in ${wait(e.deepFrom - t)}.` : 'The Moon is in front of it.'];
  if (m > .99999) return ['The Moon turns red', 'Earth is between it and the Sun. The red light has come through the edge of our air.'];
  if (m > .005) return ['Earth’s shadow is on the Moon', `${pct(m)} of it is in the dark part.`];
  const q = turn(p, t), mins = q.at - t, soon = mins < 25 * 6e4, name = soon ? (q.up ? 'High tide' : 'Low tide') : q.up ? 'The tide is coming in' : 'The tide is going out';
  return [name, q.range < 1 ? `The sea moves only ${q.range.toFixed(1)} m here all day.` : `Today it goes from ${meters(q.lo)} to ${meters(q.hi)}. ${soon ? '' : `It turns at ${clock(q.at, p).replace(' ', '\u00a0')}.`}`.trim()];
}
export function numbers(z, id, t) {      // three numbers under the caption: name, value
  const p = PLACES[id], s = look(p, t, 'sun'), m = look(p, t, 'moon'), up = seaLevel(p.gauge, t + 6e5) > seaLevel(p.gauge, t), c = sunCovered(p, t), k = moonCovered(t);
  return [[up ? 'Tide, rising' : 'Tide, falling', meters(seaLevel(p.gauge, t))], c > .005 && s.alt > -1 ? ['Sun covered', pct(c)] : k > .005 && m.alt > -1 ? ['Moon in shadow', pct(k)] : ['Moon lit', round(phase(t).lit * 100) + '%'], ['Daylight', long(dayLength(id, t)).replace(' min', '').replace(' h ', ':').replace(/:(\d)$/, ':0$1') + ' h']];
}
export const NOTES = [
  'The paths are drawn to scale. The planets are drawn as dots, because at this scale they are too small to see.', 'Gold is where the days are long at this beach, and blue is where they are short. The round picture of Earth is magnified.', 'Sizes and distances are drawn to scale. The rings show where Earth and the Moon are. Round pictures are magnified, without the glow of the sky.', 'Stars and city lights are drawn brighter than they look. Round pictures are magnified, without the glow of the sky.',
  'The coast, hills and landmarks are where they really are. Single houses and trees are made up.', 'The land, landmarks, light and tide are worked out from measurements. The sand, single houses, trees, boats and posts are made up. The rings on the posts are 1 m apart. Nights are drawn brighter than they look, and round pictures are magnified, without the glow of the sky.'];
