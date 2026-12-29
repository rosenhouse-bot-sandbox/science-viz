// Colored shadows: draws the room, the person, the wall with its shadows, the eye and the cones, at one moment from one camera.
import * as M from './model.js?v=99e01544';
import * as K from './look.js?v=99e01544';
import * as E from './eye.js?v=99e01544';
import { program, perspective, lookAt, mul4 } from '../gl/gl.js?v=99e01544';
const { clamp, WALL, ROOM, BAR, AIM, sub, dot, unit } = M;
export const WIDE = { x: 0, y: WALL.h / 2, w: WALL.w / 2, h: WALL.h / 2 }, SEEN = 1.05;      // the whole wall; how wide the picture taken from the eye is (the tangent of half its angle)
const CONE_FLOOR = M.CONE.outer + 0.5, MAX_LINE = 1400, TINT = [1.0, 0.56, 0.16, 0.20, 0.82, 0.62, 0.46, 0.42, 1.0];      // the colors that mark the L, M and S cones
export const REF = -1 / (() => { const d = sub(AIM, M.lampAt(2)); return dot(d, d) / unit(d)[2]; })();

// ---- the room's flat sheets, as triangles: place, the way it faces, stuff, lamp, and which lamp it moves with (3: none)
function room() {
  const v = [], idx = [], quad = (o, u, w, n, m, a = 0, by = 3) => { const k = v.length / 9; for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) v.push(...o.map((c, i) => c + u[i] * s + w[i] * t), ...n, m, a, by); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const box = (c, h, m, by = 3) => { for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, d = (a + 2) % 3, o = c.map((q, i) => q + (i === a ? s * h[i] : -h[i])), u = [0, 0, 0], w = [0, 0, 0], n = [0, 0, 0]; u[b] = 2 * h[b]; w[d] = 2 * h[d]; n[a] = s; quad(o, u, w, n, m, 0, by); } };
  const X = ROOM.w / 2, back = -0.05;
  quad([-WALL.w / 2, 0, 0], [WALL.w, 0, 0], [0, WALL.h, 0], [0, 0, 1], 0); for (const s of [-1, 1]) quad([s * WALL.w / 2, 0, back], [0, 0, -back], [0, WALL.h, 0], [s, 0, 0], 4); quad([-WALL.w / 2, WALL.h, back], [WALL.w, 0, 0], [0, 0, -back], [0, 1, 0], 4);
  quad([-X, 0, back], [2 * X, 0, 0], [0, ROOM.h, 0], [0, 0, 1], 1); quad([-X, 0, back], [2 * X, 0, 0], [0, 0, ROOM.d], [0, 1, 0], 2); quad([-X, ROOM.h, back], [2 * X, 0, 0], [0, 0, ROOM.d], [0, -1, 0], 3);
  for (const s of [-1, 1]) quad([s * X, 0, back], [0, 0, ROOM.d], [0, ROOM.h, 0], [-s, 0, 0], 7); quad([-X, 0, ROOM.d + back], [2 * X, 0, 0], [0, ROOM.h, 0], [0, 0, -1], 7);
  const hung = v.length; box([0, BAR.y, BAR.z + 0.066], [0.78, 0.085, 0.055], 4); const to = v.length; for (const s of [-1, 1]) box([s * 0.30, (BAR.y + 0.085 + ROOM.h) / 2, BAR.z + 0.066], [0.022, (ROOM.h - BAR.y - 0.085) / 2, 0.045], 8);
  for (let i = 0; i < 3; i++) {      // each lamp: a round lens in a dark rim, just clear of the bar
    const k = v.length / 9, n = 40; v.push(0, BAR.y, BAR.z - 0.006, 0, 0, -1, 5, i, i); for (let j = 0; j <= n; j++) { const a = 2 * Math.PI * j / n; v.push(0.055 * Math.cos(a), BAR.y + 0.055 * Math.sin(a), BAR.z, 0, 0, -1, 5, i, i); if (j) idx.push(k, k + j, k + j + 1); }
    const r = v.length / 9; for (let j = 0; j <= n; j++) { const a = 2 * Math.PI * j / n, c = Math.cos(a), s = Math.sin(a); v.push(0.055 * c, BAR.y + 0.055 * s, BAR.z, -0.5 * c, -0.5 * s, -0.7, 6, i, i, 0.063 * c, BAR.y + 0.063 * s, BAR.z - 0.004, 0, 0, -1, 6, i, i, 0.063 * c, BAR.y + 0.063 * s, BAR.z + 0.012, c, s, 0, 6, i, i); if (j) for (let q = 0; q < 2; q++) { const o = r + 3 * (j - 1) + q; idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); } }
  }
  // the bar and the lamps are tipped down toward the wall, about the middle of the lenses
  for (let k = hung; k < v.length; k += 9) { if (k >= to && v[k + 6] === 8) continue; for (const o of [1, 4]) { const y = v[k + o] - (o < 2 ? BAR.y : 0), z = v[k + o + 1] - (o < 2 ? BAR.z : 0); v[k + o] = y * M.TIP[0] + z * M.TIP[1] + (o < 2 ? BAR.y : 0); v[k + o + 1] = z * M.TIP[0] - y * M.TIP[1] + (o < 2 ? BAR.z : 0); } }
  return { v: new Float32Array(v), i: new Uint32Array(idx) };
}
// The blood vessels on the retina, painted once on a flat map: the middle of the retina is the middle of the map, and its edge is 2.2 radians out. Red: vessels. Green: where the nerve leaves.
function vessels() {
  const c = document.createElement('canvas'), n = c.width = c.height = 2048, g = c.getContext('2d'), k = n / 2 / 2.2, r = E.rng(8); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); const at = (x, y) => [n / 2 + x * k, n / 2 + y * k], disc = [-0.43, 0.03]; g.lineCap = 'round';
  const grow = (x, y, a, w, long, turn) => { const step = 0.03; for (let s = 0; s < long; s += step) { const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step; g.strokeStyle = `rgba(255,0,0,${clamp(0.35 + w * 0.12)})`; g.lineWidth = w; g.beginPath(); g.moveTo(...at(x, y)); g.lineTo(...at(nx, ny)); g.stroke(); x = nx; y = ny; a += turn * step + (r() - 0.5) * 0.16; w *= 0.990; if (w > 1.0 && r() < 0.085 && Math.hypot(x, y) > 0.30) { const q = r() < 0.5 ? -1 : 1; grow(x, y, a + q * (0.5 + 0.5 * r()), w * 0.62, long * 0.55, -q * 0.3); } if (Math.hypot(x, y) < 0.10) return; } };
  for (const s of [-1, 1]) { grow(...disc, s * 1.25, 5.2, 2.6, -s * 1.15); grow(disc[0] - 0.02, disc[1], s * 1.45, 4, 2.4, -s * 0.95); grow(...disc, s * 2.0, 4.4, 1.8, s * 0.45); grow(disc[0] + 0.02, disc[1], s * 2.35, 3, 1.6, s * 0.2); }
  const [dx, dy] = at(...disc), f = g.createRadialGradient(dx, dy, 0, dx, dy, 0.088 * k); g.globalCompositeOperation = 'lighter'; f.addColorStop(0, 'rgb(0,255,0)'); f.addColorStop(0.75, 'rgb(0,190,0)'); f.addColorStop(1, 'rgb(0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, n, n); return c;
}

