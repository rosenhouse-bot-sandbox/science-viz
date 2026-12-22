# How the data for Sun, Earth and Moon was made

These scripts are kept as a record. The site does not run them, and its tests do not need them. They need Python 3 with numpy, scipy, scikit-image, Pillow, rasterio, pyerfa and jplephem.

Set `SKY_WORK` to a working folder. The scripts read what they download from it and keep what they have worked out in it.

| Script | What it makes | From |
| --- | --- | --- |
| `orbits_fit.py`, `orbits_moon.py`, `orbits_sun.py`, `orbits_write.py` | the numbers in `js/sky/series.js` | JPL's `de440s.bsp` |
| `reference.py` | `tests/sky/reference.json` | DE440, NASA's eclipse catalogs, NOAA's tide predictions |
| `fetch.py` | height and land class round each beach | Copernicus DEM GLO-30, ESA WorldCover 2021 |
| `land.py` | `sky/data/<place>.bin` | what `fetch.py` saved, and the shape of each beach in `js/sky/places.js` |
| `person.py` | `sky/data/person.bin` | a few round solids blended together |
| `sat.py`, `wcmask.py`, `nests.py` | `sky/data/<place>0.webp` to `<place>4.webp` | Sentinel-2 cloudless 2016 by EOX, ESA WorldCover |
| `tex.py` | `day1`, `day7`, `night`, `moon` and `moonn.webp` | NASA's Blue Marble, Black Marble and LRO maps |

`stars.bin` holds the stars brighter than magnitude 6: direction, magnitude and color.
