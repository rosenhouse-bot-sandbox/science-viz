# Colored shadows: makes shadows/data/body.bin, the person who stands at the wall.
#
# The body is the MakeHuman base mesh with an average adult shape (CC0 1.0). The clothes and the hair are made here, from the body.
#   python3 -m venv v && v/bin/pip install numpy scipy scikit-image fast-simplification pillow && pip download anny==0.6.2 --no-deps   (a zip that holds the MakeHuman data)
#   v/bin/python tests/shadows/bake/body.py <the unzipped folder>/anny/data/mpfb2 shadows/data/body.bin [pictures folder]
#
# The file: a line of JSON (its length first, 4 bytes), then the corners and the triangles. See js/shadows/body.js, which reads it.
import gzip, json, struct, sys
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure
import fast_simplification

SRC, OUT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(4)
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)

# ---- the base mesh and an average adult shape
V, F, FT, T, group = [], [], [], [], ''
for line in open(f'{SRC}/3dobjs/base.obj'):
    p = line.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': group = p[1]
    elif p[0] == 'f' and group == 'body':
        F.append([int(x.split('/')[0]) - 1 for x in p[1:5]]); FT.append([int(x.split('/')[1]) - 1 for x in p[1:5]])
V, F, FT, T = np.array(V), np.array(F), np.array(FT), np.array(T)
def target(name, k):
    for line in gzip.open(f'{SRC}/targets/{name}.target.gz', 'rt'):
        p = line.split()
        if len(p) == 4 and p[0][0] != '#': V[int(p[0])] += k * np.array([float(x) for x in p[1:]])
MALE = 0.8
for g, k in (('male', MALE), ('female', 1 - MALE)):
    for race in ('african', 'asian', 'caucasian'): target(f'macrodetails/{race}-{g}-young', k / 3)
    target(f'macrodetails/universal-{g}-young-averagemuscle-averageweight', k)
GROUPS = json.load(open(f'{SRC}/mesh_metadata/basemesh_vertex_groups.json'))
joint = lambda n: V[GROUPS['joint-' + n][0][0]:GROUPS['joint-' + n][0][1] + 1].mean(0)
V /= 10; V[:, 1] -= V[:13380, 1].min(); V[:, [0, 2]] *= -1      # meters, feet at 0, facing the wall (-z)
print('height', V[:13380, 1].max())
k = 1.72 / V[:13380, 1].max(); V *= k
V[:, 2] -= V[GROUPS['joint-head'][0][0]][2]; V[:, 0] -= V[GROUPS['joint-head'][0][0]:GROUPS['joint-head'][0][1] + 1, 0].mean()

# ---- the pose. Each bone turns round its own joint, and takes the ones after it along.
RIG = json.load(open(f'{SRC}/rigs/standard/rig.default.json')); WG = json.load(open(f'{SRC}/rigs/standard/weights.default.json'))['weights']
names = list(RIG); idx = {n: i for i, n in enumerate(names)}
W = np.zeros((len(V), len(names)))
for n, l in WG.items():
    if n in idx:
        for v, w in l: W[v, idx[n]] = w
W[:13380] /= np.maximum(W[:13380].sum(1, keepdims=True), 1e-9)
def rot(axis, deg): a = unit(np.array(axis, float)); t = np.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
def arc(a, b): a, b = unit(a), unit(b); c = np.cross(a, b); return rot(c, np.degrees(np.arctan2(np.linalg.norm(c), a @ b))) if np.linalg.norm(c) > 1e-9 else np.eye(3)
def frame(x, y): x = unit(x); y = unit(y - x * (x @ y)); return np.array([x, y, np.cross(x, y)]).T
def power(R, t):      # part of a turn
    a = np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1)))
    return np.eye(3) if a < 1e-6 else rot([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]], a * t)
