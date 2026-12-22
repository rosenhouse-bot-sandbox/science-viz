// What stands on each beach. The landmarks are where they really are, at their real height and in their real proportions,
// built from simple solids; the houses stand on real built-up land but each single one is made up.
import { Solid, MAT, seeded, hex } from './shapes.js?v=c070c1af';
import { PLACES } from './places.js?v=c070c1af';
const { sin, cos, PI, hypot, max, min, floor, abs } = Math, DEG = PI / 180;
export const local = (id, lat, lon) => { const p = PLACES[id]; return [(lon - p.lon) * 111320 * cos(p.lat * DEG), (lat - p.lat) * 111320]; };

export function build(id, land) {
  const s = new Solid(1 << 16), g = (x, y) => land.height(x, y); houses(s, id, land); if (land.wall.length) seaWall(s, id, land); ({ cadiz, coruna, sydney, eastport, galveston, tahiti })[id](s, g, land); return s.done();
}

const WALLS = {
  cadiz: [0xf4ead6, 0xf6f1e6, 0xf2d9a8, 0xefc9a0, 0xf0dfc0, 0xe9b98f, 0xcfe0e2, 0xf3d3c4, 0xf7f3ea, 0xe8d28c], coruna: [0xe9e6df, 0xd9d2c4, 0xc9b9a4, 0xe8d9b8, 0xb98f76, 0xdfe3e4], sydney: [0xc9b7a0, 0xb8785a, 0xd8d2c6, 0xe6ddcc, 0xa9674c, 0xbfb7ab],
  eastport: [0xf3f1ea, 0xf0ece0, 0xb23a2c, 0xdcd9cf, 0x8fa3ad, 0xe8d9a4, 0x7f8f7c, 0xf5f3ee, 0xa94a36], galveston: [0xf1e4c8, 0xbfd9d6, 0xf2c9a6, 0xe8e2d4, 0xa8c6dc, 0xf4eec2, 0xe7b9b0, 0xd8e4cf], tahiti: [0xf2efe4, 0xd7e6df, 0xefe0b8, 0xe3d2bf] };
const ROOFS = { cadiz: [0xc79a80, 0xbd8468, 0xd2b096, 0xb0745a], coruna: [0xa85a40, 0xb4674a, 0x8f6a58, 0x9c9a94], sydney: [0xa4492f, 0xb35a3c, 0x7d7f82, 0x94452f], eastport: [0x4f5356, 0x5f5a55, 0x6d6258, 0x3f454b], galveston: [0x8d9296, 0x7a6d62, 0xb8b4aa, 0x5e7f8c], tahiti: [0xa33f33, 0x6f8d6c, 0xb7b3a7, 0x8b5a3c] };
function houses(s, id, land) {
  const H = land.houses, W = WALLS[id], R = ROOFS[id];
  for (let i = 0; i < H.length; i += 8) {
    const x = H[i] / 4, y = H[i + 1] / 4, z = H[i + 2] / 10, w = H[i + 3] / 10, d = H[i + 4] / 10, h = H[i + 5] / 10, r = seeded(H[i + 7] * 7 + 3), tall = h > 28, far = hypot(x, y) > 900; if (skip(id, x, y)) continue;
    s.push().move(x, y, z).turn(H[i + 6] / 1000 + (id === 'eastport' || id === 'tahiti' || id === 'galveston' && h < 12 ? (floor(r() * 4) * PI / 2 + (r() - .5) * .16) : 0)); const wall = W[floor(r() * W.length)], roof = R[floor(r() * R.length)];
    if (tall) { const c = [0x9fb0bd, 0xb9b2a6, 0x7f94a6, 0xc9c4b8, 0x8c8377, 0x6f8696][floor(r() * 6)]; s.paint(c, r() < .6 ? MAT.glass : MAT.windows).box(w, d, h + 4, -4); if (h > 60) s.paint(0x85888a).box(w * .6, d * .6, 5 + r() * 9, h); }
    else if (id === 'cadiz') { s.paint(wall, MAT.windows).box(w, d, h + 3, -3, false); s.paint(roof).box(w, d, .01, h + .22); if (!far) { s.paint(0xf6f2e8).box(w + .5, d + .5, .6, h - .1, false); if (r() < .45) s.paint(wall).push().move((r() - .5) * w * .5, (r() - .5) * d * .5).box(3.4, 3.4, 3.2, h).pop(); } }      // flat roofs, some with a lookout tower
    else if (id === 'coruna' || (id === 'galveston' && h > 12)) { s.paint(wall, MAT.windows).box(w, d, h + 4, -4, false).paint(roof).box(w + .4, d + .4, .8, h); }
    else { const e = id === 'galveston' ? 2.6 : 0, k = min(w, d) * (id === 'eastport' ? .42 : .30), b = max(h - k - e, 2.6); if (e) s.paint(0x8d8478).box(w * .92, d * .92, e + 2, -2); s.paint(wall, MAT.windows).box(w, d, b + (e ? 0 : 3), e ? e : -3, false); s.paint(roof, id === 'sydney' ? MAT.tiles : 0); if (id === 'eastport' || r() < .5) s.gable(w, d, k, e + b, .35); else s.hip(w + .8, d + .8, k, e + b); if (id === 'eastport' && !far && r() < .7) s.paint(0x8a4a3a).push().move(w * .2, d * .2).box(.8, .8, k + 1.2, e + b).pop(); }
    s.pop();
  }
}
const KEEP = { cadiz: [[36.5291, -6.2953, 62]], coruna: [[43.38593, -8.40648, 60]], sydney: [[-33.8568, 151.2153, 150]], eastport: [], galveston: [], tahiti: [[-17.49553, -149.4943, 22]] };
const skip = (id, x, y) => KEEP[id].some(([a, b, r]) => { const [u, v] = local(id, a, b); return hypot(x - u, y - v) < r; });

