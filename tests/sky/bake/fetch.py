# real shapes of the land round each place: Copernicus GLO-30 heights and ESA WorldCover classes, resampled to squares centered on the spot
import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import sys, math, numpy as np, rasterio, os
from rasterio.windows import from_bounds
from rasterio.enums import Resampling
os.environ['AWS_NO_SIGN_REQUEST']='YES'; os.environ['GDAL_DISABLE_READDIR_ON_OPEN']='EMPTY_DIR'; os.environ['CURL_CA_BUNDLE']=os.path.expanduser('~/.ccr/ca-bundle.crt')
P={'cadiz':(36.5290,-6.3110),'coruna':(43.3838,-8.4040),'sydney':(-33.8594,151.2225),'eastport':(44.9060,-66.9840),'galveston':(29.2875,-94.7850),'tahiti':(-17.4960,-149.4950)}
def dem(lat,lon): 
    a,o=math.floor(lat),math.floor(lon); n=f"Copernicus_DSM_COG_10_{'N' if a>=0 else 'S'}{abs(a):02d}_00_{'E' if o>=0 else 'W'}{abs(o):03d}_00_DEM"; return f'/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif'
def wc(lat,lon):
    a,o=math.floor(lat/3)*3,math.floor(lon/3)*3; return f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{'N' if a>=0 else 'S'}{abs(a):02d}{'E' if o>=0 else 'W'}{abs(o):03d}_Map.tif"
def grid(name,half,N,src,order):
    lat0,lon0=P[name]; k=111320.; y=(np.arange(N)+.5)/N*2*half-half; lat=lat0-y/k; lon=lon0+y/(k*math.cos(math.radians(lat0)))   # row 0 is north
    out=np.zeros((N,N),np.float32); LO,LA=np.meshgrid(lon,lat); step=1 if src is dem else 3
    keys={(math.floor(a/step)*step,math.floor(o/step)*step) for a in (lat[0],lat[-1]) for o in (lon[0],lon[-1])}
    for a,o in keys:
        try: d=rasterio.open(src(a+.1,o+.1))
        except Exception as e: print(name,'no tile',a,o,str(e)[:80]); continue
        m=(np.floor(LA/step)*step==a)&(np.floor(LO/step)*step==o); 
        if not m.any(): continue
        w=from_bounds(LO[m].min()-.002,LA[m].min()-.002,LO[m].max()+.002,LA[m].max()+.002,d.transform).round_offsets().round_lengths().intersection(rasterio.windows.Window(0,0,d.width,d.height))
        px=2*half/N; native=30 if src is dem else 10; f=max(1,int(px/native)); A=d.read(1,window=w,out_shape=(int(w.height)//f,int(w.width)//f),resampling=Resampling.average if src is dem else Resampling.mode).astype(np.float32)
        t=d.window_transform(w); c=(LO[m]-t.c)/t.a/f-.5; r=(LA[m]-t.f)/t.e/f-.5
        from scipy.ndimage import map_coordinates
        out[m]=map_coordinates(A,[r,c],order=order,mode='nearest')
    return out
if __name__=='__main__':
    for n in sys.argv[1:]:
        np.savez_compressed(W+f'/geo/{n}.npz',near=grid(n,3000,600,dem,1),far=grid(n,30000,600,dem,1),cls=grid(n,3000,600,wc,0),clsfar=grid(n,30000,600,wc,0)); print(n,'ok')