J = {n: joint(n) for n in ('l-shoulder', 'l-elbow', 'l-hand', 'r-shoulder', 'r-elbow', 'r-hand', 'l-clavicle', 'neck', 'head', 'l-eye', 'r-eye', *[f'l-finger-{a}-{b}' for a in range(1, 6) for b in range(1, 5)], *[f'r-finger-{a}-{b}' for a in range(1, 6) for b in range(1, 5)])}
turn = {n: (np.eye(3), np.zeros(3)) for n in names}      # world turn and shift of each bone
def drive(bones, R, pivot, to=None):
    t = (pivot if to is None else to) - R @ pivot
    for b in bones: turn[b] = (R, t)
fingers = lambda s: [n for n in names if (n.startswith('finger') or n.startswith('metacarpal')) and n.endswith(s)]
# the left arm: the hand up in front, its back to the lamps, the fingers up and apart
S, E, H = J['l-shoulder'], J['l-elbow'], J['l-hand']
lift = rot([0, 0, 1], -10); pc = J['l-clavicle']; S1 = pc + lift @ (S - pc) + np.array([0, 0.006, -0.012])
drive(['clavicle.L', 'shoulder01.L'], lift, pc, pc + (S1 - (pc + lift @ (S - pc))))
WRIST = np.array([-0.300, 1.445, -0.375])
l1, l2 = np.linalg.norm(E - S), np.linalg.norm(H - E); d = WRIST - S1; D = np.linalg.norm(d); print('arm', l1, l2, 'reach', D)
a = np.arccos((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)); pole = np.array([-0.45, -1.0, 0.1]); u = unit(d); pole = unit(pole - u * (pole @ u)); E1 = S1 + l1 * (np.cos(a) * u + np.sin(a) * pole)
hinge0, hinge1 = np.cross(E - S, H - E), np.cross(E1 - S1, WRIST - E1); print('rest bend', np.degrees(np.arcsin(np.linalg.norm(hinge0) / l1 / l2)))
Ru = frame(E1 - S1, hinge1) @ frame(E - S, hinge0).T; Rl = frame(WRIST - E1, hinge1) @ frame(H - E, hinge0).T
base = arc(E - S, E1 - S1)      # most of the twist of the upper arm is taken up along it
drive(['upperarm01.L'], base @ power(base.T @ Ru, 0.5), S, S1); drive(['upperarm02.L'], Ru, S, S1)
f0, back0 = J['l-finger-3-1'] - H, None; side0 = J['l-finger-2-1'] - J['l-finger-5-1']; back0 = np.cross(f0, side0)
if back0 @ np.array([0, 1, 0]) < 0: back0 = -back0
Rh = frame(np.array([-0.13, 0.985, -0.10]), np.array([0.06, 0.09, 1.0])) @ frame(f0, back0).T
drive(['lowerarm01.L'], Rl @ power(Rl.T @ (lambda A: A)(Rl), 0) , E, E1)
axis = unit(WRIST - E1); rel = Rh @ Rl.T; # the part of the hand's turn that goes round the forearm
q = np.array([rel[2, 1] - rel[1, 2], rel[0, 2] - rel[2, 0], rel[1, 0] - rel[0, 1]]); w4 = np.sqrt(max(0, 1 + np.trace(rel))) / 2; tw = 2 * np.degrees(np.arctan2((q / (4 * w4)) @ axis, w4)); print('twist of the forearm', tw)
drive(['lowerarm01.L'], rot(axis, tw * 0.25) @ Rl, E, E1); drive(['lowerarm02.L'], rot(axis, tw * 0.75) @ Rl, E, E1)
drive(['wrist.L', *fingers('.L')], Rh, H, WRIST)
hand = lambda p: Rh @ (p - H) + WRIST
knuckles = []; spread = {1: 16, 2: 5, 3: 0, 4: -5, 5: -11}; back = Rh @ unit(back0)
for a in range(1, 6):
    chain = [f'finger{a}-{b}.L' for b in (1, 2, 3)]; P = [hand(J[f'l-finger-{a}-{b}']) for b in (1, 2, 3, 4)]; R = np.eye(3); at = P[0]
    for b in range(3):
        way = unit(P[b + 1] - P[b]); cur = R @ way
        flat = unit(cur - back * (cur @ back) * (0.75 if a > 1 else 0.3)); step = arc(cur, flat) if a > 1 or b else np.eye(3)
        if b == 0: step = rot(back, -spread[a]) @ step
        else: knuckles.append([round(float(x), 5) for x in at + back * 0.0085])
        R = step @ R; drive([chain[b]], R @ Rh, J[f'l-finger-{a}-{b + 1}'], at); at = at + R @ (P[b + 1] - P[b])
