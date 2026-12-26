// Plasma globe: draws the room, the globe, its streamers and, close in, the electrons and atoms, at one moment from one camera.
import * as M from './model.js?v=c81e4d9c';
import * as K from './look.js?v=c81e4d9c';
import { stand, ball, glass, finger, LONG, OUT } from './shape.js?v=c81e4d9c';
import { curve, N, FORK } from './streamers.js?v=c81e4d9c';
import { beside, balls, ION, ELECTRON } from './close.js?v=c81e4d9c';
import { program, perspective, lookAt, mul4 } from '../gl/gl.js?v=c81e4d9c';
const { clamp, mix, smooth, R_GLASS, R_BALL, XE_LIGHT, NE_LIGHT } = M;

export const CORE = 0.055;                         // cm: the width of the glow of a streamer, for a bright line about 1 mm wide
const FLARE = 1.5, SEG_F = 16, MAX_SEG = 1500, MAX_DOT = 9000;
// how wide and how bright a streamer is, by how far it is from the ball and how far it still has to go: it opens out where it meets the glass
export const widthAt = (s, left) => CORE + 0.03 * Math.exp(-s / 0.15) + 0.30 * clamp(1 - left / FLARE, 0, 1) ** 2.2;
const strength = (s, long, w) => (1 - 0.30 * clamp(s / long, 0, 1)) * (CORE / w) ** 1.1;
const GAIN = [1.7, 1.5, 0.30];                     // how strongly the camera takes up the streamers' light at the first three stops
// How much each thing shows at each zoom. As time slows, less of the room's light reaches the camera in each picture, so the room goes dark.
export const ballGlow = (ph) => 1.15 * M.light(ph - M.LAUNCH, 0.25);      // the glow on the ball, ph µs into the cycle
export const show = (z) => ({ room: mix(1, 0.40, smooth(0.2, 1, z)) * (1 - smooth(1.15, 1.9, z)), glow: 1 - smooth(2.05, 2.4, z), whole: smooth(1.45, 1.85, z) * (1 - smooth(2.84, 2.90, z)), pairs: smooth(1.45, 1.8, z), atoms: smooth(2.81, 2.90, z), gain: Math.exp(mix(Math.log(GAIN[0]), Math.log(GAIN[1]), smooth(0.7, 1, z)) + (Math.log(GAIN[2]) - Math.log(GAIN[1])) * smooth(1.05, 1.95, z)) });

