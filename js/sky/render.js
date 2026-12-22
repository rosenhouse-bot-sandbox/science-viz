// Draws views of one world into one canvas. Each view has a camera, a moment and maybe a beach; two beaches side by side are
// two views. Everything is drawn in real light levels first, then a glow and the curve from light to screen are laid over it.
import { program } from '../gl/gl.js?v=6378c046';
import * as SH from './shaders.js?v=6378c046';
import { at, frame, site, RE, D, YEAR, sub, add, mul, dot, len, norm, cross, clamp, mix, smooth } from './astro.js?v=6378c046';
import { PLACES } from './places.js?v=6378c046';
import { unpack, rings } from './land.js?v=6378c046';
import { build, trees, posts, local } from './landmarks.js?v=6378c046';
import { hex } from './shapes.js?v=6378c046';
const { max, min, sin, cos, tan, log2, exp, log, PI, acos, round, floor } = Math;

const UNITS = { tDay: 0, tNight: 1, tMoon: 2, tMoonN: 3, tSky: 4, tN0: 5, tN1: 6, tN2: 7, tN3: 8, tN4: 9, tSh0: 10, tSh1: 11, tH0: 12, tH1: 13, tMir: 14, tA: 0, tB: 1, tC: 2 };
const KIND = { cadiz: 1, coruna: 2, eastport: 3, galveston: 4, sydney: 0, tahiti: 5 };
const JACKET = { cadiz: 0xe8a53a, coruna: 0xe0653f, sydney: 0x2f9fd0, eastport: 0x5fae52, galveston: 0x8f6fd0, tahiti: 0xe07aa6 };
const pic = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('could not load ' + url)); i.src = url; });

