// Holotheater: the solids, as triangles. A corner carries its place, the way its surface faces, and three numbers for the shader: the material and two more.
import * as M from './model.js?v=0e514b18';
import { GROUND } from './dino.js?v=0e514b18';
const TAU = 2 * Math.PI, { ROOM, SCREEN, SIDE, SCRIM, ROWS, wallX, ceilY, screenZ, rowZ } = M;
export const MAT = { wall: 0, ceil: 1, stage: 2, carpet: 3, seat: 4, metal: 5, black: 6, body: 7, lens: 8, dark: 9, tint: 10 };
const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export class Mesh {
  constructor() { this.v = []; this.i = []; }
  get n() { return this.v.length / 9; }
  add(p, n, m, a = 0, b = 0) { this.v.push(...p, ...n, m, a, b); return this.n - 1; }
  // a sheet of nu x nv cells: at(u, v) gives a place, u and v from 0 to 1. It faces the side from which u runs right when v runs up.
  sheet(nu, nv, at, m, par = (u, v) => [u, v], facing) {
    const s = this.n, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = at(u, v), a = sub(at(Math.min(1, u + e), v), at(Math.max(0, u - e), v)), b = sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e))); this.add(p, facing || unit(cross(a, b)), m, ...par(u, v)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = s + j * (nu + 1) + i, q = p + nu + 1; this.i.push(p, p + 1, q, p + 1, q + 1, q); } return this;
  }
  quad(a, b, c, d, m, par) { return this.sheet(1, 1, (u, v) => a.map((x, i) => M.mix(M.mix(x, b[i], u), M.mix(d[i], c[i], u), v)), m, par); }
  box(x0, y0, z0, x1, y1, z1, m) {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m); this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], m); this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], m);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m); this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], m); this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], m); return this;
  }
  bar(a, b, r, m, k = 6) { const d = unit(sub(b, a)), s = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), t = cross(d, s); return this.sheet(k, 1, (u, v) => a.map((x, i) => M.mix(x, b[i], v) + r * (s[i] * Math.cos(-u * TAU) + t[i] * Math.sin(-u * TAU))), m); }
  ball(c, r, m, nu = 12, nv = 8, par) { return this.sheet(nu, nv, (u, v) => { const a = u * TAU, b = (v * 0.998 + 0.001 - 0.5) * Math.PI; return [c[0] + r[0] * Math.cos(b) * Math.sin(a), c[1] + r[1] * Math.sin(b), c[2] + r[2] * Math.cos(b) * Math.cos(a)]; }, m, par); }
  data() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; }
}
const span = (a, b) => (u) => a + (b - a) * u;

