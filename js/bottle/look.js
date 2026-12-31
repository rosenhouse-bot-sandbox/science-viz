// Water bottle: the shaders. Color means pressure for the air: violet is the thin air of a flying cabin, orange the air on the ground.
// The water is drawn blue so that it can be told from the air.
const COMMON = `
precision highp float; precision highp sampler3D;
uniform float uDim;      // 1: the cabin's light; toward 0 as the view goes in
vec3 tone(vec3 c) { c *= 0.78; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
const vec3 KEY = normalize(vec3(0.42, 0.74, 0.52));
// what a shiny surface sees: a dark room with a wide lamp overhead and a paler one at the side
vec3 room(vec3 d) {
  float up = d.y, lamp = smoothstep(0.78, 0.94, dot(d, KEY)), side = smoothstep(0.55, 0.95, dot(d, normalize(vec3(-0.75, 0.25, 0.60))));
  return mix(vec3(0.05, 0.055, 0.07), vec3(0.30, 0.32, 0.36), smoothstep(-0.5, 0.9, up)) + lamp * vec3(1.9, 1.85, 1.75) + side * vec3(0.32, 0.38, 0.48);
}
vec3 airColor(float s) { s = clamp(s, -0.4, 1.4); return s < 0.5 ? mix(vec3(0.30, 0.16, 0.95), vec3(0.80, 0.16, 0.46), max(s, -0.2) * 2.0) : mix(vec3(0.80, 0.16, 0.46), vec3(1.0, 0.34, 0.03), min(s, 1.2) * 2.0 - 1.0); }      // s: 0 the cabin's pressure in flight, 1 the ground's
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }`;
export const FULL_VS = `#version 300 es
out vec2 q; void main() { q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(q, 0.0, 1.0); }`;