# the right arm hangs
S, E, H = J['r-shoulder'], J['r-elbow'], J['r-hand']
Ru = arc(E - S, np.array([0.20, -1, 0.02])); E1 = S + Ru @ (E - S); drive(['upperarm01.R'], power(Ru, 0.9), S); drive(['upperarm02.R'], Ru, S)
Rl = arc(Ru @ (H - E), np.array([0.05, -1, -0.28])) @ Ru; H1 = E1 + Rl @ (H - E); drive(['lowerarm01.R', 'lowerarm02.R'], Rl, E, E1); drive(['wrist.R', *fingers('.R')], Rl, H, H1)
drive(['clavicle.R', 'shoulder01.R'], rot([0, 0, 1], -5), J['r-shoulder'] * [0.2, 1, 1])
P = np.zeros((13380, 3))
for i, n in enumerate(names):
    w = W[:13380, i:i + 1]; R, t = turn[n]; P += w * (V[:13380] @ R.T + t)
print('hand', P[:, 2].min(), 'wrist', WRIST)

# ---- which moving part each corner goes with: 0 the body, 1 the head, 2 the upper arm, 3 the forearm, 4 the hand
part = np.zeros((13380, 5)); HEADS = [n for n in names if n == 'head' or RIG[n]['parent'] in ('head',)]
def under(n, tops):
    while n:
        if n in tops: return True
        n = RIG[n]['parent']
    return False
for i, n in enumerate(names):
    k = 1 if under(n, {'head', 'neck03'}) else 4 if under(n, {'wrist.L'}) else 3 if under(n, {'lowerarm01.L'}) else 2 if under(n, {'upperarm01.L'}) else 0
    if n == 'neck02': part[:, 1] += 0.5 * W[:13380, i]; part[:, 0] += 0.5 * W[:13380, i]
    else: part[:, k] += W[:13380, i]
tri = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])

# ---- how far each small cube of space is from the body, for the clothes, the hair and how open each corner is to the room
CELL = 0.004; lo = np.array([-0.60, -0.02, -0.62]); hi = np.array([0.42, 1.80, 0.24]); shape = np.ceil((hi - lo) / CELL).astype(int); print('cubes', shape)
def fill(points, tris):      # the cubes inside a closed surface, by counting how often a line along z crosses it
    n = np.zeros(shape, np.int16); A, B, C = (points[tris[:, i]] for i in range(3)); a2, b2, c2 = ((p[:, :2] - lo[:2]) / CELL - 0.5 for p in (A, B, C))
    mn = np.maximum(np.ceil(np.minimum(np.minimum(a2, b2), c2)).astype(int), 0); mx = np.minimum(np.floor(np.maximum(np.maximum(a2, b2), c2)).astype(int), shape[:2] - 1)
    for i in range(len(tris)):
        if (mn[i] > mx[i]).any(): continue
        gx, gy = np.meshgrid(np.arange(mn[i, 0], mx[i, 0] + 1), np.arange(mn[i, 1], mx[i, 1] + 1), indexing='ij'); gx = gx + 1.3e-4; gy = gy + 2.7e-4
        d = (b2[i, 0] - a2[i, 0]) * (c2[i, 1] - a2[i, 1]) - (c2[i, 0] - a2[i, 0]) * (b2[i, 1] - a2[i, 1])
        if abs(d) < 1e-12: continue
        v = ((gx - a2[i, 0]) * (c2[i, 1] - a2[i, 1]) - (c2[i, 0] - a2[i, 0]) * (gy - a2[i, 1])) / d; w = ((b2[i, 0] - a2[i, 0]) * (gy - a2[i, 1]) - (gx - a2[i, 0]) * (b2[i, 1] - a2[i, 1])) / d
        ok = (v >= 0) & (w >= 0) & (v + w <= 1); z = A[i, 2] + v * (B[i, 2] - A[i, 2]) + w * (C[i, 2] - A[i, 2]); k = np.clip(np.ceil((z - lo[2]) / CELL - 0.5).astype(int), 0, shape[2] - 1)
        np.add.at(n, (gx[ok].astype(int), gy[ok].astype(int), k[ok]), 1 if d > 0 else -1)
    return np.cumsum(n, 2) != 0
