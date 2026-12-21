// The page's shaders. The park, the tree and its leaves are lit in linear light: the model gives the share of each color that a
// surface sends back (and a leaf lets through) and how much light arrives, and the last step turns the result into display values.
// The colors of cells and molecules arrive as display values, already worked out by the model, and are only shaded. Nothing here fades with the zoom: a thing is drawn at its true size
// and is seen or not according to how big that is on screen.

const HEAD = `#version 300 es
precision highp float; precision highp int;
`;
const LIGHT = `
uniform vec3 uSun;                 // direction to the Sun, in the camera's frame
uniform float uDirect;             // how much of the light comes straight from the Sun: 1 while it is well up, 0 once it has set and only the sky lights the scene
`;

// Daylight on the park. In the vertex shader vSun is the place as the Sun sees it, across its picture of the tree and into it.
const DAY_VS = `
uniform mat4 uSunM; out vec3 vSun;
`;
const DAY = `
in vec3 vSun;
uniform vec3 uUp;                  // straight up, in the camera's frame
uniform vec3 uBeam, uSkyE, uGndE;  // the light on a face square to the Sun, on a level face under the open sky, and on a face turned down over the lawn
uniform highp sampler2DShadow uSunMap;    // how far each line of sunlight gets before it meets a leaf or a limb
float sunlit() {                   // the share of the Sun's light that gets here past the leaves and limbs in front
  vec3 q = vSun * 0.5 + 0.5; if (any(lessThan(q, vec3(0.002))) || any(greaterThan(q, vec3(0.998)))) return 1.0;
  const float t = 0.7 / 2048.0; q.z -= 0.0007;
  return 0.25 * (texture(uSunMap, q + vec3(-t, -0.4 * t, 0.0)) + texture(uSunMap, q + vec3(0.4 * t, -t, 0.0)) + texture(uSunMap, q + vec3(t, 0.4 * t, 0.0)) + texture(uSunMap, q + vec3(-0.4 * t, t, 0.0)));
}
vec3 around(vec3 n) { return mix(uGndE, uSkyE, 0.5 + 0.5 * dot(n, uUp)); }     // the even light of the sky above and the lawn below on a face
`;
const SHOW = `
vec3 linear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 show(vec3 c) {                // light to display values. What is nearly brighter than a screen can show is eased down as a whole, so its hue is kept
  float m = max(c.r, max(c.g, c.b)); if (m > 0.35) c *= (0.35 + 0.65 * (1.0 - exp(-(m - 0.35) / 0.65))) / m;
  c = max(c, 0.0); return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;
const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
`;

