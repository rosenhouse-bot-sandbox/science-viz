# Shapes of the lid, as signed distances in millimeters, and the meshes made from them.
#   python3 tests/bottle/bake/lid.py [out]      needs numpy, scikit-image and fast-simplification; about a minute
# Laid out after the drawings in US 11,136,170 B2 (container top 24, closure 26, button 28, loop 30, springs 34 and 36, gasket 38), at the
# sizes in js/bottle/model.js. x is the front (the button), y is up from the inside of the bottom, z is to the side. Every part is the same on
# both sides of z = 0, so only the half z < 0 is meshed, with a flat face where it is cut.
import json, struct, sys, zlib
import numpy as np
C, RIM, HINGE, NECK = 230.0, 250.0, (-17.0, 246.0), 29.6
mx, mn, hyp = np.maximum, np.minimum, np.hypot
def smin(a, b, k): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def curve(x, pts):      # a smooth line through points
    from scipy.interpolate import PchipInterpolator
    p = np.array(pts, float); return PchipInterpolator(p[:, 0], p[:, 1])(np.clip(x, p[0, 0], p[-1, 0]))
def slab(v, a, b): return np.abs(v - (a + b) / 2) - (b - a) / 2
def rod(x, y, z, cx, cy, r, z0, z1): return mx(hyp(x - cx, y - cy) - r, slab(np.abs(z), z0, z1))      # along z, on both sides
def post(x, y, z, cx, r, y0, y1): return mx(hyp(x - cx, z) - r, slab(y, y0, y1))
R = lambda y: curve(y, [(204, 39.6), (214, 39.6), (222, 39.3), (230, 38.6), (238, 37.3), (246, 35.3), (252, 33.2), (260, 29.5), (270, 22)])
H = lambda x: curve(x, [(-42, 226), (-36, 236), (-30, 246), (-24, 252.5), (-17, 254.5), (-9, 252.5), (0, 247), (10, 240), (16, 236), (20, 232.9), (24, 229.8), (30, 225.5), (36, 222.2), (42, 220.6)])      # the top edge of the dome, seen from the side
neck = lambda x, y, z: (lambda r: (lambda qx, qy: np.sqrt(mx(qx, 0) ** 2 + mx(qy, 0) ** 2) + mn(mx(qx, qy), 0) - 7)(r - (NECK - 7), np.abs(y - 190) - (40 - 7)))(hyp(x, z))
hole = lambda x, z: mx(hyp(x - 8, z) - 12, x - 15.5)
slot = lambda x, z: hyp(mx(np.abs(x - 20) - 0.45, 0), mx(np.abs(z) - 6.2, 0)) - 1.8
plan = lambda x, z: mx(np.where(x > 14.7, hyp(x - 14.7, z), np.abs(z)) - 22.5, -27 - x)      # the cover from above
bay = lambda x, y, z, g=0.0: mx(mx(np.abs(z) - 10 - g, 29 - x), slab(y, 214.6 - g, 229 + 40))      # the button's place in the front of the dome

def dome(x, y, z):
    r = hyp(x, z); shell = mx(mx(r - R(y), R(y) - 2.4 - r), mx(214.0 - y, y - H(x)))
    horn = mx(mx(hyp(x - HINGE[0], y - HINGE[1]) - 6.5, 26.9 - np.abs(z)), r - R(y))
    near = hyp(x - HINGE[0], y - HINGE[1]); shell = mx(shell, -mx(near - 9.8, np.abs(z) - 26.8)); shell = mx(shell, -mx(near - 14, np.abs(z) - 23.3)); shell = mx(shell, -mx(mx(np.abs(z) - 23.4, x + 12), 234.4 - y))      # room for the loop and the cover to turn
    d = mx(mn(shell, horn), -bay(x, y, z, 0.6)); return mx(d, -rod(x, y, z, *HINGE, 2.5, 20, 29.4))
