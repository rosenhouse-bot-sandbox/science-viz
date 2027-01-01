// Works out what happens in the bottle when the lid opens, for every choice on the page, and writes bottle/data/<name>.bin.
//   DX=3e-3 node tests/bottle/bake.mjs [name ...]     about 5 minutes a case; run four at a time
// Names are <up|down>-<straw|wide>-<half|full>-<stand|lie>. js/bottle/play.js reads the files; bottle/data/README.md says what is in them.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as M from '../../js/bottle/model.js';
import { Flow, DX, AIR, WALL } from './flow.mjs'; import { Dots } from './air.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = process.env.OUT || path.join(here, '../../bottle/data'), LEVELS = 24;
const all = []; for (const a of ['up', 'down']) for (const b of ['straw', 'wide']) for (const c of ['half', 'full']) for (const d of ['stand', 'lie']) all.push(`${a}-${b}-${c}-${d}`);
export const frames = (end) => { const t = [0]; let k = 0; const to = (lim, dt) => { while (t[t.length - 1] < Math.min(lim, end) - 1e-9) t.push(+(t[t.length - 1] + dt).toFixed(6)); }; to(0.016, 1e-3); to(0.06, 2e-3); to(0.2, 3.5e-3); to(0.5, 6e-3); to(end, 1e-2); return t; };
// The water's surface as a smooth field: how far each cell's middle is outside the water, in cells, from the particles near it
function surface(f) {
  const { P, n, sx, L, nx, ny, nz, x0, y0, N, kind } = f, R = 1.0, W = new Float32Array(N), X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), out = new Float32Array(N).fill(1.5);
  for (let q = 0; q < n; q++) for (const s of P[3 * q + 2] < R * DX ? [1, -1] : [1]) {
    const px = (P[3 * q] - x0) / DX, py = (P[3 * q + 1] - y0) / DX, pz = s * P[3 * q + 2] / DX, i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
    for (let jj = Math.max(0, j - 1); jj <= Math.min(ny - 1, j + 1); jj++) for (let kk = Math.max(0, k - 1); kk <= Math.min(nz - 1, k + 1); kk++) for (let ii = Math.max(0, i - 1); ii <= Math.min(nx - 1, i + 1); ii++) { const a = px - ii - 0.5, b = py - jj - 0.5, c = pz - kk - 0.5, d = (a * a + b * b + c * c) / (R * R * 1.6); if (d >= 1) continue; const w = (1 - d) ** 3, id = ii + sx * kk + L * jj; W[id] += w; X[id] += w * a; Y[id] += w * b; Z[id] += w * c; }
  }
  for (let c = 0; c < N; c++) if (W[c] > 0) out[c] = Math.min(1.5, Math.hypot(X[c], Y[c], Z[c]) / W[c] + Math.max(0, 0.35 - W[c]) * 1.2 - 0.36);
  // Particles that have been stirred lie less evenly than at the start, which would sink the surface a little. Move it so that the picture holds all the water there is.
  { const list = f.cells.filter((c) => f.rest[c] > 0 && Math.floor(c / L) < f.top), want = n, held = (g) => { let s = 0; for (const c of list) s += f.rest[c] * M.clamp(0.5 - out[c] - g, 0, 1); return s; }; let a = -0.6, b = 0.6; for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (held(m) > want) a = m; else b = m; } for (const c of list) out[c] = Math.min(1.5, out[c] + (a + b) / 2); }
  // past the wall the water goes on as it is just inside it, so that it meets the wall
  const ok = f.deepIn || (f.deepIn = Uint8Array.from({ length: N }, (_, c) => { const i = c % sx, k = Math.floor((c % L) / sx), j = Math.floor(c / L); return i < nx && j < ny && k < nz && M.room(x0 + (i + 0.5) * DX, y0 + (j + 0.5) * DX, (k + 0.5) * DX, f.wide) < -0.45 * DX ? 1 : 0; })); let done = Uint8Array.from(ok);
  for (let pass = 0; pass < 3; pass++) { const next = Uint8Array.from(done); for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const c = i + sx * k + L * j; if (done[c]) continue; let s = 0, m = 0; for (let e = 0; e < 27; e++) { const a = e % 3 - 1, b = Math.floor(e / 3) % 3 - 1, d = Math.floor(e / 9) - 1, ii = i + a, kk = k + b, jj = j + d; if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue; const o = ii + sx * kk + L * jj; if (done[o]) { const g = 1 / (a * a + b * b + 3 * d * d); s += g * out[o]; m += g; } } if (m) { out[c] = s / m; next[c] = 1; } } done = next; }
  const o = new Uint8Array(nx * ny * nz); let at = 0; for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) o[at++] = Math.round(M.clamp((out[i + sx * k + L * j] + 0.6) / 1.2, 0, 1) * LEVELS); return o;
}
export function run(name, end, say = () => {}) {
  const [dir, lid, fill, pose] = name.split('-'), up = dir === 'up', wide = lid === 'wide', tilt = pose === 'lie' ? M.LIE : 0, seal = wide ? M.SEAL.wide : M.SEAL.straw, inside = up ? M.SEA : M.CABIN, outside = up ? M.CABIN : M.SEA;
  const f = new Flow({ wide, water: M.FILL[fill], tilt, inside, outside, hand: up ? 0 : 1.15 * M.tug(inside - outside, tilt, seal) + 0.3 }), dots = new Dots(f), T = frames(end), snaps = [], track = []; let k = 0, last = -1;
  const w0 = f.n * 2 * DX ** 3 / 8 + f.z * M.STRAW_AREA, note = () => { const gap = f.t < 0.06 ? 0 : f.t < 0.3 ? 1e-3 : 4e-3; if (f.t - last < gap && f.t < end) return; last = f.t; track.push([f.t, f.pin, f.V, f.bub.V > 0 ? f.bub.p : 0, f.bub.V, f.lid, f.z, f.zv, f.airOut, f.airIn, f.strawOut, f.holeOut, f.mdot, f.sdot, f.airSpeed, f.joined ? 1 : 0]); };
  const snap = () => { snaps.push({ s: surface(f), d: new Map(dots.list.map((g) => [g.id, [g.x, g.y, g.z]])) }); k++; }; note(); snap();
  while (k < T.length) { const dt = f.step(Math.max(5e-5, T[k] - f.t)); dots.step(dt); note(); if (f.t >= T[k] - 2e-7) { snap(); if (k % 20 === 0) say(`${name} ${(f.t * 1e3).toFixed(0)} ms p ${((f.pin - outside) / 1e3).toFixed(2)} kPa, out ${((f.strawOut + f.holeOut) * 1e6).toFixed(1)} mL, dots ${dots.list.length}`); } }
  const w1 = f.n * 2 * DX ** 3 / 8 + f.z * M.STRAW_AREA + f.drops.reduce((a, d) => a + d.vol, 0) + f.debt + f.pend + f.ventPend;
  return { f, dots, T, snaps, track, water: [w0, w1], tilt, inside, outside, wide };
}
function pack(name, r) {
  const { f, dots, T, snaps, track, tilt, inside, outside } = r, parts = []; let size = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); parts.push(b); size += b.length; };
  // the surface: each frame as what changed since the one before
  for (let k = 0; k < snaps.length; k++) { const a = snaps[k].s, b = k ? snaps[k - 1].s : null, o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = b ? a[i] - b[i] : a[i]; put(o); }
  // the dots of air: when each comes and goes, then its places
  const ids = dots.nextId, from = new Uint16Array(ids).fill(65535), to = new Uint16Array(ids), way = new Uint8Array(ids); snaps.forEach((s, k) => { for (const id of s.d.keys()) { if (from[id] === 65535) from[id] = k; to[id] = k; } }); const keep = [], pos = [[], [], []]; for (let i = 0; i < ids; i++) if (from[i] !== 65535) keep.push(i);
  for (const id of keep) { let l = [0, 0, 0]; for (let k = from[id]; k <= to[id]; k++) { const p = snaps[k].d.get(id), q = [Math.round((p[0] + 0.05) * 1e4), Math.round(p[1] * 1e4), Math.round(p[2] * 1e4)]; for (let c = 0; c < 3; c++) { pos[c].push(q[c] - l[c]); l[c] = q[c]; } } }
  const split = (a) => { const s = Int16Array.from(a), lo = new Uint8Array(s.length), hi = new Uint8Array(s.length); s.forEach((v, i) => { const z = (v << 1) ^ (v >> 15); lo[i] = z & 255; hi[i] = (z >> 8) & 255; }); put(lo); put(hi); };
  split(keep.map((i) => from[i])); split(keep.map((i) => to[i])); for (const p of pos) split(p); const places = pos[0].length;
  // the air that left through the wide opening or the vent, and the drops
  const gone = dots.gone; const F = (a) => put(Float32Array.from(a)); F(gone.flatMap((g) => [g.t, g.x, g.z, g.v])); const drops = f.drops; for (const c of ['t0', 'x0', 'y0', 'z0', 'a0', 'b0', 'c0', 'vol']) F(drops.map((d) => d[c]));
  for (let c = 0; c < track[0].length; c++) F(track.map((t) => t[c]));
  const head = Buffer.from(JSON.stringify({ name, dx: DX, x0: f.x0, y0: f.y0, n: [f.nx, f.ny, f.nz], levels: LEVELS, T, tilt, inside, outside, dots: keep.length, places, gone: gone.length, drops: drops.length, track: track.length, water: M.FILL[name.split('-')[2]] })), n = Buffer.alloc(4); n.writeUInt32LE(head.length); return zlib.deflateSync(Buffer.concat([n, head, ...parts]), { level: 9 });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const end = +(process.env.END || 1.2), names = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
  for (const name of names.length ? names : all) { const t0 = Date.now(), r = run(name, end, (s) => console.log(s)), b = pack(name, r); fs.writeFileSync(path.join(OUT, name + '.bin'), b); console.log(`${name}: ${b.length} bytes, ${((Date.now() - t0) / 1e3).toFixed(0)} s, ${r.f.steps} steps, water ${(r.water[0] * 1e6).toFixed(2)} ${(r.water[1] * 1e6).toFixed(2)} mL, drops ${r.f.drops.length}, dots ${r.dots.nextId}`); }
}
