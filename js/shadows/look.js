// Colored shadows: the shaders. Three lamps are the only light in the room, so a place is described by how much of each lamp's light reaches it.
// One matrix, uMix, turns those three amounts into the screen's red, green and blue, with the lamps' sliders in it. Those numbers can fall
// below 0, because LEDs make purer colors than a screen can. The last step finds the nearest color that the screen has.
import { IRIS, LENS_AT, NODE, RETINA, BALL, CONE, CORNEA, WALL, STRAY_WALL, LUM, KNEE, TIP } from './model.js?v=99e01544';
import { STUFF, WINDOW } from './eye.js?v=99e01544';
const f = (v, d = 5) => v.toFixed(d), v3 = (a) => `vec3(${a.map((v) => f(v)).join(', ')})`;
export const PATCH = 12;      // the wall, as this many squares that send light back into the room

export const NOISE = `
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0, 1); return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y), mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z); }`;
const LIGHT = `
uniform vec3 uQ[3], uAx[3]; uniform float uRef; uniform mat3 uMix; uniform vec3 uGlow[${PATCH}], uSquare[${PATCH}], uAmb; uniform float uArea;
uniform highp sampler2DShadow uSh; uniform mat4 uSM[3];
float beam(float c) { if (c <= 0.0) return 0.0; float a = acos(min(1.0, c)) / 0.36652; return exp2(-a * a) * 0.98 + 0.02 * c; }
float lands(int i, vec3 p, vec3 n, float wrap) { vec3 d = p - uQ[i]; float r2 = dot(d, d); d *= inversesqrt(r2); return max((-dot(d, n) + wrap) / (1.0 + wrap), 0.0) * beam(dot(d, uAx[i])) / r2 / uRef; }
float clear(int i, vec3 p, vec3 n, float soft) {      // how much of lamp i can be seen from p, past the person
  vec4 q = uSM[i] * vec4(p + n * (0.006 + 0.25 * soft), 1.0); vec3 s = q.xyz / q.w * 0.5 + 0.5; if (q.w <= 0.0 || any(lessThan(s.xy, vec2(0.01))) || any(greaterThan(s.xy, vec2(0.99)))) return 1.0; float r = max(soft * 0.5 * uSM[i][1][1] / q.w, 0.0006), t = 0.0;
  for (int k = 0; k < 12; k++) { float a = float(k) * 2.399963, m = sqrt((float(k) + 0.5) / 12.0) * r; t += texture(uSh, vec3((s.x + m * cos(a) + float(i)) / 3.0, s.y + m * sin(a), s.z - 0.0004)); } return t / 12.0;
}
vec3 bounced(vec3 p, vec3 n) {      // light that comes off the wall
  vec3 s = vec3(0.0); for (int k = 0; k < ${PATCH}; k++) { vec3 d = uSquare[k] - p; float r2 = dot(d, d) + 0.05; vec3 u = d * inversesqrt(r2); s += uGlow[k] * max(dot(u, n) * 0.85 + 0.15, 0.0) * max(-u.z, 0.0) / r2; } return s * uArea / 3.14159 + uAmb;
}`;