# the eyes and the mouth are open in the mesh: the holes are closed with a fan
from collections import Counter
edge = Counter(); direct = {}
for q in F:
    for a, b in zip(q, np.roll(q, -1)): edge[(min(a, b), max(a, b))] += 1; direct[(min(a, b), max(a, b))] = (a, b)
nxt = {}
for e, c in edge.items():
    if c == 1: a, b = direct[e]; nxt[b] = a
caps, extra, seen = [], [], set()
for s in list(nxt):
    if s in seen: continue
    loop = [s]; seen.add(s)
    while nxt.get(loop[-1]) not in (None, s) and nxt[loop[-1]] not in seen: loop.append(nxt[loop[-1]]); seen.add(loop[-1])
    m = len(P) + len(extra); extra.append(P[loop].mean(0)); caps += [[loop[i], loop[(i + 1) % len(loop)], m] for i in range(len(loop))]
print('holes', len(extra)); PC = np.vstack([P, *extra]) if extra else P; TC = np.vstack([tri, caps]) if caps else tri
solid = fill(PC, TC); print('body', solid.sum() * CELL ** 3 * 1000, 'liters')
sdf = lambda s: (ndimage.distance_transform_edt(~s) - ndimage.distance_transform_edt(s)) * CELL
dist = sdf(solid).astype(np.float32)
grid = [lo[i] + (np.arange(shape[i]) + 0.5) * CELL for i in range(3)]; X, Y, Z = np.meshgrid(*grid, indexing='ij', sparse=True)
def sample(f, p): return ndimage.map_coordinates(f, ((p - lo) / CELL - 0.5).T, order=1, mode='nearest')
def noise(scale, amp):
    n = rng.standard_normal([max(4, int(s * CELL / q) + 4) for s, q in zip(shape, scale)]); z = ndimage.zoom(n, [s / m for s, m in zip(shape, n.shape)], order=3)[:shape[0], :shape[1], :shape[2]]; return amp * z
own = cKDTree(P); pw = part
def near_part(k):      # how much the cubes near the body go with a part
    c = np.zeros(shape, np.float32); return c
def cloth(region, thick, R, folds, cut, hem):
    s = solid & region; big = ndimage.distance_transform_edt(~s) * CELL < R; f = ndimage.distance_transform_edt(big) * CELL; d = (R - thick) - f      # wide, then back in: it hangs across the hollows
    d = np.where(big, d, thick + 0.02).astype(np.float32) + folds; d = ndimage.gaussian_filter(d, 1.6); out = np.maximum(d, cut); inside = np.maximum(d + 0.0055, cut - hem); return np.maximum(out, -np.maximum(inside, -hem * 0 - (-cut - hem) * 0 + (-(cut + hem))))
