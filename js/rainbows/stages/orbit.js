// Stage 1: the Earth in sunlight. Units are Earth radii; sunlight travels along +x.
import { V, DEG, sstep } from '../gl.js';
import * as O from '../optics.js';
import { WARM, wavefrontSheets, coneDir, crestNote } from './common.js';
const EARTH_R = 6.371e6, CREST = 1.05;      // the Earth's radius in metres; drawn crest spacing, in Earth radii

let prog = null, map = null;
// Where you stand: 24.8° N, 82° E, in the north of India, at the hour when the Sun is S.sun degrees above the
// horizon. The Sun is over the equator, west of you: it is late afternoon in March. The Earth turns about its poles
// (the y axis), so the land turns with you and you stay on it.
const SLAT = 0.42, CLAT = Math.sqrt(1 - SLAT * SLAT);
export const HOME = { lat: Math.asin(SLAT) / DEG, lon: 82 };
const lon = S => Math.asin(Math.min(1, Math.sin(S.sun * DEG) / CLAT));
const place = S => { const l = lon(S); return [-CLAT * Math.sin(l), SLAT, CLAT * Math.cos(l)]; };
// the longitude that faces the z axis: a point's longitude is this and its angle east of that axis
const facing = S => HOME.lon * DEG + lon(S);
// the latitude and longitude, in degrees, of the land under a point of the globe (for the tests, as the shader does it)
export const mapAt = (p, S) => ({ lat: Math.asin(p[1]) / DEG, lon: ((Math.atan2(p[0], p[2]) + facing(S)) / DEG + 540) % 360 - 180 });
export { place };
const lit = p => !(p[1] * p[1] + p[2] * p[2] < 1 && p[0] > -Math.sqrt(1 - p[1] * p[1] - p[2] * p[2]));