// ---- the sky ---------------------------------------------------------------------------------------
export const SKY_VS = HEAD + `
layout(location=0) in vec3 aPos;
uniform mat3 uRay;                 // turns a screen position into a direction in the world
out vec3 vDir;
void main() { vDir = uRay * vec3(aPos.xy, 1.0); gl_Position = vec4(aPos.xy, 0.9999, 1.0); }`;
export const SKY_FS = HEAD + SHOW + NOISE + `
in vec3 vDir; out vec4 o;
uniform vec3 uSunW; uniform float uDay, uLit;      // the sky's daylight: 0 at the end of twilight, 1 by day; and the sunlight's strength
uniform vec3 uBeam, uSkyE; uniform float uPx;      // the light on the hills, and how far apart two pixels look, in radians
vec3 day(float y) { return mix(vec3(0.5,0.69,0.9), vec3(0.075,0.25,0.6), smoothstep(0.0, 0.55, y)); }
vec3 sky(float y) {
  vec3 c = mix(vec3(0.886,0.635,0.455), vec3(0.655,0.412,0.478), smoothstep(0.0, 0.05, y));
  c = mix(c, vec3(0.353,0.29,0.463), smoothstep(0.03, 0.12, y));
  c = mix(c, vec3(0.141,0.188,0.38), smoothstep(0.08, 0.26, y));
  c = mix(c, vec3(0.055,0.094,0.22), smoothstep(0.2, 0.5, y));
  return mix(c, vec3(0.024,0.035,0.086), smoothstep(0.4, 0.95, y));
}
float fbm(vec2 p) { float a = 0.0, k = 0.5; for (int i = 0; i < 4; i++) { a += k * noise(p); p = p * 2.13 + 17.3; k *= 0.5; } return a / 0.9375; }
// One wooded ridge, far enough off that walking round the tree does not shift it: its trees stand in rows up the slope, each a rounded crown that
// hides part of the row behind. az, el: where the eye looks (bearing and height, radians); foot, top: the lowest and highest the ridge reaches;
// away, crown: its distance and the width of a crown (metres). Returns its light, and how much of this pixel it fills.
vec4 ridge(float az, float el, float seed, float foot, float top, float away, float crown, vec3 haze) {
  float k = away / crown, px = uPx * k; vec2 q = vec2(az, el - foot) * k;          // measured in crowns
  if (el > top + 1.2 / k || el < foot - 0.02) return vec4(0.0);
  vec3 toSun = vec3(dot(uSunW.xz, vec2(cos(az), sin(az))), uSunW.y, -dot(uSunW.xz, vec2(sin(az), -cos(az))));      // across the view, up, toward the eye
  vec3 sum = vec3(0.0); float full = 0.0, row0 = floor((q.y - 1.0) / 0.42);
  for (int j = 0; j < 5; j++) {                          // from the front row to the back
    float row = row0 + float(j), sh = hash(vec2(row, seed)); if (row < 0.0) continue;
    float at = floor(q.x + sh);
    for (int i = -1; i <= 1; i++) {
      vec2 id = vec2(at + float(i), row + seed * 31.0); float a = hash(id), b = hash(id + 5.1), c = hash(id + 9.7);
      vec2 mid = vec2(at + float(i) + 0.5 - sh + 0.5 * (a - 0.5), row * 0.42 + 0.36 + 0.3 * (b - 0.5)); float h = (top - foot) * k * (0.22 + 0.78 * fbm(vec2(mid.x / k * 3.1 + seed, seed)));
      if (mid.y > h) continue;                             // beyond the ridge line
      float rad = 0.42 + 0.5 * c; vec2 e = (q - mid) / rad * vec2(1.0, 0.86); float rag = 0.16 * (noise(q * 5.0 + seed) - 0.5) + 0.12 * (noise(q * 13.0) - 0.5) * clamp(1.5 - 13.0 * px, 0.0, 1.0);
      float r = length(e) + rag, in_ = clamp((1.0 - r) * rad / px + 0.5, 0.0, 1.0) * (1.0 - full); if (in_ <= 0.0) continue;
      float tuft = (noise(q * 7.0 + a * 40.0) - 0.5) * clamp(1.5 - 7.0 * px, 0.0, 1.0) + 0.8 * (noise(q * 19.0 + b * 40.0) - 0.5) * clamp(1.5 - 19.0 * px, 0.0, 1.0);
      vec3 n = normalize(vec3(e.x, e.y + 0.25, sqrt(max(1.0 - min(r * r, 1.0), 0.0)) + 0.15) + tuft * vec3(0.9, 0.9, 0.0));
      vec3 leaf = mix(vec3(0.026, 0.050, 0.018), vec3(0.062, 0.092, 0.024), c) * (1.0 + 0.9 * tuft);
      float low = smoothstep(-1.0, 0.5, e.y);                // little light gets down between two crowns
      sum += in_ * leaf * (uBeam * max(dot(n, toSun), 0.0) * mix(0.15, 1.0, low) + uSkyE * (0.55 + 0.45 * n.y) * mix(0.25, 1.0, low)); full += in_;
    }
    if (full > 0.995) break;
  }
  if (q.y < 0.5 && full < 1.0) { sum += (1.0 - full) * vec3(0.016, 0.022, 0.010) * uSkyE; full = 1.0; }         // the shade under the front row
  return vec4(mix(haze, sum / max(full, 1e-3), exp(-3.912 * away / 20000.0)), full);        // the air between: 20 km visibility (Koschmieder: extinction 3.912 / visibility)
}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = mix(sky(max(d.y, 0.0)), day(max(d.y, 0.0)), uDay);
  float s = max(dot(d, uSunW), 0.0);
  c += mix(vec3(1.0,0.72,0.45), vec3(1.0,0.95,0.86), uLit) * (0.5 * pow(s, 40.0) + 0.22 * pow(s, 6.0));
  c += (1.0 - uLit) * uDay * vec3(0.55,0.32,0.12) * pow(s, 3.0) * exp(-max(d.y, 0.0) / 0.12);      // a low Sun yellows the sky near it
  c = min(c, 1.0);
  if (d.y < 0.075 && d.y > -0.05) {
    float el = asin(d.y), az = atan(d.x, -d.z);                                 // the seam of the bearing lies behind the viewer
    vec3 haze = linear(min(mix(sky(0.02), day(0.02), uDay) + mix(vec3(1.0,0.72,0.45), vec3(1.0,0.95,0.86), uLit) * 0.2 * pow(s, 6.0), 1.0));
    vec3 l = linear(c); vec4 r = ridge(az, el, 8.7, -0.012, 0.034, 260.0, 8.0, haze); float left = 1.0 - r.a; vec3 sum = r.rgb * r.a;      // the trees round the park, then a hill, then the hills beyond
    if (left > 0.004) { r = ridge(az, el, 4.0, -0.004, 0.044, 2200.0, 15.0, haze); sum += left * r.a * r.rgb; left *= 1.0 - r.a; }
    if (left > 0.004) { r = ridge(az, el, 1.3, 0.0, 0.062, 7000.0, 36.0, haze); sum += left * r.a * r.rgb; left *= 1.0 - r.a; }
    c = show(sum + left * l);
  }
  o = vec4(c, 1.0);
}`;

