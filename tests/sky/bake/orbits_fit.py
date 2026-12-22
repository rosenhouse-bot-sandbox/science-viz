# Fits short sums of sines to JPL DE440 for the Sun's and the Moon's apparent places (mean ecliptic and equinox of date), 1990 to 2060.
import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import numpy as np, erfa, itertools, json
from jplephem.spk import SPK
k=SPK.open(W+'/dl/jpl/de440s.bsp'); AU=149597870.7; C=299792.458/AU*86400
rng=np.random.default_rng(1); jd0=2447892.5; jd1=2473459.5
def pos(jd):
    emb=k[0,3].compute(jd); e=k[3,399].compute(jd); m=k[3,301].compute(jd); s=k[0,10].compute(jd); return emb+e, emb+m, s
def vel(jd): d=.01; return (pos(jd+d)[0]-pos(jd-d)[0])/(2*d)
def apparent(jd):
    E,_,_=pos(jd); v=vel(jd)/86400/299792.458; out=[]
    for i in (1,2):
        p=pos(jd)[i]-E
        for _ in range(3): p=pos(jd-np.linalg.norm(p,axis=0)/299792.458/86400)[i]-E
        d=np.linalg.norm(p,axis=0); u=p/d; w=u+v; w/=np.linalg.norm(w,axis=0); out.append(w*d)
    return out
def ofdate(jd,p):
    P=erfa.pmat06(2451545.0,jd-2451545.0); eps=erfa.obl06(2451545.0,jd-2451545.0); q=np.einsum('nij,jn->in',P,p); c,s=np.cos(eps),np.sin(eps); return np.array([q[0],c*q[1]+s*q[2],-s*q[1]+c*q[2]])
def sph(p): return np.arctan2(p[1],p[0]),np.arctan2(p[2],np.hypot(p[0],p[1])),np.linalg.norm(p,axis=0)
D2R=np.pi/180
def args(jd):
    T=(jd-2451545.0)/36525
    a=dict(Lp=218.3164477+481267.88123421*T-.0015786*T**2+T**3/538841-T**4/65194000, D=297.8501921+445267.1114034*T-.0018819*T**2+T**3/545868-T**4/113065000,
      M=357.5291092+35999.0502909*T-.0001536*T**2+T**3/24490000, N=134.9633964+477198.8675055*T+.0087414*T**2+T**3/69699-T**4/14712000, F=93.2720950+483202.0175233*T-.0036539*T**2-T**3/3526000+T**4/863310000,
      V=181.979801+58517.8156760*T, E=100.466457+35999.3728565*T, R=355.433+19140.2993*T, J=34.351519+3034.9056606*T, S=50.077444+1222.1138488*T)
    return {q:v*D2R for q,v in a.items()},T
if __name__=='__main__':
    n=24000; jd=np.sort(rng.uniform(jd0,jd1,n)); sun,moon=apparent(jd); a,T=args(jd); np.savez(W+'/fit/samples.npz',jd=jd,sun=np.array(sph(ofdate(jd,sun))),moon=np.array(sph(ofdate(jd,moon)))); print('ok')
