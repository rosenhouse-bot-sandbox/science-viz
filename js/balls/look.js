// Floating balls: the shaders. One picture-wide shader finds what each pixel's ray meets with exact formulas (planes, a pipe, balls),
// at every zoom, and a second draws the dots of air.
//
// A ball is given by the way from its lowest point to the camera, in units of the view's height, and by that height against the ball's radius (uK).
// With o that way and d the ray, the ball is where  uK/2 |o + t d|^2 = (o + t d).y.  This keeps its digits when the view is a ten-millionth of the ball.
const BALL = `
uniform float uK;
// what a ray does at a ball: x: how far to it, or to where it passes the edge; y: how far inside its edge the ray passes, in units of the view's height (under 0: it misses)
vec2 ball(vec3 o, vec3 d) {
  float A = 0.5 * uK, B = uK * dot(o, d) - d.y, C = 0.5 * uK * dot(o, o) - o.y, q = B * B - 4.0 * A * C, s = sqrt(max(q, 0.0));
  return vec2(B < 0.0 ? (q > 0.0 ? 2.0 * C / (-B + s) : sqrt(C / A)) : -1.0, B < 0.0 ? q / (uK * (1.0 + sqrt(max(1.0 - max(q, 0.0), 0.0)))) : -1.0);
}`;
export const VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(p, 0.0, 1.0); }`;
export const FS = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uC; uniform vec3 uCam, uFw, uRt, uUp; uniform float uTan, uRoom, uLit, uNM, uMark; uniform int uN, uOrder[4];
uniform vec3 uO[3], uP[3], uGlow; uniform vec4 uQ[3]; uniform vec3 uCol[18];
out vec4 frag;
const vec3 FARC = vec3(0.165, 0.190, 0.160);
const float RB = float(BALL_R), RI = float(TUBE_RI), RO = float(TUBE_RO), FLOOR = float(TABLE_Y), BACK = float(BACK_Z), SIDE = float(SIDE_X), FRONT = float(FRONT_Z), HIGH = 0.86;
const vec3 AMBER = vec3(1.0, 0.50, 0.095), LAMP = vec3(1.0, 0.95, 0.88);
${BALL}
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float box(vec2 p, vec2 h, float w) { vec2 d = abs(p) - h; return smoothstep(w, -w, d.x) * smoothstep(w, -w, d.y); }
uint mixup(uint h) { h ^= h >> 15; h *= 0x85ebca6bu; h ^= h >> 13; h *= 0xc2b2ae35u; return h ^ (h >> 16); }
vec4 rnd4(ivec2 c) { uint h = mixup(uint(c.x) * 0x9e3779b9u ^ uint(c.y) * 0x5bd1e995u); return vec4(h & 255u, (h >> 8) & 255u, (h >> 16) & 255u, h >> 24) / 255.0; }
// the lit panel behind, with a lamp every 3 cm
vec3 panel(vec2 p, float w) {
  vec2 q = (p - vec2(0.0, 0.33)) / 0.032, c = fract(q) - 0.5; float dots = exp(-dot(c, c) * 16.0), far = smoothstep(0.004, 0.018, w), glow = mix(dots, 0.19, far);
  return AMBER * (0.42 + 0.95 * glow) * (1.0 - 0.35 * smoothstep(0.25, 0.75, length((p - vec2(0.0, 0.36)) * vec2(1.0, 0.8))));
}
// how much of the lamps' light the balls keep from a place
float shade(vec3 p, vec3 n, int skip) {
  float a = 1.0; for (int i = 0; i < uN; i++) { if (i == skip) continue; vec3 v = uP[i] - p; float l = length(v); a *= 1.0 - 0.92 * clamp(dot(n, v) / l + 0.12, 0.0, 1.0) * min(1.0, RB * RB / (l * l)); } return a;
}
vec3 wallFar(vec3 d) { return mix(vec3(0.020, 0.022, 0.030), vec3(0.055, 0.055, 0.066), smoothstep(-0.25, 0.5, d.y)); }
vec3 dyeAt(int i, vec3 n, float w, out float seam) {
  vec3 m = turn(vec4(-uQ[i].xyz, uQ[i].w), n); float r = length(m.xz), a = atan(m.z, m.x) / 6.2831853 + 0.5, k = a * 6.0, f = fract(k), edge = (0.5 - abs(f - 0.5)) * 1.0472 * r, cap = 0.33 - r; int j = int(floor(k)) % 6;
  int j2 = f < 0.5 ? (j + 5) % 6 : (j + 1) % 6; vec3 c = mix(uCol[i * 6 + j2], uCol[i * 6 + j], smoothstep(-w, w, edge * 2.0) * 0.5 + 0.5); float in1 = smoothstep(-w, w, cap);
  seam = max((1.0 - smoothstep(0.006, 0.006 + max(w, 0.012), edge)) * (1.0 - in1), 1.0 - smoothstep(0.004, 0.004 + max(w, 0.010), abs(cap))); return mix(c, vec3(0.86, 0.86, 0.84), in1);
}
// what a shiny thing mirrors, roughly: the lamps in the ceiling, the panel, the table and the balls
vec3 mirror(vec3 p, vec3 d, int skip) {
  vec3 c = wallFar(d) * uRoom; if (d.y > 0.02) { vec2 q = p.xz + d.xz * (2.3 - p.y) / d.y; q.x = abs(q.x) - 0.75; c += LAMP * 7.0 * box(q - vec2(0.0, 0.9), vec2(0.32, 0.75), 0.10) * uLit; }
  if (d.z < -0.01) { float t = (BACK - p.z) / d.z; vec2 q = p.xy + d.xy * t; if (t > 0.0) { float in1 = box(q - vec2(0.0, 0.33), vec2(SIDE, 0.53), 0.02); c = mix(c, panel(q, 0.02) * uRoom, in1); } }
  if (d.y < -0.01) { float t = (FLOOR - p.y) / d.y; vec3 q = p + d * t; if (abs(q.x) < 1.3 && q.z < 0.3 && q.z > -0.34) c = vec3(0.42, 0.40, 0.38) * shade(q, vec3(0, 1, 0), -1) * uRoom; }
  for (int i = 0; i < uN; i++) { if (i == skip) continue; vec3 o = p - uP[i]; float b = dot(o, d), q = b * b - dot(o, o) + RB * RB; if (q > 0.0 && b < 0.0) { vec3 n = (o + d * (-b - sqrt(q))) / RB; float s; c = mix(c, dyeAt(i, n, 0.02, s) * (0.25 + 0.45 * max(n.y, 0.0)) * uLit, smoothstep(0.0, 0.0012, q)); } }
  return c;
}
vec3 pipe(vec3 p, vec3 n) { float up = clamp((p.y - FLOOR) / 0.2, 0.0, 1.0); return vec3(0.80, 0.80, 0.78) * (0.34 + 0.20 * n.x * n.x + 0.42 * smoothstep(-0.9, 0.9, n.z * 0.8 + n.x * 0.35)) * mix(0.72, 1.0, up) * uRoom * mix(shade(p, normalize(n + vec3(0, 1, 0)), -1), 1.0, 0.3) + AMBER * 0.22 * max(0.0, -n.z + 0.55) * uRoom; }
vec3 atoms(vec3 o, vec3 d, float t0, float px, vec3 dye, out float mixIn);
vec3 skin(int i, vec3 o, vec3 d, float t, float px) {
  float uLit = uGlow[i];
  vec3 l = o + d * t, n = normalize(l * uK - vec3(0.0, 1.0, 0.0)), p = uP[i] + n * RB; float seam, w = px * uK; vec3 dye = dyeAt(i, n, w, seam), v = -d; if (uNM > 0.0) dye = mix(vec3(0.40, 0.45, 0.42), dye, uMark);
  if (seam > 0.0 && w < 0.03) n = normalize(n + 0.06 * seam * vec3(sin(p.y * 900.0), 0.0, cos(p.x * 900.0)) * smoothstep(0.03, 0.006, w) * smoothstep(0.0003, 0.0012, w));      // the puckers along a seam, which are not to be seen from close by
  float dark = shade(p, n, i), low = clamp((p.y - FLOOR) / 0.12, 0.0, 1.0); vec3 up = LAMP * (0.44 + 0.44 * n.y) * dark, back = AMBER * 0.75 * pow(max(0.0, 0.42 - n.z), 1.5) * uRoom, under = vec3(0.24, 0.225, 0.21) * (0.5 - 0.5 * n.y) * mix(0.35, 1.0, low), front = vec3(0.16) * max(0.0, n.z);
  vec3 c = dye * (up * uLit + back + under * uLit + front * uLit) * (1.0 - 0.20 * seam) + dye * dye * AMBER * 0.05 * uRoom;
  float f = 0.035 + 0.965 * pow(1.0 - max(0.0, dot(n, v)), 5.0); c = mix(c, mirror(p, reflect(d, n), i), min(f, 0.55));
  if (uNM > 0.0) { float m; vec3 a = atoms(o, d, t, px, dye, m); c = mix(mix(vec3(FARC) * uLit, c, uMark), a, m); } return c;      // atoms too far off to be told apart are drawn as their average
}
// Close in, the skin is atoms: here one in each cell of a grid, moved off its middle at random. The ray goes from cell to cell.
vec3 atoms(vec3 o, vec3 d, float t0, float px, vec3 dye, out float on) {
  float cell = 0.30 * uNM; vec3 l = o + d * t0; float slant = max(0.02, d.y - uK * dot(l.xz, d.xz)), fine = cell / px * min(1.0, slant * 4.0); on = smoothstep(1.0, 2.6, fine); if (on <= 0.0) return vec3(0);
  const mat2 G = mat2(0.848, 0.530, -0.530, 0.848); vec2 g0 = G * l.xz / cell, g1 = G * d.xz; vec3 q = vec3(g0.x, 0.0, g0.y), e = vec3(g1.x, slant, g1.y);      // the grid is turned, so that its rows do not run away from the camera
  ivec2 c = ivec2(floor(q.xz)); vec2 s = vec2(e.x < 0.0 ? -1.0 : 1.0, e.z < 0.0 ? -1.0 : 1.0), inv = 1.0 / max(abs(e.xz), vec2(1e-5)), side = (vec2(e.x < 0.0 ? fract(q.x) : 1.0 - fract(q.x), e.z < 0.0 ? fract(q.z) : 1.0 - fract(q.z))) * inv;
  float best = 1e9; vec3 col = vec3(0), nb = vec3(0, -1, 0);
  for (int k = 0; k < 26; k++) {
    vec4 h = rnd4(c); float kind = rnd4(c + 977).x, r = kind < 0.45 ? 0.42 : kind < 0.78 ? 0.56 : 0.60; vec3 m = vec3(float(c.x) + 0.5 + (h.x - 0.5) * 0.5, r + h.y * 0.5, float(c.y) + 0.5 + (h.z - 0.5) * 0.5) - q; float b = dot(m, e), D = b * b - dot(m, m) * dot(e, e) + r * r * dot(e, e);
    if (D > 0.0) { float t = (b - sqrt(D)) / dot(e, e); if (t > -0.2 && t < best) { best = t; nb = (e * t - m) / r; col = kind < 0.45 ? vec3(0.78, 0.80, 0.84) : kind < 0.78 ? vec3(0.13, 0.14, 0.16) : vec3(0.16, 0.52, 0.17); } }
    float go = min(side.x, side.y); if (go > best || go * e.y > 1.3) break; if (side.x < side.y) { side.x += inv.x; c.x += int(s.x); } else { side.y += inv.y; c.y += int(s.y); }
  }
  if (best > 1e8) return vec3(0.03); return mix(col, dye * 0.6 + 0.1, uMark) * (0.20 + 0.62 * max(0.0, dot(nb, normalize(vec3(0.35, -0.55, 0.75)))) + 0.16 * max(0.0, -nb.y)) * (0.55 + 0.45 * smoothstep(0.9, 0.1, best * e.y)) * 1.5 * uLit;
}
void over(inout vec3 c, vec3 k, float a) { c = mix(c, k, clamp(a, 0.0, 1.0)); }
void main() {
  vec2 q = (gl_FragCoord.xy / uRes * 2.0 - 1.0 - uC) * uTan * vec2(uRes.x / uRes.y, 1.0); vec3 d = normalize(uFw + uRt * q.x + uUp * q.y); float ang = 2.0 * uTan / uRes.y / dot(d, uFw);
  vec3 c = wallFar(d) * uRoom + vec3(0.0016, 0.0020, 0.0036);
  if (uRoom > 0.002) {
    // the lit panel in its frame
    float t = (BACK - uCam.z) / d.z; if (d.z < 0.0 && t > 0.0) { vec2 p = uCam.xy + d.xy * t; float w = t * ang; vec2 m = p - vec2(0.0, 0.33); float inner = box(m, vec2(SIDE, 0.53), w), outer = box(m, vec2(SIDE + 0.022, 0.552), w); vec2 k = abs(m) - vec2(SIDE + 0.011, 0.541); float ridge = 1.0 - min(1.0, min(abs(k.x), abs(k.y)) / 0.011);
      over(c, vec3(0.33, 0.335, 0.35) * (0.45 + 0.75 * ridge) * uRoom, outer); over(c, panel(p, w) * uRoom, inner); }
    // the table
    t = (FLOOR - uCam.y) / d.y; if (d.y < 0.0 && t > 0.0) { vec3 p = uCam + d * t; float w = t * ang / max(0.05, -d.y), in1 = smoothstep(-w, w, 0.30 - p.z) * smoothstep(-w, w, p.z + 0.34) * smoothstep(-w, w, 1.3 - abs(p.x)); if (in1 > 0.0) {
      vec3 n = vec3(0, 1, 0); float r = length(p.xz), base = smoothstep(0.055, 0.12, r), dark = shade(p, n, -1) * mix(0.45, 1.0, base), glow = 0.55 * smoothstep(0.62, 0.0, p.z - BACK) * smoothstep(0.62, 0.25, abs(p.x)); vec3 k = vec3(0.56, 0.55, 0.53) * (LAMP * 0.62 * dark + AMBER * glow * mix(dark, 1.0, 0.4)) * uRoom;
      vec3 e = reflect(d, n); float f = 0.045 + 0.95 * pow(1.0 - max(0.0, -d.y), 5.0); vec3 m = mirror(p, e, -1); float b = dot(p.xz, e.xz), a = dot(e.xz, e.xz), g = b * b - a * (dot(p.xz, p.xz) - RO * RO); if (g > 0.0 && b < 0.0) { float s = (-b - sqrt(g)) / a; vec3 h = p + e * s; if (h.y < 0.0) m = pipe(h, vec3(h.xz / RO, 0.0).xzy); } k = mix(k, m, min(0.5, f)); over(c, k, in1); } }
    // its white edge and blue front
    t = (0.30 - uCam.z) / d.z; if (d.z < 0.0 && t > 0.0) { vec2 p = uCam.xy + d.xy * t; float w = t * ang; if (p.y < FLOOR + w && abs(p.x) < 1.3 + w) { vec3 k = mix(vec3(0.030, 0.105, 0.30), vec3(0.42, 0.42, 0.41), smoothstep(-w, w, p.y - FLOOR + 0.034)); over(c, k * (0.55 + 0.25 * smoothstep(-0.5, 0.0, p.y - FLOOR)) * uRoom, smoothstep(w, -w, p.y - FLOOR) * smoothstep(w, -w, abs(p.x) - 1.3)); } }
  }
  // the pipe and the balls, the farthest first
  for (int k = 0; k < 4; k++) {
    int i = uOrder[k]; if (i < 0) continue;
    if (i == 3) {
      if (uRoom <= 0.002) continue; float a = dot(d.xz, d.xz), b = dot(uCam.xz, d.xz), front = 1e9, cover = 0.0;      // front, cover: how far to the pipe, and how much of the pixel it fills
      for (int j = 0; j < 2; j++) {      // the pipe, then the collar at its foot
        float r = j == 0 ? RO : 0.056, top = j == 0 ? 0.0 : FLOOR + 0.038, c0 = dot(uCam.xz, uCam.xz), g = r - sqrt(max(0.0, c0 - b * b / a)), t = (-b - sqrt(max(0.0, b * b - a * (c0 - r * r)))) / a, w = max(1e-6, t * ang);
        if (t > 0.0 && g > -w) { vec3 p = uCam + d * t; if (p.y < top + w && p.y > FLOOR) { if (j == 0) { front = t; cover = smoothstep(-w, w, g); } over(c, pipe(p, vec3(p.x, 0.0, p.z) / r), smoothstep(-w, w, g) * smoothstep(w, -w, p.y - top)); } }
        t = (top - uCam.y) / d.y; if (t > 0.0 && d.y < 0.0) { vec3 p = uCam + d * t; float s = length(p.xz), w = t * ang / max(0.05, -d.y); if (s < r + w) { float in1 = smoothstep(w, -w, s - r); vec3 k = vec3(0.80, 0.80, 0.78) * (j == 0 ? 0.62 : mix(0.40, 0.62, smoothstep(0.0, 0.012, s - RO))) * uRoom * mix(shade(p, vec3(0, 1, 0), -1), 1.0, 0.35); if (j == 0) k = mix(vec3(0.30, 0.30, 0.29) * uRoom * (0.18 + 0.5 * smoothstep(-RI, RI, -p.z)), k, smoothstep(-w, w, s - RI)); else if (front < t) in1 *= 1.0 - cover; over(c, k, in1); } }
        if (j == 0 && uCam.y < 0.0) break;
      }
    } else if (uGlow[i] > 0.0) { vec2 h = ball(uO[i], d); float px = max(h.x, 0.0) * ang; if (h.x > 0.0 && h.y > -px) over(c, skin(i, uO[i], d, h.x, px), smoothstep(-0.5 * px, 0.5 * px, h.y)); }
  }
  // the clear sides and the clear strip along the front: they show by their edges
  if (uRoom > 0.002) {
    float t = (FRONT - uCam.z) / d.z; if (d.z < 0.0 && t > 0.0) { vec2 p = uCam.xy + d.xy * t; float w = t * ang, top = FLOOR + 0.12; if (abs(p.x) < SIDE + 0.004 && p.y > FLOOR && p.y < top + w) { c += vec3(0.010, 0.012, 0.012) * uRoom; c += vec3(0.20, 0.21, 0.20) * uRoom * smoothstep(0.0035 + w, 0.0035, abs(p.y - top + 0.0035)); }
      for (float s = -1.0; s < 2.0; s += 2.0) if (p.y > FLOOR && p.y < 0.86) c += vec3(0.16, 0.17, 0.165) * uRoom * smoothstep(0.003 + w, 0.003, abs(p.x - s * SIDE)) * min(1.0, 0.004 / w); }
  }
  c = c / (1.0 + 0.22 * max(c.r, max(c.g, c.b))); c = pow(max(c, vec3(0)), vec3(0.4545)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - 0.5) / 255.0; frag = vec4(c, 1.0);
}`;

