// Plasma globe: the shaders. Light is added up in a picture with room for very bright parts (half floats), then the brightest
// parts spill a little, as they do in a camera, and one curve fits the result to the screen.
//
// The glow of a streamer is worked out exactly, not stepped through. A streamer is a chain of straight pieces, and each piece is a
// row of small round glows. Seen along any line of sight, one round glow at a distance b gives 1 / (1 + b²/a²)^(5/2), and the sum of
// that along a straight piece has a closed form. So a streamer looks right from every side, joins have no seams, and it costs
// about the same as drawing a flat ribbon.
import { R_GLASS, LIGHT } from './model.js?v=c81e4d9c';
import { TOP, SEAT, EDGE, OUT } from './shape.js?v=c81e4d9c';
const RIM = Math.sqrt(1 - (R_GLASS / OUT) ** 2);      // how square to the glass a line of sight must be to get inside
export const SEGS = 192;      // how many coarse places along the streamers there can be, for the light that falls on things and for the mirrors

const ROOM = `
// the room: a dim hall with blue walls, small warm lamps in the ceiling and one tall window; and the pink table with its black well
const vec3 LAMP[9] = vec3[9](normalize(vec3(-0.55, 0.80, 0.38)), normalize(vec3(-0.38, 0.82, 0.44)), normalize(vec3(0.42, 0.86, 0.30)), normalize(vec3(0.75, 0.62, -0.35)), normalize(vec3(-0.80, 0.50, -0.42)), normalize(vec3(0.05, 0.72, -0.72)), normalize(vec3(0.60, 0.55, 0.62)), normalize(vec3(0.50, 0.58, 0.68)), normalize(vec3(-0.12, 0.93, -0.10)));
vec3 room(vec3 d, float soft) {
  vec3 wall = mix(vec3(0.010, 0.018, 0.052), vec3(0.024, 0.042, 0.125), smoothstep(-0.25, 0.35, d.y)), roof = vec3(0.013, 0.015, 0.026), ground = vec3(0.012, 0.012, 0.019);
  vec3 c = mix(wall, roof, smoothstep(0.35, 0.75, d.y)); c = mix(c, ground, smoothstep(-0.10, -0.46, d.y));
  float blur = 0.00016 + 0.020 * soft, seen = dot(fwidth(d), vec3(0.4)); blur = max(blur, seen * seen * 0.5);
  for (int i = 0; i < 9; i++) { float x = 1.0 - dot(d, LAMP[i]); c += vec3(1.0, 0.82, 0.60) * 0.016 / (blur + 0.00012) * exp(-x / blur); c += vec3(1.0, 0.78, 0.55) * 0.008 / (1.0 + x * 160.0); }
  vec2 w = vec2(atan(d.x, d.z) + 1.05, d.y - 0.34); vec2 e = smoothstep(vec2(0.13, 0.22) + 0.10 * soft, vec2(0.10, 0.19) - 0.05 * soft, abs(w)); float bars = mix(smoothstep(0.004, 0.010, abs(w.x)) * smoothstep(0.004, 0.010, abs(w.y + 0.02)), 1.0, min(1.0, soft * 3.0));
  return c + vec3(0.30, 0.42, 0.66) * 0.8 * e.x * e.y * bars;
}
vec3 around(vec3 p, vec3 d, float soft) {      // what is seen from p, along d: the room, or the table if that is in the way
  vec3 c = room(d, soft); if (d.y > -0.002) return c; vec2 q = p.xz + d.xz * (${TOP.toFixed(4)} - p.y) / d.y; float r = length(q);
  return mix(mix(vec3(0.004), vec3(0.150, 0.040, 0.040), smoothstep(${(SEAT + 0.84).toFixed(2)}, ${(SEAT + 0.97).toFixed(2)}, r)), c, smoothstep(${(EDGE - 0.1).toFixed(2)}, ${EDGE.toFixed(2)}, r));
}`;
// The light gathered along a line of sight (from o along the unit d) from one piece, p to q, whose glow has the width a. y: where the line passes nearest.
export const GLOW = `
float piece(vec3 o, vec3 d, vec3 p, vec3 q, float a, out float y, out float near) {
  vec3 u = q - p; float L = max(length(u), 1e-9); u /= L; vec3 w = cross(p - o, d), v = cross(u, d); float ia = 1.0 / a, B = dot(w, v) * ia, C = max(dot(v, v), 2e-3), A = dot(w, w) * ia * ia;
  L *= ia; float x = clamp(-B / C, 0.0, L); y = x / L; near = A + (2.0 * B + C * x) * x;
  float al = 1.0 + A, D = max(al * C - B * B, C * 0.999), k = 1.0 / (3.0 * D), c2 = 2.0 * C * k / D;
  float q0 = inversesqrt(al), q1 = inversesqrt(al + (2.0 * B + C * L) * L), f0 = B, f1 = C * L + B;
  return f1 * q1 * (k * q1 * q1 + c2) - f0 * q0 * (k * q0 * q0 + c2);
}`;
const LIGHTS = `
uniform highp sampler2D uS; uniform int uSn;      // coarse places along the streamers. Row 0: the place and the width. Row 1: the light of the piece from it to the next; its fourth number is 0 where a streamer ends
vec4 at(int i) { return texelFetch(uS, ivec2(i, 0), 0); } vec4 lit(int i) { return texelFetch(uS, ivec2(i, 1), 0); }
vec3 mirrored(vec3 o, vec3 d, int by, float spread) {      // the streamers as seen from o along d, in fine pieces (by = 1) or coarser ones (by = 2). spread: how far the mirror, or one dot of the screen, spreads what it shows, as an angle
  vec3 s = vec3(0.0); float y, b;
  for (int i = 0; i + by < uSn; i += by) { vec4 c = lit(i); if (c.a < 0.5) continue; vec4 p = at(i), q = at(i + by); if (dot(p.xyz - o, d) < 0.0 && dot(q.xyz - o, d) < 0.0) continue;
    float w = length(vec2(p.w, spread * 0.5 * length(p.xyz + q.xyz - 2.0 * o))); s += c.rgb * piece(o, d, p.xyz, q.xyz, w, y, b) * p.w / w; }
  return s;
}
vec3 fall(vec3 p, vec3 n, float wrap) {      // the light the streamers throw on a surface
  vec3 s = vec3(0.0);
  for (int i = 0; i + 2 < uSn; i += 2) { vec4 c = lit(i); if (c.a < 0.5) continue; vec4 a = at(i); vec3 e = at(i + 2).xyz - a.xyz, m = a.xyz + e * clamp(dot(p - a.xyz, e) / max(dot(e, e), 1e-6), 0.15, 0.85) - p; float r2 = dot(m, m) + 0.05; s += c.rgb * a.w * length(e) * max(dot(n, m) * inversesqrt(r2) + wrap, 0.0) / (r2 * (1.0 + wrap)); }
  return s;
}`;