function seaWall(s, id, land) {
  const p = land.wall, up = land.wallTop, foot = land.top - 2.5, c = { cadiz: 0xc9b48e, sydney: 0xb0946c, galveston: 0xb9b4a8 }[id], out = (i) => { const a = p[max(i - 1, 0)], b = p[min(i + 1, p.length - 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1; let n = [dy / l, -dx / l]; if (land.height(p[i][0] + n[0] * 6, p[i][1] + n[1] * 6) > land.height(p[i][0] - n[0] * 6, p[i][1] - n[1] * 6)) n = [-n[0], -n[1]]; return n; };
  const N = p.map((_, i) => out(i)), off = id === 'sydney' ? 1.6 : 3.2, lean = id === 'galveston' ? 1.6 : id === 'cadiz' ? 1 : .3, front = p.map((q, i) => [q[0] + N[i][0] * off, q[1] + N[i][1] * off]), bot = front.map((q, i) => [q[0] + N[i][0] * lean, q[1] + N[i][1] * lean]), back = p.map((q, i) => [q[0] - N[i][0] * 3.4, q[1] - N[i][1] * 3.4]);
  for (let i = 0; i < p.length - 1; i++) { let a = i, b = i + 1; if ((front[b][0] - front[a][0]) * N[a][1] - (front[b][1] - front[a][1]) * N[a][0] > 0) [a, b] = [b, a]; const q = (P, k, z) => [P[k][0], P[k][1], z]; s.paint(c, MAT.wall).poly(q(bot, b, foot), q(bot, a, foot), q(front, a, up), q(front, b, up)).paint(id === 'sydney' ? 0x9d8763 : 0xd8cfbb, MAT.stone).poly(q(front, b, up + .02), q(front, a, up + .02), q(back, a, up + .02), q(back, b, up + .02));
    if (id !== 'sydney') { const t = id === 'cadiz' ? .95 : .5; s.paint(id === 'cadiz' ? 0xe6dac0 : 0xc4bfb2).poly(q(front, b, up), q(front, a, up), q(front, a, up + t), q(front, b, up + t)); const w = front.map((f, k) => [f[0] - N[k][0] * .45, f[1] - N[k][1] * .45]); s.poly(q(front, b, up + t), q(front, a, up + t), q(w, a, up + t), q(w, b, up + t)).poly(q(w, a, up), q(w, b, up), q(w, b, up + t), q(w, a, up + t)); if (i % 9 === 4 && id === 'cadiz') { s.push().move(back[i][0] + N[i][0] * 2, back[i][1] + N[i][1] * 2, up).paint(0x2f3a36).tube(.09, .07, 4.6, 0, 6).paint(0xfff1c4, MAT.lamp).push().move(0, 0, 4.6).lathe([[.05, 0], [.24, .12], [.30, .5], [0, .7]], 6, true).pop().pop(); } } }
}
// boulders along the water's edge: `at` picks how far in from the line of high water
function boulders(s, land, n, seed, color, size, spread, clear = 9) {
  const r = seeded(seed), w = land.water; if (!w.length) return; for (let i = 0; i < n; i++) { const p = w[floor(r() * w.length)], x = p[0] + (r() - .5) * spread, y = p[1] + (r() - .5) * spread, k = size * (.25 + 1.1 * r() * r()); if (hypot(x, y) < clear + k || abs(x) > 250 || abs(y) > 250) continue; const c = color[floor(r() * color.length)], q = .85 + .25 * r(); s.push().move(x, y, land.height(x, y) + k * .05).turn(r() * 6).paint(hex(c).map((v) => v * q), MAT.rock).scale(1.25, .9, 1).lump(k, i * 13 + seed, k > size * .5 ? 2 : 1, .68, .34).pop(); }
}
function person1(s, h, jacket) { s.push().scale(h / 1.72).paint(jacket).lathe([[.17, .8], [.2, 1.1], [.17, 1.4], [.06, 1.47]], 8).paint(0x23304a).lathe([[.12, 0], [.15, .5], [.17, .82]], 8).paint(0xb98a68).push().move(0, 0, 1.6).dome(.1, 0, 8, 4).scale(1, 1, -1).dome(.1, 0, 8, 4).pop().pop(); }

// ---------- Cádiz: the cathedral with its golden dome, painted boats, a fort with a lighthouse ----------
function cadiz(s, g, land) {
  const [x, y] = local('cadiz', 36.5291, -6.2953), z = max(g(x, y), 7), stone = 0xe9d7ae, dark = 0xd3bd90, gold = 0xeaa51f;
  s.push().move(x, y, z).face(160).paint(stone, MAT.stone);      // the front looks away from the sea, the round end toward it
  s.box(30, 70, 24, -2).push().move(0, 2).box(56, 26, 24, -2).pop().push().move(0, 0).box(46, 60, 14, -2).pop(); s.paint(dark).box(31.5, 71.5, 1.4, 21.4).push().move(0, 2).box(57.5, 27.5, 1.4, 21.4).pop();
  s.push().move(0, 35).paint(stone, MAT.stone).lathe([[14, -2], [14, 20]], 20, false).paint(gold, MAT.tiles).dome(13.6, 20, 20, 6, .55).pop(); for (const k of [-1, 1]) s.push().move(k * 20, 24).paint(stone, MAT.stone).lathe([[7, -2], [7, 15]], 14).paint(gold, MAT.tiles).dome(6.8, 15, 14, 5, .7).pop();
  // the great dome
  s.push().move(0, 6).paint(stone, MAT.stone).box(24, 24, 27, 0).lathe([[11.4, 26], [11.4, 36.5]], 8, true); for (let i = 0; i < 8; i++) s.push().turn((i + .5) * PI / 4).move(10.7, 0).paint(0x39424a, MAT.glass).box(.6, 3, 6.4, 28.4).pop(); s.paint(dark).lathe([[12.2, 36.3], [12.2, 37.6]], 24); s.paint(gold, MAT.tiles).dome(11.4, 37.4, 32, 12, 1.02); for (let i = 0; i < 8; i++) { s.push().turn(i * PI / 4); s.paint(0xf6e3b4); for (let k = 0; k < 7; k++) { const a = k / 7 * 1.45, b = (k + 1) / 7 * 1.45; s.bar([11.5 * cos(a), 0, 37.4 + 11.7 * sin(a)], [11.5 * cos(b), 0, 37.4 + 11.7 * sin(b)], .7, .35); } s.pop(); }
  s.paint(stone, MAT.stone).lathe([[2.1, 48.6], [2.1, 52.4]], 8, true).paint(gold, MAT.tiles).dome(2.2, 52.4, 12, 5, 1.1).paint(0x4b4b4b).tube(.1, .1, 2.6, 54.6, 5).pop();
  // two bell towers
  for (const k of [-1, 1]) { s.push().move(k * 19.5, -31).paint(stone, MAT.stone).box(11, 11, 33, -2).paint(dark).box(12.4, 12.4, 1.2, 30.4); s.paint(stone, MAT.stone).lathe([[5.2, 31.4], [5.0, 45]], 8, true); for (let i = 0; i < 8; i++) s.push().turn((i + .5) * PI / 4).move(4.68, 0).paint(0x3a332a).box(.3, 1.9, 7, 34.2).pop(); s.paint(dark).lathe([[5.9, 44.6], [5.9, 45.6]], 8, true).paint(stone, MAT.stone).lathe([[3.7, 45.6], [3.5, 50.4]], 8, true).paint(gold, MAT.tiles).dome(3.7, 50.4, 14, 6, 1.05).paint(0x4b4b4b).tube(.12, .08, 2.4, 54.2, 5).pop(); }
  s.pop();
  // San Sebastián's fort and its iron lighthouse, 1.4 km west
  { const [a, b] = local('cadiz', 36.5283, -6.3161), h = max(g(a, b), 3); s.push().move(a, b, h).turn(.2).paint(0xcdb98f, MAT.stone).box(120, 80, 9, -4).box(60, 50, 4, 5).paint(0xe4e2dc).move(15, 5, 8).lathe([[4.5, 0], [2.4, 6], [2.0, 26], [3, 26.4], [3, 27.4], [1.7, 27.5]], 10).paint(0xfff0c0, MAT.lamp).lathe([[1.6, 27.5], [1.6, 30]], 10).paint(0x3c4144).lathe([[2, 30], [0, 32]], 10).pop(); }
  // little fishing boats pulled up on the sand
  const r = seeded(5); [[-13, 6, 0x2f6fb4, 50], [-19, 7.5, 0xc9452f, 74], [19, 7, 0x3f8f5e, 110], [27, 9, 0xe0a030, 82], [-46, 4, 0x2f6fb4, 95]].forEach(([a, b, c, f]) => { const h = g(a, b); s.push().move(a, b, h + .05).face(f).roll(.10 - .05 * r()); hull(s, 4.6, 1.75, .75, c, 0xf4efe2); s.pop(); });
}
// an open wooden boat, bow along +y
function hull(s, L, W, H, color, trim, k = 0, deep = 0) {
  const n = 12, P = [], sec = (t) => { const w = W / 2 * Math.pow(max(1 - Math.pow(max(t, 0), 2.6), 0), .7) * (t < 0 ? 1 - .22 * t * t : 1), sheer = H * (1 + .35 * t * t * (t > 0 ? 1.5 : .6)); return { w, sheer, keel: H * .38 * Math.pow(max(t, 0), 5) - deep }; };
  for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n, q = sec(t); P.push([[0, t * L / 2, q.keel], [q.w * .62, t * L / 2, q.keel + (q.sheer - q.keel) * .30], [q.w * .92, t * L / 2, q.keel + (q.sheer - q.keel) * .66], [q.w, t * L / 2, q.sheer]]); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1], m = (q) => [-q[0], q[1], q[2]]; s.paint(j === 2 ? trim : color, k); s.poly(a, b, c, d).poly(m(d), m(c), m(b), m(a)); s.paint(0x8a6b4a, k).poly(d, c, b, a).poly(m(a), m(b), m(c), m(d)); }
  s.paint(color, k); const e = P[0], m = (q) => [-q[0], q[1], q[2]]; s.both(m(e[3]), m(e[1]), e[0], e[1], e[3]);
  if (!deep) { s.paint(0xa07c50, k); for (const t of [-.45, .1]) { const q = sec(t); s.push().move(0, t * L / 2).box(q.w * 1.8, .28, .05, H * .72).pop(); } }
}