def mesh(f, keep, name):
    v, t, _, _ = measure.marching_cubes(np.pad(f, 1, constant_values=0.05), 0.0); v = (v - 1 + 0.5) * CELL + lo; lab = None
    t = t[:, ::-1]; g = 1 - keep / len(t)
    if g > 0: v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.int32), g, agg=3)
    # the largest piece only
    import scipy.sparse as sp, scipy.sparse.csgraph as cg
    a = sp.coo_matrix((np.ones(len(t) * 3), (t[:, [0, 1, 2]].ravel(), t[:, [1, 2, 0]].ravel())), shape=(len(v), len(v))); n, l = cg.connected_components(a, directed=False); c = np.bincount(l); big = np.isin(l, np.where(c > 0.25 * c.max())[0]); ok = big[t].all(1); t = t[ok]; used = np.unique(t); m = -np.ones(len(v), int); m[used] = np.arange(len(used)); v, t = v[used], m[t]
    print(name, len(v), 'corners', len(t), 'triangles'); return v.astype(float), t
# regions by which part of the body a cube is nearest to
vox = np.argwhere(solid & ~ndimage.binary_erosion(solid, iterations=2)); near = own.query(lo + (vox + 0.5) * CELL)[1]
bone = np.zeros((13380, 6)); 
for i, n in enumerate(names):
    side = 0 if n.endswith('.L') else 1
    k = 5 if under(n, {'neck01'}) else 1 + side if under(n, {'upperarm01.L', 'upperarm01.R'}) else 3 if under(n, {'upperleg01.L', 'upperleg01.R', 'pelvis.L', 'pelvis.R'}) else 0
    bone[:, k] += W[:13380, i]
rim = np.zeros(shape, bool); rim[tuple(vox.T)] = True; kind = np.zeros(shape, np.int8); kind[tuple(vox.T)] = bone.argmax(1)[near] + 1; to = ndimage.distance_transform_edt(~rim, return_distances=False, return_indices=True); kind = kind[tuple(to)]; del to
def along(a, b):      # how far along the line from a to b each cube is, in meters past b
    u = unit(b - a); return ((X - b[0]) * u[0] + (Y - b[1]) * u[1] + (Z - b[2]) * u[2]).astype(np.float32)
SL, EL = S1, turn['upperarm02.L'][0] @ J['l-elbow'] + turn['upperarm02.L'][1]; SR, ER = J['r-shoulder'], E1
armL, armR = (kind == 2), (kind == 3)
sleeveL = np.where(armL, along(SL, SL + (EL - SL) * 0.62), -0.5).astype(np.float32); sleeveR = np.where(armR, along(SR, SR + (ER - SR) * 0.62), -0.5).astype(np.float32)
neck = J['neck']; collar = (Y - (neck[1] + 0.014) - 0.42 * (Z - neck[2])).astype(np.float32)
hemline = (0.865 - Y).astype(np.float32); folds = noise((0.10, 0.045, 0.10), 0.0022) + noise((0.05, 0.16, 0.05), 0.0018)
def shell(region, thick, R, cut):
    s = solid & region; big = ndimage.distance_transform_edt(~s) * CELL; f = ndimage.distance_transform_edt(big < R) * CELL; d = np.where(big < R, (R - thick) - f, big - R + (R - thick)).astype(np.float32); d = ndimage.gaussian_filter(d + folds, 1.4)
    out = np.maximum(d, cut); hollow = np.maximum(d + 0.006, -(cut + 0.035)); return np.maximum(out, -hollow)      # hollow for the last 3.5 cm before an edge
