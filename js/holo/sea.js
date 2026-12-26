// Holotheater: the shaders for the undersea film, and for the small things in both films.
import * as W from './whale.js?v=4f13785b';
import { HEAD0, NOISE, f, v3 } from './look.js?v=4f13785b';
const J = W.JOINTS, P = W.FLIPPER.at, SUN = (() => { const s = [0.40, 0.84, -0.30], l = Math.hypot(...s); return s.map((v) => v / l); })();      // the way to the sun as seen under water; it is never more than 49 degrees from straight up there

// What the water does to light. Surface light is 1. TAKES: the part of red, green and blue that each foot of very clear ocean water takes away.
const WATER = `
const float SURF = ${f(W.SURFACE)}; const vec3 TAKES = ${v3(W.TAKES)}, SUNW = ${v3(SUN)}; uniform float uT;
vec3 far(vec3 d) { float y = d.y; return mix(mix(vec3(0.0006, 0.006, 0.022), vec3(0.0020, 0.026, 0.066), smoothstep(-0.75, 0.05, y)), vec3(0.012, 0.165, 0.270), smoothstep(0.0, 0.75, y)); }      // the light that the water itself sends from that side
vec3 lost(float l) { return exp(-TAKES * l); }
vec3 drift(vec3 p) { return p - ${v3(W.WATER)} * uT; }      // a place in the water, for a camera that swims along
float ripple(vec2 p, float t) {      // sunlight bent by the waves into a net of bright lines
  vec2 q = p * 0.30 + 0.5 * vec2(noise(vec3(p * 0.23, t * 0.35)), noise(vec3(p * 0.23 + 9.0, t * 0.35))); float a = 1.0 - abs(2.0 * noise(vec3(q * 1.6, t * 0.55)) - 1.0), b = 1.0 - abs(2.0 * noise(vec3(q * 2.7 + 4.0, t * 0.70 + 3.0)) - 1.0); return pow(a, 7.0) * 1.5 + pow(b, 6.0) * 0.9 + 0.35;
}`;