// ---------- A Coruña: the Roman lighthouse on its green headland ----------
function coruna(s, g, land) {
  const [x, y] = local('coruna', 43.38593, -8.40648), z = g(x, y), c = 0xd0b78e, d = 0xb99d74;
  s.push().move(x, y, z).turn(.21).paint(0xa39a8c, MAT.stone).lathe([[23, -5], [22, 2.4], [0, 2.4]], 8, true).paint(c, MAT.stone).box(11.75, 11.75, 34.5, 2.4); s.paint(d); for (const h of [8, 14, 20, 26, 32]) for (let k = 0; k < 4; k++) { s.push().turn(k * PI / 2); for (const u of [-2.6, 2.6]) if ((h / 6 + k) % 3 < 2.1) s.push().move(u, -5.9, h + 1).paint(0x54483a).box(.95, .22, 2.1).pop(); s.pop(); }
  for (let k = 0; k < 4; k++) { s.push().turn(k * PI / 2).paint(d); for (let i = 0; i < 3; i++) { const h0 = 6 + (i + k / 4) * 8.6; s.bar([-5.9, -5.98, h0], [5.9, -5.98, h0 + 2.15], .22, .55); } s.pop(); }      // the ledge that winds up where the Roman ramp was
  s.paint(d).box(12.8, 12.8, .9, 36.6).paint(c, MAT.stone).box(11, 11, 3.4, 37.5).paint(d).box(11.9, 11.9, .7, 40.7).paint(c, MAT.stone).lathe([[5.1, 41.2], [4.9, 48]], 8, true).paint(d).lathe([[5.7, 47.6], [5.7, 48.5], [0, 48.5]], 8, true).paint(c, MAT.stone).lathe([[2.9, 48.5], [2.7, 52.6]], 8, true).paint(0xfff0c0, MAT.lamp).lathe([[1.9, 52.6], [1.9, 55]], 10).paint(0x8a8578).lathe([[2.4, 55], [0, 57.1]], 10).pop();
  boulders(s, land, 420, 3, [0x6f6a62, 0x827a6e, 0x5b5751, 0x948a7a], 1.5, 14, 8); boulders(s, land, 70, 8, [0x5f5b55, 0x746d63], 4.0, 24, 34);
}