export function scene(gl, B, big = true) {      // big: whether there is room for large maps (tests at a low resolution do without)
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot hold the picture.');
  const P = { body: program(gl, K.BODY_VS, K.BODY_FS), cast: program(gl, K.CAST_VS, K.ONE_FS), depth: program(gl, K.DEPTH_VS, K.ONE_FS), room: program(gl, K.ROOM_VS, K.ROOM_FS), line: program(gl, K.LINE_VS, K.LINE_FS), ring: program(gl, K.RING_VS, K.RING_FS), eye: program(gl, K.EYE_VS, K.EYE_FS), cone: program(gl, K.CONE_VS, K.CONE_FS), floor: program(gl, K.CONE_VS, K.FLOOR_FS), add: program(gl, K.FULL_VS, K.ADD_FS), down: program(gl, K.FULL_VS, K.DOWN_FS), up: program(gl, K.FULL_VS, K.UP_FS), last: program(gl, K.FULL_VS, K.LAST_FS) };
  const none = gl.createVertexArray(), HALF = gl.HALF_FLOAT, info = { casts: 0, cones: 0, lines: 0 };
  const load = (d) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, 12 * k); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: d.i.length }; };
  const show = (g) => { gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); };
  const G = { room: load(room()), ball: load(E.ball()), cut: load(E.cut()), ...Object.fromEntries(Object.entries(E.front()).map(([k, d]) => [k, load(d)])) };
  // the person: once with every triangle and once with fewer
  const skin = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, skin); gl.bufferData(gl.ARRAY_BUFFER, B.raw, gl.STATIC_DRAW);
  const person = [B.tri, B.few].map((t) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, skin); for (const [k, n, type, norm, off] of [[0, 3, gl.UNSIGNED_SHORT, true, 0], [1, 2, gl.BYTE, true, 6], [2, 4, gl.UNSIGNED_BYTE, true, 8], [3, 2, gl.UNSIGNED_BYTE, false, 12]]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, type, norm, 16, off); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, t, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: t.length, t }; });
  const drawPerson = (few) => { const g = person[few ? 1 : 0]; gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); };
  // the cones: near ones round, far ones simpler
  const CONES = E.mosaic(), NEAR = 700, inst = gl.createBuffer(), instData = new Float32Array(CONES.length * 4); CONES.forEach((c, i) => { instData.set([c.x, c.y, c.k, 0], 4 * i); }); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, instData, gl.DYNAMIC_DRAW);
  const coneMesh = [[E.cone(14), 0], [E.cone(6, true), NEAR]].map(([d, from]) => { const g = load(d); gl.bindVertexArray(g.vao); gl.disableVertexAttribArray(2); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 16, from * 16); gl.vertexAttribDivisor(3, 1); gl.bindVertexArray(null); return g; });
  const floorMesh = (() => { const g = load({ v: new Float32Array([[-900, -900], [0, -900], [0, 900], [-900, 900]].flatMap(([x, y]) => [x, y, CONE_FLOOR, 0, 0, -1, 0, 0, 0])), i: new Uint32Array([0, 1, 2, 0, 2, 3]) }); return g; })();
  const lines = (() => { const vao = gl.createVertexArray(), buf = gl.createBuffer(), data = new Float32Array(12 * MAX_LINE); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, 16 * k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null); return { vao, buf, data }; })();

  // ---- textures and the places to draw into
  const setup = (t, filter = gl.LINEAR) => { gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  const target = (w, h, inner = gl.RGBA16F, type = HALF, deep = false) => { const t = gl.createTexture(); setup(t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, type, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let r = null; if (deep) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); } return { t, f, w, h, r }; };
  const wide = target(680, 512), fine = target(1024, 1024), mask = target(1024, 1024, gl.RGBA8, gl.UNSIGNED_BYTE), SEE = big ? 1024 : 512, seen = target(SEE, SEE), once = target(SEE, SEE, gl.RGBA16F, HALF, true), ves = gl.createTexture(); setup(ves); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, vessels());
  const SM = 1344, shade = gl.createTexture(), shadeFb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, shade); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM * 3, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  let T = null;
  function targets(w, h) {
    if (T && T.w === w && T.h === h) return; if (T) for (const t of [T.flat, ...T.chain]) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } if (T) { gl.deleteFramebuffer(T.fb); for (const r of T.rb) gl.deleteRenderbuffer(r); }
    T = { w, h, rb: [], chain: [], flat: target(w, h) }; const can = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), n = Math.min(4, can && can.length ? can[0] : 0); T.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
    for (const [form, at] of [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, form, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); T.rb.push(r); }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('This device cannot hold the picture.');
    let a = w, b = h; for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); T.chain.push(target(a, b)); }
  }
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (loc !== undefined) gl.uniform1i(loc, unit); }, full = () => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ---- the light on things. Kept until the person or a lamp moves.
  const L = { parts: new Float32Array(80), sm: new Float32Array(48), q: new Float32Array(9), ax: new Float32Array(9), fine: [0, 0, 1, 1], glow: new Float32Array(3 * K.PATCH), square: new Float32Array(3 * K.PATCH), amb: [0.02, 0.02, 0.02], area: 1, head: null, gaze: [0, 0] };
  const skinned = (u) => { gl.uniform3fv(u.uLo, B.lo); gl.uniform3fv(u.uHi, B.hi); gl.uniformMatrix4fv(u.uPart, false, L.parts); };
  function place(pose, apart) {
    pose.parts.forEach(({ R, t }, k) => L.parts.set([R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1], 16 * k));
    const mid = [-0.05, 0.86, pose.z]; L.head = pose.parts[1].R;
    for (let i = 0; i < 3; i++) { const q = M.lampAt(i, apart), far = Math.hypot(...sub(q, mid)); L.q.set(q, 3 * i); L.ax.set(unit(sub(AIM, q)), 3 * i); L.sm.set(mul4(perspective(2 * Math.atan(1.02 / far), 1, far - 1.1, far + 2.4), lookAt(q, mid, [0, 1, 0])), 16 * i); }
    let k = 0; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++, k++) { const p = [(x + 0.5) / 4 * WALL.w - WALL.w / 2, (y + 0.5) / 3 * WALL.h, 0]; L.square.set(p, 3 * k); L.glow.set([0, 1, 2].map((i) => WALL.rho * 0.92 * M.lands(i, p, [0, 0, 1], apart)), 3 * k); } L.area = WALL.w * WALL.h / 12;
  }
  // The shadows on the wall: the person is drawn flat onto it from n points of each lamp, and the n cut-outs are added up. So the soft edges are as wide as they really are.
  function cast(pose, apart, n) {
    place(pose, apart); const h = pose.hand, d = h[2], c = M.shadowOf(2, h, apart), hw = 0.17 + M.shift(d, apart) + 0.16 * d; L.fine = [c[0], c[1], hw, Math.min(hw, 0.36 + 0.1 * d)];
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(P.cast.p); skinned(P.cast.u); const pts = M.onLens(n);
    for (const [to, rect, m] of [[wide, [WIDE.x, WIDE.y, WIDE.w, WIDE.h], Math.max(8, Math.round(n * (n > 40 ? 0.7 : 0.6)))], [fine, L.fine, n]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); const use = m === n ? pts : M.onLens(m);
      for (let k = 0; k < m; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, mask.f); gl.viewport(0, 0, to.w, to.h); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, to.w, to.h); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); gl.useProgram(P.cast.p); gl.uniform4fv(P.cast.u.uRect, rect);
        for (let i = 0; i < 3; i++) { gl.colorMask(i === 0, i === 1, i === 2, false); gl.uniform3fv(P.cast.u.uFrom, M.lensAt(i, ...use[k], apart)); drawPerson(true); }
        gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(copy.p); bind(0, mask.t, copy.u.uT); gl.uniform1f(copy.u.uK, 1 / m); gl.uniform2f(copy.u.uPart, to.w / mask.w, to.h / mask.h); full();
      }
    }
    // how far the person is from each lamp, for the shadows on the person and the floor
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFb); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.viewport(0, 0, SM * 3, SM); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.depth.p); skinned(P.depth.u); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2.5, 4);
    for (let i = 0; i < 3; i++) { gl.viewport(i * SM, 0, SM, SM); gl.uniformMatrix4fv(P.depth.u.uTo, false, L.sm.subarray(16 * i, 16 * i + 16)); drawPerson(false); } gl.disable(gl.POLYGON_OFFSET_FILL); info.casts++;
  }
  const copy = program(gl, K.FULL_VS, K.ADD_FS.replace('uT, q * 0.5 + 0.5', 'uT, (q * 0.5 + 0.5) * uPart').replace('uniform float uK;', 'uniform float uK; uniform vec2 uPart;'));      // the mask is larger than the wide map, so only part of it is read
  const lamps = (u, mixNow) => { gl.uniform3fv(u.uQ, L.q); gl.uniform3fv(u.uAx, L.ax); gl.uniform1f(u.uRef, REF); gl.uniformMatrix3fv(u.uMix, false, mixNow); gl.uniform3fv(u.uGlow, L.glow); gl.uniform3fv(u.uSquare, L.square); gl.uniform3fv(u.uAmb, L.amb); gl.uniform1f(u.uArea, L.area); bind(3, shade, u.uSh); gl.uniformMatrix4fv(u.uSM, false, L.sm); };
  function world(VP, cam, mixNow, o) {      // the room and the person, for one camera
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.useProgram(P.room.p); let u = P.room.u; lamps(u, mixNow); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, cam); gl.uniform1f(u.uRoom, o.room ?? 1); gl.uniform3fv(u.uMove, [L.q[0], 0, 0, L.q[3], 0, 0, L.q[6], 0, 0, 0, 0, 0]); bind(1, wide.t, u.uWide); bind(2, fine.t, u.uFine); gl.uniform4f(u.uWideAt, WIDE.x, WIDE.y, WIDE.w, WIDE.h); gl.uniform4fv(u.uFineAt, L.fine); show(G.room);
    if (o.eyes) L.gaze = o.eyes.map((e) => Math.asin(clamp(e.z.reduce((s, v, k) => s + v * L.head[k][1], 0), -0.5, 0.5)));      // how far each eye looks up from straight ahead of the head
    if (o.eyes) for (const e of o.eyes) eyeball(VP, e, cam, mixNow, o);
    gl.useProgram(P.body.p); u = P.body.u; skinned(u); lamps(u, mixNow); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, cam); gl.uniform4fv(u.uHole, o.hole); gl.uniform3fv(u.uEyes, [...B.eyes.l, ...B.eyes.r]); gl.uniform3fv(u.uKnee, B.knuckles.flat()); gl.uniform2fv(u.uGaze, L.gaze);
    if (o.hole[3] > 0) { gl.colorMask(false, false, false, false); drawPerson(false); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); drawPerson(false); gl.disable(gl.BLEND); } else drawPerson(false);
  }
  const local = (e, cam) => { const d = sub(cam, e.at).map((v) => v * 1000); return [dot(d, e.x), dot(d, e.y), dot(d, e.z)]; };
  function eyeUniforms(VP, e, cam, mixNow, o) {
    const u = P.eye.u; gl.useProgram(P.eye.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix3fv(u.uTurn, false, [...e.x, ...e.y, ...e.z]); gl.uniform3fv(u.uFrom, local(e, cam)); gl.uniformMatrix3fv(u.uMix, false, mixNow); gl.uniform3fv(u.uLit, o.lit); gl.uniform1f(u.uWide, SEEN); gl.uniform1f(u.uHalf, o.half ?? 1); gl.uniform1f(u.uPatch, o.patch ?? 0); gl.uniform1f(u.uWhole, e.whole ? 1 : 0); gl.uniform1f(u.uShut, o.shut ?? 0); gl.uniform1f(u.uAlpha, e.show ?? 1); bind(1, seen.t, u.uSeen); bind(2, ves, u.uVessels); return u;
  }
  function eyeball(VP, e, cam, mixNow, o) {
    if ((e.show ?? 1) <= 0) return; const u = eyeUniforms(VP, e, cam, mixNow, o), thin = (e.show ?? 1) < 1; if (thin) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    gl.uniform1i(u.uPass, 0); show(G.ball); if (!e.whole && (o.half ?? 1) < 1) show(G.cut); show(G.iris);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(u.uPass, 1); if (!e.whole && o.shut > 0 && o.shut < 1) show(G.ball); if (!e.whole && (o.half ?? 1) < 1) { if (!(o.patch > 0)) { show(G.cut); show(G.ball); } }
    gl.depthMask(false); show(G.lens); show(G.cornea); gl.depthMask(true); if (!thin) gl.disable(gl.BLEND); gl.disable(gl.BLEND);
  }
  // The wall as it falls on the retina: seen from the eye's own middle point, and from several places across the pupil, so that what is nearer than the wall is as blurred as it is for the eye.
  function look(e, spot, mixNow, n) {
    const N = M.add(e.at, e.z, M.NODE / 1000), far = Math.hypot(...sub(spot, N)), pts = M.onLens(n); gl.bindFramebuffer(gl.FRAMEBUFFER, seen.f); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    for (const [a, b] of pts) {
      const r = M.PUPIL / 2000, dx = a * r, dy = b * r, cam = M.add(M.add(N, e.x, dx), e.y, dy), Pm = perspective(2 * Math.atan(SEEN), 1, 0.06, 9); Pm[8] = -dx / far / SEEN; Pm[9] = -dy / far / SEEN;
      gl.bindFramebuffer(gl.FRAMEBUFFER, once.f); gl.viewport(0, 0, once.w, once.h); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); world(mul4(Pm, lookAt([0, 0, 0], e.z, e.y)), cam, mixNow, { hole: [...e.at, 1.0] });
      gl.bindFramebuffer(gl.FRAMEBUFFER, seen.f); gl.viewport(0, 0, seen.w, seen.h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.add.p); bind(0, once.t, P.add.u.uT); gl.uniform1f(P.add.u.uK, 1 / n); full(); gl.disable(gl.BLEND);
    } gl.enable(gl.DEPTH_TEST);
  }
  // lines: [ax, ay, az, bx, by, bz] from the camera, width in dots, color, strength, and the share of the way over which it fades in
  function ribbons(list, VP, v) {
    let n = 0; for (const l of list) { if (n >= MAX_LINE) break; lines.data.set([l.a[0], l.a[1], l.a[2], l.w, l.b[0], l.b[1], l.b[2], l.fade ?? 0, l.c[0], l.c[1], l.c[2], l.s], 12 * n++); } info.lines = n; if (!n) return;
    gl.useProgram(P.line.p); const u = P.line.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform2f(u.uPx, v.w, v.h); gl.uniform1f(u.uNear, v.near); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(lines.vao); gl.bindBuffer(gl.ARRAY_BUFFER, lines.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines.data.subarray(0, 12 * n)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  // v: the camera (cam, fw, up, dist, tan, asp, cx, cy, w, h). o: what to show; main.js makes it.
  function draw(v, o) {
    targets(v.w, v.h); const inRoom = v.dist > 0.012; v.near = inRoom ? Math.min(0.08, v.dist * 0.08) : v.dist * 0.06; const far = inRoom ? 12 : Math.max(v.dist * 60, 1e-4), Pm = perspective(2 * Math.atan(v.tan), v.asp, v.near, far); Pm[8] = -v.cx; Pm[9] = -v.cy; const VP = mul4(Pm, lookAt([0, 0, 0], v.fw, v.up));
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb); gl.viewport(0, 0, v.w, v.h); gl.depthMask(true); gl.clearColor(0.002, 0.003, 0.006, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); info.cones = 0;
    if (inRoom) { world(VP, v.cam, o.mix, o); if (o.ring) { gl.useProgram(P.ring.p); const u = P.ring.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uAt, sub([...o.ring.at, 0], v.cam)); gl.uniform1f(u.uR, o.ring.r); gl.uniform1f(u.uPxR, o.ring.px); gl.uniform1f(u.uShow, o.ring.show); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.disable(gl.BLEND); } }
    else {
      const e = o.eyes[o.eyes.length - 1];
      if (o.patch > 0) {      // the cones first, then the surface that they take over from, fading
        const F = M.add(e.at, e.z, -M.RETINA / 1000), d = sub(v.cam, F).map((q) => q * 1e6), from = [dot(d, e.x), dot(d, e.y), dot(d, e.z)], turn = [...e.x, ...e.y, ...e.z];
        for (let i = 0; i < o.glow.length; i++) instData[4 * i + 3] = o.glow[i]; gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, instData.subarray(0, 4 * o.glow.length));
        gl.useProgram(P.cone.p); let u = P.cone.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix3fv(u.uTurn, false, turn); gl.uniform3fv(u.uFrom, from); gl.uniform3fv(u.uTint, TINT); gl.uniform3fv(u.uLevel, o.level); gl.uniform1f(u.uShow, 1); gl.uniform1f(u.uGain, 1.15);
        const n = [Math.min(NEAR, CONES.length), CONES.length - NEAR]; coneMesh.forEach((g, k) => { gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0, n[k]); }); info.cones = CONES.length;
        gl.useProgram(P.floor.p); u = P.floor.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix3fv(u.uTurn, false, turn); gl.uniform3fv(u.uFrom, from); gl.uniform1f(u.uShow, 1); gl.uniform1f(u.uGain, 1.15); gl.vertexAttrib4f(3, 0, 0, 0, 0); show(floorMesh);
      }
      const u = eyeUniforms(VP, e, v.cam, o.mix, o); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(u.uPass, 0); show(G.cut); if (o.half >= 0.999) gl.uniform1i(u.uPass, 0); show(G.ball); show(G.iris); gl.uniform1i(u.uPass, 1); show(G.cut); if (o.half > 0.001 && o.half < 0.999) show(G.ball); gl.depthMask(false); show(G.lens); show(G.cornea); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    ribbons(o.lines, VP, v);
    // together, with a little spill round the lamps, as in a camera or an eye
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.flat.f); gl.blitFramebuffer(0, 0, v.w, v.h, 0, 0, v.w, v.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const spill = inRoom && o.spill > 0 && T.chain.length > 1; if (spill) {
      gl.useProgram(P.down.p); bind(0, T.flat.t, P.down.u.uT); let from = T.flat; T.chain.forEach((c, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c.f); gl.viewport(0, 0, c.w, c.h); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform2f(P.down.u.uPix, 0.5 / from.w * 2, 0.5 / from.h * 2); gl.uniform1f(P.down.u.uTop, i ? 0 : 30); full(); from = c; });
      gl.useProgram(P.up.p); gl.uniform1i(P.up.u.uT, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.chain.length - 1; i > 0; i--) { const a = T.chain[i], b = T.chain[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform2f(P.up.u.uPix, 1 / a.w, 1 / a.h); gl.uniform1f(P.up.u.uK, 0.62); full(); } gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, v.w, v.h); gl.useProgram(P.last.p); bind(0, T.flat.t, P.last.u.uT); bind(1, T.chain[0].t, P.last.u.uB); gl.uniform1f(P.last.u.uSpill, spill ? o.spill : 0); full(); gl.activeTexture(gl.TEXTURE0);
  }
  return { draw, cast, look, info, cones: CONES, person, light: L, blocked: { wide, fine } };
}