export const FULL_VS = `#version 300 es
out vec2 q; void main() { q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(q, 0.0, 1.0); }`;
export const BACK_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform vec3 uRt, uUp, uFw; uniform vec2 uLens, uMid; uniform float uRoom;
${ROOM}
void main() { vec3 d = normalize(uFw + uRt * (q.x - uMid.x) * uLens.x + uUp * (q.y - uMid.y) * uLens.y); o = vec4(room(d, 1.0) * uRoom, 1.0); }`;

// The solid parts and the glass. Places are given from the camera, so that they stay exact however close it is.
export const SOLID_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM;
uniform mat4 uVP; uniform vec3 uCam; uniform mat3 uTurn; uniform vec3 uOff; uniform float uPress;
out vec3 vP, vN, vL; out vec3 vM;
void main() {
  vec3 p = uTurn * aP + uOff; vN = uTurn * aN;
  if (uPress > 0.0) { float r = length(p); if (r < uPress) { p *= uPress / r; vN = normalize(mix(vN, -p / uPress, 0.85)); } }      // the pad of the finger flattens on the glass
  vL = p; vP = p - uCam; vM = aM; gl_Position = uVP * vec4(vP, 1.0);
}`;
const NOISE = `
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0, 1); return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y), mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z); }`;
export const SOLID_FS = `#version 300 es
precision highp float; in vec3 vP, vN, vL; in vec3 vM; out vec4 o; uniform float uRoom, uLong;
${ROOM}${GLOW}${LIGHTS}${NOISE}
void main() {
  int m = int(vM.x + 0.5); float open = vM.y, rough = 0.5, metal = 0.0, alpha = 1.0, wrap = 0.0, gloss = 1.0; vec3 base = vec3(0.5);
  vec3 N = normalize(vN), V = normalize(-vP); if (dot(N, V) < 0.0) { if (m >= 5) discard; N = -N; } float r = length(vL.xz);      // the finger is open at the back, where it fades away: its inside is not drawn
  if (m == 0) { float near = smoothstep(0.10, 0.02, fwidth(vL.x) + fwidth(vL.z)), g = 0.5 + (noise(vL * 34.0) - 0.5) * near, f = noise(vL * vec3(0.5, 1.0, 0.7)); base = mix(vec3(0.52, 0.155, 0.185), vec3(0.60, 0.195, 0.215), 0.5 * g + 0.5 * f); rough = 0.46; N = normalize(N + (g - 0.5) * vec3(0.022, 0.0, 0.022)); }
  else if (m == 1) { base = vec3(0.020, 0.022, 0.028); rough = 0.34; }
  else if (m == 2) { base = vec3(0.86, 0.60, 0.24); metal = 0.85; rough = 0.36; }
  else if (m == 3) { base = vec3(0.022, 0.022, 0.027); rough = 0.55; }
  else if (m == 4) { base = vec3(0.80, 0.81, 0.84); metal = 1.0; rough = 0.04; }
  else {      // the finger: s runs back from its tip, open is the angle round it from the middle of the nail, side goes from there to the nail's edge
    float s = vM.z, side = sin(min(abs(open), 1.5708)) / 0.72, back = 1.18 - 0.20 * side * side, tip = 0.15 + 0.10 * side * side, nail = step(abs(open), 1.5708) * smoothstep(back + 0.02, back - 0.02, s) * smoothstep(tip - 0.015, tip + 0.015, s) * smoothstep(1.02, 0.97, side), fold = nail * (1.0 - nail) * 4.0; open = 1.0;
    float g = noise(vL * 26.0), f = noise(vL * 7.0); base = mix(vec3(0.56, 0.30, 0.20), vec3(0.68, 0.40, 0.29), 0.35 + 0.4 * f + 0.25 * g); base = mix(base, vec3(0.66, 0.27, 0.20), smoothstep(1.6, 0.0, s) * 0.55);
    vec3 plate = mix(vec3(0.74, 0.40, 0.33), vec3(0.82, 0.58, 0.50), smoothstep(back - 0.30, back - 0.18, s) * (1.0 - side * side)); plate = mix(plate, vec3(0.88, 0.76, 0.68), smoothstep(tip + 0.07, tip + 0.04, s));
    base = mix(base, plate, nail) * (1.0 - 0.35 * fold); rough = mix(0.58, 0.26, nail); wrap = 0.35; N = normalize(N + (g - 0.5) * 0.10 * (1.0 - nail));
  }
  if (m >= 5) { alpha = smoothstep(uLong, uLong - 2.4, vM.z); if (alpha < 0.004) discard; }
  float hall = mix(0.25, 1.0, open);
  // the lamps, taken together as one soft light from above, and what comes back off the walls and floor
  vec3 KEY = normalize(vec3(-0.15, 0.95, 0.42)); float kd = max(dot(N, KEY) + wrap, 0.0) / (1.0 + wrap);
  vec3 diff = vec3(1.0, 0.82, 0.62) * 0.34 * kd * open * open + mix(vec3(0.020, 0.018, 0.022), vec3(0.035, 0.044, 0.080), 0.5 + 0.5 * N.y) * hall;
  vec3 lit = base * (1.0 - metal) * (diff * uRoom + fall(vP, N, wrap) * 0.34 * mix(0.6, 1.0, open));
  vec3 R = reflect(-V, N); float foot = 0.8 * length(fwidth(R)), nv = max(dot(N, V), 0.0), fr = pow(1.0 - nv, 5.0); vec3 F0 = mix(vec3(0.04), base, metal), F = F0 + (max(vec3(1.0 - rough), F0) - F0) * fr;
  vec3 sheen = (m == 4 ? around(vL, R, rough) : room(R, rough)) * uRoom * hall;
  if (m == 4) sheen += mirrored(vP + N * 0.01, R, 1, foot) * 0.9; else if (m <= 3) sheen += fall(vP, R, 0.0) * (0.16 + 0.5 * (1.0 - rough)) * open;
  o = vec4(lit + sheen * F, 1.0) * alpha;
}`;
// The glass: two thin walls. What it sends back grows toward the rim. It also takes a little of the light that comes through it.
// Seen near the edge, a line of sight runs inside the wall the whole way and never gets into the globe: there the glass bends it far
// round, and shows a bright or dark band as wide as the wall.
export const GLASS_FS = `#version 300 es
precision highp float; in vec3 vP, vN, vL; in vec3 vM; out vec4 o; uniform float uRoom, uFront;
${ROOM}${GLOW}${LIGHTS}
float fresnel(float c) { float s = 1.0 - c, s2 = s * s; return 0.043 + 0.957 * s2 * s2 * s; }
void main() {
  vec3 N = normalize(vN), V = normalize(-vP); float nv = abs(dot(N, V)); vec3 I = -V; if (dot(N, V) < 0.0) N = -N; vec3 R = reflect(I, N);
  float f = fresnel(nv), sn = sqrt(1.0 - nv * nv), rim = smoothstep(${RIM.toFixed(4)} + 0.012, ${RIM.toFixed(4)} - 0.012, nv);
  vec3 c = around(vL, R, 0.0) * uRoom; if (uFront < 0.5) { if (rim > 0.99) discard; c = c * (2.0 * f / (1.0 + f)) + mirrored(vP + R * 0.05, R, 2, 0.20) * f * 1.6; o = vec4(c, 0.02 + 2.0 * f / (1.0 + f) * 0.8) * (1.0 - rim); return; }      // the far wall shows the streamers a second time, faintly and blurred: blown glass is a poorer mirror than the polished ball
  float turn = 2.0 * (asin(sn) - asin(sn / 1.52)); vec3 T = normalize(I + N * nv), B = normalize(cos(turn) * I - sin(turn) * normalize(N - I * dot(N, I)));      // through the wall and out again
  vec3 through = around(vL, B, 0.05) * uRoom * 0.85; float both = 2.0 * f / (1.0 + f);
  o = vec4(mix(c * both, c * f + through * (1.0 - f) * (1.0 - f), rim), mix(0.03 + both * 0.8, 1.0, rim));
}`;