// ---- the cabin: its wall, the window, and what is outside
export const BACK_FS = `#version 300 es
${COMMON}
in vec2 q; out vec4 o; uniform vec3 uRt, uUp, uFw, uCam; uniform vec2 uLens, uMid; uniform float uAlt, uGone, uSoft, uAir;
float fbm(vec2 p, float lod) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * mix(0.5, noise(p), clamp(lod - float(i), 0.0, 1.0)); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
vec3 outside(vec3 d) {
  float up = uAlt / 11000.0; vec3 hi = mix(vec3(0.10, 0.30, 0.66), vec3(0.012, 0.06, 0.26), up), low = mix(vec3(0.62, 0.74, 0.88), vec3(0.36, 0.55, 0.84), up), c = mix(low, hi, pow(clamp(d.y + 0.03, 0.0, 1.0), 0.5));
  float dip = sqrt(2.0 * uAlt / 6.37e6), y = d.y + dip;
  if (y < 0.0) {
    float t = (uAlt + 3.5) / max(-d.y, 0.0015); vec2 p = uCam.xz + d.xz * t + vec2(-uGone, 0.0); float lod = clamp(9.0 - log2(t / 60.0), 0.0, 5.0);
    float n = fbm(p / 900.0, clamp(6.0 - log2(t / 900.0), 0.0, 5.0)), near = 1.0 - smoothstep(200.0, 2500.0, uAlt); vec3 land = mix(vec3(0.10, 0.17, 0.07), vec3(0.30, 0.27, 0.15), smoothstep(0.35, 0.65, n)), pave = vec3(0.24, 0.245, 0.25) * (0.85 + 0.3 * noise(p * 0.8) * clamp(lod - 3.0, 0.0, 1.0));
    float run = near * (1.0 - smoothstep(88.0, 90.0, abs(p.y + 50.0))); land = mix(land, pave, run); land = mix(land, vec3(0.85, 0.75, 0.25), run * (1.0 - smoothstep(0.25, 0.5, abs(p.y + 26.0)))); c = mix(land, low, 1.0 - exp(-t / mix(9000.0, 90000.0, up)));
  }
  { float az = atan(d.x, -d.z), hill = 0.004 + 0.009 * noise(vec2(az * 9.0, 3.0)) + 0.004 * noise(vec2(az * 70.0, 7.0)); c = mix(c, vec3(0.13, 0.17, 0.15), smoothstep(hill + 0.0015, hill - 0.0015, y) * step(0.0, y) * (1.0 - smoothstep(8.0, 140.0, uAlt))); }      // trees past the runway
  float hc = 2600.0 - uAlt; if (hc * d.y > 0.0 && abs(hc) > 60.0) { float t = hc / d.y; if (t < 140000.0) { vec2 p = (uCam.xz + d.xz * t + vec2(-uGone, 0.0)) / 3800.0; float n = fbm(p, clamp(7.0 - log2(t / 2500.0), 0.0, 5.0)), n2 = fbm(p + 0.05, clamp(7.0 - log2(t / 2500.0), 0.0, 5.0)), k = smoothstep(0.47, 0.64, n) * exp(-t / 60000.0) * smoothstep(60.0, 500.0, abs(hc)); c = mix(c, vec3(0.86, 0.88, 0.92) * clamp(0.85 + (n - n2) * 3.0, 0.45, 1.1), k); } }
  float inside = 1.0 - smoothstep(60.0, 500.0, abs(hc)); return mix(c, vec3(0.74, 0.78, 0.83), 0.85 * inside);
}
float pane(vec2 p) { p.x = mod(p.x + 0.27, 0.54) - 0.27; vec2 a = abs(p) - vec2(0.112, 0.162) + 0.095; return length(max(a, 0.0)) + min(max(a.x, a.y), 0.0) - 0.095; }
void main() {
  vec3 d = normalize(uFw + uRt * (q.x - uMid.x) * uLens.x + uUp * (q.y - uMid.y) * uLens.y); vec3 c;
  float t = (-0.38 - uCam.z) / d.z; vec3 p = uCam + d * t; p.z = 0.0; vec2 w = p.xy - vec2(0.02, 0.43); float e = pane(w), s = uSoft + 0.0008;
  float h = p.y; c = vec3(0.60, 0.59, 0.57) * (0.55 + 0.30 * smoothstep(-0.2, 0.9, h)); c *= 1.0 - 0.10 * smoothstep(0.004 + s, 0.0, abs(h - 0.045)); c += vec3(0.32, 0.38, 0.46) * exp(-max(e, 0.0) * 14.0) * 0.55;
  c *= 1.0 - 0.45 * smoothstep(s, -s, h - 0.03) * 0.5; float ring = smoothstep(0.026 + s, 0.018 - s, e); c = mix(c, vec3(0.70, 0.69, 0.67) * (0.72 + 0.5 * smoothstep(0.16, -0.16, w.y)), ring * 0.8);
  float slot = smoothstep(0.004 + s, -0.001 - s, e); c = mix(c, vec3(0.20, 0.21, 0.23), slot); float open = smoothstep(-0.006 + s, -0.010 - s, e); c = mix(c, uDim > 0.0 ? mix(vec3(0.62, 0.72, 0.84), outside(d), uDim) * 1.15 : vec3(0.71, 0.83, 0.97), open);
  vec3 near = (airColor(uAir) * 0.24 + 0.10) * (0.82 + 0.30 * smoothstep(1.3, 0.0, length(q - uMid))) * 0.86 + c * 0.14; o = vec4(tone(mix(near, c, uDim)), 1.0);      // close by, the wall is out of focus and takes the color of the air in front of it
}`;

