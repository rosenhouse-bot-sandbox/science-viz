// One camera path from outside Neptune's orbit down to a person on a beach. Between two stops the distance shrinks by an even
// factor, and the camera closes in on the spot where the next stop's subject already is, so nothing is swapped on the way.
import { at, frame, look, RE, RS, AU, D, add, sub, mul, dot, len, norm, cross, rot, clamp, mix, smooth, planet } from './astro.js?v=6378c046';
import { PLACES } from './places.js?v=6378c046';
import { seaLevel } from './tides.js?v=6378c046';
import { ground } from './light.js?v=6378c046';
const { cos, sin, tan, atan, exp, log, max, min, PI, abs, hypot } = Math;
export const STOPS = ['Sun', 'Year', 'Moon', 'Earth', 'Coast', 'Beach'], SUN = 0, YEARS = 1, MOON = 2, EARTH = 3, COAST = 4, BEACH = 5;
//             how far off, and how much must fit: half its width and half its height, m
const SPEC = [{ d: 8.6e12, w: 4.5e12, h: 2.7e12 }, { d: 5.1e11, w: 1.70e11, h: 1.22e11 }, { d: 1.24e9, w: 4.65e8, h: 2.4e8 }, { d: 26e6, w: 8e6, h: 7.7e6 }, { d: 5.7e5, w: 2.6e5, h: 2.1e5 }, { d: 14 }];
const az = (a, e) => [cos(e) * cos(a), cos(e) * sin(a), sin(e)], NORTH = [0, 0, 1];
const slerp = (a, b, k) => { const w = Math.acos(clamp(dot(a, b), -1, 1)); if (w < 1e-5) return b; if (w > 3.1) return norm(add(mul(a, 1 - k), add(mul(b, k), mul(cross(NORTH, a), .5 * sin(PI * k))))); return norm(add(mul(a, sin((1 - k) * w) / sin(w)), mul(b, sin(k * w) / sin(w)))); };
export const homeDir = (p, t) => { const f = frame(p, t), s = norm(at(t).sun); return norm(add(f.u, mul(s, .35))); };      // over the place, leaning to the sunny side

const ident = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), cacheG = new Map();
function lightFor(id, t, dir) { const key = id, c = cacheG.get(key); if (c && c.t === t && abs(c.dir - dir) < .12) return c.g; const g = ground(PLACES[id], t, dir); cacheG.set(key, { t, dir, g }); return g; }

/* s: { z, id, t, time, az, pitch, fov (degrees, at the beach), orbit: [yaw, pitch], earthDir, side }
   box: { x, y, w, h: the view on the page; free: { x, y, w, h }: the part of it no panel covers }, CSS pixels
   beach: the loaded beach from render.js, or null */