// ---- the whale
export const WHALE_VS = HEAD0 + `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM;      // aM: how open to the water, which joint, and which flipper and how far along it (0.5: neither)
uniform vec4 uJ[${J * 3}]; uniform mat4 uVP; uniform vec4 uFlip; uniform float uTip; out vec3 vR, vP, vN; out float vO, vF;      // uFlip: how far the left and right flippers are raised, and their twist; uTip: how the flukes' tips trail
vec2 turn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
void main() {
  vec3 q = aP, n = aN; float g = (aM.z - 0.5) * 2.0, s = abs(g), side = g < 0.0 ? -1.0 : 1.0;
  if (s > 0.001) { vec3 o = vec3(${f(P[0])}, ${f(P[1])}, ${f(P[2])} * side); float a = (side > 0.0 ? uFlip.x : uFlip.y), up = (a * smoothstep(0.0, 0.25, s) + a * 0.55 * s * s); q -= o; q.zy = turn(q.zy, up * side); n.zy = turn(n.zy, up * side); q.xy = turn(q.xy, uFlip.z * s); n.xy = turn(n.xy, uFlip.z * s); q += o; }
  if (aM.y < 0.02) q.y += uTip * q.z * q.z / ${f(W.FLUKE.half ** 2)};
  float b = clamp(aM.y, 0.0, ${f(J - 1)}); int i = min(int(b), ${J - 2}); float w = b - float(i);
  vec4 A = mix(uJ[i * 3], uJ[i * 3 + 3], w), B = mix(uJ[i * 3 + 1], uJ[i * 3 + 4], w), C = mix(uJ[i * 3 + 2], uJ[i * 3 + 5], w), p = vec4(q, 1.0);
  vP = vec3(dot(A, p), dot(B, p), dot(C, p)); vN = normalize(vec3(dot(A.xyz, n), dot(B.xyz, n), dot(C.xyz, n))); vR = aP; vO = aM.x; vF = g; gl_Position = uVP * vec4(vP, 1.0);
}`;
export const WHALE_FS = HEAD0 + `
in vec3 vR, vP, vN; in float vO, vF; out vec4 o; uniform vec3 uEye; uniform float uVeil;${NOISE}${WATER}
const vec3 EYE = vec3(12.7, 0.05, 0.0);
float lip(float x) { return 0.22 + 0.085 * (22.3 - x) - 1.45 * smoothstep(16.2, 12.6, x); }      // the line of the mouth, as in tests/holo/bake.mjs
float under(vec3 p) { return atan(abs(p.z), -(p.y + 0.45)); }      // 0 along the middle of the belly, 3.14 along the back
float grooves(vec3 p) { float a = under(p), on = smoothstep(1.62, 1.38, a) * smoothstep(-1.5, 2.5, p.x) * smoothstep(21.4, 19.8, p.x) * smoothstep(0.12, 0.0, abs(vF)), k = a * 7.6 + 0.12 * noise(vec3(p.x * 0.3, a * 3.0, 1.0)); float w = abs(fract(k) - 0.5) * 2.0; return -smoothstep(0.55, 0.95, w) * on; }      // the grooves of the throat, about 18 around
float skin(vec3 p) { return grooves(p) * 0.16 + noise(p * 2.2) * 0.05 + noise(p * 7.0) * 0.012; }
void main() {
  vec3 N = normalize(vN), V = uEye - vP; float dist = length(V), px = length(fwidth(vR)); V /= dist; vec3 R = vR;
  { float e = 0.03 + px * 0.5, h = skin(R); vec3 g = (vec3(skin(R + vec3(e, 0, 0)), skin(R + vec3(0, e, 0)), skin(R + vec3(0, 0, e))) - h) / e; vec3 X = dFdx(vP), Y = dFdy(vP), rx = dFdx(vR), ry = dFdy(vR); float hx = dot(g, rx), hy = dot(g, ry); vec3 G = normalize(N); vec3 r1 = cross(Y, G), r2 = cross(G, X); float det = dot(X, r1); N = normalize(N - 0.9 * sign(det) * (hx * r1 + hy * r2) / max(abs(det), 1e-7)); }
  float a = under(R), flip = abs(vF), big = fbm(R * 0.35 + 3.0), fine = fbm(R * 1.7);
  vec3 dark = mix(vec3(0.022, 0.026, 0.032), vec3(0.066, 0.070, 0.078), big * 1.3 - 0.1), pale = vec3(0.84, 0.86, 0.84) * (0.74 + 0.40 * fine);
  float white = smoothstep(1.25, 0.75, a + 0.9 * (big - 0.47) + 0.35 * (fine - 0.45)) * smoothstep(-16.0, -6.0, R.x) * smoothstep(23.0, 17.0, R.x) * 0.85;      // patches of white on the throat and belly
  if (flip > 0.02) { float topside = step(0.0, vN.y); white = mix(white, mix(0.92, smoothstep(0.30, 0.66, flip + 1.10 * (big - 0.45) + 0.5 * (fine - 0.45)) * 0.85, topside), smoothstep(0.02, 0.16, flip)); }      // flippers are white below, and part white above
  if (R.x < -20.4) white = max(white, (R.y < 0.32 ? 0.85 : 0.10) * smoothstep(0.35, 0.60, fbm(R * vec3(0.8, 0.3, 0.55) + 2.0) + 0.12));      // each whale's flukes are marked differently below
  vec3 base = mix(dark, pale, white); base = mix(base, base * 0.42, -grooves(R));
  { float s = noise(vec3(R.x * 0.35 + R.y * 1.1, R.y * 0.4 - R.z * 0.3, R.z * 0.8) * 5.0); base = mix(base, vec3(0.42), smoothstep(0.86, 0.93, s) * 0.45 * (1.0 - white)); }      // scratches
  { vec3 c = R * 2.6; float b = noise(c) * noise(c * 0.37 + 5.0); float at = 0.8 * smoothstep(19.5, 21.5, R.x) * smoothstep(1.0, 0.2, abs(R.y + 0.9)) + smoothstep(0.86, 1.0, flip) + 0.5 * smoothstep(16.0, 19.0, R.x) * smoothstep(0.7, 0.2, a); base = mix(base, vec3(0.58, 0.57, 0.50) * (0.6 + 0.7 * noise(R * 11.0)), smoothstep(0.34, 0.52, b + 0.10 * noise(R * 9.0) - 0.05) * min(at, 1.0)); }      // barnacles on the chin and the flippers' ends
  base *= 1.0 - 0.80 * smoothstep(0.10 + px, 0.02, abs(R.y - lip(R.x))) * smoothstep(12.4, 12.9, R.x) * step(flip, 0.001);
  float er = length(vec2(R.x - EYE.x, R.y - EYE.y)); float shine = 0.0; if (abs(R.z) > 2.0 && flip < 0.02) { base *= 1.0 - 0.45 * smoothstep(0.42, 0.25, er) * smoothstep(0.12, 0.20, er); if (er < 0.17) { base = mix(vec3(0.010), vec3(0.09, 0.055, 0.03), smoothstep(0.08, 0.12, er)); shine = 1.0; } }
  float deep = max(0.0, SURF - vP.y); vec3 down = lost(deep) * vec3(5.0, 1.15, 1.0), side = down * vec3(0.34, 0.40, 0.44); vec3 at = drift(vP); float open = 0.30 + 0.70 * vO;
  float net = mix(1.0, ripple(at.xz - SUNW.xz / SUNW.y * at.y, uT), 0.85), sun = max(dot(N, SUNW), 0.0) * smoothstep(0.1, 0.7, vO);
  vec3 c = base * open * (side * mix(0.50, 1.35, 0.5 + 0.5 * N.y) + down * mix(2.6, 1.7, white) * sun * net + side * 1.15 * max(dot(N, V), 0.0));      // light from above, from all around, and from open water behind the camera
  c += down * (0.05 * pow(1.0 - max(dot(N, V), 0.0), 3.0) * smoothstep(-0.2, 0.7, N.y) + 0.07 * net * pow(max(dot(normalize(V + SUNW), N), 0.0), 30.0) + shine * 0.5 * pow(max(dot(normalize(V + vec3(0.0, 0.9, 0.2)), N), 0.0), 60.0));
  c = mix(vec3(dot(c, vec3(0.05, 0.50, 0.45))), c, 0.62); vec3 keep = lost(dist); keep.r = mix(keep.r, keep.g, 0.55); c = c * keep + far(-V) * (1.0 - keep) * uVeil; o = vec4(sqrt(clamp(c * 3.1, 0.0, 1.0)), 1.0);
}`;
// ---- open water on the back and side screens: the surface above, and shafts of sunlight
export const SEA_VS = HEAD0 + `
uniform vec4 uLens; out vec2 q;
void main() { vec2 a = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); q = mix(uLens.xz, uLens.yw, a * 0.5 + 0.5); gl_Position = vec4(a, 1.0, 1.0); }`;
export const SEA_FS = HEAD0 + `
in vec2 q; out vec4 o; uniform vec3 uEye, uRt, uUp, uFw;${NOISE}${WATER}
vec2 slope(vec2 p, float t, float l) {      // how the waves tilt the surface; l: the smallest wave worth drawing
  p += 7.0 * vec2(noise(vec3(p * 0.035, t * 0.05)), noise(vec3(p * 0.035 + 9.0, t * 0.05))); vec2 s = vec2(0.0);
  for (int i = 0; i < 11; i++) { float k = float(i), L = 52.0 * pow(0.68, k), a = 0.5 + 2.4 * sin(k * 2.3 + 0.7), w = sqrt(32.2 * 6.2832 / L); vec2 d = vec2(cos(a), sin(a)); float x = 6.2832 * dot(p, d) / L + w * t + k * 4.1; s += d * 0.088 * (cos(x) + 0.28 * cos(2.0 * x + 0.6)) * smoothstep(l, l * 3.0, L) * (0.55 + 0.9 * noise(vec3(p / L * 0.33, k * 7.0 + t * 0.06))); } return s;      // waves come in groups, with sharper crests
}
void main() {
  vec3 d = normalize(uFw + uRt * q.x + uUp * q.y), c = far(d);
  if (d.y > 0.02) {
    float l = (SURF - uEye.y) / d.y; vec2 p = drift(uEye + d * l).xz; float px = l * fwidth(q.y) / d.y; vec2 s = slope(p, uT, px * 1.5); vec3 n = normalize(vec3(s.x, -1.0, s.y)); float ci = abs(dot(n, d)), st = 1.34 * sqrt(max(0.0, 1.0 - ci * ci)), ct = sqrt(max(0.0, 1.0 - st * st));      // water bends light 1.34 times; st over 1: all of it is turned back
    float rs = (1.34 * ci - ct) / (1.34 * ci + ct), rp = (1.34 * ct - ci) / (1.34 * ct + ci), through = (1.0 - 0.5 * (rs * rs + rp * rp) * step(st, 1.0)) * smoothstep(1.10, 0.80, st);      // ripples too small to draw soften the edge
    vec3 back = far(reflect(d, n)) * (1.0 + 0.5 * dot(s, normalize(SUNW.xz + 1e-3))), sky = mix(vec3(0.95, 1.15, 1.20), vec3(0.42, 0.78, 1.10), ct) + vec3(3.4, 3.0, 2.2) * pow(max(dot(normalize(d + vec3(s.x, 0.0, s.y) * 0.5), SUNW), 0.0), 18.0); c = mix(c, mix(back, sky * 1.9, through), lost(l * 0.85));
  }
  vec3 e1 = normalize(cross(SUNW, vec3(0.0, 0.0, 1.0))), e2 = cross(SUNW, e1); float a = atan(dot(d, e1), -dot(d, e2)), t = uT * 0.16;
  float s = noise(vec3(a * 9.0, t, 0.0)) * 0.5 + noise(vec3(a * 23.0, t * 1.6, 5.0)) * 0.32 + noise(vec3(a * 58.0, t * 2.2, 9.0)) * 0.18; s = smoothstep(0.42, 0.85, s);
  c += vec3(0.012, 0.150, 0.215) * s * smoothstep(-0.45, 0.65, d.y) * (0.4 + 0.6 * pow(max(dot(d, SUNW), 0.0), 1.5)) * 1.25;
  o = vec4(sqrt(clamp(c * 0.80, 0.0, 1.0)), 1.0);
}`;

