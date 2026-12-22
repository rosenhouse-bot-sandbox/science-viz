import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import numpy as np, itertools, json, sys
from orbits_fit import args
z=np.load(W+'/fit/samples.npz'); jd=z['jd']; a,T=args(jd); A=206264.806
moon,sun=z['sun'],z['moon']; tr=np.arange(len(jd))%2==0; te=~tr
wrap=lambda x:(x+np.pi)%(2*np.pi)-np.pi
def fit(y,parity,fn,both,n1,n2,scale,name,extra=None):
    C=[(d,m,n,f) for d in range(0,9) for m in range(-3,4) for n in range(-5,6) for f in range(-4,5) if abs(f)%2==parity and abs(d)+abs(m)+abs(n)+abs(f)<=9 and (d,m,n,f)>(0,0,0,0) ]
    C=[c for c in C if next(x for x in c if x!=0)>0]; ph=lambda c:c[0]*a['D']+c[1]*a['M']+c[2]*a['N']+c[3]*a['F']; g=np.sin if fn=='sin' else np.cos; E=lambda c:(1-.002516*T-.0000074*T*T)**abs(c[1])
    base=[np.ones_like(T),T,T*T]; B=np.stack(base+[g(ph(c))*E(c) for c in C]); X=B[:,tr].astype(np.float64); H=X@X.T; H[np.arange(len(H)),np.arange(len(H))]+=X.shape[1]*2e-4; w=np.linalg.solve(H,X@y[tr]); amp=np.abs(w[len(base):]); o=np.argsort(-amp)[:n1]; K=[C[i] for i in o]
    # planets
    B=np.stack(base+[g(ph(c))*E(c) for c in K]); w,*_=np.linalg.lstsq(B[:,tr].T,y[tr],rcond=None); r=y-w@B; Q=[]
    for v in range(0,20):
        for e in range(-25,26):
            for j in range(-3,4):
                for q in ((0,0,0),(0,1,0),(0,-1,0),(2,0,0),(-2,0,0),(2,-1,0),(-2,1,0),(0,0,1),(0,0,-1),(0,2,0),(0,-2,0),(2,1,0),(-2,-1,0)):
                    if (v,j)!=(0,0): Q.append((v,e,j)+q)
    P=[]; rr=r.copy(); idx=np.where(tr)[0][::6]; aV,aE,aJ=[a[x][idx] for x in 'VEJ']; aD,aN,aF=[a[x][idx] for x in 'DNF']; Qa=np.array(Q,float)
    allP=np.stack([aV,aE,aJ,aD,aN,aF]).astype(np.float64); y0=r[idx].astype(np.float32); m0=np.concatenate([np.abs((np.exp(1j*((Qa[s:s+2000]@allP)%(2*np.pi)).astype(np.float32))*y0).mean(1)) for s in range(0,len(Q),2000)]); top=np.argsort(-m0)[:500]; Q=[Q[i] for i in top]; Qa=Qa[top]
    for it in range(n2):
        best=(0,None); y0=rr[idx]
        for s in range(0,len(Q),2000):
            q=Qa[s:s+2000]; p=q@np.stack([aV,aE,aJ,aD,aN,aF]); m=np.abs((np.exp(1j*p)*y0).mean(1)); i=m.argmax()
            if m[i]>best[0]: best=(m[i],Q[s+i])
        P.append(best[1]); f=lambda q:sum(c*a[x] for c,x in zip(q,'VEJDNF')); G=np.stack([h(f(q)) for q in P for h in (np.sin,np.cos)]); w2,*_=np.linalg.lstsq(G[:,tr].T,r[tr],rcond=None); rr=r-w2@G
    G=np.stack(base+[g(ph(c))*E(c) for c in K]+[h(f(q)) for q in P for h in (np.sin,np.cos)]); w,*_=np.linalg.lstsq(G[:,tr].T,y[tr],rcond=None); r=y-w@G; print(name,'terms',len(K),len(P),'test rms %.3f max %.3f'%(np.sqrt((r[te]**2).mean()),abs(r[te]).max()),scale)
    return dict(base=w[:3].tolist(),terms=[list(c)+[float(x)] for c,x in zip(K,w[3:3+len(K)])],planets=[list(q)+[float(w[3+len(K)+2*i]),float(w[4+len(K)+2*i])] for i,q in enumerate(P)])
which=sys.argv[1]
if which=='lon': o=fit(wrap(moon[0]-a['Lp'])*A,0,'sin',0,210,26,'arcsec','lon')
if which=='lat': o=fit(moon[1]*A,1,'sin',0,150,16,'arcsec','lat')
if which=='dist': o=fit(moon[2],0,'cos',0,170,10,'km','dist')
json.dump(o,open(W+'/fit/{which}.json','w'))