// ---------- Sydney: the Opera House, the Harbour Bridge, Sydney Tower, Fort Denison ----------
function sydney(s, g, land) {
  const [x, y] = local('sydney', -33.8568, 151.2153), z = 1.6;
  s.push().move(x, y, z).face(7).paint(0xc6a78c, MAT.stone).box(97, 183, 5, -4).push().move(0, -8).box(88, 150, 9, 1).pop().push().move(0, -14).box(82, 122, 4, 10).pop(); for (let i = 0; i < 14; i++) s.push().move(0, -84 - i * 1.1).box(84, 1.1, 10 - i * .7, 0).pop();
  const shell = (len, h, w, back, bh) => {      // a pair of curved triangles that lean together: foot, peak, back; all cut from one ball of radius 75 m
    const peak = [0, len, h], tail = [0, -back, bh], n = 10; for (const k of [-1, 1]) { const foot = [k * w, 0, 0], tri = k > 0 ? [foot, peak, tail] : [foot, tail, peak]; patch(s, tri, 75, n, 0xf4f1e6, MAT.glaze); patch(s, tri.map((p) => [p[0] * .985, p[1] - .2, p[2] - .35]).reverse(), 75, n, 0xb9b0a0, 0, true); }
    s.paint(0x4a4038, MAT.glass); const m = 9; for (const k of [-1, 1]) for (let i = 0; i < m; i++) { const f = (t) => { const p = arc([k * w * .93, 1, 0], [0, len * .80, h * .88], 75, t, k); return p; }, a = f(i / m), b = f((i + 1) / m), A = [0, a[1] * .9, a[2]], B = [0, b[1] * .9, b[2]]; k > 0 ? s.poly(A, a, b, B) : s.poly(a, A, B, b); }
  };
  const hall = (ox, oy, turn, k) => { s.push().move(ox, oy, 13).turn(turn).scale(k); s.push().move(0, 44).turn(0); shell(17, 25, 16, 13, 12); s.pop().push().move(0, 20); shell(24, 38, 21, 17, 17); s.pop().push().move(0, -9); shell(28, 54, 24, 22, 18); s.pop().push().move(0, -36).turn(PI); shell(20, 27, 17, 12, 13); s.pop().pop(); };
  hall(-21, 2, .055, 1); hall(23, 0, -.055, .82); s.push().move(-34, -76, 9).turn(.25); s.push().move(0, 6); shell(10, 14, 9, 8, 6); s.pop().push().move(0, -8).turn(PI); shell(8, 11, 8, 6, 5); s.pop().pop().pop();
  bridge(s);
  { const [a, b] = local('sydney', -33.87045, 151.2089), h = max(g(a, b), 20); s.push().move(a, b, h).paint(0x8f8f8c, MAT.glass).box(50, 50, 45, 0).paint(0xc9bfa8).lathe([[3.6, 40], [3.4, 225]], 12).paint(0xc99a3a, MAT.glass).lathe([[5, 222], [13, 229], [15, 236], [15, 246], [11, 250], [8, 254]], 20).paint(0xd9d6cf).lathe([[8, 254], [4, 262], [1.2, 264], [.7, 287], [0, 288]], 12).pop(); }
  { const [a, b] = local('sydney', -33.85480, 151.22555); s.push().move(a, b, 0).turn(.6).paint(0xc2985f, MAT.stone).box(100, 30, 6, -3.5).push().move(18, 0).lathe([[7.5, 2], [6.6, 14], [7.2, 14.2], [7.2, 15.6], [0, 15.6]], 18).paint(0xe9e6df).lathe([[1.1, 15.6], [1, 18]], 8).paint(0xfff0c0, MAT.lamp).lathe([[.9, 18], [.9, 19]], 8).pop().paint(0xb9905a, MAT.windows).push().move(-14, 2).box(40, 9, 7, 2.5).paint(0x9c5a3c, MAT.tiles).gable(9, 40, 3, 0, 0).pop().pop(); }
  // yachts at their moorings: they ride up and down with the sea
  [[-150, 120, 20], [-190, 60, 24], [-120, 190, 16], [-230, 150, 21], [-90, 70, 18], [150, 90, 22]].forEach(([a, b, f]) => { s.push().move(a, b, 0).face(f); yacht(s); s.pop(); });
  boulders(s, land, 240, 21, [0xb59468, 0xa5865f, 0xc4a67c, 0x8f7655], 1.3, 9, 13);
}
function yacht(s) { const k = MAT.floats; hull(s, 9.5, 3, 1.05, 0xf7f7f4, 0xf7f7f4, k, .7); s.paint(0xf2f1ec, k).box(1.7, 3.6, .55, 1); s.paint(0xe9e9e6, k).box(2.4, 8, .06, .98); s.paint(0xd5d8da, k).push().move(0, .9).tube(.09, .06, 12.5, 1, 6).pop().bar([0, .9, 2.5], [0, -3.6, 2.4], .12); s.paint(0x2c5f9e, k).bar([0, .7, 2.68], [0, -3.4, 2.58], .3, .32); s.paint(0xbfc4c7, k).bar([0, 4.6, 1.4], [0, .9, 13.3], .025).bar([0, -4.5, 1.2], [0, .9, 13.3], .025); }
// the point at share t along the curve from a to b on a ball of radius R that passes through both, bulging to the side k
function arc(a, b, R, t, k) { const m = a.map((v, i) => (v + b[i]) / 2), d = b.map((v, i) => v - a[i]), L = hypot(...d), sag = R - Math.sqrt(max(R * R - L * L / 4, 0)), p = a.map((v, i) => v + d[i] * t), h = 4 * t * (1 - t) * sag, n = [k * d[2] / hypot(d[0], d[2]), 0, -k * d[0] / hypot(d[0], d[2])]; return p.map((v, i) => v + n[i] * h * (n[0] * k > 0 ? 1 : -1)); }
function patch(s, [A, B, C], R, n, color, mat, inside = false) {      // a triangle with curved sides on a ball of radius R
  const u = B.map((v, i) => v - A[i]), v = C.map((q, i) => q - A[i]); let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...N); N = N.map((q) => q / l); const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], uu = dot(u, u), vv = dot(v, v), uv = dot(u, v), D = 2 * (uu * vv - uv * uv), p = vv * (uu - uv) / D, q = uu * (vv - uv) / D, m = A.map((a, i) => a + u[i] * p + v[i] * q), r = hypot(...m.map((x, i) => x - A[i])), h = Math.sqrt(max(R * R - r * r, 0)), O = m.map((x, i) => x - (inside ? -1 : 1) * N[i] * h);
  s.paint(color, mat); const id = []; for (let i = 0; i <= n; i++) { const row = []; for (let j = 0; j <= n - i; j++) { const P = A.map((a, k) => a + u[k] * i / n + v[k] * j / n), d = P.map((x, k) => x - O[k]), w = R / hypot(...d), Q = d.map((x, k) => O[k] + x * w), f = inside ? -1 : 1; row.push(s.at(...Q, f * d[0], f * d[1], f * d[2])); } id.push(row); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { s.ix.push(id[i][j], id[i + 1][j], id[i][j + 1]); if (j < n - i - 1) s.ix.push(id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]); }
}
function bridge(s) {
  const [x, y] = local('sydney', -33.85215, 151.21085), half = 251.5, N = 28, c = 0x7d8488, low = (t) => 9 + (116 - 9) * (1 - t * t), top = (t) => 66 + (134 - 66) * (1 - t * t), deck = 53;
  s.push().move(x, y, 0).face(20).paint(c);
  for (const k of [-15, 15]) { let a = null; for (let i = 0; i <= N; i++) { const t = -1 + 2 * i / N, u = t * half, L = [k, u, low(t)], T = [k, u, top(t)]; s.bar(L, T, 1.2); if (low(t) > deck + 2) s.bar([k, u, deck], L, .5); else if (low(t) < deck - 6) s.bar(L, [k, u, deck], .9); if (a) { s.bar(a[0], L, 2.2, 3).bar(a[1], T, 2.2, 2.6); i <= N / 2 ? s.bar(a[1], L, 1.1) : s.bar(a[0], T, 1.1); } a = [L, T]; } }
  for (let i = 0; i <= N; i += 1) { const t = -1 + 2 * i / N, u = t * half; s.bar([-15, u, top(t)], [15, u, top(t)], .9); if (low(t) > deck + 9) s.bar([-15, u, low(t)], [15, u, low(t)], .8); }
  s.paint(0x6f7376).box(48, 2 * half + 20, 3.4, deck - 3.4); for (const k of [-1, 1]) { for (let i = 1; i <= 5; i++) s.push().move(0, k * (half + 10 + i * 42 - 21)).box(44, 42.2, 3.4, deck - 3.4 - i * .8).paint(0xb7a78d, MAT.stone).push().move(0, k * 21).box(40, 5, deck - 4 - i, -4).pop().paint(0x6f7376).pop(); }
  for (const e of [-1, 1]) for (const k of [-1, 1]) { s.push().move(k * 26, e * (half + 16)).paint(0xbfae92, MAT.stone).box(19, 27, 60, -6).box(15, 22, 26, 54).paint(0xcbbb9e, MAT.stone).box(16.5, 23.5, 2.4, 80).box(12, 18, 6.6, 82.4).pop(); } s.paint(0xbfae92, MAT.stone); for (const e of [-1, 1]) s.push().move(0, e * (half + 16)).box(70, 30, 14, -6).pop(); s.pop();
}

