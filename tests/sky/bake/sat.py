# satellite pictures round a place (EOX Sentinel-2 cloudless 2016, CC BY 4.0): five nested squares, half-widths 12, 3, .75, .1875, .047 degrees of latitude, plus one of 3 km for looking at
import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import sys, math, os, numpy as np, concurrent.futures as cf, subprocess
from PIL import Image
from fetch import P
D=W+'/dl/tiles/'
def tile(z,x,y):
    p=f'{D}{z}_{x}_{y}.jpg'
    if not os.path.exists(p) or os.path.getsize(p)<100:
        for k in range(3):
            r=subprocess.run(['curl','-sS','-m','20','-o',p,f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],capture_output=True)
            if r.returncode==0 and os.path.getsize(p)>100: break
    try: return np.array(Image.open(p).convert('RGB'))
    except Exception: return np.zeros((256,256,3),np.uint8)
def crop(lat0,lon0,half,N,zmax=14):
    lats=lat0+half-(np.arange(N)+.5)/N*2*half; hl=half/math.cos(math.radians(lat0)); lons=lon0-hl+(np.arange(N)+.5)/N*2*hl
    mpp=2*half*111320/N; z=min(zmax,max(3,math.ceil(math.log2(156543*math.cos(math.radians(lat0))/mpp))))
    n=2**z; px=(lons+180)/360*n*256-.5; py=(1-np.arcsinh(np.tan(np.radians(lats)))/math.pi)/2*n*256-.5
    x0,x1=int(px.min()//256),int((px.max()+1)//256); y0,y1=int(py.min()//256),int((py.max()+1)//256)
    with cf.ThreadPoolExecutor(12) as ex: T={(x,y):ex.submit(tile,z,x%n,y) for x in range(x0,x1+1) for y in range(y0,y1+1)}
    big=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256,3),np.uint8)
    for (x,y),f in T.items(): big[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=f.result()
    PX,PY=np.meshgrid(px-x0*256,py-y0*256); a=np.clip(PX.astype(int),0,big.shape[1]-2); b=np.clip(PY.astype(int),0,big.shape[0]-2); fx=np.clip(PX-a,0,1)[...,None]; fy=np.clip(PY-b,0,1)[...,None]
    g=big.astype(np.float32); im=(g[b,a]*(1-fx)+g[b,a+1]*fx)*(1-fy)+(g[b+1,a]*(1-fx)+g[b+1,a+1]*fx)*fy
    return Image.fromarray(im.astype(np.uint8))
if __name__=='__main__':
    os.makedirs(W+'/geo/sat',exist_ok=True)
    for n in sys.argv[1:]:
        crop(*P[n],3000/111320,1000,14).save(W+f'/geo/sat/{n}-near.png')
        for k,h in enumerate([12,3,.75,.1875,.047]): crop(*P[n],h,1024).save(W+f'/geo/sat/{n}{k}.png')
        print(n,'ok')
