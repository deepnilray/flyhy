"""V1 visual-only actual Kartverket N50 Kystkontur line distances.
No new terrain heights, signed classification or collision data.
North-up projected EPSG:25833 / south-up texture; 10m cells, cap72m.
"""
from pathlib import Path
import gzip,hashlib,json,zipfile,xml.etree.ElementTree as ET
import numpy as np
root=Path(__file__).parent; E0,N0,W,H,STEP,CAP=417800,7534000,1000,1000,10,72.
d=np.full((H,W),CAP,np.float32);sources=[];nseg=0;localSeg=0
for f in [root/'Moskenes-N50.zip',root/'Flakstad-N50.zip']:
 with zipfile.ZipFile(f) as z:
  name=next(n for n in z.namelist() if 'Arealdekke' in n);raw=z.read(name);tree=ET.fromstring(raw);features=[x for x in tree.iter() if x.tag.split('}')[-1]=='Kystkontur'];cnt=0
  for item in features:
   for pos in item.iter():
    if pos.tag.split('}')[-1]!='posList':continue
    arr=np.fromstring(pos.text,sep=' ').reshape(-1,2)
    for a,b in zip(arr[:-1],arr[1:]):
     dx,dy=b-a;l2=dx*dx+dy*dy;cnt+=1;nseg+=1
     if l2<1e-10:continue
     ix0=max(0,int(np.floor((min(a[0],b[0])-CAP-E0)/STEP-.5)));ix1=min(W-1,int(np.ceil((max(a[0],b[0])+CAP-E0)/STEP-.5)))
     iy0=max(0,int(np.floor((min(a[1],b[1])-CAP-N0)/STEP-.5)));iy1=min(H-1,int(np.ceil((max(a[1],b[1])+CAP-N0)/STEP-.5)))
     if ix0>ix1 or iy0>iy1:continue
     localSeg+=1;xs=E0+(np.arange(ix0,ix1+1)+.5)*STEP;ys=N0+(np.arange(iy0,iy1+1)+.5)*STEP;X,Y=np.meshgrid(xs,ys);t=np.clip(((X-a[0])*dx+(Y-a[1])*dy)/l2,0,1);dist=np.hypot(X-(a[0]+t*dx),Y-(a[1]+t*dy));q=d[iy0:iy1+1,ix0:ix1+1];np.minimum(q,dist,out=q)
  sources.append(dict(file=name,sha256=hashlib.sha256(raw).hexdigest(),features=len(features),segments=cnt))
q=np.rint(np.clip(d/CAP,0,1)*255).astype(np.uint8);raw=q.tobytes();p=root/'reine-coast-distance-10m.gz';p.write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
m=dict(width=W,height=H,minE=E0,minN=N0,span=STEP*W,step=STEP,cap=CAP,orientation='south-up',sources=sources,segments=nseg,localSegments=localSeg,near72m=int((q<255).sum()),near10m=int((d<10).sum()),maxQuantizationErrorM=float(np.max(np.abs(q.astype(float)*CAP/255-d))),rawSha256=hashlib.sha256(raw).hexdigest(),gzipSha256=hashlib.sha256(p.read_bytes()).hexdigest(),gzipBytes=p.stat().st_size,rawBytes=len(raw))
(root/'reine-coast-distance-10m.json').write_text(json.dumps(m,indent=2));print(json.dumps(m,indent=2))
