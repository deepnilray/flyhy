from pathlib import Path
import json,gzip,hashlib,struct,numpy as np
from PIL import Image,ImageFilter
root=Path(__file__).parent;src=root.parent/'stage/public';m=json.loads((src/'data/full-terrain-manifest.json').read_text());pack=(src/'lofoten10m.fdtpack').read_bytes();assert hashlib.sha256(pack).hexdigest()==m['packSHA256']
W=H=1600;X0=0;Y0=int((m['bounds'][3]-7546000)/10)
d=np.zeros((H,W),np.float32);active=np.zeros((H,W),bool)
for t in m['tiles']:
 if t['status']!='ready':continue
 x0,y0,x1,y1=t['core'];ax=max(x0,X0);bx=min(x1,X0+W);ay=max(y0,Y0);by=min(y1,Y0+H)
 if ax>=bx or ay>=by:continue
 b=pack[t['offset']:t['offset']+t['bytes']];assert hashlib.sha256(b).hexdigest()==t['sha256'];raw=gzip.decompress(b);magic,w,h,x,y=struct.unpack_from('<IHHii',raw);assert magic==0x32544446 and [x,y,w,h]==t['halo'];n=w*h
 z=np.frombuffer(raw,dtype='<i2',count=n,offset=16).reshape(h,w).astype(np.float32)*.25;a=np.unpackbits(np.frombuffer(raw,dtype=np.uint8,offset=16+2*n),bitorder='little')[:n].reshape(h,w).astype(bool)
 d[ay-Y0:by-Y0,ax-X0:bx-X0]=z[ay-y:by-y,ax-x:bx-x];active[ay-Y0:by-Y0,ax-X0:bx-X0]=a[ay-y:by-y,ax-x:bx-x]
# 5×5 weighted box average of valid residuals; no distant invented height.
def box(a,r=2):
 a=np.pad(a,((r,r),(r,r)),mode='edge');s=np.pad(a,((1,0),(1,0))).cumsum(0,dtype=np.float64).cumsum(1,dtype=np.float64);k=2*r+1;return s[k:,k:]-s[:-k,k:]-s[k:,:-k]+s[:-k,:-k]
cnt=box(active.astype(float));smooth=box(d*active)/np.maximum(cnt,1);relief=(d-smooth)*active*np.clip((cnt-7)/12,0,1)
# bounded visual correction, no geometry. Texture alpha is linear.
q=np.rint(128+np.clip(relief,-8,8)*4).astype(np.uint8)
# Source reflectance directly, no JPEG roundtrip. Restrict the non-opacity
# alpha channel to [96,160] to avoid fully transparent RGB decode artifacts.
a=np.stack([np.asarray(Image.open(root/f'reine-B0{i}.tif')).astype(np.float32)*.0001 for i in [4,3,2]],axis=-1);scl=np.asarray(Image.open(root/'reine-scl.tif')).repeat(2,0).repeat(2,1);valid=(scl!=0)&(scl!=1)&(scl!=3)&(scl!=8)&(scl!=9)&(scl!=10)
a=np.clip(a,0,1);a[~valid]=0;srgb=np.where(a<=.0031308,12.92*a,1.055*a**(1/2.4)-.055);rgb=np.round(255*np.clip(srgb,0,1)).astype(np.uint8)
out=Image.fromarray(np.dstack((rgb,q)),'RGBA');out.save(root/'reine-sentinel2-relief.webp',quality=92,method=6,exact=True)
print('active',int(active.sum()),'fraction',active.mean(),'residual percentiles',np.percentile(d[active],[1,5,50,95,99]),'highpass percentile',np.percentile(relief[active],[1,5,50,95,99]),'webp bytes',(root/'reine-sentinel2-relief.webp').stat().st_size)