def white(wide):
    def f(x, y, z):
        r = hyp(x, z); n = neck(x, y, z); liner = mx(mx(-n, n - 1.8), 213.2 - y)
        ring = mx(mx(r - 39.6, 33.0 - r), slab(y, 204.2, 213.9)); web = mx(mx(r - 38.5, NECK + 0.2 - r), slab(y, 212.9, 213.9))
        low = mn(232.8, H(x) - 0.2); edge = plan(x, z) + 3.0; top = np.where((edge > 0) & (x > 0), low, 232.8); deck = mx(slab(y, top - 1.8, top), 0 * x - 1e3)      # the floor round the spout, one step down under the cover's edge
        deck = mn(deck, mx(mx(slab(edge, -1.4, 0), 10 - x), mx(low - 1.8 - y, y - 232.8))); deck = mx(deck, mx(r - (R(y) - 2.5), -bay(x, y, z, 0.7)))
        s = slot(x, z) - 2.0
        up = smin(s, hole(x, z) - 2.0, 2.5) if wide else smin(s, hyp(x - 6, z) - 3.4, 1.5)
        if not wide: up = mn(up, mx(np.abs(z) - 1.0, slab(x, 6, 19)))
        spout = mx(up, slab(y, 230.6, RIM)); boss = mx(hyp(x - 20, z) - 6.0, slab(y, 223.5, 232)); d = mn(mn(mn(liner, ring), mn(web, deck)), mn(spout, boss))
        t = np.clip((y - 234) / 7, 0, 1); bore = (1 - t) * (hyp(x - 20, z) - 3.6) + t * slot(x, z); d = mx(d, -mx(bore, 231 - y)); d = mx(d, -post(x, y, z, 20, 4.55, 200, 232.5))
        return mx(d, -mx(hole(x, z), 215 - y)) if wide else mx(d, -post(x, y, z, 6, 1.5, 215, 260))
    return f
T = lambda x, z: curve(x, [(-30, 246.5), (-27, 249), (-22, 253), (-14, 257.5), (-4, 261.4), (8, 264), (20, 265), (30, 264.4), (40, 262)]) - 2.6 * (z / 22) ** 2
E = lambda x: curve(x, [(-30, 244), (-10, 244), (-4, 248.5), (0, 247.8), (10, 240.8), (20, 234.8), (28, 231.4), (34, 230), (42, 230)])
def cover(x, y, z):
    p, t = plan(x, z), (y - T(x, z)) * 0.93; out = smax(p, t, 5); inn = smax(p + 1.9, t + 1.9, 4); shell = mx(mx(out, -inn), E(x) - y)
    seat = mx(mx(gplan(True)(x, z) - 1.0, -(gplan(True)(x, z) + 1.2)), mx(253.6 - y, t)); bar = mx(hyp(x - HINGE[0], y - HINGE[1]) - 4.6, np.abs(z) - 13.5); arm = mx(mx(slab(x, -20, -13), np.abs(z) - 13.5), mx(246 - y, t + 0.5))
    pin = rod(x, y, z, *HINGE, 2.2, 13, 29); ear = mx(mx(hyp(x - HINGE[0], y - HINGE[1]) - 4.6, slab(np.abs(z), 21.2, 22.5)), 0 * x - 1e3)
    hook = mx(mx(slab(x, 33.25, 36.2), slab(y, 230.0, 233.6)), np.abs(z) - 5.5); hook = mx(hook, (33.25 - x) * 0.6 + (231.2 - y) * 0.8)
    bump = np.sqrt((x - 6) ** 2 + (y - 252) ** 2 + (np.abs(z) - 22.0) ** 2) - 1.5
    return mn(mn(mn(shell, seat), mn(bar, arm)), mn(mn(pin, ear), mn(hook, bump)))
gplan = lambda wide: (lambda x, z: smin(slot(x, z) - 3.0, hole(x, z) - 3.0, 4)) if wide else (lambda x, z: smin(slot(x, z) - 3.0, hyp(x - 6, z) - 5.0, 9))
def gasket(wide):
    def f(x, y, z):
        plate = mx(smin(slot(x, z) - 4.0, hole(x, z) - 4.0, 4), slab(y, 252.2, 253.8)); s = slot(x, z); a = mn(mx(s - 1.5, slab(y, RIM, 252.4)), mx(s + 0.35, slab(y, 248.8, 251)))
        b = mn(mx(hole(x, z) - 1.0, slab(y, RIM, 252.4)), mx(hole(x, z) + 0.4, slab(y, 248.6, 251))) if wide else mx(hyp(x - 6, z) - 2.6, slab(y, RIM, 252.4))
        return mn(plate, mn(a, b))
    return f
def button(x, y, z):
    r = hyp(x, z); plate = mx(mx(mx(r - (R(y) + 0.5 - 1.6 * np.clip((y - 220) / 8, 0, 1)), (R(y) - 2.6) - r), 20 - x), mx(np.abs(z) - 9.8, slab(y, 214.9, 228.6)))
    arm = mx(mx(slab(x, 32.0, 37.6), slab(y, 226.2, 228.6)), np.abs(z) - 8.5); up = mx(mx(slab(x, 32.0, 33.0), slab(y, 226.4, 237)), np.abs(z) - 5.5)
    nose = mx(mx(slab(x, 32.0, 34.5), slab(y, 233.9, 237)), np.abs(z) - 5.5); nose = mx(nose, (x - 34.5) * 0.6 + (y - 235.4) * 0.8); peg = mx(hyp(y - 221.4, z) - 2.4, slab(x, 35, 38))
    return mn(mn(plate, arm), mn(mn(up, nose), peg))
