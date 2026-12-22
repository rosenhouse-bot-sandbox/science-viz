# Bakes the land around each beach into sky/data/<place>.bin (read by js/sky/land.js). Needs numpy, scipy, scikit-image and the
# squares that fetch.py saved. Usage: python land.py <folder with the .npz files> <out folder> [place ...]
# In each file: heights on three nested grids centered on the person (1, 8 and 100 m apart), the line of the shore,
# and a list of buildings and trees. The shore line, the ground's height and which cells are built or wooded are real
# (Copernicus GLO-30, ESA WorldCover); the strip of sand and each single house and tree are made up.
import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import sys, json, math, zlib, re, numpy as np
from scipy import ndimage as nd
from skimage import measure
src, out = sys.argv[1], sys.argv[2]
P0 = dict(cadiz=(36.5290,-6.3110), coruna=(43.3838,-8.4040), sydney=(-33.8594,151.2225), eastport=(44.9060,-66.9840), galveston=(29.2875,-94.7850), tahiti=(-17.4960,-149.4950))
js = open(__file__.replace('tests/sky/bake/land.py', 'js/sky/places.js')).read()
def field(k, f): return float(re.search(r'  %s: \{.*?%s: (-?[\d.]+)' % (k, f), js, re.S).group(1))
#            wall height, wall width of step, ground just behind, sea floor depth, building cell, its angle, storey range, roofs, tree kind
CFG = dict(
  cadiz=dict(wall=5.6, back=6.2, deep=9, cell=15, ang=9, hmin=9, hmax=17, near=52, reach=1300, tree=3),
  coruna=dict(wall=0, back=2.6, deep=16, cell=22, ang=14, hmin=9, hmax=30, near=230, reach=1700, tree=1),
  sydney=dict(wall=1.5, back=2.6, deep=14, cell=34, ang=10, hmin=7, hmax=235, near=200, reach=2900, tree=1),
  eastport=dict(wall=0, back=2.2, deep=22, cell=24, ang=6, hmin=5, hmax=9, near=26, reach=1100, tree=2),
  galveston=dict(wall=3.6, back=4.3, deep=6, cell=22, ang=36, hmin=5, hmax=30, near=80, reach=1500, tree=3),
  tahiti=dict(wall=0, back=1.5, deep=12, cell=30, ang=12, hmin=3.5, hmax=5, near=60, reach=700, tree=3))
