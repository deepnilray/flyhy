"""Derive a measured Helle Sentinel crop and surveyed 10m terrain alpha.
Inputs: same-date Sentinel S2C_33WVR_20250716_0_L2A (primary) and _1_L2A
secondary, cropped B04/B03/B02 1600² and SCL 800². Public Copernicus data.
No super-resolution or copied proprietary imagery.
"""
from pathlib import Path
import argparse, json, gzip, hashlib, struct
import numpy as np
from PIL import Image
p=argparse.ArgumentParser()
p.add_argument('--source',type=Path,default=Path(__file__).parent)
p.add_argument('--terrain',type=Path,required=True)
p.add_argument('--output',type=Path,required=True)
a=p.parse_args()
root=a.source; src=a.terrain
W=H=1600;minE=478000;maxN=7578000
m=json.loads((src/'data/full-terrain-manifest.json').read_text())
pack=(src/'lofoten10m.fdtpack').read_bytes()
assert hashlib.sha256(pack).hexdigest()==m['packSHA256']
X0=(minE-m['bounds'][0])//10; Y0=(m['bounds'][3]-maxN)//10
assert m['bounds'][0]+10*X0==minE and m['bounds'][3]-10*Y0==maxN
assert minE+W*10<=m['bounds'][2] and maxN-H*10>=m['bounds'][1]
d=np.zeros((H,W),np.float32);active=np.zeros((H,W),bool);tiles=[]
for t in m['tiles']:
 if t['status']!='ready':continue
 x0,y0,x1,y1=t['core']; ax=max(x0,X0);bx=min(x1,X0+W);ay=max(y0,Y0);by=min(y1,Y0+H)
 if ax>=bx or ay>=by:continue
 b=pack[t['offset']:t['offset']+t['bytes']];assert hashlib.sha256(b).hexdigest()==t['sha256']
 raw=gzip.decompress(b);magic,w,h,x,y=struct.unpack_from('<IHHii',raw);assert magic==0x32544446 and [x,y,w,h]==t['halo'];n=w*h
 z=np.frombuffer(raw,dtype='<i2',count=n,offset=16).reshape(h,w).astype(np.float32)*.25
 valid=np.unpackbits(np.frombuffer(raw,dtype=np.uint8,offset=16+2*n),bitorder='little')[:n].reshape(h,w).astype(bool)
 d[ay-Y0:by-Y0,ax-X0:bx-X0]=z[ay-y:by-y,ax-x:bx-x];active[ay-Y0:by-Y0,ax-X0:bx-X0]=valid[ay-y:by-y,ax-x:bx-x]
 tiles.append(t['sha256'])
def box(x,r=2):
 x=np.pad(x,((r,r),(r,r)),mode='edge');s=np.pad(x,((1,0),(1,0))).cumsum(0,dtype=np.float64).cumsum(1,dtype=np.float64);k=2*r+1
 return s[k:,k:]-s[:-k,k:]-s[k:,:-k]+s[:-k,:-k]
cnt=box(active.astype(float));smooth=box(d*active)/np.maximum(cnt,1)
relief=(d-smooth)*active*np.clip((cnt-7)/12,0,1)
q=np.rint(128+np.clip(relief,-8,8)*4).astype(np.uint8)
def read(prefix):
 rgb=np.stack([np.asarray(Image.open(root/f'{prefix}B0{i}.tif')).astype(np.float32)*.0001 for i in [4,3,2]],axis=-1)
 scl=np.asarray(Image.open(root/f'{prefix}SCL.tif'))
 assert rgb.shape==(H,W,3) and scl.shape==(H//2,W//2)
 valid=(~np.isin(scl,[0,1,3,8,9,10])).repeat(2,0).repeat(2,1)
 return rgb,valid
primary,v0=read('0-');secondary,v1=read('')
fill=~v0&v1;valid=v0|v1
rgb=np.where(fill[:,:,None],secondary,primary)
# Only 56 pixels are masked by both sources. Nearest observed RGB padding
# prevents dark mipmap fringes; alpha64 explicitly excludes those cells
# from actual-photo shading, retaining the existing measured base image.
for y,x in np.argwhere(~valid):
 found=False
 for r in range(1,9):
  y0=max(0,y-r);y1=min(H,y+r+1);x0=max(0,x-r);x1=min(W,x+r+1)
  yy,xx=np.where(valid[y0:y1,x0:x1])
  if len(yy):
   dist=(yy+y0-y)**2+(xx+x0-x)**2;j=np.argmin(dist)
   rgb[y,x]=rgb[yy[j]+y0,xx[j]+x0];found=True;break
 assert found
q[~valid]=64
rgb=np.clip(rgb,0,1);srgb=np.where(rgb<=.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)
rgb=np.rint(255*np.clip(srgb,0,1)).astype(np.uint8)
out=Image.fromarray(np.dstack((rgb,q)),'RGBA')
out.save(a.output,quality=92,method=6,exact=True)
decoded=np.asarray(Image.open(a.output));assert np.array_equal(decoded[:,:,3],q)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
report={'bounds':[minE,maxN-H*10,minE+W*10,maxN],'size':[W,H],'nativeSpacingM':10,'primaryValid':int(v0.sum()),'secondaryFill':int(fill.sum()),'valid':int(valid.sum()),'masked':int((~valid).sum()),'surveyActive':int(active.sum()),'surveyTiles':len(tiles),'reliefPercentilesM':np.percentile(relief[active],[1,5,50,95,99]).tolist(),'alphaRange':[int(q.min()),int(q.max())],'alphaExactDecoded':True,'terrainPackSHA256':m['packSHA256'],'surveyTileSHA256':tiles,'inputSHA256':{p.name:sha(p) for p in sorted(root.glob('*.tif'))},'outputSHA256':sha(a.output),'outputBytes':a.output.stat().st_size}
print(json.dumps(report,indent=2))
