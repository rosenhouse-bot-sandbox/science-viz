// Holotheater: the shaders. Brightness is counted in one unit everywhere: 1 is a white patch of the film on the scrim, seen from a seat.
// A surface that catches light E (1: what the scrim catches there) sends back E x its whiteness / 0.15, because the gauze sends back only 0.15.
import * as M from './model.js?v=4f13785b';
import { STAND, GROUND, JOINTS, HEAD } from './dino.js?v=4f13785b';
export const FILM = [1536, 918];      // how many dots the film for the cloth has
export const f = (v) => { const t = Number.isInteger(v) ? v + '.0' : String(v); return v < 0 ? `(${t})` : t; }, v3 = (a) => `vec3(${a.map(f).join(', ')})`;
export const HEAD0 = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
const TONE = `
uniform float uLinear;      // 1: leave light as it is, to be fitted to the screen once everything has been added up
vec3 tone(vec3 c) { c = max(c, 0.0); if (uLinear > 0.5) return c; c *= 0.92; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }`;
export const NOISE = `
float hash1(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.27, 0.43)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), g = fract(x); g = g * g * (3.0 - 2.0 * g);
  return mix(mix(mix(hash1(i), hash1(i + vec3(1, 0, 0)), g.x), mix(hash1(i + vec3(0, 1, 0)), hash1(i + vec3(1, 1, 0)), g.x), g.y), mix(mix(hash1(i + vec3(0, 0, 1)), hash1(i + vec3(1, 0, 1)), g.x), mix(hash1(i + vec3(0, 1, 1)), hash1(i + vec3(1, 1, 1)), g.x), g.y), g.z); }
float fbm(vec3 p) { return 0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.125 * noise(p * 4.1 + 3.7) + 0.0625 * noise(p * 8.3 + 1.9); }`;

