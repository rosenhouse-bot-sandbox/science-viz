import os; W=os.environ.get('SKY_WORK','work'); ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))      # the working folder, and this repository
import json
L,B,R,S=[json.load(open(W+'/fit/{x}.json')) for x in ('lon','lat','dist','sun')]
def f(x,n): s=f'{x:.{n}f}'.rstrip('0').rstrip('.') if '.' in f'{x:.{n}f}' else f'{x:.{n}f}'; s=s.replace('0.','.',1) if s.startswith('0.') else s.replace('-0.','-.',1) if s.startswith('-0.') else s; return s or '0'
def tab(rows,ni,n,per=9):
    c=[','.join(str(int(x)) for x in r[:ni])+','+','.join(f(x,n) for x in r[ni:]) for r in rows]; return '[\n  '+',\n  '.join(', '.join(c[i:i+per]) for i in range(0,len(c),per))+']'
def part(o,n): return '{ base: ['+', '.join(f(x,n+2) for x in o['base'])+f'],\n  terms: {tab(o["terms"],4,n)},\n  planets: {tab(o["planets"],6,n,6)} }}'
s='''// Where the Sun and the Moon are, as sums of sines. The numbers were fitted (tests/sky/fit/) to NASA JPL's DE440 ephemeris
// from 1990 to 2060, as seen from Earth's center, in the mean ecliptic and equinox of the date. astro.js adds them up.
// Lengths of arc are in seconds of arc, distances in km.

// The Moon. Each term: how many times the angles D, M, M' and F go in (Moon from Sun, Sun from its nearest point, Moon from
// its nearest point, Moon from the crossing of the two planes), then the size. Longitude and latitude go with the sine,
// distance with the cosine. The planets' terms: Venus, Earth, Jupiter, D, M', F, then the sine's size and the cosine's.
'''
s+='export const MOON_LON = '+part(L,3)+';\nexport const MOON_LAT = '+part(B,3)+';\nexport const MOON_DIST = '+part(R,2)+';\n\n'
s+='// The Sun. Base: constant, T, T squared, then sine, cosine, T sine and T cosine of Earth\'s longitude, and the same of twice it.\n// Terms: Venus, Earth, Mars, Jupiter, Saturn, D, then the sine\'s size and the cosine\'s.\n'
for k,n in (('lon',3),('lat',3),('dist',0)): s+=f"export const SUN_{k.upper()} = {{ base: [{', '.join(f(x,n+2) for x in S[k]['base'])}],\n  terms: {tab(S[k]['terms'],6,n,6)} }};\n"
s+='''
// The planets' orbits: JPL's approximate elements for 1800 to 2050 (https://ssd.jpl.nasa.gov/planets/approx_pos.html).
// Half the long axis (AU), eccentricity, tilt, mean longitude, longitude of the nearest point, longitude of the node (degrees), and
// how much each changes in a century.
export const PLANETS = {
  Mercury: [[.38709927, .20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [.00000037, .00001906, -.00594749, 149472.67411175, .16047689, -.12534081]],
  Venus: [[.72333566, .00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [.0000039, -.00004107, -.0007889, 58517.81538729, .00268329, -.27769418]],
  Mars: [[1.52371034, .0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [.00001847, .00007882, -.00813131, 19140.30268499, .44441088, -.29257343]],
  Jupiter: [[5.202887, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-.00011607, -.00013253, -.00183714, 3034.74612775, .21252668, .20469106]],
  Saturn: [[9.53667594, .05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-.0012506, -.00050991, .00193609, 1222.49362201, -.41897216, -.28867794]],
  Uranus: [[19.18916464, .04725744, .77263783, 313.23810451, 170.9542763, 74.01692503], [-.00196176, -.00004397, -.00242939, 428.48202785, .40805281, .04240589]],
  Neptune: [[30.06992276, .00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [.00026291, .00005105, .00035372, 218.45945325, -.32241464, -.00508664]],
};
'''
open(ROOT+'/js/sky/series.js','w').write(s); print(len(s))