// ---- the lawn --------------------------------------------------------------------------------------
export const LAND_VS = HEAD + DAY_VS + `
layout(location=0) in vec3 aPos;
uniform mat4 uMV, uP; uniform float uSize;
out vec3 vW; out vec3 vV;
void main() { vec3 w = vec3(aPos.x * uSize, 0.0, aPos.y * uSize); vW = w; vSun = (uSunM * vec4(w, 1.0)).xyz; vec4 v = uMV * vec4(w, 1.0); vV = v.xyz; gl_Position = uP * v; }`;
export const LAND_FS = HEAD + SHOW + NOISE + `
in vec3 vW; in vec3 vV; in vec3 vSun; out vec4 o;
uniform vec3 uBeam, uSkyE, uHaze, uUp;    // the light that reaches a face square to the Sun and a level face from the sky, the color of the far air, and straight up in the camera's frame
uniform float uSin, uCover, uFocus;  // the sine of the Sun's height; how much leaf the crown holds against the full crown; how far off the eye is looking (metres)
uniform sampler2D uCast; uniform vec4 uPen;     // what the Sun sees of the tree in four bands of height, and how far the Sun's disc blurs the shadow of each on the lawn, in texels
float sunlit() {
  vec2 q = vSun.xy * 0.5 + 0.5; if (any(lessThan(q, vec2(0.01))) || any(greaterThan(q, vec2(0.99)))) return 1.0;
  float px = max(length(dFdx(q)), length(dFdy(q))) * 1024.0, s = 1.0;
  for (int k = 0; k < 4; k++) {      // the part of the Sun's disc that this band leaves in sight
    float lod = log2(max(max(uPen[k] * 0.42, px * 0.7), 1.0)), d = uPen[k] * 0.34 / 1024.0;
    float c = textureLod(uCast, q, lod)[k] * 2.0 + textureLod(uCast, q + d * vec2(0.92, 0.38), lod)[k] + textureLod(uCast, q + d * vec2(-0.38, 0.92), lod)[k] + textureLod(uCast, q - d * vec2(0.92, 0.38), lod)[k] + textureLod(uCast, q + d * vec2(0.38, -0.92), lod)[k];
    s *= 1.0 - min(1.0, c / 6.0);
  }
  return s;
}
// One size of unevenness: "per" is its width in metres. It goes as it gets smaller than a pixel or than the blur of an eye that looks at something nearer.
float grain(vec2 p, float per, float blur) { return (noise(p / per + per * 91.0) - 0.5) * exp(-7.0 * blur * blur / (per * per)); }
void main() {
  vec2 p = vW.xz; float dist = length(vV), foot = length(fwidth(p)), blur = max(foot, 0.010 * max(dist / uFocus - 1.0, 0.0) * min(uFocus, 1.0) * 1.0);
  blur = max(foot, 0.010 * abs(dist - uFocus) * smoothstep(3.0, 0.5, uFocus));      // looking at a leaf in the hand, the eye has the lawn behind it out of focus
  // grass: blades stand in tufts, lit at their tips and dark between, with some dry ones; patches of the lawn are thicker or thinner
  float patchy = grain(p, 3.1, blur) + 0.7 * grain(p, 0.9, blur) + 0.5 * grain(p, 0.27, blur);
  float tuft = 1.1 * grain(p, 0.085, blur) + 0.9 * grain(p * mat2(0.8, 0.6, -0.6, 0.8), 0.034, blur);
  vec2 a = p * mat2(0.956, 0.296, -0.296, 0.956), b = p * mat2(0.35, 0.937, -0.937, 0.35); float turn = noise(p * 14.0);
  float blade = mix(grain(a * vec2(1.0, 0.22), 0.006, blur), grain(b * vec2(1.0, 0.22), 0.006, blur), smoothstep(0.35, 0.65, turn)) * 1.6 + grain(p, 0.014, blur);
  float t = clamp(0.5 + 0.42 * patchy + 0.8 * tuft + 0.7 * blade, 0.0, 1.0);
  vec3 grass = mix(vec3(0.020, 0.040, 0.012), vec3(0.085, 0.142, 0.036), t);
  float dry = smoothstep(0.30, 0.55, grain(p + 5.3, 0.021, blur) + 0.5 * grain(p, 0.4, blur)); grass = mix(grass, vec3(0.19, 0.16, 0.08), 0.6 * dry);
  float open = 1.0 - 0.34 * uCover * exp(-dot(p, p) / 7.0) - 0.25 * exp(-length(p) / 0.16);        // under the tree less of the sky is seen, and least at the foot of the trunk
  // Grass is blades that stand every way, not a flat sheet, so a low Sun still lights the sides of the blades that are seen from low down
  // (the Lommel-Seeliger law for light that is scattered once in a deep layer: sin h / (sin h + sin of the height the eye looks from)).
  float mu = max(dot(normalize(-vV), uUp), 0.02);
  vec3 c = grass * (uBeam * 0.95 * uSin / (uSin + mu) * sunlit() + uSkyE * open);
  c = mix(uHaze, c, exp(-length(p) * 3.912 / 20000.0));                                    // the air between: 20 km visibility
  o = vec4(show(c), 1.0);
}`;