// ---- the film's dinosaur, drawn to a texture. Colors are kept as square roots, which holds dark tones well in 8 bits.
export const DINO_VS = HEAD0 + `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM;      // aM: how open to the sky, which joint, how much it swells with a breath
uniform vec4 uJ[${JOINTS * 3}]; uniform mat4 uVP; uniform float uBreath; out vec3 vR, vP, vN; out float vO;
void main() {
  float b = clamp(aM.y, 0.0, ${f(JOINTS - 1)}); int i = min(int(b), ${JOINTS - 2}); float w = b - float(i);
  vec4 A = mix(uJ[i * 3], uJ[i * 3 + 3], w), B = mix(uJ[i * 3 + 1], uJ[i * 3 + 4], w), C = mix(uJ[i * 3 + 2], uJ[i * 3 + 5], w);
  vec4 p = vec4(aP + aN * aM.z * uBreath * 0.10, 1.0); vec3 q = vec3(dot(A, p), dot(B, p), dot(C, p)), n = normalize(vec3(dot(A.xyz, aN), dot(B.xyz, aN), dot(C.xyz, aN)));
  float c = ${f(Math.cos(STAND.turn))}, s = ${f(Math.sin(STAND.turn))};
  vP = vec3(${f(STAND.x)} + q.x * c + q.z * s, ${f(GROUND)} + q.y, ${f(STAND.z)} - q.x * s + q.z * c); vN = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); vR = aP; vO = aM.x; gl_Position = uVP * vec4(vP, 1.0);
}`;
export const SUN = [0.52, 0.74, -0.42];
export const DINO_FS = HEAD0 + `
in vec3 vR, vP, vN; in float vO; out vec4 o; uniform vec3 uEye; uniform float uBlink, uWet;${NOISE}
float skin(vec3 p) {      // folds: rings around the neck, sagging lines on the body, and creases where legs bend
  vec3 q = p + 0.5 * vec3(noise(p * 0.7), noise(p * 0.7 + 4.0), noise(p * 0.7 + 8.0)); float a = noise(vec3(q.x * 0.9 + q.y * 1.5, q.y * 0.55, q.z * 0.5)), b = noise(vec3(q.x * 0.8, q.y * 2.6, q.z * 0.8) + 3.0), c = 1.0 - abs(2.0 * a - 1.0), e = 1.0 - abs(2.0 * b - 1.0), joint = smoothstep(2.2, 0.4, abs(p.y - 7.9)) + smoothstep(1.6, 0.3, abs(p.y - 3.2));
  return -0.10 * c * c * c * c - (0.030 + 0.065 * min(joint, 1.0)) * e * e * e * smoothstep(12.0, 10.0, p.y) + noise(p * 1.9) * 0.10;
}
vec4 scales(vec3 p, float size, out float tint) {      // skin of many-sided scales: how far in from a scale's edge, and which way that falls off
  p /= size; vec3 i = floor(p), g = fract(p), c1 = vec3(0.0), c2 = vec3(0.0); float d1 = 9.0, d2 = 9.0; tint = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 o = vec3(x, y, z), k = i + o, h = vec3(hash1(k), hash1(k + 17.0), hash1(k + 31.0)), r = o + 0.18 + 0.64 * h - g; float d = dot(r, r); if (d < d1) { d2 = d1; c2 = c1; d1 = d; c1 = r; tint = h.x; } else if (d < d2) { d2 = d; c2 = r; } }
  d1 = sqrt(d1); d2 = sqrt(d2); return vec4((c1 / max(d1, 1e-3) - c2 / max(d2, 1e-3)), d2 - d1);
}
vec3 out3(vec3 g) { return vec3(${f(Math.cos(STAND.turn))} * g.x + ${f(Math.sin(STAND.turn))} * g.z, g.y, -${f(Math.sin(STAND.turn))} * g.x + ${f(Math.cos(STAND.turn))} * g.z); }
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP), R = vR; bool eye = false; float px = length(fwidth(vR));
  float e = 0.05 + px * 0.5, h = skin(R); vec3 g = (vec3(skin(R + vec3(e, 0, 0)), skin(R + vec3(0, e, 0)), skin(R + vec3(0, 0, e))) - h) / e; float head = smoothstep(35.6, 37.0, R.y); g *= 1.0 - 0.65 * head;
  float t1, t2, near1 = smoothstep(0.13, 0.05, px), near2 = smoothstep(0.055, 0.02, px), edge = 0.0; t1 = t2 = 0.5;      // scales are drawn only where the film is sharp enough to hold them
  if (near1 > 0.0) { vec4 s = scales(R, mix(0.27, 0.15, head), t1); float in1 = smoothstep(0.24, 0.0, s.w); g += s.xyz * in1 * 0.42 * near1; edge = in1 * near1; }
  if (near2 > 0.0) { vec4 s = scales(R + 5.0, mix(0.10, 0.062, head), t2); float in2 = smoothstep(0.26, 0.0, s.w); g += s.xyz * in2 * 0.30 * near2; edge = max(edge, in2 * near2 * 0.6); }
  { vec3 c = out3(g); N = normalize(N - (c - N * dot(c, N)) * 0.72); }
  float under = normalize(vN).y, belly = smoothstep(0.25, -0.75, under) * (1.0 - 0.6 * smoothstep(9.0, 4.0, R.y)), big = fbm(R * 0.42), spots = smoothstep(0.47, 0.60, fbm(R * vec3(0.55, 0.75, 0.55) + 11.0));
  vec3 back = mix(vec3(0.070, 0.078, 0.046), vec3(0.165, 0.122, 0.066), big * 1.7 - 0.3), base = mix(back, vec3(0.026, 0.029, 0.023), spots * 0.78); base = mix(base, vec3(0.36, 0.28, 0.175), belly * 0.85);
  base = mix(base, vec3(0.31, 0.125, 0.045), smoothstep(0.42, 0.66, noise(vec3(R.y * 0.62 + R.x * 0.30, 3.0, 0.0)) * 0.7 + fbm(R * 0.9) * 0.45) * smoothstep(17.0, 23.0, R.y) * 0.72);      // rusty bands up the neck
  base *= (0.72 + 0.55 * noise(R * 1.7)) * mix(1.0, 0.70 + 0.60 * t1, near1) * mix(1.0, 0.84 + 0.32 * t2, near2) * (1.0 - 0.36 * edge) * (1.0 + 2.6 * min(h - 0.05, 0.0)); base = mix(base, vec3(0.115, 0.088, 0.058) * (0.7 + 0.5 * noise(R * 3.0)), smoothstep(3.2, 0.5, R.y) * 0.7);
  { float claw = 0.0; vec2 q = vec2(R.x, abs(R.z)); if (R.y < 1.1) { if (R.x > 3.0) claw = smoothstep(1.42, 1.28, q.y); else { float fx = R.z > 0.0 ? -7.0 : -4.1; claw = smoothstep(1.98, 2.10, length(vec2(R.x - fx - 0.25, q.y - 2.5))) * step(fx, R.x); } } base = mix(base, vec3(0.050, 0.042, 0.034) * (0.8 + 0.6 * noise(R * vec3(3.0, 14.0, 3.0))), claw); }      // claws are dark horn
  float rough = 0.55, wet = 0.0, open = vO;
  vec3 E = vec3(${f(HEAD.eye[0])}, ${f(HEAD.eye[1])}, ${f(HEAD.eye[2])} * sign(R.z)); float er = length(R - E);
  if (er < 0.185) {
    float lid = 0.09 - uBlink * 0.22; if (R.y - E.y < lid && R.y - E.y > -0.10 + uBlink * 0.02) { eye = true; vec3 q = (R - E) / 0.15; float pu = length(q.xy * vec2(1.0, 0.8)); base = mix(vec3(0.02), mix(vec3(0.42, 0.22, 0.05), vec3(0.16, 0.08, 0.02), smoothstep(0.35, 0.8, pu)), smoothstep(0.26, 0.36, pu)); N = normalize(vN); wet = 1.0; open = 0.9; } else { base *= 0.75; }
  }
  if (R.x > 20.9 && R.y > 36.6 && R.y < 37.6) { float y = 37.05 + 0.10 * smoothstep(21.0, 23.2, R.x) * sin(R.x * 2.4); base *= 1.0 - 0.80 * smoothstep(0.045 + px, 0.0, abs(R.y - y)) * smoothstep(20.9, 21.3, R.x); }      // the mouth
  vec3 L = normalize(${v3(SUN)}); float sun = max(dot(N, L), 0.0) * smoothstep(0.15, 0.7, open), back2 = pow(1.0 - max(dot(N, V), 0.0), 3.0) * smoothstep(-0.2, 0.6, N.y * 0.6 + dot(N, L));
  vec3 amb = mix(vec3(0.17, 0.16, 0.09), vec3(0.62, 0.78, 0.70), 0.5 + 0.5 * N.y) * (0.25 + 0.75 * open), fill = vec3(1.0, 0.93, 0.80) * max(dot(N, normalize(vec3(-0.55, 0.42, 0.72))), 0.0) * (0.35 + 0.65 * open);
  vec3 c = base * (amb * 0.80 + fill * 1.75 + vec3(1.0, 0.88, 0.62) * 3.0 * sun) + vec3(0.85, 0.95, 0.75) * back2 * 0.24 * open;
  vec3 H = normalize(V + L); c += vec3(1.0, 0.95, 0.8) * pow(max(dot(N, H), 0.0), 24.0) * 0.16 * sun + (wet > 0.0 ? vec3(0.9) * pow(max(dot(N, normalize(V + normalize(vec3(-0.4, 0.7, 0.6)))), 0.0), 120.0) : vec3(0.0));
  c *= mix(1.0, 0.86, uWet); c += uWet * vec3(0.80, 0.95, 0.88) * (0.16 * pow(max(dot(N, normalize(V + vec3(0.1, 1.0, 0.25))), 0.0), 60.0) + 0.05 * pow(1.0 - max(dot(N, V), 0.0), 4.0)) * open;      // rain leaves a dark, shining skin
  c = pow(max(mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 1.22), 0.0), vec3(1.18)) * 1.22; o = vec4(sqrt(clamp(c * 0.80, 0.0, 1.0)), 1.0);
}`;

