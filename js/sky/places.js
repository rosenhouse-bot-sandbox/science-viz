// The six beaches. `lat`, `lon`: where the person stands. `face`: the compass direction that shows the place best (degrees).
// `show`: a landmark that no tree may hide. `mid`: the middle of its satellite pictures.
// `gauge`: size (m) and lateness (degrees) of each wave of the tide, from the tide gauge named in `from`: NOAA's published
// constants (public domain), or TICON-4 (CC BY 4.0). `hi`, `lo`: the highest and lowest the sea gets there in 19 years (m).
// `slope` and `sand`: how steep the beach is and how wide the dry part is (m).
// The numbers in `water` are how fast each color dies out in a meter of that sea, and the light it scatters back.
export const PLACES = {
  cadiz: { name: 'Cádiz, Spain', short: 'Cádiz', lat: 36.52822, lon: -6.30029, tz: 'Europe/Madrid', color: '#ffc35a', face: 88, mid: [36.529, -6.311], hi: 1.98, lo: -1.91, slope: .055, sand: 26, from: 'Cádiz',
    gauge: { M2: [1.031, 57.6], S2: [.372, 83.7], N2: [.218, 41.2], K2: [.106, 80.8], O1: [.069, 301.3], K1: [.067, 42.9], SA: [.05, 168.6], NU2: [.041, 43.7], MU2: [.038, 18.4], '2N2': [.032, 24.6], M4: [.025, 159.9], L2: [.023, 66], P1: [.022, 35.6], SSA: [.022, 75.8], T2: [.021, 68.6], Q1: [.02, 252.9], MN4: [.011, 115.3], MS4: [.009, 239.2], EP2: [.008, 355.2] },
    dry: [.62, .47, .29], wet: [.34, .24, .14], water: { die: [.75, .19, .16], back: [.010, .060, .068] }, swell: .34, wind: .8 },
  coruna: { name: 'A Coruña, Spain', short: 'A Coruña', lat: 43.38701, lon: -8.40177, tz: 'Europe/Madrid', color: '#ff8f70', face: 270, mid: [43.3838, -8.404], hi: 2.18, lo: -2.13, slope: .075, sand: 14, from: 'A Coruña',
    gauge: { M2: [1.178, 86.4], S2: [.413, 116.6], N2: [.248, 67.3], K2: [.116, 113.8], K1: [.073, 71.2], O1: [.066, 324.4], NU2: [.048, 70.9], SA: [.041, 245.1], MU2: [.041, 44.4], '2N2': [.035, 48.3], L2: [.027, 101.1], SSA: [.023, 83.9], P1: [.023, 60.9], T2: [.022, 108.6], Q1: [.021, 272.3], M4: [.012, 287.8], EP2: [.01, 18.9], M3: [.009, 318.6] },
    dry: [.52, .47, .39], wet: [.25, .215, .17], water: { die: [.62, .12, .10], back: [.005, .034, .055] }, swell: .55, wind: 1.1 },
  sydney: { name: 'Sydney, Australia', short: 'Sydney', lat: -33.85922, lon: 151.22238, tz: 'Australia/Sydney', color: '#6ad7ff', face: 300, mid: [-33.8594, 151.2225], hi: 1.10, lo: -.92, slope: .07, sand: 7, from: 'Fort Denison, Sydney',
    gauge: { M2: [.505, 307.5], K1: [.149, 329.3], S2: [.125, 321.2], N2: [.113, 299.2], O1: [.097, 300.3], P1: [.044, 326.5], SA: [.043, 52.5], K2: [.037, 309.8], Q1: [.023, 278.5], SSA: [.022, 140.6], MU2: [.021, 292.7], '2N2': [.021, 281.1], NU2: [.021, 299], L2: [.014, 307.3], J1: [.009, 346.8], T2: [.008, 340.9] },
    dry: [.66, .53, .37], wet: [.38, .29, .19], water: { die: [.70, .20, .20], back: [.006, .040, .050] }, swell: .10, wind: .7 },
  eastport: { name: 'Eastport, Maine', short: 'Eastport', lat: 44.90545, lon: -66.98431, tz: 'America/New_York', color: '#9be08a', face: 42, mid: [44.906, -66.984], hi: 3.91, lo: -4.00, slope: .095, sand: 7, from: 'Eastport',
    gauge: { M2: [2.648, 98.4], N2: [.542, 67], S2: [.415, 138.8], L2: [.157, 141], K1: [.155, 195.5], NU2: [.125, 73.6], O1: [.118, 176.3], K2: [.116, 138.3], '2N2': [.067, 44.7], M4: [.058, 84.8], LAM2: [.051, 122.4], P1: [.051, 196.4], M6: [.048, 274], T2: [.036, 115.8], MN4: [.022, 51.7], Q1: [.021, 157.9], MS4: [.018, 129.2], MU2: [.015, 166.5], SSA: [.013, 126.4], SA: [.01, 171.5], R2: [.008, 348.5] },
    dry: [.33, .315, .30], wet: [.13, .125, .115], water: { die: [.80, .32, .38], back: [.010, .036, .034] }, swell: .10, wind: .6 },
  galveston: { name: 'Galveston, Texas', short: 'Galveston', lat: 29.28866, lon: -94.78856, tz: 'America/Chicago', color: '#c9a4ff', face: 204, mid: [29.2875, -94.785], hi: .56, lo: -.78, slope: .03, sand: 42, from: 'Galveston Pleasure Pier',
    gauge: { K1: [.171, 28], O1: [.161, 20.3], M2: [.139, 276.1], SSA: [.09, 55.2], SA: [.077, 157.4], P1: [.051, 24.3], N2: [.036, 254.6], Q1: [.036, 7], S2: [.034, 267.9], S1: [.014, 327], J1: [.01, 34.5], NU2: [.008, 270.9], M4: [.006, 203.3], '2N2': [.006, 228.8], K2: [.006, 275.6], MU2: [.005, 197.1], L2: [.004, 352.1], MS4: [.004, 224.7] },
    dry: [.55, .47, .36], wet: [.31, .255, .185], water: { die: [1.1, .75, 1.0], back: [.105, .100, .062] }, swell: .32, wind: .9 },
  tahiti: { name: 'Point Venus, Tahiti', short: 'Tahiti', lat: -17.49656, lon: -149.49436, tz: 'Pacific/Tahiti', color: '#ff9ec4', face: 352, show: [-17.49553, -149.4943], mid: [-17.496, -149.495], hi: .23, lo: -.20, slope: .12, sand: 11, from: 'Papeete',
    gauge: { S2: [.072, 320.2], M2: [.061, 308.4], SA: [.032, 32.4], K2: [.022, 318.4], O1: [.015, 86.7], MF: [.01, 45.4], N2: [.007, 278.4], K1: [.006, 287], MM: [.006, 22], T2: [.005, 307.5], S1: [.004, 224.7], Q1: [.004, 75.1] },
    dry: [.085, .078, .076], wet: [.030, .028, .029], water: { die: [.42, .050, .038], back: [.004, .110, .135] }, swell: .10, wind: .6 },
};
export const ORDER = ['cadiz', 'sydney', 'eastport', 'galveston', 'coruna', 'tahiti'];