// ---------- Eastport: a wharf on tall piles, lobster boats, traps ----------
function eastport(s, g, land) {
  const deck = 6.1, plank = 0x8d8272, r = seeded(12), leg = (x0, y0, x1, y1, w) => {
    const L = hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0); s.push().move(x0, y0, 0).turn(a).move(L / 2, 0); s.paint(plank, MAT.pile + 0).push(); s.paint(plank).box(L, w, .35, deck - .35); s.paint(0x6d6355).box(L + .1, w + .1, .5, deck - .95); for (let i = 0; i < L / .6; i++) if (i % 3 === 0) s.paint([0x7d7365, 0x9a8f7e, 0x857a6b][i / 3 % 3]).push().move(-L / 2 + i * .6 + .3, 0, deck).box(.5, w, .03).pop();
    for (let i = 0; i <= L / 4.2; i++) for (let j = 0; j <= w / 4; j++) { const px = -L / 2 + .4 + i * (L - .8) / floor(L / 4.2), py = -w / 2 + .4 + j * (w - .8) / floor(w / 4); s.paint(0x6f5f4c, MAT.pile).push().move(px, py).lathe([[.21, -14], [.19, deck - .4]], 8).pop(); }
    s.paint(0x5f5344, MAT.pile); for (let i = 0; i < floor(L / 4.2); i++) for (const e of [-1, 1]) { const st = (L - .8) / floor(L / 4.2), px = -L / 2 + .4 + i * st, py = e * (w / 2 - .4); if (i % 2) s.bar([px, py, deck - 1.2], [px + st, py, -3], .16, .24); else s.bar([px, py, -3], [px + st, py, deck - 1.2], .16, .24); }
    s.paint(0x9b8f7d); for (const e of [-1, 1]) s.push().move(0, e * (w / 2 - .15)).box(L, .28, .3, deck).pop(); s.pop().pop(); };
  leg(4, 76, 100, 78, 11); leg(100, 84, 94, -8, 13);
  // the red shed and a small white one
  s.push().move(66, 78.5, deck).paint(0xa83a2b, MAT.windows).box(24, 7.4, 4.2).paint(0x4d5054).push().turn(PI / 2).gable(7.4, 24, 2.6, 4.2, .4).pop().paint(0xf3efe4).push().move(-5, -3.75).box(3, .12, 3).pop().push().move(6, -3.75).box(1.6, .12, 1.3, 1.4).pop().pop(); s.push().move(95.5, 24, deck).turn(-.06).paint(0xf2efe6, MAT.windows).box(6.4, 11, 3.4).paint(0x57605c).gable(6.4, 11, 2.2, 3.4, .35).pop();
  // a ladder down to the boats
  s.paint(0x8b8f90); for (const k of [-.25, .25]) s.bar([91 + 0, 50 + k, deck + .8], [91, 50 + k, -5], .07); for (let i = 0; i < 26; i++) s.bar([91, 49.75, deck - .4 * i], [91, 50.25, deck - .4 * i], .05);
  // stacks of lobster traps and their floats
  const trap = (x, y, z, a) => { s.push().move(x, y, z).turn(a).paint([0x3f8f5a, 0xd8b23c, 0x3a6fa8][floor(r() * 3)], MAT.cloth).box(1.2, .55, .36).pop(); }; for (let i = 0; i < 26; i++) trap(82 + (i % 5) * 1.32, 75.4 + floor(i / 5) % 2 * .7, deck + floor(i / 10) * .38, (r() - .5) * .08); const gz = (x, y) => g(x, y); for (let i = 0; i < 9; i++) { const x = -8.4 + (i % 3) * .1 - floor(i / 3) * .05, y = 8 + (i % 3) * .75; trap(x, y, gz(x, y) + floor(i / 3) * .37, 1.5 + (r() - .5) * .14); } [[-7.2, 7.2, 0xe2542e], [-7, 7.7, 0xf2f0e8], [-7.4, 6.6, 0x2f7fc0]].forEach(([x, y, c]) => s.push().move(x, y, gz(x, y) + .12).pitch(.3).paint(c).lathe([[.02, -.2], [.10, -.12], [.10, .14], [.02, .24]], 8).pop());
  // lobster boats: they ride up and down with the sea, 6 meters twice a day
  [[78, 52, 184, 0x2f6d56], [70, 27, 200, 0xb33a2c], [52, 50, 170, 0x2d4f7c], [126, 40, 190, 0x37474f], [140, -30, 175, 0x8f2f2a]].forEach(([x, y, f, c]) => { s.push().move(x, y, 0).face(f); lobsterBoat(s, c); s.pop(); });
  boulders(s, land, 520, 31, [0x5f6163, 0x6f706e, 0x4d5052, 0x7b7a76], 1.15, 26, 6); const w = seeded(77); for (let i = 0; i < 700; i++) { const a = w() * 6.28, d = 3 + 40 * w() * w(), x = d * cos(a), y = d * sin(a), z = g(x, y); if (z > land.top + .2) continue; const k = .07 + .16 * w() * w(); s.push().move(x, y, z).turn(w() * 6).scale(1.3, 1, 1).paint([0x74746f, 0x5d6063, 0x8a857b, 0x4d5154][floor(w() * 4)], MAT.rock).lump(k, i, 1, .55, .1).pop(); }
}
function lobsterBoat(s, c) { const k = MAT.floats; hull(s, 10.8, 3.5, 1.25, c, 0xf4f3ee, k, .8); s.paint(0xe9e7e0, k).box(3, 9, .06, .95); s.push().move(0, 1.2).paint(0xf6f5f0, k).box(2.3, 2.6, 1.9, 1).paint(0x26343c, k).box(2.34, 2.2, .7, 1.85).paint(0xf6f5f0, k).box(2.7, 3.6, .12, 2.9).push().move(0, 2.3).box(2.2, 2.4, .7, 1.1).pop().paint(0xc7cacc, k).tube(.05, .04, 2.6, 3, 5).bar([-.8, 0, 4.6], [.8, 0, 4.6], .07).pop(); s.paint(0xd9702e, k).push().move(.9, -2.2).box(.6, .9, .5, 1).pop().paint(0x3a6fa8, k).push().move(-.7, -2.8).box(1.1, .6, .4, 1).pop(); }