// ---- leaves ---------------------------------------------------------------------------------------
// One leaf outline drawn for every leaf. The blade curves down away from its stalk.
export const LEAF_VS = HEAD + DAY_VS + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aLobe;      // aLobe.x: which lobe the point belongs to
layout(location=2) in vec3 iPos; layout(location=3) in vec4 iQuat; layout(location=4) in vec4 iBack; layout(location=5) in vec4 iThrough;      // the light that comes back from the leaf, and its size; the light that goes through it, and how open to the sky it hangs
uniform mat4 uMV, uP; uniform float uDroop; uniform bool uFromSun;
uniform float uLobeA[7]; uniform vec3 uFold;      // each lobe's angle; and how far the leaf is still folded as it was in the bud (0 to 1), how far each half lobe is turned down at most, how much more it hangs
uniform vec3 uSlide, uThick;      // a part of the cut leaf moved off; and the leaf's thickness, for the face of the cut
out vec2 vUV; out vec3 vN; out vec3 vV; out vec3 vBack; out vec4 vThrough; out float vH;
vec3 rot(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
// A point of the blade, folded as bladeAt() in tree.js folds it: each lobe creased along its middle vein, the lobes drawn together like a fan.
vec3 blade(vec2 p, float A) {
  float ph = abs(A) < 1e-4 ? 0.0 : uFold.x * uFold.y, A2 = A * atan(0.36397 * cos(ph)) / 0.349066, t = p.x * cos(A) + p.y * sin(A), s = p.y * cos(A) - p.x * sin(A), w = s * cos(ph);
  return vec3(t * cos(A2) - w * sin(A2), t * sin(A2) + w * cos(A2), abs(s) * sin(ph) - uDroop * (1.0 + uFold.z * uFold.x) * dot(p, p));
}
void main() {
  float A = uLobeA[int(aLobe.x + 0.5)]; vec3 b0 = blade(aPos.xy, A);
  vec3 l = b0 - aPos.z * uThick + uSlide; vH = aPos.z;
  vec4 w = vec4(iPos + rot(iQuat, l * iBack.a), 1.0), v = uMV * w; vSun = (uSunM * w).xyz; vBack = iBack.rgb; vThrough = iThrough;
  if (uFromSun) { gl_Position = vec4(vSun, 1.0); vN = vV = vec3(0.0); vUV = vec2(0.0, w.y); return; }
  vec3 nb = uFold.x > 0.0 ? cross(blade(aPos.xy + vec2(1e-3, 0.0), A) - b0, blade(aPos.xy + vec2(0.0, 1e-3), A) - b0) : vec3(2.0 * uDroop * aPos.xy, 1.0);
  vN = mat3(uMV) * rot(iQuat, nb);
  vUV = aPos.xy; vV = v.xyz; gl_Position = uP * v;
}`;
export const LEAF_FS = HEAD + LIGHT + SHOW + DAY + `
in vec2 vUV; in vec3 vN; in vec3 vV; in vec3 vBack; in vec4 vThrough; in float vH; out vec4 o;
uniform int uDetail;                 // 1 for the leaf we follow, 2 for the face of the cut through it
uniform vec3 uBack[3], uThrough[3];   // that leaf's light, back and through, a few days earlier (0), a few days later (1), and in its veins (2)
uniform vec2 uCutO, uCutX; uniform int uKeep; uniform sampler2D uFace;   // the cut across it: a point on the cut line and the way the line runs; and which side of it is being drawn (0: the leaf is whole)
uniform float uMic, uCells, uFaceHalf;   // a micrometre in leaf lengths; how far along the cut the cells are built one by one; the colours of the tall and the loose cells
uniform vec2 uLobe[7];               // each lobe's direction and length
uniform float uVeinW, uSideW, uNetW, uNetCell;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
// A net of fields, each "cell" across: how far this point is from the nearest line between two fields, and a number of the field's own
vec3 net(vec2 uv, float cell) {
  vec2 g = uv / cell; g += 0.22 * (vec2(noise(g * 1.9), noise(g * 1.9 + 31.7)) - 0.5);          // real veins wander: the lines between fields are not ruled straight
  vec2 id = floor(g), own = id; float d1 = 9.0, d2 = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = id + vec2(i, j); float dd = length(k + vec2(hash(k), hash(k + 7.3)) - g); if (dd < d1) { d2 = d1; d1 = dd; own = k; } else if (dd < d2) d2 = dd; }
  return vec3((d2 - d1) * 0.5 * cell, hash(own + 3.7), 0.0);
}
// how much of a pixel a line of width w covers, at distance d from its middle
float cover(float d, float w) { float px = max(fwidth(d), 1e-9); return clamp((0.5 * w - d) / px + 0.5, 0.0, 1.0) * min(1.0, w / px); }
void main() {
  vec2 hd = vUV - uCutO; float hx = dot(hd, uCutX), hy = dot(hd, vec2(-uCutX.y, uCutX.x));
  if (uDetail == 1 && uKeep != 0 && hy * float(uKeep) < 0.0) discard;
  if (uDetail == 2) {                                // the face of the cut beyond the cells that are built: a picture of those same cells, taken square on and laid end to end
    float xs = hx / uMic; if (abs(xs) < uCells) discard;
    o = texture(uFace, vec2(xs / (2.0 * uFaceHalf) + 0.5, 1.0 - vH), -1.0); if (o.a < 0.02) discard; return;     // clear where the cells are clear: what is behind the leaf shows through its skin
  }
  vec3 v = normalize(-vV), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;     // the side that faces the eye, whichever way round a triangle was drawn (at the teeth some fold back on themselves)
  vec3 R = vBack, T = vThrough.rgb;                 // of the light that falls on one side, how much comes back from it and how much comes out of the other
  #define TOWARD(k, a) { float q = a; R = mix(R, uBack[k], q); T = mix(T, uThrough[k], q); }
  if (uDetail == 1) { float t = clamp((length(vUV - vec2(0.1, 0.0)) - 0.05) / 0.8, 0.0, 1.0); if (t < 0.5) TOWARD(0, 1.0 - t * 2.0) else TOWARD(1, t * 2.0 - 1.0) }
  // the veins, at their true width
  float main = 0.0, side = 0.0, near_ = 9.0;
  for (int i = 0; i < 7; i++) {
    vec2 d = uLobe[i]; float L = length(d); d /= L;
    float t = dot(vUV, d), s = vUV.x * d.y - vUV.y * d.x;
    if (t > 0.0 && t < 0.97 * L) main = max(main, cover(abs(s), uVeinW * (1.0 - 0.6 * t / L)));
    if (uDetail == 1 && t > 0.0 && abs(s) < near_) {       // a lobe's side veins leave its middle vein at about 50 degrees, bend toward the tip, and stop where the next lobe's begin
      near_ = abs(s); side = 0.0;
      float n9 = floor(9.0 * L + 0.5), gap = 0.74 * L / (n9 + 1.0), b = abs(s) / L, half_ = s > 0.0 ? 0.5 : 0.0, q = (t - 0.12 * L) - abs(s) * (0.62 + 2.6 * b) + half_ * gap, k = floor(q / gap + 0.5);
      if (k >= 1.0 && k <= n9 && b < 0.15) side = cover(abs(q - k * gap) * 0.8, uSideW * (1.0 - 4.5 * b));
    }
  }
  float relief = 0.0;
  if (uDetail == 1) {
    // What a leaf's upper side shows from close by. Veins branch into finer and finer veins that close into a net of small fields;
    // the blade is puckered between them, and no two fields are quite the same shade. Finest of all, the skin's own cells.
    vec3 big = net(vUV, uNetCell * 4.0), small = net(vUV, uNetCell), skin = net(vUV, uNetCell / 22.0);
    float px = length(fwidth(vUV)), v3 = cover(big.x, uNetW * 3.2), v4 = cover(small.x, uNetW), v5 = cover(skin.x, uNetW * 0.12);
    float blotch = noise(vUV / (uNetCell * 9.0)) - 0.5, fine = noise(vUV / (uNetCell * 0.35)) - 0.5;
    if (blotch > 0.0) TOWARD(1, min(1.0, blotch * 1.3)) else TOWARD(0, min(1.0, -blotch * 1.3))     // the pigments are not spread evenly: patches run a few days ahead or behind
    float k = 1.0 + 0.26 * (small.y - 0.5) + 0.17 * (big.y - 0.5) + 0.16 * fine + 0.11 * (skin.y - 0.5) * clamp(uNetCell / 22.0 / px - 0.5, 0.0, 1.0);
    k *= 1.0 - 0.16 * v5; R *= k; T *= k;
    TOWARD(2, 0.4 * v4) TOWARD(2, 0.55 * v3) TOWARD(2, 0.6 * side)
    // relief: the veins lie in grooves and the fields between them bulge, so each catches the light on one side
    float h = 0.8 * smoothstep(0.0, uNetCell * 0.42, small.x) + 0.5 * smoothstep(0.0, uNetCell * 1.1, big.x);
    vec2 lit = normalize(uSun.xy + vec2(1e-4, 0.0));
    relief = dot(vec2(dFdx(h), dFdy(h)), lit) / max(px, 1e-9) * uMic * 20.0 * clamp(uNetW * 2.0 / px, 0.0, 1.0);
    TOWARD(2, 0.75 * main)
  } else { R *= 1.0 + 0.55 * main; T *= 1.0 - 0.3 * main; }           // a vein holds little pigment and is thick: paler from the lit side, darker against the light
  float ndl = dot(n, uSun), sun = sunlit(), open = vThrough.a, rough = 1.0 + clamp(relief, -0.4, 0.45);
  // the lit side sends light back; seen from the other side, the light that comes through makes the leaf glow
  vec3 back = uBeam * max(ndl, 0.0) * sun * rough + around(n) * open, through = uBeam * max(-ndl, 0.0) * sun * rough + around(-n) * open;
  vec3 col = R * back + T * through + (R + T) * (R + T) / (1.0 - 0.65 * (R + T)) * (1.0 - open) * 0.45 * uBeam;      // and the leaves round it pass on some of the light that they stop
  float ndv = max(dot(n, v), 0.0), fresnel = 0.04 + 0.5 * pow(1.0 - ndv, 5.0); vec3 hv = normalize(uSun + v);
  col += uBeam * sun * step(0.0, ndl) * 0.045 * pow(max(dot(n, hv), 0.0), 40.0) + around(reflect(-v, n)) * open * (fresnel - 0.04) * 0.5;      // a leaf's waxy coat has a dull shine
  col = show(col);
  if (uDetail == 1) { float w = fwidth(hy); col = mix(col, vec3(1.0), 0.85 * (1.0 - smoothstep(1.0, 2.2, abs(hy) / max(w, 1e-9))) * (1.0 - smoothstep(0.004, 0.012, w))); }   // the line the leaf is cut along, marked in white from the Leaf scale on
  o = vec4(col, 1.0);
}`;

// ---- the wood: trunk, limbs and twigs --------------------------------------------------------------
export const WOOD_VS = HEAD + DAY_VS + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec4 aBark;      // aBark: distance along the limb, bearing round it, its radius (metres), and how much foliage lies between here and the sky
uniform mat4 uMV, uP; uniform bool uFromSun; uniform float uWide;       // uWide: the least half-width drawn in the Sun's picture of the tree
out vec3 vN; out vec3 vV; out vec4 vBark; out vec3 vW; out vec2 vUV;
void main() {
  vec4 w = vec4(aPos, 1.0); float thin = max(uWide - aBark.z, 0.0); if (uFromSun) w.xyz += aNor * thin;     // a twig thinner than a texel is drawn a texel wide and as much lighter
  vec4 v = uMV * w; vSun = (uSunM * w).xyz; vN = mat3(uMV) * aNor; vV = v.xyz; vBark = aBark; vW = aPos; vUV = vec2(uFromSun ? aBark.z / (aBark.z + thin) : 1.0, aPos.y);
  gl_Position = uFromSun ? vec4(vSun, 1.0) : uP * v;
}`;
export const WOOD_FS = HEAD + LIGHT + SHOW + DAY + `
in vec3 vN; in vec3 vV; in vec4 vBark; in vec3 vW; out vec4 o;
uniform float uCover;                // how much leaf the crown holds against the full crown
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main() {
  vec3 n = normalize(vN), v = normalize(-vV); float r = vBark.z, px = length(fwidth(vV));
  // bark: smooth and gray-brown, with pale streaks that run along the limb and shallow furrows on the old wood; this year's twigs are thin and dark red
  vec3 q = vec3(r * cos(vBark.y), r * sin(vBark.y), 0.0); float old = smoothstep(0.012, 0.05, r);
  #define STREAK(per, long_) (noise3(vec3(q.xy / per, vBark.x / (per * long_))) - 0.5) * clamp(1.4 - px / per * 1.6, 0.0, 1.0)
  float s1 = STREAK(0.016, 9.0), s2 = STREAK(0.006, 12.0), s3 = STREAK(0.0022, 7.0), blot = (noise3(vec3(q.xy, vBark.x) / 0.07) - 0.5) * clamp(1.4 - px / 0.07, 0.0, 1.0);
  float furrow = smoothstep(0.12, 0.34, -s1 - 0.6 * s2) * old;
  vec3 c = mix(vec3(0.125, 0.055, 0.042), mix(vec3(0.115, 0.088, 0.066), vec3(0.135, 0.114, 0.092), old), smoothstep(0.0012, 0.008, r));
  c *= 1.0 + old * (0.9 * s1 + 0.8 * s2 + 0.6 * s3) + 0.5 * blot; c *= 1.0 - 0.55 * furrow;
  c = mix(c, vec3(0.20, 0.22, 0.16), 0.55 * old * smoothstep(0.12, 0.3, blot + 0.35 * s2));          // pale lichen in patches
  vec3 g = vec3(dFdx(s1 * 0.6 + s2 * 0.5), dFdy(s1 * 0.6 + s2 * 0.5), 0.0) / max(px, 1e-6); n = normalize(n - 0.0035 * old * g);
  float seen = exp(-vBark.w * uCover) * mix(0.55, 1.0, smoothstep(0.0, 0.25, vW.y));
  vec3 col = c * (uBeam * max(dot(n, uSun), 0.0) * sunlit() + around(n) * seen + (1.0 - seen) * 0.05 * uBeam);
  col += uBeam * sunlit() * step(0.0, dot(n, uSun)) * 0.012 * pow(max(dot(n, normalize(uSun + v)), 0.0), 18.0);
  o = vec4(show(col), 1.0);
}`;
// What the Sun sees of the tree: only the distance (for the shadows on the tree itself), or which of four bands of height each leaf or
// piece of wood is in (for the shadow on the lawn, where the higher a leaf is, the more the Sun's disc blurs its shadow).
export const CAST_FS = HEAD + `
in vec2 vUV; out vec4 o; uniform vec3 uBands; uniform bool uWood;
void main() { float y = vUV.y; if (y < 0.0) discard; float a = uWood ? vUV.x : 1.0; o = y < uBands.x ? vec4(a, 0, 0, 0) : y < uBands.y ? vec4(0, a, 0, 0) : y < uBands.z ? vec4(0, 0, a, 0) : vec4(0, 0, 0, a); }`;

