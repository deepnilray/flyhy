import numpy as np
from pathlib import Path
import sys
if len(sys.argv)!=3: raise SystemExit("Usage: python tools/render-loading-relief.py <scratch-directory> <output.webp>")
source=Path(sys.argv[1]); output=Path(sys.argv[2])
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
W,H=1600,1160
h=np.fromfile(source/'lofo-height.f32',dtype=np.float32).reshape(H,W)
land=np.fromfile(source/'lofo-mask.u8',dtype=np.uint8).reshape(H,W)>0
h=np.where(land,np.clip(h,0,1300),0)
y,x=np.mgrid[:H,:W];u=x/W;v=y/H
# Measured elevations and mapped coast; purely cartographic shading, not bathymetry.
smooth=gaussian_filter(h,.5)
gy,gx=np.gradient(smooth,52,52)
n=np.stack([-gx*1.8,-gy*1.8,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
light=np.array([-.64,-.40,.66]);light/=np.linalg.norm(light)
shade=(n@light);lit=np.clip(.45+.68*shade,.22,1.08)
alt=np.clip(h/950,0,1)
palette=np.array([[42,70,80],[61,87,95],[91,111,111],[139,144,132],[186,173,146]],float)
pos=np.array([0,.13,.42,.77,1.0]);base=np.stack([np.interp(alt,pos,palette[:,i]) for i in range(3)],-1)
terrain=base*lit[...,None]
# Accurate contours, 100m spacing, only land.
frac=np.abs(h/100-np.rint(h/100))
contour=np.clip((.042-frac)/.042,0,1)*(h>45)*land
terrain=terrain*(1-.20*contour[...,None])
dist=distance_transform_edt(~land)
water=np.zeros((H,W,3),float)
deep=np.array([8,20,31]);coast=np.array([19,43,55]);coastal=np.exp(-dist/10)
water[:]=deep+(coast-deep)*coastal[...,None]
water+=np.stack([3*u+2*(1-v),5*u+3*(1-v),6*u+4*(1-v)],-1)
rgb=np.where(land[...,None],terrain,water)
# A restrained paper/film grain, and map border shadow, not changed geometry.
rng=np.random.default_rng(38);grain=rng.normal(0,.75,(H,W,1));rgb+=grain
edge=np.clip(np.minimum.reduce([u,1-u,v,1-v])*18,0,1)
rgb=rgb*(.85+.15*edge[...,None])
rgb=np.clip(rgb,0,255).astype(np.uint8)
Image.fromarray(rgb).save(output,quality=87,method=6)