// ---- plastic, steel and cloth
export const SOLID_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN;
uniform mat4 uVP, uM; uniform float uFlip; out vec3 vP, vN, vL, vT;
void main() { vec3 p = vec3(aP.xy, aP.z * uFlip), n = vec3(aN.xy, aN.z * uFlip); vL = p; vT = n; vec4 w = uM * vec4(p, 1.0); vP = w.xyz; vN = mat3(uM) * n; gl_Position = uVP * w; }`;
export const SOLID_FS = `#version 300 es
${COMMON}
in vec3 vP, vN, vL, vT; out vec4 o; uniform vec3 uCam, uBase, uFoot; uniform float uAlpha, uRough, uMetal, uKind, uCut, uGlow; uniform sampler2D uWet;
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vP); bool cap = uCut > 0.0 && vT.z > 0.999 && abs(vL.z) < 1e-5; if (dot(N, V) < 0.0) N = -N; vec3 base = uBase; float rough = uRough, metal = uMetal;
  float lift = 1.0;
  if (uKind > 0.5 && uKind < 1.5) {      // the tray: a shadow under the bottle, and the water that has landed
    if (N.y > 0.9) { vec2 u = vP.xz; float s; if (uFoot.z > 0.5) { vec2 a = abs(u - vec2(uFoot.x, 0.0)) - vec2(0.13, 0.03); s = length(max(a, 0.0)); lift = mix(0.30, 1.0, smoothstep(0.0, 0.05, s)); } else { s = length(u - uFoot.xy); lift = mix(0.28, 1.0, smoothstep(0.030, 0.085, s)); }
      vec4 w = texture(uWet, vec2((u.x + 0.25) / 0.48, (u.y + 0.17) / 0.34)); float wet = smoothstep(0.10, 0.22, w.r); if (wet > 0.0) { vec2 g = vec2(texture(uWet, vec2((u.x + 0.2507) / 0.48, (u.y + 0.17) / 0.34)).r - w.r, texture(uWet, vec2((u.x + 0.25) / 0.48, (u.y + 0.1707) / 0.34)).r - w.r); N = normalize(vec3(-g.x * 1.6, 1.0, -g.y * 1.6)); base = mix(base, base * vec3(0.62, 0.75, 0.84), wet); rough = mix(rough, 0.06, wet); } } }
  if (uKind > 1.5 && uKind < 2.5) base *= 0.92 + 0.16 * noise(vL.zy * 900.0);      // cloth
  if (uKind > 2.5 && (cap || dot(vT.xz, vL.xz) < -0.0001)) { base = vec3(0.34, 0.35, 0.37); metal = 0.6; }      // the paint is on the outside of the steel only
  float nl = max(dot(N, KEY), 0.0), wrap = 0.5 + 0.5 * dot(N, KEY), sky = 0.5 + 0.5 * N.y; float nv = max(dot(N, V), 0.0), F = 0.04 + 0.96 * pow(1.0 - nv, 5.0); vec3 R = reflect(-V, N), H = normalize(KEY + V);
  float a = max(rough * rough, 0.02), k = max(dot(N, H), 0.0), D = a * a / pow(k * k * (a * a - 1.0) + 1.0, 2.0) / 3.1416;
  vec3 dif = base * (nl * vec3(0.95, 0.92, 0.86) + (0.20 + 0.30 * wrap) * vec3(0.55, 0.60, 0.70) + 0.20 * sky), spec = vec3(min(D * 0.10 * nl, 3.0));
  float in0 = uCut > 0.0 ? mix(1.0, 0.62, smoothstep(0.0, 0.028, -vL.z)) : 1.0;      // deeper behind the cut is darker
  vec3 c = dif * (1.0 - metal) * lift * in0 + spec * (1.0 - metal) + room(R) * mix(F * (1.0 - rough) * 0.9, 1.0, metal) * mix(vec3(1.0), base, metal) * lift * mix(1.0, in0, 0.6);
  if (cap) c = base * (metal > 0.5 ? 0.62 : 0.80) + 0.02;
  c *= uKind > 0.5 && uKind < 2.5 ? mix(uKind < 1.5 ? 0.62 : 0.45, 1.0, uDim) : 1.0; o = vec4(tone(c) + uGlow * vec3(0.16, 0.15, 0.10), uAlpha);
}`;

// ---- the hollow of the bottle, seen through the cut: the water, the air, the steel behind them and the straw. One ray a pixel walks back from the cut.
export const HOLLOW_FS = `#version 300 es
${COMMON}
in vec3 vP, vN, vL, vT; out vec4 o; uniform vec3 uCam; uniform mat4 uM; uniform sampler3D uField; uniform vec4 uBox; uniform vec3 uCells; uniform float uWide, uIn, uTip, uBub, uColumn, uShift, uBlur, uMirror; uniform vec4 uChan;
const float mm = 0.001;
float box2(float r, float y, float R, float a, float b, float c) { vec2 w = vec2(r - (R - c), abs(y - (a + b) * 0.5) - ((b - a) * 0.5 - c)); return length(max(w, 0.0)) + min(max(w.x, w.y), 0.0) - c; }
float hole(vec3 p) { return max(length(p.xz - vec2(8.0 * mm, 0.0)) - 12.0 * mm, p.x - 15.5 * mm); }
float hollow(vec3 p) { float r = length(p.xz), a = min(box2(r, p.y, 33.4 * mm, 0.0, 194.0 * mm, 6.0 * mm), box2(r, p.y, 29.6 * mm, 150.0 * mm, 230.0 * mm, 7.0 * mm)); if (uWide > 0.5) a = min(a, max(hole(p), 222.0 * mm - p.y)); else a = min(a, max(length(p.xz - vec2(6.0 * mm, 0.0)) - 1.5 * mm, 222.0 * mm - p.y)); return a; }
float water(vec3 p) { vec3 u = vec3(p.x - uBox.x, abs(p.z), p.y - uBox.y) / uBox.z / uCells.xzy; return texture(uField, u).r * 1.2 - 0.6; }
vec3 slope(vec3 p) { float e = 1.7 * mm; return normalize(vec3(water(p + vec3(e, 0, 0)) - water(p - vec3(e, 0, 0)), water(p + vec3(0, e, 0)) - water(p - vec3(0, e, 0)), water(p + vec3(0, 0, e)) - water(p - vec3(0, 0, e))) + 1e-6); }
const vec3 THICK = vec3(40.0, 12.0, 4.5);
vec3 wallColor(vec3 p, vec3 N, vec3 d) { vec3 base = p.y > 212.5 * mm ? vec3(0.62, 0.64, 0.66) : vec3(0.52, 0.54, 0.56) * (0.92 + 0.10 * noise(vec2(p.y * 5200.0, atan(p.z, p.x) * 3.0))); float g = 0.5 + 0.5 * dot(N, KEY); return base * (0.24 + 0.42 * g) + room(reflect(d, N)) * 0.16; }
vec3 tube(vec3 p, vec3 N, vec3 d) { return vec3(0.52, 0.66, 0.16) * (0.35 + 0.55 * (0.5 + 0.5 * dot(N, KEY))) + room(reflect(d, N)) * 0.05; }
void main() {
  vec3 cam = (inverse(uM) * vec4(uCam, 1.0)).xyz, P = vL, d = normalize(P - cam); vec3 col = vec3(0.0), thru = vec3(1.0); float px = length(fwidth(P.xy));
  float sx = P.x - 20.0 * mm; bool bore = abs(sx) < 3.6 * mm && P.y > 6.0 * mm;
  if (bore) {      // inside the straw, or in the slot over it: a column of water, or air
    float r = P.y > 238.0 * mm ? 7.5 * mm : 3.6 * mm, half1 = P.y > 238.0 * mm ? 7.5 * mm : sqrt(max(r * r - sx * sx, 0.0)); vec3 N = P.y > 238.0 * mm ? vec3(0.0, 0.0, 1.0) : normalize(vec3(-sx, 0.0, half1)); vec3 back = P.y > 232.5 * mm ? wallColor(P, N, d) : tube(P, N, d);
    float top = 6.0 * mm + uColumn, wet = smoothstep(-px, px, top - P.y); float g = uBlur > 9.0 * mm ? 0.5 : noise(vec2(sx * 900.0, (P.y - uShift) * 260.0)); vec3 w = back * 0.55 * exp(-THICK * (half1 + 10.0 * mm) * 1.6) + vec3(0.02, 0.25, 0.46) * (0.55 + 0.5 * mix(0.5, g, clamp(1.0 - uBlur / (6.0 * mm), 0.0, 1.0)));
    vec3 a = back * 0.55 + airColor(uTip) * 0.16; col = mix(a, w, wet); col += 0.35 * smoothstep(2.0 * px, 0.0, abs(P.y - top)) * step(P.y, 0.2499) * step(8.0 * mm, uColumn); o = vec4(tone(col), 1.0); return;
  }
  float ds = 1.25 * mm, f0 = water(P), f = f0; bool wet = f < 0.0; float lim = 34.0; int bends = 0; vec3 p = P + d * 1e-5, last = p; bool hit = false; float gas = 0.0;
  for (int i = 0; i < 64; i++) {
    float h = hollow(p); if (h > 0.2 * mm) { vec3 far = p, near = last; for (int j = 0; j < 5; j++) { vec3 m = (far + near) * 0.5; if (hollow(m) > 0.2 * mm) far = m; else near = m; } p = far; vec3 q = p; float e = 0.6 * mm; vec3 N = -normalize(vec3(hollow(q + vec3(e, 0, 0)) - hollow(q - vec3(e, 0, 0)), hollow(q + vec3(0, e, 0)) - hollow(q - vec3(0, e, 0)), hollow(q + vec3(0, 0, e)) - hollow(q - vec3(0, 0, e))) + 1e-7); col += thru * wallColor(p, N, d); hit = true; break; }
    if (length(p.xz - vec2(20.0 * mm, 0.0)) < 4.5 * mm && p.y > 6.0 * mm && p.y < 231.0 * mm) { col += thru * tube(p, normalize(vec3(p.x - 20.0 * mm, 0.0, p.z)), d); hit = true; break; }
    if (p.z > 0.0004) { col += thru * room(d) * 0.18; hit = true; break; }
    float s = clamp(-h * 0.9, 0.5 * mm, ds); vec3 n = p + d * s; float g = water(n);
    if (wet) { thru *= exp(-THICK * s); col += thru * vec3(0.010, 0.075, 0.13) * s * 60.0; } else gas += s;
    if (bends < 4 && (g < 0.0) != wet) {      // through the water's surface: some light turns back, the rest bends
      float m = f / (f - g); n = p + d * s * clamp(m, 0.0, 1.0); vec3 N = slope(n); if (dot(N, d) > 0.0) N = -N; float eta = wet ? 1.333 : 0.75, c1 = -dot(N, d), k = 1.0 - eta * eta * (1.0 - c1 * c1);
      if (k < 0.0) { d = reflect(d, N); col += thru * 0.03; n += d * 0.3 * mm; }
      else { float F = 0.02 + 0.98 * pow(1.0 - (wet ? sqrt(k) : c1), 5.0); vec3 R = reflect(d, N); col += thru * F * min(room(R), 0.42) * 0.8; thru *= 1.0 - F; float hl = pow(max(dot(R, KEY), 0.0), 60.0); col += thru * hl * 0.35; d = refract(d, N, eta); n += d * 0.3 * mm; wet = !wet; }
      bends++; g = water(n);
    }
    last = p; p = n; f = g;
  }
  if (!hit) col += thru * vec3(0.10, 0.12, 0.14);
  // the air's color is its pressure. In a bubble that color is the bubble's own
  float s = P.y < uChan.x ? uIn : uChan.y; float air = clamp(gas / (26.0 * mm), 0.0, 1.0); col = col * mix(1.0, 0.42, air) + airColor(s) * 0.27 * air;
  float steep = length(vec2(dFdx(f0), dFdy(f0))) / max(px, 1e-7) * uBox.z, line = smoothstep(1.6 * px, 0.2 * px, abs(f0) * uBox.z / max(steep, 0.35)) * smoothstep(0.12, 0.45, steep); col = mix(col, vec3(0.75, 0.90, 1.0), 0.55 * line * step(P.y, 0.2497));
  o = vec4(tone(col), 1.0);
}`;

// ---- marked air: soft round dots, drawn out into a streak when they are fast
export const DOT_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aA; layout(location = 1) in vec3 aB; layout(location = 2) in vec2 aS;      // where it is, where it was, and its pressure and strength
uniform mat4 uVP; uniform vec2 uPx; uniform float uR; out vec2 vQ; out float vL; flat out vec2 vS;
void main() { vec4 a = uVP * vec4(aA, 1.0), b = uVP * vec4(aB, 1.0); vec2 pa = a.xy / a.w / uPx, pb = b.xy / b.w / uPx, g = pa - pb; float l = length(g); g = l > 0.01 ? g / l : vec2(1.0, 0.0); vec2 n = vec2(-g.y, g.x), k = vec2(gl_VertexID & 1, gl_VertexID >> 1); float R = uR + 1.0; vec2 p = mix(pb - g * R, pa + g * R, k.x) + n * R * (k.y * 2.0 - 1.0);
  vQ = vec2(mix(-R, l + R, k.x), R * (k.y * 2.0 - 1.0)); vL = l; vS = aS; gl_Position = vec4(p * uPx * a.w, a.z, a.w); }`;