def loop(x, y, z):
    p = np.where(x > 14.7, hyp(x - 14.7, z), np.abs(z)) - 22.5; g = np.interp(np.clip(x, -30, 45), [-30, 8, 30, 45], [2.25, 2.25, 3.6, 3.6]); w = np.interp(np.clip(x, -30, 45), [-30, 8, 34, 45], [1.6, 1.6, 1.5, 1.7])
    band = np.abs(p - g) - w; c = curve(x, [(-24, 246), (-17, 246.5), (-6, 252), (4, 249.5), (14, 242.5), (24, 234.5), (33, 228.4), (42, 226.4)]); h = curve(x, [(-24, 3), (-17, 4.5), (-6, 4), (10, 4), (28, 4.6), (42, 5.4)])
    d = smax(band, (np.abs(y - c) - h) * 0.85, 1.2); d = mx(d, -22 - x); return mx(mn(d, mx(band, hyp(x - HINGE[0], y - HINGE[1]) - 5)), -rod(x, y, z, *HINGE, 2.4, 0, 40))
washer = lambda x, y, z: mx(slab(hyp(x, z), 29.8, 32.9), slab(y, 212.0, 212.9))
flap = lambda x, y, z: mn(post(x, y, z, 6, 4.0, 228.9, 229.8), mx(hyp(x - 6, z) - 0.5, slab(y, 229, 233)))
BOX = {'dome': (-40.5, 40.5, 213, 256, 40.5), 'cover': (-29, 38.5, 229, 266, 30), 'button': (31, 41, 214, 238, 10.5), 'loop': (-24, 44, 219, 258, 28.5), 'white': (-40.5, 40.5, 203.5, 251, 40.5), 'gasket': (-9, 28, 247.5, 255, 17), 'washer': (-34, 34, 211, 214, 34), 'flap': (1, 11, 228, 234, 5)}
PARTS = {'dome': dome, 'whiteWide': white(True), 'whiteStraw': white(False), 'cover': cover, 'gasketWide': gasket(True), 'gasketStraw': gasket(False), 'button': button, 'loop': loop, 'washer': washer, 'flap': flap}
FACES = {'dome': 8000, 'whiteWide': 15000, 'whiteStraw': 14000, 'cover': 14000, 'gasketWide': 2600, 'gasketStraw': 2200, 'button': 1800, 'loop': 4000, 'washer': 600, 'flap': 500}
STEP = {'dome': 0.35, 'cover': 0.3, 'whiteWide': 0.33, 'whiteStraw': 0.33, 'loop': 0.35, 'button': 0.25, 'gasketWide': 0.25, 'gasketStraw': 0.25, 'flap': 0.15, 'washer': 0.3}

def mesh(name):
    from skimage.measure import marching_cubes; import fast_simplification as fs
    f = PARTS[name]; b = BOX[next(k for k in BOX if name.startswith(k))]; h = STEP.get(name, 0.4); xs, ys, zs = np.arange(b[0], b[1], h), np.arange(b[2], b[3], h), np.arange(-b[4], h * 3, h); xs, ys = xs + 0.013, ys + 0.017
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing='ij'); d = mx(np.asarray(f(X, Y, Z), float), Z); v, t, _, _ = marching_cubes(d, 0, spacing=(h, h, h)); v = v + [xs[0], ys[0], zs[0]]
    v, t = fs.simplify(v.astype(np.float32), t.astype(np.int32), target_count=min(FACES[name], len(t) - 1), agg=8); v = v.astype(float)
    g = lambda p: mx(np.asarray(f(p[:, 0], p[:, 1], p[:, 2]), float), p[:, 2])
    def grad(p, e=0.05): return np.stack([(g(p + np.eye(3)[i] * e) - g(p - np.eye(3)[i] * e)) / (2 * e) for i in range(3)], 1)
    tri = v[t]; face = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); area = np.linalg.norm(face, axis=1); keep = area > 1e-7; t, tri, face = t[keep], tri[keep], face[keep] / area[keep, None]
    mid = tri.mean(1); s = np.sign((grad(mid) * face).sum(1)); 
    if np.median(s) < 0: t = t[:, ::-1]; tri = tri[:, ::-1]; face = -face
    # each corner's normal is the slope just inside its own triangle, so that an edge stays sharp
    pos, nor = tri.reshape(-1, 3), []; near = tri + 0.22 * (mid[:, None] - tri) ; q = near.reshape(-1, 3); q = q - (g(q)[:, None]) * grad(q); n = grad(q); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9; F = np.repeat(face, 3, 0); bad = (n * F).sum(1) < 0.55; n[bad] = F[bad]
    cap = np.repeat((np.abs(tri[:, :, 2]).max(1) < 0.12) & (face[:, 2] > 0.95), 3); n[cap] = [0, 0, 1]; pos = pos.copy(); pos[cap, 2] = 0
    # corners that meet at a point and face nearly the same way become one
    who = t.reshape(-1); order = np.argsort(who, kind='stable'); out_p, out_n, idx = [], [], np.zeros(len(who), int); a = 0
    while a < len(order):
        b = a
        while b < len(order) and who[order[b]] == who[order[a]]: b += 1
        groups = []
        for k in order[a:b]:
            for gr in groups:
                if gr[3] == cap[k] and np.dot(gr[0] / np.linalg.norm(gr[0]), n[k]) > 0.86: gr[0] = gr[0] + n[k]; gr[1].append(k); break
            else: groups.append([n[k].copy(), [k], pos[k], cap[k]])
        for m, ks, q, _ in groups: idx[ks] = len(out_p); out_p.append(q); out_n.append(m / np.linalg.norm(m))
        a = b
    idx = idx.reshape(-1, 3); c = cap.reshape(-1, 3)[:, 0]; return np.array(out_p), np.array(out_n), np.concatenate([idx[~c], idx[c]]), int((~c).sum())