// ---------- Galveston: the Pleasure Pier ----------
function galveston(s, g, land) {
  const [x, y] = local('galveston', 29.28745, -94.79050), top = 7.6, r = seeded(9), conc = 0xb8b2a6; s.push().move(x, y, 0).face(160);
  const slab = (y0, y1, w) => { const L = y1 - y0; s.push().move(0, (y0 + y1) / 2).paint(conc).box(w, L, .9, top - .9).paint(0xa8906c).box(w - 1, L, .06, top); s.paint(0xf2f0ea); for (const k of [-1, 1]) { s.push().move(k * (w / 2 - .2), 0).box(.12, L, .12, top + 1.05).pop(); for (let i = 0; i <= L / 3; i++) s.push().move(k * (w / 2 - .2), -L / 2 + i * 3).box(.1, .1, 1.05, top).pop(); } for (let i = 0; i <= L / 9; i++) for (let j = 0; j <= 3; j++) s.paint(0x9c968b, MAT.pile).push().move(-w / 2 + 1.2 + j * (w - 2.4) / 3, -L / 2 + .8 + i * (L - 1.6) / floor(L / 9)).lathe([[.42, -9], [.42, top - .8]], 8).pop(); s.pop(); }; slab(-14, 230, 26); slab(230, 345, 58);
  // entrance hall and booths in bright colors
  s.push().move(0, 14, top).paint(0xf3efe2, MAT.windows).box(24, 22, 8).paint(0x2f8fb8).push().gable(24, 22, 5, 8, .8).pop(); for (const k of [-1, 1]) s.push().move(k * 11, -11).paint(0xe04f3a).box(4.5, 4.5, 13).paint(0xf2c230).lathe([[3.6, 13], [0, 19]], 4, true, PI / 4, PI / 4 + 2 * PI).pop(); s.pop(); const cs = [0xe04f3a, 0xf2c230, 0x2f8fb8, 0x3fa868, 0xe9833a, 0xc65aa6]; for (let i = 0; i < 16; i++) { const k = i % 2 ? 1 : -1; s.push().move(k * 9, 44 + floor(i / 2) * 22 + r() * 5, top).paint(0xf6f0e0, MAT.windows).box(5, 7, 3.2).paint(cs[i % 6], MAT.cloth).hip(6.4, 8.4, 2, 3.2).pop(); s.paint(0xfff0c0, MAT.lamp).push().move(k * 12.4, 52 + floor(i / 2) * 22, top).lathe([[.05, 4.4], [.28, 4.6], [.28, 5], [0, 5.2]], 6, true).paint(0x39424a).tube(.07, .06, 4.5, 0, 5).pop(); }
  // the big wheel, 30 m tall, standing across the pier
  s.push().move(0, 262, top + 17.5).turn(.62); { const R = 14.4, n = 20, wheel = (k) => { for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, p = (q, w) => [w * cos(q), k, w * sin(q)]; s.paint(0xf4f4f2).bar(p(a, R), p(b, R), .28).bar(p(a, R * .62), p(b, R * .62), .14); s.bar([0, k * .7, 0], p(a, R), .13); s.paint([0xff5a48, 0xffd23c, 0x48c8ff, 0x7bff8a][i % 4], MAT.lamp).push().move(...p(a, R)).box(.42, .3, .42, -.2).pop().push().move(...p((a + b) / 2, R * .82)).box(.24, .24, .24, -.1).pop(); } }; wheel(-1.3); wheel(1.3); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; s.push().move(R * cos(a), 0, R * sin(a) - 2.1).paint(cs[i % 6], MAT.cloth).box(1.5, 1.6, 1.3).paint(0xf6f2e6).hip(1.8, 1.9, .5, 1.75).pop(); } s.paint(0xf4f4f2); for (const k of [-2.4, 2.4]) s.bar([0, k, 0], [-7.5, k * 1.5, -17.4], .5).bar([0, k, 0], [7.5, k * 1.5, -17.4], .5); s.paint(0xe04f3a).bar([0, -2.6, 0], [0, 2.6, 0], 1.1); } s.pop();
  // the roller coaster: a loop of steel track that climbs 30 m straight up
  { const T = (u) => { const a = u * 2 * PI, h = 3 + 27 * Math.pow(max(0, cos(a - .5)), 6) + 9 * Math.pow(max(0, cos(a - 2.6)), 4) + 6 * Math.pow(max(0, cos(a - 4.4)), 4); return [21 * sin(a), 303 + 30 * cos(a * 1) + 5 * sin(2 * a), top + h]; }; const n = 72; let p = T(0), q; for (let i = 1; i <= n; i++) { const c = T(i / n); s.paint(0xe9862c).bar([p[0], p[1], p[2]], [c[0], c[1], c[2]], .9, .35); if (i % 4 === 0) s.paint(0x3a8fb0).bar([c[0], c[1], top], [c[0], c[1], c[2] - .2], .42); if (i % 6 === 0 && c[2] - top > 12) s.bar([c[0] + (c[0] > 0 ? -5 : 5), c[1] - 4, top], [c[0], c[1], c[2] - .2], .34); p = c; } }
  // the swing tower, 60 m
  s.push().move(-20, 246, top).paint(0xf4f4f2).lathe([[.9, 0], [.7, 60]], 8, true).paint(0xe04f3a).lathe([[1, 60], [0, 64]], 8, true).paint(0xffd23c, MAT.lamp).lathe([[3.4, 38], [3.4, 38.6], [0, 39.4]], 12); s.paint(0x39424a); for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; s.bar([3.3 * cos(a), 3.3 * sin(a), 38], [4.4 * cos(a), 4.4 * sin(a), 32], .05).paint(cs[i % 6]).push().move(4.4 * cos(a), 4.4 * sin(a), 31.4).box(.8, .8, .7).pop().paint(0x39424a); } s.pop(); s.pop();
  // beach umbrellas and the lifeguard's tower
  const U = (x, y, c, d) => { const z = g(x, y); s.push().move(x, y, z).pitch(.12).paint(0xe6e2d8).tube(.03, .03, 2.1, 0, 5); for (let i = 0; i < 8; i++) { const a = i * PI / 4, b = a + PI / 4; s.paint(i % 2 ? c : d, MAT.cloth).both([1.15 * cos(a), 1.15 * sin(a), 1.75], [1.15 * cos(b), 1.15 * sin(b), 1.75], [0, 0, 2.2]); } s.pop(); s.paint(d, MAT.cloth).push().move(x + .9, y - .3, z + .03).turn(.6).box(.7, 1.8, .03).pop(); };
  const sea = land.sea * DEG, along = [cos(sea), -sin(sea)], down = [sin(sea), cos(sea)], P = (a, d) => [along[0] * a + down[0] * d, along[1] * a + down[1] * d]; [[15, -1, 0x2f7fc0], [21, -6, 0xe04f3a], [29, 0, 0xf2c230], [37, -5, 0x2f7fc0], [48, -1, 0x3fa868], [62, -4, 0xe9833a], [-14, -4, 0xe9833a], [-24, -2, 0x2f7fc0], [-33, -6, 0xe04f3a]].forEach(([a, d, c]) => U(...P(a, d), c, 0xf6f1e4));
  { const [a, b] = P(74, -4), z = g(a, b); s.push().move(a, b, z).face(land.sea).paint(0xe9e3d2); for (const i of [-1, 1]) for (const j of [-1, 1]) s.bar([i * 1.2, j * 1.2, -.3], [i * .9, j * .9, 2.2], .16); s.paint(0x2f8fb8).box(2.5, 2.5, .15, 2.1).paint(0xf2c230).box(1.9, 1.7, 1.9, 2.2).paint(0x2f8fb8).gable(2.1, 2, .8, 4.1, .3).paint(0xe04f3a, MAT.cloth).push().move(1.2, 1, 4).both([0, 0, .9], [.9, 0, .7], [0, 0, .4]).pop().paint(0xe9e3d2).bar([0, 1.2, 2.2], [0, 3, 0], .9, .08).pop(); }
}

