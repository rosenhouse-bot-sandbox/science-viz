// Checks the engine as it is drawn: the distance functions in js/engine/shaders.js, run on a graphics context and read
// back as numbers. Two solid parts never share space, through the whole cycle; the rod can swing on its wrist pin; and
// what should be held is touched by what holds it.
//
//   node tests/engine/solids.mjs            (about a minute; it needs the browser, but draws no picture)
import { findChromium, serve, SOFT_GL } from '../lib/serve.mjs';
import { WORLD_FS } from '../../js/engine/shaders.js';
import * as M from '../../js/engine/model.js';

let fails = 0;
const ok = (cond, what) => { if (!cond) { fails++; console.log('FAIL ' + what); } else console.log('ok   ' + what); };

// Every function of the shader but main(), then a main() that works out two parts' distances at a grid of points in a box
// and keeps the deepest point that is inside both (or, with uMode 1, the nearest point of one to the other).
const HEAD = WORLD_FS.slice(0, WORLD_FS.indexOf('void main(){')).replace('layout(location = 1) out vec4 o2;', '');
const PARTS = {      // engine frame, m
  piston: 'pistonD(q, py)', wrist: 'wristD(q, py)', rod: 'rodD(q, py, pin)', crank: 'crankD(p, xl, pin)', block: 'blockD(p)', head: 'headD(p).x', cover: 'coverD(p)', bearings: 'bearD(p)', cams: 'camD(p, phi)', valves: 'valveD(p, phi)', plug: 'plugD(p, xl)', injector: 'injectorD(p, xl)',
  body: 'bodyD(c)', arms: 'armD(vec3(c.xy, abs(c.z)))', rubber: 'rubberD(vec3(c.xy, abs(c.z)))', rails: 'max(railD(c), abs(abs(c.z) - 0.417) - 0.046)',
};
const names = Object.keys(PARTS);
const FS = `${HEAD}
uniform vec3 uLo, uHi; uniform ivec3 uN; uniform int uA, uB;
vec3 toC(vec3 e){ return vec3(EO.x - e.x, e.y + EO.y, -e.z); }
float part(int k, vec3 p){
  float xl; float j = cylOf(p.x, xl), phi = phiOf(j), py = pinY(phi); vec2 pin = CR * vec2(cos(radians(phi)), -sin(radians(phi))); vec3 q = vec3(xl, p.yz), c = toC(p);
  ${names.map((n, i) => `if (k == ${i}) return ${PARTS[n]};`).join('\n  ')}
  return 1e3;
}
void main(){
  ivec2 f = ivec2(gl_FragCoord.xy); int n = f.x + f.y * int(uRes.x); if (n >= uN.x * uN.y * uN.z) { o = vec4(1e3, 1e3, 0., 0.); return; }
  ivec3 i = ivec3(n % uN.x, (n / uN.x) % uN.y, n / (uN.x * uN.y));
  vec3 p = mix(uLo, uHi, (vec3(i) + .5) / vec3(uN));
  o = vec4(part(uA, p), part(uB, p), float(n), 1.);
}`;

const { base, close } = await serve({ at: 'index.html' });
const browser = await findChromium().launch({ args: SOFT_GL }), page = await browser.newPage();
await page.goto(base);
await page.evaluate(({ FS, names }) => {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2'), S = 512; if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
  const prog = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }'], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, S, S);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.useProgram(prog); gl.viewport(0, 0, S, S); const u = (n) => gl.getUniformLocation(prog, n), buf = new Float32Array(S * S * 4);
  // the points of a box in both parts: how deep the deepest is (m), where, and how near the two parts come outside each other
  window.probe = (a, b, phi4, lo, hi, n) => {
    gl.uniform2f(u('uRes'), S, S); gl.uniform1f(u('uPhi'), (phi4 + 360) % 720); gl.uniform3fv(u('uLo'), lo); gl.uniform3fv(u('uHi'), hi); gl.uniform3i(u('uN'), ...n); gl.uniform1i(u('uA'), names.indexOf(a)); gl.uniform1i(u('uB'), names.indexOf(b));
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, S, S, gl.RGBA, gl.FLOAT, buf);
    let deep = 0, at = null, touch = 1e9, inA = 0;
    for (let i = 0; i < n[0] * n[1] * n[2]; i++) {
      const da = buf[4 * i], db = buf[4 * i + 1], d = -Math.max(da, db); if (da < 0) inA++;
      if (d > deep) { deep = d; at = [i % n[0], Math.floor(i / n[0]) % n[1], Math.floor(i / (n[0] * n[1]))].map((v, k) => lo[k] + (hi[k] - lo[k]) * (v + .5) / n[k]); }
      if (da <= 0) touch = Math.min(touch, db);
    }
    return { deep, at, touch, inA };
  };
  window.values = (a, b, phi4, lo, hi, n) => { window.probe(a, b, phi4, lo, hi, n); return [...Array(n[0] * n[1] * n[2])].map((_, i) => buf[4 * i]); };
}, { FS, names });
const probe = (...a) => page.evaluate((a) => window.probe(...a), a), mm = (v) => (v * 1e3).toFixed(1) + ' mm';