def turned(f, th):      # the part turned about the hinge (front up)
    c, s = np.cos(-th), np.sin(-th)
    def g(x, y, z): a, b = x - HINGE[0], y - HINGE[1]; return f(HINGE[0] + a * c - b * s, HINGE[1] + a * s + b * c, z)
    return g
def pressed(th, about=(38.4, 215.2)):
    c, s = np.cos(-th), np.sin(-th)
    def g(x, y, z): a, b = x - about[0], y - about[1]; return button(about[0] + a * c - b * s, about[1] + a * s + b * c, z)
    return g
def overlaps():      # how deep any two parts reach into each other, in every place they take
    h = 0.5; X, Y, Z = np.meshgrid(np.arange(-60, 46, h), np.arange(203, 318, h), np.arange(-41, 0.1, h), indexing='ij'); still = {k: np.asarray(PARTS[k](X, Y, Z), float) for k in ['dome', 'whiteWide', 'whiteStraw']}; out = []
    def say(what, a, b, lim=0.35):
        d = mx(a, b); i = np.unravel_index(np.argmin(d), d.shape); 
        if d[i] < -lim: out.append(f'{what}: {-d[i]:.2f} mm at ({X[i]:.1f}, {Y[i]:.1f}, {Z[i]:.1f})')
    say('dome and white', still['dome'], still['whiteWide']); rest, down = button(X, Y, Z), pressed(np.radians(4.2))(X, Y, Z); lup = [(a, turned(loop, np.radians(a))(X, Y, Z)) for a in (0, 6, 20, 50, 80, 111)]
    for n, b in (('button', rest), ('button pressed', down)):
        for k in still: say(f'{n} and {k}', b, still[k])
    for a, l in lup:
        for k in still: say(f'loop at {a} and {k}', l, still[k])
        say(f'loop at {a} and cover', l, cover(X, Y, Z))
    say('locked loop and button', lup[0][1], rest)
    for a in (0, 2, 5, 10, 20, 35, 50, 65, 80, 95, 110):
        c = turned(cover, np.radians(a))(X, Y, Z); g = turned(gasket(True), np.radians(a))(X, Y, Z)
        for k in still: say(f'cover at {a} and {k}', c, still[k]); say(f'gasket at {a} and {k}', g, still[k], 0.6) if k == 'whiteWide' else None
        say(f'cover at {a} and pressed button', c, down); say(f'cover at {a} and raised loop', c, lup[-1][1])
        if a == 0: say('cover and resting button', c, rest); say('cover and gasket', c, g)
    held = mx(turned(cover, np.radians(1.5))(X, Y, Z), rest).min(); return out, held
if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'check':
        o, held = overlaps(); print('\n'.join(o) or 'no part enters another'); print(f'the hook holds the cover: at 1.5 degrees they would overlap by {-held:.2f} mm'); sys.exit()
    head, parts = {'parts': []}, []
    for name in PARTS:
        p, n, t, solid = mesh(name); parts += [np.round(p * 100 - [0, 21000, 0]).astype('<i2').T.tobytes(), np.round(n * 127).astype('i1').T.tobytes(), t.astype('<u2').T.tobytes()]; head['parts'].append({'name': name, 'v': len(p), 't': len(t), 'open': solid}); print(name, len(p), len(t), solid, flush=True)
    h = json.dumps(head).encode(); raw = struct.pack('<I', len(h)) + h + b''.join(parts); z = zlib.compress(raw, 9); out = sys.argv[1] if len(sys.argv) > 1 else 'bottle/data/lid.bin'; open(out, 'wb').write(z); print(out, len(z))
