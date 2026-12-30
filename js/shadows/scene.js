// Colored shadows: draws the lamps inside and out, the light on its way, the person and the wall, at one moment from one camera.
// What stands still is drawn once and kept (still). The moving light is drawn over it in every frame (draw).
import * as M from './model.js?v=80a78aef';
import * as K from './look.js?v=80a78aef';
import { inside } from './lamp.js?v=80a78aef';
import { GRID, FACE } from './wave.js?v=80a78aef';
import { program, perspective, lookAt, mul4 } from '../gl/gl.js?v=80a78aef';
const { clamp, WALL, ROOM, BAR, AIM, LENS, sub, dot, unit } = M;
export const WIDE = { x: 0, y: WALL.h / 2, w: WALL.w / 2, h: WALL.h / 2 };      // the whole wall
const MAX_LINE = 64, R = K.RAYS, ACROSS = Array.from({ length: R }, (_, k) => { let u = 0; const want = (k + 0.5) / R; for (let lo = -1, hi = 1, n = 0; n < 40; n++) { u = (lo + hi) / 2; if (0.5 + (u * Math.sqrt(1 - u * u) + Math.asin(u)) / Math.PI < want) lo = u; else hi = u; } return u * LENS; });      // places across a lens that share its light evenly
export { ACROSS };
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
export function scene(gl, B) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot hold the picture.');
  const P = { body: program(gl, K.BODY_VS, K.BODY_FS), cast: program(gl, K.CAST_VS, K.ONE_FS), depth: program(gl, K.DEPTH_VS, K.ONE_FS), room: program(gl, K.ROOM_VS, K.ROOM_FS), line: program(gl, K.LINE_VS, K.LINE_FS), ring: program(gl, K.RING_VS, K.RING_FS), row: program(gl, K.ROW_VS, K.ONE_FS), sheet: program(gl, K.SHEET_VS, K.SHEET_FS), fly: program(gl, K.FLY_VS, K.FLY_FS), hit: program(gl, K.HIT_VS, K.HIT_FS), part: program(gl, K.PART_VS, K.PART_FS), cut: program(gl, K.FULL_VS, K.CUT_FS), wave: program(gl, K.FULL_VS, K.WAVE_FS), pair: program(gl, K.PAIR_VS, K.PAIR_FS), add: program(gl, K.FULL_VS, K.ADD_FS), down: program(gl, K.FULL_VS, K.DOWN_FS), up: program(gl, K.FULL_VS, K.UP_FS), last: program(gl, K.FULL_VS, K.LAST_FS) };
  const none = gl.createVertexArray(), HALF = gl.HALF_FLOAT, info = { casts: 0, stills: 0, lines: 0, flying: 0 };
  const load = (d) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, 12 * k); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: d.i.length }; };
  const show = (g) => { gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); };
  const G = { room: load(room()) }, part = inside(), PART = load(part);
  // the person: once with every triangle and once with fewer
  const skin = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, skin); gl.bufferData(gl.ARRAY_BUFFER, B.raw, gl.STATIC_DRAW);
  const person = [B.tri, B.few].map((t) => { const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, skin); for (const [k, n, type, norm, off] of [[0, 3, gl.UNSIGNED_SHORT, true, 0], [1, 2, gl.BYTE, true, 6], [2, 4, gl.UNSIGNED_BYTE, true, 8], [3, 2, gl.UNSIGNED_BYTE, false, 12]]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, type, norm, 16, off); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, t, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: t.length, t }; });
  const drawPerson = (few) => { const g = person[few ? 1 : 0]; gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); };
  const pairs = (() => { const vao = gl.createVertexArray(), buf = gl.createBuffer(), data = new Float32Array(4 * 128); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null); return { vao, buf, data }; })();
  const lines = (() => { const vao = gl.createVertexArray(), buf = gl.createBuffer(), data = new Float32Array(12 * MAX_LINE); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, 16 * k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null); return { vao, buf, data }; })();

  // ---- textures and the places to draw into
  const setup = (t, filter = gl.LINEAR) => { gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  const target = (w, h, inner = gl.RGBA16F, type = HALF, deep = false) => { const t = gl.createTexture(); setup(t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, type, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let r = null; if (deep) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); } return { t, f, w, h, r }; };
  const wide = target(680, 512), fine = target(1024, 1024), mask = target(1024, 1024, gl.RGBA8, gl.UNSIGNED_BYTE);
  const SM = 1344, shade = gl.createTexture(), shadeFb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, shade); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM * 3, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const depthTex = (w, h, inner = gl.DEPTH_COMPONENT24) => { const t = gl.createTexture(); setup(t, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); return t; }, deepFb = (t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return f; };
  const rows = depthTex(K.ROW_W, 3 * R), rowsFb = deepFb(rows), field = gl.createTexture(); setup(field); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, GRID.ns, GRID.nx, 0, gl.RED, gl.FLOAT, new Float32Array(GRID.ns * GRID.nx));
  let T = null;
  function targets(w, h) {
    if (T && T.w === w && T.h === h) return false; if (T) { for (const t of [T.still, T.flat, ...T.chain]) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } gl.deleteTexture(T.deep); gl.deleteFramebuffer(T.deepFb); gl.deleteFramebuffer(T.fb); for (const r of T.rb) gl.deleteRenderbuffer(r); }
    T = { w, h, rb: [], chain: [], still: target(w, h), flat: target(w, h), deep: depthTex(w, h) }; T.deepFb = deepFb(T.deep); const can = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), n = Math.min(4, can && can.length ? can[0] : 0); T.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
    for (const [form, at] of [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, form, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); T.rb.push(r); }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('This device cannot hold the picture.');
    let a = w, b = h; for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); T.chain.push(target(a, b)); } return true;
  }
  const bind = (unit, t, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (loc !== undefined) gl.uniform1i(loc, unit); }, full = () => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ---- the light on things. Kept until the person or a lamp moves.
  const L = { parts: new Float32Array(80), sm: new Float32Array(48), q: new Float32Array(9), ax: new Float32Array(9), fine: [0, 0, 1, 1], glow: new Float32Array(3 * K.PATCH), square: new Float32Array(3 * K.PATCH), amb: [0.02, 0.02, 0.02], area: 1 };
  const skinned = (u) => { gl.uniform3fv(u.uLo, B.lo); gl.uniform3fv(u.uHi, B.hi); gl.uniformMatrix4fv(u.uPart, false, L.parts); };
  function place(pose, apart) {
    pose.parts.forEach(({ R, t }, k) => L.parts.set([R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1], 16 * k));
    const mid = [-0.05, 0.86, pose.z];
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
  // How far the light of each lamp gets in the slice that goes to `spot`, for each of the places across its lens.
  function slice(spot, apart) {
    const { D, N } = M.sliceOf(spot); gl.bindFramebuffer(gl.FRAMEBUFFER, rowsFb); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.viewport(0, 0, K.ROW_W, 3 * R); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.row.p); const u = P.row.u; skinned(u); gl.uniform3fv(u.uD, D); gl.uniform3fv(u.uN, N);
    for (let i = 0; i < 3; i++) for (let k = 0; k < R; k++) { const q = M.lampAt(i, apart); gl.viewport(0, i * R + k, K.ROW_W, 1); gl.uniform3f(u.uFrom, q[0] + ACROSS[k], q[1], q[2]); drawPerson(true); }
  }
  const premul = (on) => { if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND); }, rowsAt = (u, unit) => { bind(unit, rows, u.uRows); gl.uniform1fv(u.uAcross, ACROSS); };
  function roomSheets(VP, cam, mixNow, o, pass) {
    gl.useProgram(P.room.p); const u = P.room.u; lamps(u, mixNow); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, cam); gl.uniform1f(u.uRoom, o.room); gl.uniform1f(u.uOpen, o.open); gl.uniform1f(u.uSlow, o.slow); gl.uniform1i(u.uPass, pass); gl.uniform3fv(u.uMove, [L.q[0], 0, 0, L.q[3], 0, 0, L.q[6], 0, 0, 0, 0, 0]); bind(1, wide.t, u.uWide); bind(2, fine.t, u.uFine); gl.uniform4f(u.uWideAt, WIDE.x, WIDE.y, WIDE.w, WIDE.h); gl.uniform4fv(u.uFineAt, L.fine); show(G.room);
  }
  // the camera in a lamp's own directions, for the face of its cut
  const own = (f, v) => [dot(v, f.X), dot(v, f.Y), dot(v, f.A)], turnOf = (f) => new Float32Array([...f.X, ...f.Y, ...f.A]);
  function faceOf(u, f, v) { const from = own(f, sub(v.cam, f.O)); gl.uniform3fv(u.uFrom, from); gl.uniform3fv(u.uFwL, own(f, v.fw)); gl.uniform3fv(u.uRtL, own(f, v.rt)); gl.uniform3fv(u.uUpL, own(f, v.up)); gl.uniform3f(u.uView, v.tan, v.asp, 0); gl.uniform1fv(u.uFace, FACE); gl.uniform2f(u.uMiddle, -v.cx, -v.cy); }
  function lampInside(VP, v, o) {
    o.frames.forEach((f, i) => {
      if (v.dist < 0.03 && i !== o.lamp) return; const glow = [0, 1, 2].map((c) => o.mix[3 * i + c]); gl.useProgram(P.cut.p); let u = P.cut.u; faceOf(u, f, v); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix3fv(u.uTurn, false, turnOf(f)); gl.uniform2f(u.uPx, v.w, v.h); gl.uniform3fv(u.uGlow, glow); gl.uniform1f(u.uSteady, o.steady); gl.uniform1f(u.uToe, Math.atan2(f.A[0], -f.A[2])); premul(true); full();
      gl.useProgram(P.part.p); u = P.part.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix3fv(u.uTurn, false, turnOf(f)); gl.uniform3fv(u.uFrom, own(f, sub(v.cam, f.O))); gl.uniform3fv(u.uGlow, glow); gl.uniform1f(u.uSteady, o.steady); premul(false); gl.bindVertexArray(PART.vao); gl.drawElements(gl.TRIANGLES, part.solid, gl.UNSIGNED_INT, 0);
    });
  }
  // lines: [ax, ay, az, bx, by, bz] from the camera, width in dots, color, strength, and the share of the way over which it fades in
  function ribbons(list, VP, v) {
    let n = 0; for (const l of list) { if (n >= MAX_LINE) break; lines.data.set([l.a[0], l.a[1], l.a[2], l.w, l.b[0], l.b[1], l.b[2], l.fade ?? 0, l.c[0], l.c[1], l.c[2], l.s], 12 * n++); } info.lines = n; if (!n) return;
    gl.useProgram(P.line.p); const u = P.line.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform2f(u.uPx, v.w, v.h); gl.uniform1f(u.uNear, v.near); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(lines.vao); gl.bindBuffer(gl.ARRAY_BUFFER, lines.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines.data.subarray(0, 12 * n)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  // v: the camera (cam, fw, up, dist, tan, asp, cx, cy, w, h). o: what to show; main.js makes it.
  let VP = null, kept = '';
  function still(v, o) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb); gl.viewport(0, 0, v.w, v.h); gl.depthMask(true); gl.clearColor(0.002, 0.003, 0.006, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); premul(false);
    if (v.dist > 0.02 || o.zoom > 2) { roomSheets(VP, v.cam, o.mix, o, 0); gl.useProgram(P.body.p); const u = P.body.u; skinned(u); lamps(u, o.mix); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, v.cam); gl.uniform3fv(u.uEyes, [...B.eyes.l, ...B.eyes.r]); gl.uniform3fv(u.uKnee, B.knuckles.flat()); drawPerson(false); }
    if (o.open > 0) { lampInside(VP, v, o); if (o.open < 1) { gl.colorMask(false, false, false, false); roomSheets(VP, v.cam, o.mix, o, 1); gl.colorMask(true, true, true, true); premul(true); roomSheets(VP, v.cam, o.mix, o, 1); premul(false); } }
    if (o.sheet > 0) { gl.useProgram(P.sheet.p); const u = P.sheet.u; lamps(u, o.mix); rowsAt(u, 1); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uCam, v.cam); gl.uniform3fv(u.uD, o.slice.D); gl.uniform1f(u.uFar, o.slice.L); gl.uniform1f(u.uShow, o.sheet); gl.uniform1fv(u.uOn, o.on); premul(true); gl.depthMask(false); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); premul(false); }
    if (o.ring) { gl.useProgram(P.ring.p); const u = P.ring.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uAt, sub([...o.ring.at, 0], v.cam)); gl.uniform1f(u.uR, o.ring.r); gl.uniform1f(u.uPxR, o.ring.px); gl.uniform1f(u.uShow, o.ring.show); premul(true); gl.depthMask(false); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); premul(false); }
    ribbons(o.lines, VP, v);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.still.f); gl.blitFramebuffer(0, 0, v.w, v.h, 0, 0, v.w, v.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.deepFb); gl.blitFramebuffer(0, 0, v.w, v.h, 0, 0, v.w, v.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); info.stills++;
  }
  function flying(v, o) {      // the light on its way, one call for each set of streaks
    if (!o.fly.length) return; info.flying = 0; for (const hit of [true, false]) {
      const prog = hit ? P.hit : P.fly, u = prog.u; gl.useProgram(prog.p); gl.uniformMatrix4fv(u.uVP, false, VP); rowsAt(u, 1); bind(2, T.deep, u.uDepth); gl.uniform2f(u.uClip, v.near, v.far); bind(4, wide.t, u.uWide); bind(5, fine.t, u.uFine); gl.uniform4f(u.uWideAt, WIDE.x, WIDE.y, WIDE.w, WIDE.h); gl.uniform4fv(u.uFineAt, L.fine); gl.uniform3fv(u.uCam, v.cam); gl.uniform3fv(u.uFw, v.fw); gl.uniform2f(u.uPx, v.w, v.h); gl.uniform1f(u.uTan, v.tan); gl.uniform1f(u.uNear, v.near); gl.uniform1f(u.uFar, o.slice.L); gl.uniform1f(u.uFlat, REF);
      for (const [n, k] of [['uQ', 'q'], ['uO', 'O'], ['uA', 'A'], ['uX', 'X']]) gl.uniform3fv(u[n], o.frames.flatMap((f) => f[k])); gl.uniform3fv(u.uTint, o.tint); gl.bindVertexArray(none); gl.enable(gl.BLEND); if (hit) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const s of o.fly) { if (hit && !(s.speck > 0)) continue; gl.uniform1i(u.uMode, s.local ? 1 : 0); gl.uniform1i(u.uSeed, s.seed); gl.uniform3f(u.uMid, s.mid[0], s.mid[1], 0); gl.uniform2f(u.uR, s.r[0], s.r[1]); gl.uniform1f(u.uLean, s.lean); gl.uniform1fv(u.uOn, s.on); gl.uniform1f(u.uTurn, s.turn); gl.uniform1f(u.uStep, s.step); gl.uniform1f(u.uPeriod, s.period); gl.uniform1f(u.uBack, s.back); gl.uniform1f(u.uOut, s.out); gl.uniform1f(u.uMost, s.most); gl.uniform1f(u.uLinger, s.linger); gl.uniform1f(u.uSpeck, s.speck); gl.uniform1f(u.uShow, hit ? s.show * s.flash : s.show); gl.uniform1f(u.uWidth, s.width); gl.uniform1f(u.uTail, s.tail); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n); if (!hit) info.flying += s.n; }
    } gl.disable(gl.BLEND);
  }
  let sent = -1;
  function chip(v, o) {      // the wave in the chip, and the electrons that make it
    const w = o.wave, f = o.frames[o.lamp]; premul(true); gl.useProgram(P.wave.p); let u = P.wave.u; bind(1, field, u.uField); if (sent !== `${w.lamp}|${w.t}`) { sent = `${w.lamp}|${w.t}`; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID.ns, GRID.nx, gl.RED, gl.FLOAT, w.E); }
    faceOf(u, f, v); gl.uniform3fv(u.uGlow, o.tint.slice(3 * o.lamp, 3 * o.lamp + 3)); gl.uniform4f(u.uGrid, GRID.from, GRID.ns * GRID.d, GRID.nx * GRID.d, 0); gl.uniform1f(u.uShow, o.waves); full();
    let n = 0; for (const p of w.pairs) { if (p.left <= 0) continue; const t = 1 - p.left, k = o.waves * clamp(p.left * 4); pairs.data.set([p.x * 1e-6, (p.s + 0.035 - 0.07 * t) * 1e-6, 0, k], 4 * n++); pairs.data.set([p.x * 1e-6, (p.s - 0.035) * 1e-6, 1, k], 4 * n++); }
    gl.useProgram(P.pair.p); u = P.pair.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix3fv(u.uTurn, false, turnOf(f)); gl.uniform3fv(u.uFrom, own(f, sub(v.cam, f.O))); gl.uniform1f(u.uSize, 0.028e-6); gl.bindVertexArray(pairs.vao); gl.bindBuffer(gl.ARRAY_BUFFER, pairs.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pairs.data.subarray(0, 4 * n)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); premul(false);
  }
  // key: changes whenever anything but the moving light has changed
  function draw(v, o, key) {
    if (targets(v.w, v.h)) kept = ''; if (key !== kept) { v.near = Math.min(0.08, v.dist * (v.dist > 0.012 ? 0.08 : 0.06)); v.far = v.dist > 0.012 || o.zoom > 2 ? 12 : 0.4; const Pm = perspective(2 * Math.atan(v.tan), v.asp, v.near, v.far); Pm[8] = -v.cx; Pm[9] = -v.cy; VP = mul4(Pm, lookAt([0, 0, 0], v.fw, v.up)); still(v, o); kept = key; }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, T.flat.f); gl.viewport(0, 0, v.w, v.h); gl.useProgram(P.add.p); bind(0, T.still.t, P.add.u.uT); gl.uniform1f(P.add.u.uK, 1); full(); if (o.waves > 0) chip(v, o); flying(v, o);
    // together, with a little spill round the lamps, as in a camera or an eye
    const spill = o.spill > 0 && T.chain.length > 1; if (spill) {
      gl.useProgram(P.down.p); bind(0, T.flat.t, P.down.u.uT); let from = T.flat; T.chain.forEach((c, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c.f); gl.viewport(0, 0, c.w, c.h); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform2f(P.down.u.uPix, 0.5 / from.w * 2, 0.5 / from.h * 2); gl.uniform1f(P.down.u.uTop, i ? 0 : 30); full(); from = c; });
      gl.useProgram(P.up.p); gl.uniform1i(P.up.u.uT, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.chain.length - 1; i > 0; i--) { const a = T.chain[i], b = T.chain[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform2f(P.up.u.uPix, 1 / a.w, 1 / a.h); gl.uniform1f(P.up.u.uK, 0.62); full(); } gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, v.w, v.h); gl.useProgram(P.last.p); bind(0, T.flat.t, P.last.u.uT); bind(1, T.chain[0].t, P.last.u.uB); gl.uniform1f(P.last.u.uSpill, spill ? o.spill : 0); full(); gl.activeTexture(gl.TEXTURE0);
  }
  return { draw, cast, slice, info, person, light: L, blocked: { wide, fine } };
}