// ---- the person
const SKIN = `layout(location = 0) in vec3 aP; layout(location = 1) in vec2 aN; layout(location = 2) in vec4 aW; layout(location = 3) in vec2 aM;
uniform vec3 uLo, uHi; uniform mat4 uPart[5];
mat4 bones() { float w = 1.0 - aW.x - aW.y - aW.z - aW.w; return uPart[0] * w + uPart[1] * aW.x + uPart[2] * aW.y + uPart[3] * aW.z + uPart[4] * aW.w; }`;
export const BODY_VS = `#version 300 es
precision highp float; ${SKIN}
uniform mat4 uVP; uniform vec3 uCam, uEyes[2]; uniform vec2 uGaze; out vec3 vP, vN, vL, vB; flat out float vM; out float vO, vH, vLip;
${LIGHT}
void main() {
  vec3 l = mix(uLo, uHi, aP), n = vec3(aN, 1.0 - abs(aN.x) - abs(aN.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  vL = l; for (int k = 0; k < 2; k++) {      // the lids go up and down with the eye, the upper one a little more than the lower one
    vec3 d = l - uEyes[k]; float w = smoothstep(0.0225, 0.0140, length(d)) * smoothstep(0.004, -0.004, d.z) * mix(0.85, 0.97, smoothstep(-0.004, 0.004, d.y)), t = (uGaze[k] + 0.11) * w, c = cos(t), s = sin(t); l = uEyes[k] + vec3(d.x, d.y * c - d.z * s, d.y * s + d.z * c); }
  mat4 b = bones(); vec3 p = (b * vec4(l, 1.0)).xyz; vP = p; vN = mat3(b) * normalize(n); vM = aM.x; vLip = aM.x > 1.5 && aM.x < 2.5 ? 1.0 : 0.0; vO = aM.y / 255.0; vH = aW.x; vB = bounced(p, normalize(vN)); gl_Position = uVP * vec4(p - uCam, 1.0);
}`;
export const BODY_FS = `#version 300 es
precision highp float; in vec3 vP, vN, vL, vB; flat in float vM; in float vO, vH, vLip; out vec4 o; uniform vec3 uCam, uEyes[2], uKnee[10]; uniform vec4 uHole;
${LIGHT}${NOISE}
void main() {
  float alpha = 1.0 - uHole.w * max(smoothstep(0.02, 0.35, vH), 1.0 - smoothstep(0.16, 0.24, distance(vP, uHole.xyz))); if (alpha < 0.004) discard;      // the head fades away as the view goes in to the eye
  int m = int(vM + 0.5); vec3 N = normalize(vN), V = normalize(uCam - vP), base; if (!gl_FrontFacing) N = -N; float rough = 0.5, spec = 0.028; vec3 wrap = vec3(0.0); float fine = 1.0 - smoothstep(0.0004, 0.0016, length(fwidth(vL)));
  if (m <= 2) {      // skin, nails, lips. The three numbers are how much of the red, the green and the blue lamp's light it sends back
    float a = noise(vL * 22.0), b = noise(vL * 90.0), c = noise(vL * vec3(900.0, 380.0, 900.0)); base = mix(vec3(0.49, 0.300, 0.225), vec3(0.61, 0.395, 0.305), 0.55 * a + 0.45 * b); wrap = vec3(0.10, 0.045, 0.03);
    float crease = 0.0; for (int k = 0; k < 10; k++) { vec3 d = vL - uKnee[k]; float r = length(d); if (r < 0.013) { float w = d.y * 1000.0 + 0.25 * sin(d.x * 900.0) + 0.6 * (b - 0.5); crease += (exp(-w * w * 2.2) + 0.7 * exp(-(w - 2.3) * (w - 2.3) * 3.0) + 0.7 * exp(-(w + 2.2) * (w + 2.2) * 3.0)) * smoothstep(0.013, 0.004, r) * step(0.0, vN.z); } }
    base *= 1.0 - 0.30 * crease; base.gb *= 1.0 - 0.22 * crease; N = normalize(N + ((vec3(c, noise(vL * vec3(380.0, 900.0, 900.0) + 7.0), noise(vL * 700.0)) - 0.5) * 0.16 - vec3(0.0, 0.25 * crease, 0.0)) * fine); rough = 0.46;
    for (int k = 0; k < 2; k++) { vec3 d = vL - uEyes[k]; float s = sign(uEyes[k].x), x = (d.x * s + 0.001) / 0.023, y = (d.y - 0.0225 + 0.006 * x * x) / (0.0042 - 0.0018 * x), e = 1.0 - smoothstep(0.55, 1.15, length(vec2(x, y))); if (d.z < 0.0) base = mix(base, vec3(0.05, 0.03, 0.022), 0.85 * e * (0.7 + 0.5 * c)); }      // eyebrows
    if (m == 1) { base = mix(vec3(0.60, 0.36, 0.30), vec3(0.72, 0.56, 0.50), 0.4); rough = 0.24; spec = 0.045; N = normalize(vN); } else base = mix(base, vec3(0.46, 0.17, 0.155), smoothstep(0.15, 0.85, vLip));
  }
  else if (m == 3) { float w = noise(vL * vec3(1500.0, 700.0, 1500.0)); base = vec3(0.47, 0.49, 0.52) * (0.92 + 0.16 * mix(0.5, w, fine)); rough = 0.95; spec = 0.0; wrap = vec3(0.12); }
  else if (m == 4) { float w = noise(vL * vec3(1400.0, 500.0, 1400.0)); base = vec3(0.050, 0.060, 0.095) * (0.8 + 0.4 * mix(0.5, w, fine)); rough = 0.9; spec = 0.0; }
  else if (m == 5) { base = vL.y < 0.018 ? vec3(0.35) : vec3(0.045); rough = 0.6; }
  else { vec3 c = vec3(0.0, uEyes[0].y + 0.05, 0.01), t = vL - c; float w = atan(t.x, t.y + 0.02) * 60.0, s = noise(vec3(w * 3.0, t.z * 22.0, 3.0)), s2 = noise(vec3(w * 9.0, t.z * 30.0, 9.0)); base = vec3(0.055, 0.034, 0.024) * (0.45 + 0.9 * s + 0.4 * s2); rough = 0.42; spec = 0.045; N = normalize(N + vec3(s - 0.5, 0.0, s2 - 0.5) * 0.30); wrap = vec3(0.1); }
  if (!gl_FrontFacing && vH > 0.5) { o = vec4(uMix * (vec3(0.52, 0.24, 0.21) * bounced(vP, vec3(0.0, 0.0, -1.0))), 1.0) * alpha; return; }      // the pink lining behind the lids
  float open = vO; for (int k = 0; k < 2; k++) { float d = distance(vL, uEyes[k]); base = mix(base, vec3(0.50, 0.24, 0.21), 1.0 - smoothstep(0.0130, 0.0142, d)); open = mix(max(open, 0.8), open, smoothstep(0.0155, 0.0200, d)); }      // the pink edges of the lids
  float soft = m <= 2 ? 0.006 : 0.012; vec3 amt = vec3(0.0), hi = vec3(0.0), Nd = normalize(mix(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), N, m <= 2 ? 0.35 : 1.0)); float a2 = rough * rough * rough * rough, nv = max(dot(N, V), 0.05);
  for (int i = 0; i < 3; i++) {
    vec3 L = normalize(uQ[i] - vP), H = normalize(L + V); float c = clear(i, vP, normalize(vN), soft), e = lands(i, vP, Nd, wrap[i]), nh = max(dot(N, H), 0.0), q = nh * nh * (a2 - 1.0) + 1.0, fr = spec + (1.0 - spec) * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    amt[i] = e * c; hi[i] = lands(i, vP, N, 0.0) * c * a2 / (q * q) * fr / (4.0 * nv + 0.2);
  }
  vec3 up = vB * open * open; float edge = pow(1.0 - nv, 4.0) * (spec * 8.0 + (m == 3 || m == 4 ? 0.10 : 0.0));
  o = vec4(uMix * (base * (amt * mix(0.55, 1.0, open) + up) + hi * open + up * edge), 1.0) * alpha;
}`;
// the same person as a flat cut-out on the wall, seen from one point of a lamp; and as distances from a lamp
export const CAST_VS = `#version 300 es
precision highp float; ${SKIN} uniform vec3 uFrom; uniform vec4 uRect;
void main() { vec3 p = (bones() * vec4(mix(uLo, uHi, aP), 1.0)).xyz; float w = uFrom.z - p.z; vec2 q = p.xy * uFrom.z - uFrom.xy * p.z; gl_Position = vec4((q - uRect.xy * w) / uRect.zw, 0.0, w); }`;
export const DEPTH_VS = `#version 300 es
precision highp float; ${SKIN} uniform mat4 uTo;
void main() { gl_Position = uTo * vec4((bones() * vec4(mix(uLo, uHi, aP), 1.0)).xyz, 1.0); }`;
export const ONE_FS = `#version 300 es
precision lowp float; out vec4 o; void main() { o = vec4(1.0); }`;

