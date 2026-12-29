from pathlib import Path
from PIL import Image
import numpy as np,hashlib,json
import argparse
args=argparse.ArgumentParser();args.add_argument('asset_root',type=Path,help='Pinned CC0 mirror vendor directory');args.add_argument('output_dir',type=Path);a=args.parse_args()
r=a.asset_root;out=a.output_dir;out.mkdir(parents=True,exist_ok=True)
def rgb(p,n):
 return np.asarray(Image.open(p).convert('RGB').resize((n,n),Image.Resampling.LANCZOS),dtype=np.float32)/255
def grey(p,n):
 return np.asarray(Image.open(p).convert('L').resize((n,n),Image.Resampling.LANCZOS),dtype=np.float32)/255
def linear(a):return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def quant(a):return np.round(np.clip(a,0,1)*255).astype(np.uint8)
def robust(x):lo,hi=np.percentile(x,[2,98]);return np.clip((x-lo)/max(hi-lo,1e-5),0,1)
sources={}
def record(p):sources[str(p.relative_to(r))]=hashlib.sha256(p.read_bytes()).hexdigest()
def pack(color,height,name,n=512):
 c=rgb(color,n);h=grey(height,n);h=.2+.6*robust(h)
 data=quant(np.concatenate((c,h[:,:,None]),axis=2))
 Image.fromarray(data,'RGBA').save(out/name,format='WEBP',quality=85,method=6,exact=True)
 record(color);record(height)
grass=r/'ambientcg/Grass004'
pack(grass/'Grass004_1K-JPG_Color.jpg',grass/'Grass004_1K-JPG_Displacement.jpg','turf-photo.webp',n=256)
moor=r/'polyhaven/rocky_terrain_02'
pack(moor/'rocky_terrain_02_diffuse_1k.jpg',moor/'rocky_terrain_02_displacement_1k.jpg','moor-photo.webp')
rock=r/'polyhaven/aerial_rocks_02';n=256
files=[rock/f'aerial_rocks_02_{x}_1k.jpg' for x in ['diffuse','displacement','ao']]
for p in files:record(p)
c=linear(rgb(files[0],n));h=grey(files[1],n);ao=grey(files[2],n)
luma=np.dot(c,[.2126,.7152,.0722])
# Existing terrain shader expects bounded height, crevice depth, mineral shade, lichen potential.
# Photograph-derived maps preserve local relief instead of generative cellular patterns.
rh=robust(h);height=np.clip(.46+(rh-rh.mean())*.56,.08,.88)
cavity=robust(1-ao);grad=np.hypot(np.roll(rh,1,0)-np.roll(rh,-1,0),np.roll(rh,1,1)-np.roll(rh,-1,1))
fracture=np.clip(.60*cavity+.40*robust(grad),0,1)
mineral=.29+.52*robust(luma)
green=robust((c[:,:,1]-c[:,:,2])/(.04+c[:,:,0]))
lichen=np.clip(green*.78+.12*(1-fracture),0,1)
Image.fromarray(quant(np.stack([height,fracture,mineral,lichen],axis=2)),'RGBA').save(out/'rock-relief.png',optimize=True)
res={"sources":sources,"license":"CC0-1.0","upstream":["https://ambientcg.com/a/Grass004","https://polyhaven.com/a/rocky_terrain_02","https://polyhaven.com/a/aerial_rocks_02"],"mirror":"https://github.com/OmniTender-Systems/game-visual-assets/tree/8d5e1881b519d2f1f7573cebf9a86798067d149a","outputs":{}}
for p in out.iterdir():
 if p.suffix in ['.png','.webp']:res['outputs'][p.name]={"bytes":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest()}
(out/'PROVENANCE.json').write_text(json.dumps(res,indent=2)+'\n')
print(res['outputs'])
