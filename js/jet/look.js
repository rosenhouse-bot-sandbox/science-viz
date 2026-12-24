// Jet engine: the shaders. Light is worked out in real terms (sun, blue sky above, white cloud below) and then fitted to the
// screen by one curve. Colors that mean something: green turns with the fan, violet turns with the core, gray stands still.
const SKY = `
const vec3 SUN = normalize(vec3(-0.38, 0.70, 0.60));
// the sky at 35,000 feet: dark blue overhead, pale at the horizon, cloud tops below
vec3 skyAt(vec3 d) {
  float h = d.y;
  vec3 up = mix(vec3(0.27, 0.46, 0.76), vec3(0.010, 0.045, 0.19), pow(clamp(h, 0.0, 1.0), 0.45));
  vec3 low = mix(vec3(0.30, 0.46, 0.72), vec3(0.44, 0.50, 0.58), smoothstep(0.0, -0.35, h));
  return h > 0.0 ? up : low;
}`;
const TONE = `
vec3 tone(vec3 c) { c *= 0.70; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }`;

export const BACK_VS = `#version 300 es
out vec2 q; void main() { q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(q, 0.0, 1.0); }`;
export const BACK_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o;
uniform vec3 uRt, uUp, uFw, uCam; uniform vec2 uLens, uMid; uniform float uGone;
${SKY}${TONE}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
float fbm(vec2 p, float lod) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { float k = clamp(lod - float(i), 0.0, 1.0); s += a * mix(0.5, noise(p), k); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(uFw + uRt * (q.x - uMid.x) * uLens.x + uUp * (q.y - uMid.y) * uLens.y);
  vec3 c = skyAt(d);
  if (d.y < -0.004) {      // a layer of cloud tops 3 km below; they go by at the airplane's own speed
    float t = 3000.0 / -d.y; vec2 p = (uCam.xz + d.xz * t + vec2(-uGone, 0.0)) / 2600.0;
    float lod = clamp(7.2 - log2(t / 3000.0) * 1.15, 0.0, 6.0), n = fbm(p, lod), n2 = fbm(p + SUN.xz * 0.05, lod);
    float cover = smoothstep(0.36, 0.60, n), lit = clamp(0.80 + (n - n2) * 5.5, 0.35, 1.25);
    vec3 cloud = vec3(0.80, 0.84, 0.90) * lit, sea = vec3(0.012, 0.050, 0.135);
    c = mix(mix(sea, cloud, 0.10 + 0.90 * cover), vec3(0.27, 0.46, 0.76), 1.0 - exp(-t / 52000.0));
  }
  o = vec4(tone(c), 1.0);
}`;

export const SOLID_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aM;
uniform mat4 uVP; uniform vec3 uOff; uniform vec3 uTurn;      // uTurn: the first copy's angle, the angle between copies, how many to skip
out vec3 vP, vN, vL; out vec3 vM;
void main() {
  float a = uTurn.x + uTurn.y * (float(gl_InstanceID) + uTurn.z), c = cos(a), s = sin(a);
  vec3 p = vec3(aP.x, aP.y * c + aP.z * s, -aP.y * s + aP.z * c);
  vN = vec3(aN.x, aN.y * c + aN.z * s, -aN.y * s + aN.z * c);
  if (aN == vec3(0.0, 1.0, 0.0) && abs(aM.y - 1.15) < 0.001) { vec2 q = normalize(p.yz); vN = vec3(0.0, q); }      // a blade's tip faces straight out
  vL = p; vP = p + uOff; vM = aM; gl_Position = uVP * vec4(vP, 1.0);
}`;
export const SOLID_FS = `#version 300 es
precision highp float; in vec3 vP, vN, vL; in vec3 vM; out vec4 o;
uniform vec3 uCam; uniform float uAlpha, uSmear, uFirm; uniform vec4 uHole1, uHole2; uniform vec4 uCup; uniform vec3 uFus;
${SKY}${TONE}
const float TAU = 6.2831853;
float edge(float d) { return clamp(d / max(fwidth(d), 1e-6) + 0.5, 0.0, 1.0); }      // 0 to 1 over the one pixel where d is 0
float holes(vec4 h, float ang, float r) { float w = TAU / h.z, a = (fract(ang / w) - 0.5) * w * r; return length(vec2(vL.x - h.x, a)) - h.y; }
void main() {
  int m = int(vM.x + 0.5); float open = vM.y, rough = 0.45, metal = 0.0, cover = 1.0; vec3 base = vec3(0.6);
  vec3 N = normalize(vN), V = normalize(uCam - vP); if (dot(N, V) < 0.0) N = -N;
  float r = length(vL.yz), ang = atan(-vL.z, vL.y);
  if (m == 0) { base = vec3(0.78, 0.80, 0.83); rough = 0.28; }
  else if (m == 1) { base = vec3(0.80, 0.82, 0.85); metal = 1.0; rough = 0.16; }
  else if (m == 2) { base = vec3(0.17, 0.19, 0.225); rough = 0.55; }
  else if (m == 3) { base = vec3(0.74, 0.60, 0.42); rough = 0.8; open = 0.9; }
  else if (m == 4) { base = vec3(0.10, 0.44, 0.27); metal = 0.55; rough = 0.34; }
  else if (m == 5) { base = vec3(0.30, 0.17, 0.66); metal = 0.55; rough = 0.34; }
  else if (m == 6) { base = vec3(0.36, 0.38, 0.41); metal = 0.45; rough = 0.42; }
  else if (m == 12) { base = vec3(0.46, 0.49, 0.53); rough = 0.4; }
  else if (m == 11) { base = vec3(0.42, 0.41, 0.40); metal = 0.35; rough = 0.45; }
  else if (m == 7) { float d = min(holes(uHole1, ang, r), holes(uHole2, ang, r)); cover = edge(d); if (cover <= 0.0) discard; base = mix(vec3(0.10, 0.08, 0.07), vec3(0.30, 0.235, 0.19), smoothstep(0.0, 0.0018, d)); metal = 0.35; rough = 0.55; }
  else if (m == 10) { float w = TAU / uCup.z, a = (fract(ang / w) - 0.5) * w; float d = length(vec2(r * cos(a) - uCup.x, r * sin(a))) - uCup.y; if (abs(vL.x - uCup.w) < 1e-3) { cover = edge(d); if (cover <= 0.0) discard; } base = vec3(0.27, 0.23, 0.20); metal = 0.35; rough = 0.5; }
  else if (m == 8 || m == 13) {      // the airplane, white above and gray below, with its windows
    base = m == 13 ? vec3(0.035, 0.09, 0.27) : vec3(0.78, 0.80, 0.83); rough = 0.30;
    vec3 f = vP - uFus; float side = abs(f.z);
    if (m == 8 && side < 2.0) {
      base = mix(vec3(0.62, 0.65, 0.69), base, smoothstep(-0.55, -0.50, f.y));
      float px = fract(f.x / 0.508) - 0.5; vec2 w = vec2(px * 0.508, f.y - 0.42);
      float pane = 0.07 - length(max(abs(w) - vec2(0.045, 0.085), 0.0)), front = min(min(f.x - 1.55, 3.3 - f.x), min(min(f.y - 0.42 - (f.x - 1.55) * 0.22, 0.98 + (f.x - 1.55) * 0.05 - f.y), (0.46 - abs(fract(f.x * 1.15 + 0.2) - 0.5)) / 1.15));
      float glass = max(edge(pane) * step(1.2, side) * step(5.6, f.x) * step(f.x, 29.0), edge(front)); base = mix(base, vec3(0.03, 0.04, 0.06), glass); rough = mix(rough, 0.1, glass);
    }
  }
  if (uSmear > 0.0) { float k = 0.82 + 0.36 * fract(sin(floor(vM.z * 14.0 + r * 220.0) * 12.9898) * 43758.5453); base *= mix(1.0, k, uSmear); rough = 0.6; }
  float sun = max(dot(N, SUN), 0.0) * mix(0.22, 1.0, clamp(open, 0.0, 1.0));
  vec3 amb = mix(vec3(0.40, 0.45, 0.53), vec3(0.13, 0.21, 0.40), 0.5 + 0.5 * N.y) * mix(0.22, 1.0, clamp(open, 0.0, 1.0));
  bool inner = m >= 2 && m <= 7 || m == 10 || m == 11; if (inner) amb = mix(amb, vec3(dot(amb, vec3(0.3, 0.5, 0.2)) * 1.2), 0.7);      // inside, light has come off the metal round it, and is less blue than the sky
  vec3 diff = base * (1.0 - 0.65 * metal) * (amb * 0.95 + vec3(1.0, 0.95, 0.87) * 1.75 * sun);
  vec3 R = reflect(-V, N), H = normalize(V + SUN); float nv = max(dot(N, V), 0.0), fr = pow(1.0 - nv, 5.0);
  vec3 F0 = mix(vec3(0.04), base, metal), F = F0 + (max(vec3(1.0 - rough), F0) - F0) * fr;
  vec3 sky = skyAt(R); if (inner) sky = mix(sky, vec3(dot(sky, vec3(0.3, 0.5, 0.2))), 0.6);
  vec3 env = mix(sky, amb, rough * 0.8) * mix(0.25, 1.0, clamp(open, 0.0, 1.0));
  float a2 = rough * rough * rough * rough, nh = max(dot(N, H), 0.0), D = a2 / (3.1416 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
  vec3 c = diff + env * F * 1.1 + F * min(D, 14.0) * 0.30 * sun * vec3(1.0, 0.95, 0.87);
  o = uFirm > 0.5 ? vec4(tone(c), cover) : vec4(tone(c), 1.0) * uAlpha * cover;
}`;