export async function stage(canvas, base, stamp = '') {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('no WebGL2');
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const P = {}, tex = {}, beaches = {}, pool = new Map(), empty = gl.createVertexArray(); let stars, person, kinds = {};
  const url = (f) => base + f + stamp, data = async (f) => { const r = await fetch(url(f)); if (!r.ok) throw new Error('could not load ' + f); return r.arrayBuffer(); };
  const make = (name, vs, fs) => { const p = program(gl, vs, fs); p.type = {}; gl.useProgram(p.p); for (let i = 0, n = gl.getProgramParameter(p.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p.p, i), k = a.name.replace(/\[0\]$/, ''); p.type[k] = a.type; if (k in UNITS) gl.uniform1i(p.u[k], UNITS[k]); } return (P[name] = p); };
  const set = (p, o) => { for (const k in o) { const l = p.u[k], v = o[k]; if (!l || v === undefined) continue; switch (p.type[k]) { case gl.FLOAT: gl.uniform1f(l, v); break; case gl.INT: gl.uniform1i(l, v); break; case gl.FLOAT_VEC2: gl.uniform2fv(l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(l, v); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(l, false, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(l, false, v); break; } } };
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const blank = (w, h, inner, fmt, type, px = null, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) => { const t = gl.createTexture(); bind(15, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, fmt, type, px); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const picture = async (f, round_ = false) => { const i = await pic(url(f)), t = gl.createTexture(); bind(15, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, round_ ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const none = blank(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 30, 60, 255])), flat = blank(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255])), grey = blank(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([150, 145, 140, 255])), black = blank(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const samples = min(4, ...[gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] || 1]);

  const target = (w, h, depth = false, wrap) => { const t = blank(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null, gl.LINEAR, wrap), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let d = null; if (depth) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); } return { t, f, d, w, h }; };
  const free = (q) => { if (!q) return; gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); if (q.d) gl.deleteRenderbuffer(q.d); if (q.c) gl.deleteRenderbuffer(q.c); };
  let tick = 0;
  function targets(w, h) {      // the off-screen pictures one view of this size needs; kept while views of that size are drawn
    const key = w + 'x' + h; let q = pool.get(key); if (!q) { const s = (x, k) => max(1, x >> k); q = { main: target(w, h), b1: target(s(w, 2), s(h, 2)), b2: target(s(w, 2), s(h, 2)), b3: target(s(w, 4), s(h, 4)), b4: target(s(w, 4), s(h, 4)) }; pool.set(key, q); } q.used = tick; return q;
  }
  function solidTarget(q, w, h) {      // the same, with depth and smoothed edges, for the ground
    if (q.ms) return q.ms; const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); q.mir = target(max(1, w >> 1), max(1, h >> 1), true); return (q.ms = { f, c, d, w, h });
  }
  const SKY = [320, 128], sky = target(...SKY, false, gl.REPEAT), SHN = 1024;
  const cast = [0, 1].map(() => { const t = blank(SHN, SHN, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return { t, f }; });

  // ---- meshes ----
  const buffer = (kind, a) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, a, gl.STATIC_DRAW); return b; };
  function solid(m, near = 0, mid = 0) {      // near, mid: how far out the first two runs of triangles reach, so that shadows need not draw the rest
    let ix = m.index, runs = [ix.length, ix.length]; if (near) { const f = m.data, A = [[], [], []]; for (let i = 0; i < ix.length; i += 3) { const j = ix[i] * 5, r = Math.hypot(f[j], f[j + 1]), k = r < near ? 0 : r < mid ? 1 : 2; A[k].push(ix[i], ix[i + 1], ix[i + 2]); } runs = [A[0].length, A[0].length + A[1].length]; const o = new Uint32Array(ix.length); o.set(A[0]); o.set(A[1], runs[0]); o.set(A[2], runs[1]); ix = o; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(gl.ARRAY_BUFFER, m.data); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16); buffer(gl.ELEMENT_ARRAY_BUFFER, ix); gl.bindVertexArray(null); return { vao, n: ix.length, runs };
  }
  function copies(m, list) { const q = solid(m); gl.bindVertexArray(q.vao); buffer(gl.ARRAY_BUFFER, list); for (const [i, n, o] of [[3, 4, 0], [4, 2, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 24, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); q.count = list.length / 6; return q; }

  // ---- things every page needs first: Earth, Moon, stars ----
  Object.assign(tex, { day1: none, day7: none, night: black, moon: grey, moonn: flat });
  make('world', SH.FULL_VS, SH.WORLD_FS); make('star', SH.STAR_VS, SH.STAR_FS); make('blur', SH.FULL_VS, SH.BLUR_FS); make('post', SH.FULL_VS, SH.POST_FS);
  const first = Promise.all([picture('day7.webp', true).then((t) => { tex.day7 = t; if (tex.day1 === none) tex.day1 = t; }), picture('day1.webp', true).then((t) => { tex.day1 = t; }), picture('night.webp', true).then((t) => { tex.night = t; }), picture('moon.webp', true).then((t) => { tex.moon = t; }), picture('moonn.webp', true).then((t) => { tex.moonn = t; }),
    data('stars.bin').then((b) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(gl.ARRAY_BUFFER, new Uint8Array(b)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 8, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.BYTE, false, 8, 6); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, false, 8, 7); gl.bindVertexArray(null); stars = { vao, n: b.byteLength / 8 }; })]);
  const rest = () => new Promise((ok) => setTimeout(ok, 0));
  let groundReady = null;
  const groundPrograms = () => groundReady || (groundReady = (async () => { for (const [n, v, f] of [['sky', SH.FULL_VS, SH.SKY_FS], ['land', SH.LAND_VS, SH.LAND_FS], ['thing', SH.THING_VS, SH.THING_FS], ['sea', SH.SEA_VS, SH.SEA_FS], ['cast', SH.CAST_VS, SH.CAST_FS]]) { make(n, v, f); await rest(); }
    const b = await data('person.bin'), h = new Uint32Array(b, 0, 2), v = new Int16Array(b, 8, h[0] * 4), n = new Int8Array(b, 8 + h[0] * 8, h[0] * 4), ix = new Uint16Array(b.slice(8 + h[0] * 12)), f = new Float32Array(h[0] * 5), s8 = new Int8Array(f.buffer), u8 = new Uint8Array(f.buffer), C = [0x3f4a63, 0x9f978c, 0xffffff, 0xbc9479, 0x3b2f27].map(hex); for (let i = 0; i < h[0]; i++) { for (let k = 0; k < 3; k++) f[i * 5 + k] = v[i * 4 + k] / 1000; for (let k = 0; k < 3; k++) s8[i * 20 + 12 + k] = n[i * 4 + k]; const c = C[v[i * 4 + 3]]; for (let k = 0; k < 3; k++) u8[i * 20 + 16 + k] = c[k]; u8[i * 20 + 19] = 0; } person = { data: f, index: new Uint32Array(ix), part: Array.from({ length: h[0] }, (_, i) => v[i * 4 + 3]) }; })());
  // One beach: its close-up pictures first (they show from far above), then the land and what stands on it.
  function beach(id) {
    if (beaches[id]) return beaches[id]; const p = PLACES[id], b = (beaches[id] = { id, p, n: [none, none, none, none, none], pics: false, ready: false });
    b.loading = (async () => {
      await Promise.all([0, 1, 2, 3, 4].map((i) => picture(id + i + '.webp').then((t) => { b.n[i] = t; }))); b.pics = true;
      const [raw] = await Promise.all([data(id + '.bin'), groundPrograms()]); const land = (b.land = await unpack(raw)); await rest();
      const g = rings(land, 180, 256, .4, 25600); await rest(); { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); [g.pos, g.nor].forEach((a, i) => { buffer(gl.ARRAY_BUFFER, a); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); }); buffer(gl.ELEMENT_ARRAY_BUFFER, g.ix); gl.bindVertexArray(null); b.ground = { vao, n: g.ix.length }; }
      b.h = [0, 1].map((i) => blank(512, 512, gl.R16F, gl.RED, gl.FLOAT, land.grids[i].h)); await rest();
      b.things = solid(build(id, land), 110, 700); await rest(); b.posts = solid(posts(id, land)); const k = land.tree, open_ = p.show ? local(id, ...p.show) : null, blocks = (x, y) => { if (Math.hypot(x, y) < 25) return true; if (!open_) return false; const l = Math.hypot(...open_), u = open_[0] / l, w = open_[1] / l, a = x * u + y * w; return a > -20 && a < l && Math.abs(x * w - y * u) < 6 + a * .05; }, shape = kinds[k] || (kinds[k] = trees(k)), T = land.trees, near = [], far = []; for (let i = 0; i < T.length; i += 6) if (!blocks(T[i] / 4, T[i + 1] / 4)) (Math.hypot(T[i] / 4, T[i + 1] / 4) < 95 ? near : far).push(T[i] / 4, T[i + 1] / 4, T[i + 2] / 10 - .15, T[i + 3] / 10, T[i + 4] / 1000, T[i + 5] / 32767); b.near = copies(shape.near, new Float32Array(near)); b.far = copies(shape.far, new Float32Array(far));
      const j = hex(JACKET[id]), d = new Float32Array(person.data), u8 = new Uint8Array(d.buffer); person.part.forEach((q, i) => { if (q === 2) for (let c = 0; c < 3; c++) u8[i * 20 + 16 + c] = j[c]; }); b.person = solid({ data: d, index: person.index }); b.stand = land.height(0, 0); b.ready = true;
    })(); return b;
  }

  // ---- one view ----
  const row = (m) => [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]], draws = { full(z = 1) { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }, mesh(m, n = m.n) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0); }, many(m) { if (!m.count) return; gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, m.count); } };
  function lightBox(L, c, r) {      // turns local axes into the square a shadow picture covers
    const z = L, x = norm(cross(Math.abs(z[2]) > .99 ? [0, 1, 0] : [0, 0, 1], z)), y = cross(z, x), q = 2 * r / SHN, a = round(dot(c, x) / q) * q, b = round(dot(c, y) / q) * q, d = dot(c, z), R = r * 2.6; return new Float32Array([x[0] / r, y[0] / r, -z[0] / R, 0, x[1] / r, y[1] / r, -z[1] / R, 0, x[2] / r, y[2] / r, -z[2] / R, 0, -a / r, -b / r, d / R, 1]);
  }
  const N1 = { uTree: 0, uAt: [0, 0, 0, 0], uMan: 0 };
  function draw(v) {
    const W = v.W, H = v.H, Q = targets(W, H), o = at(v.t), c = v.cam, T = tan(v.fov * D / 2), asp = W / H, uCam = [...c.right, ...c.up, ...c.back], rel = (p) => sub(p, c.pos), r = len(c.pos), alt = r - RE, b = v.beach, g = v.light;
    const sh = b ? mul(sub(mul(frame(b.p, v.t).u, RE), site(b.p, v.t)), v.gnd > 0 ? 1 : smooth(2.5e7, 1e6, alt)) : [0, 0, 0], uE = rel([0, 0, 0]), uS = rel(add(o.sun, sh)), uM = rel(add(o.moon, sh)), air = { uS, uE, uM, uCE: (r - RE) * (r + RE), uExpo: v.expo, uMoonE: g ? g.moonE : 0 };      // the drawn Earth is a perfect ball; shifting Sun and Moon by up to 21 km makes them stand where they do from the real one
    const low = !!(b && b.ready && alt < 28e3 && g && !v.lens), f = b ? frame(b.p, v.t) : null, axes = f ? [f.e, f.n, f.u] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]], uL = axes.flat(), eye = f ? [dot(c.pos, f.e), dot(c.pos, f.n), dot(c.pos, f.u) - RE] : [0, 0, 0], dip = acos(min(1, RE / max(r, RE))), k = g ? v.expo / g.expo : 1;
    const month = new Date(v.t).getUTCMonth(), day = month > 3 && month < 10 ? tex.day7 : tex.day1; bind(0, day); bind(1, tex.night); bind(2, tex.moon); bind(3, tex.moonn); bind(4, sky.t); for (let i = 0; i < 5; i++) bind(5 + i, b && b.pics ? b.n[i] : none);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    const land = g ? { uEye: eye, uDip: dip, uSH: g.sh.flat().map((x) => x * k), uAmb: mul(g.amb, k), uKeyL: g.keyL, uKeyC: mul(g.keyC, k), uSkyFloor: g.skyFloor, uFloor: g.floor * k, uHaze: mul(g.haze, k), uTide: v.tide, uTideHi: b ? b.p.hi : 1, uTideLo: b ? b.p.lo : -1, uWet: v.wet, uTime: v.time, uLamps: g.lamps, uPx: 2 * T / H } : {};
    if (g && P.sky && v.gnd > 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, sky.f); gl.viewport(0, 0, ...SKY); gl.useProgram(P.sky.p); bind(4, none); set(P.sky, { ...air, uL, uRes: SKY, uDip: dip }); draws.full(); bind(4, sky.t); }
    const world = { ...air, ...land, uRes: [W, H], uJit: v.jit || [0, 0], uShift: v.shift, uTan: T, uCam, uEr: row(o.earth), uMr: row(o.moonAxes), uL, uNest: b && b.pics ? [b.p.mid[0] * D, b.p.mid[1] * D, cos(b.p.mid[0] * D), 1] : [0, 0, 1, 0], uSunT: v.sunT || [1, .93, .80], uShade: v.shade, uSunB: v.sunB, uMoonB: v.moonB, uCorona: v.corona, uNightB: v.nightB, uEclB: v.eclB, uMoonG: v.moonG, uGnd: P.sky && g ? v.gnd : 0, uNoEarth: v.lens ? 1 : 0, uMarch: P.sky && g ? v.march : 1, uBack: b ? b.p.water.back : [.01, .04, .06], uBand: v.bands || [0, 0, 0, 9, 0, 0, 0, 9] };
    const space = (z) => { gl.useProgram(P.world.p); set(P.world, { ...world, uZ: z }); draws.full(); };
    const starry = () => { if (!stars || !v.stars) return; gl.useProgram(P.star.p); const p = 1.396971 * D * (v.t - Date.UTC(2000, 0, 1)) / YEAR / 100, C = cos(p), S = sin(p); set(P.star, { uCam, uTurn: [C, S, 0, -S, C, 0, 0, 0, 1], uTan: T, uAsp: asp, uShift: v.shift, uDot: W / v.w, uB: v.stars }); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE); gl.bindVertexArray(stars.vao); gl.drawArrays(gl.POINTS, 0, stars.n); gl.disable(gl.BLEND); };
    if (!low) { gl.bindFramebuffer(gl.FRAMEBUFFER, Q.main.f); gl.viewport(0, 0, W, H); space(0); starry(); }
    else {
      const ms = solidTarget(Q, W, H), near = clamp(v.dist * .04, .08, 60), uV = [0, 1, 2].flatMap((i) => [dot(c.right, axes[i]), dot(c.up, axes[i]), dot(c.back, axes[i])]), flatL = smooth(28e3, 14e3, alt), flatT = smooth(14e3, 7e3, alt), wave = alt < 4000, uP = [1 / T, 1 / T / asp, v.shift[0], v.shift[1]];
      const dir = v.look, L = g.keyL, shOn = alt < 5000 && L[2] > .008 && max(...g.keyC) * k > .01; let uSh0 = v.id4, uSh1 = v.id4;
      const all = { ...land, uV, uP, uNear: near, uSwell: b.p.swell, uFlip: 0, uKind: KIND[b.id] }, at0 = [0, 0, b.stand, v.turn || 1e-4];
      if (shOn) {      // what the Sun or the Moon cannot see: once close round the person, once for the whole neighborhood
        uSh0 = lightBox(L, [dir[0] * 12, dir[1] * 12, b.stand], 36); uSh1 = lightBox(L, [dir[0] * 220, dir[1] * 220, 10], 620); gl.useProgram(P.cast.p); gl.viewport(0, 0, SHN, SHN); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
        for (const [i, m] of [[0, uSh0], [1, uSh1]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, cast[i].f); gl.clear(gl.DEPTH_BUFFER_BIT); set(P.cast, { ...N1, uSh: m, uTide: v.tide }); draws.mesh(b.things, b.things.runs[i]); if (!i) { draws.mesh(b.posts); set(P.cast, { uAt: at0 }); draws.mesh(b.person); set(P.cast, { uAt: N1.uAt }); } set(P.cast, { uTree: 1 }); draws.many(b.near); if (i) draws.many(b.far); }
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      bind(10, cast[0].t); bind(11, cast[1].t); bind(12, b.h[0]); bind(13, b.h[1]); Object.assign(all, { uSh0, uSh1, uShOn: shOn ? 1 : 0 });
      const lat = b.p.mid, off = [(b.p.lon - lat[1]) * cos(lat[0] * D), b.p.lat - lat[0], 0, 0];
      const solids = (flip) => { gl.useProgram(P.land.p); set(P.land, { ...all, uFlip: flip, uFlat: flatL, uFade: 1 - smooth(14e3, 28e3, alt), uTop: b.land.top, uDry: b.p.dry, uWetC: b.p.wet, uNestL: off, uShOn: flip ? 0 : all.uShOn }); draws.mesh(b.ground);
        if (flatT > 0) { gl.useProgram(P.thing.p); set(P.thing, { ...all, ...N1, uFlip: flip, uFlat: flatT, uShOn: flip ? 0 : all.uShOn }); draws.mesh(b.things); draws.mesh(b.posts); set(P.thing, { uAt: at0, uMan: 1 }); draws.mesh(b.person); set(P.thing, { uAt: N1.uAt, uMan: 0, uTree: 1 }); draws.many(b.near); draws.many(b.far); } };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0);
      const mir = alt < 400; bind(14, black); if (mir) { gl.bindFramebuffer(gl.FRAMEBUFFER, Q.mir.f); gl.viewport(0, 0, Q.mir.w, Q.mir.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solids(1); bind(14, Q.mir.t); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, ms.f); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solids(0);
      if (wave) { gl.useProgram(P.sea.p); set(P.sea, { ...all, uRes: [W, H], uFlat: 1, uFade: 1 - smooth(1800, 4000, alt), uSlope: b.p.slope, uDie: b.p.water.die, uBack: b.p.water.back, uSandC: b.p.wet, uWind: b.p.wind, uMirOn: mir ? 1 - smooth(200, 400, alt) : 0 }); draws.mesh(b.ground); }
      gl.depthMask(false); space(1); starry(); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, Q.main.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (gl.invalidateFramebuffer) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    }
    // glow round what is very bright, then the curve from light to screen
    gl.useProgram(P.blur.p); const s = H / 900, blur = (a, d, dir, cut) => { gl.bindFramebuffer(gl.FRAMEBUFFER, d.f); gl.viewport(0, 0, d.w, d.h); bind(0, a.t); set(P.blur, { uRes: [d.w, d.h], uDir: dir, uCut: cut }); draws.full(); }; blur(Q.main, Q.b1, [.8 * s, 0], v.cut ?? 1.1); blur(Q.b1, Q.b2, [0, .8 * s], 0); blur(Q.b2, Q.b3, [1.1 * s, 0], 0); blur(Q.b3, Q.b4, [0, 1.1 * s], 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); const box = v.box; gl.viewport(...box); gl.useProgram(P.post.p); bind(0, Q.main.t); bind(1, Q.b2.t); bind(2, Q.b4.t); set(P.post, { uBox: box, uCrop: [1, 1], uBloom: v.bloom ?? .5, uNight: v.blue || 0, uRound: v.round ? 1 : 0 }); draws.full();
  }
  function frameDraw(views, scale = 1) {      // views carry their place in the canvas as x, y, w, h in CSS pixels
    tick++; const dpr = canvas.width / canvas.clientWidth; for (const v of views) { const s = dpr * (v.round ? 1 : scale); v.W = max(2, round(v.w * s)); v.H = max(2, round(v.h * s)); v.box = [round(v.x * dpr), canvas.height - round((v.y + v.h) * dpr), round(v.w * dpr), round(v.h * dpr)]; draw(v); }
    for (const [k, q] of pool) if (tick - q.used > 30) { for (const n in q) if (q[n] && q[n].f) free(q[n]); pool.delete(k); }
  }
  return { gl, draw: frameDraw, beach, first, tex, beaches };
}
