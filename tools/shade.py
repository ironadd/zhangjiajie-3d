"""Bake three terrain visibility masks, in the same order as the day presets.
RGB channels store noon, sunrise and evening. Pixel rows point south.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

root = Path(__file__).resolve().parents[1]
terrain = np.fromfile(root/'public'/'terrain.bin', dtype='<i2').astype('f').reshape(1537,1537)/4
sun = [(-.61,.75,.65), (.73,.135,.67), (-.95,.14,.26)]


def mask(x, y, z):
    horizon = np.full(terrain.shape,-10,dtype='f')
    for n in np.unique(np.round(np.geomspace(3,420,65)).astype(int)):
        dx, dz = round(x*n), round(z*n)
        distance = np.hypot(dx,dz)*24
        # Match the sunward window with the corresponding unshifted pixels.
        def span(a):
            return slice(max(0,a),min(1537,1537+a))
        here = span(-dz),span(-dx)
        there = span(dz),span(dx)
        tangent = (terrain[there]-terrain[here])/distance
        np.maximum(horizon[here], tangent, out=horizon[here])
    visible = np.clip(.5+(y/np.hypot(x,z)-horizon)*7.,0,1)
    return (gaussian_filter(visible,.87)*255).astype('uint8')


img=Image.fromarray(np.stack([mask(*v) for v in sun],axis=-1))
img.resize((769,769),Image.Resampling.BILINEAR).save(root/'public'/'shade.png',optimize=True)
