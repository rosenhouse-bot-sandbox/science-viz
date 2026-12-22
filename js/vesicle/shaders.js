// GLSL for the vesicle-fusion scene. Everything round is a camera-facing quad shaded as a sphere
// with true per-pixel depth, which is what lets a phone draw a couple of hundred thousand lipids.
import { TABW, FLUID, flowAmps } from './profile.js';
import { REL_N, REL_MAX } from './kinetics.js';

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
#define PI 3.14159265359
uniform mat4 uView, uProj;
uniform vec3 uCamPos, uCamR, uCamU, uCamF;
uniform vec4 uLens;      // proj[0][0], proj[1][1], centre offset x, y
uniform vec2 uViewport;
uniform vec4 uFog;       // start, length, focus radius near, far
uniform vec3 uFocus;     // what the camera is looking at
uniform vec2 uCut;       // cutaway wedge: centre angle, half width
uniform float uTime;
uniform vec4 uTIR;       // in vitro: glass height, 1 / penetration depth, surface intensity (0 = off), illumination reach
uniform vec2 uMode;      // in vitro, how far the camera has pulled back (0..1)
uniform float uHi;       // legend highlight: category to pick out, 0 for none
// Pick out one category of thing and push everything else back.
vec3 hilite(vec3 col, float cat){
  if(uHi < 0.5) return col;
  if(abs(cat - uHi) < 0.5) return col * 1.2 + 0.10 + 0.08 * sin(uTime * 5.0);
  return mix(col, vec3(dot(col, vec3(0.3, 0.5, 0.2))), 0.8) * 0.3;
}
float lightGain(float cat){ return uHi < 0.5 ? 1.0 : (abs(cat - uHi) < 0.5 ? 1.8 : 0.22); }
`;

// Signed distance to the nearest face of the cutaway wedge; negative means "sliced away".
const CUT = `
float cutDist(vec3 p){
  if(uCut.y < 0.002) return 1e4;
  float ang = abs(mod(atan(p.z, p.x) - uCut.x + PI, 2.0*PI) - PI) - uCut.y;
  float r = length(p.xz);
  return sign(ang) * r * sin(min(abs(ang), PI*0.5));
}
`;

const glf = (v) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };
const SKY = `
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
vec3 viewDir(){
  vec2 ndc = gl_FragCoord.xy / uViewport * 2.0 - 1.0;
  return normalize(uCamF + uCamR * ((ndc.x - uLens.z) / uLens.x) + uCamU * ((ndc.y - uLens.w) / uLens.y));
}
// Cytoplasm above, the cleft at the horizon, the receiving cell below.
vec3 sky(vec3 d){
  vec3 horizon = vec3(0.105, 0.185, 0.290);
  vec3 c = mix(horizon, vec3(0.022, 0.050, 0.105), smoothstep(0.0, 0.85, d.y));
  c = mix(c, vec3(0.060, 0.030, 0.090), smoothstep(0.0, 0.75, -d.y));
  c += vec3(0.05, 0.07, 0.10) * exp(-abs(d.y) * 9.0);
  if(uMode.x > 0.5){
    // On the microscope: glass and darkness below, and a dim room once the camera leaves the cell.
    c = mix(c * 0.55, vec3(0.010, 0.018, 0.034), smoothstep(0.0, 0.45, -d.y));     // darker, so the laser light reads
    c = mix(c, vec3(0.020, 0.024, 0.034) + vec3(0.03, 0.04, 0.055) * exp(-abs(d.y) * 5.0), uMode.y);
  }
  return c;
}
const vec3 EXC = vec3(0.06, 0.56, 0.95);     // 488 nm
// Laser light landing on whatever sits in the evanescent field.
float spot(vec2 xz){ return exp(-(xz.x * xz.x * 0.25 + xz.y * xz.y) / (2.0 * uTIR.w * uTIR.w)); }   // the laser's footprint
vec3 excite(vec3 col, vec3 w){
  if(uTIR.z <= 0.0 || w.y < uTIR.x) return col;
  return col + EXC * (0.17 * uTIR.z * exp(-(w.y - uTIR.x) * uTIR.y) * spot(w.xz) * lightGain(11.0));
}
// What is behind everything: the sky with its slow mottling (the crowd of proteins too far off to resolve) and darker corners.
vec3 backdrop(vec3 d, float mottle){
  float m = 0.5;
  if(mottle > 0.0){ vec2 q = vec2(atan(d.z, d.x) * 2.2, d.y * 3.5); m = mix(0.5, n2(q * 1.6 + uTime * 0.012) * 0.6 + n2(q * 4.1 - uTime * 0.02) * 0.4, mottle); }
  vec2 v = gl_FragCoord.xy / uViewport - 0.5;
  return sky(d) * (0.84 + 0.34 * m) * (1.0 - 0.55 * dot(v, v));
}
// Haze takes a thing's color toward what is behind it, and never past it. So a membrane that runs to the horizon ends in
// the background with no edge. most: how much of a thing haze may hide; an organelle keeps a little of its own color.
vec3 haze(vec3 col, float dist, float fr, float most){
  float f = 1.0 - exp(-max(dist - uFog.x, 0.0) / uFog.y);
  f = min(1.0 - (1.0 - f) * (1.0 - 0.78 * smoothstep(uFog.z, uFog.w, fr)), most);
  return mix(col, backdrop(viewDir(), smoothstep(0.4, 1.0, f)), f);
}
`;

// Shared lipid placement: turn an instance's flat-map coordinate into a point on the membrane.
const LIPID = `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aA;   // flat-map position (xy), per-lipid Gaussian pair (zw)
layout(location=2) in vec3 aB;   // seed, code = kind + 4*leaflet, radius scale
uniform sampler2D uTab;
uniform vec2 uAv, uSigma, uSeam, uRW;   // areas of the vesicle's leaflets; how far lipids have spread in each; the turn that joins the two spirals; the patch's edge
uniform vec4 uGeo;       // D, cleft, BAREA, patch radius
uniform vec3 uCol[6];
uniform float uHeadR;
uniform vec4 uVes; uniform mat3 uVesRot;      // the arriving vesicle's wander: its sideways move (x, z), its centre's height (y), and its turn; w: how far it still has to come down
// A lipid's place in the fluid sheet (stir in profile.js): moved by a flow along the sheet and by a small step of its own.
const vec4 WAVE[${FLUID.waves.length}] = vec4[](${FLUID.waves.map((w) => 'vec4(' + w.map(glf).join(', ') + ')').join(', ')});
const float WAMP[${FLUID.waves.length}] = float[](${flowAmps().map(glf).join(', ')});
vec3 stir(vec3 p, vec3 at, vec3 n, float seed, float step1){
  vec3 g = vec3(0.0);
  for(int i = 0; i < ${FLUID.waves.length}; i++) g += WAVE[i].xyz * (WAMP[i] * cos(dot(WAVE[i].xyz, at) + WAVE[i].w));
  vec3 e = normalize(cross(n, abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), f = cross(n, e);
  float r = step1 * sqrt(fract(seed * 57.31)), a = 2.0 * PI * fract(seed * 913.7);
  return p + cross(n, g) + e * (r * cos(a)) + f * (r * sin(a));
}
vec3 vesMove(vec3 p){ vec3 c = vec3(0.0, uVes.y, 0.0); return uVesRot * (p - c) + c + vec3(uVes.x, 0.0, uVes.z); }
const float TW = ${TABW}.0;
vec4 row(int r, float t){
  int i = min(int(t), ${TABW - 2});
  return mix(texelFetch(uTab, ivec2(i, r), 0), texelFetch(uTab, ivec2(i + 1, r), 0), t - float(i));
}
vec4 lookup(int leaf, float a, float Av){
  if(a < Av) return row(leaf * 2, a / Av * (TW - 1.0));
  float b = a - Av;
  if(b < uGeo.z) return row(leaf * 2 + 1, b / uGeo.z * (TW - 1.0));
  float sg = leaf == 0 ? 1.0 : -1.0;
  return vec4(sqrt(uRW[leaf] * uRW[leaf] + (b - uGeo.z) / PI), sg * uGeo.x, 0.0, sg);
}
void lipid(out vec3 pos, out vec3 nrm, out vec3 col, out float scale, out float cat){
  cat = 0.0;
  int code = int(aB.y + 0.5), kind = code & 3, leaf = code >> 2;
  float sg = leaf == 0 ? 1.0 : -1.0;
  if(kind == 2){                       // the receiving cell's membrane: a plain sheet
    pos = vec3(aA.x, -uGeo.y + sg * uGeo.x, aA.y);
    nrm = vec3(0.0, sg, 0.0);
    pos = stir(pos, pos, nrm, aB.x, 0.0);
    col = uCol[4 + leaf];
  } else {
    float Av = uAv[leaf], uv2 = Av / PI, cs0 = cos(uSeam[leaf]), sn0 = sin(uSeam[leaf]);
    // Its place on the flat map: the vesicle's lipids fill the disc of area Av; the cell membrane's own sheet is turned
    // so that its spiral carries on from the vesicle's, and pushed out from the axis by that area.
    vec2 own = kind == 0 ? aA.xy : vec2(aA.x * cs0 - aA.y * sn0, aA.x * sn0 + aA.y * cs0);
    vec2 U = kind == 0 ? own * sqrt(uv2) : own * (sqrt(uv2 + dot(own, own)) / max(length(own), 1e-4));
    vec4 s = lookup(leaf, PI * dot(U, U), Av);
    vec2 cs = U / max(length(U), 1e-5);
    pos = vec3(s.x * cs.x, s.y, s.x * cs.y);
    nrm = normalize(vec3(s.z * cs.x, s.w, s.z * cs.y));
    bool on = PI * dot(U, U) < Av;
    pos = stir(pos, on ? pos - vec3(0.0, uVes.w, 0.0) : pos, nrm, aB.x, uHeadR * ${glf(FLUID.jitter / 0.53)});
    if(on){ pos = vesMove(pos); nrm = uVesRot * nrm; }      // on the vesicle: it goes where the vesicle goes
    // Mixing. Rather than move lipids (which would wreck the even packing), each site shows the origin of the lipid
    // that has random-walked into it: the lipid now here set out from a point a Gaussian step of uSigma away on the
    // flat map, and it is the vesicle's if that point is inside the vesicle's disc. As many of the vesicle's lipids
    // are then found outside the disc as the cell's are found inside it, so no lipid is made or lost.
    // Until the two leaflets touch uSigma is 0 and every lipid is its own membrane's.
    float w = 0.5 * min(uSigma[leaf], 1.0);
    float m = w < 1e-3 ? float(kind) : smoothstep(-w, w, length(U - uSigma[leaf] * aA.zw) - sqrt(uv2));
    col = mix(uCol[leaf], uCol[2 + leaf], m);
    cat = m > 0.5 ? 2.0 : 1.0;
  }
  float ph = aB.x * 61.0;
  pos += nrm * (0.09 * sin(uTime * 2.3 + ph)) + vec3(sin(uTime * 1.7 + ph * 1.9), 0.0, cos(uTime * 1.3 + ph * 2.7)) * 0.07;
  col *= 0.90 + 0.2 * fract(aB.x * 7.31);
  scale = aB.z * (1.0 - smoothstep(uGeo.w - 14.0, uGeo.w, length(pos.xz)));
}
`;

const NOISE = `float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const SPHERE_OUT = `
out vec2 vUv; out vec3 vCenterV; out float vRad; out vec3 vMemN; out vec3 vColor; out vec3 vMisc; out float vCat; out float vFade;
`;

export const lipidHeadVS = HEAD + CUT + LIPID + SPHERE_OUT + `
void main(){
  vec3 pos, nrm, col; float scale;
  lipid(pos, nrm, col, scale, vCat);
  vec4 vc = uView * vec4(pos, 1.0);
  vRad = uHeadR * scale; vUv = aCorner; vCenterV = vc.xyz; vColor = col; vFade = 1.0;
  vMemN = mat3(uView) * nrm;
  vMisc = vec3(length(pos - uFocus), 0.0, aB.x);
  vc.xy += aCorner * vRad;
  gl_Position = (cutDist(pos) < 0.0 || scale < 0.01) ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * vc;
}`;

export const sphereFS = HEAD + SKY + `
in vec2 vUv; in vec3 vCenterV; in float vRad; in vec3 vMemN; in vec3 vColor; in vec3 vMisc; in float vCat; in float vFade;
out vec4 o;
` + NOISE + `// The nearest of n points laid evenly over a sphere on one spiral (inverse spherical Fibonacci mapping: Keinert et al.,
// ACM Trans. Graph. 34:193, 2015). Returns its direction and its number.
vec4 nearestHead(vec3 p, float n){
  const float G = 1.61803398875;
  float ph = atan(p.y, p.x), k = max(2.0, floor(log(n * PI * sqrt(5.0) * max(1.0 - p.z * p.z, 1e-6)) / log(G * G)));
  float Fk = pow(G, k) / sqrt(5.0); vec2 F = vec2(round(Fk), round(Fk * G));
  vec2 ka = 2.0 * F / n, kb = 2.0 * PI * (fract((F + 1.0) * G) - (G - 1.0));
  mat2 iB = mat2(ka.y, -ka.x, kb.y, -kb.x) / (ka.y * kb.x - ka.x * kb.y);
  vec2 c = floor(iB * vec2(ph, p.z - 1.0 + 1.0 / n));
  float best = 9.0; vec4 q = vec4(p, 0.0);
  for(int s = 0; s < 4; s++){
    float i = clamp(dot(F, vec2(s & 1, s >> 1) + c), 0.0, n - 1.0), a = 2.0 * PI * fract(i * G), z = 1.0 - (2.0 * i + 1.0) / n, st = sqrt(1.0 - z * z);
    vec3 h = vec3(cos(a) * st, sin(a) * st, z);
    h = normalize(h + (vec3(fract(i * 0.7548), fract(i * 0.5698), fract(i * 0.3247)) - 0.5) * 2.2 / sqrt(n));      // fluid, not a crystal
    float d = dot(h - p, h - p);
    if(d < best){ best = d; q = vec4(h, i); }
  }
  return q;
}
void main(){
  float r2 = dot(vUv, vUv);
  if(r2 > 1.0 || vFade < 0.02) discard;
  float z = sqrt(1.0 - r2);
  vec3 n = vec3(vUv, z);
  vec3 pv = vCenterV + n * vRad;
  gl_FragDepth = ((uProj[2][2] * pv.z + uProj[3][2]) / -pv.z) * 0.5 + 0.5;
  float aa = fwidth(r2);
  float alpha = 1.0 - smoothstep(1.0 - aa, 1.0, r2);
  // A thing that fades out does so as a fine screen of covered and open pixels.
  if(vFade < 1.0) alpha *= clamp(vFade + 0.25 * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5), 0.0, 1.0);
  vec3 col = vColor;
  float style = vMisc.y;
  if(style > 0.5 && style < 1.5){                 // self-lit: transmitter and ions
    col *= 0.7 + 0.6 * z;
  } else {
    vec3 L = normalize(vec3(-0.38, 0.58, 0.72));
    if(style > 1.5){
      vec3 nw = transpose(mat3(uView)) * n;
      if(style > 2.5) col *= 0.80 + 0.36 * vnoise(nw * 5.0 + vMisc.z * 31.0);      // a nucleus's mottled skin
      else {
        // Another vesicle: the same lipids as ours, one headgroup to every ${glf(0.68)} nm^2, for as long as they are wider than a pixel.
        float a = vMisc.z * 40.0, ca = cos(a), sa = sin(a), near = 1.0 - smoothstep(0.22, 0.5, fwidth(vUv.x) * vRad);
        col *= mix(1.0, 0.86, 1.0 - near);
        if(near > 0.0){
          vec3 p = vec3(nw.x * ca - nw.z * sa, nw.x * sa + nw.z * ca, nw.y);
          p = normalize(p + cross(p, cos(vec3(8.0, 9.0, 7.0) * p.yzx + vMisc.z * 30.0)) * 0.025);      // and its rows bend, as in our vesicle (stir)
          vec4 h = nearestHead(p, floor(4.0 * PI * vRad * vRad / ${glf(0.68)}));
          vec3 e = (p - h.xyz) * vRad / 0.52; float e2 = min(dot(e, e), 1.0);
          vec3 hn = normalize(p * sqrt(1.0 - e2) + e);
          vec3 hw = vec3(hn.x * ca + hn.y * sa, hn.z, hn.y * ca - hn.x * sa);
          n = normalize(mix(n, mat3(uView) * hw, near));
          col *= mix(1.0, (0.90 + 0.2 * fract(h.w * 0.618034)) * mix(0.45, 1.0, smoothstep(0.0, 0.62, sqrt(1.0 - e2))), near);
        }
      }
    }
    float diff = max(dot(n, L), 0.0);
    col *= (0.36 + 0.74 * diff) * mix(0.45, 1.0, smoothstep(0.0, 0.62, z));
    col += 0.10 * pow(max(dot(n, normalize(L + vec3(0, 0, 1))), 0.0), 28.0);
    // Headgroups shade each other where they tuck into the sheet.
    if(dot(vMemN, vMemN) > 0.0) col *= mix(0.42, 1.0, smoothstep(-0.75, 0.35, dot(n, vMemN)));
  }
  if(style < 0.5 || style > 1.5) col = excite(col, uCamPos + uCamR * pv.x + uCamU * pv.y - uCamF * pv.z);
  col = hilite(col, vCat);
  o = vec4(haze(col, length(pv), vMisc.x, 0.90), alpha);
}`;

export const tailVS = HEAD + CUT + LIPID + `
uniform float uBand;
out vec2 vUv; out vec3 vColor; out vec3 vMisc;
void main(){
  vec3 pos, nrm, col; float scale, cat;
  lipid(pos, nrm, col, scale, cat);
  float cd = cutDist(pos);
  if(cd < 0.0 || cd > uBand || scale < 0.5){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 a = (uView * vec4(pos - nrm * uHeadR * 0.5, 1.0)).xyz;
  vec3 b = (uView * vec4(pos - nrm * (uGeo.x - 0.08), 1.0)).xyz;
  vec3 ax = b - a;
  vec2 sd = normalize(vec2(-ax.y, ax.x) + 1e-5) * uHeadR * 0.95;
  vec3 p = mix(a, b, aCorner.y * 0.5 + 0.5);
  p.xy += sd * aCorner.x;
  vUv = vec2(aCorner.x, aCorner.y * 0.5 + 0.5);
  vColor = hilite(mix(col, vec3(0.93, 0.88, 0.74), 0.72), cat);
  vMisc = vec3(length(pos - uFocus), length(p), aB.x);
  gl_Position = uProj * vec4(p, 1.0);
}`;

export const tailFS = HEAD + SKY + `
in vec2 vUv; in vec3 vColor; in vec3 vMisc;
out vec4 o;
void main(){
  float w = sin(vUv.y * 7.0 + vMisc.z * 50.0) * 0.13;
  float d = min(abs(vUv.x - 0.48 - w), abs(vUv.x + 0.48 + w * 0.8));
  if(d > 0.24) discard;
  float sh = 1.0 - (d / 0.24) * (d / 0.24);
  o = vec4(haze(vColor * (0.42 + 0.5 * sh), vMisc.y, vMisc.x, 1.0), 1.0);
}`;

// Proteins, organelles and anything else made of balls.
export const ballVS = HEAD + CUT + `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aPR;
layout(location=2) in vec4 aCS;
layout(location=3) in vec4 aHost;   // for a protein on one of the vesicles around ours: that vesicle's centre and radius
uniform vec3 uBall;      // radius scale, apply cutaway, clear the line of sight
` + SPHERE_OUT + `
void main(){
  vec3 pos = aPR.xyz; float rad = aPR.w * uBall.x, fade = 1.0;
  float cat = floor(aCS.a / 8.0 + 0.01), style = aCS.a - 8.0 * cat;
  bool hosted = aHost.w > 2.0, big = hosted || (style > 1.5 && style < 2.5);
  vec4 whole = hosted ? aHost : aPR;                              // a vesicle and its proteins fade, or are cut away, as one piece
  if(uBall.z > 0.5){
    // Scenery fades out where it would stand between the camera and the fusion site.
    vec3 ab = uFocus - uCamPos;
    float t = dot(whole.xyz - uCamPos, ab) / dot(ab, ab);
    float d = length(whole.xyz - (uCamPos + clamp(t, 0.0, 1.0) * ab));
    fade = mix(smoothstep(whole.w + 14.0, whole.w + 40.0, d), 1.0, smoothstep(0.88, 0.96, t));
  }
  if(uBall.y > 0.5 && big) fade *= smoothstep(whole.w + 1.0, whole.w + 7.0, cutDist(whole.xyz));      // no vesicle is sliced by the cutaway
  vec4 vc = uView * vec4(pos, 1.0);
  vRad = rad; vUv = aCorner; vCenterV = vc.xyz; vColor = aCS.rgb; vMemN = vec3(0.0); vFade = fade;
  bool halo = uBall.x > 1.5, soft = style > 3.5;                  // style 4: glow with no solid core
  vCat = cat;
  vMisc = vec3(length(pos - uFocus), soft ? 1.0 : style, fract(pos.x * 0.137 + pos.z * 0.071 + pos.y * 0.053));
  vc.xy += aCorner * rad;
  bool gone = rad < 0.01 || fade < 0.02 || (uBall.y > 0.5 && !big && cutDist(pos) < 0.0) || (halo ? (abs(style - 1.0) > 0.5 && !soft) : soft);
  gl_Position = gone ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * vc;
}`;

// Microtubules, mitochondria and bundles of actin: a tube of one radius along each piece of a path, round at its ends, so that pieces
// that meet have one unbroken surface. Each piece is the box round it, and the picture finds where each line of sight meets the tube.
export const tubeVS = HEAD + `
layout(location=1) in vec4 aA;      // one end, and the radius
layout(location=2) in vec4 aB;      // the other end, and what it is: 0 a bundle of filaments, 3 a mitochondrion, 5 a microtubule
layout(location=3) in vec4 aC;      // color, and how far along its path the first end is
flat out vec4 vA, vB, vC; out vec3 vW;
void main(){
  int b = 1 << gl_VertexID;                       // the corners of a box, as one strip of 14
  vec3 c = vec3((0x287a & b) != 0, (0x02af & b) != 0, (0x31e3 & b) != 0) * 2.0 - 1.0;
  vec3 ax = aB.xyz - aA.xyz; float L = length(ax); ax /= L;
  vec3 e = normalize(cross(ax, abs(ax.y) > 0.9 ? vec3(1, 0, 0) : vec3(0, 1, 0))), f = cross(ax, e);
  vA = aA; vB = aB; vC = aC;
  vW = 0.5 * (aA.xyz + aB.xyz) + ax * c.x * (0.5 * L + aA.w * 1.05) + (e * c.y + f * c.z) * aA.w * 1.05;
  gl_Position = uProj * uView * vec4(vW, 1.0);
}`;

export const tubeFS = HEAD + CUT + SKY + `
flat in vec4 vA, vB, vC; in vec3 vW;
uniform vec3 uBall;      // as for the balls: (unused), apply cutaway, clear the line of sight
out vec4 o;
` + NOISE + `
void main(){
  // everything is measured from the middle of the piece, so that a thin tube seen from far off keeps its shape
  vec3 mid = 0.5 * (vA.xyz + vB.xyz), ax = vB.xyz - vA.xyz, rd = normalize(vW - uCamPos), ro = uCamPos - mid;
  float L = length(ax), R = vA.w, far = -dot(ro, rd); ax /= L; ro += rd * far;
  vec3 w0 = ro + ax * 0.5 * L;
  float b = dot(rd, ax), d = dot(rd, w0), e = dot(ax, w0);
  float s = clamp((e - b * d) / max(1.0 - b * b, 1e-6), 0.0, L), edge = length(w0 + rd * (s * b - d) - ax * s) / R;      // how near the line of sight comes to the middle line
  float aa = fwidth(edge), alpha = 1.0 - smoothstep(1.0 - aa, 1.0, edge);
  if(edge >= 1.0) discard;
  // where it enters and leaves
  float A = 1.0 - b * b, B = d - e * b, C = dot(w0, w0) - e * e - R * R, h = B * B - A * C;
  vec2 t = A > 1e-6 && h > 0.0 ? (vec2(-1, 1) * sqrt(h) - B) / A : vec2(1e9);
  for(int k = 0; k < 2; k++){
    float y = e + t[k] * b;
    if(t[k] > 1e8 || y < 0.0 || y > L){ vec3 oc = w0 - ax * ((t[k] > 1e8 ? e > 0.5 * L : y > L) ? L : 0.0); float q = dot(rd, oc), g = max(q * q - dot(oc, oc) + R * R, 0.0); t[k] = -q + (k == 0 ? -1.0 : 1.0) * sqrt(g); }
  }
  vec3 p = ro + rd * t.x; bool inside = false, face = false; float T = t.x;
  if(far + t.x < 0.0 || (uBall.y > 0.5 && cutDist(p + mid) < 0.0)){      // sliced open: a microtubule is hollow and shows its far wall from within; the others are solid and show a cut face
    if(far + t.y < 0.0 || (uBall.y > 0.5 && cutDist(ro + rd * t.y + mid) < 0.0)) discard;
    T = t.y; inside = vB.w > 4.0 || far + t.x < 0.0; face = !inside;
    if(face){ float cutAway = t.x; for(int k = 0; k < 12; k++){ float m = 0.5 * (cutAway + T); if(cutDist(ro + rd * m + mid) < 0.0) cutAway = m; else T = m; } }
    p = ro + rd * T;
  }
  float y = dot(p, ax) + 0.5 * L; vec3 axis = ax * (clamp(y, 0.0, L) - 0.5 * L), nw = normalize(p - axis), n = mat3(uView) * nw, P = p + mid;
  float pz = (uView * vec4(P, 1.0)).z, dist = far + T;
  gl_FragDepth = ((uProj[2][2] * pz + uProj[3][2]) / -pz) * 0.5 + 0.5;
  if(uBall.z > 0.5){
    vec3 ab = uFocus - uCamPos; float u = dot(axis + mid - uCamPos, ab) / dot(ab, ab);
    float fade = mix(smoothstep(R + 14.0, R + 40.0, length(axis + mid - (uCamPos + clamp(u, 0.0, 1.0) * ab))), 1.0, smoothstep(0.88, 0.96, u));
    if(fade < 0.02) discard;
    if(fade < 1.0) alpha *= clamp(fade + 0.25 * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5), 0.0, 1.0);
  }
  vec3 col = vC.rgb; float style = vB.w, px = dist * 2.0 / (uViewport.y * uLens.y);      // nm to a pixel here
  vec3 e1 = normalize(cross(ax, abs(ax.y) > 0.9 ? vec3(1, 0, 0) : vec3(0, 1, 0))), e2 = cross(ax, e1);
  float turn = atan(dot(nw, e2), dot(nw, e1)) / (2.0 * PI), along = vC.w + y;
  if(style > 4.0){                                // 13 strands side by side, each a row of beads 4 nm long; the rows climb as a three-start helix
    float pf = turn * 13.0, near = 1.0 - smoothstep(0.12, 0.34, px / 6.0), row = (along + pf * 12.0 / 13.0) / 4.0;
    vec2 q = 2.0 * abs(fract(vec2(pf, row)) - 0.5);
    col *= mix(0.86, 1.06 - 0.42 * pow(q.x, 3.0) - 0.22 * pow(q.y, 4.0), near);
  } else if(style > 2.0) col *= 0.80 + 0.36 * vnoise(P / 24.0);                     // a mitochondrion's mottled skin
  else { float near = 1.0 - smoothstep(0.2, 0.6, px / 8.0); col *= mix(0.95, 0.72 + 0.46 * vnoise(vec3(nw * 7.0 + 9.0) + ax * along / 260.0), near); }      // the filaments of a bundle
  if(inside) n = -n;
  if(face){
    vec2 k = vec2(0.5, 0.0); n = -mat3(uView) * normalize(vec3(cutDist(P + k.xyy) - cutDist(P - k.xyy), 0.0, cutDist(P + k.yyx) - cutDist(P - k.yyx)));
    vec2 q = vec2(dot(p - axis, e1), dot(p - axis, e2)) / 9.0;                      // a bundle's filaments, cut across
    col = vC.rgb * (style < 1.0 ? mix(0.85, 0.62 + 0.5 * smoothstep(0.42, 0.3, length(fract(q + vec2(0.5 * mod(floor(q.y), 2.0), 0.0)) - 0.5)), 1.0 - smoothstep(0.2, 0.6, px / 8.0)) : 0.85);
  }
  float z = clamp(dot(n, -normalize((uView * vec4(P, 1.0)).xyz)), 0.0, 1.0);
  col *= (0.36 + 0.74 * max(dot(n, normalize(vec3(-0.38, 0.58, 0.72))), 0.0)) * mix(0.45, 1.0, smoothstep(0.0, 0.62, z)) * (inside ? 0.6 : 1.0);
  col = hilite(excite(col, P), 0.0);
  o = vec4(haze(col, dist, length(P - uFocus), 0.90), alpha);
}`;

// Soft additive glow around self-lit particles.
export const haloFS = HEAD + SKY + `
in vec2 vUv; in vec3 vCenterV; in float vRad; in vec3 vMemN; in vec3 vColor; in vec3 vMisc; in float vCat;
uniform float uGlow;
out vec4 o;
void main(){
  float r2 = dot(vUv, vUv);
  if(r2 > 1.0 || vMisc.y < 0.5 || vMisc.y > 1.5) discard;
  float f = 1.0 - exp(-max(length(vCenterV) - uFog.x, 0.0) / uFog.y);
  float g = exp(-r2 * 4.5) - exp(-4.5);
  o = vec4(vColor * g * uGlow * (1.0 - 0.8 * f) * lightGain(vCat), 1.0);
}`;

// Neurotransmitter: every molecule's whole journey is a function of the one clock (kinetics.js), so it can be scrubbed.
// A molecule waits in the lumen, at its own place, until its own moment to leave. That moment comes from the pore's
// width alone (the release table uRel): glutamate crosses the lumen thousands of times faster than the pore lets it
// out, so which molecule leaves next is chance, and those still inside stay spread evenly. It then crosses the lumen
// and the pore by diffusion, which takes it a fraction of a microsecond, and spreads in the cleft from the pore's
// mouth as far as the time since allows: a Gaussian step sideways in each direction, and a random walk between the
// two membranes. A molecule that binds a receptor stops at its site when it gets there. No molecule is faded out.
// glutamate() in kinetics.js is the same sum in JavaScript.
export const transmitterVS = HEAD + CUT + `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec3 aBall;   // home position in the unit ball
layout(location=2) in vec4 aSeed;   // uniform, Gaussian pair, uniform
layout(location=3) in vec4 aBind;   // the receptor site this molecule binds (xyz) and the kind (0 none, 1 AMPA, 2 NMDA)
uniform vec4 uNT;        // ms since the pore opened (negative before), vesicle centre height, lumen radius, neck height
uniform vec4 uNT2;       // pore radius, cleft top, cleft bottom, ball radius
uniform vec4 uNT3;       // radius scale, ms to cross the pore, 2 D, ms at which an AMPA receptor lets go (negative: no receptors)
uniform float uRel[${REL_N}];   // ms at which exp(-L) of the glutamate is left, L = ${REL_MAX} (j / ${REL_N - 1})^2
uniform vec3 uNTCol;
uniform vec4 uVes; uniform mat3 uVesRot;      // the arriving vesicle's wander (as for the lipids)
` + SPHERE_OUT + `
// Where a molecule is across the gap a time dt after it set out a distance from below the top: a random walk between two walls.
float across(float dt, float w, float from){
  float n3 = sqrt(-2.0 * log(max(w, 1e-4))) * cos(6.2831853 * fract(w * 97.13)), h = uNT2.y - uNT2.z;
  float m = mod(from + sqrt(uNT3.z * dt) * abs(n3), 2.0 * h);
  return uNT2.y - (m < h ? m : 2.0 * h - m);
}
void main(){
  float e = aSeed.x;
  float L = -log(max(1e-6, 1.0 - e)), x = min(${(REL_N - 1.001).toFixed(3)}, ${(REL_N - 1).toFixed(1)} * sqrt(L / ${REL_MAX.toFixed(1)}));
  int i = int(x);
  float dt = uNT.x - mix(uRel[i], uRel[i + 1], x - float(i));      // ms since this molecule left the lumen
  float sd = aSeed.w * 100.0, t = uTime;
  vec3 jig = vec3(sin(t * 2.1 + sd), sin(t * 1.7 + sd * 1.3 + 1.0), sin(t * 2.6 + sd * 0.7 + 2.0));
  // each wanders through the whole lumen: its place in the ball is turned about two axes at its own rates
  float sw = t * 0.5 * (aSeed.w - 0.5) + sd, tw = t * 0.37 * (fract(sd * 0.137) - 0.5) + 0.7 * sd;
  vec3 b = vec3(aBall.x * cos(sw) - aBall.z * sin(sw), aBall.y, aBall.x * sin(sw) + aBall.z * cos(sw));
  b = vec3(b.x, b.y * cos(tw) - b.z * sin(tw), b.y * sin(tw) + b.z * cos(tw));
  vec3 pos = vec3(uVes.x, uNT.y, uVes.z) + uVesRot * (b * uNT.z + jig * 0.32);
  // its own way across the lumen to the pore takes about as long as the pore itself
  vec2 q = aSeed.yz / max(1.0, length(aSeed.yz) / 1.5) * uNT2.x * 0.5;
  vec3 mouth = vec3(q.x, uNT2.y, q.y);
  if(uNT.x >= 0.0 && dt > -uNT3.y){
    if(dt < 0.0) pos = mix(pos, vec3(q.x, 2.0 * uNT.w, q.y), 1.0 + dt / uNT3.y);
    else if(dt < uNT3.y) pos = mix(vec3(q.x, 2.0 * uNT.w, q.y), mouth, dt / uNT3.y);
    else {
      float t0 = dt - uNT3.y, from = 0.0; vec2 o = q;
      bool bound = false; float pull = 0.0;
      if(aBind.w > 0.5 && uNT3.w > 0.0){
        float ta = dot(aBind.xz, aBind.xz) / (uNT3.z * dot(aSeed.yz, aSeed.yz));     // ms from the pore's mouth to the site
        float off = aBind.w < 1.5 ? uNT3.w : 1e9;
        o = vec2(0.0);
        if(t0 >= ta && uNT.x < off) bound = true;
        else if(t0 >= ta){ t0 = uNT.x - off; o = aBind.xz; from = uNT2.y - aBind.y; }
        else pull = smoothstep(0.6, 1.0, t0 / ta);
      }
      if(bound) pos = aBind.xyz + jig * 0.08;
      else {
        float s = sqrt(uNT3.z * t0), y = across(t0, aSeed.w, from);
        pos = vec3(o.x + s * aSeed.y, mix(y, aBind.y, pull), o.y + s * aSeed.z) + jig * 0.3 * (1.0 - pull);
      }
    }
  }
  float rad = uNT2.w * uNT3.x;
  vec4 vc = uView * vec4(pos, 1.0);
  vRad = rad; vUv = aCorner; vCenterV = vc.xyz; vColor = uNTCol * (0.85 + 0.3 * aSeed.w); vMemN = vec3(0.0);
  vMisc = vec3(0.0, 1.0, 0.0); vCat = 7.0; vFade = 1.0;
  vc.xy += aCorner * rad;
  gl_Position = cutDist(pos) < -0.2 ? vec4(2.0, 2.0, 2.0, 1.0) : uProj * vc;
}`;

// The membranes beyond the patch that is drawn lipid by lipid.
export const sheetVS = HEAD + `
layout(location=0) in vec2 aXZ;
uniform float uY;
out vec3 vW;
void main(){ vW = vec3(aXZ.x, uY, aXZ.y); gl_Position = uProj * uView * vec4(vW, 1.0); }`;

export const sheetFS = HEAD + CUT + SKY + `
in vec3 vW;
uniform vec3 uSheetCol;
uniform float uGrain;
uniform vec4 uFoot;      // in vitro: the cell's footprint on the glass (centre x, z, radius), and this sheet's category
out vec4 o;
void main(){
  if(cutDist(vW) < 0.0) discard;
  if(uFoot.z > 0.0 && length(vW.xz - uFoot.xy) > uFoot.z) discard;
  float dist = length(vW - uCamPos);
  // A hint of headgroups that dissolves with distance.
  vec2 g = vW.xz / uGrain; g.x += 0.5 * floor(g.y);
  vec2 id = floor(g), c = fract(g) - 0.5 - 0.5 * (vec2(h2(id), h2(id + 17.0)) - 0.5);      // as uneven as the lipids are
  float px = max(fwidth(g.x), fwidth(g.y)), dots = (smoothstep(0.5, 0.15, length(c)) - 0.35) * (1.0 - smoothstep(0.25, 0.6, px));
  // Lit like the headgroups it stands in for, so the drawn patch melts into it. Seen along the sheet, each headgroup
  // hides the lower half of the one behind, and what shows faces halfway between straight up and the eye. Seen from
  // above, the dark gaps between them show too.
  float side = uCamPos.y > vW.y ? 1.0 : -1.0; vec3 v = normalize(uCamPos - vW), n = mat3(uView) * normalize(v + vec3(0.0, side, 0.0));
  float diff = max(dot(n, normalize(vec3(-0.38, 0.58, 0.72))), 0.0);
  vec3 col = uSheetCol * (0.36 + 0.74 * diff) * mix(0.98, 0.70, smoothstep(0.0, 0.8, abs(v.y))) * (1.0 + 0.3 * dots);
  o = vec4(haze(hilite(excite(col, vW), uFoot.w), dist, length(vW - uFocus), 1.0), 1.0);
}`;

export const skyVS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export const skyFS = HEAD + SKY + `
out vec4 o;
void main(){
  vec3 c = backdrop(viewDir(), 1.0);
  c += (h2(gl_FragCoord.xy) - 0.5) / 255.0;
  o = vec4(c, 1.0);
}`;

// ---- in vitro ------------------------------------------------------------------------------------
// The evanescent field as a glow in the medium: the exact line integral of exp(-height/depth)
// along each view ray, so it thickens toward the glass and when you look along the surface.
export const glowFS = HEAD + SKY + `
uniform vec3 uGlow;      // ray length, brightness scale, strength
out vec4 o;
void main(){
  vec3 d = viewDir();
  float h0 = uCamPos.y - uTIR.x, t0 = 0.0, t1 = uGlow.x;
  if(abs(d.y) > 1e-5){ float tg = -h0 / d.y; if(d.y > 0.0) t0 = max(t0, tg); else t1 = min(t1, tg); }
  else if(h0 < 0.0) discard;
  if(t1 <= t0) discard;
  float ha = h0 + d.y * t0, hb = h0 + d.y * t1, k = uTIR.y, len;
  if(k < 1e-7) len = t1 - t0;
  else if(abs(d.y) < 1e-4) len = (t1 - t0) * exp(-ha * k);
  else len = abs(exp(-ha * k) - exp(-hb * k)) / (k * abs(d.y));
  float g = 1.0 - exp(-len * uTIR.z / uGlow.y);
  o = vec4(EXC * g * uGlow.z * lightGain(11.0), 1.0);
}`;

// A flat panel carrying the light field: either the top of the glass, or a vertical slice through
// glass and cell on the faces of the cutaway. The slice shows the real wave: plane waves arriving
// and reflecting inside the glass, and above it a wave that only runs sideways and fades upward.
export const fieldVS = HEAD + `
uniform vec3 uO, uA, uB;
out vec3 vW; out vec2 vC;
void main(){
  vC = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vW = uO + uA * vC.x + uB * vC.y;
  gl_Position = uProj * uView * vec4(vW, 1.0);
}`;

export const fieldFS = HEAD + SKY + `
in vec3 vW; in vec2 vC;
uniform vec4 uWave;      // kx, ky in glass, ky in the cell (0 when evanescent), phase shift on reflection
uniform vec4 uWave2;     // reflection amplitude, slice (1) or glass top (0), strength, footprint brightness
uniform vec4 uIrm;       // reflection camera: phase per nm of height, phase at the cell membrane, on (1) or off, membrane height above the glass
uniform vec3 uIrmCol;
out vec4 o;
void main(){
  float ph = uWave.x * vW.x - uTime * 2.4, dist = length(vW - uCamPos);
  float f = 1.0 - exp(-max(dist - uFog.x, 0.0) / uFog.y);
  if(uWave2.y < 0.5){
    // Top of the coverslip: faint glass, a measuring grid, and the laser's footprint sweeping across.
    float r = length(vW.xz);
    if(r > 1.1e7) discard;
    float sp = spot(vW.xz);
    float crest = 0.5 + 0.5 * cos(ph);
    float fine = exp(-dist / 900.0);
    vec2 g = abs(fract(vW.xz / 100.0 + 0.5) - 0.5) * 100.0;
    float grid = (1.0 - smoothstep(0.0, 1.2 + dist * 0.004, min(g.x, g.y))) * fine;
    // A coarser grid, one micrometre to the square, takes over as the camera pulls back.
    vec2 g2 = abs(fract(vW.xz / 1000.0 + 0.5) - 0.5) * 1000.0;
    float coarse = (1.0 - smoothstep(0.0, 6.0 + dist * 0.003, min(g2.x, g2.y))) * (1.0 - fine) * exp(-dist / 60000.0);
    vec3 add = EXC * uTIR.z * sp * uWave2.w * (0.07 + 0.16 * mix(0.5, crest, fine)) * uWave2.z * lightGain(11.0) + vec3(0.5, 0.7, 0.9) * (grid * 0.10 + coarse * 0.03);
    float a = 0.10 * (1.0 - f);
    o = vec4(vec3(0.55, 0.72, 0.85) * a * 0.5 + add * (1.0 - f), a);
    return;
  }
  float y = vW.y - uTIR.x, e;
  if(y < 0.0) e = cos(ph + uWave.y * y) + uWave2.x * cos(ph - uWave.y * y - 2.0 * uWave.w);
  else if(uWave.z > 0.0) e = (1.0 + uWave2.x) * cos(ph + uWave.z * y);
  else e = 2.0 * cos(uWave.w) * exp(-y * uTIR.y * 0.5) * cos(ph - uWave.w);
  e *= 0.5;
  // Time-averaged intensity: fringes inside the glass, pure exponential decay above it.
  float mean = y < 0.0 ? 0.25 * (1.0 + uWave2.x * uWave2.x + 2.0 * uWave2.x * cos(2.0 * uWave.y * y + 2.0 * uWave.w))
                       : (uWave.z > 0.0 ? uTIR.z : uTIR.z * exp(-y * uTIR.y));
  // Ruler: a line at each multiple of the penetration depth.
  float tick = 0.0;
  if(y > 0.0 && uTIR.y > 0.0){ float m = y * uTIR.y; float px = fwidth(m); tick = (1.0 - smoothstep(px, 2.5 * px, abs(fract(m + 0.5) - 0.5))) * step(m, 4.5) * step(0.5, m); }
  // Level lines for the reflection camera: solid where a small piece of membrane would look
  // brightest, dotted where it would look darkest, for the first cycle and a half above the cell membrane.
  float lev = 0.0;
  if(uIrm.z > 0.5 && y > uIrm.w + 3.0){
    float m = (uIrm.y + uIrm.x * (y - uIrm.w)) / 6.2831853, px = fwidth(m), n = uIrm.x * (y - uIrm.w) / 6.2831853;
    float br = 1.0 - smoothstep(px, 2.5 * px, abs(fract(m + 0.5) - 0.5));
    float dk = (1.0 - smoothstep(px, 2.5 * px, abs(fract(m) - 0.5))) * step(0.5, fract(length(vW.xz) / max(4.0, dist * 0.018)));
    lev = (br + 0.8 * dk) * step(n, 1.55);
  }
  float edge = (1.0 - smoothstep(0.55, 1.0, vC.x)) * smoothstep(0.0, 0.1, vC.y) * (1.0 - smoothstep(0.8, 1.0, vC.y));
  float k = edge * uWave2.z;
  if(y < 0.0){
    // Inside the glass: a pale slab with the incoming and reflected beams crossing in it.
    float a = 0.5 * k;
    o = vec4(vec3(0.20, 0.27, 0.33) * a + EXC * (mean * 0.30 + 0.16 * e) * k * lightGain(11.0), a);
  } else {
    float surf = 1.0 - smoothstep(0.0, 2.0 * fwidth(y), y);
    o = vec4((EXC * mean * (0.95 + 0.45 * e) * lightGain(11.0) + vec3(0.75, 0.92, 1.0) * (tick * 0.55 + surf * 0.8) + uIrmCol * lev * 0.5) * k, 0.0);
  }
}`;

// Dish, coverslip, objective and cells.
export const meshVS = HEAD + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aInst;
out vec3 vN; out vec3 vW; out vec4 vCol;
void main(){
  vW = aPos * aInst.w + aInst.xyz; vN = aNrm; vCol = aCol;
  gl_Position = uProj * uView * vec4(vW, 1.0);
}`;

export const meshFS = HEAD + `
in vec3 vN; in vec3 vW; in vec4 vCol;
uniform vec3 uMesh;      // alpha scale, shininess, additive glow
out vec4 o;
void main(){
  vec3 v = normalize(uCamPos - vW), n = normalize(vN);
  if(dot(n, v) < 0.0) n = -n;
  if(uMesh.z > 0.0){      // light, drawn over the lens it passes through: it tints what is behind it and cannot wash it out to white
    float g = clamp(vCol.a * uMesh.z * (0.35 + 0.65 * pow(1.0 - dot(n, v), 2.0)), 0.0, 1.0);
    o = vec4(vCol.rgb * g * lightGain(12.0), g); return;
  }
  vec3 L = normalize(vec3(0.35, 0.8, 0.5));
  float diff = max(dot(n, L), 0.0) * 0.7 + 0.25 * abs(n.y) + 0.22;
  float spec = pow(max(dot(n, normalize(L + v)), 0.0), 40.0) * uMesh.y;
  float rim = pow(1.0 - dot(n, v), 3.0);
  float a = clamp(vCol.a * uMesh.x * (1.0 + 1.2 * rim), 0.0, 1.0);
  o = vec4(hilite(vCol.rgb * diff + spec, 0.0) * a, a);
}`;

// Laser beams as glowing lines that never get thinner than a few pixels.
export const beamVS = HEAD + `
layout(location=0) in vec3 aA;
layout(location=1) in vec3 aB;
layout(location=2) in vec4 aP;     // side, end, width, strength
layout(location=3) in vec3 aC;
out float vS; out vec4 vCol;
void main(){
  vec3 a = (uView * vec4(aA, 1.0)).xyz, b = (uView * vec4(aB, 1.0)).xyz;
  vec3 p = mix(a, b, aP.y);
  vec2 dir = normalize(b.xy / max(-b.z, 1.0) - a.xy / max(-a.z, 1.0) + 1e-9);
  float thin = 0.0035 * abs(p.z), w = max(aP.z, thin);
  p.xy += vec2(-dir.y, dir.x) * w * aP.x;
  // Up close the real beam is wider than the screen; let it thin to a faint wash.
  vS = aP.x; vCol = vec4(aC, aP.w * clamp(thin / aP.z, 0.1, 1.0));
  gl_Position = uProj * vec4(p, 1.0);
}`;

export const beamFS = `#version 300 es
precision highp float;
in float vS; in vec4 vCol;
uniform float uBeam, uHi;
out vec4 o;
void main(){ float g = vCol.a * uBeam * exp(-vS * vS * 3.5); o = vec4(vCol.rgb * g * (uHi < 0.5 ? 1.0 : abs(uHi - 11.0) < 0.5 ? 1.8 : 0.22), g); }`;

// Thin additive lines, for the ensemble of outlines in the inference view.
export const lineVS = HEAD + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
out vec4 vCol;
void main(){ vCol = aCol; gl_Position = uProj * uView * vec4(aPos, 1.0); }`;
export const lineFS = `#version 300 es
precision highp float;
in vec4 vCol; out vec4 o;
void main(){ o = vec4(vCol.rgb * vCol.a, 0.0); }`;