// ---- every solid thing: branches, cells, chloroplasts, atoms --------------------------------------
// Each copy carries a place, a rotation, a size, a colour and three numbers: its kind, a threshold
// and an index. Kinds:
//  0 matt solid           17 a leaf's stalk          1 clear shell (a cell wall)      2 vacuole              3 glowing
//  4 chloroplast (far)     5 stack of membranes             6 chloroplast envelope   14 drop of fat in a chloroplast
//  7, 8, 9 part of a chlorophyll, carotenoid or anthocyanin molecule (gone when the pigment is below the threshold)
// 15 the rest of the leaf behind the cells   18 the wall of a pipe in a vein
// 10, 11 a far-off chlorophyll or carotenoid, flat   12 a dot of light   13 a white ring marker
export const SOLID_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
layout(location=2) in vec3 iPos; layout(location=3) in vec4 iQuat; layout(location=4) in vec3 iScale; layout(location=5) in vec4 iCol; layout(location=6) in vec3 iMat;
uniform mat4 uMV, uP; uniform int uShape;       // 0 scaled as it is, 1 capsule (round ends keep their shape), 2 always facing the camera
uniform vec4 uCamQ;
uniform vec3 uPig;                               // chlorophyll, carotenoids, anthocyanin in the followed cell
uniform float uSize[8];
uniform float uBend;                             // the leaf's surface curves down away from the middle of the window by this much per unit of distance squared, and the cells under it follow
uniform float uDent;                             // how deep, in the shape's own units, a chloroplast presses into the vacuole beside it
out vec3 vN; out vec3 vV; out vec4 vCol; out vec3 vMat; out vec3 vL; out float vLen;
vec3 rot(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
void main() {
  int kind = int(iMat.x + 0.5);
  vec3 sc = iScale; float grow = 1.0;
  if (kind == 4 || kind == 6) grow = uSize[int(iMat.z + 0.5)];
  if (kind == 5) grow = clamp((uPig.x - iMat.y) / 0.12, 0.0, 1.0);
  if (kind == 14) grow = 1.0 - clamp((uPig.x - iMat.y) / 0.12, 0.0, 1.0);
  if (kind == 7 || kind == 10) grow = clamp((uPig.x - iMat.y) / 0.06, 0.0, 1.0);
  if (kind == 8 || kind == 11) grow = clamp((uPig.y - iMat.y) / 0.06, 0.0, 1.0);
  if (kind == 9 || kind == 16) grow = clamp((uPig.z - iMat.y) / 0.06, 0.0, 1.0);
  vec3 l, n;
  if (uShape == 1) { float r = min(sc.x, sc.y), sg = aPos.z > 0.0 ? 1.0 : -1.0; l = vec3(aNor.xy * sc.xy, aNor.z * r + sg * max(sc.z - r, 0.0)); n = aNor; }
  else { l = aPos * sc; n = aNor / sc; }
  if (kind == 0 && iCol.a < 0.999 && uShape == 0) l.xy *= mix(1.0, iCol.a, aPos.z * 0.5 + 0.5);   // a branch narrows toward its end
  vec4 q = uShape == 2 ? uCamQ : iQuat;
  vec3 g = vec3(grow);
  if (kind == 4 || kind == 6) { if (sc.x <= sc.y && sc.x <= sc.z) g.x = 1.0; else if (sc.z <= sc.y) g.z = 1.0; else g.y = 1.0; }   // a chloroplast shrinks in length and width but keeps its thickness, so it stays pressed against the wall
  vec4 v = uMV * vec4(iPos - vec3(0.0, 0.0, uBend * dot(iPos.xy, iPos.xy)) + rot(q, l * g), 1.0);
  vN = mat3(uMV) * rot(q, n); vV = v.xyz; vCol = iCol; vMat = iMat; vL = kind == 15 ? iPos + aPos * sc : aPos;
  vLen = iScale.z; gl_Position = uP * v;
  // The vacuole is drawn as a smooth shape, but its skin folds round each chloroplast pressed into it, so no water lies between
  // a chloroplast and the wall. Its depth is set that much further along the line of sight: it then hides nothing that lies within
  // a chloroplast's depth of its surface, and still covers what lies across the cell. On screen it stays where it is.
  if (kind == 2 && uDent > 0.0) { float d = length(v.xyz), k = uDent * length(uMV[0].xyz); vec4 b = uP * vec4(v.xyz * (1.0 + k / max(d, 1e-30)), 1.0); if (abs(b.w) > 0.0) gl_Position.z = b.z / b.w * gl_Position.w; }
}`;
export const SOLID_FS = HEAD + LIGHT + SHOW + `
uniform vec3 uUp, uBeam, uSkyE, uGndE;       // straight up in the camera's frame, and the daylight on the park, for the leaves' stalks
in vec3 vN; in vec3 vV; in vec4 vCol; in vec3 vMat; in vec3 vL; in float vLen; out vec4 o;
uniform vec4 uBody[8], uDot[8], uVac[8];     // a cell's parts by tone: chloroplast body, its stacks (a: its share of chlorophyll), vacuole
uniform vec3 uBack;                 // the rest of the leaf, behind the cells that are drawn
uniform float uFlash[64];
uniform vec4 uFog;                  // colour and thickness of what the view is inside (the vacuole's water)
uniform float uFogMax;              // above 0: the view is inside coloured water this deep (in metres), which tints what is seen through it
uniform float uSkin;                // above 0: the vacuole's skin is drawn fainter within about this distance (in metres) of the eye, as the eye crosses it
uniform float uNear;                // above 0: nothing nearer than this (metres) is drawn, the water included: molecules beyond it come into sight gradually, and the water's colour hides them only from there on
uniform float uFade;                // how much of a molecule built atom by atom shows: they are smaller than a pixel from far off
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
void main() {
  int kind = int(vMat.x + 0.5), idx = int(vMat.z + 0.5);
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), v = normalize(-vV);
  float ndl = mix(0.5, max(dot(n, uSun), 0.0), uDirect), ndv = max(dot(n, v), 0.0), rim = pow(1.0 - ndv, 3.0);
  float spec = uDirect * pow(max(dot(n, normalize(uSun + v)), 0.0), 40.0);
  vec3 c = vCol.rgb; float a = 1.0;
  if (kind == 0) c = (c * (0.32 + 0.68 * ndl) + vec3(0.9, 0.6, 0.45) * 0.12 * rim);
  else if (kind == 1) { a = vCol.a + (1.0 - vCol.a) * 0.42 * rim * rim; c = c * (0.55 + 0.45 * ndl) + 0.3 * spec; }
  else if (kind == 2) { vec4 t = uVac[idx]; c = t.rgb * (0.55 + 0.45 * ndv + 0.25 * ndl); a = t.a; if (uSkin > 0.0) a *= 1.0 - exp(-length(vV) / uSkin); }   // the sap a skin stands for lies behind it; next to the eye the water seen from inside takes over, so crossing the skin is not a step
  else if (kind == 3 || kind == 7 || kind == 8 || kind == 9) {
    if (vCol.a > 0.5) { float f = uFlash[idx]; c = c * (0.85 + 0.35 * ndv) * (1.0 + 2.2 * f); c /= max(1.0, max(c.r, max(c.g, c.b))); }      // the bonds whose electrons take in light; on taking in a dot they flash brighter in their own colour
    else c = c * (0.35 + 0.65 * ndl) + 0.25 * spec;
  }
  else if (kind == 4 || kind == 6) {                  // a chloroplast: its body, with spots where its stacks of membrane (or, as the chlorophyll goes, its drops of fat) lie under the envelope
    vec3 p = vL * 3.2, id = floor(p); float d = 9.0;
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 cell = id + vec3(i, j, k); d = min(d, length(cell + vec3(hash3(cell), hash3(cell + 3.1), hash3(cell + 5.7)) - p)); }
    vec3 spot = mix(uBody[idx].rgb * 1.25 + 0.06, uDot[idx].rgb, smoothstep(0.15, 0.6, uDot[idx].a));
    c = mix(spot, uBody[idx].rgb, smoothstep(0.28, 0.42, d)) * (0.62 + 0.5 * ndl) + 0.3 * spec + uBody[idx].rgb * 0.35 * rim;
    if (kind == 6) a = mix(0.72 + 0.25 * rim, 1.0, smoothstep(3e-6, 8e-6, length(vV)));   // the followed cell's are built in full inside: from close by, the thin envelope lets its stacks show through a little; from further off it hides what is behind it, as the others do
  }
  else if (kind == 5) { vec3 m = uDot[0].rgb * 1.2; c = m * (0.45 + 0.55 * ndl) + 0.3 * spec + m * 0.4 * rim; }
  else if (kind == 14) c = uBody[idx].rgb * (0.75 + 0.5 * ndl) + 0.4 * spec;
  else if (kind == 17) c = show(c * ((uBeam * max(dot(n, uSun), 0.0) + mix(uGndE, uSkyE, 0.5 + 0.5 * dot(n, uUp))) * vMat.y + 0.05 * uBeam));      // a leaf's stalk, in linear light
  else if (kind == 18) {                                                          // the wall of a pipe in a vein, darker the farther in from its open end, with the rings that stiffen it
    float in_ = (vL.z + 1.0) * vLen, rib = 0.5 + 0.5 * cos(in_ * 2.6), wall = step(0.95, length(vL.xy));
    c *= (0.34 + 0.66 * ndl) * mix(mix(0.30, 0.95, exp(-in_ / 5.0)) * (0.8 + 0.2 * rib), 1.0, max(wall, step(vL.z, -0.999)));
  }
  else if (kind == 15) {                                                         // the rest of the leaf behind the cells that are drawn, in shade: more cells of the same kinds, not in focus
    if (vCol.r > 0.0) c = mix(uBack, vCol.rgb * 0.5, 0.35);
    else { float tall = step(-20.5, vL.z); vec2 g = tall > 0.5 ? vec2(vL.x / 12.4, vL.z / 6.0 + 7.3 * floor(vL.x / 12.4)) : vL.xz / 14.0; vec2 id = floor(g), e; float d = 9.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 k = id + vec2(i, j); d = min(d, length(k + 0.1 + 0.8 * vec2(hash3(vec3(k, tall)), hash3(vec3(k, tall + 2.0))) - g)); }
      c = uBack * mix(1.35, 0.8, smoothstep(0.1, 0.75, d)); }
  }
  else if (kind == 10) { float r = length(vL.xy); float w = fwidth(r); a = smoothstep(0.78 - w, 0.78, r) * (1.0 - smoothstep(0.92, 0.92 + w, r)); if (a < 0.01) discard; }
  else if (kind == 11) { float w = fwidth(vL.y); a = 1.0 - smoothstep(0.5, 0.5 + w, abs(vL.y)); if (a < 0.01) discard; }
  else if (kind == 12) { float r = length(vL.xy); a = exp(-r * r * 7.0) * vCol.a; c = min(c * 1.3, vec3(1.0)); if (a < 0.01) discard; }     // a dot of light, drawn over what is behind it in its own colour
  else if (kind == 13) { float r = length(vL.xy), w = max(1.6 * vMat.y * vCol.a, fwidth(r) * 0.5); a = smoothstep(1.0 - 2.0 * w, 1.0 - w, r) * (1.0 - smoothstep(1.0 - w, 1.0, r)); c = vec3(1.0); if (a < 0.01) discard; }
  else if (kind == 16) {                                                          // an anthocyanin molecule too far off to build atom by atom: the outline of its three rings
    vec2 p = vL.xy * vec2(0.62, 0.24); float w = max(fwidth(p.x), fwidth(p.y)), lw = max(0.035, w * 0.55);
    float dd = min(abs(length(p - vec2(-0.42, 0.0)) - 0.16), min(abs(length(p - vec2(-0.14, 0.0)) - 0.16), abs(length(p - vec2(0.3, 0.0)) - 0.16)));
    if (p.x > 0.02 && p.x < 0.14) dd = min(dd, abs(p.y));
    a = 1.0 - smoothstep(lw, lw + w, dd); if (uNear > 0.0) a *= smoothstep(uNear, uNear * 1.3, -vV.z); if (a < 0.01) discard;
  }
  if (kind == 7 || kind == 8 || kind == 9) a *= uFade;
  if (kind == 10 || kind == 11 || kind == 12 || kind == 16) a *= clamp(2.0 / max(fwidth(vL.x), fwidth(vL.y)), 0.0, 1.0);   // smaller than a pixel: only its share of the pixel shows
  if (uFog.a > 0.0 && kind != 12 && kind != 13) {
    if (uFogMax > 0.0) { c = mix(uFog.rgb, c, exp(-uFog.a * min(length(vV), uFogMax))); if (a < 1.0) a = mix(1.0, a, exp(-uFog.a * min(length(vV), uFogMax))); }
    else a *= exp(-uFog.a * max(length(vV) - uNear, 0.0));                  // a molecule: hidden by the coloured water in front of it
  }
  o = vec4(c, a);
}`;

// ---- the face of a membrane: the heads of its fat molecules, packed side by side ------------------
export const MEMB_VS = HEAD + `
layout(location=0) in vec3 aPos;
uniform mat4 uMV, uP; uniform float uR;
out vec2 vXY; out vec3 vV;
void main() { vec3 w = vec3(aPos.xy * uR, 0.0); vXY = w.xy; vec4 v = uMV * vec4(w, 1.0); vV = v.xyz; gl_Position = uP * v; }`;
export const MEMB_FS = HEAD + LIGHT + `
in vec2 vXY; in vec3 vV; out vec4 o;
uniform float uR, uChl; uniform vec3 uTint; uniform mat3 uN;     // uN: the membrane's own axes in the camera's frame
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  if (length(vXY) > uR) discard;
  // heads 0.8 nm apart, in rows that interlock
  vec2 g = vec2(vXY.x / 0.8, vXY.y / 0.693); float row = floor(g.y + 0.5); g.x += 0.5 * mod(row, 2.0);
  vec2 d = vec2((fract(g.x + 0.5) - 0.5) * 0.8, (g.y - row) * 0.693); float r = length(d) / 0.42;
  float px = fwidth(vXY.x) / 0.8, flat_ = clamp(px * 5.0 - 0.6, 0.0, 1.0);                     // once a head is only a pixel or two across only the average is seen
  vec3 nl = r < 1.0 ? normalize(vec3(d / 0.42, sqrt(1.0 - r * r) * 1.3)) : vec3(0.0, 0.0, 1.0);
  nl = normalize(mix(nl, vec3(0.0, 0.0, 1.0), flat_));
  float shade = mix(r < 1.0 ? 1.0 : 0.6, 0.85, flat_);
  // the proteins that hold the pigments: mounds some 10 to 16 nm across standing out of the fat, fewer as the chlorophyll goes
  const float CELL = 17.0; vec2 q = vXY / CELL, qi = floor(q); float in_ = 0.0; vec3 np = vec3(0.0, 0.0, 1.0); float aa = fwidth(vXY.x) * 1.2;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = qi + vec2(float(i), float(j)); float h = h2(id);
    float here = clamp((uChl - (0.03 + 0.85 * h2(id + 7.3))) / 0.06, 0.0, 1.0); if (here <= 0.0) continue;
    vec2 c0 = (id + 0.5 + 0.5 * (vec2(h, h2(id + 3.1)) - 0.5)) * CELL, e = vXY - c0; float an = h2(id + 11.9) * 3.1416, cs = cos(an), sn = sin(an);
    e = vec2(cs * e.x + sn * e.y, cs * e.y - sn * e.x) / (vec2(7.6, 5.2) * mix(0.75, 1.0, h) * here);
    float rr = length(e), k = 1.0 - smoothstep(1.0 - aa / 5.0, 1.0 + aa / 5.0, rr);
    if (k > in_) { in_ = k; float zz = sqrt(max(1.0 - min(rr, 1.0) * min(rr, 1.0), 0.0)); vec2 t = vec2(cs * e.x - sn * e.y, sn * e.x + cs * e.y); np = normalize(vec3(t * 0.9, zz + 0.45)); }
  }
  float small = clamp(aa / 8.0 - 0.1, 0.0, 1.0);                                                       // a mound only a few pixels across: no shading of its own
  nl = normalize(mix(nl, mix(np, vec3(0.0, 0.0, 1.0), small), in_)); shade = mix(shade, 1.0, in_);
  vec3 tint = mix(mix(vec3(0.62, 0.64, 0.56), uTint, 0.35), uTint * 1.1 + 0.03, in_);
  vec3 n = normalize(uN * nl), v = normalize(-vV);
  vec3 c = tint * shade * (0.7 + 0.4 * mix(0.5, max(dot(n, uSun), 0.0), uDirect)) + uDirect * 0.25 * pow(max(dot(n, normalize(uSun + v)), 0.0), 30.0) * (1.0 - max(flat_, in_ * 0.6));
  o = vec4(c, 1.0);
}`;