far = lambda p: np.sqrt((X - p[0]) ** 2 + (Y - p[1]) ** 2 + (Z - p[2]) ** 2)
wide = lambda c: np.broadcast_to(c, shape).astype(np.float32); cut = wide(np.maximum(collar, hemline))      # the body of the shirt and the two sleeves, each hung on its own, then joined
bodice = shell((kind == 1) | ((kind == 4) & (Y > 0.80)) | (kind == 6) & (Y < neck[1] + 0.06), 0.013, 0.040, cut)
sleeves = [shell(arm | ((kind == 1) & (far(p) < 0.075)), 0.012, 0.025, wide(np.maximum(sl, collar))) for arm, p, sl in ((armL, SL, sleeveL), (armR, SR, sleeveR))]
def merge(a, b, k=0.012): h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return (b * (1 - h) + a * h - k * h * (1 - h)).astype(np.float32)
shirt = merge(merge(bodice, sleeves[0]), sleeves[1])
ankle = (0.075 - Y).astype(np.float32); waist = (Y - 0.985).astype(np.float32)
pants = shell((kind == 4) | ((kind == 1) & (Y < 1.02)), 0.012, 0.028, np.broadcast_to(np.maximum(ankle, waist), shape)); pants = np.maximum(pants, 0.012 - np.abs(X) * 1.0 - np.where(Y < 0.76, 0.0, 1.0)).astype(np.float32)
foot = solid & (Y < 0.095); shoe = np.maximum(sdf(ndimage.binary_closing(foot, iterations=5)) - 0.009, np.maximum(Y - 0.088, -(Y - 0.0))).astype(np.float32); shoe = ndimage.gaussian_filter(shoe, 1.0)
# hair: a layer over the scalp, thicker on top
eyeY, headTop, hx = (J['l-eye'][1] + J['r-eye'][1]) / 2, P[:, 1].max(), 0.0; mid = np.array([0, eyeY + 0.02, 0.0]); ears = 0.012
way = np.degrees(np.arctan2(np.abs(X), -(Z - 0.012))); hairline = np.interp(way, [0, 25, 42, 50, 60, 72, 80, 92, 104, 118, 135, 180], [0.066, 0.066, 0.058, 0.040, 0.012, -0.012, 0.004, 0.022, 0.012, -0.030, -0.075, -0.100]); low = (eyeY + hairline - Y).astype(np.float32)
grow = np.clip(-low / 0.030, 0, 1); grow = grow * grow * (3 - 2 * grow); topness = np.clip((Y - eyeY - 0.02) / 0.10, 0, 1); thick = grow * (0.010 + 0.018 * topness)
strands = noise((0.012, 0.03, 0.03), 0.0014) + noise((0.03, 0.05, 0.05), 0.002)
hair = np.where(Y > eyeY - 0.16, dist - thick + strands * grow, 0.05); hair = np.maximum(hair, low).astype(np.float32); hair = ndimage.gaussian_filter(hair, 0.8)

# ---- the skin that shows, with finer corners on the hand
hidden = (sample(shirt.astype(np.float32), P) < -0.004) | (sample(pants, P) < -0.004) | (P[:, 1] < 0.09)
inShirt = sample(np.where(np.where(armL, sleeveL, np.where(armR, sleeveR, cut)) < -0.03, 1.0, 0.0).astype(np.float32), P) > 0.5; torso = bone[:, 0] + bone[:, 3] > 0.5
drop = (inShirt & (bone[:, 5] < 0.5)) | (torso & (P[:, 1] < neck[1] - 0.02)) | (bone[:, 3] > 0.5)
faces = F[~drop[F].all(1)]; faceT = FT[~drop[F].all(1)]
from PIL import Image
mask = lambda n: np.asarray(Image.open(f'{SRC}/textures/mpfb_{n}.jpg').convert('L'), float) / 255
uvOf = np.zeros((13380, 2)); uvOf[F.ravel()] = T[FT.ravel()]
def masked(n): m = mask(n); h, w = m.shape; return m[np.clip(((1 - uvOf[:, 1]) * h).astype(int), 0, h - 1), np.clip((uvOf[:, 0] * w).astype(int), 0, w - 1)]
nail, lips = masked('fingernails'), masked('lips'); print('nails', (nail > 0.5).sum(), 'lips', (lips > 0.5).sum())
A = np.hstack([P, part, nail[:, None], lips[:, None]])      # everything that is carried along when corners are added
def finer(A, faces):      # one step of Catmull and Clark
    fp = A[faces].mean(1); E = {}; ef = []
    for i, q in enumerate(faces):
        for a, b in zip(q, np.roll(q, -1)): E.setdefault((min(a, b), max(a, b)), []).append(i)
    ids = {e: i for i, e in enumerate(E)}; ep = np.zeros((len(E), A.shape[1])); n = len(A); m = len(faces)
    Q = np.zeros_like(A); R = np.zeros_like(A); val = np.zeros(n); nb = np.zeros(n); open_ = np.zeros(n); bs = np.zeros_like(A)
    for (a, b), fs in E.items():
        mid = (A[a] + A[b]) / 2; ep[ids[(a, b)]] = mid if len(fs) == 1 else (A[a] + A[b] + fp[fs[0]] + fp[fs[1]]) / 4
        for v in (a, b): R[v] += mid; val[v] += 1
        if len(fs) == 1: bs[a] += A[b]; bs[b] += A[a]; open_[a] += 1; open_[b] += 1
    for i, q in enumerate(faces): Q[q] += fp[i]; nb[q] += 1
    k = np.maximum(val, 1)[:, None]; new = (Q / np.maximum(nb, 1)[:, None] + 2 * R / k + (k - 3) * A) / k; o = open_ > 0; new[o] = 0.75 * A[o] + 0.25 * bs[o] / open_[o][:, None]; new[val == 0] = A[val == 0]
    out = []
    for i, q in enumerate(faces):
        e = [n + ids[(min(a, b), max(a, b))] for a, b in zip(q, np.roll(q, -1))]
        for j in range(4): out.append([q[j], e[j], n + len(E) + i, e[j - 1]])
    return np.vstack([new, ep, fp]), np.array(out)
