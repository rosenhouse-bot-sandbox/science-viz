import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import sys; exec(open(os.path.join(ROOT,'tests/sky/bake/tex.py')).read().split("tot=0")[0]); 
import concurrent.futures as cf, math
from fetch import P
HL=[12,3,.75,.1875,.047]
def st(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
BM=None
def bm(la,lo):      # Blue Marble's own color at each point, so that the close-up pictures take over from it without a change of tone
    global BM
    if BM is None: BM=lin(np.asarray(Image.open(ROOT+'/sky/data/day7.webp').convert('RGB')).astype(np.float32))
    r=np.clip((90-la)/180*2048-.5,0,2046); c=((lo+180)/360*4096-.5)%4096; return np.stack([nd.map_coordinates(BM[...,j],[r,c],order=1,mode='wrap') for j in range(3)],-1)
def one(k):
    out=[]; z=np.load(W+f'/geo/{k}.npz')
    for i,h in enumerate(HL):
        rgb=np.asarray(Image.open(W+f'/geo/sat/{k}{i}.png').convert('RGB'))
        if i<3: w=np.load(W+f'/geo/wet-{k}{i}.npy'); sea=nd.map_coordinates(nd.gaussian_filter(w,.5),np.mgrid[0:1024,0:1024]*w.shape[0]/1024,order=1,mode='nearest'); sea=st(.3,.7,sea)
        else:
            v=((np.arange(1024)+.5)/1024*2-1)*h*111320; X,Y=np.meshgrid(v,-v); wf=np.isin(z['clsfar'],(0,80,90) if k=='tahiti' else (0,80)).astype(np.float32); s2=nd.map_coordinates(nd.gaussian_filter(wf,.6),[(30000-Y)/100-.5,(X+30000)/100-.5],order=1,mode='nearest')
            if i==4: wn=np.isin(z['cls'],(0,80,90) if k=='tahiti' else (0,80)).astype(np.float32); s3=nd.map_coordinates(nd.gaussian_filter(wn,.6),[(3000-Y)/10-.5,(X+3000)/10-.5],order=1,mode='nearest'); s2=np.where(np.maximum(abs(X),abs(Y))<2950,s3,s2)
            sea=st(.35,.65,s2)
        if k in ('tahiti','eastport') or (k=='galveston' and i<3):      # clouds left in the picture: put the land's own color round them there instead
            c=lin(rgb.astype(np.float32)); lum=c.mean(-1); sat=c.max(-1)-c.min(-1); cl=(lum>.16)&(sat<.5*lum) if i<4 else (lum>.6); cl=nd.binary_dilation(nd.binary_opening(cl,np.ones((3,3))),iterations=5)&(sea<.5); ok=((~cl)&(sea<.5)).astype(np.float32)
            num=sum(np.stack([nd.gaussian_filter(c[...,j]*ok,s) for j in range(3)],-1)*q for s,q in ((9,1),(40,.03),(160,.001))); den=sum(nd.gaussian_filter(ok,s)*q for s,q in ((9,1),(40,.03),(160,.001))); f=num/np.maximum(den,1e-6)[...,None]
            f*=(.8+.4*nd.gaussian_filter(np.random.default_rng(1).uniform(size=lum.shape),1.5)[...,None]*1.0); m=nd.gaussian_filter(cl.astype(np.float32),1.5)[...,None]; rgb=enc(c*(1-m)+f*m)
        if i<4:
            v=((np.arange(256)+.5)/256*2-1)*h; X,Y=np.meshgrid(v,-v); ref=bm(P[k][0]+Y,P[k][1]+X/np.cos(np.radians(P[k][0]))); c=lin(rgb.astype(np.float32)); sm=np.stack([c[...,j].reshape(256,4,256,4).mean((1,3)) for j in range(3)],-1); ls=(1-sea).reshape(256,4,256,4).mean((1,3)); lr=(ref[...,2]/np.maximum(ref[...,0],.003)<1.5)*ls
            sg=[7,16,40,70][i]; f=lambda a: np.stack([nd.gaussian_filter(a[...,j]*lr,sg) for j in range(3)],-1); q=np.clip((f(ref)+.004*nd.gaussian_filter(lr,sg)[...,None]+1e-6)/(f(sm)+.004*nd.gaussian_filter(lr,sg)[...,None]+1e-6),.35,2.4)**[1,.9,.6,.25][i]; q=np.stack([nd.zoom(q[...,j],4,order=1) for j in range(3)],-1); rgb=enc(c*q)
        im=Image.fromarray(paint(rgb,sea)); im=im.resize((768,768),Image.LANCZOS) if i==0 else im
        n=fROOT+'/sky/data/{k}{i}.webp'; im.save(n,quality=[50,54,56,58,66][i],method=6); out.append(os.path.getsize(n)//1024)
    return k,out
with cf.ProcessPoolExecutor(6) as ex:
    for r in ex.map(one,P): print(*r,sum(r[1]),flush=True)
S=Image.new('RGB',(6*320,5*320))
for a,k in enumerate(P):
    for i in range(5): S.paste(Image.open(fROOT+'/sky/data/{k}{i}.webp').resize((318,318)),(a*320,i*320))
S.save(W+'/geo/nests.jpg',quality=80)
