import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import numpy as np, sys, json
from orbits_fit import args
z=np.load(W+'/fit/samples.npz'); jd=z['jd']; a,T=args(jd); A=206264.806; sun=z['moon']; tr=np.arange(len(jd))%2==0; te=~tr; wrap=lambda x:(x+np.pi)%(2*np.pi)-np.pi
L=(280.46646+36000.76983*T)*np.pi/180
def fit(y,n,name,unit):
    Q=[(v,e,r,j,s,d) for v in range(0,9) for e in range(-14,15) for r in (0,) for j in range(-3,4) for s in (0,) for d in (0,)]+[(0,e,r,0,0,0) for r in range(1,16) for e in range(-16,9)]+[(0,e,0,0,0,d) for d in (1,2) for e in (-1,0,1)]+[(0,e,0,0,s,0) for s in (1,2) for e in (-3,-2,-1,0,1)]+[(0,e,0,0,0,0) for e in range(1,5)]
    Q=sorted(set(q for q in Q if any(q))); Qa=np.array(Q,float); al=np.stack([a[x] for x in ('V','E','R','J','S','D')]); g=[np.ones_like(T),T,T*T]; 
    for k in (1,2): g+=[np.sin(k*a['E']),np.cos(k*a['E']),T*np.sin(k*a['E']),T*np.cos(k*a['E'])]
    P=[]; idx=np.where(tr)[0][::4]; r=y.copy()
    for it in range(n):
        y0=r[idx]; m=np.abs(np.exp(1j*(Qa@al[:,idx]))@y0)/len(idx); q=Q[int(m.argmax())]; P.append(q); G=np.stack(g+[h(np.array(q)@al) for q in P for h in (np.sin,np.cos)]); w,*_=np.linalg.lstsq(G[:,tr].T,y[tr],rcond=1e-10); r=y-w@G
    print(name,'rms %.3f max %.3f'%(np.sqrt((r[te]**2).mean()),abs(r[te]).max()),unit); return dict(base=w[:11].tolist(),terms=[list(map(int,q))+[float(w[11+2*i]),float(w[12+2*i])] for i,q in enumerate(P)])
json.dump(dict(lon=fit(wrap(sun[0]-L)*A,26,'sun lon','arcsec'),lat=fit(sun[1]*A,4,'sun lat','arcsec'),dist=fit(sun[2],14,'sun dist','km')),open(W+'/fit/sun.json','w'))
