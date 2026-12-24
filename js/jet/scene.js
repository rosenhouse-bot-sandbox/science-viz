// Jet engine: draws the airplane, the engine and its air at one moment, from one camera.
import * as M from './model.js?v=4462cdc8';
import * as S from './shape.js?v=4462cdc8';
import * as K from './look.js?v=4462cdc8';
import { program, perspective, lookAt, mul4 } from '../gl/gl.js?v=4462cdc8';
const { X, ROWS, clamp, mix, smooth } = M, TAU = 2 * Math.PI;

// The dots stand for air. Each stands for the same mass, so where the air is squeezed they are closer together. Closer in, more
// of them are drawn, each standing for less: g is the grams in one, z the zooms where they come in.
export const DOTS = [
  { g: 1.0, z: [0.45, 0.80], byp: true }, { g: 0.045, z: [1.35, 1.95] }, { g: 0.016, z: [2.45, 2.95] }, { g: 0.0075, z: [3.15, 3.75] },
];
const FUEL_PART = 0.045;               // a dot of fuel stands for this much less than a dot of air, or there would be too few to see
const MAX = 26000, F = 12;
// Air's color stands for its temperature: blue when cold, white near 700 K, orange at the turbine, red in the flame.
export const RAMP = [[220, [0.24, 0.52, 1.0]], [330, [0.42, 0.70, 1.0]], [690, [0.95, 0.93, 0.86]], [950, [1.0, 0.74, 0.34]], [1250, [1.0, 0.45, 0.10]], [2160, [0.80, 0.06, 0.04]]];
export const FUEL_COLOR = [1.0, 0.30, 0.66];
export function heatColor(T, out = [0, 0, 0]) {
  let i = 1; while (i < RAMP.length - 1 && T > RAMP[i][0]) i++; const [a, A] = RAMP[i - 1], [b, B] = RAMP[i], w = clamp((T - a) / (b - a), 0, 1);
  for (let c = 0; c < 3; c++) out[c] = mix(A[c], B[c], w); return out;
}
// How far each part of the near side has been taken away, and how much of the air is drawn, by the zoom.
export const cuts = (z) => ({ cover: smooth(0.40, 0.72, z), casing: smooth(0.68, 0.98, z) });
// When a blade passes more than a third of the gap to the next one in a frame, the blades begin to be a blur; else they would seem to
// stand still or turn backward. hz: how many pictures a second the device draws.
export const blurOf = (row, slow, hz = 60) => (row.k === 'S' ? 0 : smooth(0.32, 0.62, row.om / TAU * row.n / slow / hz));
const hash = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function scene(gl) {
  const back = program(gl, K.BACK_VS, K.BACK_FS), solid = program(gl, K.SOLID_VS, K.SOLID_FS), dotP = program(gl, K.DOT_VS, K.DOT_FS), flame = program(gl, K.FLAME_VS, K.FLAME_FS), none = gl.createVertexArray();
  const load = (d) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, 12 * k); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: d.i.length };
  };
  const shell = S.engineShell(), G = { whole: load(shell.whole), frames: load(shell.frames), coverNear: load(shell.coverNear), caseNear: load(shell.caseNear), pylon: load(S.pylon()), plane: load(S.plane()) }, drum = S.drums().map((d) => d && load(d));
  const blades = ROWS.map(() => [null, null, null]), rings = ROWS.map(() => null);
  const bladeOf = (r, f) => blades[r.i][f] || (blades[r.i][f] = load(S.bladeMesh(r, f))), ringOf = (r) => rings[r.i] || (rings[r.i] = load(S.sweptRing(r)));
  const buf = new Float32Array(MAX * F), dotBuf = gl.createBuffer(), dotVao = gl.createVertexArray();
  gl.bindVertexArray(dotVao); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferData(gl.ARRAY_BUFFER, buf.byteLength, gl.DYNAMIC_DRAW);
  for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, 16 * k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null);
  const A = {}, B = {}, col = [0, 0, 0], info = { dots: 0, tris: 0 };

  // Fills buf with every dot in the view. Which dots exist does not depend on the view: dot i of a path set out i spacings before the first.
  function dots(P, v, z, t, shut, playing) {
    let n = 0; const ang = [0, (M.W1 * t) % TAU, (M.W2 * t) % TAU], t2 = t - shut, ang2 = [0, (M.W1 * t2) % TAU, (M.W2 * t2) % TAU], c = cuts(z), m = v.vp;
    const px = clamp(Math.min(v.fw0, v.fh0 * 1.3) * 0.0038, 2.0, 4.4) * (0.62 + 0.38 * smooth(0.5, 1, z) + 0.35 * smooth(1.5, 3.5, z)) * v.dpr, near = v.near;
    for (let lv = 0; lv < DOTS.length; lv++) {
      const D = DOTS[lv], on = smooth(D.z[0], D.z[1], z); if (on <= 0) continue;
      for (const p of P) {
        const byp = p.stream === 'byp'; if (byp && !D.byp) continue;
        const N = Math.max(1, Math.round(p.kg * p.L * 1000 / D.g / (p.stream === 'fuel' ? FUEL_PART : 1))), gap = p.L / N;      // seconds between dots
        // only the part of the path that can be in the view
        const x0 = lv ? v.x0 : v.far[0], x1 = lv ? v.x1 : v.far[1], ta = M.timeAt(p, x0), tb = p.D[(p.n - 1) * 11 + 1] <= x1 ? p.L : M.timeAt(p, x1) + gap; if (tb <= ta) continue;
        const turn = t / gap, base = Math.floor(turn), fr = turn - base;      // dot number k is at tau = (k + jitter + fr) x gap, and k + 1 a spacing further on
        const k0 = Math.floor(ta / gap) - 1, k1 = Math.min(N - 1, Math.ceil(tb / gap));
        for (let k = Math.max(0, k0); k <= k1; k++) {
          const id = (((k - base) % N) + N) % N, h = hash(id * 7 + p.i * 1009 + lv * 77777), tau = (k + fr + 0.9 * h) * gap; if (tau >= p.L || tau < 0) continue;
          const a0 = TAU * hash(id * 13 + p.i * 2003 + lv * 5555 + 1);
          if (v.phi && lv) { let q = a0 + M.turnAt(p, tau) + Math.PI / 2; q -= Math.round(q / TAU) * TAU; if (q < v.phi[0] || q > v.phi[1]) continue; }      // too far round to be in the view
          M.dotAt(p, tau, a0, ang, A);
          let al = on * (p.stream === 'fuel' ? 1 : smooth(X.far, X.far + 1.2, A.x)) * (1 - smooth(X.end - 2, X.end, A.x));
          if (lv && z > 2.6 && A.z < -0.06) continue;      // behind the drums
          if (byp && A.z > 0) al *= 1 - Math.max(c.cover, smooth(0.3, 0.45, z)); if (al < 0.02) continue;
          const w = m[3] * A.x + m[7] * A.y + m[11] * A.z + m[15]; if (w < near) continue;
          const sx = (m[0] * A.x + m[4] * A.y + m[8] * A.z + m[12]) / w, sy = (m[1] * A.x + m[5] * A.y + m[9] * A.z + m[13]) / w; if (sx < -1.05 || sx > 1.05 || sy < -1.05 || sy > 1.05) continue;
          if (playing && tau - shut > 0) M.dotAt(p, tau - shut, a0, ang2, B); else { B.x = A.x; B.y = A.y; B.z = A.z; }
          if (p.stream === 'fuel' && A.T < M.FUEL_BURNS && A.x < M.CUP_BURN) { col[0] = FUEL_COLOR[0]; col[1] = FUEL_COLOR[1]; col[2] = FUEL_COLOR[2]; } else heatColor(A.T, col);
          const o = n * F; buf[o] = A.x; buf[o + 1] = A.y; buf[o + 2] = A.z; buf[o + 3] = Math.min(px * 2.4, px * v.dist / w); buf[o + 4] = B.x; buf[o + 5] = B.y; buf[o + 6] = B.z; buf[o + 7] = 0; buf[o + 8] = col[0]; buf[o + 9] = col[1]; buf[o + 10] = col[2]; buf[o + 11] = al;
          if (++n >= MAX) return n;
        }
      }
    }
    return n;
  }
  // The part of the engine that can be in the view: from v.x0 to v.x1 along it and, close in, from v.phi[0] to v.phi[1] round it (0 faces the viewer).
  function reach(v, z) {
    const close = z > 2.6, y = [9, -9]; v.x0 = 99; v.x1 = -99; v.far = [99, -99]; v.phi = null;
    for (const sx of [-1.06, 1.06]) for (const sy of [-1.06, 1.06]) {
      const a = (sx - v.cx) * v.tan * v.asp, b = (sy - v.cy) * v.tan, d = [0, 1, 2].map((c) => v.fw[c] + v.rt[c] * a + v.up[c] * b);
      if (d[2] > -0.05) { v.x0 = v.far[0] = X.far; v.x1 = v.far[1] = X.end; y[0] = -9; y[1] = 9; continue; }
      for (const at of [-1.1, 1.1]) { const x = v.cam[0] + d[0] * Math.max(0, (at - v.cam[2]) / d[2]); v.far[0] = Math.min(v.far[0], x); v.far[1] = Math.max(v.far[1], x); }
      for (const at of close ? [-0.06, 0.5] : [-1.1, 1.1]) { const k = Math.max(0, (at - v.cam[2]) / d[2]), x = v.cam[0] + d[0] * k, h = v.cam[1] + d[1] * k; v.x0 = Math.min(v.x0, x); v.x1 = Math.max(v.x1, x); y[0] = Math.min(y[0], h); y[1] = Math.max(y[1], h); }
    }
    v.x0 = clamp(v.x0, X.far, X.end); v.x1 = clamp(v.x1, X.far, X.end); v.far = v.far.map((x) => clamp(x, X.far, X.end));
    if (close) { let r = 9; for (let i = 0; i <= 20; i++) { const x = mix(v.x0, v.x1, i / 20); r = Math.min(r, x > X.diff && x < X.ngv ? M.wall.in(x) : M.coreHub(x)); } const q = (h) => Math.asin(clamp(h / Math.max(0.05, r), -1, 1)); v.phi = [q(y[0]) - 0.33, q(y[1]) + 0.33]; if (v.phi[0] < -1.5) v.phi[0] = -9; if (v.phi[1] > 1.5) v.phi[1] = 9; }
  }
  // Whether a ring-shaped part, from x0 to x1 and out to r, can be in the view.
  const box = [0, 0, 0];
  function inView(v, x0, x1, r) {
    const m = v.vp; let l = 0, rr = 0, u = 0, d = 0, b = 0;
    for (let q = 0; q < 8; q++) { box[0] = q & 1 ? x1 : x0; box[1] = q & 2 ? r : -r; box[2] = q & 4 ? r : -r; const w = m[3] * box[0] + m[7] * box[1] + m[11] * box[2] + m[15], x = m[0] * box[0] + m[4] * box[1] + m[8] * box[2] + m[12], y = m[1] * box[0] + m[5] * box[1] + m[9] * box[2] + m[13]; if (x < -w) l++; if (x > w) rr++; if (y < -w) d++; if (y > w) u++; if (w <= 0) b++; }
    return l < 8 && rr < 8 && u < 8 && d < 8 && b < 8;
  }
  // v: the camera (cam, rt, up, fw, dist, tan, asp, cx, cy, W, H, dpr); o: z, t (seconds in the engine), gone (meters flown), slow, playing, paths
  function draw(v, o) {
    const { z, t } = o, c = cuts(z), ang = [0, (M.W1 * t) % TAU, (M.W2 * t) % TAU];
    v.near = Math.max(0.01, v.dist * mix(0.5, 0.08, smooth(0, 0.6, z)));
    const P = perspective(2 * Math.atan(v.tan), v.asp, v.near, v.dist * 3 + 90); P[8] = -v.cx; P[9] = -v.cy;      // the middle of the free part of the screen
    v.vp = mul4(P, lookAt(v.cam, [v.cam[0] + v.fw[0], v.cam[1] + v.fw[1], v.cam[2] + v.fw[2]], [0, 1, 0])); info.tris = 0;
    gl.viewport(0, 0, v.w, v.h); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(back.p); gl.bindVertexArray(none);
    gl.uniform3fv(back.u.uRt, v.rt); gl.uniform3fv(back.u.uUp, v.up); gl.uniform3fv(back.u.uFw, v.fw); gl.uniform3fv(back.u.uCam, v.cam); gl.uniform2f(back.u.uLens, v.tan * v.asp, v.tan); gl.uniform2f(back.u.uMid, v.cx, v.cy); gl.uniform1f(back.u.uGone, o.gone % 2.6e6);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const u = solid.u; gl.useProgram(solid.p); gl.uniformMatrix4fv(u.uVP, false, v.vp); gl.uniform3fv(u.uCam, v.cam);
    gl.uniform4f(u.uHole1, M.HOLE_ROWS[0].x, M.HOLE_ROWS[0].r, M.HOLES, 0); gl.uniform4f(u.uHole2, M.HOLE_ROWS[1].x, M.HOLE_ROWS[1].r, M.HOLES, 0); gl.uniform4f(u.uCup, M.CUP_R, M.CUP_HOLE, M.CUPS, X.dome); gl.uniform3f(u.uFus, S.PLANE.x, S.PLANE.y, S.PLANE.z);
    let firm = 0;
    const put = (g, { off = [0, 0, 0], a = 0, step = 0, skip = 0, n = 1, alpha = 1, smear = 0 } = {}) => { gl.uniform3fv(u.uOff, off); gl.uniform3f(u.uTurn, a, step, skip); gl.uniform1f(u.uAlpha, alpha); gl.uniform1f(u.uSmear, smear); gl.uniform1f(u.uFirm, firm); gl.bindVertexArray(g.vao); gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0, n); info.tris += g.n / 3 * n; };
    const pxm = v.h / (2 * v.tan * v.dist), open = c.cover > 0, inside = c.casing > 0, soft = [];
    const rows = (off, only) => {
      for (const r of ROWS) {
        if (r.id === 'pylon' || (only ? r.id !== 'fan' : r.id !== 'fan' && (r.zone === 'byp' ? false : !inside))) continue;
        const b = M.blade(r, 1), rt = Math.max(...b.r); if (!only && !inView(v, r.le(0), r.te(0), rt + 0.01)) continue;
        const f = o.playing ? blurOf(r, o.slow, o.hz) : 0, chord = (b.b - b.a) * pxm, fine = r.id === 'fan' ? (chord > 60 ? 2 : 1) : chord > 90 ? 2 : chord > 14 ? 1 : 0;
        if (f < 1) { if (f > 0) { soft.push([bladeOf(r, fine), { off, a: ang[r.w || 0], step: TAU / r.n, n: r.n, alpha: 1 - f }, 1]); } else put(bladeOf(r, fine), { off, a: ang[r.w || 0], step: TAU / r.n, n: r.n }); }
        if (f > 0) soft.push([ringOf(r), { off, alpha: f * (r.id === 'fan' ? 0.80 : 0.72), smear: 1 }, 0]);
      }
    };
    // solid things first. Where a hole's edge crosses a pixel, only that part of the pixel is covered.
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); firm = 1;
    if (open) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 2); put(G.frames); gl.disable(gl.POLYGON_OFFSET_FILL); }      // the frames never show through the skin in front of them
    put(G.whole); put(G.pylon); put(drum[1]); if (inside) put(drum[2]); rows([0, 0, 0], false);
    const other = [0, 0, 2 * S.PLANE.z];      // the engine on the other wing: the same engine, 9.7 m away
    if (z < 2.2) { put(G.plane); put(G.whole, { off: other }); put(G.coverNear, { off: other }); put(G.caseNear, { off: other }); put(G.pylon, { off: other }); put(drum[1], { off: other }); rows(other, true); }
    if (!open) put(G.coverNear); if (!inside) put(G.caseNear);
    firm = 0; gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const [g, q, w] of soft) { gl.depthMask(!!w); put(g, q); }
    gl.depthMask(false);
    // the flames, one behind each fuel nozzle
    if (inside && z > 0.9) {
      gl.useProgram(flame.p); gl.uniformMatrix4fv(flame.u.uVP, false, v.vp); gl.uniform3fv(flame.u.uRt, v.rt); gl.uniform3fv(flame.u.uUp, v.up); gl.uniform3f(flame.u.uCup, M.CUP_R, M.CUPS, 1.602); gl.uniform4f(flame.u.uFlame, 0.062, 0.050, 0.62 * c.casing, 0);
      gl.bindVertexArray(none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, M.CUPS);
    }
    info.dots = 0;
    if (o.paths && z > DOTS[0].z[0]) {
reach(v, z);
      const n = (info.dots = dots(o.paths, v, z, t, o.playing ? 1 / 90 / o.slow : 0, o.playing));
      if (n) { gl.useProgram(dotP.p); gl.uniformMatrix4fv(dotP.u.uVP, false, v.vp); gl.uniform2f(dotP.u.uPx, v.w, v.h); gl.bindVertexArray(dotVao); gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, n * F)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    }
    // the near side of the cover and of the casing, fading where they are
    const veil = (g, k) => { if (k <= 0 || k >= 1) return; gl.useProgram(solid.p); gl.colorMask(false, false, false, false); gl.depthMask(true); gl.disable(gl.BLEND); put(g); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.depthMask(false); put(g, { alpha: 1 - k }); };
    veil(G.caseNear, c.casing); veil(G.coverNear, c.cover);
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
  return { draw, info, buf, F };
}
