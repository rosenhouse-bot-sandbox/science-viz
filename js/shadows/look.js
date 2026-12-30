// Colored shadows: the shaders. Three lamps are the only light in the room, so a place is described by how much of each lamp's light reaches it.
// One matrix, uMix, turns those three amounts into the screen's red, green and blue, with the lamps' sliders in it. Those numbers can fall
// below 0, because LEDs make purer colors than a screen can. The last step finds the nearest color that the screen has.
import { BAR, CUP, DIE, LAYER, LENS, WALL, STRAY_WALL, LUM, KNEE, TIP } from './model.js?v=caeb45ee';
import { FACE, STEP } from './wave.js?v=caeb45ee';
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
uniform mat4 uVP; uniform vec3 uCam; out vec3 vP, vN, vL, vB; flat out float vM; out float vO, vH, vLip;
${LIGHT}
void main() {
  vec3 l = mix(uLo, uHi, aP), n = vec3(aN, 1.0 - abs(aN.x) - abs(aN.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  vL = l;
  mat4 b = bones(); vec3 p = (b * vec4(l, 1.0)).xyz; vP = p; vN = mat3(b) * normalize(n); vM = aM.x; vLip = aM.x > 1.5 && aM.x < 2.5 ? 1.0 : 0.0; vO = aM.y / 255.0; vH = aW.x; vB = bounced(p, normalize(vN)); gl_Position = uVP * vec4(p - uCam, 1.0);
}`;
export const BODY_FS = `#version 300 es
precision highp float; in vec3 vP, vN, vL, vB; flat in float vM; in float vO, vH, vLip; out vec4 o; uniform vec3 uCam, uEyes[2], uKnee[10];
${LIGHT}${NOISE}
void main() {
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
  if (!gl_FrontFacing && vH > 0.5) { o = vec4(uMix * (vec3(0.52, 0.24, 0.21) * bounced(vP, vec3(0.0, 0.0, -1.0))), 1.0); return; }      // the pink lining behind the lids
  float open = vO; for (int k = 0; k < 2; k++) { float d = distance(vL, uEyes[k]); base = mix(base, vec3(0.50, 0.24, 0.21), 1.0 - smoothstep(0.0130, 0.0142, d)); open = mix(max(open, 0.8), open, smoothstep(0.0155, 0.0200, d)); }      // the pink edges of the lids
  float soft = m <= 2 ? 0.006 : 0.012; vec3 amt = vec3(0.0), hi = vec3(0.0), Nd = normalize(mix(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), N, m <= 2 ? 0.35 : 1.0)); float a2 = rough * rough * rough * rough, nv = max(dot(N, V), 0.05);
  for (int i = 0; i < 3; i++) {
    vec3 L = normalize(uQ[i] - vP), H = normalize(L + V); float c = clear(i, vP, normalize(vN), soft), e = lands(i, vP, Nd, wrap[i]), nh = max(dot(N, H), 0.0), q = nh * nh * (a2 - 1.0) + 1.0, fr = spec + (1.0 - spec) * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    amt[i] = e * c; hi[i] = lands(i, vP, N, 0.0) * c * a2 / (q * q) * fr / (4.0 * nv + 0.2);
  }
  vec3 up = vB * open * open; float edge = pow(1.0 - nv, 4.0) * (spec * 8.0 + (m == 3 || m == 4 ? 0.10 : 0.0));
  o = vec4(uMix * (base * (amt * mix(0.55, 1.0, open) + up) + hi * open + up * edge), 1.0);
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
precision highp float; layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM; uniform mat4 uVP; uniform vec3 uCam, uQ[3], uAx[3]; out vec3 vP, vN, vM;      // aM.z: the lamp that this belongs to, or 3. A lamp's own parts are turned the way it points
void main() { int i = int(aM.z + 0.5); vec3 p = aP, n = aN; if (i < 3) { vec3 y = vec3(0.0, ${f(TIP[0])}, ${f(-TIP[1])}); mat3 t = mat3(cross(uAx[i], y), y, -uAx[i]); p = uQ[i] + t * (aP - vec3(0.0, ${f(BAR.y)}, ${f(BAR.z)})); n = t * aN; } vP = p; vN = n; vM = aM; gl_Position = uVP * vec4(p - uCam, 1.0); }`;
// how much of each lamp's light the person keeps from a place on the wall
const BLOCKED = `uniform highp sampler2D uWide, uFine; uniform vec4 uWideAt, uFineAt; vec3 blocked(vec2 p) { vec3 a = texture(uWide, (p - uWideAt.xy) / uWideAt.zw * 0.5 + 0.5).rgb; vec2 q = (p - uFineAt.xy) / uFineAt.zw, e = smoothstep(1.0, 0.95, abs(q)); return mix(a, texture(uFine, q * 0.5 + 0.5).rgb, e.x * e.y); }
`;
export const ROOM_FS = `#version 300 es
precision highp float; in vec3 vP, vN, vM; out vec4 o; uniform vec3 uCam; uniform float uRoom, uOpen, uSlow; uniform int uPass;      // uOpen: how far the near half of the lamps has faded away. uPass 1: only that half. uSlow: how much of the light still looks steady, 1 to 0, as time slows
${LIGHT}${NOISE}
${BLOCKED}
void main() {
  int m = int(vM.x + 0.5); vec3 N = normalize(vN), V = normalize(uCam - vP), amt; float all = 1.0;
  if ((m == 3 || m == 7) && dot(N, V) < 0.0) discard;      // from outside the room, the near walls and the ceiling are left out
  bool lamp = m == 5 || m == 6 || m == 8 || (m == 4 && vP.z > 2.0), upper = lamp && dot(vP - vec3(0.0, ${f(BAR.y)}, ${f(BAR.z)}), vec3(0.0, ${f(TIP[0])}, ${f(-TIP[1])})) > 0.0; if (uPass == 0 ? upper && uOpen > 0.0 : !upper) discard; if (upper) all = 1.0 - uOpen; if (all < 0.004) discard;
  if (m == 4 && lamp) for (int i = 0; i < 3; i++) { vec3 d = vP - uQ[i]; if (length(d - uAx[i] * dot(d, uAx[i])) < 0.0625) discard; }      // the bar has a hole for each lamp
  if (m == 0) {      // the wall: the shadows were worked out beforehand, from many points on each lamp
    float g = 1.0 - smoothstep(0.0004, 0.002, length(fwidth(vP.xy))), t = noise(vec3(vP.xy * 420.0, 1.0)), big = noise(vec3(vP.xy * 2.3, 4.0)); vec3 b = blocked(vP.xy);
    for (int i = 0; i < 3; i++) amt[i] = lands(i, vP, N, 0.0) * (1.0 - b[i]) + ${f(STRAY_WALL, 3)}; o = vec4(uMix * (amt * (0.985 + 0.03 * big + 0.05 * (t - 0.5) * g)) * uSlow, 1.0); return;
  }
  if (m == 5) {      // a lamp's lens: bright, with rows of small bumps
    int i = int(vM.y + 0.5); vec3 y = vec3(0.0, ${f(TIP[0])}, ${f(-TIP[1])}); vec2 q = vec2(dot(vP - uQ[i], cross(uAx[i], y)), dot(vP - uQ[i], y)), c = q * 210.0; vec2 a = fract(c * vec2(1.0, 0.57735)) - 0.5, b = fract(c * vec2(1.0, 0.57735) + 0.5) - 0.5; a.y *= 1.732; b.y *= 1.732; float d = min(dot(a, a), dot(b, b)), r = length(q) / 0.055, seen = smoothstep(0.008, 0.002, length(fwidth(q)));
    vec3 to = uCam - vP; float off = beam(max(dot(normalize(to), uAx[i]), 0.0)); amt = vec3(0.0); amt[i] = (4.0 + 60.0 * off) * (1.0 - 0.45 * seen * smoothstep(0.02, 0.25, d)) * (0.75 + 0.35 * exp(-r * r * 5.0)) * smoothstep(1.02, 0.93, r) * (1.0 - 0.93 * uOpen); o = vec4(uMix * amt, 1.0) * all; return;
  }
  vec3 base = vec3(0.5); float soft = 0.05; if (m == 1) base = vec3(0.060, 0.085, 0.105); else if (m == 7) base = vec3(0.050, 0.072, 0.092); else if (m == 2) { float c = noise(vP * 260.0), w = noise(vP * 3.0); base = vec3(0.055, 0.056, 0.064) * (0.75 + 0.3 * c * smoothstep(0.02, 0.002, length(fwidth(vP))) + 0.25 * w); soft = 0.06; } else if (m == 3) base = vec3(0.30); else if (m == 4) base = vP.z > 2.0 ? vec3(0.16) : vec3(0.70); else if (m == 6) base = vec3(0.10); else if (m == 8) { float w = noise(vec3(vP.x * 60.0, vP.y * 9.0, vP.z * 60.0)); base = mix(vec3(0.36, 0.24, 0.15), vec3(0.50, 0.36, 0.24), w); }
  for (int i = 0; i < 3; i++) amt[i] = lamp ? 0.0 : lands(i, vP, N, 0.0) * (m == 2 || m == 1 ? clear(i, vP, N, soft) : 1.0);
  o = vec4(uMix * (base * (amt + bounced(vP, N))) * uRoom, 1.0) * all;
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

// ---- the slice through the light. ROWS says how far light gets from each of RAYS places across each lamp's lens before it runs into the person: one row of depths for each, all in the plane of the slice.
export const RAYS = 16, ROW_W = 2048, ROW_TAN = 0.80, NEAR = 0.25, FAR = 3.6;
export const ROW_VS = `#version 300 es
precision highp float; ${SKIN} uniform vec3 uFrom, uD, uN;
void main() { vec3 d = (bones() * vec4(mix(uLo, uHi, aP), 1.0)).xyz - uFrom; float w = dot(d, uD); gl_Position = vec4(d.x / ${f(ROW_TAN)}, dot(d, uN) / 0.001, w * ${f((FAR + NEAR) / (FAR - NEAR))} - ${f(2 * FAR * NEAR / (FAR - NEAR))}, w); }`;
const ROWS = `uniform highp sampler2D uRows; uniform float uAcross[${RAYS}];
float reach(int i, int k, float tilt) { float c = (tilt / ${f(ROW_TAN)} * 0.5 + 0.5) * ${f(ROW_W, 1)}; if (c < 0.0 || c >= ${f(ROW_W, 1)}) return ${f(FAR)}; float d = texelFetch(uRows, ivec2(int(c), i * ${RAYS} + k), 0).r; return ${f(FAR * NEAR)} / (${f(FAR)} - d * ${f(FAR - NEAR)}); }      // how far along uD light goes`;
export const SHEET_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uCam, uD; uniform float uFar; out vec3 vP; out float vW; void main() { vec2 q = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1)); vW = q.y * uFar; vP = vec3(q.x * ${f(WALL.w / 2)}, ${f(BAR.y)}, ${f(BAR.z)}) + uD * vW; gl_Position = uVP * vec4(vP - uCam, 1.0); }`;
export const SHEET_FS = `#version 300 es
precision highp float; in vec3 vP; in float vW; out vec4 o; uniform float uFar, uShow, uOn[3];
${LIGHT}${ROWS}
void main() {
  vec3 amt = vec3(0.0); float full = 0.0, wide = 1.0 - smoothstep(0.6, 1.2, vW), near = sqrt(1.0 + wide * 0.0112 / (vW * vW)); if (vW < 0.001) discard;      // wide: near the glass, each place on it throws its own beam. near: as bright there as farther on, as everywhere in the sheet, where light is not drawn dimmer as it spreads
  for (int i = 0; i < 3; i++) {
    if (uOn[i] < 0.02 || (vW < 0.03 && dot(vP - uQ[i], uAx[i]) < 0.0)) continue; float all = 0.0, s = 0.0, sum = 0.0;
    for (int k = 0; k < ${RAYS}; k++) {
      float across = uAcross[k]; if (k == 0 || wide > 0.0) { float x = uQ[i].x + across * wide + (vP.x - uQ[i].x - across * wide) * uFar / vW; all = abs(x) > 4.0 ? 0.0 : min(lands(i, vec3(x, uQ[i].yz + (vP.yz - uQ[i].yz) * uFar / vW), vec3(0.0, 0.0, 1.0), 0.0), 1.2) * near; }
      sum += all; s += all * step(vW * 0.998, reach(i, k, (vP.x - uQ[i].x - across) / vW));
    }
    amt[i] = s / ${f(RAYS, 1)}; full = max(full, sum / ${f(RAYS, 1)});
  }
  float a = uShow * smoothstep(0.05, 0.5, full); if (a < 0.004) discard; o = vec4(uMix * amt * 0.70, 1.0) * a;
}`;

// ---- light on the move: each streak is one photon, or stands for many. Nothing is stored: where a streak is follows from its number, the time and what stands in the way.
// It leaves the chip, straight or by way of the mirror, bends at the glass, and goes on until it meets the person or the wall. From there it goes off some other way, or stops.
const FLY = `
precision highp int; uniform mat4 uVP; uniform vec3 uCam, uFw, uQ[3], uO[3], uA[3], uX[3], uTint[3], uD, uMid; uniform vec2 uPx, uR; uniform float uLean, uTan, uOn[3], uFar, uNear, uShow, uTurn, uStep, uPeriod, uBack, uOut, uMost, uWidth, uTail, uLinger, uSpeck, uFlat; uniform int uMode, uSeed;
${ROWS}
${BLOCKED}
uint s0; float rnd() { s0 = s0 * 747796405u + 2891336453u; uint w = ((s0 >> ((s0 >> 28u) + 4u)) ^ s0) * 277803737u; w = (w >> 22u) ^ w; return float(w >> 8u) / 16777216.0; }
struct Way { bool alive, wall; vec3 a, b, c, d, e; float ab, bc, cd, gone; };      // places: chip or start, mirror, glass, end, and where it goes off to; the lengths between them; how far it has gone
Way way(out int i) {
  Way w; w.alive = false; i = gl_InstanceID % 3; s0 = uint(gl_InstanceID) * 1973u + uint(uSeed) * 9277u + 26699u; rnd(); float turn = uStep + rnd(), n = floor(turn); w.gone = (turn - n) * uPeriod; s0 ^= (uint(uTurn) + uint(n)) * 2654435769u; rnd(); rnd();
  int k = int(rnd() * ${f(RAYS, 1)}); vec3 glass = uQ[i] + uX[i] * uAcross[k]; float x = rnd() * 2.0 - 1.0, y = rnd() * 2.0 - 1.0, lot = rnd(), side = rnd(); vec3 to = vec3(uMid.x + uR.x * x, uMid.y + uR.y * y + uLean * uR.x * x, 0.0);
  vec3 u = to - uQ[i]; float r2 = dot(u, u), c = dot(u, uA[i]) / sqrt(r2), a = acos(min(1.0, c)) / 0.36652, strong = (exp2(-a * a) * 0.98 + 0.02 * c) * (-u.z / sqrt(r2)) / r2 / uFlat; if (lot > uOn[i] * strong) return w;
  float far = reach(i, k, (to.x - uQ[i].x - uAcross[k]) / uFar), part = min(1.0, far / uFar); bool stray = uMode == 1 && side < ${f(STRAY_WALL)}; w.wall = part > 0.998; if (uMode == 1) { bool open = stray || rnd() >= blocked(to.xy)[i]; if (!open && w.wall) return w; w.wall = open; } if (w.wall) part = 1.0;      /* near the wall, the wall's own shadows say what gets there */ vec3 end = mix(glass, to, part), dir = normalize(to - glass);
  if (uMode == 0) {      // all the way from the chip
    float off = (rnd() * 2.0 - 1.0) * min(${f(DIE.w * 0.47, 6)}, uMost); w.a = uO[i] + uX[i] * off; float r = dot(glass - uO[i], uX[i]), q = abs(r); bool bent = q > ${f(2 * CUP.f + 0.0005)} && q < ${f(CUP.r)} && side < 0.6; w.c = glass; w.b = bent ? uO[i] + uX[i] * r + uA[i] * (r * r / ${f(4 * CUP.f)} - ${f(CUP.f)}) : glass;
  } else { if (stray) { float t = 6.2831853 * rnd(), z = sqrt(rnd()); dir = -vec3(sqrt(1.0 - z * z) * vec2(cos(t), sin(t)), z); } float all = distance(glass, end), back = min(uBack, all); if (!w.wall && distance(end, to) > uBack) return w; w.a = w.wall ? to - dir * uBack : to - dir * uBack; w.b = w.c = w.a; if (!w.wall && dot(end - w.a, dir) <= 0.0) return w; }
  w.d = end; w.ab = distance(w.a, w.b); w.bc = distance(w.b, w.c); w.cd = distance(w.c, w.d);
  float t = 6.2831853 * rnd(), z = sqrt(rnd()); vec3 up = w.wall ? vec3(0.0, 0.0, 1.0) : -dir, s = normalize(cross(up, vec3(0.31, 0.95, 0.05))), v = cross(up, s); w.e = w.d + (sqrt(1.0 - z * z) * (s * cos(t) + v * sin(t)) + up * z) * (rnd() < (w.wall ? ${f(WALL.rho)} : 0.35) ? uOut : 0.0); w.alive = true; return w;
}`;
export const FLY_VS = `#version 300 es
precision highp float; ${FLY}
out vec4 vC; out vec3 vQ;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); int i; Way w = way(i); if (!w.alive || w.gone > uMost) return; vec3 a, b; float s = w.gone, in3 = w.ab + w.bc + w.cd, show = uShow; if (uMode == 1) show *= smoothstep(0.0, 0.3 * uBack, s); show *= 1.0 - smoothstep(0.7 * uMost, uMost, s);
  if (s < w.ab) { a = w.a; b = w.b; } else if (s < w.ab + w.bc) { a = w.b; b = w.c; s -= w.ab; } else if (s < in3) { a = w.c; b = w.d; s -= w.ab + w.bc; } else { a = w.d; b = w.e; s -= in3; float l = distance(a, b); if (s >= l) return; show *= 0.55 * (1.0 - s / l); }
  vec3 u = normalize(b - a), head = a + u * s - uCam; float deep = dot(head, uFw), px = 2.0 * deep * uTan / uPx.y; if (deep < uNear) return; vec3 tail = head - u * min(s, uTail * px); if (dot(tail, uFw) < uNear) return;
  vec4 A = uVP * vec4(tail, 1.0), B = uVP * vec4(head, 1.0); vec2 sa = A.xy / A.w * uPx * 0.5, sb = B.xy / B.w * uPx * 0.5, d = sb - sa; float l = length(d); d = l > 0.01 ? d / l : vec2(1.0, 0.0); vec2 n = vec2(-d.y, d.x); float e = float(gl_VertexID & 1), q = float(gl_VertexID >> 1) * 2.0 - 1.0, r = uWidth + 1.0; vec4 c = e > 0.5 ? B : A;
  gl_Position = vec4((mix(sa - d * r, sb + d * r, e) + n * q * r) / (uPx * 0.5) * c.w, c.z, c.w); vC = vec4(uTint[i], show); vQ = vec3(mix(-r, l + r, e), q * r, l);
}`;
// Whether something nearer hides this pixel. Compared as distances, with some room: the wall is a sheet meters wide, and close to it its drawn depth is not exact.
const HIDDEN = `uniform highp sampler2D uDepth; uniform vec2 uClip; float away(float z) { return uClip.x * uClip.y / (uClip.y - z * (uClip.y - uClip.x)); } bool hidden(float room) { return away(gl_FragCoord.z) > away(texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r) * (1.0 + room); }`;
export const FLY_FS = `#version 300 es
precision highp float; in vec4 vC; in vec3 vQ; out vec4 o; uniform float uWidth; ${HIDDEN}
void main() { float t = clamp(vQ.x / max(vQ.z, 0.5), 0.0, 1.0), w = uWidth * mix(0.45, 1.0, t), d = length(vec2(vQ.x - clamp(vQ.x, 0.0, vQ.z), vQ.y)), a = clamp(w - d + 0.5, 0.0, 1.0) * mix(0.06, 1.0, t * t) * vC.a; if (a < 0.004 || hidden(0.002)) discard; o = vec4(mix(vC.rgb, vec3(1.0), 0.28 * smoothstep(0.75, 1.0, t)) * a, a); }`;
// where a photon has just landed on the wall: a small round patch of paint, lit for a moment
export const HIT_VS = `#version 300 es
precision highp float; ${FLY}
out vec3 vC; out vec2 vQ;
void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); int i; Way w = way(i); float s = w.gone - w.ab - w.bc - w.cd; if (!w.alive || !w.wall || s < 0.0) return; float k = exp(-s / uLinger) * smoothstep(uPeriod, uPeriod * 0.8, w.gone); vQ = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * 2.2; vC = uTint[i] * k * uShow; gl_Position = uVP * vec4(w.d + vec3(vQ * uSpeck, 0.0) - uCam, 1.0); }`;
export const HIT_FS = `#version 300 es
precision highp float; in vec3 vC; in vec2 vQ; out vec4 o; ${HIDDEN} void main() { float r = dot(vQ, vQ), a = exp(-r * 1.6) - 0.0005; if (a <= 0.0 || hidden(0.01)) discard; o = vec4(vC * a, 0.0); }`;

// ---- the inside of a lamp, in meters from the middle of the layer that gives light: across, out of the cut, and forward along the lamp. Stuff: 0 mirror, 1 white board, 2 ceramic, 3 chip, 4 the clear drop
export const PART_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM; uniform mat4 uVP; uniform mat3 uTurn; uniform vec3 uFrom; out vec3 vL, vN; out float vM; void main() { vL = aP; vN = aN; vM = aM.x; gl_Position = uVP * vec4(uTurn * (aP - uFrom), 1.0); }`;
export const PART_FS = `#version 300 es
precision highp float; in vec3 vL, vN; in float vM; out vec4 o; uniform vec3 uFrom, uGlow; uniform float uSteady; ${NOISE}
void main() {
  int m = int(vM + 0.5); vec3 V = normalize(uFrom - vL), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float d = length(vL), key = 0.35 + 0.65 * max(dot(N, normalize(vec3(0.35, 0.85, 0.35))), 0.0); vec3 L = -vL / max(d, 1e-6), c;
  if (m == 0) { float a = atan(vL.y, vL.x) * 11.0, b = vL.z * 170.0; vec3 t = normalize(cross(N, vec3(0.0, 0.0, 1.0))); N = normalize(N + (t * (fract(a) - 0.5) + vec3(0.0, 0.0, 1.0) * (fract(b) - 0.5)) * 0.35); vec3 R = reflect(-V, N); float hit = max(dot(R, normalize(-vL)), 0.0); c = vec3(0.030, 0.032, 0.036) * (0.4 + key * smoothstep(-0.3, 0.9, R.y)) + uGlow * uSteady * (0.10 + 1.8 * pow(hit, 24.0)); }
  else if (m == 1) c = vec3(0.10) * key + uGlow * uSteady * 0.10 * max(0.0, L.z * 0.0 + 0.3) / (0.4 + (d / 0.008) * (d / 0.008));
  else if (m == 2) c = vec3(0.13, 0.125, 0.115) * key + uGlow * uSteady * 0.10;
  else if (m == 3) c = vL.z > 2e-6 ? uGlow * uSteady * 5.0 + vec3(0.03) * key : vec3(0.05, 0.055, 0.06) * key + uGlow * uSteady * 0.12;
  else { float fr = 0.03 + 0.8 * pow(1.0 - abs(dot(N, V)), 4.0); o = vec4((vec3(0.20) + uGlow * uSteady * 0.35) * fr, fr * 0.6); return; }
  o = vec4(c, 1.0);
}`;
// The flat face of the cut. Each pixel's line of sight is followed to the plane of the cut, so that the layers stay sharp at every zoom.
const FACE_AT = `uniform float uFace[32]; uniform vec3 uFrom, uFwL, uRtL, uUpL, uView;      // uView: the camera's tangent, its shape and nothing; uFrom and the rest: the camera in the lamp's own directions
float face(float x) { float u = x * 1e6 / ${f(STEP)} + 16.0, k = floor(u); int n = int(mod(k, 32.0)); return ${f(LAYER.face)} + ${f(LAYER.rough)} * (mix(uFace[n], uFace[(n + 1) % 32], u - k) - 0.5); }
vec2 meet(vec2 q, out float far) { vec3 r = uFwL + uRtL * q.x * uView.x * uView.y + uUpL * q.y * uView.x; far = -uFrom.y / r.y; return uFrom.xz + r.xz * far; }      // across, and forward`;
export const CUT_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform mat4 uVP; uniform mat3 uTurn; uniform vec2 uPx, uMiddle; uniform vec3 uGlow; uniform float uSteady; ${NOISE}${FACE_AT}
vec4 stuff(vec2 p, float px) {      // color, and how solid
  float x = p.x, s = p.y, a = abs(x), um = s * 1e6, d = length(p), near = 1.0 / (1.0 + (d / 0.006) * (d / 0.006)); vec3 warm = uGlow * uSteady * near;
  if (a < ${f(DIE.w / 2, 6)} && um > ${f(-DIE.thick * 1e6, 2)}) {
    float fine = 1.0 - smoothstep(0.02, 0.5, px * 1e6), f = face(x), lit = uSteady * (0.8 + 60.0 * smoothstep(0.15, 6.0, px * 1e6)) * min(1.0, 3e-6 / px);
    if (um < ${f(LAYER.mirror - 0.35)}) { float g = noise(vec3(x * 4e6, s * 4e6, 1.0)); if (um < ${f(LAYER.mirror)} - 0.35 - max(0.0, px * 1e6)) return vec4(vec3(0.050, 0.054, 0.062) * (1.0 + 0.25 * (g - 0.5) * fine) + warm * 0.05, 1.0); }
    if (um < ${f(LAYER.mirror)}) return vec4(vec3(0.30, 0.32, 0.35), 1.0);
    if (um < f + max(0.0, px * 1e6)) { vec3 c = um < ${f(LAYER.wells)} ? vec3(0.040, 0.030, 0.052) : um < ${f(LAYER.n)} ? vec3(0.085, 0.085, 0.10) + 0.035 * step(0.5, fract(um * 25.0)) * fine : vec3(0.017, 0.022, 0.034); return vec4(c + uGlow * lit, 1.0); }
  }
  float drop = length(vec2(x, s + ${f(DIE.thick, 6)})); if (drop < ${f(DIE.dome, 6)} && s > ${f(-DIE.thick, 6)}) return vec4(vec3(0.007, 0.010, 0.013) + warm * 0.05, 0.80);
  if (s > ${f(-DIE.thick - DIE.board, 6)}) {
    if (a < ${f(DIE.base / 2, 6)} && s < ${f(-DIE.thick, 6)}) return vec4(vec3(0.060, 0.058, 0.053) + warm * 0.10, 1.0);
    float r = sqrt(${f(4 * CUP.f)} * max(s + ${f(CUP.f)}, 0.0)), t = 0.0014; if (s < 0.0) r = ${f(2 * CUP.f)}; if (s < ${f(CUP.r ** 2 / (4 * CUP.f) - CUP.f)} && a > r && a < r + t) return vec4(vec3(0.17, 0.175, 0.19), 1.0);
    float g = s - ${f(CUP.glass)}; if (g < 0.0 && g > -0.003 && a < ${f(LENS)}) return vec4(vec3(0.10, 0.12, 0.13) + uGlow * uSteady * 0.10, 1.0); return vec4(0.0);
  }
  if (a > 0.044) return vec4(0.0); if (s > ${f(-DIE.thick - DIE.board - 0.0016, 6)}) return vec4(s > ${f(-DIE.thick - DIE.board - 0.0002, 6)} ? vec3(0.22) : vec3(0.22, 0.13, 0.075), 1.0);
  if (s < -0.040 || (s < -0.012 && fract(x / 0.0055 + 0.5) > 0.42)) return vec4(0.0); return vec4(vec3(0.070, 0.073, 0.080), 1.0);
}
void main() {
  vec2 c = q + uMiddle; float far, f2; vec2 p = meet(c, far), px = meet(c + vec2(0.0, 2.0 / uPx.y), f2); if (far <= 0.0) discard; float w = length(px - p); if (max(abs(p.x), abs(p.y)) > 0.08) discard; vec4 s = vec4(0.0); vec2 bx = (meet(c + vec2(2.0 / uPx.x, 0.0), f2) - p) * 0.25, by = (px - p) * 0.25;
  for (int k = 0; k < 4; k++) { vec4 t = stuff(p + bx * (k < 2 ? -1.0 : 1.0) * (k % 2 == 0 ? 1.0 : 0.4) + by * (k % 2 == 0 ? 1.0 : -1.0) * (k < 2 ? 0.4 : 1.0), w); s += vec4(t.rgb * t.a, t.a); } s *= 0.25; if (s.a < 0.01) discard;
  vec4 clip = uVP * vec4(uTurn * vec3(p.x - uFrom.x, -uFrom.y, p.y - uFrom.z), 1.0); gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0); o = s;
}`;
// The light's electric field on the face of the cut: bright where it points one way, dark where it points the other
export const WAVE_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform highp sampler2D uField; uniform vec2 uMiddle; uniform vec3 uGlow; uniform vec4 uGrid; uniform float uShow; ${FACE_AT}
void main() { float far; vec2 p = meet(q + uMiddle, far) * 1e6, g = vec2((p.y - uGrid.x) / uGrid.y, p.x / uGrid.z + 0.5); if (far <= 0.0 || any(lessThan(g, vec2(0.0))) || any(greaterThan(g, vec2(1.0)))) discard; float v = texture(uField, g).r, e = p.y > face(p.x * 1e-6) ? 26.0 : 15.0, a = tanh(abs(v) * e); o = v > 0.0 ? vec4(uGlow * a * 0.95, 0.35 * a) * uShow : vec4(vec3(0.0), 0.55 * a) * uShow; }`;
// the electrons (dots) and the holes (rings) in the wells
export const PAIR_VS = `#version 300 es
precision highp float; layout(location = 0) in vec4 aI; uniform mat4 uVP; uniform mat3 uTurn; uniform vec3 uFrom; uniform float uSize; out vec2 vQ; flat out vec2 vK; void main() { vQ = (vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0) * 1.4; vK = aI.zw; gl_Position = uVP * vec4(uTurn * (vec3(aI.x + vQ.x * uSize, 0.0, aI.y + vQ.y * uSize) - uFrom), 1.0); }`;
export const PAIR_FS = `#version 300 es
precision highp float; in vec2 vQ; flat in vec2 vK; out vec4 o; void main() { float r = length(vQ), w = fwidth(r), a = vK.x < 0.5 ? smoothstep(0.62 + w, 0.62 - w, r) : smoothstep(0.17 + w, 0.17 - w, abs(r - 0.85)); a *= vK.y; if (a < 0.004) discard; o = vec4(vec3(0.95, 0.97, 1.0) * a, a); }`;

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