// ---- the room. The wall on the audience's right is in a mesh of its own, because it is taken away to look in from there.
export function room() {
  const far = new Mesh(), near = new Mesh(), z0 = -11.6, z1 = ROOM.back;
  for (const s of [-1, 1]) {
    const m = s > 0 ? near : far, zz = s > 0 ? span(z0, z1) : span(z1, z0);
    m.sheet(40, 22, (u, v) => { const z = zz(u); return [s * wallX(z), ceilY(z) * v, z]; }, MAT.wall, (u) => [zz(u), 0]);
  }
  // the wall behind the screen, above it and below it, and the corners beside it
  const backTo = (y0, y1, n) => far.sheet(48, n, (u, v) => { const x = span(-40, 40)(u); return [x, y0 + (y1 - y0) * v, screenZ(x) - 0.05]; }, MAT.wall, (u) => [80 * u, 0]);
  backTo(0, SCREEN.y0, 6); backTo(SCREEN.y1, ROOM.ceil, 3); for (const s of [-1, 1]) far.sheet(1, 20, (u, v) => { const x = s > 0 ? span(SCREEN.hw, 40.1)(u) : span(-40.1, -SCREEN.hw)(u); return [x, SCREEN.y0 + (SCREEN.y1 - SCREEN.y0) * v, screenZ(x) - 0.04]; }, MAT.wall);
  // the ceiling, flat over the stage and lower toward the back, and three beams under it
  far.sheet(40, 12, (u, v) => { const z = span(-15.2, ROOM.bend)(v); return [span(-40.4, 40.4)(u) * wallX(Math.max(z, -11.3)) / 40, ROOM.ceil, z]; }, MAT.ceil); far.sheet(40, 24, (u, v) => { const z = span(ROOM.bend, z1)(v); return [span(-1, 1)(u) * wallX(z), ceilY(z), z]; }, MAT.ceil);
  for (const z of [6.7, 29.7, 50]) far.box(-wallX(z), ceilY(z) - 2.2, z - 0.9, wallX(z), ceilY(z) - 0.02, z + 0.9, MAT.ceil);
  // the stage and the floor in front of it, then a step for each row
  far.sheet(40, 22, (u, v) => { const z = span(ROOM.stage + 0.5, -15.2)(v), x = span(-1, 1)(u) * Math.min(40.4, wallX(z)); return [x, 0, z]; }, MAT.stage);
  const edge = (i, x) => (i < 0 ? ROOM.stage - x * x / 164 : i > 11 ? ROOM.back : rowZ(ROWS[i], x) - 2.0);
  for (let i = 0; i < 12; i++) {
    const r = ROWS[i], w = wallX(r.z + 2) + 1.2, front = (x) => edge(i, x), back = (x) => (i === 11 ? ROOM.back : edge(i + 1, x)), y0 = i ? ROWS[i - 1].y : 0;
    far.sheet(36, 1, (u, v) => { const x = span(-w, w)(u); return [x, r.y, M.mix(back(x), front(x), 1 - v) * 1 + 0]; }, MAT.carpet, undefined, [0, 1, 0]);
    far.sheet(36, 1, (u, v) => { const x = span(-w, w)(u); return [x, y0 + (r.y - y0) * v, front(x)]; }, MAT.carpet, undefined, [0, 0, -1]);
  }
  far.sheet(24, 10, (u, v) => [span(28.5, -28.5)(u), span(ROWS[11].y, ROOM.ceilBack)(v), z1], MAT.wall, (u) => [57 * u, 0]);      // the back wall, with the booth's window
  far.box(-9.6, 31.4, z1 - 0.5, 9.6, 36.6, z1 - 0.2, MAT.dark);
  return { far: far.data(), near: near.data() };
}
// the screens: x says which (0: the jungle screen, 1: a side screen)
export function screens() {
  const back = new Mesh(), left = new Mesh(), right = new Mesh();
  back.sheet(64, 8, (u, v) => { const x = span(-SCREEN.hw, SCREEN.hw)(u); return [x, span(SCREEN.y0, SCREEN.y1)(v), screenZ(x)]; }, 0);
  for (const s of [-1, 1]) (s > 0 ? right : left).sheet(48, 4, (u, v) => { const z = s > 0 ? span(SIDE.z0, SIDE.z1)(u) : span(SIDE.z1, SIDE.z0)(u); return [s * (wallX(z) - 0.25), span(SIDE.y0(z), SIDE.y1)(v), z]; }, 1);
  return { back: back.data(), left: left.data(), right: right.data() };
}
// ---- what hangs and stands
function truss(m, w, y, z, size = 1.0) {
  const h = size / 2, n = Math.round(w / (size * 1.6)), p = [[y - h, z - h], [y - h, z + h], [y + h, z - h], [y + h, z + h]];
  for (const [b, c] of p) m.bar([-w / 2, b, c], [w / 2, b, c], 0.075, MAT.metal, 5);
  for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n, x2 = -w / 2 + w * (i + 1) / n, a = i % 2; for (const [q, r] of [[0, 2], [1, 3], [0, 1], [2, 3]]) { m.bar([x, ...p[q]], [x, ...p[r]], 0.045, MAT.metal, 4); if (i < n) m.bar([x, ...p[a ? r : q]], [x2, ...p[a ? q : r]], 0.045, MAT.metal, 4); } }
}
const cable = (m, x, y0, z) => m.bar([x, y0, z], [x, ceilY(z), z], 0.05, MAT.metal, 4);
// what moves with the scrim: its truss and the black cloth under it
export function hung() { const m = new Mesh(); truss(m, M.SCRIM_TRUSS, SCRIM.y1 + 0.75, 0, 1.1); m.sheet(62, 6, (u, v) => { const x = span(-SCRIM.hw, SCRIM.hw)(u); return [x, 0.05 + (SCRIM.y0 - 0.05) * v, 0.10 * Math.sin(x * 2.6)]; }, MAT.black); for (const s of [-1, 1]) m.bar([s * (SCRIM.hw + 0.08), 0, 0], [s * (SCRIM.hw + 0.08), SCRIM.y1, 0], 0.05, MAT.metal, 5); return m.data(); }
export function cables(z, y, xs) { const m = new Mesh(); for (const x of xs) cable(m, x, y, z); return m.data(); }
// A projector, its lens at the origin and pointing along -z, tipped by `tip` (up is positive).
export function projector(tip, size = 1) {
  const m = new Mesh(); m.box(-1.0 * size, -0.62 * size, 0.42 * size, 1.0 * size, 0.62 * size, 3.5 * size, MAT.body); m.sheet(16, 1, (u, v) => { const a = -u * TAU; return [0.42 * size * Math.cos(a), 0.42 * size * Math.sin(a), (0.45 - 0.5 * v) * size]; }, MAT.dark); m.sheet(16, 4, (u, v) => { const a = u * TAU, r = (1 - v) * 0.36 * size; return [r * Math.cos(a), r * Math.sin(a), (-0.02 - 0.10 * (1 - (r / 0.36 / size) ** 2)) * size]; }, MAT.lens, undefined);
  for (let i = 0; i < 6; i++) m.box(-1.02 * size, (-0.4 + i * 0.14) * size, 1.2 * size, 1.02 * size, (-0.34 + i * 0.14) * size, 2.9 * size, MAT.dark);
  const c = Math.cos(tip), s = Math.sin(tip); for (let i = 0; i < m.v.length; i += 9) for (const k of [1, 4]) { const y = m.v[i + k], z = m.v[i + k + 1]; m.v[i + k] = y * c - z * s; m.v[i + k + 1] = y * s + z * c; }
  for (let i = 0; i < m.v.length; i += 9) if (m.v[i + 6] === MAT.lens) { const l = Math.hypot(m.v[i + 3], m.v[i + 4], m.v[i + 5]); m.v[i + 3] = 0; m.v[i + 4] = s; m.v[i + 5] = -c; if (!l) continue; }
  return m.data();
}
// a stand under the floor projector: `h` from its feet to its lens
export function stand(h) { const m = new Mesh(), top = -0.95; m.box(-1.2, top - 0.12, 0.3, 1.2, top, 3.4, MAT.metal); for (const x of [-1.05, 1.05]) for (const z of [0.45, 3.25]) m.bar([x, -h, z], [x, top, z], 0.09, MAT.metal, 6); m.bar([-1.05, -h * 0.55 - 0.4, 0.45], [1.05, -h * 0.55 - 0.4, 0.45], 0.06, MAT.metal, 5); return m.data(); }
export function newTruss() { const m = new Mesh(); truss(m, M.NEW_TRUSS, 1.6, 1.8, 1.0); for (const x of [-0.8, 0.8]) for (const z of [1.0, 2.8]) m.bar([x, 0.4, z], [x, 1.15, z], 0.05, MAT.metal, 5); return m.data(); }
// one seat, facing -z, its feet at the origin
export function seat() {
  const m = new Mesh(), r = (x0, y0, z0, x1, y1, z1, k = MAT.seat) => m.box(x0, y0, z0, x1, y1, z1, k);
  m.sheet(6, 6, (u, v) => { const a = (u - 0.5) * 1.7, w = 0.84 * (1 - 0.06 * v * v); return [w * a / 0.85, 1.35 + v * 1.85 - 0.12 * a * a * v, 0.86 + 0.24 * v - 0.16 * Math.cos(a * 1.4)]; }, MAT.seat); m.sheet(6, 6, (u, v) => { const a = (0.5 - u) * 1.7, w = 0.84 * (1 - 0.06 * v * v); return [w * a / 0.85, 1.35 + v * 1.85 - 0.12 * a * a * v, 0.68 + 0.24 * v - 0.10 * Math.cos(a * 1.4)]; }, MAT.seat);
  r(-0.80, 1.28, -0.62, 0.80, 1.60, 0.80); for (const s of [-1, 1]) { r(s * 0.92 - 0.09, 0, -0.35, s * 0.92 + 0.09, 2.02, 0.75, MAT.dark); } return m.data();
}
// one person in a seat: head and shoulders, arms and legs. The third number of a corner picks hair, skin or clothes (scene.js tints them).
export function person() {
  const cloth = new Mesh(), skin = new Mesh(), hair = new Mesh();
  cloth.sheet(14, 9, (u, v) => { const a = u * TAU, y = 1.55 + v * 2.0, w = 0.56 + 0.18 * Math.sin(Math.min(1, v * 1.15) * 2.4) - 0.62 * M.smooth(0.80, 1.0, v), d = 0.36 + 0.06 * Math.sin(v * 3) - 0.20 * M.smooth(0.85, 1.0, v); return [w * Math.sin(a), y, 0.32 + d * Math.cos(a) + 0.06 * v]; }, MAT.tint);
  for (const s of [-1, 1]) { cloth.bar([s * 0.70, 3.25, 0.32], [s * 0.86, 2.15, 0.10], 0.17, MAT.tint, 8); cloth.bar([s * 0.86, 2.2, 0.12], [s * 0.60, 2.05, -0.62], 0.13, MAT.tint, 8); cloth.bar([s * 0.28, 1.75, 0.1], [s * 0.34, 1.72, -1.05], 0.25, MAT.tint, 8); cloth.bar([s * 0.34, 1.75, -1.0], [s * 0.36, 0.1, -1.10], 0.18, MAT.tint, 8); }
  skin.bar([0, 3.3, 0.36], [0, 3.75, 0.32], 0.19, MAT.tint, 8); skin.ball([0, 4.02, 0.27], [0.27, 0.37, 0.33], MAT.tint, 14, 10); for (const s of [-1, 1]) skin.ball([s * 0.28, 3.98, 0.32], [0.04, 0.10, 0.07], MAT.tint, 6, 4);
  hair.ball([0, 4.10, 0.33], [0.30, 0.36, 0.33], MAT.tint, 14, 10);
  return { cloth: cloth.data(), skin: skin.data(), hair: hair.data() };
}

