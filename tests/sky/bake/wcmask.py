import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import sys, math, os, numpy as np, concurrent.futures as cf
from fetch import P, wc
import rasterio
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
HL=[12,3,.75]
def run(k,i):
    la0,lo0=P[k]; h=HL[i]; hl=h/math.cos(math.radians(la0)); N=1024 if i else 768; out=np.ones((N,N),np.float32)      # 1 is water
    la=la0+h-(np.arange(N)+.5)/N*2*h; lo=lo0-hl+(np.arange(N)+.5)/N*2*hl
    def tile(a,o):
        r=np.flatnonzero((la>=a)&(la<a+3)); c=np.flatnonzero((lo>=o)&(lo<o+3)); 
        if not len(r) or not len(c): return
        try: d=rasterio.open(wc(a+.1,o+.1))
        except Exception: return
        dl=(lo[1]-lo[0])/2; da=(la[0]-la[1])/2; w=from_bounds(lo[c[0]]-dl,la[r[-1]]-da,lo[c[-1]]+dl,la[r[0]]+da,d.transform)
        A=d.read(1,window=w,out_shape=(len(r)*2,len(c)*2),resampling=Resampling.nearest,boundless=False); wet=np.isin(A,(0,80)).astype(np.float32).reshape(len(r),2,len(c),2).mean((1,3)); return r,c,wet
    jobs=[(a,o) for a in range(math.floor(la[-1]/3)*3,math.floor(la[0]/3)*3+1,3) for o in range(math.floor(lo[0]/3)*3,math.floor(lo[-1]/3)*3+1,3)]
    with cf.ThreadPoolExecutor(12) as ex:
        for q in ex.map(lambda j: tile(*j),jobs):
            if q: out[np.ix_(q[0],q[1])]=q[2]
    np.save(W+f'/geo/wet-{k}{i}.npy',out); return k,i,round(float(out.mean()),2)
with cf.ProcessPoolExecutor(6) as ex:
    for r in ex.map(run,*zip(*[(k,i) for k in P for i in range(3)])): print(*r,flush=True)
