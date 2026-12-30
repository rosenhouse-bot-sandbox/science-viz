// Floating balls: draws the room, the balls and the air with WebGL 2.
import * as M from './model.js?v=03a93952';
import { program } from '../gl/gl.js?v=03a93952';
import { VS, FS, DOT_VS, DOT_FS } from './look.js?v=03a93952';
import { MAX, SIZE } from './dots.js?v=03a93952';
const num = (v) => (Number.isInteger(v) ? v + '.0' : String(v)), lin = (hex) => [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2);
// the panels of each ball, going round it: the lower and the upper ball as in the film, and a third
export const DYES = [[0xf07a1e, 0x4fb4e6, 0x2f9e4f, 0xf4cf2b, 0xd92f2f, 0xf3f3ee], [0x6fd0b0, 0xf6d32d, 0xd8302f, 0x2b62c4, 0xf0a32a, 0xf3f3ee], [0xe85a9b, 0xf3f3ee, 0x3f7fd6, 0xf3f3ee, 0x7a4bb8, 0xf3f3ee]];

export function scene(gl) {
  const src = FS.replace('float(BALL_R)', num(M.R)).replace('float(TUBE_RI)', num(M.TUBE.ri)).replace('float(TUBE_RO)', num(M.TUBE.ro)).replace('float(TABLE_Y)', num(M.TABLE)).replace('float(BACK_Z)', num(M.BACK)).replace('float(SIDE_X)', num(M.SIDE)).replace('float(FRONT_Z)', num(M.FRONT));
  const room = program(gl, VS, src), dot = program(gl, DOT_VS, DOT_FS), none = gl.createVertexArray(), vao = gl.createVertexArray(), buf = gl.createBuffer(), dyes = DYES.map((d) => new Float32Array(d.flatMap((h) => lin(h)))), C = new Float32Array(54);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, MAX * SIZE * 4, gl.DYNAMIC_DRAW);
  [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 1, 10]].forEach(([loc, n, at]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, SIZE * 4, at * 4); gl.vertexAttribDivisor(loc, 1); }); gl.bindVertexArray(null);
  const O = new Float32Array(9), P = new Float32Array(9), Q = new Float32Array(12), scaled = new Float32Array(MAX * SIZE);
  // v: the camera (cam in meters; fw, rt, up; tan; cx, cy; height: of the view, m) and how much light there is. dots: from dots.js, counted from the place v.org.
  function draw(v, balls, dots) {
    const U = v.height, n = balls.length; gl.viewport(0, 0, v.w, v.h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    balls.forEach((b, i) => { const low = [b.p[0], b.p[1] - M.R, b.p[2]]; for (let c = 0; c < 3; c++) { O[i * 3 + c] = (v.cam[c] - low[c]) / U; P[i * 3 + c] = b.p[c]; } Q.set(b.q, i * 4); C.set(dyes[b.dye ?? i], i * 18); });
    const all = [...balls.map((b, i) => [i, b.p]), [3, [0, Math.min(-0.05, 0), 0]]].map(([i, p]) => [i, (p[0] - v.cam[0]) * v.fw[0] + (p[1] - v.cam[1]) * v.fw[1] * 0.2 + (p[2] - v.cam[2]) * v.fw[2]]).sort((a, b) => b[1] - a[1]).map((e) => e[0]); while (all.length < 4) all.push(-1);
    const both = (g) => { gl.useProgram(g.p); gl.uniform2f(g.u.uRes, v.w, v.h); gl.uniform2f(g.u.uC, v.cx, v.cy); gl.uniform3fv(g.u.uFw, v.fw); gl.uniform3fv(g.u.uRt, v.rt); gl.uniform3fv(g.u.uUp, v.up); gl.uniform1f(g.u.uTan, v.tan); gl.uniform1i(g.u.uN, n); gl.uniform3fv(g.u.uO, O); gl.uniform1f(g.u.uK, U / M.R); };
    both(room); const u = room.u; gl.uniform3fv(u.uCam, v.cam); gl.uniform1f(u.uRoom, v.room); gl.uniform1f(u.uLit, v.lit); gl.uniform1f(u.uNM, U < 3e-6 ? 1e-9 / U : 0); gl.uniform1f(u.uMark, v.mark); gl.uniform1iv(u.uOrder, all); gl.uniform3fv(u.uP, P); gl.uniform3f(u.uGlow, ...[0, 1, 2].map((i) => (i >= n ? 0 : balls[i] === v.hero ? v.lit : v.lit * v.others))); gl.uniform4fv(u.uQ, Q); gl.uniform3fv(u.uCol, C);
    gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (dots.n) {
      const k = 1 / U, a = dots.out; for (let i = 0; i < dots.n; i++) { const w = i * SIZE; for (let c = 0; c < 6; c++) scaled[w + c] = a[w + c] * k; for (let c = 6; c < SIZE; c++) scaled[w + c] = a[w + c]; if (a[w + 10] > 0) scaled[w + 10] *= k; }
      both(dot); gl.uniform1f(dot.u.uDot, dots.dot); gl.uniform3f(dot.u.uCamO, ...v.cam.map((x, c) => (x - v.org[c]) / U)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, scaled, 0, dots.n * SIZE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, dots.n); gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }
  return { draw };
}