// ---- marks: raindrops, splashes and plankton. Each is a round dot drawn out along its way. An out-of-focus one has no edge. One thinner than a pixel is drawn a pixel wide and that much fainter.
export const MARK_VS = HEAD0 + `
layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec4 aC; uniform mat4 uVP; uniform vec2 uPx; out vec2 vQ; out vec4 vC; flat out vec3 vL;
void main() {
  vec4 a = uVP * vec4(aA.xyz, 1.0), b = uVP * vec4(aB.xyz, 1.0); vec2 h = uPx * 0.5, sa = a.xy / a.w * h, sb = b.xy / b.w * h, d = sa - sb; float l = length(d), k = length(vec3(uVP[0].x, uVP[1].x, uVP[2].x)) * h.x / a.w, r0 = aA.w * k, w = (aA.w + aB.w) * k, r = max(w, 0.62), z = 0.7 + min(1.7 * aB.w * k, 2.0 * r); vec2 u = l > 0.01 ? d / l : vec2(0.0, 1.0), n = vec2(-u.y, u.x);
  float e = float(gl_VertexID & 1) * 2.0 - 1.0, g = float(gl_VertexID >> 1) * 2.0 - 1.0, m = r + 1.0; vec2 s = (e > 0.0 ? sa : sb) + u * e * m + n * g * m; vQ = vec2(e > 0.0 ? l + m : -m, g * m); vL = vec3(l, r, z);
  float thin = (r0 * r0) / (r * r), out1 = (r0 * r0 * 3.1416 + 2.0 * r0 * l) / (r * r * 3.1416 + 2.0 * r * l); vC = vec4(aC.rgb, aC.a * min(1.0, out1)); gl_Position = a.w < 1.0 || b.w < 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(s / h, a.z / a.w, 1.0);
}`;
export const MARK_FS = HEAD0 + `
in vec2 vQ; in vec4 vC; flat in vec3 vL; out vec4 o;
void main() { float d = length(vec2(vQ.x - clamp(vQ.x, 0.0, vL.x), vQ.y)), g = d / vL.y, hard = 1.0 - smoothstep(vL.y - vL.z, vL.y + 0.7, d), a = mix(hard, exp(-6.0 * g * g) * smoothstep(1.0, 0.6, g) * 1.5, smoothstep(1.0, 3.0, vL.z)) * vC.a; if (a <= 0.002) discard; a = sqrt(a); o = vec4(sqrt(vC.rgb) * a, a); }`;      // colors are kept as square roots, so cover is too