A, faces = finer(A, faces)
tri = np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]]); used = np.unique(tri); m = -np.ones(len(A), int); m[used] = np.arange(len(used)); A, tri = A[used], m[tri]
keepfine = (A[:, 3 + 4] > 0.02) | (A[:, 3 + 1] > 0.6)      # the hand and the head stay as they are; the rest needs fewer
print('skin', len(A), len(tri))

# ---- put it all together
def give(p):      # clothes and hair go with the body under them
    d, i = own.query(p, k=12); w = 1 / (d + 0.004) ** 2; w /= w.sum(1, keepdims=True); return (part[i] * w[..., None]).sum(1)
pieces = [(A[:, :3], tri, A[:, 3:8], np.where(A[:, 8] > 0.45, 1, np.where(A[:, 9] > 0.4, 2, 0)))]
fields = {}
for f, n, name, mat in ((shirt, 9000, 'shirt', 3), (pants, 5200, 'pants', 4), (shoe, 1500, 'shoes', 5), (hair, 7000, 'hair', 6)):
    v, t = mesh(f, n, name); fields[len(pieces)] = f; w = give(v)
    if name == 'hair': w = np.tile([0, 1, 0, 0, 0], (len(v), 1)).astype(float); 
    if name in ('pants', 'shoes'): w = np.tile([1, 0, 0, 0, 0], (len(v), 1)).astype(float)
    pieces.append((v, t, w, np.full(len(v), mat)))
def normals(v, t): n = np.zeros_like(v); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); [np.add.at(n, t[:, i], f) for i in range(3)]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
everything = np.minimum(np.minimum(np.minimum(dist, shirt), np.minimum(pants, hair)), shoe).astype(np.float32)
dirs = np.array([[np.cos(i * 2.399963) * r, np.sin(i * 2.399963) * r, z] for i, z in enumerate(np.linspace(0.97, 0.08, 40)) for r in [np.sqrt(1 - z * z)]]); allp, alln, allt, allw, allm = [], [], [], [], []; o = 0
for j, (v, t, w, mat) in enumerate(pieces):
    n = normals(v, t)
    if (n * (v - v.mean(0))).sum() < 0: t = t[:, ::-1]; n = -n
    if j in fields:
        f, e = fields[j], CELL * 0.9; g = np.stack([sample(f, v + np.eye(3)[i] * e) - sample(f, v - np.eye(3)[i] * e) for i in range(3)], 1); g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9); n = np.where((g * n).sum(1, keepdims=True) > 0.2, g, n)
    allp.append(v); alln.append(n); allt.append(t + o); allw.append(w); allm.append(mat); o += len(v)