// ---- the room: flat sheets. Stuff: 0 the white wall, 1 the far wall, 2 floor, 3 ceiling, 4 white paint on wood, 5 a lamp's lens, 6 its rim, 7 the side walls, 8 bare wood
export const ROOM_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM; uniform mat4 uVP; uniform vec3 uCam, uMove[4]; out vec3 vP, vN, vM;
void main() { vec3 p = aP + uMove[int(aM.z + 0.5)]; vP = p; vN = aN; vM = aM; gl_Position = uVP * vec4(p - uCam, 1.0); }`;
export const ROOM_FS = `#version 300 es
precision highp float; in vec3 vP, vN, vM; out vec4 o; uniform vec3 uCam; uniform sampler2D uWide, uFine; uniform vec4 uWideAt, uFineAt; uniform float uRoom;
${LIGHT}${NOISE}
vec3 blocked(vec2 p) { vec3 a = texture(uWide, (p - uWideAt.xy) / uWideAt.zw * 0.5 + 0.5).rgb; vec2 q = (p - uFineAt.xy) / uFineAt.zw, e = smoothstep(1.0, 0.95, abs(q)); return mix(a, texture(uFine, q * 0.5 + 0.5).rgb, e.x * e.y); }
void main() {
  int m = int(vM.x + 0.5); vec3 N = normalize(vN), V = normalize(uCam - vP), amt;
  if (m == 0) {      // the wall: the shadows were worked out beforehand, from many points on each lamp
    float g = 1.0 - smoothstep(0.0004, 0.002, length(fwidth(vP.xy))), t = noise(vec3(vP.xy * 420.0, 1.0)), big = noise(vec3(vP.xy * 2.3, 4.0)); vec3 b = blocked(vP.xy);
    for (int i = 0; i < 3; i++) amt[i] = lands(i, vP, N, 0.0) * (1.0 - b[i]) + ${f(STRAY_WALL, 3)}; o = vec4(uMix * (amt * (0.985 + 0.03 * big + 0.05 * (t - 0.5) * g)), 1.0); return;
  }
  if (m == 5) {      // a lamp's lens: bright, with rows of small bumps
    int i = int(vM.y + 0.5); vec2 q = (vP - uQ[i]).xy / vec2(1.0, ${f(TIP[0])}), c = q * 210.0; vec2 a = fract(c * vec2(1.0, 0.57735)) - 0.5, b = fract(c * vec2(1.0, 0.57735) + 0.5) - 0.5; a.y *= 1.732; b.y *= 1.732; float d = min(dot(a, a), dot(b, b)), r = length(q) / 0.055, seen = smoothstep(0.008, 0.002, length(fwidth(q)));
    vec3 to = uCam - vP; float off = beam(max(dot(normalize(to), uAx[i]), 0.0)); amt = vec3(0.0); amt[i] = (4.0 + 60.0 * off) * (1.0 - 0.45 * seen * smoothstep(0.02, 0.25, d)) * (0.75 + 0.35 * exp(-r * r * 5.0)) * smoothstep(1.02, 0.93, r); o = vec4(uMix * amt, 1.0); return;
  }
  vec3 base = vec3(0.5); float soft = 0.05; if (m == 1) base = vec3(0.060, 0.085, 0.105); else if (m == 7) base = vec3(0.050, 0.072, 0.092); else if (m == 2) { float c = noise(vP * 260.0), w = noise(vP * 3.0); base = vec3(0.055, 0.056, 0.064) * (0.75 + 0.3 * c * smoothstep(0.02, 0.002, length(fwidth(vP))) + 0.25 * w); soft = 0.06; } else if (m == 3) base = vec3(0.30); else if (m == 4) base = vec3(0.70); else if (m == 6) base = vec3(0.10); else if (m == 8) { float w = noise(vec3(vP.x * 60.0, vP.y * 9.0, vP.z * 60.0)); base = mix(vec3(0.36, 0.24, 0.15), vec3(0.50, 0.36, 0.24), w); }
  for (int i = 0; i < 3; i++) amt[i] = lands(i, vP, N, 0.0) * (m == 2 || m == 1 ? clear(i, vP, N, soft) : 1.0);
  o = vec4(uMix * (base * (amt + bounced(vP, N))) * uRoom, 1.0);
}`;

// ---- straight lines of light, and short streaks: thin ribbons that keep one width on the screen
export const LINE_VS = `#version 300 es
precision highp float; layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec4 aC; uniform mat4 uVP; uniform vec2 uPx; uniform float uNear; out vec4 vC; out vec3 vQ;      // ends, from the camera, with the width and how sharply it fades in; color and strength
void main() {
  vec4 a = uVP * vec4(aA.xyz, 1.0), b = uVP * vec4(aB.xyz, 1.0); vC = aC; if (a.w < uNear && b.w < uNear) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float cut0 = 0.0, cut1 = 1.0; if (a.w < uNear) { cut0 = (uNear - a.w) / (b.w - a.w); a = mix(a, b, cut0); } else if (b.w < uNear) { cut1 = (uNear - a.w) / (b.w - a.w); b = mix(a, b, cut1); }
  vec2 sa = a.xy / a.w * uPx * 0.5, sb = b.xy / b.w * uPx * 0.5, d = sb - sa; float l = max(length(d), 1e-3); vec2 u = d / l, n = vec2(-u.y, u.x); float e = float(gl_VertexID & 1), s = float(gl_VertexID >> 1) * 2.0 - 1.0, r = aA.w + 1.0; vec4 c = e > 0.5 ? b : a;
  gl_Position = vec4((mix(sa, sb, e) + n * s * r) / (uPx * 0.5) * c.w, c.z, c.w); vQ = vec3(s * r, aA.w, aB.w > 0.0 ? mix(cut0, cut1, e) / aB.w : 9.0);
}`;
export const LINE_FS = `#version 300 es
precision highp float; in vec4 vC; in vec3 vQ; out vec4 o; void main() { float a = clamp(vQ.y - abs(vQ.x) + 0.5, 0.0, 1.0) * clamp(vQ.z, 0.0, 1.0) * vC.a; if (a < 0.003) discard; o = vec4(vC.rgb * a, a); }`;
// the ring on the wall that marks the place looked at
export const RING_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uAt; uniform float uR; out vec2 q; void main() { q = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * 1.35; gl_Position = uVP * vec4(uAt + vec3(q * uR, 0.0015), 1.0); }`;
export const RING_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform float uPxR, uShow; void main() { float r = (length(q) - 1.0) * uPxR, w = clamp(1.6 - abs(r), 0.0, 1.0), d = clamp(3.4 - abs(r), 0.0, 1.0) * 0.55; float a = max(w, d) * uShow; if (a < 0.003) discard; o = vec4(vec3(w) * uShow, a); }`;

// ---- the eye, in millimeters from its own middle
export const EYE_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM; uniform mat4 uVP; uniform mat3 uTurn; uniform vec3 uFrom; out vec3 vL, vN, vM, vV;      // uFrom: the camera, in the eye's own millimeters
void main() { vL = aP; vN = aN; vM = aM; vV = uFrom - aP; gl_Position = uVP * vec4(uTurn * (aP - uFrom) * 0.001, 1.0); }`;
export const EYE_FS = `#version 300 es
precision highp float; in vec3 vL, vN, vM, vV; out vec4 o; uniform mat3 uMix; uniform vec3 uLit; uniform sampler2D uSeen, uVessels; uniform float uWide, uHalf, uPatch, uAlpha, uWhole, uShut;      // uLit: the light from the wall at the eye. uHalf: how much of the near part of the back shows. uPatch: how far the cones have taken over. uShut: how much of the opening in the side is still closed
uniform int uPass; uniform vec3 uLevel, uTint[3];
${NOISE}
const vec3 WHITE = vec3(0.84, 0.78, 0.72), BLOOD = vec3(0.30, 0.035, 0.020), NERVE = vec3(0.74, 0.50, 0.42), PIGMENT = vec3(0.040, 0.022, 0.014);
bool open(vec3 p) { if (uWhole > 0.5) return false; float th = acos(clamp(p.z / length(p), -1.0, 1.0)), a = atan(p.y, p.x); return pow(abs(a) / ${f(WINDOW.wide)}, 4.0) + pow(abs(th - ${f(WINDOW.mid)}) / ${f(WINDOW.high)}, 4.0) < 1.0; }
bool nearBack(vec3 p) { return p.x > 0.0 && acos(clamp(p.z / length(p), -1.0, 1.0)) > ${f(WINDOW.mid)}; }
vec2 cell(vec2 p) { p /= ${f(CONE.gap, 3)}; vec2 s = vec2(1.0, 1.7320508), a = mod(p, s) - s * 0.5, b = mod(p + s * 0.5, s) - s * 0.5; float d = sqrt(min(dot(a, a), dot(b, b))); return vec2(d, 0.0); }      // how far from the middle of the nearest cone
void main() {
  int m = int(vM.x + 0.5); vec3 N = normalize(vN), V = normalize(vV); if (dot(N, V) < 0.0) N = -N; float front = smoothstep(-0.9, 1.0, N.z), side = max(dot(N, V), 0.0); vec3 lit = uLit * (0.18 + 0.62 * front + 0.32 * side), c; float alpha = 1.0;
  if (m == 0 || m == 1 || m == 2) { if (open(vL)) { if (uPass == 0 ? uShut < 0.999 : uShut <= 0.001 || uShut >= 0.999) discard; if (uPass == 1) alpha = uShut; } else { bool nb = uWhole < 0.5 && nearBack(vL); if (uPass == 0 && nb && uHalf < 0.999) discard; if (uPass == 1) { if (!nb || uHalf <= 0.001) discard; alpha = uHalf; } } }
  if (m == 0) {      // the white of the eye, with a few thin red vessels
    vec3 w = normalize(vL); vec2 q = vec2(dot(w, vec3(-0.42, 0.30, 0.86)), dot(w, vec3(0.18, 0.95, -0.25))); float t = texture(uVessels, q * 0.36 + vec2(0.52, 0.5)).r;
    c = uMix * (lit * mix(WHITE, vec3(0.62, 0.20, 0.16), 0.5 * t) * smoothstep(${f(BALL)} + 0.3, ${f(BALL)} - 0.6, vL.z)); }
  else if (m == 1) {      // the retina, with the picture that the lens throws on it
    vec3 d = vec3(0.0, 0.0, ${f(NODE)}) - vL; vec2 uv = d.xy / d.z / uWide; float in1 = smoothstep(1.0, 0.96, max(abs(uv.x), abs(uv.y))) * step(0.0, d.z), away = acos(clamp(-vL.z / ${f(RETINA)}, -1.0, 1.0)); vec2 disc = vec2(atan(vL.y, -vL.x), 0.0); vec4 ves = texture(uVessels, vec2(vL.x, vL.y) / length(vL.xy + 1e-6) * away / 2.2 * 0.5 + 0.5);
    vec3 pic = textureLod(uSeen, uv * 0.5 + 0.5, 0.0).rgb * in1 * smoothstep(1.9, 0.5, away), skin = vec3(0.62, 0.50, 0.46); skin = mix(skin, vec3(0.30, 0.10, 0.08), ves.r * 0.85); skin = mix(skin, vec3(0.85, 0.72, 0.62), ves.g);
    c = pic * skin * (1.0 - 0.93 * uPatch) + uMix * (uLit * mix(vec3(0.030, 0.009, 0.006), vec3(0.012, 0.003, 0.002), ves.r)) * (0.6 + 0.5 * side);
    vec2 q = vL.xy * 1000.0; float px = length(fwidth(q)), dots = 1.0 - smoothstep(0.6, 2.4, px); if (dots > 0.0) { float e = cell(q).x, h = hash3(vec3(floor(q / ${f(CONE.gap, 2)}), 1.0)); c *= mix(1.0, (0.35 + 1.0 * smoothstep(0.48, 0.30, e)) * (0.8 + 0.4 * h), dots); }
    float keep = 1.0 - uPatch * (1.0 - smoothstep(225.0, 255.0, -q.x)) * (1.0 - smoothstep(185.0, 212.0, abs(q.y))); alpha *= keep;
  }
  else if (m == 2) c = uMix * (lit * vec3(0.045, 0.026, 0.020));
  else if (m == 3) { float r = vM.y, g = noise(vL * 9.0); vec3 k = r < 10.66 ? NERVE : r < 10.90 ? BLOOD * (0.7 + 0.6 * g) : WHITE * (0.82 + 0.2 * noise(vec3(vL.xy * 3.0, r * 22.0))); c = uMix * (uLit * k * (0.55 + 0.35 * side)); }
  else if (m == 4) {      // the cut through the back wall, layer by layer: µm behind the cones' tips
    float w = vM.z, y = vM.y, px = max(length(fwidth(vec2(y * 1000.0, w))), 1e-4), top = -(85.0 + 165.0 * (1.0 - exp(-y * y / 0.16))) , fine = 1.0 - smoothstep(0.6, 2.4, px), g = noise(vec3(y * 60.0, w * 0.06, 2.0)), s = 1.0 - smoothstep(0.30, 0.46, abs(fract(y * 1000.0 / ${f(CONE.gap, 2)}) - 0.5)); vec3 k; if (w < top) discard;
    if (w < 0.0) { float rows = smoothstep(0.55, 0.75, noise(vec3(y * 130.0, w * 0.13, 5.0))); k = NERVE * (0.62 + 0.22 * rows * (1.0 - smoothstep(4.0, 14.0, px)) + 0.16 * smoothstep(-20.0, 0.0, w)); alpha = mix(0.85, 0.0, uPatch); }
    else if (w < ${f(CONE.outer + 2, 1)}) { k = mix(vec3(0.50, 0.40, 0.34), vec3(0.46, 0.27, 0.22), smoothstep(26.0, 34.0, w)) * mix(1.0, 0.25 + 1.1 * s, fine); alpha = 1.0 - uPatch; }
    else if (w < ${f(CONE.skin, 1)}) k = PIGMENT * (0.55 + (0.55 * noise(vec3(y * 480.0, w * 0.55, 3.0)) + 0.50 * noise(vec3(y * 1300.0 + w * 0.4, w * 1.4, 8.0))) * fine);
    else if (w < ${f(CONE.choroid, 1)}) { float v = noise(vec3(y * 14.0, w * 0.014, 1.0)), v2 = noise(vec3(y * 70.0, w * 0.07, 6.0)); k = mix(BLOOD * 0.45, BLOOD * 1.7, smoothstep(0.42, 0.62, 0.65 * v + 0.35 * v2)); }
    else k = WHITE * (0.62 + 0.30 * noise(vec3(y * 5.0, w * 0.05, 4.0)) + 0.1 * noise(vec3(y * 60.0, w * 0.4, 8.0)) * fine);
    alpha *= 1.0 - uHalf; if (uPass == 0 && alpha < 0.999) discard; if (uPass == 1 && alpha >= 0.999) discard; c = uMix * (uLit * k * 0.80);
  }
  else if (m == 5) { float r = vM.y, a = vM.z, s = noise(vec3(cos(a) * 26.0, sin(a) * 26.0, r * 0.7)), s2 = noise(vec3(cos(a) * 60.0, sin(a) * 60.0, r * 1.5)), k = smoothstep(2.0, 2.25, r) * smoothstep(5.95, 5.4, r); c = uMix * (lit * mix(vec3(0.10, 0.045, 0.022), vec3(0.42, 0.22, 0.11), clamp(0.25 + 0.6 * s + 0.4 * (s2 - 0.5) + 0.25 * smoothstep(3.6, 2.4, r), 0.0, 1.0)) * (0.25 + 0.75 * k)); if (vL.z < ${f(CORNEA.z)} && open(vL)) discard; }
  else { float fr = 0.025 + 0.6 * pow(1.0 - side, 4.0); vec3 R = reflect(-V, N); float seen = smoothstep(-0.05, 0.25, R.z); c = uMix * (uLit * fr * (0.35 + 0.65 * seen)); alpha = m == 6 ? fr * 0.5 : 0.05 + 0.30 * pow(1.0 - side, 1.5); if (m == 7 && V.z > 0.0 && length(vL.xy + V.xy * (${f(IRIS.z)} - vL.z) / V.z) < 2.3) {      /* through the pupil the inside is dark */ alpha = 0.94; c = uMix * (uLit * (0.004 + 0.4 * fr * seen)); } o = vec4(c, alpha) * uAlpha; return; }
  if (alpha < 0.004) discard; o = vec4(c * alpha, alpha) * uAlpha;
}`;

