// Holotheater: draws the films (a dinosaur in a jungle, a whale in the sea) and the theater that shows it, from one camera.
import * as M from './model.js?v=4f13785b';
import * as D from './dino.js?v=4f13785b';
import * as Wh from './whale.js?v=4f13785b';
import * as B from './bits.js?v=4f13785b';
import * as Q from './sea.js?v=4f13785b';
import * as K from './look.js?v=4f13785b';
import * as S from './shape.js?v=4f13785b';
import { program, perspective, lookAt, mul4 } from '../gl/gl.js?v=4f13785b';
const { SCRIM, SCREEN, SIDE, ROWS, wallX, screenZ, rowZ, mix, smooth, clamp } = M;
export const SWEET = [0, M.SEAT.y, M.SEAT.z];              // the film is drawn to line up from the middle of the eighth row
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

// The view from `eye` through a flat window with corners a (lower left), b (lower right) and c (upper left).
export function through(a, b, c, eye, n, f) {
  const r = unit(sub(b, a)), u = unit(sub(c, a)), w = cross(r, u), A = sub(a, eye), d = -dot(A, w), k = n / d, L = dot(r, A) * k, Ri = dot(r, sub(b, eye)) * k, B = dot(u, A) * k, T = dot(u, sub(c, eye)) * k;
  const P = new Float32Array([2 * n / (Ri - L), 0, 0, 0, 0, 2 * n / (T - B), 0, 0, (Ri + L) / (Ri - L), (T + B) / (T - B), -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
  const V = new Float32Array([r[0], u[0], w[0], 0, r[1], u[1], w[1], 0, r[2], u[2], w[2], 0, -dot(r, eye), -dot(u, eye), -dot(w, eye), 1]);
  return { vp: mul4(P, V), lens: [L / n, Ri / n, B / n, T / n], r, u, f: w.map((v) => -v) };
}
export const HZ = 24;                                      // the film runs at 24 pictures a second

export function scene(gl, skin) {      // skin: the dinosaur's; the whale's comes later, through `whale`
  const P = {}, info = { film: 0, tris: 0 }; const prog = (k, vs, fs) => (P[k] = program(gl, vs, fs));
  prog('dino', K.DINO_VS, K.DINO_FS); prog('jungle', K.JUNGLE_VS2, K.JUNGLE_FS); prog('sky', K.JUNGLE_SKY_VS, K.JUNGLE_FS); prog('room', K.ROOM_VS, K.ROOM_FS); prog('screen', K.SCREEN_VS, K.SCREEN_FS); prog('scrim', K.SCRIM_VS, K.SCRIM_FS); prog('haze', K.HAZE_VS, K.HAZE_FS); prog('dot', K.DOT_VS, K.DOT_FS); prog('last', K.HAZE_VS, K.LAST_FS); prog('mark', Q.MARK_VS, Q.MARK_FS); prog('leaf', Q.LEAF_VS, Q.LEAF_FS);
  const none = gl.createVertexArray();
  // meshes: 9 numbers a corner; `inst` gives each copy its own numbers
  const load = (d, inst = null, per = 8) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, 12 * k); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i || d.idx, gl.STATIC_DRAW);
    let n = 0; if (inst) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW); n = inst.length / per; for (let k = 0; k < per / 4; k++) { gl.enableVertexAttribArray(3 + k); gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, per * 4, 16 * k); gl.vertexAttribDivisor(3 + k, 1); } }
    gl.bindVertexArray(null); return { vao, n: (d.i || d.idx).length, type: d.idx ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, copies: n };
  };
  const put = (g) => { gl.bindVertexArray(g.vao); if (g.copies) gl.drawElementsInstanced(gl.TRIANGLES, g.n, g.type, 0, g.copies); else gl.drawElements(gl.TRIANGLES, g.n, g.type, 0); info.tris += g.n / 3 * Math.max(1, g.copies); };

  // ---- textures
  const texture = (w, h, levels) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels || Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels === 1 ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return { t, w, h, mips: levels !== 1 }; };
  const target = (tex, cuts = 1) => {      // a smooth-edged picture to draw into, copied to the texture when done
    const w = tex.w / cuts, h = tex.h / cuts, ms = gl.createFramebuffer(), rb = gl.createRenderbuffer(), db = gl.createRenderbuffer(), fb = gl.createFramebuffer(), n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, db); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db);
    const piece = cuts > 1 ? texture(w, h, 1) : tex; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, piece.t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { begin() { gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); },
      end(i = 0, j = 0) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (cuts > 1) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.bindTexture(gl.TEXTURE_2D, tex.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, i * w, j * h, 0, 0, w, h); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (tex.mips && i === cuts - 1 && j === cuts - 1) { gl.bindTexture(gl.TEXTURE_2D, tex.t); gl.generateMipmap(gl.TEXTURE_2D); } },
      free() { gl.deleteRenderbuffer(rb); gl.deleteRenderbuffer(db); gl.deleteFramebuffer(ms); gl.deleteFramebuffer(fb); if (cuts > 1) gl.deleteTexture(piece.t); } };
  };
  const T = { dino: texture(...K.FILM), near: texture(1024, 1024, 1), back: texture(4096, 2232), left: texture(1024, 880), right: texture(1024, 880) };
  const dinoTo = target(T.dino), nearTo = target(T.near);

  // ---- the jungle, drawn once. Each screen shows the part of one world that lies behind it.
  // the average color of each part of a screen, for the light it throws on the room
  const average = (tex) => { const lv = Math.max(0, Math.ceil(Math.log2(tex.w / 8))), W = Math.max(1, tex.w >> lv), H = Math.max(1, tex.h >> lv), px = new Uint8Array(W * H * 4), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.t, lv); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    return (u0, u1, v0, v1) => { const c = [0, 0, 0]; let n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + 0.5) / W, v = (y + 0.5) / H; if (u < u0 || u > u1 || v < v0 || v > v1) continue; n++; for (let i = 0; i < 3; i++) c[i] += (px[(y * W + x) * 4 + i] / 255) ** 2; } return c.map((q) => q / Math.max(1, n)); }; };
  let avg = {}; const jungleAvg = avg;
  const corners = { back: [[-40, 8.6, SCREEN.z], [40, 8.6, SCREEN.z], [-40, 52.2, SCREEN.z]], right: [[wallX(SIDE.z0), 6, SIDE.z0], [wallX(SIDE.z1), 6, SIDE.z1], [wallX(SIDE.z0), SIDE.y1, SIDE.z0]], left: [[-wallX(SIDE.z1), 6, SIDE.z1], [-wallX(SIDE.z0), 6, SIDE.z0], [-wallX(SIDE.z1), SIDE.y1, SIDE.z1]] };
  {
    const j = S.jungle(), G = { frond: load(j.frond, j.fronds, 12), trunk: load(j.trunk, j.trunks, 12), ground: load(j.ground, new Float32Array([0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0]), 12) };
    for (const k of ['back', 'left', 'right']) {
      const n = k === 'back' ? 2 : 1, to = target(T[k], n), c = corners[k];
      for (let part = 0; part < n * n; part++) {      // the big one is drawn in quarters, which keeps the working memory small
      const i = part % n, j = Math.floor(part / n), on = (u, v) => c[0].map((q, a) => q + (c[1][a] - q) * u + (c[2][a] - q) * v), w = through(on(i / n, j / n), on((i + 1) / n, j / n), on(i / n, (j + 1) / n), SWEET, 8, 700); to.begin();
      gl.useProgram(P.sky.p); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(none); gl.uniform1f(P.sky.u.uSky, 1); gl.uniform4fv(P.sky.u.uLens, w.lens); gl.uniform3fv(P.sky.u.uRt, w.r); gl.uniform3fv(P.sky.u.uUp, w.u); gl.uniform3fv(P.sky.u.uFw, w.f); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(P.jungle.p); gl.enable(gl.DEPTH_TEST); gl.uniform1f(P.jungle.u.uSky, 0); gl.uniform3fv(P.jungle.u.uEye, SWEET); gl.uniformMatrix4fv(P.jungle.u.uVP, false, w.vp); put(G.ground); put(G.trunk); put(G.frond);
      to.end(i, j);
      }
      to.free();
      avg[k] = average(T[k]);
    }
  }
  const dino = load(skin), J = new Float32Array(D.JOINTS * 12);
  const window0 = (r) => through([r[0], r[1], 0], [r[2], r[1], 0], [r[0], r[3], 0], SWEET, 1.2, 200);
  const whole = window0([-SCRIM.hw, SCRIM.y0, SCRIM.hw, SCRIM.y1]); let filmNo = '', rect = [0, 0, 0, 0], rectKey = '';

  // ---- the small things in the film
  const SMALL = 8000, marks = new Float32Array(SMALL * 12), sheets = new Float32Array(B.SHEETS * 12), tubes = []; let nMarks = 0, nSheets = 0;
  const many = (data, first) => { const b = gl.createBuffer(), v = gl.createVertexArray(); gl.bindVertexArray(v); if (first) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, first, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); } const k0 = first ? 3 : 0; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k0 + k); gl.vertexAttribPointer(k0 + k, 4, gl.FLOAT, false, 48, 16 * k); gl.vertexAttribDivisor(k0 + k, 1); } gl.bindVertexArray(null); return { v, b }; };
  const sheet = (() => { const N = 6, a = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) a.push((i + u) / N * 2 - 1, (j + v) / N * 2 - 1, 0); return new Float32Array(a); })(), Mk = many(marks), Sh = many(sheets, sheet);
  function small(w, t, W, H) {      // drawn over the animal, but hidden where they are behind it
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (nSheets) { gl.useProgram(P.leaf.p); const u = P.leaf.u; gl.uniformMatrix4fv(u.uVP, false, w.vp); gl.uniform3fv(u.uEye, SWEET); if (u.uT) gl.uniform1f(u.uT, t); gl.bindVertexArray(Sh.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, sheet.length / 3, nSheets); }
    if (nMarks) { gl.useProgram(P.mark.p); const u = P.mark.u; gl.uniformMatrix4fv(u.uVP, false, w.vp); gl.uniform2f(u.uPx, W, H); gl.bindVertexArray(Mk.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nMarks); }
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  // ---- the sea. Its screens are part of the film too: they are drawn again for each of its pictures.
  let whale = null, sea = null; const JW = new Float32Array(Wh.JOINTS * 12), JF = new Float32Array(Wh.JOINTS * 12);
  function openSea() {
    prog('whale', Q.WHALE_VS, Q.WHALE_FS); prog('sea', Q.SEA_VS, Q.SEA_FS);
    sea = { avg: {}, back: texture(1536, 836), left: texture(512, 440), right: texture(512, 440) }; for (const k of ['back', 'left', 'right']) { sea[k].to = target(sea[k]); sea[k].w0 = through(...corners[k], SWEET, 8, 700); }
  }
  function putWhale(vp, p, J, veil, t) { gl.useProgram(P.whale.p); const u = P.whale.u; gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform4fv(u.uJ, J); gl.uniform4f(u.uFlip, p.left, p.right, p.twist, 0); gl.uniform1f(u.uTip, -0.9 * p.fluke / 0.46); gl.uniform3fv(u.uEye, SWEET); gl.uniform1f(u.uVeil, veil); gl.uniform1f(u.uT, t); put(whale); }
  function screens(t) {
    const far = Wh.pose(t + 14); far.at = [-26 + far.at[0], 34 + far.at[1] - 29, -92 + far.at[2]]; Wh.joints(far, JF);      // a second whale, far behind the first, on the back screen
    for (const k of ['back', 'left', 'right']) { const x = sea[k], w = x.w0, u = P.sea.u; x.to.begin(); gl.disable(gl.DEPTH_TEST); gl.useProgram(P.sea.p); gl.bindVertexArray(none); gl.uniform4fv(u.uLens, w.lens); gl.uniform3fv(u.uRt, w.r); gl.uniform3fv(u.uUp, w.u); gl.uniform3fv(u.uFw, w.f); gl.uniform3fv(u.uEye, SWEET); gl.uniform1f(u.uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); if (k === 'back') putWhale(w.vp, far, JF, 1, t); x.to.end(); if (!sea.avg[k]) sea.avg[k] = average(x); }
  }
  function film(o, want) {      // draws the film's picture for time o.t, and a sharper copy of the part `want` when that is on the screen
    const no = Math.floor(o.t * HZ + 1e-6), t = no / HZ, wet = o.scene === 'sea', name = [o.scene, no, o.bits].join(), key = want ? want.map((v) => v.toFixed(3)).join() : ''; if (name === filmNo && key === rectKey) return;
    let show; if (wet) { if (!sea) openSea(); const p = Wh.pose(t); Wh.joints(p, JW); show = (w) => putWhale(w.vp, p, JW, 0.30, t); }
    else { const p = D.pose(t); D.joints(p, J); show = (w) => { gl.useProgram(P.dino.p); const u = P.dino.u; gl.uniform4fv(u.uJ, J); gl.uniform1f(u.uBreath, p.breath); gl.uniform1f(u.uBlink, p.blink); gl.uniform1f(u.uWet, +o.bits); gl.uniform3fv(u.uEye, SWEET); gl.uniformMatrix4fv(u.uVP, false, w.vp); put(dino); }; }
    if (name !== filmNo) {
      nMarks = nSheets = 0; if (o.bits) { if (wet) { nMarks = B.plankton(t, marks, SMALL); nSheets = B.weed(t, sheets); } else { nMarks = B.rain(t, B.tubes(J, tubes), marks, SMALL); nSheets = B.leaves(t, sheets); } for (const [b, d, n] of [[Mk.b, marks, nMarks], [Sh.b, sheets, nSheets]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.subarray(0, n * 12)); } }
      info.marks = nMarks; info.leaves = nSheets; if (wet) screens(t); dinoTo.begin(); show(whole); small(whole, t, T.dino.w, T.dino.h); dinoTo.end();
    }
    if (want) { rect = want; const w = window0(want); nearTo.begin(); show(w); small(w, t, T.near.w, T.near.h); nearTo.end(); } else rect = [0, 0, 0, 0];
    filmNo = name; rectKey = key; info.film++;
  }

  // ---- the theater
  const R = S.room(), G = { far: load(R.far), near: load(R.near), hung: load(S.hung()), truss: load(S.newTruss()), stand: load(S.stand(LENS_H())), standLow: load(S.stand(LENS_H(true))) }, scr = S.screens();
  function LENS_H(low) { return low ? M.LENS.floor[1] - ROWS[0].y : M.LENS.floor[1]; }
  for (const k in scr) G['s' + k] = load(scr[k]);
  const tip = (lens, y) => Math.atan2(y - lens[1], lens[2]); G.pFloor = load(S.projector(tip(M.LENS.floor, 34), 0.95)); G.pCeil = load(S.projector(tip(M.LENS.ceiling, 23), 0.95)); G.pRear = load(S.projector(1.0, 0.75)); G.pBooth = load(S.projector(-0.12, 0.8));
  G.quad = (() => { const m = new S.Mesh(); m.quad([-SCRIM.hw, SCRIM.y0, 0], [SCRIM.hw, SCRIM.y0, 0], [SCRIM.hw, SCRIM.y1, 0], [-SCRIM.hw, SCRIM.y1, 0], 0); return load(m.data()); })();
  { // seats and the people in them. Three seats in the middle of the first row are taken out for the projector.
    let h = 7; const rnd = () => { h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
    const seats = [], cloth = [], skinT = [], hair = [], tones = [[0.55, 0.36, 0.25], [0.32, 0.19, 0.12], [0.62, 0.44, 0.33], [0.16, 0.09, 0.06], [0.45, 0.28, 0.18]], hairs = [[0.02, 0.015, 0.012], [0.09, 0.05, 0.03], [0.30, 0.20, 0.09], [0.05, 0.03, 0.02], [0.15, 0.145, 0.14]], cl = [[0.16, 0.19, 0.30], [0.32, 0.31, 0.29], [0.30, 0.09, 0.08], [0.08, 0.19, 0.17], [0.05, 0.05, 0.06], [0.34, 0.25, 0.10], [0.19, 0.12, 0.24]];
    for (const r of ROWS) {
      const n = Math.floor(r.hw * 2 / 2.05), odd = n % 2 ? n : n - 1;
      for (let i = 0; i < odd; i++) {
        const x = (i - (odd - 1) / 2) * 2.05; if (r.i === 0 && Math.abs(x) < 3) continue; if (r.i === 11 && [8.2, 22.5].some((a) => Math.abs(Math.abs(x) - a) < 2.2)) continue;
        const z = rowZ(r, x), a = -x / r.R; seats.push(x, r.y, z, a, 1, 1, 1, 1); if (rnd() > (r.i === M.SEAT.row - 1 ? 0.3 : 0.72) || r.i === M.SEAT.row || (r.i === M.SEAT.row - 1 && Math.abs(x) < 5)) continue;
        const size = 0.88 + 0.16 * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)], look = a + (rnd() - 0.5) * 0.3; for (const [list, c] of [[cloth, pick(cl)], [skinT, pick(tones)], [hair, pick(hairs)]]) list.push(x, r.y, z, look, ...c, size);
      }
    }
    G.seats = load(S.seat(), new Float32Array(seats)); const p = S.person(); G.cloth = load(p.cloth, new Float32Array(cloth)); G.skin = load(p.skin, new Float32Array(skinT)); G.hair = load(p.hair, new Float32Array(hair)); info.seats = seats.length / 8; info.people = cloth.length / 8;
  }
  // the screens as patches of light: 8 on the jungle screen, 2 on each side screen, 6 on the scrim
  const LP = new Float32Array(K.PATCHES * 4), LN = new Float32Array(K.PATCHES * 3), LC = new Float32Array(K.PATCHES * 3);
  function patches(o) {
    let i = 0; const add = (p, n, area, c) => { LP.set([...p, area], i * 4); LN.set(n, i * 3); LC.set(c, i * 3); i++; }, area = SCREEN.hw * 2 * (SCREEN.y1 - SCREEN.y0) / 8;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) { const X = mix(-SCREEN.hw, SCREEN.hw, (x + 0.5) / 4); add([X, mix(SCREEN.y0, SCREEN.y1, (y + 0.5) / 2), screenZ(X)], unit([-X / SCREEN.R, 0, 1]), area, avg.back(x / 4, (x + 1) / 4, y / 2, (y + 1) / 2).map((v) => v * o.jungle)); }
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const z = mix(SIDE.z0, SIDE.z1, (k + 0.5) / 2), u = s > 0 ? k / 2 : 0.5 - k / 2; add([s * (wallX(z) - 0.3), mix(SIDE.y0(z), SIDE.y1, 0.5), z], unit([-s, 0, -0.197]), 20 * (SIDE.y1 - SIDE.y0(z)), avg[s > 0 ? 'right' : 'left'](u, u + 0.5, 0.1, 1).map((v) => v * o.jungle * o.sides)); }
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) { const on = +(y ? o.top : o.bottom); add([mix(-SCRIM.hw, SCRIM.hw, (x + 0.5) / 3), mix(SCRIM.y0, SCRIM.y1, (y + 0.5) / 2), o.zs], [0, 0, 1], SCRIM.hw * 2 * (SCRIM.y1 - SCRIM.y0) / 6, [on, on, on]); }
  }

  const MAX = 1200, buf = new Float32Array(MAX * 12), dotBuf = gl.createBuffer(), dotVao = gl.createVertexArray(); gl.bindVertexArray(dotVao); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, 16 * k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null);

  // Light is added up in a picture that holds any brightness, then fitted to the screen. A device without such pictures fits each layer by itself.
  const wideOK = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); let sum = null;
  function sumTo(w, h) {
    if (!wideOK) return null; if (sum && sum.w === w && sum.h === h) return sum; if (sum) { for (const r of sum.rb) gl.deleteRenderbuffer(r); gl.deleteTexture(sum.t); gl.deleteFramebuffer(sum.ms); gl.deleteFramebuffer(sum.fb); }
    const rb = [gl.createRenderbuffer(), gl.createRenderbuffer()], ms = gl.createFramebuffer(), fb = gl.createFramebuffer(), t = gl.createTexture(), can = [...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)], n = Math.max(0, ...can.filter((k) => k <= (w * h > 1.8e6 ? 2 : 4)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms); [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, rb[i]); });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return (sum = { w, h, rb, ms, fb, t });
  }

  // v: the camera (cam, fw, rt, up, dist, tan, asp, cx, cy, w, h). o: z, t (seconds of film), scene ('jungle' or 'sea'), bits (the rain or the plankton), way, gap, top, bottom (the halves of the dinosaur that are on), jungle, sides (0 or 1), near (the rectangle of the scrim in view, or null), dots
  function draw(v, o) {
    info.tris = 0; const zs = M.scrimZ(o.gap), beams = M.halves(M.projectors(o.way, o.gap), o.top, o.bottom), dinoOn = beams.length ? 1 : 0, open = smooth(1.0, 0.72, o.z); film(o, o.near); const from = o.scene === 'sea' ? sea : T; avg = o.scene === 'sea' ? sea.avg : jungleAvg; patches({ ...o, zs });
    v.near = clamp(v.dist * 0.12, 0.003, 1.2); v.far = Math.max(330, v.dist + 90); const Pm = perspective(2 * Math.atan(v.tan), v.asp, v.near, v.far); Pm[8] = -v.cx; Pm[9] = -v.cy; v.vp = mul4(Pm, lookAt(v.cam, v.cam.map((q, i) => q + v.fw[i]), [0, 1, 0]));
    const expo = mix(1.15, 0.40, smooth(2.2, 2.9, o.z)) * mix(1.4, 1, smooth(0.2, 0.95, o.z)), lit = [0.018, 0.021, 0.030].map((q) => q * mix(1, 4.2, open)), lens = new Float32Array(6), part = new Float32Array(4); beams.forEach((b, i) => { lens.set(b.lens, i * 3); part.set([b.y0, b.y1], i * 2); });
    const wide = sumTo(v.w, v.h);
    [T.dino, T.near, from.back, from.left, from.right].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.t); });
    const use = (k) => { const { p, u } = P[k]; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, v.vp); if (u.uLinear) gl.uniform1f(u.uLinear, wide ? 1 : 0); if (u.uCam) gl.uniform3fv(u.uCam, v.cam); if (u.uExpo) gl.uniform1f(u.uExpo, expo); if (u.uLit) gl.uniform3fv(u.uLit, lit);
      ['uDino', 'uNear', 'uBack', 'uSideL', 'uSideR'].forEach((n, i) => { if (u[n]) gl.uniform1i(u[n], i); }); if (u.uRect) gl.uniform4fv(u.uRect, rect); if (u.uShow) gl.uniform4f(u.uShow, dinoOn, o.jungle, o.sides, 0); if (u.uN) gl.uniform1i(u.uN, beams.length); if (u.uLensAt) gl.uniform3fv(u.uLensAt, lens); if (u.uPart) gl.uniform2fv(u.uPart, part); if (u.uZs) gl.uniform1f(u.uZs, zs); if (u.uSweet) gl.uniform3fv(u.uSweet, SWEET);
      if (u.uRt) { gl.uniform3fv(u.uRt, v.rt); gl.uniform3fv(u.uUp, v.up); gl.uniform3fv(u.uFw, v.fw); gl.uniform2f(u.uPx, v.w, v.h); gl.uniform2f(u.uMid, v.cx, v.cy); gl.uniform1f(u.uTan, v.tan); } return u; };
    gl.bindFramebuffer(gl.FRAMEBUFFER, wide ? wide.ms : null); gl.viewport(0, 0, v.w, v.h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.clearColor(...(wide ? [0.0016, 0.0022, 0.0046] : [0.0125, 0.0160, 0.0290]), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const one = () => { gl.vertexAttrib4f(3, 0, 0, 0, 0); gl.vertexAttrib4f(4, 1, 1, 1, 1); }; one();
    const room = () => { const u = use('room'); gl.uniform4fv(u.uLP, LP); gl.uniform3fv(u.uLN, LN); gl.uniform3fv(u.uLC, LC); gl.uniform3f(u.uOff, 0, 0, 0); gl.uniform1f(u.uAlpha, 1); gl.uniform1f(u.uGlow, 0); return u; };
    let u = room(); const at = (g, p = [0, 0, 0], glow = 0) => { gl.uniform3fv(u.uOff, p); gl.uniform1f(u.uGlow, glow); put(g); };
    if (o.z < 2.7) {
      put(G.far); if (open <= 0) put(G.near); gl.disable(gl.CULL_FACE); at(G.hung, [0, 0, zs]);
      const on = (id) => (beams.some((b) => b.id === id) ? 1 : 0), fl = M.LENS.floor, ce = M.LENS.ceiling, low = fl[2] + zs > 6.6; at(G.pFloor, [fl[0], fl[1], fl[2] + zs], on('floor')); at(low ? G.standLow : G.stand, [fl[0], fl[1], fl[2] + zs]); at(G.pCeil, [ce[0], ce[1], ce[2] + zs], on('ceiling')); at(G.truss, [ce[0], ce[1], ce[2] + zs]);
      for (const l of M.REAR) at(G.pRear, l, o.jungle); for (const s of M.SIDES) at(G.pBooth, s.lens, o.jungle * o.sides); if (o.way === 'booth') at(G.pBooth, M.LENS.booth, dinoOn);
      gl.uniform3f(u.uOff, 0, 0, 0); gl.uniform1f(u.uGlow, 0); put(G.seats); put(G.cloth); put(G.skin); put(G.hair); one();
    }
    gl.disable(gl.CULL_FACE); u = use('screen'); gl.uniform1f(u.uAlpha, 1); put(G.sback); if (o.z < 2.7) { put(G.sleft); if (open <= 0) put(G.sright); }
    // haze and the scrim, from the far side to the near side of the scrim
    gl.enable(gl.BLEND); gl.depthMask(false); const front = v.cam[2] > zs, amount = 0.20 * smooth(0.92, 0.55, o.z);
    const haze = (behind) => {
      if (amount <= 0) return; u = use('haze'); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform2f(u.uDepth, v.near, v.far); gl.bindVertexArray(none);
      const beam = (kind, i, L, O, N, U, V, r, c, k) => { gl.uniform1i(u.uKind, kind); gl.uniform1i(u.uI, i); gl.uniform3fv(u.uL, L); gl.uniform3fv(u.uO, O); gl.uniform3fv(u.uNn, N); gl.uniform3fv(u.uUu, U); gl.uniform3fv(u.uVv, V); gl.uniform4fv(u.uR, r); gl.uniform4fv(u.uC, c); gl.uniform1f(u.uAmount, amount * k); gl.drawArrays(gl.TRIANGLES, 0, 3); };
      beams.forEach((b, i) => beam(0, i, b.lens, [0, 0, zs], [0, 0, -1], [1, 0, 0], [0, 1, 0], [-SCRIM.hw, b.y0, SCRIM.hw, b.y1], behind ? [1, 60, 1, 0] : [0, 1, 0, 0], (b.id === 'booth' ? 0.35 : 1) * (o.scene === 'sea' ? 0.55 : 1)));
      if (behind && o.jungle) M.REAR.forEach((l, i) => beam(1, 0, l, [0, 0, SCREEN.z + 1], [0, 0, -1], [1, 0, 0], [0, 1, 0], [SCREEN.hw * (2 * i / 3 - 1), SCREEN.y0, SCREEN.hw * (2 * (i + 1) / 3 - 1), SCREEN.y1], [0, 1, 0, 0], 0.035));
      if (!behind && o.jungle && o.sides) for (const s of M.SIDES) { const z = 9.4, x = s.wall * (wallX(z) - 0.3), al = unit([-s.wall * 0.1974, 0, 1]); beam(2, 0, s.lens, [x, 0, z], unit([s.wall, 0, 0.1974]), al, [0, 1, 0], [-20.2, 12, 20.2, SIDE.y1], [0, 1, 0, 0], 0.006); }
    };
    const dots = (behind) => {
      const n = o.dots ? o.dots(buf, MAX, behind) : 0; info.dots += n; if (!n) return;
      gl.useProgram(P.dot.p); gl.uniform1f(P.dot.u.uLinear, wide ? 1 : 0); gl.uniformMatrix4fv(P.dot.u.uVP, false, v.vp); gl.uniform2f(P.dot.u.uPx, v.w, v.h); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(dotVao); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, n * 12)); gl.disable(gl.DEPTH_TEST); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.enable(gl.DEPTH_TEST);
    };
    haze(front); info.dots = 0; dots(front);
    u = use('scrim'); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); { const P0 = M.NET.pitch, ph = [Math.round(v.at[0] / P0) * P0, Math.round(v.at[1] / P0) * P0]; gl.uniform2fv(u.uPhase, ph); gl.uniform3f(u.uNet, v.cam[0] - ph[0], v.cam[1] - ph[1], v.cam[2] - zs); } put(G.quad);
    haze(!front);
    dots(!front);
    if (open > 0 && open < 1) { gl.enable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); u = room(); gl.uniform1f(u.uAlpha, 1 - open); put(G.near); u = use('screen'); gl.uniform1f(u.uAlpha, 1 - open); put(G.sright); }
    gl.depthMask(true); gl.disable(gl.BLEND);
    if (wide) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, wide.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, wide.fb); gl.blitFramebuffer(0, 0, v.w, v.h, 0, 0, v.w, v.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(P.last.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, wide.t); gl.uniform1i(P.last.u.uPic, 0); gl.uniform1f(P.last.u.uLinear, 0); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    }
  }
  return { draw, info, T, whale: (d) => { whale = load(d); }, get sea() { return sea; }, film };
}