Pf, Nf, Tf, Wf, Mf = np.vstack(allp), np.vstack(alln), np.vstack(allt), np.vstack(allw), np.concatenate(allm)
flat = np.linalg.norm(Nf, axis=1) < 0.5; Nf[~np.isfinite(Nf).all(1) | flat] = [0, 0, 1]; print('corners without a direction', flat.sum())
# how open each corner is: what share of the ways out from it meet nothing of the body within 25 cm
t1 = np.where(np.abs(Nf[:, :1]) < 0.9, [[1, 0, 0]], [[0, 1, 0]]); t1 = np.cross(Nf, t1); t1 /= np.linalg.norm(t1, axis=1, keepdims=True); t2 = np.cross(Nf, t1); openv, tot = np.zeros(len(Pf)), 0
for d in dirs:
    w = t1 * d[0] + t2 * d[1] + Nf * d[2]; free = np.ones(len(Pf))
    for r in (0.008, 0.016, 0.03, 0.05, 0.08, 0.12, 0.17, 0.24): free = np.minimum(free, np.clip(0.5 + sample(everything, Pf + Nf * 0.004 + w * r) / (0.25 * r + 0.003), 0, 1))
    openv += free * d[2]; tot += d[2]
openv /= tot; print('open', openv.min(), openv.mean())
Wf = np.clip(Wf, 0, None); Wf /= Wf.sum(1, keepdims=True); print('total', len(Pf), len(Tf))
eyes = {}
for s in 'lr': eyes[s] = [round(float(x), 5) for x in J[f'{s}-eye']]
Q0, Q1 = Pf.min(0) - 1e-4, Pf.max(0) + 1e-4
head = dict(corners=len(Pf), triangles=len(Tf), lo=[float(x) for x in Q0], hi=[float(x) for x in Q1], shoulder=[float(x) for x in S1], elbow=[float(x) for x in (S1 + turn['upperarm02.L'][0] @ (J['l-elbow'] - J['l-shoulder']))], wrist=[float(x) for x in WRIST], neck=[float(x) for x in (J['neck'] * 0.45 + J['head'] * 0.55)], eyes=eyes, knuckles=knuckles, tip=[float(x) for x in Pf[(Wf[:, 4] > 0.9)][:, :].mean(0)])
def octa(n): n = n / np.abs(n).sum(1, keepdims=True); f = n[:, 2] < 0; xy = n[:, :2].copy(); s = np.where(xy >= 0, 1, -1); xy[f] = ((1 - np.abs(n[:, [1, 0]])) * s)[f]; return np.round(xy * 127).astype(np.int8)
# a corner, 16 bytes: the place (3 x 2), which way it faces (2), how much it goes with parts 1 to 4 (4), its stuff (1), how open it is (1), nothing (2)
rec = np.zeros(len(Pf), dtype=[('p', '<u2', 3), ('n', 'i1', 2), ('w', 'u1', 4), ('m', 'u1'), ('o', 'u1'), ('x', 'u1', 2)])
rec['p'] = np.round((Pf - Q0) / (Q1 - Q0) * 65535); rec['n'] = octa(Nf); rec['w'] = np.round(Wf[:, 1:5] * 255); rec['m'] = Mf; rec['o'] = np.round(np.clip(openv, 0, 1) * 255)
# triangles in an order that keeps neighbors together
ctr = Pf[Tf].mean(1); order = np.lexsort((np.round(ctr[:, 1] * 40), Mf[Tf[:, 0]])); Tf = Tf[order]
js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(OUT, 'wb').write(struct.pack('<I', len(js)) + js + rec.tobytes() + Tf.astype('<u2' if len(Pf) < 65536 else '<u4').tobytes()); print(head)
import os; print(os.path.getsize(OUT))
if len(sys.argv) > 3: np.savez(sys.argv[3], P=Pf, N=Nf, T=Tf, M=Mf, O=openv, W=Wf)
