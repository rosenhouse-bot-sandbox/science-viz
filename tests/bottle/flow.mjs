// Water bottle: what happens when the lid opens, worked out step by step.
//   The water is a cloud of small particles that carry their speed onto a grid, where the pressure is found that keeps the water's
//   volume (the "affine particle in cell" method). The trapped air is one body of gas with one pressure: it pushes on the water, goes
//   out or comes in through the lid, and swells or shrinks as the water moves. The water in the straw is one column, pushed from both
//   ends. Once the straw is empty, air blows out of its foot into a bubble with a pressure of its own. The lid turns on its hinge under
//   its spring, its gasket, the air's pressure and a thumb. Water that has left the spout flies as drops.
//   One half of the bottle is worked out (z > 0); the other half is its mirror picture.
import * as M from '../../js/bottle/model.js';
const { B, G, RHO, R_AIR, GAMMA, T_ROOM, LID, CD, clamp } = M;
export const DX = +(globalThis.process?.env.DX || 4e-3);
const TEAR = Math.max(4, Math.round(1e-6 / (2 * DX ** 3)));      // cells of one half that hold 1 mL of air
const PV = DX ** 3 / 8, ONE = 2 * PV, DEEP = 0.056;        // the water in one particle, and in it with its mirror picture; water further than DEEP under the surface hardly moves
export const AIR = 0, WATER = 1, WALL = 2;
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const F32 = (n) => new Float32Array(n), F64 = (n) => new Float64Array(n), I32 = (n) => new Int32Array(n);