KX = 111320.
def bake(k):
    c = CFG[k]; la0, lo0 = P0[k]; la, lo = field(k,'lat'), field(k,'lon'); hi, slope, sand = field(k,'hi'), field(k,'slope'), field(k,'sand')
    z = np.load(f'{src}/{k}.npz'); near, far, cls, clsf = z['near'], z['far'], z['cls'], z['clsfar']
    ox, oy = (lo-lo0)*KX*math.cos(math.radians(la0)), (la-la0)*KX                       # the person, meters from the squares' middle
    # land or water, without piers and without specks
    land = ~np.isin(cls, (0, 80)); 
    if k == 'tahiti': land &= ~np.isin(cls, (90, 95))
    land = nd.binary_opening(land, np.ones((4,4))) if k in ('eastport','galveston') else land
    lab, n = nd.label(land); size = nd.sum(land, lab, range(1, n+1)); land = np.isin(lab, 1+np.flatnonzero(size > 60)); lab, n = nd.label(~land); size = nd.sum(~land, lab, range(1, n+1)); land |= np.isin(lab, 1+np.flatnonzero(size < 60))
    soft = nd.gaussian_filter(land.astype(np.float32), 1.1)
    # ground without the houses and trees on it: the low points of the neighborhood, smoothed
    g = np.where(land, near, 0); low = nd.minimum_filter(np.where(land, near, 99), 7); low = np.where(low > 90, 0, low); soft_h = nd.gaussian_filter(np.where(land, low, 0), 3) / np.maximum(nd.gaussian_filter(land.astype(float), 3), .15)
    if k in ('sydney',): low2 = nd.minimum_filter(np.where(land, near, 99), 21); low2 = np.where(low2 > 90, 0, low2); soft_h = np.where(cls == 50, nd.gaussian_filter(low2, 8), soft_h)
    ground = np.maximum(soft_h, 0); above = np.maximum(near - ground, 0)
    lf = ~np.isin(clsf, (0, 80)); gf = np.where(lf, far, 0)
    def pick(a, half, x, y, order=1): n = a.shape[0]; px = 2*half/n; return nd.map_coordinates(a, [(half - (y+oy))/px - .5, ((x+ox) + half)/px - .5], order=order, mode='nearest')
    def grid(half, n): v = ((np.arange(n)+.5)/n*2-1)*half; return np.meshgrid(v, -v)      # row 0 is north
    def dist(mask, px): return np.where(mask, nd.distance_transform_edt(mask)-.5, .5-nd.distance_transform_edt(~mask))*px      # + inland
    # one distance to the shore for the whole near square at 2 m, so that the two fine grids agree
    F = 1500; big = np.kron(np.ones((1,1)), soft); v = np.linspace(-3000, 3000, 3000, endpoint=False)+1
    fine = nd.zoom(soft, 5, order=3); m2 = fine > .5; d2 = nd.gaussian_filter(dist(m2, 2.), 1.6)
    def D(x, y): n = d2.shape[0]; return nd.map_coordinates(d2, [(3000-(y+oy))/2 - .5, (x+ox+3000)/2 - .5], order=1, mode='nearest')
    ang = np.linspace(0, 2*np.pi, 721); shift = float(D(np.array([0.]), np.array([0.]))[0])
    sat = None
    def H(x, y, d):
        gr = pick(ground, 3000, x, y); w = np.clip((d - sand - 2)/60, 0, 1); inland = hi + c['back'] + np.maximum(gr - hi - c['back'], 0)*w*w*(3-2*w)
        beach = hi + .15 + slope*np.minimum(d, 0) + np.minimum(np.maximum(d, 0)*slope, .35 + .018*np.maximum(d, 0)); top = hi + .15 + min(sand*slope, .35+.018*sand)
        step = np.clip((d - sand)/ (1.0 if c['wall'] else 9.0), 0, 1); step = step*step*(3-2*step) if not c['wall'] else step
        h = np.where(d > sand, top + (inland - top)*step, beach); deep = hi - c['deep']; under = d < 0; h = np.where(under & (h < deep), deep, h)
        if k == 'tahiti':      # a shallow lagoon inside the reef, whose line is drawn from the satellite picture
            u, w = x + ox - 265, y + oy - 56; rx, ry = np.array([-1250., -640, -330, -90, 160, 400, 560, 640]), np.array([-330., 300, 520, 640, 680, 600, 430, 260]); q = np.linspace(0, 7, 400); from scipy.interpolate import CubicSpline; cx, cy = CubicSpline(np.arange(8), rx)(q), CubicSpline(np.arange(8), ry)(q); from scipy.spatial import cKDTree
            dr, i = cKDTree(np.stack([cx, cy], 1)).query(np.stack([u.ravel(), w.ravel()], 1)); dr, i = dr.reshape(x.shape), i.reshape(x.shape); tx, ty = np.gradient(cx)[i], np.gradient(cy)[i]; side = np.sign((u-cx[i])*ty - (w-cy[i])*tx)      # + is the lagoon's side
            lag = np.where(side > 0, -np.minimum(.55 + dr*.03, 2.6 + .8*np.sin(x*.011)*np.cos(y*.013)), -np.minimum(.55 + dr*.16, 25)); h = np.where(d < 0, np.maximum(np.minimum(hi + .15 + slope*d, 9), -25), h); h = np.where((d < 0) & (h < lag), lag, h)
        if k == 'galveston': bar = .55*np.exp(-((d+78)/16)**2) + .6*np.exp(-((d+150)/24)**2); h = np.where(d < 0, h + bar, h)
        return h
    x0, y0 = grid(256, 512); d0 = D(x0, y0); h0 = H(x0, y0, d0)
    x1, y1 = grid(2048, 512); d1 = D(x1, y1); h1 = H(x1, y1, d1); r1 = np.maximum(abs(x1+ox), abs(y1+oy)); far1 = pick(gf, 30000, x1, y1)
    x2, y2 = grid(25600, 512); land2 = pick(lf.astype(np.float32), 30000, x2, y2) > .5; h2 = np.where(land2, np.maximum(pick(gf, 30000, x2, y2), 2), -25.)
    if k == 'galveston': h2 = np.where(land2, np.maximum(np.minimum(h2, 3), 2), h2)
    # houses: one for each cell of a street grid whose middle is built up
    a = math.radians(c['ang']); s = c['cell']; n = int(c['reach']/s); rng = np.random.default_rng(7); I, J = np.meshgrid(np.arange(-n, n+1), np.arange(-n, n+1)); I, J = I.ravel(), J.ravel()
    jit = .12*s; X = (I*math.cos(a) - J*math.sin(a))*s + rng.uniform(-jit, jit, I.size); Y = (I*math.sin(a) + J*math.cos(a))*s + rng.uniform(-jit, jit, I.size); r = np.hypot(X, Y)
    dd = D(X, Y); cl = pick(cls.astype(np.float32), 3000, X, Y, 0); ab = pick(nd.maximum_filter(above, 3), 3000, X, Y); ok = (r < c['reach']) & (cl == 50) & (dd > max(sand + 8, c['near'] if k in ('galveston','tahiti') else sand + 8)) & (r > c['near']) & (np.maximum(abs(X+ox), abs(Y+oy)) < 2950)
    ok &= rng.uniform(size=r.size) < np.clip((c['reach']*1.02 - r)/(c['reach']*.35), 0, 1)*(dict(cadiz=.97, eastport=.62, tahiti=.35, galveston=.72, sydney=.80, coruna=.82)[k])
    if k == 'cadiz': ok &= (np.hypot(X-(-6.2953-lo)*KX*math.cos(math.radians(la)), Y-(36.5291-la)*KX) > 62)
    if k == 'coruna': ok &= (I % 4 != 0) | (J % 3 != 0)
    X, Y, dd, ab = X[ok], Y[ok], dd[ok], ab[ok]; Z = nd.map_coordinates(h1, [(2048-Y)/8-.5, (X+2048)/8-.5], order=1, mode='nearest'); far_ = np.maximum(abs(X), abs(Y)) > 2040; Z = np.where(far_, pick(ground, 3000, X, Y), Z)
    hh = np.clip(ab*rng.uniform(.8, 1.15, X.size), c['hmin'], c['hmax']); hh = np.maximum(hh, rng.uniform(c['hmin'], c['hmin']*1.5, X.size)); w = s*rng.uniform(.78, .95, X.size) if k == 'cadiz' else s*rng.uniform(.42, .72, X.size); dp = s*rng.uniform(.80, .97, X.size) if k == 'cadiz' else s*rng.uniform(.42, .72, X.size)
    if k == 'galveston': big_ = (dd < 170) & (rng.uniform(size=X.size) < .16); hh = np.where(big_, rng.uniform(16, 34, X.size), rng.uniform(5, 9, X.size))
    B = np.stack([X*4, Y*4, Z*10, w*10, dp*10, hh*10, np.full(X.size, a*1000), rng.integers(0, 32767, X.size)], 1); o = np.argsort(np.hypot(X, Y)); B = B[o][:4200]
    # trees: one for each cell of a jittered grid whose middle is wooded, nearest first
    s = dict(cadiz=14, coruna=11, sydney=9, eastport=8, galveston=17, tahiti=11)[k]; R = dict(cadiz=900, coruna=900, sydney=620, eastport=620, galveston=900, tahiti=620)[k]; n = int(R/s); I, J = np.meshgrid(np.arange(-n, n+1), np.arange(-n, n+1)); X = I.ravel()*s + rng.uniform(-.45, .45, I.size)*s; Y = J.ravel()*s + rng.uniform(-.45, .45, I.size)*s; r = np.hypot(X, Y)
    dd = D(X, Y); cl = pick(cls.astype(np.float32), 3000, X, Y, 0); kind = c['tree']; pr = np.where(cl == 10, .95, np.where(np.isin(cl, (30, 50)), dict(cadiz=.0, coruna=.0, sydney=.06, eastport=.10, galveston=.10, tahiti=.45)[k], 0))
    if k == 'cadiz': pr = np.where((dd > 34) & (dd < 42), .5, 0)
    if k == 'galveston': pr = np.where((dd > 54) & (dd < 66), .55, pr*.4)
    if k == 'tahiti': pr = np.where((dd > 9) & (dd < 60), .60, pr)
    ok = (r < R) & (dd > (5 if k == 'tahiti' else sand + 6)) & (rng.uniform(size=r.size) < pr) & (r > 16)
    X, Y, r = X[ok], Y[ok], r[ok]; q = B[:, :2]/4; 
    if len(q) and k not in ('cadiz',): from scipy.spatial import cKDTree; dn, _ = cKDTree(q).query(np.stack([X, Y], 1)); ok = dn > s*.9; X, Y, r = X[ok], Y[ok], r[ok]
    Z = np.where(np.maximum(abs(X), abs(Y)) < 250, nd.map_coordinates(h0, [256-Y-.5, X+256-.5], order=1, mode='nearest'), nd.map_coordinates(h1, [(2048-Y)/8-.5, (X+2048)/8-.5], order=1, mode='nearest'))
    lo_, hi_ = dict(cadiz=(7, 10), coruna=(4, 9), sydney=(10, 20), eastport=(9, 19), galveston=(7, 12), tahiti=(11, 21))[k]; T = np.stack([X*4, Y*4, Z*10, rng.uniform(lo_, hi_, X.size)*10, rng.uniform(0, 6283, X.size), rng.integers(0, 32767, X.size)], 1); T = T[np.argsort(r)][:2200]
    # the foot of the wall, as a line, and the line of high water, for foam and rocks
    def line(level): 
        cs = measure.find_contours(d0, level); cs = [q for q in cs if len(q) > 40]; q = max(cs, key=lambda q: len(q) - 2*np.min(np.hypot(q[:,0]-255.5, q[:,1]-255.5))) if cs else np.zeros((0,2)); q = q[::3]; return [[round(float(p[1]-255.5), 1), round(float(255.5-p[0]), 1)] for p in q]
    ax = np.array([D(np.array([np.sin(t)*8.]), np.array([np.cos(t)*8.]))[0] for t in ang[:-1]]); sea = float(np.degrees(ang[int(np.argmin(ax))]))
    head = dict(place=k, step=[1, 8, 100], n=[512, 512, 512], unit=[.02, .1, .5], sea=round(sea, 1), shore=round(shift, 1), wall=line(sand+.5) if c['wall'] else [], water=line(0), houses=len(B), trees=len(T), tree=kind, top=round(hi + .15 + min(sand*slope, .35+.018*sand), 2), wallTop=round(hi + c['back'], 2) if c['wall'] else 0)
    raw = b''
    for h, u in ((h0, .02), (h1, .1), (h2, .5)): q = np.round(h/u).astype(np.int32); dl = np.diff(q, axis=1, prepend=0); dl[1:, 0] = np.diff(q[:, 0]); dl = dl.astype(np.int16).astype('<i2'); by = dl.tobytes(); raw += by[0::2] + by[1::2]
    raw += B.astype('<i2').tobytes() + T.astype('<i2').tobytes(); j = json.dumps(head, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4); data = zlib.compress(len(j).to_bytes(4, 'little') + j + raw, 9); open(f'{out}/{k}.bin', 'wb').write(data)
    print(k, len(data)//1024, 'KB', {q: head[q] for q in ('sea', 'shore', 'houses', 'trees', 'top', 'wallTop')}, 'wall pts', len(head['wall']), 'h at person', round(float(h0[256, 256]), 2), 'peaks', round(float(h1.max())), round(float(h2.max())), flush=True)
    np.savez_compressed(W+f'/geo/baked-{k}.npz', h0=h0, h1=h1, h2=h2, d0=d0, d1=d1, B=B, T=T)
for k in (sys.argv[3:] or P0): bake(k)