// ---- no two parts share space. Cylinder 4 is looked at through its whole cycle, which is every cylinder's in turn.
const X4 = M.X4, box = (x, y0, y1, z) => [[X4 - x, y0, -z], [X4 + x, y1, z], [48, 84, 64]];
const PAIRS = [      // [one, other, box, how far they may overlap (m), why]
  ['piston', 'block', box(0.046, 0.02, 0.225, 0.046), 0], ['piston', 'head', box(0.046, 0.15, 0.24, 0.046), 0], ['piston', 'crank', box(0.046, 0.02, 0.15, 0.046), 0],
  ['piston', 'rod', box(0.046, 0.04, 0.225, 0.046), 0], ['piston', 'valves', box(0.046, 0.19, 0.24, 0.046), 0], ['piston', 'plug', box(0.02, 0.2, 0.24, 0.02), 0],
  ['rod', 'block', box(0.03, -0.09, 0.21, 0.09), 0], ['wrist', 'block', box(0.046, 0.06, 0.225, 0.046), 0], ['valves', 'plug', box(0.045, 0.2, 0.34, 0.03), 0], ['valves', 'injector', box(0.045, 0.2, 0.34, 0.08), 0],
  ['piston', 'injector', box(0.045, 0.19, 0.25, 0.045), 0], ['valves', 'head', box(0.047, 0.205, 0.24, 0.08), 0], ['injector', 'block', box(0.045, 0.19, 0.24, 0.09), 0], ['valves', 'block', box(0.047, 0.2, 0.24, 0.05), 0],
  ['cams', 'cover', box(0.047, 0.3, 0.39, 0.095), 0], ['cams', 'plug', box(0.047, 0.3, 0.39, 0.095), 0], ['bearings', 'cover', box(0.047, 0.3, 0.39, 0.095), 0], ['bearings', 'valves', box(0.047, 0.3, 0.39, 0.095), 0],
];
const worst = PAIRS.map(() => ({ deep: 0 }));
for (let a = 0; a < 720; a += 24) for (const [i, [A, B, b]] of PAIRS.entries()) { const r = await probe(A, B, a, ...b); if (r.deep > worst[i].deep) worst[i] = { ...r, a }; if (a === 0 && !r.inA && B !== 'crank') ok(false, `no point of the ${A} is in the box looked at (${A}, ${B})`); }
PAIRS.forEach(([A, B, , allow], i) => ok(worst[i].deep <= allow + 0.0004, `${A} and ${B} are apart through the cycle${worst[i].deep > 0.0004 ? `: ${mm(worst[i].deep)} deep at ${worst[i].a}°, at ${worst[i].at.map((v) => (v * 1e3).toFixed(0))}` : ''}`));