export const DOT_FS = `#version 300 es
${COMMON}
in vec2 vQ; in float vL; flat in vec2 vS; uniform float uR; out vec4 o;
void main() { float d = length(vec2(vQ.x - clamp(vQ.x, 0.0, vL), vQ.y)), a = clamp(uR + 0.5 - d, 0.0, 1.0) * min(vS.y * 2.0 * uR / (2.0 * uR + vL * 0.8), 0.9); vec3 c = airColor(vS.x) * 0.20; o = vec4(tone(c) * a, a); }`;

// ---- water in flight. First every drop adds its thickness to a map, then the map is lit as one skin, so that drops that touch run together
export const DROP_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aA; layout(location = 1) in vec3 aB; layout(location = 2) in float aR;
uniform mat4 uVP; uniform vec2 uPx; uniform float uK; out vec2 vQ; out float vL; flat out float vR; out float vZ;
void main() { vec4 a = uVP * vec4(aA, 1.0), b = uVP * vec4(aB, 1.0); vec2 pa = a.xy / a.w / uPx, pb = b.xy / b.w / uPx, g = pa - pb; float l = length(g); g = l > 0.01 ? g / l : vec2(1.0, 0.0); vec2 n = vec2(-g.y, g.x), k = vec2(gl_VertexID & 1, gl_VertexID >> 1); float r = max(aR * uK / a.w, 0.55), R = r * 1.9 + 0.5; vec2 p = mix(pb - g * R, pa + g * R, k.x) + n * R * (k.y * 2.0 - 1.0);
  vQ = vec2(mix(-R, l + R, k.x), R * (k.y * 2.0 - 1.0)); vL = l; vR = r; vZ = a.z / a.w * 0.5 + 0.5; gl_Position = vec4(p * uPx * a.w, a.z, a.w); }`;
export const DROP_FS = `#version 300 es
precision highp float; in vec2 vQ; in float vL; flat in float vR; in float vZ; uniform sampler2D uDepth; uniform vec2 uInv; out vec4 o;
void main() { if (vZ > texture(uDepth, gl_FragCoord.xy * uInv).r + 2e-5) discard; float d = length(vec2(vQ.x - clamp(vQ.x, 0.0, vL), vQ.y)) / vR, k = max(0.0, 1.0 - d * d / 3.4); k = k * k * k; float thin = 2.0 * vR / (2.0 * vR + 0.85 * vL); o = vec4(k * thin, k * thin * min(vR, 40.0) / 40.0, 0.0, k * thin); }`;
export const SKIN_FS = `#version 300 es
${COMMON}
in vec2 q; out vec4 o; uniform sampler2D uScene, uDrops; uniform vec2 uInv; uniform float uWell;
void main() {
  vec2 u = q * 0.5 + 0.5; vec4 h = texture(uDrops, u); vec3 c = texture(uScene, u).rgb; float t = 0.30, a = smoothstep(t * 0.55, t * 1.25, h.r);
  if (a > 0.0) {
    vec2 e = uInv * 1.0; float hx = texture(uDrops, u + vec2(e.x, 0.0)).r - texture(uDrops, u - vec2(e.x, 0.0)).r, hy = texture(uDrops, u + vec2(0.0, e.y)).r - texture(uDrops, u - vec2(0.0, e.y)).r; float m = min(h.r, 1.2), r = clamp(h.g / max(h.r, 1e-3) * 40.0, 0.6, 40.0);
    vec2 g = -vec2(hx, hy) * r * 0.55 / (0.35 + m); vec3 N = normalize(vec3(g, 1.0)); vec3 seen = texture(uScene, u - N.xy * uInv * r * 0.8).rgb, R = reflect(vec3(0.0, 0.0, -1.0), N); float F = 0.03 + 0.97 * pow(1.0 - N.z, 4.0);
    vec3 w = seen * vec3(0.30, 0.46, 0.46) + vec3(0.06, 0.38, 0.44) * (0.70 + 0.40 * N.y) + tone(room(R) * (F * 0.9 + 0.06)) * 0.9 + pow(max(dot(R, KEY), 0.0), 24.0) * 0.8; c = mix(c, w, a * 0.94);
  }
  o = vec4(c, 1.0);
}`;
export const WET_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 aA; out vec2 vQ; void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vQ = k; vec2 p = aA.xy + k * aA.z * 1.6; gl_Position = vec4((p.x + 0.25) / 0.24 - 1.0, (p.y + 0.17) / 0.17 - 1.0, 0.0, 1.0); }`;
export const WET_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; void main() { float k = max(0.0, 1.0 - dot(vQ, vQ)); o = vec4(0.45 * k * k); }`;