// a dot of air: a small ball, drawn out along the way it moved while the picture was taken
export const DOT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec4 aC;      // where it is and its size; where it was; color and strength
uniform mat4 uVP; uniform vec2 uPx;      // the screen, px
out vec2 q; out vec4 vC; flat out float vLen;
void main() {
  vec4 a = uVP * vec4(aA.xyz, 1.0), b = uVP * vec4(aB.xyz, 1.0);
  vec2 sa = a.xy / a.w * uPx * 0.5, sb = b.xy / b.w * uPx * 0.5, d = sa - sb; float l = length(d), r = aA.w; vec2 u = l > 0.01 ? d / l : vec2(1.0, 0.0), n = vec2(-u.y, u.x);
  float e = float(gl_VertexID & 1) * 2.0 - 1.0, f = float(gl_VertexID >> 1) * 2.0 - 1.0; bool head = e > 0.0;
  vec4 c = head ? a : b; vec2 s = (head ? sa : sb) + u * e * (r + 1.0) + n * f * (r + 1.0);
  q = vec2(head ? l + r + 1.0 : -r - 1.0, f * (r + 1.0)); vLen = l; vC = vec4(aC.rgb, aC.a); 
  gl_Position = a.w < 0.0 || b.w < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(s / (uPx * 0.5) * c.w, c.z, c.w); vC.a *= min(1.0, (2.0 * r + 1.5) / (2.0 * r + 1.5 + l * 0.35)); q /= r; vLen /= r;
}`;
export const DOT_FS = `#version 300 es
precision highp float; in vec2 q; in vec4 vC; flat in float vLen; out vec4 o;
void main() {
  vec2 p = vec2(q.x - clamp(q.x, 0.0, vLen), q.y); float d = length(p); if (d > 1.35) discard;
  float w = fwidth(d), a = (1.0 - smoothstep(1.0 - w, 1.0 + w, d)) * vC.a, z = sqrt(max(0.0, 1.0 - d * d));
  vec3 c = vC.rgb * (0.55 + 0.45 * z) + 0.35 * pow(max(0.0, dot(vec3(p, z), normalize(vec3(-0.3, 0.6, 0.75)))), 24.0);
  o = vec4(c * a, a);
}`;
// the burning gas: soft light, added to the picture
export const FLAME_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uRt, uUp, uCup; uniform vec4 uFlame;      // uCup: r, how many, x; uFlame: half length, half width, strength, first
out vec2 q; void main() {
  float a = (float(gl_InstanceID) + 0.5) * 6.2831853 / uCup.y; q = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec3 c = vec3(uCup.z, uCup.x * cos(a), -uCup.x * sin(a)); gl_Position = uVP * vec4(c + uRt * q.x * uFlame.x + uUp * q.y * uFlame.y, 1.0);
}`;
export const FLAME_FS = `#version 300 es
precision highp float; in vec2 q; out vec4 o; uniform vec4 uFlame;
void main() { float d = dot(q, q), g = exp(-d * 3.4) * (1.0 - smoothstep(0.75, 1.0, d)) * uFlame.z; vec3 c = mix(vec3(1.0, 0.34, 0.05), vec3(1.0, 0.72, 0.30), smoothstep(0.25, 1.0, g)); o = vec4(c * g, g * 0.45); }`;