// ---- the film's jungle, drawn once for the back screen and once for each side screen, as seen from the middle of the eighth row
export const JUNGLE_VS = HEAD0 + `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM;      // aM: kind, and where on the leaf
layout(location = 3) in vec4 iA; layout(location = 4) in vec4 iB; layout(location = 5) in vec4 iC;      // place and turn; size, tilt, tint; stretch
uniform mat4 uVP; out vec3 vP, vN, vL; out vec3 vM; flat out vec2 vT;
void main() {
  vec3 p = aP * iC.xyz, n = aN / iC.xyz; float cp = cos(iB.y), sp = sin(iB.y); p = vec3(p.x * cp - p.y * sp, p.x * sp + p.y * cp, p.z); n = vec3(n.x * cp - n.y * sp, n.x * sp + n.y * cp, n.z);
  float c = cos(iA.w), s = sin(iA.w); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * iB.x; n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  vP = p + iA.xyz; vN = n; vL = aP; vM = aM; vT = vec2(iB.z, iB.w); gl_Position = uVP * vec4(vP, 1.0);
}`;
export const JUNGLE_FS = HEAD0 + `
in vec3 vP, vN, vL; in vec3 vM; flat in vec2 vT; out vec4 o; uniform vec3 uEye; uniform float uSky; uniform vec3 uRt, uUp, uFw; in vec2 q;${NOISE}
const vec3 SUN = normalize(${v3(SUN)});
vec3 mist(vec3 d) {      // light in the far mist: brightest toward the sun
  float s = max(dot(normalize(d * vec3(1.0, 0.75, 1.0)), normalize(SUN * vec3(1.0, 0.45, 1.0))), 0.0), h = clamp(d.y, -0.1, 1.0);
  vec3 c = mix(vec3(0.030, 0.062, 0.052), vec3(0.060, 0.105, 0.080), smoothstep(-0.05, 0.30, h)); c += vec3(0.62, 0.50, 0.21) * pow(s, 7.0) * 0.62 + vec3(0.21, 0.26, 0.11) * pow(s, 2.5) * 0.42; return c * mix(1.0, 0.22, smoothstep(0.22, 0.80, h));      // leaves close over the top
}
void main() {
  vec3 c; vec3 d = uSky > 0.5 ? normalize(uFw + uRt * q.x + uUp * q.y) : normalize(vP - uEye); float dist = uSky > 0.5 ? 1e4 : length(vP - uEye);
  if (uSky > 0.5) { c = vec3(0.0); }
  else {
    int k = int(vM.x + 0.5); vec3 N = normalize(vN); if (dot(N, d) > 0.0) N = -N; vec3 base; float thin = 0.0, shade = smoothstep(0.42, 0.66, fbm(vec3(vP.xz * 0.055 - vP.y * SUN.xz / SUN.y * 0.055, 3.0)));      // sun comes down through gaps in the leaves above
    if (k == 0) {      // a frond: a stem with rows of leaflets
      float s = vM.y, u = abs(vM.z), n = mix(26.0, 44.0, vT.y), w = fract(s * n + u * 1.4), gap = 0.34 + 0.45 * u * u; if (u > 0.05 && abs(w - 0.5) > 0.5 - gap * 0.55) discard;
      base = mix(vec3(0.055, 0.125, 0.030), vec3(0.15, 0.22, 0.05), vT.x) * (0.75 + 0.5 * noise(vP * 0.7)); base = mix(base, vec3(0.20, 0.16, 0.05), smoothstep(0.05, 0.0, u) * 0.5); thin = 0.9;
    } else if (k == 1) {      // bark
      float r = noise(vec3(vL.x * 9.0, vP.y * 0.35 + vT.x * 40.0, vL.z * 9.0)) * 0.6 + noise(vec3(vL.x * 22.0, vP.y * 1.3, vL.z * 22.0)) * 0.4; base = mix(vec3(0.045, 0.036, 0.026), vec3(0.155, 0.120, 0.085), r); base = mix(base, vec3(0.06, 0.10, 0.03), smoothstep(0.45, 0.7, noise(vP * vec3(0.5, 0.18, 0.5))) * 0.7);
      N = normalize(N + 0.5 * (vec3(noise(vP * 3.0), 0.5, noise(vP * 3.0 + 9.0)) - 0.5));
    } else { base = mix(vec3(0.050, 0.060, 0.022), vec3(0.115, 0.092, 0.050), fbm(vP * 0.6)) * (0.6 + 0.8 * noise(vP * 3.1)); base = mix(base, vec3(0.07, 0.13, 0.03), smoothstep(0.45, 0.65, fbm(vP * 0.22 + 5.0))); }
    float nl = dot(N, SUN); vec3 amb = mix(vec3(0.10, 0.11, 0.06), vec3(0.55, 0.70, 0.58), 0.5 + 0.5 * N.y) * 0.62;
    c = base * (amb + vec3(1.0, 0.88, 0.62) * 2.6 * shade * max(nl, 0.0)) + base * vec3(1.35, 1.25, 0.35) * thin * shade * max(-nl, 0.0) * 2.6;
  }
  float ang = atan(d.x - SUN.x * d.y, -d.z), shafts = 0.62 + 1.05 * smoothstep(0.30, 0.85, noise(vec3(ang * 9.0, 2.0, 0.0)) * 0.55 + noise(vec3(ang * 27.0, 7.0, 0.0)) * 0.30 + noise(vec3(ang * 61.0, 4.0, 0.0)) * 0.15);
  vec3 m = mist(d); m *= mix(1.0, shafts, 0.62 * smoothstep(0.02, 0.5, d.y + 0.12)); if (uSky > 0.5) m *= 0.85 + 0.3 * fbm(d * 5.0);
  float fog = 1.0 - exp(-pow(max(dist - 34.0, 0.0) / 150.0, 1.25)); c = mix(c, m, fog); o = vec4(sqrt(clamp(c * 0.70, 0.0, 1.0)), 1.0);
}`;
export const JUNGLE_SKY_VS = HEAD0 + `
uniform vec4 uLens; out vec2 q; out vec3 vP, vN, vL, vM; flat out vec2 vT;
void main() { vec2 a = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); q = mix(uLens.xz, uLens.yw, a * 0.5 + 0.5); vP = vN = vL = vM = vec3(0.0); vT = vec2(0.0); gl_Position = vec4(a, 1.0, 1.0); }`;
export const JUNGLE_VS2 = JUNGLE_VS.replace('flat out vec2 vT;', 'flat out vec2 vT; out vec2 q;').replace('void main() {', 'void main() { q = vec2(0.0);');