export function view(s, box, beach) {
  const p = PLACES[s.id], o = at(s.t), i = min(4, Math.floor(s.z)), q = s.z - i, f = frame(p, s.t), F = box.free, fw = F.w / box.h, fh = F.h / box.h;
  const spot = mul(f.u, RE), way = (a) => add(mul(f.n, cos(a)), mul(f.e, sin(a))), land = beach && beach.land, stand = land ? beach.stand : p.hi + .3, tide = seaLevel(p.gauge, s.t);
  const heading = s.az * D, fwd = way(heading), right = cross(fwd, f.u), narrow = clamp(F.w / F.h, .5, 1.6), aside = s.side ?? mix(.55, 1.55, smooth(.8, 1.5, narrow));
  const stop = (k) => {
    if (k === SUN) return { at: o.sun, dir: turn(az(-60 * D, 30 * D), s.orbit, NORTH), up: NORTH };
    if (k === YEARS) return { at: o.sun, dir: turn(az(-78 * D, 33 * D), s.orbit, NORTH), up: NORTH };
    if (k === MOON) { let d = norm(cross(NORTH, norm(o.sun))); d = rot(d, NORTH, -14 * D); return { at: [0, 0, 0], dir: turn(norm(add(d, [0, 0, tan(13 * D)])), s.orbit, NORTH), up: NORTH }; }
    if (k === EARTH) return { at: [0, 0, 0], dir: turn(s.earthDir || homeDir(p, s.t), s.orbit, o.earth[2]), up: o.earth[2] };
    if (k === COAST) { const h = way(s.coast ?? 24 * D); return { at: spot, dir: norm(add(mul(f.u, .60), mul(h, -.80))), up: f.u }; }
    return { at: add(mul(f.u, RE + stand + 1.75), mul(right, aside)), dir: norm(add(mul(f.u, .085), mul(fwd, -1))), up: f.u };
  };
  const a = stop(i), b = stop(i + 1), A = SPEC[i], B = SPEC[i + 1], dist = exp(mix(log(A.d), log(B.d), q)), near = clamp((dist - B.d) / (A.d - B.d), 0, 1), e = i === 4 ? smooth(.45, 1, q) : smooth(0, 1, q);
  let dir = slerp(a.dir, b.dir, e), up = norm(add(mul(a.up, 1 - e), mul(b.up, e))), target = add(b.at, mul(sub(a.at, b.at), near));
  if (i === 1) { const w = near; target = mul(a.at, w); }
  const want = (S) => max(S.w / (S.d * fw), S.h / (S.d * fh)) * 1.02, tBeach = max(tan(s.fov * D / 2) / fh, tan(17 * D) / fw), tn = exp(mix(log(i === 5 ? tBeach : want(A)), log(i + 1 === 5 ? tBeach : want(B)), smooth(0, 1, q)));
  let pos = add(target, mul(dir, dist)), back = dir;
  const bw = i === 4 ? smooth(.82, 1, q) : 0;      // the last stretch: the camera comes down behind the person and lifts its eyes to the horizon
  if (i === 4) {
    const x = dot(pos, f.e), y = dot(pos, f.n), z = dot(pos, f.u) - RE, low = max((land && hypot(x, y) < 4000 ? land.height(x, y) : 0) + 1.5, tide + 1.6, bw > 0 ? stand + 1.2 : 0); if (z < low && z < 3000) pos = add(pos, mul(f.u, low - z));
    if (bw > 0) { const g = add(mul(fwd, cos(s.pitch * D)), mul(f.u, sin(s.pitch * D))); back = slerp(norm(sub(pos, target)), mul(g, -1), bw); up = f.u; } else back = norm(sub(pos, target));
  }
  const rt = norm(cross(up, back)), cam = { pos, back, right: rt, up: cross(back, rt) }, r = len(pos), alt = r - RE;
  const la = log(max(alt, 1)), gw = i >= 3 && s.z > 3 ? 1 - smooth(log(2.4e4), log(3.3e5), la) : 0, near_ = s.z > 3, g = near_ ? lightFor(s.id, s.t, heading) : null, sw = p.swell;
  const spaceExpo = s.z <= 2 ? 1 : s.z <= 3 ? mix(1, 1.15, q) : exp(mix(log(1.15), log(clamp((g ? g.lux / 1e5 : 1) ** -.12, 1.05, 4)), smooth(3, 4, s.z))), expo = g ? exp(mix(log(spaceExpo), log(g.expo), gw)) : spaceExpo, gnd = g ? 1 - smooth(2e4, 2.5e5, alt) : 0;
  let wet = -9; if (g) for (let k = 0; k <= 4; k++) wet = max(wet, seaLevel(p.gauge, s.t - k * 12e5)); wet += .06 + .45 * sw;
  const skyStars = g ? 1.5 * (1 - smooth(.8, 12, g.lux)) : 1.7, st = g ? mix(skyStars, 1.7, smooth(3e4, 9e4, alt)) : 1.7;
  return { x: box.x, y: box.y, w: box.w, h: box.h, t: s.t, beach: s.z > 3 ? beach : null, cam, fov: 2 * atan(tn) / D, shift: [(F.x + F.w / 2) / box.w * 2 - 1, 1 - (F.y + F.h / 2) / box.h * 2], dist, light: g, expo, gnd, gw, march: g ? smooth(log(2500), log(6000), la) : 1, tide, wet, time: s.time, look: [sin(heading), cos(heading)], turn: -heading, id4: ident,
    bloom: mix(.04, .5, smooth(2, 2.8, s.z)), sunB: 60, moonB: 1, corona: g ? smooth(.998, 1, g.covered) ** 2 * gw / expo : 0, nightB: mix(1, .3, smooth(3, 4, s.z)) / max(1, expo / 3.4), shade: mix(.004, .05, smooth(3, 4, s.z)), eclB: mix(.4, 1.1, gnd), moonG: 1 / (1 / (expo * .4) + 1 / 1.9), stars: st, blue: g ? g.night * .86 * gw : 0, alt, stand };
}
function turn(d, [yaw, pitch], up) { if (!yaw && !pitch) return d; const e = Math.asin(clamp(dot(d, up), -1, 1)), k = clamp(pitch, -1.45 - e, 1.45 - e); return rot(rot(d, up, yaw), cross(up, rot(d, up, yaw)), -k); }