// one piece of a streamer, on a flat card that covers its glow
export const SEG_VS = `#version 300 es
precision highp float; layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec4 aC; layout(location = 3) in vec4 aD;      // ends from the camera, with widths; strength and neon's share at each end; µs since the tip passed each end
uniform mat4 uVP; uniform vec2 uPx; uniform float uNear;
flat out vec4 vA, vB, vC, vD; out vec3 vR; uniform vec3 uRt, uUp, uFw; uniform vec2 uLens, uMid;
void main() {
  vA = aA; vB = aB; vC = aC; vD = aD; vec4 a = uVP * vec4(aA.xyz, 1.0), b = uVP * vec4(aB.xyz, 1.0);
  if (a.w < uNear || b.w < uNear) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vR = vec3(0.0); return; }
  float k = uPx.y / uLens.y * 0.5; vec2 sa = a.xy / a.w * uPx * 0.5, sb = b.xy / b.w * uPx * 0.5, d = sb - sa; float l = length(d); vec2 u = l > 1e-3 ? d / l : vec2(1.0, 0.0), n = vec2(-u.y, u.x);
  float ra = 5.0 * aA.w * k / a.w + 1.0, rb = 5.0 * aB.w * k / b.w + 1.0, e = float(gl_VertexID & 1), f = float(gl_VertexID >> 1) * 2.0 - 1.0, r = max(ra, rb);
  vec2 s = (e > 0.5 ? sb + u * r : sa - u * r) + n * f * r, q = s / (uPx * 0.5); vec4 c = e > 0.5 ? b : a;
  vR = uFw + uRt * (q.x - uMid.x) * uLens.x + uUp * (q.y - uMid.y) * uLens.y; gl_Position = vec4(q * c.w, c.z, c.w);
}`;
export const SEG_FS = `#version 300 es
precision highp float; flat in vec4 vA, vB, vC, vD; in vec3 vR; out vec4 o;
uniform vec3 uXe, uNe; uniform float uInst, uRise, uGain, uLag;      // uInst: 0 the light averaged over cycles, 1 the light at this instant
${GLOW}
float light(float t, float rise) { float s = max(t, 0.0); return (t > 0.0 ? 1.0 - 0.5 * exp(-t / rise) : 0.5 * exp(t / rise)) * (${LIGHT.map(([k, tau]) => `${k.toFixed(3)} * exp(-s / ${tau.toFixed(3)})`).join(' + ')}); }
void main() {
  vec3 d = normalize(vR); float a = max(vA.w, vB.w), y, b; float I = piece(vec3(0.0), d, vA.xyz, vB.xyz, a, y, b); if (b > 25.0) discard; I *= 1.0 - smoothstep(6.0, 25.0, b);
  float now = mix(1.0, light(mix(vD.x, vD.y, y) - uLag * b * a, uRise + 0.45 * uLag * b * a), uInst), n = mix(vC.z, vC.w, y);
  o = vec4(mix(uXe, uNe, n) * I * mix(vC.x, vC.y, y) * now * uGain, 0.0);
}`;
// the thin glow on the ball, strongest where streamers stand
export const SKIN_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uCam, uUp; uniform float uR; out vec3 vR;      // a card square to the way to the ball, just in front of it
void main() { vec2 q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vec3 c = normalize(uCam), a = normalize(cross(uUp, c)), b = cross(c, a); vR = -uCam + (a * q.x + b * q.y) * uR * 1.7 + c * uR * 1.02; gl_Position = uVP * vec4(vR, 1.0); }`;
export const SKIN_FS = `#version 300 es
precision highp float; in vec3 vR; out vec4 o; uniform vec3 uCam, uTint; uniform float uR, uAmp, uGain; uniform vec4 uFeet[20]; uniform int uFn;
void main() {
  vec3 d = normalize(vR), c = -uCam; float m = dot(c, d); vec3 n = c - d * m; float b = length(n), h = 0.085 * uR, g; vec3 at;
  if (b < uR) { float x = sqrt(uR * uR - b * b); g = h * uR / (x + sqrt(0.6366 * h * uR)); at = normalize(d * (m - x) - c); } else { g = exp(-(b - uR) / h) * sqrt(6.2832 * b * h); at = normalize(-n); }
  float s = 0.30; for (int i = 0; i < uFn; i++) { float q = max(0.0, 1.0 - dot(at, uFeet[i].xyz)); s += uFeet[i].w * (0.9 * exp(-q * 26.0) + 1.5 * exp(-q * 260.0)); }
  o = vec4(uTint * g / uR * s * uAmp * uGain, 0.0);
}`;
// where a streamer meets the glass: its light spreads over the inside
export const SPOT_VS = `#version 300 es
precision highp float; layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; uniform mat4 uVP; uniform vec3 uCam; out vec2 q; out vec4 vC;      // the way out from the middle, with its size; light
void main() { q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vec3 n = aA.xyz, u = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0))), v = cross(n, u); vC = aB; vec3 p = normalize(n * 7.47 + (u * q.x + v * q.y) * aA.w) * 7.47; gl_Position = uVP * vec4(p - uCam, 1.0); }`;
export const SPOT_FS = `#version 300 es
precision highp float; in vec2 q; in vec4 vC; out vec4 o;
void main() { float r = dot(q, q); if (r > 1.0) discard; float s = 1.0 - r; o = vec4(vC.rgb * (0.55 * s * s + 0.45 * exp(-r * 14.0)) * s, 0.0); }`;

// dots: free electrons (with a minus sign), atoms that have lost one (with a plus sign), and plain atoms
export const DOT_VS = `#version 300 es
precision highp float; layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; uniform mat4 uVP; uniform vec2 uPx; out vec2 q; out vec4 vC; flat out float vR, vK;
void main() { vec4 a = uVP * vec4(aA.xyz, 1.0); q = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0); vK = floor(aA.w / 100.0); vR = aA.w - 100.0 * vK; vC = aB; float r = vR + 1.0; gl_Position = a.w <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(a.xy + q * r / (uPx * 0.5) * a.w, a.z, a.w); q *= r; }`;
export const DOT_FS = `#version 300 es
precision highp float; in vec2 q; in vec4 vC; flat in float vR, vK; out vec4 o;
void main() {
  float r = length(q), in1 = clamp(vR - r + 0.5, 0.0, 1.0); if (in1 <= 0.0) discard; vec3 c = vC.rgb;
  if (vK > 0.5) { c *= 0.80 + 0.35 * (1.0 - r / vR) ; float w = max(vR * 0.13, 0.55), l = vR * 0.52, bar = clamp(w - abs(q.y) + 0.5, 0.0, 1.0) * clamp(l - abs(q.x) + 0.5, 0.0, 1.0), up = clamp(w - abs(q.x) + 0.5, 0.0, 1.0) * clamp(l - abs(q.y) + 0.5, 0.0, 1.0); c = mix(c, vec3(0.012, 0.012, 0.02), max(bar, vK > 1.5 ? up : 0.0) * smoothstep(3.0, 4.0, vR)); }
  o = vec4(c, 1.0) * in1 * vC.a;
}`;
// an atom: its cloud of electrons, thick in the middle and thin at the edge
export const ATOM_VS = `#version 300 es
precision highp float; layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; uniform mat4 uVP; uniform vec3 uRt, uUp; out vec2 q; out vec4 vC; flat out float vS;      // place and radius; color and strength; strength over 1 is a wide, thin cloud
void main() { q = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * 1.06; vC = aB; vS = step(1.5, aB.a); gl_Position = uVP * vec4(aA.xyz + (uRt * q.x + uUp * q.y) * aA.w, 1.0); }`;
export const ATOM_FS = `#version 300 es
precision highp float; in vec2 q; in vec4 vC; flat in float vS; out vec4 o;
void main() {
  float r2 = dot(q, q); if (r2 > 1.0) discard; float z = sqrt(1.0 - r2);
  if (vC.a > 3.5) { float k = (vC.a - 4.0) * (0.65 * exp(-r2 * 3.0) + 0.35 * exp(-r2 * 60.0)) * smoothstep(1.0, 0.7, r2); o = vec4(vC.rgb * k, 0.0); return; }      // light on its way out
  if (vS > 0.5) { float r = sqrt(r2), k = (vC.a - 2.0) * (0.16 * z + 0.55 * exp(-(r - 0.78) * (r - 0.78) * 38.0) * z + 0.10 * exp(-r2 * 30.0)); o = vec4(vC.rgb * k * 1.5, k * 0.45); return; }
  vec3 n = vec3(q, z); float key = max(dot(n, normalize(vec3(-0.45, 0.65, 0.62))), 0.0), rim = pow(1.0 - z, 2.0); float a = smoothstep(0.0, 0.34, z);
  vec3 c = vC.rgb * (0.20 + 0.85 * key + 0.35 * rim) + vec3(0.9) * pow(max(dot(reflect(vec3(0, 0, -1), n), normalize(vec3(-0.45, 0.65, 0.62))), 0.0), 26.0) * 0.22 * min(1.0, max(vC.r, vC.b) * 1.2);
  o = vec4(c, 1.0) * a * vC.a;
}`;

// ---- the picture's last steps
export const DOWN_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uT; uniform vec2 uPix; uniform float uTop;
void main() { vec2 u = q * 0.5 + 0.5; vec3 c = texture(uT, u).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture(uT, u + uPix * vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0)).rgb; c /= 8.0; if (uTop > 0.0) c *= min(1.0, uTop / max(max(c.r, max(c.g, c.b)), 1e-4)); o = vec4(c, 1.0); }`;
export const UP_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uT; uniform vec2 uPix; uniform float uK;
void main() { vec2 u = q * 0.5 + 0.5; vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 s = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0); c += texture(uT, u + uPix * s * 0.5).rgb * 2.0 + texture(uT, u + uPix * (i < 2 ? vec2(s.x, 0.0) : vec2(0.0, s.x))).rgb; } o = vec4(c / 12.0 * uK, 1.0); }`;
export const LAST_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uT, uB; uniform float uSpill, uSeed;
vec3 tone(vec3 c) { c *= 0.92; c = mix(c, vec3(dot(c, vec3(0.25, 0.45, 0.30))), smoothstep(0.5, 5.0, max(c.r, max(c.g, c.b))) * 0.62); c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }      // very bright light turns paler, as it does in a camera
void main() { vec2 u = q * 0.5 + 0.5; vec3 c = texture(uT, u).rgb + texture(uB, u).rgb * uSpill; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; o = vec4(tone(max(c, 0.0)) + n / 255.0, 1.0); }`;