// ---- shared by everything in the theater: the pictures, and the light that gets through the scrim
const S = M.SCRIM;
const LIGHT = `
uniform sampler2D uDino, uNear, uBack, uSideL, uSideR; uniform vec4 uRect; uniform vec4 uShow;      // uRect: the part of the scrim that uNear holds; uShow: dinosaur, jungle, side screens
uniform int uN; uniform vec3 uLensAt[2]; uniform vec2 uPart[2]; uniform float uZs; uniform vec3 uSweet;
const float THREAD = ${f(M.NET.d / M.NET.pitch)}, PIXEL = ${f(2 * S.hw / 3840)};      // a projector's own pixel on the scrim, 3840 across
vec3 sq(vec3 c) { return c * c; }
vec2 filmAt(vec2 p) { return vec2((p.x + ${f(S.hw)}) / ${f(2 * S.hw)}, (p.y - ${f(S.y0)}) / ${f(S.y1 - S.y0)}); }
vec3 film(vec2 p) {      // the picture meant for the scrim, at a place on it
  vec2 u = filmAt(p); if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) return vec3(0.0);
  vec2 n = (p - uRect.xy) / (uRect.zw - uRect.xy); vec2 e = min(n, 1.0 - n);
  vec3 a = textureLod(uDino, u, 0.0).rgb; if (uRect.z > uRect.x && min(e.x, e.y) > 0.0) a = mix(a, textureLod(uNear, n, 0.0).rgb, smoothstep(0.0, 0.06, min(e.x, e.y)));
  return sq(a) * uShow.x;
}
vec3 filmBlur(vec2 p, float lod) { vec2 u = filmAt(p); if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) return vec3(0.0); return sq(textureLod(uDino, u, lod).rgb) * uShow.x; }
float part(int i, float y) { vec2 r = uPart[i]; float e = PIXEL * 0.5, a = r.x > ${f(S.y0)} ? smoothstep(r.x - e, r.x + e, y) : step(${f(S.y0)}, y), b = r.y < ${f(S.y1)} ? 1.0 - smoothstep(r.y - e, r.y + e, y) : step(y, ${f(S.y1)}); return a * b; }      // the part of the picture this projector draws; its edge is one pixel soft
float slit(float s) { return max(0.0, 1.0 - THREAD * sqrt(1.0 + s * s)); }
float passes(vec3 d) { return slit(d.x / d.z) * slit(d.y / d.z); }      // how much light gets between the threads, going along d
vec3 stray(vec3 p, vec3 n, float lod) {      // what lands at p, behind the scrim, from the scrim's projectors
  vec3 e = vec3(0.0); if (p.z > uZs - 0.02) return e;
  for (int i = 0; i < uN; i++) {
    vec3 l = uLensAt[i], b = p - l; float k = (uZs - l.z) / b.z; vec3 a = b * k; vec2 q = l.xy + a.xy; float w = part(i, q.y); if (w <= 0.0) continue;
    float ra = length(a), rb = length(b); e += (lod > 0.0 ? filmBlur(q, lod) : film(q)) * w * passes(a) * (ra * ra) / (rb * rb) * max(0.0, -dot(b, n) / rb) / (abs(a.z) / ra);
  }
  return e;
}
const float BX = 40.0, BY0 = 8.6, BY1 = 52.2;
vec3 jungleAt(vec3 p, float lod) { vec3 d = p - uSweet; vec2 q = uSweet.xy + d.xy * (${f(M.SCREEN.z)} - uSweet.z) / d.z; return sq(textureLod(uBack, vec2((q.x + BX) / (2.0 * BX), (q.y - BY0) / (BY1 - BY0)), lod).rgb) * uShow.y; }
vec3 sideAt(vec2 zy, float wall, float lod) { vec2 u = vec2((zy.x - ${f(M.SIDE.z0)}) / ${f(M.SIDE.z1 - M.SIDE.z0)}, (zy.y - 6.0) / ${f(M.SIDE.y1 - 6)}); vec3 c = wall > 0.0 ? textureLod(uSideR, u, lod).rgb : textureLod(uSideL, vec2(1.0 - u.x, u.y), lod).rgb; return sq(c) * uShow.y * uShow.z; }`;
const GAIN = f(M.GAIN);