// ---------- Tahiti: the white lighthouse of Point Venus, a canoe, thatched shelters ----------
function tahiti(s, g, land) {
  const [x, y] = local('tahiti', -17.49553, -149.4943), z = g(x, y); s.push().move(x, y, z).turn(.15).paint(0xf6f5ef).box(9.4, 9.4, 4.4, -1).box(7.4, 7.4, 8, 3.4).box(6.2, 6.2, 8, 11.4).box(5.1, 5.1, 6.4, 19.4); s.paint(0xdfddd3).box(8, 8, .5, 11).box(6.8, 6.8, .5, 19).box(6.4, 6.4, .5, 25.6); for (let k = 0; k < 4; k++) { s.push().turn(k * PI / 2).paint(0x46505a); for (const [h, d] of [[6, 3.72], [13.8, 3.12], [21.4, 2.57]]) s.push().move(0, -d).box(.9, .1, 2.1, h).pop(); s.pop(); } s.paint(0xf6f5ef).lathe([[1.9, 26], [1.9, 27.4]], 12).paint(0xfff0c0, MAT.lamp).lathe([[1.6, 27.4], [1.6, 29.8]], 12).paint(0xb23a2f).lathe([[2.1, 29.8], [1.4, 31], [0, 31.8]], 12).pop();
  const sea = land.sea * DEG, along = [cos(sea), -sin(sea)], down = [sin(sea), cos(sea)], P = (a, d) => [along[0] * a + down[0] * d, along[1] * a + down[1] * d];
  { const [a, b] = P(11, -3.6), h = g(a, b); s.push().move(a, b, h + .12).face(land.sea - 62); hull(s, 7.6, .62, .5, 0xb5452c, 0xf0c24a); s.paint(0xd9b98a).push().move(-1.9, 0, .06).bar([0, -2.2, .12], [0, 2.2, .16], .2).pop(); s.paint(0x9b7746).bar([.28, -1.1, .52], [-1.9, -1.1, .2], .07).bar([.28, 1.1, .52], [-1.9, 1.1, .2], .07).pop(); }
  for (const [a, d, r] of [[30, -14, 2.5], [44, -15, 2.2], [-24, -14, 2.4]]) { const [u, v] = P(a, d), h = g(u, v); s.push().move(u, v, h).paint(0x8a6a48, MAT.bark); for (let i = 0; i < 6; i++) s.push().turn(i * PI / 3).move(r * .8, 0).tube(.08, .07, 2.3, -.2, 5).pop(); s.paint(0xa88a5a, MAT.leaf).lathe([[r * 1.25, 1.9], [r * .75, 2.9], [0, 4.2]], 14).paint(0x5f4c34).lathe([[r * 1.24, 1.88], [0, 2.6]].reverse(), 14).pop(); }
  boulders(s, land, 60, 41, [0x3a3634, 0x4a4542, 0x2e2b2a], .8, 7, 8);
}