export function scene(gl) {
  const hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');
  const P = { back: program(gl, K.FULL_VS, K.BACK_FS), solid: program(gl, K.SOLID_VS, K.SOLID_FS), glass: program(gl, K.SOLID_VS, K.GLASS_FS), seg: program(gl, K.SEG_VS, K.SEG_FS), skin: program(gl, K.SKIN_VS, K.SKIN_FS), spot: program(gl, K.SPOT_VS, K.SPOT_FS), dot: program(gl, K.DOT_VS, K.DOT_FS), atom: program(gl, K.ATOM_VS, K.ATOM_FS), down: program(gl, K.FULL_VS, K.DOWN_FS), up: program(gl, K.FULL_VS, K.UP_FS), last: program(gl, K.FULL_VS, K.LAST_FS) };
  const none = gl.createVertexArray();
  const load = (d) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, 12 * k); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: d.i.length };
  };
  const G = { stand: load(stand()), ball: load(ball()), glass: load(glass()), finger: load(finger()) };
  const each = (floats, count) => { const vao = gl.createVertexArray(), buf = gl.createBuffer(), data = new Float32Array(floats * count); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); for (let k = 0; k < floats / 4; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, floats * 4, 16 * k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null); return { vao, buf, data, floats, max: count }; };
  const segs = each(SEG_F, MAX_SEG), dots = each(8, MAX_DOT), spots = each(8, 40);
  const cards = (I, n) => { gl.bindVertexArray(I.vao); gl.bindBuffer(gl.ARRAY_BUFFER, I.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, I.data.subarray(0, n * I.floats)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };
  const coarse = new Float32Array(8 * K.SEGS), feet = new Float32Array(80), info = { segs: 0, dots: 0, atoms: 0, hdr };

  const coarseTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, coarseTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, K.SEGS, 2); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  // ---- where the picture is put together
  let T = null;
  function targets(w, h) {
    if (T && T.w === w && T.h === h) return; if (T) { for (const t of T.all) gl.deleteTexture(t); for (const f of T.fbs) gl.deleteFramebuffer(f); for (const r of T.rbs) gl.deleteRenderbuffer(r); }
    T = { w, h, all: [], fbs: [], rbs: [], chain: [] }; const inner = hdr ? gl.RGBA16F : gl.RGBA8, type = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    const tex = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, gl.RGBA, type, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); T.all.push(t); T.fbs.push(f); return { t, f, w, h }; };
    T.flat = tex(w, h); const can = gl.getInternalformatParameter(gl.RENDERBUFFER, inner, gl.SAMPLES), n = Math.min(4, can && can.length ? can[0] : 0);
    T.fb = gl.createFramebuffer(); T.fbs.push(T.fb); gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
    for (const [form, at] of [[inner, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, form, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); T.rbs.push(r); }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('This device cannot hold the picture.');
    let a = w, b = h; for (let i = 0; i < 6 && Math.min(a, b) > 12; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); T.chain.push(tex(a, b)); }
  }

  // ---- the streamers, cut into pieces. hero: the one that the view goes into (its id and how far along it, 0 to 1).
  const even = (n) => Array.from({ length: n + 1 }, (_, i) => i / n), U = even(56), V = even(20), COARSE = [0, 0.012, 0.027, 0.045, 0.068, 0.095, 0.13, 0.17, 0.22, 0.29, 0.38, 0.50, 0.65, 0.82, 1];
  function lines(S, hero, h) {
    const out = [];
    for (const f of S.list) {
      let us = U; const isHero = hero && f.id === hero.id;
      if (isHero) { const d = Math.min(1 / 80, Math.max(h, 0.18) * 0.06 / f.long), near = Array.from({ length: 25 }, (_, i) => hero.u + (i - 12) * d); us = [...U.filter((u) => Math.abs(u - hero.u) > d * 12.4), ...near].sort((a, b) => a - b); }      // finer near the place that the view goes into
      const c = curve(f.p, us), seen = f.age < 0.05 ? f.age / 0.05 : f.dying ? 1 - f.dying / 0.05 : 1; out.push({ f, c, power: f.power * seen, isHero });      // one comes and goes much faster than an eye can follow, which sees it fade over a twentieth of a second
      if (f.fork) { const j = f.forkAt / (N - 1), at = curve(f.p, [0, ...U.filter((u) => u > 0 && u < j), j]).pop(), g = (f.forkEnd ? 1 - f.forkEnd / 0.05 : Math.min(1, f.forkAge / 0.05)); out.push({ f, c: curve(f.fork, V, at[3], at[4]), power: f.power * 0.55 * g, fork: true }); }
    }
    return out;
  }

  // v: the camera (cam, rt, up, fw, dist, tan, asp, cx, cy, w, h, dpr, height). o: { z, ph, S, hero, inst, rise, finger, near, moment, playing }
  function draw(v, o) {
    const { z, S } = o, on = show(z), cam = v.cam, far = v.dist < 0.001 ? v.dist * 40 : v.dist * 3 + 60; targets(v.w, v.h);
    const near = v.dist * 0.05, Pm = perspective(2 * Math.atan(v.tan), v.asp, near, far); Pm[8] = -v.cx; Pm[9] = -v.cy; const VP = mul4(Pm, lookAt([0, 0, 0], v.fw, v.up));
    const lens = [v.tan * v.asp, v.tan], mid = [v.cx, v.cy];
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb); gl.viewport(0, 0, v.w, v.h); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

    // what each streamer shines with now
    const L = on.glow > 0 ? lines(S, o.hero, v.height) : [], gain = on.gain * on.glow; let n = 0, k = 0, fn = 0, sn = 0;
        const D = segs.data; for (const l of L) {
      const c = l.c, long = c[c.length - 1][3], s0 = c[0][3]; l.long = long;
      for (let i = 0; i < c.length - 1 && n < MAX_SEG; i++) {
        const a = c[i]; let b = c[i + 1];
        // the piece that the tip is in now ends at the tip
        if (o.inst > 0.999) { if (a[4] >= o.ph) break; if (b[4] > o.ph) { const w = (o.ph - a[4]) / (b[4] - a[4]); b = b.map((q, k) => mix(a[k], q, w)); } }
        const wa = widthAt(l.fork ? 9 : a[3], long - a[3]), wb = widthAt(l.fork ? 9 : b[3], long - b[3]), q = n++ * SEG_F;
        D[q] = a[0] - cam[0]; D[q + 1] = a[1] - cam[1]; D[q + 2] = a[2] - cam[2]; D[q + 3] = wa; D[q + 4] = b[0] - cam[0]; D[q + 5] = b[1] - cam[1]; D[q + 6] = b[2] - cam[2]; D[q + 7] = wb;
        D[q + 8] = l.power * strength(a[3], long, wa); D[q + 9] = l.power * strength(b[3], long, wb); D[q + 10] = M.neonAt(a[3] / long); D[q + 11] = M.neonAt(b[3] / long); D[q + 12] = o.ph - a[4]; D[q + 13] = o.ph - b[4]; D[q + 14] = D[q + 15] = 0;
      }
      // a few coarse pieces, for the mirrors and for the light that falls on things
      const pick = l.fork ? [0, 0.2, 0.45, 0.72, 1] : COARSE; if (k + pick.length + 1 <= K.SEGS) for (let i = 0; i <= pick.length; i++) {      // an odd number of places and one spare, so that pairs of pieces start on even numbers
        const at = (u) => { let j = 0; while (j < c.length - 1 && (c[j][3] - s0) < u * (long - s0) - 1e-9) j++; return c[j]; }, last = i >= pick.length - 1, a = at(pick[Math.min(i, pick.length - 1)]), b = last ? a : at(pick[i + 1]), m = last ? a : at((pick[i] + pick[i + 1]) / 2), nn = M.neonAt(m[3] / long);
        const lit = l.power * (1 - 0.3 * m[3] / long) * mix(1, (M.light(o.ph - a[4], 0.2) + M.light(o.ph - b[4], 0.2) + M.light(o.ph - m[4], 0.2)) / 3, o.inst) * gain * (l.f.held && !l.fork ? 1 + 2 * smooth(0.6, 1, (m[3] - s0) / (long - s0)) : 1);      // under a finger the end is the brightest
        for (let q = 0; q < 3; q++) { coarse[4 * k + q] = a[q] - cam[q]; coarse[4 * (K.SEGS + k) + q] = mix(XE_LIGHT[q], NE_LIGHT[q], nn) * lit; } coarse[4 * k + 3] = CORE * 1.2; coarse[4 * (K.SEGS + k) + 3] = last ? 0 : 1; k++;
      }
      // where it stands on the ball and where it ends on the glass
      if (!l.fork && fn < 20) { const a = c[0]; for (let q = 0; q < 3; q++) feet[4 * fn + q] = a[q] / R_BALL; feet[4 * fn + 3] = l.power; fn++; }
      if (sn < spots.max) { const e = c[c.length - 1], r = Math.hypot(e[0], e[1], e[2]), q = sn++ * 8, B = spots.data, hold = l.f.held && !l.fork ? 1.5 : 1, t = mix(1, M.light(o.ph - e[4], 0.06), o.inst) * l.power * gain * 0.10 * hold; for (let c = 0; c < 3; c++) { B[q + c] = e[c] / r; B[q + 4 + c] = mix(XE_LIGHT[c], NE_LIGHT[c], 0.62) * t; } B[q + 3] = l.fork ? 0.95 : 1.35 * (hold > 1 ? 1.15 : 1); B[q + 7] = 1; }
    }
    info.segs = n; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, coarseTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, K.SEGS, 2, gl.RGBA, gl.FLOAT, coarse);

    // ---- the room and the solid parts
    if (on.room > 0.002) { gl.disable(gl.DEPTH_TEST); gl.useProgram(P.back.p); gl.bindVertexArray(none); gl.uniform3fv(P.back.u.uRt, v.rt); gl.uniform3fv(P.back.u.uUp, v.up); gl.uniform3fv(P.back.u.uFw, v.fw); gl.uniform2fv(P.back.u.uLens, lens); gl.uniform2fv(P.back.u.uMid, mid); gl.uniform1f(P.back.u.uRoom, on.room); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
    const common = (p, turn = [1, 0, 0, 0, 1, 0, 0, 0, 1], off = [0, 0, 0], press = 0) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform3fv(p.u.uCam, cam); gl.uniformMatrix3fv(p.u.uTurn, false, turn); gl.uniform3fv(p.u.uOff, off); gl.uniform1f(p.u.uPress, press); gl.uniform1f(p.u.uRoom, on.room); gl.uniform1i(p.u.uS, 0); gl.uniform1i(p.u.uSn, k); };
    const mesh = (m) => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0); }, big = v.dist > 0.02;
    const F = o.finger, hand = big && F && F.show > 0 && on.room > 0.05;
    if (big && (on.room > 0.002 || on.glow > 0.01)) { common(P.solid); gl.uniform1f(P.solid.u.uLong, LONG); mesh(G.stand); mesh(G.ball); }
    gl.enable(gl.BLEND);
    // the far wall of the glass, then the streamers inside it, then the near wall
    const wall = (front) => { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE); gl.cullFace(front ? gl.FRONT : gl.BACK); common(P.glass); gl.uniform1f(P.glass.u.uFront, front ? 1 : 0); mesh(G.glass); gl.disable(gl.CULL_FACE); };
    if (big && on.room > 0.002 || (big && on.glow > 0.01)) wall(false);
    gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
    if (gain > 0.001 && L.length) {
      if (sn) { gl.useProgram(P.spot.p); gl.uniformMatrix4fv(P.spot.u.uVP, false, VP); gl.uniform3fv(P.spot.u.uCam, cam); cards(spots, sn); }
      const p = P.seg, u = p.u; gl.useProgram(p.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform2f(u.uPx, v.w, v.h); gl.uniform1f(u.uNear, near); gl.uniform3fv(u.uRt, v.rt); gl.uniform3fv(u.uUp, v.up); gl.uniform3fv(u.uFw, v.fw); gl.uniform2fv(u.uLens, lens); gl.uniform2fv(u.uMid, mid);
      gl.uniform3fv(u.uXe, XE_LIGHT); gl.uniform3fv(u.uNe, NE_LIGHT); gl.uniform1f(u.uInst, o.inst); gl.uniform1f(u.uRise, o.rise); gl.uniform1f(u.uGain, gain); gl.uniform1f(u.uLag, 0.9 / 1.35); if (n) cards(segs, n);
      if (big) { const s = P.skin.u, hum = mix(1, ballGlow(o.ph), o.inst); gl.useProgram(P.skin.p); gl.uniformMatrix4fv(s.uVP, false, VP); gl.uniform3fv(s.uCam, cam); gl.uniform3fv(s.uUp, v.up); gl.uniform1f(s.uR, R_BALL); gl.uniform3fv(s.uTint, [0, 1, 2].map((q) => mix(XE_LIGHT[q], NE_LIGHT[q], 0.42))); gl.uniform1f(s.uAmp, hum * 0.42); gl.uniform1f(s.uGain, gain); gl.uniform4fv(s.uFeet, feet); gl.uniform1i(s.uFn, fn); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    }
    if (big && on.room > 0.002 || (big && on.glow > 0.01)) wall(true);
    if (hand) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); common(P.solid, F.turn, F.off, OUT + 0.008); gl.uniform1f(P.solid.u.uLong, LONG); gl.colorMask(false, false, false, false); mesh(G.finger); gl.colorMask(true, true, true, true); gl.depthMask(false); mesh(G.finger); }

    // ---- close in: dots, then atoms
    info.dots = info.atoms = 0; gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    const dotted = (n) => { gl.useProgram(P.dot.p); gl.uniformMatrix4fv(P.dot.u.uVP, false, VP); gl.uniform2f(P.dot.u.uPx, v.w, v.h); cards(dots, n); };
    if (o.near && (on.whole > 0 || on.pairs > 0)) { const c = beside(dots.data, 0, MAX_DOT, o.near.V, { ...o.near, whole: on.whole, pairs: on.pairs }); info.dots = c; if (c) dotted(c); }
    if (o.near && on.atoms > 0) {
      let c = balls(dots.data, MAX_DOT, o.near.V, o.moment, on.atoms); info.atoms = c; if (c) { gl.useProgram(P.atom.p); gl.uniformMatrix4fv(P.atom.u.uVP, false, VP); gl.uniform3fv(P.atom.u.uRt, v.rt); gl.uniform3fv(P.atom.u.uUp, v.up); cards(dots, c); }
      const V = o.near.V, b = dots.data, e = o.moment.e; c = 0; if (o.moment.xe.ion > 0.01) { for (let k = 0; k < 3; k++) { b[k] = V.F0[k] - cam[k]; b[4 + k] = ION[k]; } b[3] = 200 + V.sizeE * 1.1; b[7] = o.moment.xe.ion * on.atoms; c = 1; }
      for (const [p, i] of [...e].reverse()) { const q = c++ * 8, s = V.sizeE * 1.25; for (let k = 0; k < 3; k++) b[q + k] = V.F0[k] - cam[k] + (v.rt[k] * p[0] + v.up[k] * p[1] + v.fw[k] * p[2]) * 1e-7; b[q + 3] = i ? s * (1 - i * 0.075) * 0.8 : 100 + s; b[q + 4] = ELECTRON[0]; b[q + 5] = ELECTRON[1]; b[q + 6] = ELECTRON[2]; b[q + 7] = (i ? 0.30 * (1 - i / 9) : 1) * on.atoms; } if (c) dotted(c);
    }
    finish(v);
  }

  function finish(v) {
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.flat.f); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(none); gl.activeTexture(gl.TEXTURE0); const pass = (p, from, to, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : v.w, to ? to.h : v.h); gl.useProgram(p.p); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform1i(p.u.uT, 0); if (p.u.uPix) gl.uniform2f(p.u.uPix, 1 / from.w, 1 / from.h); set(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const C = T.chain; C.forEach((c, i) => pass(P.down, i ? C[i - 1] : T.flat, c, (u) => gl.uniform1f(u.uTop, i ? 0 : 24)));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = C.length - 1; i > 0; i--) pass(P.up, C[i], C[i - 1], (u) => gl.uniform1f(u.uK, 0.85)); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (C[0] || T.flat).t); gl.activeTexture(gl.TEXTURE0); pass(P.last, T.flat, null, (u) => { gl.uniform1i(u.uB, 1); gl.uniform1f(u.uSpill, C.length ? 0.050 : 0); gl.uniform1f(u.uSeed, 0); });
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindVertexArray(null);
  }
  return { draw, info };
}