// The room and everything in it. Each corner is lit by the screens, as eighteen patches of light.
export const PATCHES = 18;
export const ROOM_VS = HEAD0 + `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM;
layout(location = 3) in vec4 iA; layout(location = 4) in vec4 iB;      // where a copy stands and how it is turned; its tint and size
uniform mat4 uVP; uniform vec3 uOff; uniform vec4 uLP[${PATCHES}]; uniform vec3 uLN[${PATCHES}]; uniform vec3 uLC[${PATCHES}]; uniform sampler2D uDino; out vec3 vP, vN, vE, vM, vT;
void main() {
  float c = cos(iA.w), s = sin(iA.w); vec3 p = aP * iB.w, n = aN; vP = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + iA.xyz + uOff; vN = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c); vM = aM; vT = iB.rgb; vE = vec3(0.0);
  for (int i = 0; i < ${PATCHES}; i++) { vec3 d = uLP[i].xyz - vP, col = uLC[i]; float r2 = dot(d, d), r = sqrt(r2), out1 = -dot(uLN[i], d) / r; d /= r; if (i >= ${PATCHES - 6}) { col *= textureLod(uDino, vec2((float(i % 3) + 0.5) / 3.0, i >= ${PATCHES - 3} ? 0.75 : 0.25), 7.0).rgb; col *= col; out1 = abs(out1); }      // the scrim shines both ways
    vE += col * uLP[i].w * max(dot(vN, d) * 0.85 + 0.15, 0.0) * max(out1, 0.0) / (3.1416 * r2 + uLP[i].w); }
  gl_Position = uVP * vec4(vP, 1.0);
}`;
export const ROOM_FS = HEAD0 + `
in vec3 vP, vN, vE, vM, vT; out vec4 o; uniform vec3 uCam; uniform float uAlpha, uExpo, uGlow; uniform vec3 uLit;${TONE}${NOISE}${LIGHT}
void main() {
  int m = int(vM.x + 0.5); vec3 N = normalize(vN), V = normalize(uCam - vP), base; float shine = 0.0;
  if (m == 0) { float g = smoothstep(0.03, 0.0, abs(fract(vM.y / 4.0) - 0.5) * 4.0 - 0.02); base = vec3(0.060, 0.064, 0.082) * (1.0 - 0.55 * g); }      // cloth panels on the walls
  else if (m == 1) base = vec3(0.032, 0.033, 0.038); else if (m == 2) { base = vec3(0.055, 0.055, 0.060); shine = 0.25; } else if (m == 3) base = vec3(0.070, 0.050, 0.055);
  else if (m == 4) base = vec3(0.30, 0.050, 0.055); else if (m == 5) { base = vec3(0.16, 0.165, 0.18); shine = 0.4; } else if (m == 6) base = vec3(0.010);
  else if (m == 7) { base = vec3(0.26, 0.27, 0.29); shine = 0.3; } else if (m == 9) base = vec3(0.12, 0.13, 0.15); else base = vT;
  vec3 e = vE + uLit * (0.55 + 0.45 * N.y); vec3 c = base * e;
  if (m == 8) { c = vec3(1.0, 0.97, 0.9) * uGlow * pow(max(dot(N, V), 0.0), 0.5) * 1.6; }      // a lens with the lamp behind it
  else { c += base * stray(vP, N, 0.0) / ${GAIN}; if (shine > 0.0) c += e * shine * 0.25 * pow(1.0 - max(dot(N, V), 0.0), 4.0); }
  o = vec4(tone(c * uExpo) * uAlpha, uAlpha);
}`;
// the jungle screen and the side screens
export const SCREEN_VS = HEAD0 + `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM; uniform mat4 uVP; out vec3 vP, vN, vM; void main() { vP = aP; vN = aN; vM = aM; gl_Position = uVP * vec4(aP, 1.0); }`;
export const SCREEN_FS = HEAD0 + `
in vec3 vP, vN, vM; out vec4 o; uniform vec3 uCam; uniform float uAlpha, uExpo; uniform vec3 uLit;${TONE}${LIGHT}
void main() {
  vec3 N = normalize(vN); bool back = vM.x < 0.5; float px = length(fwidth(vP)) * float(textureSize(uBack, 0).x) / 80.0, lod = max(0.0, log2(max(px, 1.0)) - 0.6);
  vec3 c = back ? jungleAt(vP, lod) : sideAt(vP.zy, vP.x, max(0.0, lod - 0.6)); c += (back ? 0.90 : 0.40) * (stray(vP, N, 0.0) / ${GAIN} + uLit * 0.35);
  if (dot(uCam - vP, N) < 0.0) c = vec3(0.012);      // the back of the cloth
  o = vec4(tone(c * uExpo) * uAlpha, uAlpha);
}`;