export class Flow {
  // water: m³ in the bottle; tilt: radians; inside, outside: pressures (Pa) when the lid is let go; wide: the lid with the wide
  // opening, or the one with a straw only; hand: a thumb's push on the cover (N), or 0
  constructor({ water, tilt = 0, inside, outside, wide = true, hand = 0, seed = 5 }) {
    Object.assign(this, { water, tilt, outside, wide, hand, rnd: rng(seed), seal: wide ? M.SEAL.wide : M.SEAL.straw });
    this.up = M.upAt(tilt); this.level = M.levelOf(water, tilt, wide); const [ux, uy] = this.up;
    this.t = 0; this.steps = 0; this.lid = 0; this.spin = 0; this.hits = 0;
    const nx = (this.nx = 2 * Math.ceil(B.r / DX + 0.2)), nz = (this.nz = nx / 2), surf = (this.surf = (x) => (this.level - x * ux) / uy);
    // the grid goes to the bottom only where the bottom matters: when it is near the surface, or when air may blow out of the straw's foot
    const low = Math.min(surf(B.r), surf(-B.r)), all = Math.ceil((B.rim + 1e-4) / DX), rows = globalThis.process?.env.CUT ? Math.min(all, Math.ceil((B.rim - low + DEEP) / DX)) : all;
    this.cut = rows * DX < B.rim; const ny = (this.ny = rows + 2); this.y0 = B.rim - rows * DX; this.x0 = -nx / 2 * DX; this.top = rows;
    const sx = (this.sx = nx + 1), sz = (this.sz = nz + 1), N = (this.N = sx * sz * (ny + 1)); this.L = sx * sz;
    for (const a of ['u', 'v', 'w', 'mu', 'mv', 'mw', 'wu', 'wv', 'ww', 'p', 'phi', 'pa']) this[a] = F32(N);
    this.kind = new Uint8Array(N).fill(WALL); this.tag = new Uint8Array(N); this.was = new Uint8Array(N); this.num = new Uint16Array(N); this.of = I32(N); this.edge = new Uint8Array(N); this.by = new Uint8Array(N); this.ok = [new Uint8Array(N), new Uint8Array(N), new Uint8Array(N)]; this.stack = I32(N); this.ring = I32(N);
    this.walls(); this.fill();
    // the trapped air, and the bubble at the straw's foot
    this.V = this.V0 = Math.max(M.spaceIn(wide) - water, 0.4e-6); this.T = T_ROOM; this.pin = inside; this.mass = inside * this.V / (R_AIR * T_ROOM);
    this.bub = { V: 0, m: 0, p: inside, T: T_ROOM, grow: 0, Q: 0 }; this.footAir = 0;
    this.grow = 0; this.open = 0; this.joined = false; this.rimV = 0; this.airOut = 0; this.airIn = 0; this.airSpeed = 0; this.mdot = 0; this.sdot = 0;
    // the straw's column: how far its top is above the straw's foot, and its speed
    this.zMax = B.rim - B.straw.foot; this.z = this.z0 = clamp(surf(B.straw.x) - B.straw.foot, 0, this.zMax); this.zv = 0; this.strawQ = 0; this.debt = 0; this.ventDebt = 0; this.strawOut = 0; this.pend = 0; this.ventOut = 0; this.ventPend = 0; this.zLow = this.zTop = this.z;
    this.drops = []; this.nextId = 1; this.holeOut = 0; this.classify(); this.openings();
  }
  id(i, j, k) { return i + this.sx * (k + this.sz * j); }
  cellAt(x, y, z) { return this.id(Math.floor((x - this.x0) / DX), Math.floor((y - this.y0) / DX), Math.floor(Math.abs(z) / DX)); }
  walls() {
    const { nx, ny, nz, sx, L, wide } = this, S = 4, h = DX, share = (f) => { let n = 0; for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) if (f((a + 0.5) / S, (b + 0.5) / S)) n++; return n / (S * S); };
    const inside = (x, y, z) => (y > B.rim + 1e-6 ? (wide ? M.holeAt(x, z) : 1) : M.room(x, y, z, wide)) < 0, X = (i) => this.x0 + i * h, Y = (j) => this.y0 + j * h, Z = (k) => k * h;
    for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
      const c = this.id(i, j, k);
      this.wu[c] = j < ny && k < nz && i > 0 && i < nx ? share((a, b) => inside(X(i), Y(j) + a * h, Z(k) + b * h)) : 0;
      this.wv[c] = i < nx && k < nz && (j > 0 || this.cut) && j < ny ? share((a, b) => inside(X(i) + a * h, Y(j) + (j ? 0 : 1e-5), Z(k) + b * h)) : 0;
      this.ww[c] = i < nx && j < ny && k > 0 && k < nz ? share((a, b) => inside(X(i) + a * h, Y(j) + b * h, Z(k))) : 0;
    }
    let floor = 0; if (this.cut) for (let c = 0; c < L; c++) floor += this.wv[c] * h * h; this.floor = floor; const cells = [];
    for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const c = this.id(i, j, k); if (this.wu[c] + this.wu[c + 1] + this.wv[c] + this.wv[c + L] + this.ww[c] + this.ww[c + sx] > 0.02) { this.kind[c] = AIR; cells.push(c); this.by[c] = M.room(X(i) + h / 2, Y(j) + h / 2, Z(k) + h / 2, wide) > -1.05 * h ? 1 : 0; } }
    this.rest = F32(this.N); for (const c of cells) { const i = c % sx, k = Math.floor((c % L) / sx), j = Math.floor(c / L); let n = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let d = 0; d < 4; d++) { const y = Y(j) + (a + 0.5) / 4 * h; if (y < B.rim - 1e-4 && M.room(X(i) + (b + 0.5) / 4 * h, y, Z(k) + (d + 0.5) / 4 * h, wide) < 0) n++; } this.rest[c] = 8 * n / 64; }      // how many particles fill a cell
    this.cells = I32(cells.length); this.cells.set(cells); this.j1 = Math.round((B.ceil - this.y0) / h);
    const foot = this.cellAt(B.straw.x, B.straw.foot, 0); this.feet = this.cut ? [] : [foot, foot - L, foot + L].filter((c) => c >= 0 && this.kind[c] !== WALL); this.foot = foot;
    this.vents = wide ? [] : [this.cellAt(M.VENT.x, B.ceil - 1e-3, 0), this.cellAt(M.VENT.x, B.ceil - 1e-3 - h, 0)];
  }
  fill() {
    const { nx, nz, ny, up, level, rnd, wide } = this, P = [], h = DX / 2;
    for (let j = 0; j < 2 * ny; j++) for (let k = 0; k < 2 * nz; k++) for (let i = 0; i < 2 * nx; i++) {
      const x = this.x0 + (i + 0.5 + 0.5 * (rnd() - 0.5)) * h, y = this.y0 + (j + 0.5 + 0.5 * (rnd() - 0.5)) * h, z = (k + 0.5 + 0.5 * (rnd() - 0.5)) * h;
      if (y < B.rim - 1e-4 && x * up[0] + y * up[1] < level && M.room(x, y, z, wide) < -2e-4) P.push(x, y, z);
    }
    const cap = (this.cap = P.length / 3 + 3000); this.n = this.n0 = P.length / 3; this.P = F32(cap * 3); this.P.set(P); this.S = F32(cap * 3); this.C = F32(cap * 9); this.at = I32(cap);
  }
  // ---- particles onto the grid
  gather() {
    const { P, S, C, n, u, v, w, mu, mv, mw, sx, L, x0, y0, nx, ny, nz, N } = this, I = 1 / DX; for (const a of [u, v, w, mu, mv, mw]) a.fill(0);
    for (let q = 0; q < n; q++) {
      const q3 = 3 * q, q9 = 9 * q, gx = (P[q3] - x0) * I, gy = (P[q3 + 1] - y0) * I, gz = P[q3 + 2] * I;
      for (let c = 0; c < 3; c++) {
        const a = c === 0 ? u : c === 1 ? v : w, m = c === 0 ? mu : c === 1 ? mv : mw, X = c === 0 ? gx : gx - 0.5, Y = c === 1 ? gy : gy - 0.5, Z = c === 2 ? gz : gz - 0.5;
        const i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), fx = X - i, fy = Y - j, fz = Z - k, o = q9 + 3 * c, c0 = C[o] * DX, c1 = C[o + 1] * DX, c2 = C[o + 2] * DX, s = S[q3 + c] - c0 * fx - c1 * fy - c2 * fz;
        for (let dk = 0; dk < 2; dk++) {
          let kk = k + dk, sg = 1; if (kk > nz) continue; if (kk < 0) { kk = c === 2 ? 1 : 0; if (c === 2) sg = -1; } const wz = dk ? fz : 1 - fz;      // below 0: the mirror
          for (let dj = 0; dj < 2; dj++) {
            const jj = j + dj; if (jj < 0 || jj > ny) continue; const wy = wz * (dj ? fy : 1 - fy), r = sx * kk + L * jj, t = s + c1 * dj + c2 * dk;
            if (i >= 0) { const W = wy * (1 - fx); m[r + i] += W; a[r + i] += W * sg * t; } if (i < nx) { const W = wy * fx; m[r + i + 1] += W; a[r + i + 1] += W * sg * (t + c0); }
          }
        }
      }
    }
    for (let i = 0; i < N; i++) { if (mu[i] > 1e-6) u[i] /= mu[i]; if (mv[i] > 1e-6) v[i] /= mv[i]; if (mw[i] > 1e-6) w[i] /= mw[i]; }
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) w[i + L * j] = 0;
  }
  // ---- which cells hold water, how far each is from the surface, and which air is which
  classify() {
    const { P, n, kind, num, at, cells, sx, L, x0, y0, phi, nx, ny, nz, edge } = this, I = 1 / DX, far = 1.5 * DX; num.fill(0);
    for (let q = 0; q < n; q++) { const c = Math.floor((P[3 * q] - x0) * I) + sx * Math.min(nz - 1, Math.floor(P[3 * q + 2] * I)) + L * Math.floor((P[3 * q + 1] - y0) * I); at[q] = c; num[c]++; }
    for (let m = 0; m < cells.length; m++) { const c = cells[m]; kind[c] = num[c] > 0 ? WATER : AIR; phi[c] = num[c] > 0 ? -0.5 * DX : far; }
    for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (kind[c] === WATER && (kind[c - 1] === AIR || kind[c + 1] === AIR || (c >= L && kind[c - L] === AIR) || kind[c + L] === AIR || (c % L >= sx && kind[c - sx] === AIR) || kind[c + sx] === AIR)) { edge[c] = 1; phi[c] = far; } else edge[c] = 0; }
    const r = 0.60 * DX;
    for (let q = 0; q < n; q++) {
      const c = at[q]; if (!edge[c]) continue; const px = P[3 * q], py = P[3 * q + 1], pz = P[3 * q + 2], i = c % sx, k = Math.floor((c % L) / sx), j = Math.floor(c / L);
      for (let jj = Math.max(0, j - 1); jj <= Math.min(ny - 1, j + 1); jj++) { const dy = y0 + (jj + 0.5) * DX - py; for (let kk = Math.max(0, k - 1); kk <= Math.min(nz - 1, k + 1); kk++) { const dz = (kk + 0.5) * DX - pz, a = dy * dy + dz * dz; for (let ii = Math.max(0, i - 1); ii <= Math.min(nx - 1, i + 1); ii++) { const id = ii + sx * kk + L * jj; if (kind[id] === WALL) continue; const dx = x0 + (ii + 0.5) * DX - px, d = Math.sqrt(a + dx * dx) - r; if (d < phi[id]) phi[id] = d; } } }
    }
    for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (kind[c] === WATER) phi[c] = Math.min(phi[c], -0.02 * DX); else phi[c] = Math.max(phi[c], 0.02 * DX); }
    this.regions();
  }
  // Every body of air by itself. tag 1: joined to the air outside; 2: the trapped air; 3: the bubble at the straw's foot
  regions() {
    const { kind, tag, was, cells, L, sx, stack, wu, wv, ww, nx, nz } = this; was.set(tag); tag.fill(0); let top = 0;
    const flood = (t) => {       // from what is on the stack; returns how many cells, and how many of them were trapped air and bubble
      let n = 0, a = 0, b = 0, deep = 0; while (top) { const c = stack[--top]; n++; if (was[c] === 2) { a++; } else if (was[c] === 3) b++; if (c < L * (this.j1 - 1)) deep++;
        if (wu[c] > 0.02 && kind[c - 1] === AIR && !tag[c - 1]) { tag[c - 1] = t; stack[top++] = c - 1; } if (wu[c + 1] > 0.02 && kind[c + 1] === AIR && !tag[c + 1]) { tag[c + 1] = t; stack[top++] = c + 1; }
        if (c >= L && wv[c] > 0.02 && kind[c - L] === AIR && !tag[c - L]) { tag[c - L] = t; stack[top++] = c - L; } if (wv[c + L] > 0.02 && kind[c + L] === AIR && !tag[c + L]) { tag[c + L] = t; stack[top++] = c + L; }
        if (ww[c] > 0.02 && kind[c - sx] === AIR && !tag[c - sx]) { tag[c - sx] = t; stack[top++] = c - sx; } if (ww[c + sx] > 0.02 && kind[c + sx] === AIR && !tag[c + sx]) { tag[c + sx] = t; stack[top++] = c + sx; } }
      return { n, a, b, deep };
    };
    let moved = 0, bubbles = 0, torn = 0;
    if (this.wide) { for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const c = i + sx * k + L * this.top; if (kind[c] === AIR) { tag[c] = 1; stack[top++] = c; } } const r = flood(1); this.joined = this.steps ? r.a > 0 && r.deep > 0 : r.deep > 0; } else this.joined = false;
    // the largest body of what was trapped air is still the trapped air. One at the straw's foot, or that broke off from it, is the bubble, and so is a piece of 1 mL or more that the water has cut off. Any other is a gap between particles (4), which closes
    let t = 9, main = 0, most = this.joined ? 1e9 : 0; const parts = []; for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (kind[c] !== AIR || tag[c]) continue; tag[c] = t; stack[top++] = c; const r = flood(t); r.t = t; r.foot = this.feet.some((f) => tag[f] === t); const own = this.steps ? r.a : r.n; if (own > most) { most = own; main = t; } parts.push(r); if (++t > 250) t = 250; }
    if (parts.length) { const to = new Uint8Array(256); for (let i = 0; i < 5; i++) to[i] = i; for (const r of parts) { to[r.t] = r.t === main ? 2 : (r.foot && this.z <= 0) || r.b > 0 || r.a >= TEAR ? 3 : 4; if (r.t === main) moved += r.b; else if (to[r.t] === 3) { bubbles += r.n; torn += r.a; } } for (let m = 0; m < cells.length; m++) tag[cells[m]] = to[tag[cells[m]]]; }
    if (this.joined) for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (tag[c] === 1 && c < L * this.j1) { moved += was[c] === 3 ? 1 : 0; tag[c] = 2; } }
    let gaps = 0; for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (tag[c] === 4) { if (this.rest[c] > 3) gaps += this.rest[c] / 8; tag[c] = 0; kind[c] = WATER; this.phi[c] = -0.02 * DX; this.edge[c] = 0; } }      // a gap holds no gas: it counts as water that is missing
    let round = 0; if (bubbles) for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (tag[c] === 3) round += this.rest[c] / 8; else if (kind[c] === WATER && (tag[c - 1] === 3 || tag[c + 1] === 3 || (c >= L && tag[c - L] === 3) || tag[c + L] === 3 || (c >= sx && tag[c - sx] === 3) || tag[c + sx] === 3)) round += Math.max(0, this.rest[c] - this.num[c]) / 8; }
    let chan = 0; if (this.wide && !this.joined) for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (tag[c] === 1) chan += this.rest[c] / 8; else if (kind[c] === WATER && this.edge[c] && (tag[c + L] === 1 || tag[c - 1] === 1 || tag[c + 1] === 1 || (c >= sx && tag[c - sx] === 1) || tag[c + sx] === 1)) chan += Math.max(0, this.rest[c] - this.num[c]) / 8; }
    this.chan = 2 * chan * DX ** 3; if (!this.steps) this.chan0 = this.chan;      // the air from outside that has come down into the opening
    this.gaps = 2 * gaps * DX ** 3; this.seen = 2 * round * DX ** 3; this.moved = moved; this.bubbles = bubbles; this.torn = this.steps ? torn : 0; const f = this.feet.find((c) => kind[c] === AIR); this.footAir = f === undefined ? 0 : tag[f];
  }
  // The room for air in each layer of the wide opening, or the vent
  openings() {
    const { nx, nz, sx, L, phi, wv, kind } = this; if (!this.wide) { this.open = kind[this.vents[0]] === AIR ? M.VENT.area : 0; return; } let least = 1; this.free = [];
    for (let j = this.j1; j <= this.top; j++) {
      let a = 0; for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const c = i + sx * k + L * j, f = wv[c]; if (f > 0) { const lo = kind[c - L] === WALL ? phi[c] : phi[c - L], hi = kind[c] === WALL ? lo : phi[c]; a += f * clamp(0.5 + 0.5 * (lo + hi) / DX, 0, 1); } }
      this.free.push(2 * a * DX * DX); least = Math.min(least, 2 * a * DX * DX);
    }
    this.open = this.joined ? least : 0;
  }
  // ---- the lid, the air and the straw, in short steps
  small(dt) {
    const n = Math.max(1, Math.ceil(dt / 2e-5)), h = dt / n, { outside, bub } = this, As = M.STRAW_AREA, gs = G * this.up[1], ro = outside / (R_AIR * T_ROOM), cv = R_AIR / (GAMMA - 1); let q = 0, m0 = 0, s0 = 0, vent = 0;
    const depth = Math.max(0, this.level - (B.straw.x * this.up[0] + B.straw.foot * this.up[1]) - (this.strawOut + this.ventOut) / 3.5e-3 * 1);
    const add = (g, m, T, dV) => { if (!(g.m > 0)) return; const E = g.m * cv * g.T + m * GAMMA * cv * T - g.p * dV; g.m += m; g.V = Math.max(0.2e-6, g.V + dV); g.T = clamp(E / (g.m * cv), 200, 420); g.T += (T_ROOM - g.T) * h / 0.25;      // the wall and the water warm it or cool it
      g.p = g.m * R_AIR * g.T / g.V; };
    const pocket = { V: this.V, m: this.mass, T: this.T, p: this.pin }; bub.Q = 0;
    if (this.moved && bub.V > 0) { const f = clamp(this.moved / Math.max(1, this.moved + this.bubbles), 0, 1), m = bub.m * f, V = bub.V * f, T = (pocket.m * pocket.T + m * bub.T) / (pocket.m + m); pocket.m += m; pocket.V += V; pocket.T = T; pocket.p = pocket.m * R_AIR * T / pocket.V; bub.m -= m; bub.V -= V; if (f === 1) { bub.V = bub.m = 0; } }
    if (this.torn) { const V = Math.min(pocket.V * 0.9, 2 * this.torn * DX ** 3), m = pocket.m * V / pocket.V; bub.T = (bub.m * bub.T + m * pocket.T) / (bub.m + m); bub.m += m; bub.V += V; bub.p = bub.m * R_AIR * bub.T / bub.V; pocket.m -= m; pocket.V -= V; this.torn = 0; }      // a piece that is cut off takes its air along
    // the grid and the sums drift apart a little; bring them together again
    if (bub.V > 0 && this.steps) { const want = this.seen, d = (want - bub.V) * Math.min(1, dt / (this.bubbles ? 6e-3 : 1e-3)); if (bub.V + d < 3e-7 && this.z > 0) { pocket.m += bub.m; pocket.V += bub.V; bub.V = bub.m = 0; pocket.p = pocket.m * R_AIR * pocket.T / pocket.V; } else { add(bub, 0, T_ROOM, d); } }
    if (this.steps) { const want = Math.max(0.3e-6, this.V0 + (this.n0 - this.n) * ONE - this.debt - this.gaps - bub.V - (this.joined ? 0 : this.chan - this.chan0)); add(pocket, 0, T_ROOM, (want - pocket.V) * Math.min(1, dt / 4e-3)); }
    this.moved = 0; if (!(bub.V > 1e-7)) bub.p = pocket.p + RHO * G * depth;      // no bubble yet: the pressure of the water at the straw's foot
    for (let i = 0; i < n; i++) {
      const gH = this.wide ? M.gapHole(this.lid) : M.gapVent(this.lid), gS = M.gapSlot(this.lid), A = this.open > 0 && gH > 0 ? CD / Math.sqrt(1 / gH ** 2 + 1 / this.open ** 2) : 0;
      let md = 0; const p = pocket.p; if (A > 0) { md = p > outside ? (this.wide ? M.jet(p, pocket.m / pocket.V, outside, A) : 0) : -M.jet(outside, ro, p, A); const lim = Math.abs(p - outside) / p * pocket.m / GAMMA / h * 0.5; md = clamp(md, -lim, lim); }
      add(pocket, -md * h, md > 0 ? pocket.T : T_ROOM, this.grow * h); m0 += md * h; if (md > 0) this.airOut += md * h / ro; else this.airIn -= md * h / ro;
      this.airSpeed = A > 0 ? Math.sign(md) * M.jetSpeed(Math.max(p, outside), Math.min(p, outside)) : 0;
      // the lid. Under the gasket is the pressure at the rim
      const over = this.over(gH, pocket.p), hand = this.hand && this.lid < 0.16 ? this.hand : 0; this.spin += M.lidTurn(this.lid, over, hand, this.tilt, this.seal) / LID.I * h; this.lid += this.spin * h;
      if (this.lid < 0) { this.lid = 0; this.spin = Math.max(0, this.spin); }
      if (this.lid > LID.stop && this.spin > 0) { this.lid = LID.stop; this.hits++; this.spin = this.spin > 1.5 ? -LID.bounce * this.spin : 0; }
      if (gS <= 0) continue;
      // the straw: a column of water, or, once that is gone, a pipe for air
      const inBub = this.footAir === 3, pb = this.footAir === 2 ? pocket.p : inBub && bub.V > 1e-7 ? bub.p : pocket.p + RHO * G * depth;
      if (this.z <= 0 && (outside > pb || this.footAir)) {
        const Ap = 1 / Math.sqrt((1 / (0.67 * As)) ** 2 + (1 / (CD * gS)) ** 2), lim = (g) => Math.abs(outside - g.p) / g.p * g.m / GAMMA / h * 0.5; let ms = outside > pb ? M.jet(outside, ro, pb, Ap) : -M.jet(pb, pb / (R_AIR * T_ROOM), outside, Ap); s0 += ms * h; this.zv = 0; this.airIn += ms * h / ro;
        if (this.footAir === 2) { ms = clamp(ms, -lim(pocket), lim(pocket)); add(pocket, ms * h, T_ROOM, 0); }
        else if (this.footAir === 3 && bub.V > 1e-7) { ms = clamp(ms, -lim(bub), lim(bub)); add(bub, ms * h, T_ROOM, bub.grow * h); }
        else { const Q = Math.max(0, ms) * R_AIR * T_ROOM / pb; bub.Q += Q / n; bub.m += Math.max(0, ms) * h; bub.V += Q * h; bub.T = T_ROOM; bub.p = bub.V > 0 ? bub.m * R_AIR * T_ROOM / bub.V : pb; }
        continue;
      }
      if (bub.V > 1e-7 && this.footAir !== 3) add(bub, 0, T_ROOM, bub.grow * h); else if (this.footAir === 3) add(bub, 0, T_ROOM, bub.grow * h);
      const full = this.z >= this.zMax - 1e-6, len = this.z + 0.8 * B.straw.r, rub = 0.03 * this.z / (4 * B.straw.r) * Math.abs(this.zv) * this.zv, drive = (pb - outside) / RHO - gs * this.z - rub, b = this.zv + (drive - (this.zv > 0 ? this.zv * this.zv : 0)) / len * h;
      if (full && b > 0) { const k = 0.5 * (As / (CD * gS)) ** 2 * h / len; this.zv = (Math.sqrt(1 + 4 * k * b) - 1) / (2 * k); q += this.zv * As * h; this.strawOut += this.zv * As * h; this.pend += this.zv * As * h; }
      else { this.zv = b; this.z = Math.min(this.zMax, this.z + b * h); if (this.z <= 0) { this.z = 0; if (b < 0) this.zv = 0; } q += b * As * h; }
      this.zLow = Math.min(this.zLow, this.z); this.zTop = Math.max(this.zTop, this.z);
    }
    this.V = pocket.V; this.mass = pocket.m; this.T = pocket.T; this.pin = pocket.p; this.strawQ = q / dt; this.mdot = m0 / dt; this.sdot = s0 / dt; this.ventQ = vent;
  }
  // How much higher the pressure at the rim, under the gasket, is than the pressure outside
  over(gH, p = this.pin) {
    if (this.open > 0) return (p - this.outside) * this.open ** 2 / (this.open ** 2 + gH ** 2); if (gH < 1e-7 || !this.wide) return (p - this.outside) * Math.max(0, 1 - gH / 1e-5);
    return this.rimV > 0 ? Math.min(0.5 * RHO * (this.rimV * M.HOLE_AREA / (CD * gH)) ** 2, Math.max(0, p - this.outside)) : 0;
  }
  // the pressure of the air in every cell of air
  airPressures() {
    const { cells, kind, tag, pa, L, sx, pin } = this, gH = M.gapHole(this.lid), rim = this.outside + this.over(gH), A = this.open > 0 ? 1 / Math.sqrt(1 / Math.max(gH, 1e-9) ** 2 + 1 / this.open ** 2) : 0;
    const wind = this.wide && this.mdot < 0 ? Math.abs(this.mdot) / 1.2 / Math.max(this.open, 1e-6) : 0, push = this.open > 0 ? Math.min(0.6 * wind * wind, 3000) : 0;
    for (let m = 0; m < cells.length; m++) {
      const c = cells[m]; if (kind[c] !== AIR) continue; if (tag[c] > 2) { pa[c] = tag[c] === 3 && this.bub.V > 1e-7 ? this.bub.p : pin; continue; } if (!this.joined) { pa[c] = tag[c] === 1 ? rim : pin; continue; } const j = Math.floor(c / L);
      if (j < this.j1) { pa[c] = pin; if (push) { const i = c % L % sx, k = Math.floor(c % L / sx), x = this.x0 + (i + 0.5) * DX, z = (k + 0.5) * DX, d = B.ceil - (this.y0 + (j + 0.5) * DX), rj = 0.010 + 0.1 * d; pa[c] += push * Math.min(1, (0.0105 / rj) ** 2) * Math.exp(-(((x - 0.0065) ** 2 + z * z) / rj ** 2)); } continue; }
      const f = this.free[Math.min(j - this.j1, this.free.length - 1)]; pa[c] = pin + (this.outside - pin) * Math.min(1, (A / Math.max(f, 1e-7)) ** 2);
    }
  }
  // ---- the pressure in the water: what makes as much water leave every cell as enters it
  project(dt) {
    const { cells, kind, phi, pa, p, u, v, w, wu, wv, ww, sx, L, of, tag } = this, list = this.list || (this.list = I32(cells.length)); let n = 0;
    for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (kind[c] === WATER) { of[c] = n; list[n++] = c; } else of[c] = -1; } if (!n) { this.grow = this.bub.grow = 0; return; }
    if (!this.A) { const m = cells.length; this.A = { d: F64(m), x: F64(m), y: F64(m), z: F64(m), b: F64(m), s: F64(m), r: F64(m), q: F64(m), e: F64(m), P: F64(m), lx: I32(m), ly: I32(m), lz: I32(m), hx: I32(m), hy: I32(m), hz: I32(m) }; }
    const { d, x, y, z, b, s, r, q, e, P, lx, ly, lz, hx, hy, hz } = this.A, k = dt / (RHO * DX), floorV = this.cut ? -(this.strawQ + this.ventQ * 0) / (2 * this.floor) : 0; if (this.cut) for (let c = 0; c < L; c++) v[c] = floorV;
    const wet = this.feet.filter((c) => kind[c] === WATER), src = wet.length ? (this.bub.Q - this.strawQ) / 2 / wet.length / (DX * DX) : 0, dry = this.vents.filter((c) => kind[c] === WATER), leak = dry.length ? this.ventQ / 2 / dry.length / (DX * DX) : 0;
    for (let m = 0; m < n; m++) {
      const c = list[m]; let dd = 0, rhs = 0, f, o;
      f = wu[c]; lx[m] = -1; if (f > 0) { o = c - 1; rhs += f * u[c]; if (kind[o] === WATER) { dd += f; lx[m] = of[o]; } else if (kind[o] === AIR) { const g = f / clamp(phi[c] / (phi[c] - phi[o]), 0.12, 1); dd += g; rhs += g * k * pa[o]; } }
      f = wu[c + 1]; hx[m] = -1; x[m] = 0; if (f > 0) { o = c + 1; rhs -= f * u[o]; if (kind[o] === WATER) { dd += f; hx[m] = of[o]; x[m] = -f; } else if (kind[o] === AIR) { const g = f / clamp(phi[c] / (phi[c] - phi[o]), 0.12, 1); dd += g; rhs += g * k * pa[o]; } }
      f = ww[c]; lz[m] = -1; if (f > 0) { o = c - sx; rhs += f * w[c]; if (kind[o] === WATER) { dd += f; lz[m] = of[o]; } else if (kind[o] === AIR) { const g = f / clamp(phi[c] / (phi[c] - phi[o]), 0.12, 1); dd += g; rhs += g * k * pa[o]; } }
      f = ww[c + sx]; hz[m] = -1; z[m] = 0; if (f > 0) { o = c + sx; rhs -= f * w[o]; if (kind[o] === WATER) { dd += f; hz[m] = of[o]; z[m] = -f; } else if (kind[o] === AIR) { const g = f / clamp(phi[c] / (phi[c] - phi[o]), 0.12, 1); dd += g; rhs += g * k * pa[o]; } }
      f = wv[c]; ly[m] = -1; if (f > 0) { rhs += f * v[c]; if (c >= L) { o = c - L; if (kind[o] === WATER) { dd += f; ly[m] = of[o]; } else if (kind[o] === AIR) { const g = f / clamp(phi[c] / (phi[c] - phi[o]), 0.12, 1); dd += g; rhs += g * k * pa[o]; } } }
      f = wv[c + L]; hy[m] = -1; y[m] = 0; if (f > 0) { o = c + L; rhs -= f * v[o]; if (kind[o] === WATER) { dd += f; hy[m] = of[o]; y[m] = -f; } else if (kind[o] === AIR) { const g = f / clamp(phi[c] / (phi[c] - phi[o]), 0.12, 1); dd += g; rhs += g * k * pa[o]; } }
      if (!this.edge[c]) { const full = this.rest[c]; if (full > 3) { rhs -= Math.max(-0.3, 1 - this.num[c] / full) * DX * full / 8 / Math.max(dt, 1e-2); } }      // water that has thinned out draws together again, and water that has crowded spreads
      if (src && wet.includes(c)) rhs += src; if (leak && dry.includes(c)) rhs -= leak;
      d[m] = dd + 1e-9; b[m] = rhs; P[m] = p[c] * k;
    }
    // conjugate gradients with an incomplete factor in front
    const mul = (a, o) => { for (let m = 0; m < n; m++) { let t = d[m] * a[m], i = hx[m]; if (i >= 0) t += x[m] * a[i]; i = lx[m]; if (i >= 0) t += x[i] * a[i]; i = hz[m]; if (i >= 0) t += z[m] * a[i]; i = lz[m]; if (i >= 0) t += z[i] * a[i]; i = hy[m]; if (i >= 0) t += y[m] * a[i]; i = ly[m]; if (i >= 0) t += y[i] * a[i]; o[m] = t; } };
    for (let m = 0; m < n; m++) { let t = d[m]; const a = lx[m], c = lz[m], f = ly[m]; if (a >= 0) { const g = e[a] * e[a]; t -= x[a] * x[a] * g + 0.97 * x[a] * (z[a] + y[a]) * g; } if (c >= 0) { const g = e[c] * e[c]; t -= z[c] * z[c] * g + 0.97 * z[c] * (x[c] + y[c]) * g; } if (f >= 0) { const g = e[f] * e[f]; t -= y[f] * y[f] * g + 0.97 * y[f] * (x[f] + z[f]) * g; } if (t < 0.25 * d[m]) t = d[m]; e[m] = 1 / Math.sqrt(t); }
    const soft = (a, o) => { for (let m = 0; m < n; m++) { let t = a[m], i = lx[m]; if (i >= 0) t -= x[i] * e[i] * o[i]; i = lz[m]; if (i >= 0) t -= z[i] * e[i] * o[i]; i = ly[m]; if (i >= 0) t -= y[i] * e[i] * o[i]; o[m] = t * e[m]; } for (let m = n - 1; m >= 0; m--) { let t = o[m], i = hx[m]; const g = e[m]; if (i >= 0) t -= x[m] * g * o[i]; i = hz[m]; if (i >= 0) t -= z[m] * g * o[i]; i = hy[m]; if (i >= 0) t -= y[m] * g * o[i]; o[m] = t * g; } };
    mul(P, q); let big = 0, it = 0; for (let m = 0; m < n; m++) { r[m] = b[m] - q[m]; big = Math.max(big, Math.abs(r[m])); } const tol = 4e-4;
    if (big > tol) { soft(r, q); let rz = 0; for (let m = 0; m < n; m++) { s[m] = q[m]; rz += r[m] * q[m]; }
      for (; it < 80; it++) { mul(s, q); let sq = 0; for (let m = 0; m < n; m++) sq += s[m] * q[m]; if (!(sq > 0)) break; const al = rz / sq; big = 0; for (let m = 0; m < n; m++) { P[m] += al * s[m]; const f = (r[m] -= al * q[m]); if (f > big) big = f; else if (-f > big) big = -f; } if (big < tol) break; soft(r, q); let nn = 0; for (let m = 0; m < n; m++) nn += r[m] * q[m]; const be = nn / rz; rz = nn; for (let m = 0; m < n; m++) s[m] = q[m] + be * s[m]; } }
    this.its = it; for (let m = 0; m < cells.length; m++) p[cells[m]] = 0; for (let m = 0; m < n; m++) p[list[m]] = P[m] / k;
    // the pressure's push on the speeds, and how fast each body of air grows
    const swell = [0, 0, 0, 0, 0], { ok } = this; for (const o of ok) o.fill(0);
    const face = (a, c, o, f, g) => {
      const A1 = kind[c] === WATER, A2 = kind[o] === WATER; if (!A1 && !A2) return; if (A1 && A2) { a[c] -= k * (p[c] - p[o]); g[c] = 1; return; } if ((A1 ? kind[o] : kind[c]) === WALL) return;
      const W = A1 ? c : o, Q = A1 ? o : c, th = clamp(phi[W] / (phi[W] - phi[Q]), 0.12, 1); a[c] -= k * (A1 ? p[c] - pa[o] : pa[c] - p[o]) / th; g[c] = 1; swell[tag[Q]] += (A1 ? a[c] : -a[c]) * f;
    };
    for (let m = 0; m < cells.length; m++) { const c = cells[m]; if (wu[c] > 0) face(u, c, c - 1, wu[c], ok[0]); if (c >= L && wv[c] > 0) face(v, c, c - L, wv[c], ok[1]); if (ww[c] > 0) face(w, c, c - sx, ww[c], ok[2]); }
    if (this.cut) for (let c = 0; c < L; c++) if (wv[c] > 0) { v[c] = floorV; ok[1][c] = 1; }
    this.grow = 2 * swell[2] * DX * DX; this.bub.grow = 2 * swell[3] * DX * DX;
    if (this.wide) { let a = 0; for (let kk = 0; kk < this.nz; kk++) for (let i = 0; i < this.nx; i++) { const c = i + sx * kk + L * this.top; if (wv[c] > 0 && kind[c - L] === WATER) a += v[c] * wv[c]; } this.rimV = a * 2 * DX * DX / M.HOLE_AREA; }
  }
  // carry the speeds a few cells past the water, so that particles at its edge have something to go by
  spread() {
    const { N, sx, L, ring } = this, nb = [1, -1, sx, -sx, L, -L];
    for (let g = 0; g < 3; g++) {
      const a = g === 0 ? this.u : g === 1 ? this.v : this.w, ok = this.ok[g]; let head = 0, tail = 0; for (let c = 0; c < N; c++) if (ok[c]) ring[tail++] = c;
      for (let pass = 0; pass < 3; pass++) { const end = tail; for (let m = head; m < end; m++) for (let d = 0; d < 6; d++) { const o = ring[m] + nb[d]; if (o >= 0 && o < N && !ok[o]) { ok[o] = 2; ring[tail++] = o; } } for (let m = end; m < tail; m++) { const o = ring[m]; let s = 0, n = 0; for (let d = 0; d < 6; d++) { const c = o + nb[d]; if (c >= 0 && c < N && ok[c] === 1) { s += a[c]; n++; } } a[o] = n ? s / n : 0; } for (let m = end; m < tail; m++) ok[ring[m]] = 1; head = end; if (tail > ring.length - 8 * sx) break; }
      for (let c = 0; c < N; c++) if (!ok[c]) a[c] = 0;
    }
  }
  // ---- the grid's speeds back onto the particles, and the particles along
  carry(dt) {
    const { P, S, C, u, v, w, sx, L, x0, y0, nx, ny, nz, rnd, wide, by } = this, I = 1 / DX, rim = B.rim, e = 2e-4, X1 = x0 + nx * DX - 1e-5, Z1 = nz * DX - 1e-5; let n = this.n, ox = 0, oy = 0, oz = 0;
    const speed = (px, py, pz, q) => {
      const gx = (px - x0) * I, gy = (py - y0) * I, gz = pz * I;
      for (let c = 0; c < 3; c++) {
        const a = c === 0 ? u : c === 1 ? v : w, X = c === 0 ? gx : gx - 0.5, Y = c === 1 ? gy : gy - 0.5, Z = c === 2 ? gz : gz - 0.5; let i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z); if (i < 0) i = 0; else if (i > nx - 1) i = nx - 1; if (j < 0) j = 0; else if (j > ny - 1) j = ny - 1; if (k > nz - 1) k = nz - 1; const fx = X - i, fy = Y - j, fz = Z - k;
        const k0 = k < 0 ? (c === 2 ? 1 : 0) : k, sg = k < 0 && c === 2 ? -1 : 1, o = i + sx * k0 + L * j, o1 = i + sx * (k + 1) + L * j;
        const a0 = sg * a[o], a1 = sg * a[o + 1], a2 = sg * a[o + L], a3 = sg * a[o + L + 1], b0 = a[o1], b1 = a[o1 + 1], b2 = a[o1 + L], b3 = a[o1 + L + 1];
        const A = a0 + (a1 - a0) * fx, Bb = a2 + (a3 - a2) * fx, D = b0 + (b1 - b0) * fx, E = b2 + (b3 - b2) * fx, F = A + (Bb - A) * fy, H = D + (E - D) * fy, r = F + (H - F) * fz; if (c === 0) ox = r; else if (c === 1) oy = r; else oz = r;
        if (q >= 0) { const m = 9 * q + 3 * c; C[m] = (((a1 - a0) * (1 - fy) + (a3 - a2) * fy) * (1 - fz) + ((b1 - b0) * (1 - fy) + (b3 - b2) * fy) * fz) * I; C[m + 1] = ((Bb - A) * (1 - fz) + (E - D) * fz) * I; C[m + 2] = (H - F) * I; }
      }
    };
    const drop = (q) => { n--; const a = 3 * q, b = 3 * n; P[a] = P[b]; P[a + 1] = P[b + 1]; P[a + 2] = P[b + 2]; S[a] = S[b]; S[a + 1] = S[b + 1]; S[a + 2] = S[b + 2]; for (let c = 0; c < 9; c++) C[9 * q + c] = C[9 * n + c]; };
    for (let q = 0; q < n; q++) {
      const q3 = 3 * q; let x = P[q3], y = P[q3 + 1], z = P[q3 + 2]; speed(x, y, z, q); S[q3] = ox; S[q3 + 1] = oy; S[q3 + 2] = oz;
      speed(x + ox * dt / 2, y + oy * dt / 2, Math.abs(z + oz * dt / 2), -1); x += ox * dt; y += oy * dt; z = Math.abs(z + oz * dt);
      if (y >= rim) { if (wide) { const s = rnd() < 0.5 ? -1 : 1; this.leave(x, y, s * z, S[q3], S[q3 + 1], s * S[q3 + 2], ONE); this.holeOut += ONE; drop(q--); continue; } y = rim - 1e-4; }
      if (y < y0) { if (this.cut) { this.debt += ONE; drop(q--); continue; } y = y0 + 1e-4; }
      if (x < x0 + 1e-5) x = x0 + 1e-5; else if (x > X1) x = X1; if (z > Z1) z = Z1;
      if (by[Math.floor((x - x0) * I) + sx * Math.floor(z * I) + L * Math.floor((y - y0) * I)] || this.kind[Math.floor((x - x0) * I) + sx * Math.floor(z * I) + L * Math.floor((y - y0) * I)] === WALL) {
        const d = M.room(x, y, z, wide); if (d > -1e-4) { const gx = M.room(x + e, y, z, wide) - d, gy = M.room(x, y + e, z, wide) - d, gz = M.room(x, y, z + e, wide) - d, l = Math.hypot(gx, gy, gz) || 1, m = (d + 1.5e-4) / l; x -= gx * m; y -= gy * m; z = Math.min(Z1, Math.abs(z - gz * m)); const s = (S[q3] * gx + S[q3 + 1] * gy + S[q3 + 2] * gz) / (l * l); if (s > 0) { S[q3] -= s * gx; S[q3 + 1] -= s * gy; S[q3 + 2] -= s * gz; } }
      }
      P[q3] = x < x0 + 1e-5 ? x0 + 1e-5 : x > X1 ? X1 : x; P[q3 + 1] = Math.max(y0 + 1e-6, y); P[q3 + 2] = z;
    }
    // the straw's foot takes water from the bottle, or gives it back: through the floor of the grid, or in the cells round the foot
    this.debt -= this.strawQ * dt; const put = (x, y, z) => { if (n >= this.cap - 1) return; P[3 * n] = x; P[3 * n + 1] = y; P[3 * n + 2] = z; S[3 * n] = S[3 * n + 1] = S[3 * n + 2] = 0; C.fill(0, 9 * n, 9 * n + 9); n++; this.debt -= ONE; };
    while (this.debt > ONE && n < this.cap - 1) { if (this.cut) { const a = rnd() * Math.PI, r = B.r * Math.sqrt(rnd()) * 0.96; put(Math.cos(a) * r, y0 + rnd() * DX * 0.4, Math.sin(a) * r); } else put(B.straw.x + (rnd() - 0.5) * DX, Math.max(4e-4, B.straw.foot + (rnd() - 0.7) * DX), rnd() * DX); }
    this.ventDebt += (this.ventQ || 0) * dt; const near = (x, y) => { let best = -1, m = 1e9; for (let q = 0; q < n; q++) { const a = P[3 * q] - x, b = P[3 * q + 1] - y, c = P[3 * q + 2], l = a * a + b * b + c * c; if (l < m) { m = l; best = q; } } return best; };
    if (!this.cut) while (this.debt < -ONE && n) { drop(near(B.straw.x, B.straw.foot)); this.debt += ONE; }
    while (this.ventDebt > ONE && n) { drop(near(M.VENT.x, B.ceil)); this.ventDebt -= ONE; }
    this.n = n;
  }
  // ---- drops in flight, in the bottle's frame
  leave(x, y, z, a, b, c, vol) { this.nextId++; this.drops.push({ x0: x, y0: y, z0: z, a0: a, b0: b, c0: c, vol, t0: this.t }); }      // the page works out their flight
  drip() {                                                // water out of the straw's slot, and out of the vent
    const r = this.rnd, one = this.drops.length > 2500 ? 3e-8 : 1.5e-8, wave = (k) => Math.sin(k * 2.399 * 1.7) * 0.6 + Math.sin(k * 0.731 + 1.3) * 0.4;
    while (this.pend > one) { this.pend -= one; const k = this.nextId * one / 6e-7, v = this.zv; this.leave(B.straw.x + (r() - 0.5) * 1e-3, B.rim + r() * v * 2e-4, (r() - 0.5) * 9e-3, v * (0.030 * wave(k) + 0.02 * (r() - 0.5)), v * (0.97 + 0.045 * wave(k + 9) + 0.03 * r()), v * (0.030 * wave(k * 1.3 + 4) + 0.02 * (r() - 0.5)), one); }
    while (this.ventPend > 4e-9) { this.ventPend -= 4e-9; const v = Math.sqrt(2 * Math.max(0, this.pin - this.outside) / RHO); this.leave(M.VENT.x + (r() - 0.5) * 1.5e-3, B.ceil + 4e-3 + r() * v * 2e-4, (r() - 0.5) * 1.5e-3, v * 0.04 * (r() - 0.5), v * (0.95 + 0.05 * r()), v * 0.04 * (r() - 0.5), 4e-9); }
  }
  // One step of the whole. Returns how long it was.
  step(most = 2e-3) {
    let fast = 0; const { S, n } = this; for (let i = 0; i < 3 * n; i++) { const a = Math.abs(S[i]); if (a > fast) fast = a; }
    const early = this.t < 0.012 || Math.abs(this.pin - this.outside) > 300 || this.bub.V > 0, dt = Math.min(most, early ? 2.5e-4 : 1.5e-3, 1.2 * DX / (fast + 0.05));
    this.small(dt); this.airPressures(); this.gather(); const gx = -G * this.up[0] * dt, gy = -G * this.up[1] * dt, { u, v, mu, mv, N } = this; for (let i = 0; i < N; i++) { if (mu[i] > 0) u[i] += gx; if (mv[i] > 0) v[i] += gy; }
    this.project(dt); this.spread(); this.carry(dt); this.drip(); this.t += dt; this.steps++; this.classify(); this.openings(); return dt;
  }
}