// ---- leaves and seaweed: a small sheet, bent, with its shape cut out
export const LEAF_VS = HEAD0 + `
layout(location = 0) in vec3 aP; layout(location = 3) in vec4 iA; layout(location = 4) in vec4 iB; layout(location = 5) in vec4 iC; uniform mat4 uVP; out vec2 q; out vec3 vN, vP; flat out vec4 vC;
vec3 rot(vec3 v) { return v + 2.0 * cross(iB.xyz, cross(iB.xyz, v) + iB.w * v); }
void main() { float soft = fract(iC.x); q = aP.xy * (1.0 + soft); vC = iC; float b = iC.z; vec3 p = vec3(q, b * (iC.x >= 2.0 ? 0.5 * sin(q.y * 1.7) : q.x * q.x * 0.5 - 0.35 * q.y * q.y)), n = normalize(vec3(iC.x >= 2.0 ? 0.0 : -b * q.x, iC.x >= 2.0 ? -b * 0.85 * cos(q.y * 1.7) : b * 0.7 * q.y, 1.0)); vP = iA.xyz + rot(p) * iA.w; vN = rot(n); gl_Position = uVP * vec4(vP, 1.0); }`;
export const LEAF_FS = HEAD0 + `
in vec2 q; in vec3 vN, vP; flat in vec4 vC; out vec4 o; uniform vec3 uEye;${NOISE}${WATER}
void main() {
  float s = 1.0, vein = 0.0, soft = fract(vC.x); int k = int(vC.x); vec3 base; float t = vC.y;
  if (k == 0) {      // ginkgo: a fan on a stalk, with a notch, and veins that run out from the stalk
    vec2 p = q - vec2(0.0, -0.42); float r = length(p), a = atan(p.x, p.y), e = 1.10 - 0.10 * a * a + 0.035 * sin(a * 11.0 + t * 9.0) - 0.34 * exp(-a * a * 90.0); s = max(max(r - e, (abs(a) - 1.12) * r), -r + 0.02); s = min(s, max(abs(q.x + 0.06 * sin(q.y * 3.0)) - 0.030, max(q.y + 0.38, -0.98 - q.y))); vein = 0.5 + 0.5 * sin(a * 62.0); base = mix(vec3(0.30, 0.42, 0.06), vec3(0.78, 0.60, 0.07), smoothstep(0.25, 0.6, t));
  } else if (k == 1) {      // a piece of a fern's frond
    float w = 0.36 * (1.0 - q.y * q.y) * (0.55 + 0.45 * smoothstep(0.0, 0.55, abs(fract((q.y - abs(q.x) * 0.8) * 5.0) - 0.5) * 2.0)); s = min(abs(q.x) - w, max(abs(q.x) - 0.022, abs(q.y) - 0.98)); vein = smoothstep(0.03, 0.0, abs(q.x)); base = mix(vec3(0.16, 0.30, 0.05), vec3(0.40, 0.30, 0.09), t);
  } else if (k == 2) {      // a torn strip of seaweed
    s = max(abs(q.x + 0.10 * sin(q.y * 2.6 + t * 6.0)) - 0.115 - 0.030 * sin(q.y * 13.0 + t * 20.0) * smoothstep(0.0, 1.0, abs(q.y)), abs(q.y) - 0.93 - 0.05 * sin(q.x * 40.0 + t * 5.0)); vein = smoothstep(0.03, 0.0, abs(q.x + 0.10 * sin(q.y * 2.6 + t * 6.0))); base = mix(vec3(0.40, 0.36, 0.10), vec3(0.24, 0.42, 0.12), t);
  } else {      // a sprig with leaflets
    s = max(abs(q.x + 0.06 * sin(q.y * 3.0)) - 0.020, abs(q.y) - 0.9); for (int i = 0; i < 7; i++) { float y = -0.72 + 0.24 * float(i), g = i % 2 == 0 ? 1.0 : -1.0; vec2 p = q - vec2(-0.06 * sin(y * 3.0), y); vec2 d = normalize(vec2(g * 0.86, 0.5)); float u = clamp(dot(p, d) / 0.46, 0.0, 1.0), h = abs(p.x * d.y - p.y * d.x); s = min(s, max(length(p - d * u * 0.46) - 0.075 * sin(3.1416 * (0.10 + 0.86 * u)), h - 0.09)); } base = mix(vec3(0.46, 0.36, 0.09), vec3(0.34, 0.40, 0.12), t);
  }
  float w = max(fwidth(s), 1e-4) * 0.6 + soft * 0.62, a = smoothstep(w, -w, s) * vC.w * (soft > 0.3 ? smoothstep(1.0 + soft, 1.0 + soft * 0.3, max(abs(q.x), abs(q.y))) : 1.0); if (a < 0.01) discard; vec3 N = normalize(vN), V = uEye - vP; float l = length(V); V /= l; if (dot(N, V) < 0.0) N = -N; base *= 0.75 + 0.35 * vein * 0.6; vec3 c;
  if (k < 2) { vec3 L = normalize(vec3(0.52, 0.74, -0.42)); float nl = dot(N, L); c = base * (vec3(0.42, 0.46, 0.38) * (0.7 + 0.5 * N.y) + vec3(1.0, 0.92, 0.72) * (0.85 * max(nl, 0.0) + 1.05 * max(-nl, 0.0))) + vec3(0.16) * pow(max(dot(N, normalize(V + vec3(-0.2, 0.9, 0.3))), 0.0), 30.0); }      // wet, with the sun behind
  else { vec3 down = lost(SURF - vP.y) * vec3(5.0, 1.15, 1.0); c = base * down * (0.9 + 0.8 * abs(dot(N, SUNW))) * lost(l) * 1.6; c.r += 0.55 * c.g; c.b += 0.25 * c.g; }
  o = vec4(sqrt(clamp(c, 0.0, 1.0)) * a, a);
}`;
