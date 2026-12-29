"""Build a seamless noise tile. Channels contain two surface scales and a fissure mask."""
from PIL import Image
import numpy as np
from scipy.ndimage import zoom
from pathlib import Path
rng=np.random.default_rng(20261229)
def cloud(scale):
    q=rng.normal(size=(scale,scale))
    return zoom(q,1024/scale,mode='grid-wrap',order=3,grid_mode=True)
a,b,c,d,e,f,g,h=[cloud(n) for n in [8,16,32,64,128,256,512,1024]]
vein=np.abs(a+.45*b+.22*c+.1*d+.05*e)
rock=np.clip(vein,0,.34)*1.6+(c*.25+d*.2+e*.2+f*.18+g*.16+h*.14)
ground=a*.3+b*.24+c*.19+d*.12+e*.1+g*.05
fine=np.abs(e+f*.53+g*.27+h*.2)
tile=np.stack([.5+ground*.38,.37+rock*.34,.14+fine*.32],-1)
Image.fromarray((np.clip(tile,0,1)*255).astype(np.uint8)).save(Path(__file__).resolve().parents[1]/'public/stone.png',optimize=True)
