"""Build a 24 m, quarter-metre resolution terrain.bin from Copernicus GLO-30.
python tools/terrain.py [optional tile cache directory]. Requires NumPy and Pillow.
Each sample is a post, including the west and north sides of the COG tile.
The derived terrain retains the data licence and attribution in public/DATA.txt.
"""
from pathlib import Path
from urllib.request import urlopen
import hashlib, math, sys, time, shutil, os
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / '.dem-cache'
CACHE.mkdir(exist_ok=True, parents=True)
LAT, LON, DATUM = 29.34519, 110.43722, 1000
SPACING, RADIUS = 24, 18432
north_scale = 111100
east_scale = 111320 * math.cos(math.radians(LAT))

def read_tile(lat, lon):
    prefix = f'N{lat:02d}_00_E{lon:03d}_00'
    name = f'Copernicus_DSM_COG_10_{prefix}_DEM'
    item = CACHE / f'N{lat:02d}E{lon:03d}.tif'
    partial = item.with_suffix(f'.{os.getpid()}.part')
    for i in range(4):
        try:
            source = item
            if i or not item.is_file():
                host = ['s3.amazonaws.com','s3.eu-central-1.amazonaws.com'][i % 2]
                url = f'https://copernicus-dem-30m.{host}/{name}/{name}.tif'
                print('Reading', name, flush=True)
                with urlopen(url, timeout=125) as src, partial.open('wb') as out:
                    shutil.copyfileobj(src, out, 1024*1024)
                source = partial
            with Image.open(source) as im:
                if im.size != (3600, 3600): raise ValueError(f'Unexpected dimensions {im.size}')
                a = np.array(im, dtype=np.float32)
                if not np.isfinite(a).all() or a.min() < -900: raise ValueError('Invalid height')
            if source == partial: source.replace(item)
            return a
        except Exception as err:
            if i == 3: raise
            print(err, flush=True)
            time.sleep(2**i)

axis = np.arange(-RADIUS, RADIUS+1, SPACING)
lat = LAT - axis/north_scale
lon = LON + axis/east_scale
north = math.ceil(lat.max())
south = math.floor(lat.min()-1/3600)
west = math.floor(lon.min())
east = math.ceil(lon.max()+1/3600)
terrain = np.empty(((north-south)*3600, (east-west)*3600), dtype=np.float32)
for n in range(south,north):
    for e in range(west,east):
        row, col = (north-n-1)*3600, (e-west)*3600
        terrain[row:row+3600, col:col+3600] = read_tile(n, e)
u, v = (lon-west)*3600, (north-lat)*3600
i, j = u.astype(int), v.astype(int)[:,None]
a, b = u-i, v[:,None]-j
h = (1-b)*((1-a)*terrain[j,i]+a*terrain[j,i+1]) + b*((1-a)*terrain[j+1,i]+a*terrain[j+1,i+1])
out = np.rint((h-DATUM)*4)
if out.min() < -32768 or out.max() > 32767 or out.shape != (1537,1537): raise ValueError('Invalid grid')
dest = ROOT/'public'/'terrain.bin'
dest.parent.mkdir(parents=True, exist_ok=True)
out.astype('<i2').tofile(dest)
print(ROOT.name, round(h.min()), round(h[768,768]), round(h.max()), hashlib.sha256(dest.read_bytes()).hexdigest(), flush=True)
