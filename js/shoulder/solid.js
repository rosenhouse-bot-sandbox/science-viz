// Inside a scanned bone, and how deep. Each bone is turned into a grid of cells in its own resting frame:
// a ray is cast up through each column and the cells between its crossings of the surface are inside. Then
// each inside cell is given its distance to the nearest outside cell (a chamfer distance, in mm).
// box: [lo, hi] corners to limit the grid to the part that matters.
export function solid(mesh, h = 1.5, box = null) {
  const p = mesh.pos, f = mesh.idx;
  const lo = [0, 1, 2].map((i) => { let m = 1e9; for (let k = i; k < p.length; k += 3) m = Math.min(m, p[k]); return Math.max(m, box ? box[0][i] : -1e9) - 2 * h; });
  const hi = [0, 1, 2].map((i) => { let m = -1e9; for (let k = i; k < p.length; k += 3) m = Math.max(m, p[k]); return Math.min(m, box ? box[1][i] : 1e9) + 2 * h; });
  const n = [0, 1, 2].map((i) => Math.max(1, Math.ceil((hi[i] - lo[i]) / h))), cols = Array.from({ length: n[0] * n[2] }, () => []);
  for (let t = 0; t < f.length; t += 3) {
    const a = 3 * f[t], b = 3 * f[t + 1], c = 3 * f[t + 2];
    const x0 = Math.min(p[a], p[b], p[c]), x1 = Math.max(p[a], p[b], p[c]), z0 = Math.min(p[a + 2], p[b + 2], p[c + 2]), z1 = Math.max(p[a + 2], p[b + 2], p[c + 2]);
    for (let i = Math.max(0, Math.ceil((x0 - lo[0]) / h - 0.5)); i < n[0] && lo[0] + (i + 0.5) * h <= x1; i++) for (let k = Math.max(0, Math.ceil((z0 - lo[2]) / h - 0.5)); k < n[2] && lo[2] + (k + 0.5) * h <= z1; k++) {
      const x = lo[0] + (i + 0.5) * h, z = lo[2] + (k + 0.5) * h;
      const ax = p[a] - x, az = p[a + 2] - z, bx = p[b] - x, bz = p[b + 2] - z, cx = p[c] - x, cz = p[c + 2] - z;
      const w0 = bx * cz - bz * cx, w1 = cx * az - cz * ax, w2 = ax * bz - az * bx, s = w0 + w1 + w2;
      if (Math.abs(s) < 1e-12 || !((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0))) continue;
      cols[i * n[2] + k].push((w0 * p[a + 1] + w1 * p[b + 1] + w2 * p[c + 1]) / s);
    }
  }
  const N1 = n[1], N2 = n[2], at = (i, j, k) => (i * N2 + k) * N1 + j;
  const D = new Float32Array(n[0] * n[1] * n[2]);
  cols.forEach((ys, ik) => {
    ys.sort((x, y) => x - y);
    for (let q = 0; q + 1 < ys.length; q += 2) for (let j = Math.max(0, Math.ceil((ys[q] - lo[1]) / h - 0.5)); j < N1 && lo[1] + (j + 0.5) * h < ys[q + 1]; j++) D[ik * N1 + j] = 1e9;
  });
  // chamfer distance inside: two sweeps over the grid (edge: what lies past the grid's border)
  const W = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (a || b || c) W.push([a, b, c, h * Math.hypot(a, b, c)]);
  const fwd = W.filter(([a, b, c]) => a < 0 || (a === 0 && (c < 0 || (c === 0 && b < 0)))), back = W.filter((w) => !fwd.includes(w));
  const sweep = (D, ws, dir, edge) => {
    for (let ii = 0; ii < n[0]; ii++) { const i = dir > 0 ? ii : n[0] - 1 - ii;
      for (let kk = 0; kk < N2; kk++) { const k = dir > 0 ? kk : N2 - 1 - kk;
        for (let jj = 0; jj < N1; jj++) { const j = dir > 0 ? jj : N1 - 1 - jj, x = at(i, j, k); if (D[x] === 0) continue;
          let m = D[x];
          for (const [a, b, c, w] of ws) { const I = i + a, J = j + b, Kk = k + c; const v = I < 0 || J < 0 || Kk < 0 || I >= n[0] || J >= N1 || Kk >= N2 ? edge : D[at(I, J, Kk)]; if (v + w < m) m = v + w; }
          D[x] = m; } } }
  };
  sweep(D, fwd, 1, 0); sweep(D, back, -1, 0);
  // depth at a point (0 outside), by blending the eight cells round it
  const cell = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= N1 || k >= N2 ? 0 : D[at(i, j, k)]);
  const depth = (q) => {
    const x = (q[0] - lo[0]) / h - 0.5, y = (q[1] - lo[1]) / h - 0.5, z = (q[2] - lo[2]) / h - 0.5, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
    if (i < -1 || j < -1 || k < -1 || i >= n[0] || j >= N1 || k >= N2) return 0;
    let s = 0;
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) s += cell(i + a, j + b, k + c) * (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * (c ? fz : 1 - fz);
    return s;
  };
  const inside = (q) => { const i = Math.floor((q[0] - lo[0]) / h), j = Math.floor((q[1] - lo[1]) / h), k = Math.floor((q[2] - lo[2]) / h); return cell(i, j, k) > 0; };
  // the way out: down the slope of the depth
  const out = (q) => { const e = h * 0.7, g = [0, 1, 2].map((i) => { const a = q.slice(), b = q.slice(); a[i] += e; b[i] -= e; return depth(b) - depth(a); }), l = Math.hypot(...g); return l > 1e-9 ? g.map((x) => x / l) : null; };
  // depth as above, but below 0 outside: how far the bone is (worked out the first time it is asked for)
  let A = null;
  const signed = (x, y, z) => {
    if (!A) { A = Float32Array.from(D, (d) => (d > 0 ? 0 : 1e9)); sweep(A, fwd, 1, 1e9); sweep(A, back, -1, 1e9); for (let i = 0; i < A.length; i++) A[i] = D[i] - A[i]; }
    let u = (x - lo[0]) / h - 0.5, v = (y - lo[1]) / h - 0.5, w = (z - lo[2]) / h - 0.5; const u0 = u, v0 = v, w0 = w;
    u = Math.min(n[0] - 1.001, Math.max(0, u)); v = Math.min(N1 - 1.001, Math.max(0, v)); w = Math.min(N2 - 1.001, Math.max(0, w));
    const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), fx = u - i, fy = v - j, fz = w - k, a = at(i, j, k), b = a + N1, c = a + N1 * N2, d = c + N1;
    const near = (1 - fx) * ((1 - fz) * (A[a] * (1 - fy) + A[a + 1] * fy) + fz * (A[b] * (1 - fy) + A[b + 1] * fy)) + fx * ((1 - fz) * (A[c] * (1 - fy) + A[c + 1] * fy) + fz * (A[d] * (1 - fy) + A[d + 1] * fy));
    return u === u0 && v === v0 && w === w0 ? near : Math.min(near, 0) - h * Math.sqrt((u - u0) ** 2 + (v - v0) ** 2 + (w - w0) ** 2);
  };
  return { inside, depth, signed, out, n, h };
}