// ---------- the row of posts that measures the sea: rings 1 m apart, the bottom one level with the lowest water ----------
export function posts(id, land) {
  const s = new Solid(6000), p = PLACES[id], a = land.sea * DEG, dir = [sin(a), cos(a)], w = sin((p.face - land.sea) * PI / 180) < 0 ? -1 : 1, side = [w * cos(a), -w * sin(a)], n = 7, first = 1.6, gap = max((p.hi - p.lo + .7) / p.slope / (n - 1.4), 2.4); for (let i = 0; i < n; i++) { const d = first + i * min(gap, 9), x = dir[0] * d + side[0] * 5.5, y = dir[1] * d + side[1] * 5.5; s.push().move(x, y, 0).paint(0x7d6a52, MAT.post).lathe([[.15, land.height(x, y) - .6], [.145, p.hi + .75], [0, p.hi + .78]], 14).pop(); } return s.done();
}

// ---------- trees: each kind is one shape near by and a plainer one far away, 1 m tall, copied to every tree ----------
export function trees(kind) {
  const near = new Solid(8000), far = new Solid(2000);
  if (kind === 3) {      // a coconut palm
    const top = [.10, 0, .86], P = (t) => [.10 * t * t, 0, .86 * t]; const trunk = (s, n, m) => { s.paint(0x9a8468, MAT.bark); for (let i = 0; i < n; i++) { const a = P(i / n), b = P((i + 1) / n), r0 = .022 - .010 * i / n, r1 = .022 - .010 * (i + 1) / n, base = []; for (let j = 0; j <= m; j++) { const t = j / m * 2 * PI; base.push([s.at(a[0] + r0 * cos(t), r0 * sin(t), a[2], cos(t), sin(t), 0), s.at(b[0] + r1 * cos(t), r1 * sin(t), b[2], cos(t), sin(t), 0)]); } for (let j = 0; j < m; j++) s.ix.push(base[j][0], base[j + 1][0], base[j + 1][1], base[j][0], base[j + 1][1], base[j][1]); } };
    const crown = (s, n, m, w) => { const r = seeded(4); for (let i = 0; i < n; i++) { const a = i * 2.39996, up = .62 - 1.05 * i / n, L = .33 + .07 * r(), c = cos(a), q = sin(a), pt = (t) => { const e = up - 1.55 * t * t * .9, x = L * t * (.95 - .22 * t), z = L * (up * t * .9 - .62 * t * t); return [top[0] + c * x, top[1] + q * x, top[2] + z, e]; }; for (let k = 0; k < m; k++) { const A = pt(k / m), B = pt((k + 1) / m), wd = (t) => w * Math.pow(sin(PI * min(.08 + t * .95, 1)), .6), W0 = wd(k / m), W1 = wd((k + 1) / m), drop = .55; for (const e of [-1, 1]) { const a1 = [A[0] - q * W0 * e, A[1] + c * W0 * e, A[2] - W0 * drop], b1 = [B[0] - q * W1 * e, B[1] + c * W1 * e, B[2] - W1 * drop]; s.paint(k > m * .7 ? 0x8fa03f : [0x4f7a2c, 0x5d8a33, 0x6c9440][i % 3], MAT.leaf); e > 0 ? s.poly(A.slice(0, 3), B.slice(0, 3), b1, a1) : s.poly(A.slice(0, 3), a1, b1, B.slice(0, 3)); } } } };
    trunk(near, 8, 7); crown(near, 20, 7, .052); near.paint(0x7a5a30); for (let i = 0; i < 6; i++) near.push().move(top[0] + .022 * cos(i), top[1] + .022 * sin(i * 1.7), top[2] - .02).lump(.014, i, 0, 1, 0).pop(); trunk(far, 2, 4); crown(far, 10, 3, .062);
  } else if (kind === 2) {      // a spruce
    for (const [s, n, m] of [[near, 11, 11], [far, 4, 6]]) { s.paint(0x5a4a3a, MAT.bark).lathe([[.016, 0], [.010, .5]], 5); const r = seeded(6); for (let i = 0; i < n; i++) { const t = i / n, z = .10 + .84 * t, R = .185 * Math.pow(1 - t, .85) + .012, h = 1.0 / n * 1.9; s.paint([0x2e4a30, 0x355437, 0x28432c][i % 3], MAT.leaf); const a0 = r() * 6; for (let j = 0; j < m; j++) { const a = a0 + j / m * 2 * PI, b = a0 + (j + 1) / m * 2 * PI, k = .72 + .5 * r(), mid = (a + b) / 2; s.poly([R * .55 * cos(a), R * .55 * sin(a), z], [R * k * cos(mid), R * k * sin(mid), z - .035], [0, 0, z + h]).poly([R * k * cos(mid), R * k * sin(mid), z - .035], [R * .55 * cos(b), R * .55 * sin(b), z], [0, 0, z + h]); } } }
  } else {      // a broad tree: a fig or an oak
    for (const [s, sub, n] of [[near, 2, 7], [far, 1, 3]]) { s.paint(0x6b5a48, MAT.bark).lathe([[.045, 0], [.030, .12], [.026, .42]], 7); if (sub > 1) for (let i = 0; i < 4; i++) s.bar([0, 0, .28], [.2 * cos(i * 1.6), .2 * sin(i * 1.6), .55], .025); const r = seeded(3); for (let i = 0; i < n; i++) { const a = i * 2.4, d = i ? .23 : 0; s.paint([0x3f5a2c, 0x4a6732, 0x365026][i % 3], MAT.leaf).push().move(d * cos(a), d * sin(a), i ? .56 + .10 * r() : .72).lump(i ? .21 + .05 * r() : .27, i + 2, sub, .80, .45).pop(); } }
  }
  return { near: near.done(), far: far.done() };
}