// A round magnifier on the Sun or the Moon as seen from the beach.
export function lens(id, t, body, box) {
  const p = PLACES[id], l = look(p, t, body), f = frame(p, t), g = lightFor(id, t, 0), pos = mul(f.u, RE + 2), back = mul(l.dir, -1), right = norm(cross(f.u, back)), sun = body === 'sun';
  return { ...box, round: true, lens: true, t, beach: { p, pics: false }, cam: { pos, back, right, up: cross(back, right) }, fov: sun ? 1.5 : 1, shift: [0, 0], expo: 1, gnd: 1, march: 1, light: null, sunB: 1.15 * (1 + 7 * smooth(.985, .9985, g.covered) + 900 * smooth(.9983, .9998, g.covered) ** 2), sunT: [1, .60, .20], corona: smooth(.998, 1, g.covered) ** 2 * 1.1, moonB: sun ? 0 : 1.35, eclB: .85 / 2.2, nightB: sun ? 0 : 1.3, shade: 0, moonG: 1 / 1.5, stars: 0, bloom: .35, time: 0, tide: 0, wet: 0, dist: 1, id4: ident };
}
// Earth alone in a round picture, seen from direction `dir` with `up` upward: bigger than life, but turned and lit as it is.
export function ball(t, dir, up, box) {
  const right = norm(cross(up, dir)), dist = 60 * RE;
  return { ...box, round: true, ball: true, t, beach: null, cam: { pos: mul(dir, dist), back: dir, right, up: cross(dir, right) }, fov: 2 * atan(1.16 / 60) / D, shift: [0, 0], expo: 1.1, gnd: 0, march: 1, light: null, sunB: 60, corona: 0, moonB: 0, eclB: .4, nightB: .8, shade: .02, moonG: 1 / 1.9, stars: 0, bloom: .25, time: 0, tide: 0, wet: 0, dist, id4: ident };
}
// Where a point (m from Earth's center) lands in a view, CSS pixels; and whether Earth, the Moon or the Sun hides it.
export function project(v, p) { const r = sub(p, v.cam.pos), z = -dot(r, v.cam.back); if (z <= 0) return null; const k = tan(v.fov * D / 2); return { x: v.x + ((dot(r, v.cam.right) / z / k / (v.w / v.h) + v.shift[0]) * .5 + .5) * v.w, y: v.y + (.5 - (dot(r, v.cam.up) / z / k + v.shift[1]) * .5) * v.h, z, r }; }
export function hidden(v, p) { const r = sub(p, v.cam.pos), L = len(r), d = mul(r, 1 / L), o = at(v.t); for (const [C, R] of [[[0, 0, 0], RE], [o.moon, 1737400], [o.sun, RS]]) { const e = sub(C, v.cam.pos), b = dot(e, d); if (b <= 0) continue; const x = len(cross(e, d)); if (x < R && b - Math.sqrt(R * R - x * x) < L - 1e-3 * R) return true; } return false; }
export { planet, AU };