export default {
  id: 'orbit', name: 'Orbit', scale: '10 000 km', scaleNote: 'Earth is 12 742 km across', modes: true, focus: true,
  controls: ['focus', 'mode', 'sun'], bloom: 1.1, exposure: 1.0,
  cam: { type: 'orbit', target: [0, 0, 0], yaw: 0.3, pitch: 0.22, dist: 5.6, fov: 34, sway: 0.05,
    lim: { yaw: [-0.9, 1.15], pitch: [-0.45, 0.8], dist: [3.0, 8.5] } },
  portal: place,
  // The Sky scene (metres, y up, facing away from the Sun) stands on the globe where you are.
  embed(S) {
    const Y = place(S), Hz = V.norm(V.mad([1, 0, 0], Y, -Y[0])), Z = V.mul(Hz, -1);
    return { o: Y, s: 1 / 6.371e6, X: V.cross(Y, Z), Y, Z };
  },

  caption(S) {
    if (S.focus === 'eye') return { title: 'Only nearby sunlight makes your rainbow',
      body: 'Sunlight falls all over the Earth, but you see only the light that arrives right around you. The rainbow always appears opposite the Sun, as a circle 42° out from the line from the Sun through your head.' };
    return S.mode === 'wave'
      ? { title: 'Sunlight arrives as flat waves',
        body: 'The Sun is 150 million kilometers away, so by the time the light reaches us the wave crests are flat sheets, all facing the same way. Every drop is lit from the same direction, so millions of separate drops send light back at the same angle.' }
      : { title: 'Sunlight arrives in parallel',
        body: 'The Sun is 150 million kilometers away, so its light reaches the Earth as parallel rays, all traveling the same way to within half a degree. Every raindrop is lit from exactly the same direction. Lower the Sun and see where you must stand.' };
  },
  readout(S) {
    return `<dl><dt>Sun above your horizon</dt><dd>${S.sun.toFixed(1)}°</dd>
<dt>Distance to the Sun</dt><dd>149.6 million km</dd>
<dt>Light's travel time</dt><dd>8 min 19 s</dd>
<dt>Rays parallel to within</dt><dd>0.53°</dd></dl>
<p>Not to scale: the rainbow is drawn far too big, and the air far too thick.</p>${S.mode === 'wave' ? crestNote(CREST * EARTH_R) : ''}`;
  },
  labels(S) {
    const p = place(S);
    return [
      { p: [0.62, -0.34, 0.71], text: 'Night', cls: 'big' },
    ];
  },

  init(R) {
    // The land is NASA's Blue Marble with the sea of one color (README says how it was made). Until it has come, the
    // globe is all sea and cloud; then the land comes up over a third of a second.
    const gl = R.gl; map = { tex: gl.createTexture(), at: null };
    gl.bindTexture(gl.TEXTURE_2D, map.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([9, 38, 84, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, map.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); map.at = performance.now();
    };
    img.src = new URL('../../../rainbows/earth.jpg', import.meta.url).href;
    prog = R.rayProgram(`
vec3 stars(vec3 d){ vec3 p = d*110.0, id = floor(p), f = fract(p)-0.5; float r = hash3(id);
  return vec3(0.8,0.88,1.0)*smoothstep(0.16, 0.0, length(f))*step(0.975, r)*(r-0.97)*45.0; }
uniform float uLon, uLand, uPx; uniform vec3 uPlace; uniform sampler2D uMap;
const float PI = 3.14159265;
// The air scatters sunlight, short wavelengths most. TAU is its optical depth straight up at the wavelengths the three
// colors of the screen stand for (650, 550 and 450 nm). It thins with height by e in HA, which is drawn 16 times too
// thick (the page says so) with the depth straight up unchanged.
const float HA = 0.021; const vec3 TAU = vec3(0.049, 0.097, 0.221);
// how much air lies between a point and the Sun, against straight up from the ground. mu: the Sun's height (a sine)
float airTo(float r, float mu){
  float level = sqrt(PI*0.5/HA), up = exp(-(r-1.0)/HA)/(abs(mu) + 1.0/level);
  if(mu >= 0.0) return up;
  float low = r*sqrt(max(1.0-mu*mu, 0.0));                 // the lowest point on the way, past which the air is met again
  return 2.0*level*exp(-(low-1.0)/HA) - up;
}
// How much of each color of the sunlight is left on arriving there. Ozone, in a layer about 22 km up, takes some of the
// middle and long wavelengths on a slanting way in. Without it the air along the edge of night would come out green.
const vec3 OZONE = vec3(0.022, 0.034, 0.002);
vec3 left(float r, float mu){
  float o = 1.0/sqrt(mu*mu + 0.0069); if(mu < 0.0) o = 24.0 - o;
  return exp(-TAU*airTo(r, mu) - OZONE*o);
}
// whether the Sun is seen from there: the Earth's shadow, with a soft edge as thick as the lowest air
float sunlit(float r, float mu){ return mu >= 0.0 ? 1.0 : smoothstep(0.994, 1.004, r*sqrt(max(1.0-mu*mu, 0.0))); }
// what the air along ro + rd t adds, from a to b; and thin, what it lets through
vec3 air(vec3 ro, vec3 rd, float a, float b, vec3 toSun, out vec3 thin){
  const int N = 12; float ds = (b-a)/float(N), seen = 0.0; vec3 sum = vec3(0.0);
  for(int i=0;i<N;i++){
    vec3 P = ro + rd*(a + (float(i)+0.5)*ds); float rr = length(P), d = exp(-max(rr-1.0, 0.0)/HA)*ds/HA;
    seen += d*0.5;
    float mu = dot(P, toSun)/rr, on = sunlit(rr, mu);
    if(on > 0.0) sum += on*d*TAU*exp(-TAU*seen)*left(rr, mu);
    seen += d*0.5; }
  thin = exp(-TAU*seen);
  float c = dot(rd, toSun);
  return sum*(1.0+c*c)*0.42; }                             // (3/16π of the sunlight falling on it, which is π times 2.2)
void main(){ vec3 ro = uEye, rd = rayDir(); vec3 toSun = vec3(-1.0,0.0,0.0);
  float sd = max(dot(rd,toSun),0.0);
  vec3 col = stars(rd) + vec3(0.004,0.006,0.014) + vec3(1.0,0.82,0.6)*(pow(sd,6.0)*0.10 + pow(sd,60.0)*0.5 + pow(sd,900.0)*40.0);
  float b = dot(ro,rd), cc = dot(ro,ro), h = b*b-cc+1.0, depth = 1.0;
  const float TOP = 1.0 + HA*6.0; float ht = b*b-cc+TOP*TOP, t0 = 0.0, t1 = 0.0; vec3 thin = vec3(1.0);
  if(ht > 0.0){ t0 = max(-b-sqrt(ht), 0.0); t1 = max(-b+sqrt(ht), 0.0); }
  if(h > 0.0 && b < 0.0){
    t1 = -b-sqrt(h);
    vec3 n = ro + rd*t1;
    // the map turns with the Earth. Its two edges meet at 180°, so the step from one pixel to the next is taken round the seam.
    float az = atan(n.x, n.z) + uLon; vec2 uv = vec2(az/(2.0*PI)+0.5, 0.5-asin(clamp(n.y,-1.0,1.0))/PI), gx = dFdx(uv), gy = dFdy(uv);
    gx.x -= floor(gx.x+0.5); gy.x -= floor(gy.x+0.5);
    vec3 surf = textureGrad(uMap, uv, gx, gy).rgb;
    float sea = smoothstep(0.02, 0.05, surf.b-surf.r)*step(surf.r, 0.03), lat = abs(asin(n.y))/PI*180.0;
    surf = mix(vec3(0.0027,0.0194,0.0887), surf, uLand);
    vec3 m = vec3(cos(az)*length(n.xz), n.y, sin(az)*length(n.xz));
    // finer detail in the land and the clouds, brought in as you come close enough to resolve it,
    // so that the ground does not go flat and featureless on the way down
    float alt = max(length(ro)-1.0, 0.0), fd = 0.0, cd = 0.0, sc = 14.0;
    for(int i=0;i<4;i++){
      float w = smoothstep(10.0/sc, 2.5/sc, alt);
      if(w > 0.0){ fd += w*(fbm(m*sc+11.0)-0.5); cd += w*(fbm(m*sc*1.3+vec3(5.0,0.0,9.0))-0.5); }
      sc *= 5.0; }
    surf *= mix(1.0 + 1.1*fd, 1.0, sea);
    // Cloud, carried and drawn out by the winds: most near the equator and in the storms near 55°, least near 25°, where the deserts are.
    vec3 q = m*vec3(2.2,3.6,2.2) + vec3(17.3,5.9,11.4); q += 0.9*vec3(fbm(q+3.0)-0.5, 0.6*(fbm(q+19.0)-0.5), fbm(q+37.0)-0.5);
    float wet = 0.10*exp(-pow((lat-4.0)/9.0, 2.0)) + 0.13*exp(-pow((lat-56.0)/14.0, 2.0)) - 0.10*exp(-pow((lat-24.0)/9.0, 2.0));
    float cl = smoothstep(0.62, 0.95, fbm(q) + 0.42*fbm(q*3.1+vec3(0.0,0.0,5.0)) + 0.30*(fbm(m*21.0+q*2.0)-0.5) - 0.10 + wet + 0.22*cd);
    // coming down on the place where you stand, the cloud parts ahead of you: the clearing is always
    // about as wide as the view, so it is never seen as a hole, and the land below is what the Sky scale shows
    cl *= 1.0 - smoothstep(0.25, 0.01, alt)*exp(-pow(distance(n, uPlace)/max(alt*2.0, 1e-6), 2.0));
    float mu = dot(n,toSun);
    // sunlight reddens on its long way through the air near sunset; and the lit sky lights the ground
    vec3 sun = 2.2*left(1.0, mu)*smoothstep(-0.004, 0.012, mu), sky = 2.2*TAU*0.45*smoothstep(-0.12, 0.35, mu);
    surf = mix(surf, vec3(0.80), cl*0.92);
    col = surf*(sun*max(mu,0.0) + sky);
    // the Sun's image in the sea, spread out by waves: by how many of their faces are tilted to send it here, in a wind
    // of 7 m/s, the oceans' average (Cox and Munk 1954: the mean square slope is 0.003 + 0.00512 times the wind), and what a face reflects,
    // less what the haze over the sea takes on the way in and out (an optical depth of 0.13)
    vec3 hv = normalize(toSun-rd); float tilt = max(dot(n,hv), 0.2), t2 = tilt*tilt, wavy = 0.0388;
    float up = max(dot(n,-rd), 0.15), shine = (0.02 + 0.98*pow(1.0-max(dot(hv,toSun),0.0), 5.0))*exp(-0.13*(1.0/max(mu,0.05) + 1.0/up));
    col += sun*shine*exp(-(1.0-t2)/(t2*wavy))/(4.0*wavy*t2*t2*up)*smoothstep(0.0,0.05,mu)*sea*(1.0-cl);
    depth = depthOf(n);
  }
  if(t1 > t0){ vec3 add = air(ro, rd, t0, t1, toSun, thin); col = col*thin + add; }
  // the pixels the edge of the globe runs through show some of the globe and some of the air past it
  if(h > 0.0 && b < 0.0){
    float in1 = (1.0 - sqrt(max(1.0-h, 0.0)))/max(-b*2.0/(uPx*uProj.y), 1e-7);
    if(in1 < 1.0){ vec3 past = air(ro, rd, t0, max(-b+sqrt(ht), 0.0), toSun, thin); col = mix(past, col, in1); }
  }
  o = vec4(col*uFade, 1.0); gl_FragDepth = depth; }`);
  },

  draw(R, S, T) {
    const gl = R.gl, f = S.focus, p = place(S);
    gl.useProgram(prog.p); R.setRayUniforms(prog, T);
    gl.uniform1f(prog.u.uLon, facing(S)); gl.uniform1f(prog.u.uPx, R.H); gl.uniform3fv(prog.u.uPlace, p); gl.uniform1f(prog.u.uLand, map.at === null ? 0 : sstep(0, 330, performance.now() - map.at));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, map.tex); gl.uniform1i(prog.u.uMap, 0);
    R.fullscreen(prog, 'opaque');
    const dim = f === 'eye' ? 0.18 : 1;
    if (S.mode === 'wave') {
      wavefrontSheets(R, [-6.6, 0, 0], [1, 0, 0], 1.9, CREST, 13, (T * 0.4) % 1, WARM, 0.2 * dim, lit, 4);
      R.flushLines();
    } else {
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const y = i * 0.62 + (j & 1) * 0.2, z = j * 0.62, r2 = y * y + z * z;
        const x1 = r2 < 1 ? -Math.sqrt(1 - r2) : 7;
        R.seg([-7, y, z], [x1, y, z], WARM, 0.04 * dim, 1.2, 0.32 * dim, (i * 7 + j * 3) * 0.37);
      }
      R.flushLines({ dash: [1.5, T * 1.6, 0.4] });
    }
    // Everything drawn at your spot is a diagram mark, sized for the whole-Earth view. Diving toward
    // it, the marks fade out before they can swell to fill the screen.
    const far = sstep(0.45, 1.6, V.len(V.sub(R.view.eye, p)));
    // the light that reaches you
    const a = (f === 'sun' ? 0.25 : 1) * far;
    for (let k = 0; k < 6; k++) {
      const q = [p[0], p[1] + Math.cos(k) * 0.035, p[2] + Math.sin(k) * 0.035];
      R.seg([-7, q[1], q[2]], q, WARM, 0.1 * a, 1.8, 0.9 * a, k * 0.3);
    }
    R.flushLines({ dash: [1.5, T * 1.6, 0.5] });
    R.seg(p, V.mad(p, [1, 0, 0], 0.75), [0.7, 0.8, 1], 0.6 * a, 1.3, 0.1 * a);
    R.flushLines({ dash: [0.06, 0, 0.5] });
    // your rainbow: the 42° cone about the antisolar direction, where it clears the horizon
    [[660, 0.515], [550, 0.5], [450, 0.485]].forEach(([l, rad]) => {
      const th = O.bowAngle(O.nWater(l)), col = O.wlRGB(l); let prev = null;
      for (let i = 0; i <= 96; i++) {
        const d = coneDir([1, 0, 0], th, i / 96 * 2 * Math.PI), q = V.dot(d, p) > 0.02 ? V.mad(p, d, rad) : null;
        if (prev && q) R.seg(prev, q, col, 0.95 * a, 2.2); prev = q;
      }
    });
    R.flushLines();
    // where you stand: a small dot just clear of the ground, inside a ring lying on the ground
    const e1 = V.norm(V.cross(p, [0, 1, 0])), e2 = V.cross(p, e1);
    R.arc(V.mul(p, 1.004), e1, e2, 0.045, 0, 2 * Math.PI, [1, 1, 1], 0.75 * far, 1.4, 40);
    R.flushLines();
    R.pt(V.mul(p, 1.012), [1, 1, 1], 1.1 * far, 0.011); R.flushPoints({ minPx: 3.5 });
  },
};
