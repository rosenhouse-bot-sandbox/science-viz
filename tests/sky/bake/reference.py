import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import numpy as np, json, re, datetime
d0=np.load(W+'/fit/samples.npz'); d={'S':d0['moon'],'M':d0['sun']}
jd=d0['jd']; i=np.flatnonzero((jd>2451545)&(jd<2469807)); i=i[np.linspace(0,len(i)-1,48).astype(int)]
R=180/np.pi; jpl=[[round(float(jd[k]),6)]+[round(float(x),6) for x in (d['S'][0,k]*R%360,d['S'][1,k]*R,d['S'][2,k],d['M'][0,k]*R%360,d['M'][1,k]*R,d['M'][2,k])] for k in i]
Mo='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()
def rd(f):
    out=[]
    for l in open(f,encoding='latin1'):
        l=re.sub(r'<[^>]*>','',l); m=re.match(r'^\s*\d{5}\s+(20\d\d) (\w{3}) (\d\d)\s+(\d\d):(\d\d):(\d\d)\s+(-?\d+)\s+-?\d+\s+\d+\s+(\S+)',l)
        if m and 2020<=int(m[1])<=2049: t=datetime.datetime(int(m[1]),Mo.index(m[2])+1,int(m[3]),int(m[4]),int(m[5]),int(m[6])); out.append([t.isoformat(),m[8][0]])      # terrestrial time
    return out
sun=rd(W+'/nasa/SE2001-2100.html'); moon=rd(W+'/nasa/LE2001-2100.html')
tides={}
for k,s in (('eastport',8410140),('galveston',8771510),('tahiti',1732417)):
    tides[k]=[]
    for f in ('noaa','noaab'): p=json.load(open(W+f'/f/{f}-{s}.json'))['predictions']; tides[k]+=[[q['t'].replace(' ','T')+'Z',float(q['v'])] for q in p[::37]]
o={'about':'Saved from others, to check js/sky against. jpl: Julian date (TDB); the Sun\'s apparent longitude, latitude (degrees, mean ecliptic and equinox of date) and distance (km); then the Moon\'s; from JPL DE440. sun, moon: greatest eclipse (Terrestrial Time) and type, from NASA\'s Five Millennium Catalogs (Espenak and Meeus). tides: predicted height above mean sea level (m) by NOAA CO-OPS.','jpl':jpl,'sun':sun,'moon':moon,'tides':tides}
s=json.dumps(o,separators=(',',':')); s=s.replace('],[','],\n['); open(ROOT+'/tests/sky/reference.json','w').write(s+'\n'); print(len(s),len(jpl),len(sun),len(moon),{k:len(v) for k,v in tides.items()}, sun[:2], jpl[0])