// ---- the film's jungle: only plants that lived in the late Jurassic (tree ferns, cycads, conifers and ferns; no grass and no flowers)
let R = 1; const rnd = () => { R = Math.imul(R ^ (R >>> 15), 0x2c1b3c6d); R = Math.imul(R ^ (R >>> 12), 0x297a2d39); R ^= R >>> 15; return (R >>> 0) / 4294967296; };
export function jungle() {
  R = 20260059; const frond = new Mesh(), trunk = new Mesh(), ground = new Mesh(), F = [], T = [];
  // a frond 1 long: it rises, arches over and hangs
  const line = [[0, 0]]; for (let i = 0; i < 14; i++) { const a = 0.95 - 1.75 * ((i + 0.5) / 14) ** 0.9; line.push([line[i][0] + Math.cos(a) / 14, line[i][1] + Math.sin(a) / 14]); }
  for (const side of [-1, 1]) frond.sheet(14, 1, (u, v) => { const k = Math.min(13.999, u * 14), i = Math.floor(k), g = k - i, w = 0.17 * Math.sin(Math.PI * Math.min(1, 0.06 + u ** 0.62 * 0.95)); return [M.mix(line[i][0], line[i + 1][0], g), M.mix(line[i][1], line[i + 1][1], g) - 0.35 * w * v, side * w * v]; }, 0, (u, v) => [u, v * side]);
  trunk.sheet(14, 12, (u, v) => { const a = -u * TAU, r = 1 - 0.35 * v + 0.7 * Math.exp(-v * 26); return [r * Math.cos(a), v, r * Math.sin(a)]; }, 1);
  ground.sheet(70, 60, (u, v) => { const x = span(-330, 330)(u), z = span(60, -420)(v), h = 1.6 * Math.sin(x * 0.045 + z * 0.03) + 1.1 * Math.sin(x * 0.09 - z * 0.07 + 2) + Math.max(0, (Math.hypot(x, z) - 90) * 0.035); return [x, GROUND + (h - 1.2) * M.smooth(22, 60, Math.hypot(x, z + 6)), z]; }, 2);
  const inside = (x, z) => z > -19 && Math.abs(x) < wallX(M.clamp(z, -11, 50)) + 3, near = (x, z) => Math.hypot(x, z - 34);
  const crown = (x, y, z, L, n, up, tint, fine) => { const a0 = rnd() * TAU; for (let i = 0; i < n; i++) F.push(x, y, z, a0 + i * 2.39996, L * (0.8 + 0.4 * rnd()), up + 0.45 * (i / n) - 0.25 + 0.2 * rnd(), M.clamp(tint + 0.35 * (rnd() - 0.5), 0, 1), fine, 1, 1, 0.8 + 0.5 * rnd(), 0); };
  const place = (n, r0, r1, f, back = 0.75) => { for (let i = 0, k = 0; i < n && k < n * 60; k++) { const a = (rnd() - 0.5) * TAU * back, r = r0 + (r1 - r0) * Math.sqrt(rnd()), x = Math.sin(a) * r, z = 34 - Math.cos(a) * r; if (inside(x, z)) continue; f(x, z, r); i++; } };
  // tall conifers, with branches from a third of the way up
  place(150, 58, 300, (x, z, r) => { if (Math.abs(x) < 13 && r < 130) return; const h = 135 + 75 * rnd(), w = 1.3 + 2.2 * rnd(); T.push(x, GROUND - 0.5, z, 0, 1, 0, rnd(), 0, w, h, w, 0); const n = r < 170 ? 20 : 11; for (let i = 0; i < n; i++) { const y = h * (0.20 + 0.70 * (i + rnd() * 0.6) / n), L = (19 - 9 * i / n) * (0.7 + 0.5 * rnd()); for (let j = 0; j < 4; j++) F.push(x, GROUND + y, z, i * 1.1 + j * TAU / 4 + rnd() * 0.7, L, -0.60 + 0.5 * i / n + 0.2 * rnd(), 0.05 + 0.2 * rnd(), 0.2, 1, 0.8, 1.9, 0); } });
  // tree ferns
  place(120, 54, 190, (x, z, r) => { if (Math.abs(x) < 9 && r < 90) return; const h = 7 + 19 * rnd(), w = 0.35 + 0.3 * rnd(); T.push(x, GROUND - 0.4, z, 0, 1, 0, rnd(), 0, w, h, w, 0); crown(x, GROUND + h * 0.985 - 0.4, z, 8 + 5 * rnd(), 20, 0.10, 0.45, 0.8); });
  // cycads and ferns on the ground
  place(330, 50, 170, (x, z) => crown(x, GROUND - 0.1, z, 3.5 + 3.5 * rnd(), 13, 0.32, 0.55, 0.5)); place(620, 49, 130, (x, z) => crown(x, GROUND - 0.15, z, 1.8 + 1.8 * rnd(), 11, 0.30, 0.8, 0.3));
  return { frond: frond.data(), trunk: trunk.data(), ground: ground.data(), fronds: new Float32Array(F), trunks: new Float32Array(T) };
}