// ---- the dots. Each is a short round-ended line from where the bit of air was to where it is. Close in it is a round molecule.
export const DOT_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec4 aTint; layout(location=3) in float aR;
uniform vec3 uFw, uRt, uUp, uCamO, uO[3]; uniform vec2 uRes, uC; uniform float uTan, uDot; uniform int uN;
out vec2 vP; out float vL, vR, vF; out vec4 vTint;
${BALL}
vec3 put(vec3 p) { vec3 v = p - uCamO; return vec3(dot(v, uRt), dot(v, uUp), dot(v, uFw)); }
// 0 where a ball is in front of the place
float seen(vec3 p) {
  float s = 1.0; for (int i = 0; i < uN; i++) { vec3 o = uO[i], v = p - uCamO; float L = length(v); vec2 h = ball(o, v / L); float px = 2.0 * uTan / uRes.y * max(h.x, 1e-9); if (h.x > 0.0 && L > h.x) s *= 1.0 - smoothstep(-1.0, 1.0, h.y / px) * smoothstep(0.0, 2.0, (L - h.x) / px); } return s;
}
void main() {
  vec3 a = put(aA), b = put(aB); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vTint = aTint; vP = vec2(0); vL = 0.0; vR = 1.0; vF = 1.0; if (aTint.a <= 0.002 || a.z < 0.05 || b.z < 0.05) return;
  float k = 0.5 * uRes.y / uTan; vec2 mid = (uC * 0.5 + 0.5) * uRes, A = mid + a.xy / a.z * k, B = mid + b.xy / b.z * k, u = B - A; float l = length(u); u = l > 1e-4 ? u / l : vec2(1, 0);
  float r = aR < 0.0 ? -aR : max(uDot, aR * k / b.z), e = r + 1.0, end = gl_VertexID > 1 ? 1.0 : 0.0, side = (gl_VertexID & 1) == 1 ? 1.0 : -1.0; vec2 at = mix(A, B, end) + u * (end * 2.0 - 1.0) * e + vec2(-u.y, u.x) * side * e;
  vP = vec2(end > 0.5 ? l + e : -e, side * e); vL = l; vR = r; vF = 1.0 / (1.0 + 0.10 * l / r); vTint.a *= seen(end > 0.5 ? aB : aA); gl_Position = vec4(at / uRes * 2.0 - 1.0, 0.0, 1.0);
}`;
export const DOT_FS = `#version 300 es
precision highp float;
in vec2 vP; in float vL, vR, vF; in vec4 vTint; uniform float uSolid; out vec4 frag;
void main() {
  vec2 q = vec2(vP.x - clamp(vP.x, 0.0, vL), vP.y); float d = length(q), a = smoothstep(vR + 0.7, vR - 0.7, d); if (a <= 0.0) discard;
  vec3 n = vec3(q / vR, sqrt(max(0.0, 1.0 - d * d / (vR * vR)))); float lit = 0.42 + 0.66 * max(0.0, dot(n, normalize(vec3(-0.35, 0.6, 0.72)))), big = smoothstep(2.5, 6.0, vR); vec3 c = mix(vTint.rgb, vTint.rgb * lit + 0.16 * pow(max(0.0, n.x * -0.3 + n.y * 0.55 + n.z * 0.78), 24.0), big);
  float s = vTint.a * mix(vF, 1.0, big); frag = vec4(c * s * a, s * a);
}`;