// The scrim. A pixel shows how much of it is thread and how much is hole. Close up, each thread is found by following the line of sight to it, and is shaded round.
export const SCRIM_VS = HEAD0 + `
layout(location = 0) in vec3 aP; uniform mat4 uVP; uniform float uZs; void main() { gl_Position = uVP * vec4(aP.xy, uZs, 1.0); }`;
export const SCRIM_FS = HEAD0 + `
out vec4 o; uniform vec3 uRt, uUp, uFw, uNet, uCam; uniform vec2 uPx, uMid; uniform float uTan, uExpo; uniform vec2 uPhase;      // uNet: the camera, from a crossing of two threads; uPhase: where that crossing is on the scrim
${TONE}${LIGHT}
const float P = ${f(M.NET.pitch)}, R = ${f(M.NET.d / 2)};
bool thread(vec3 o, vec3 d, int ax, inout float best, inout vec3 n) {      // threads that cross axis ax, all in the plane z = 0
  float da = ax == 0 ? d.x : d.y, oa = ax == 0 ? o.x : o.y, tm = -o.z / d.z, k0 = floor((oa + da * tm) / P + 0.5); bool got = false;
  for (int j = -1; j <= 1; j++) { float k = k0 + float(j), u = oa - k * P, a = da * da + d.z * d.z, tc = -(u * da + o.z * d.z) / a, x = u + da * tc, z = o.z + d.z * tc, h = R * R - x * x - z * z; if (h < 0.0) continue; float t = tc - sqrt(h / a); if (t < best) { best = t; got = true; vec2 q = vec2(u + da * t, o.z + d.z * t) / R; n = ax == 0 ? vec3(q.x, 0.0, q.y) : vec3(0.0, q.x, q.y); } }
  return got;
}
vec3 light(vec2 q, vec3 n, float even, vec3 V) {      // what a thread at q sends to the eye, or (even = 1) what the threads there send on average
  vec3 pic = film(q), c = vec3(0.0);
  for (int i = 0; i < uN; i++) { float w = part(i, q.y); if (w <= 0.0) continue; vec3 l = normalize(uLensAt[i] - vec3(q, uZs)), h = normalize(l + V); float s = max(dot(n, l), 0.0) * 1.5 + pow(max(dot(n, h), 0.0), 14.0) * 1.3 + 0.12; c += pic * w * mix(s, 1.0, even); }
  return c;
}
float covered(float x, float r) { float k = floor(x / P + 0.5); return k * 2.0 * r + clamp(x - k * P, -r, r); }      // how much of the way from 0 to x is behind threads that look r wide on each side
float clear(float x, float w, float slant) { float r = R * sqrt(1.0 + slant * slant), h = w * 0.6; return clamp(1.0 - (covered(x + h, r) - covered(x - h, r)) / (2.0 * h), 0.0, 1.0); }      // the open part of what a pixel w wide covers
void main() {
  vec2 s = (gl_FragCoord.xy / uPx * 2.0 - 1.0 - uMid) * vec2(uPx.x / uPx.y, 1.0) * uTan; vec3 d = uFw + uRt * s.x + uUp * s.y; float t = -uNet.z / d.z; if (t <= 0.0) discard;
  vec2 rel = uNet.xy + d.xy * t, q = rel + uPhase, w = max(fwidth(rel), vec2(1e-7)); float foot = max(w.x, w.y) / P, close = smoothstep(0.16, 0.07, foot);      // w: a pixel's width on the cloth
  float T = mix(passes(d), clear(rel.x, w.x, d.x / d.z) * clear(rel.y, w.y, d.y / d.z), smoothstep(0.52, 0.30, foot)), front = uCam.z > uZs ? 1.0 : 0.75; vec3 V = -normalize(d);
  vec3 c = light(q, vec3(0.0, 0.0, 1.0), 1.0, V) * front * (1.0 - T) / ${f(1 - M.NET.open)}; float a = T;
  if (close > 0.0) {      // four lines of sight to a pixel, so that a thread's edge is smooth
    vec3 cc = vec3(0.0); float aa = 0.0; vec3 du = uRt * (uTan * 2.0 / uPx.y), dv = uUp * (uTan * 2.0 / uPx.y);
    for (int k = 0; k < 4; k++) { vec2 j = vec2(k == 0 ? -0.125 : k == 1 ? 0.375 : k == 2 ? 0.125 : -0.375, k == 0 ? -0.375 : k == 1 ? -0.125 : k == 2 ? 0.375 : 0.125); vec3 e = d + du * j.x + dv * j.y, n = vec3(0.0, 0.0, 1.0); float b = 1e9; bool g = thread(uNet, e, 0, b, n); g = thread(uNet, e, 1, b, n) || g; if (g) { if (dot(n, e) > 0.0) n = -n; cc += light(uNet.xy + e.xy * b + uPhase, n, 0.0, V) / ${f(1 - M.NET.open)} + jungleAt(vec3(q, ${f(M.SCREEN.z)}), 6.0) * 0.10 + 0.012; } else aa += 0.25; }
    c = mix(c, cc * 0.25 * front, close); a = mix(a, aa, close);
  }
  o = vec4(tone(c * uExpo), a);
}`;