// ---- the cones, in micrometers from the middle of the patch
export const CONE_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 3) in vec4 aI; uniform mat4 uVP; uniform mat3 uTurn; uniform vec3 uFrom; out vec3 vL, vN, vV; flat out vec2 vK;      // aI: x, y, kind, glow. uFrom: the camera from the patch, in µm
void main() { vec3 p = vec3(aP.xy + aI.xy, -aP.z - 1.6); p.z += dot(aI.xy, aI.xy) * 4.785e-5;      // the patch follows the curve of the retina
  vL = vec3(aP.xy, aP.z); vN = vec3(aN.xy, -aN.z); vV = uFrom - p; vK = aI.zw; gl_Position = uVP * vec4(uTurn * (p - uFrom) * 1e-6, 1.0); vL.x = p.x; }`;
export const CONE_FS = `#version 300 es
precision highp float; in vec3 vL, vN, vV; flat in vec2 vK; out vec4 o; uniform vec3 uTint[3], uLevel; uniform float uShow, uGain;
void main() {
  int k = int(vK.x + 0.5); vec3 N = normalize(vN), V = normalize(vV); float w = vL.z, side = abs(dot(N, V)), key = max(dot(N, normalize(vec3(0.75, 0.55, 0.55))), 0.0), back = exp(vL.x / 75.0), outer = smoothstep(${f(CONE.inner - 2, 1)}, ${f(CONE.inner + 2, 1)}, w);
  vec3 t = uTint[k], pale = mix(vec3(0.60, 0.57, 0.55), t, 0.42); vec3 c = mix(pale * (0.05 + 0.20 * key + 0.10 * side), t * (0.045 + 0.13 * key + 0.05 * side), outer) + 0.10 * pow(1.0 - side, 3.0) * pale;
  c += t * outer * (uLevel[k] * 0.50 + vK.y * 1.1) * (0.45 + 0.55 * side); c += t * (1.0 - outer) * vK.y * 0.10; o = vec4(c * mix(0.10, 1.0, back) * uGain, 1.0) * uShow;
}`;
export const FLOOR_FS = `#version 300 es
precision highp float; in vec3 vL, vN, vV; flat in vec2 vK; out vec4 o; uniform float uShow, uGain; ${NOISE}
void main() { float g = 0.55 * noise(vec3(vL.x * 0.5, vL.y * 0.5, 1.0)) + 0.5 * noise(vec3(vL.x * 1.3 + vL.y * 0.4, vL.y * 1.3 - vL.x * 0.4, 6.0)); o = vec4(vec3(0.030, 0.018, 0.012) * (0.6 + 0.8 * g) * mix(0.2, 1.0, exp(vL.x / 75.0)) * uGain, 1.0) * uShow; }`;

// ---- the last steps
export const FULL_VS = `#version 300 es
out vec2 q; void main() { q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(q, 0.0, 1.0); }`;
export const ADD_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uT; uniform float uK; void main() { o = vec4(texture(uT, q * 0.5 + 0.5).rgb * uK, 1.0); }`;
export const DOWN_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uT; uniform vec2 uPix; uniform float uTop;
void main() { vec2 u = q * 0.5 + 0.5; vec3 c = texture(uT, u).rgb * 4.0; for (int i = 0; i < 4; i++) c += texture(uT, u + uPix * vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0)).rgb; c /= 8.0; if (uTop > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(1.6, 4.0, m) * min(1.0, uTop / max(m, 1e-4)); } o = vec4(c, 1.0); }`;
export const UP_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uT; uniform vec2 uPix; uniform float uK;
void main() { vec2 u = q * 0.5 + 0.5; vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 s = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0); c += texture(uT, u + uPix * s * 0.5).rgb * 2.0 + texture(uT, u + uPix * (i < 2 ? vec2(s.x, 0.0) : vec2(0.0, s.x))).rgb; } o = vec4(c / 12.0 * uK, 1.0); }`;
// The nearest color that the screen has: the same hue and brightness, only paler. Then very bright light is held to what the screen can give. js/shadows/model.js does the same for the buttons (onScreen).
export const LAST_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform sampler2D uT, uB; uniform float uSpill;
void main() {
  vec2 u = q * 0.5 + 0.5; vec3 c = texture(uT, u).rgb + texture(uB, u).rgb * uSpill; float y = max(dot(c, ${v3(LUM)}), 0.0), lo = min(c.r, min(c.g, c.b)); if (lo < 0.0) c = max(vec3(0.0), y + (c - y) * y / max(y - lo, 1e-6));
  float m = max(c.r, max(c.g, c.b)); if (m > ${f(KNEE)}) { float t = ${f(KNEE)} + ${f(1 - KNEE)} * (1.0 - exp(-(m - ${f(KNEE)}) / ${f(1 - KNEE)})); c = mix(c * t / m, vec3(t), smoothstep(2.0, 14.0, m) * 0.85); }
  c = mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; o = vec4(c + n / 255.0, 1.0);
}`;