// ---- the wrist pin is a hinge for the rod: the same shape after any turn about the line through the rod's small end, along the crankshaft
{
  let off = 0; const py = M.pinY(40), n = 12;
  for (let r = 0.002; r < 0.014; r += 0.002) for (const x of [0, 0.008, 0.02, 0.029]) {
    const ds = []; for (let t = 0; t < n; t++) { const y = py + r * Math.cos(t / n * 2 * Math.PI), z = r * Math.sin(t / n * 2 * Math.PI), e = 1e-7; ds.push((await page.evaluate((a) => window.values(...a), ['wrist', 'rod', 40, [X4 + x - e, y - e, z - e], [X4 + x + e, y + e, z + e], [1, 1, 1]]))[0]); }
    off = Math.max(off, Math.max(...ds) - Math.min(...ds));
  }
  ok(off < 2e-5, `the wrist pin is round about the line the rod swings on (${mm(off)} out)`);
}
// ---- held: the wrist pin by the piston and the rod, the crankshaft by the block, the camshafts by their bearings and those by the head, the engine by its mounts
{
  const touches = async (A, B, b, what, a = 40) => { const r = await probe(A, B, a, ...b); ok(r.inA > 0 && r.touch < 0.0012, `${what} (${r.inA ? mm(Math.max(0, r.touch)) : 'not found'} apart)`); };
  const P = M.pinY(40), near = [[X4 - 0.04, P - 0.02, -0.02], [X4 + 0.04, P + 0.02, 0.02], [60, 60, 60]];
  await touches('wrist', 'piston', near, 'the wrist pin is held by the piston'); await touches('wrist', 'rod', near, 'the rod is on the wrist pin');
  await touches('crank', 'block', [[-0.21, -0.04, -0.04], [0.21, 0.04, 0.04], [120, 44, 44]], 'the crankshaft is held by the block');
  for (const s of [1, -1]) for (const x of [-0.192, -0.096, 0, 0.096, 0.192]) await touches('cams', 'bearings', [[x - 0.012, 0.32, s * 0.0577 - 0.022], [x + 0.012, 0.365, s * 0.0577 + 0.022], [40, 70, 70]], `the ${s > 0 ? 'intake' : 'exhaust'} camshaft has a bearing at ${(x * 1e3).toFixed(0)} mm`);
  for (const s of [1, -1]) for (const x of [-0.29, 0.29]) ok(!(await probe('bearings', 'head', 40, [x - 0.04, 0.3, s * 0.0577 - 0.03], [x + 0.04, 0.37, s * 0.0577 + 0.03], [40, 40, 40])).inA, `no bearing hangs in the air past the head at ${(x * 1e3).toFixed(0)} mm`);
  await touches('bearings', 'head', [[-0.01, 0.31, 0.03], [0.01, 0.37, 0.09], [30, 80, 80]], 'the bearings stand on the head');
  for (const z of [1, -1]) {
    const side = z > 0 ? 'far' : 'near', b = [[-0.05, -0.13, z > 0 ? 0.36 : -0.47], [0.05, 0.02, z > 0 ? 0.47 : -0.36], [40, 130, 48]], n = [[-0.05, -0.13, z > 0 ? 0.04 : -0.12], [0.05, 0.02, z > 0 ? 0.12 : -0.04], [40, 80, 80]];
    await touches('arms', 'block', n, `the ${side} mount's arm is on the block`); await touches('rubber', 'arms', b, `the ${side} mount's arm rests on its rubber`); await touches('rubber', 'rails', b, `the ${side} mount's rubber sits on its rail`);
  }
}
// ---- the car's body is sheet metal: nowhere is there a thick mass of it. Walls are 3 cm, so no point is far inside one but at a corner.
{
  const [ex, ey] = /const vec3 EO = vec3\(([^)]*)\)/.exec(WORLD_FS)[1].split(',').map(Number); let deep = 0, at = null, inA = 0;
  for (const [x0, x1] of [[-2.2, -1.1], [-1.1, 0], [0, 1.1], [1.1, 2.2]]) { const r = await probe('body', 'body', 40, [ex - x1, 0.2 - ey, -0.9], [ex - x0, 1.45 - ey, 0.9], [56, 60, 78]); inA += r.inA; if (r.deep > deep) { deep = r.deep; at = r.at; } }
  ok(inA > 5000 && deep < 0.026, `the car's body is a thin shell all over (${mm(deep)} from the nearest surface at the most${at ? `, at ${[ex - at[0], at[1] + ey, -at[2]].map((v) => v.toFixed(2))}` : ''})`);
}
await browser.close(); close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