// Light in hazy air, for one projector: along the line of sight, the light its beam holds at each place is added up.
// light added up, fitted to the screen, with a fine fixed grain that keeps dark gradients from showing steps
export const LAST_FS = HEAD0 + `
out vec4 o; uniform sampler2D uPic;${TONE}
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = tone(texelFetch(uPic, p, 0).rgb); float g = fract(52.9829189 * fract(dot(vec2(p), vec2(0.06711056, 0.00583715)))); o = vec4(c + (g - 0.5) / 255.0, 1.0); }`;
export const HAZE_VS = HEAD0 + `
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
export const HAZE_FS = HEAD0 + `
out vec4 o; uniform vec3 uRt, uUp, uFw, uCam; uniform vec2 uPx, uMid, uDepth; uniform float uTan, uExpo, uAmount;
uniform vec3 uL, uO, uNn, uUu, uVv; uniform vec4 uR; uniform vec4 uC; uniform int uKind, uI;      // the lens; the plane it lights and that plane's two directions; the lit part; how far along the beam (1: at the plane); which picture
${TONE}${LIGHT}
bool cut(inout vec2 t, float a, float b) { if (abs(b) < 1e-9) return a <= 0.0; float x = -a / b; if (b > 0.0) t.y = min(t.y, x); else t.x = max(t.x, x); return t.x < t.y; }      // keeps the part where a + b t <= 0
void main() {
  vec2 s = (gl_FragCoord.xy / uPx * 2.0 - 1.0 - uMid) * vec2(uPx.x / uPx.y, 1.0) * uTan; vec3 d = uFw + uRt * s.x + uUp * s.y, w = uCam - uL; vec2 t = vec2(uDepth.x, uDepth.y);
  float D = dot(uO - uL, uNn), c0 = dot(w, uNn) / D, c1 = dot(d, uNn) / D, a0 = dot(w, uUu), a1 = dot(d, uUu), b0 = dot(w, uVv), b1 = dot(d, uVv), lu = dot(uL - uO, uUu), lv = dot(uL - uO, uVv);
  if (!cut(t, uC.x - c0, -c1) || !cut(t, c0 - uC.y, c1)) discard;
  if (!cut(t, a0 + (lu - uR.z) * c0, a1 + (lu - uR.z) * c1) || !cut(t, -a0 - (lu - uR.x) * c0, -a1 - (lu - uR.x) * c1)) discard;
  if (!cut(t, b0 + (lv - uR.w) * c0, b1 + (lv - uR.w) * c1) || !cut(t, -b0 - (lv - uR.y) * c0, -b1 - (lv - uR.y) * c1)) discard;
  if (uC.z > 0.5) { if (!cut(t, uCam.y - ${f(M.ROOM.ceil)}, d.y) || !cut(t, -uCam.y, -d.y) || !cut(t, uCam.x - 39.0, d.x) || !cut(t, -uCam.x - 39.0, -d.x) || !cut(t, ${f(M.SCREEN.z)} - uCam.z, -d.z)) discard; }
  const int N = 26; float L = length(d), h = (t.y - t.x) / float(N), grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec3 sum = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec3 p = uCam + d * (t.x + h * (float(i) + 0.15 + 0.7 * grain)); float c = max(dot(p - uL, uNn) / D, 0.001); vec2 q = vec2(lu + dot(p - uL, uUu) / c, lv + dot(p - uL, uVv) / c); vec3 at = uO + uUu * q.x + uVv * q.y, pic;
    if (uC.z > 0.5 && p.z < ${f(M.SCREEN.z)} + p.x * p.x / ${f(2 * M.SCREEN.R)}) continue;
    float lod = clamp(log2(h * L * ${f(FILM[0])} / 62.0 / c) - 0.5, 0.0, 6.0);
    if (uKind == 0) { pic = filmBlur(at.xy, lod) * part(uI, at.y); if (uC.z > 0.5) pic *= passes(at - uL); } else if (uKind == 1) pic = jungleAt(at, lod) * 0.6; else pic = sideAt(at.zy, at.x, lod) * 0.8;
    c = max(c, 0.05); sum += pic / (c * c);
  }
  gl_FragDepth = clamp((uDepth.y + uDepth.x - 2.0 * uDepth.y * uDepth.x / max(t.x, uDepth.x * 1.0001)) / (uDepth.y - uDepth.x) * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = sum * h * L * uAmount; c *= uExpo; o = vec4(uLinear > 0.5 ? c : c / (1.0 + max(c.r, max(c.g, c.b))), 0.0);
}`;

// dots of light at the gauze, each drawn out a little along its way
export const DOT_VS = HEAD0 + `
layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec4 aC; uniform mat4 uVP; uniform vec2 uPx; out vec2 q; out vec4 vC; flat out float vLen;
void main() {
  vec4 a = uVP * vec4(aA.xyz, 1.0), b = uVP * vec4(aB.xyz, 1.0); vec2 sa = a.xy / a.w * uPx * 0.5, sb = b.xy / b.w * uPx * 0.5, d = sa - sb; float l = length(d), r = aA.w; vec2 u = l > 0.01 ? d / l : vec2(1.0, 0.0), n = vec2(-u.y, u.x);
  float e = float(gl_VertexID & 1) * 2.0 - 1.0, g = float(gl_VertexID >> 1) * 2.0 - 1.0; bool front = e > 0.0; vec4 c = front ? a : b; vec2 s = (front ? sa : sb) + u * e * (r + 1.0) + n * g * (r + 1.0);
  q = vec2(front ? l + r + 1.0 : -r - 1.0, g * (r + 1.0)) / r; vLen = l / r; vC = aC; gl_Position = a.w < aB.w || b.w < aB.w ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(s / (uPx * 0.5) * c.w, c.z, c.w);
}`;
export const DOT_FS = HEAD0 + `
in vec2 q; in vec4 vC; flat in float vLen; out vec4 o;${TONE}
void main() { float x = clamp(q.x, 0.0, vLen), tail = vLen > 0.01 ? x / vLen : 1.0; vec2 p = vec2(q.x - x, q.y); float d = length(p), w = fwidth(d), r = mix(0.35, 1.0, tail); float a = (1.0 - smoothstep(r - w, r + w, d)) * vC.a * mix(0.05, 1.0, tail * tail); if (a <= 0.004) discard; o = vec4(tone(vC.rgb) * a, a); }`;
