// Reads one beach's land from sky/data/<place>.bin (made by tests/sky/bake/land.py): the ground's height on three nested
// squares, the line of the wall behind the sand, and where the houses and trees stand.
export async function unpack(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate')), a = new Uint8Array(await new Response(s).arrayBuffer());
  const n = new DataView(a.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(a.subarray(4, 4 + n))); let at = 4 + n;
  const grids = head.n.map((w, k) => { const lo = a.subarray(at, at + w * w), hi = a.subarray(at + w * w, at + 2 * w * w), h = new Float32Array(w * w); at += 2 * w * w;
    for (let r = 0, first = 0; r < w; r++) { let v = 0; for (let c = 0; c < w; c++) { const i = r * w + c, q = (lo[i] | hi[i] << 8) << 16 >> 16; if (!c) { first = r ? first + q : q; v = first; } else v += q; v = v << 16 >> 16; h[i] = v * head.unit[k]; } first = first << 16 >> 16; }
    return { h, w, step: head.step[k], half: w * head.step[k] / 2 }; });
  const list = (count, w) => { const o = new Int16Array(a.slice(at, at + count * w * 2).buffer); at += count * w * 2; return o; };
  const houses = list(head.houses, 8), trees = list(head.trees, 6);
  return { ...head, grids, houses, trees, height: (x, y) => height(grids, x, y) };
}
function one(g, x, y) { const c = Math.min(g.w - 1.001, Math.max(0, (x + g.half) / g.step - .5)), r = Math.min(g.w - 1.001, Math.max(0, (g.half - y) / g.step - .5)), i = c | 0, j = r | 0, u = c - i, v = r - j, k = j * g.w + i, h = g.h; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + g.w] * (1 - u) + h[k + g.w + 1] * u) * v; }
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Height of the ground in meters above the mean level of the sea, x east and y north of the person. Each finer square fades into the next.
export function height(g, x, y) {
  const m = Math.max(Math.abs(x), Math.abs(y)); if (m < 210) return one(g[0], x, y);
  if (m < 1700) { const b = one(g[1], x, y); return m < 250 ? one(g[0], x, y) + (b - one(g[0], x, y)) * ease(210, 250, m) : b; }
  const c = one(g[2], x, y); return m < 2010 ? one(g[1], x, y) + (c - one(g[1], x, y)) * ease(1700, 2010, m) : c * (1 - ease(22000, 25000, m)) - 30 * ease(23000, 25200, m);
}
// The ground as rings round the person, close together near by and far apart in the distance.
export function rings(land, nr, na, r0, r1) {
  const pos = new Float32Array((nr + 1) * na * 3 + 3), nor = new Float32Array(pos.length), ix = new Uint32Array(nr * na * 6 + na * 3), k = Math.log(r1 / r0) / nr; let q = 3, n = 0;
  const put = (p, x, y, e) => { const z = land.height(x, y); pos[p] = x; pos[p + 1] = y; pos[p + 2] = z; let a = land.height(x - e, y) - land.height(x + e, y), b = land.height(x, y - e) - land.height(x, y + e); const l = Math.hypot(a, b, 2 * e); nor[p] = a / l; nor[p + 1] = b / l; nor[p + 2] = 2 * e / l; };
  put(0, 0, 0, .5); for (let i = 0; i <= nr; i++) { const r = r0 * Math.exp(k * i); for (let j = 0; j < na; j++) { const a = (j + (i & 1) * .5) / na * 2 * Math.PI; put(q, r * Math.sin(a), r * Math.cos(a), Math.max(.6, r * .012)); q += 3; } }
  for (let j = 0; j < na; j++) ix.set([0, 1 + (j + 1) % na, 1 + j], (n++) * 3);
  for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const a = 1 + i * na + j, b = 1 + i * na + (j + 1) % na, c = a + na, d = b + na; if (i & 1) { ix.set([a, b, d, a, d, c], n * 3); } else ix.set([a, b, c, b, d, c], n * 3); n += 2; }
  return { pos, nor, ix };
}
