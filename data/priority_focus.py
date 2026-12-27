from build_lofoten_world import *
focus={k:FOCUS[k]for k in ['Leknes and airport','Reine','Hamnoy Sakrisoy','Gravdal']}
d={}
for name,b in focus.items():
 for k in tiles(b,14):d.setdefault(k,[]).append(name)
def f(item):
 (z,x,y),districts=item;p=HERE/'raw'/f'{z}_{x}_{y}.pbf';url=f'https://tiles.openfreemap.org/planet/{REV}/{z}/{x}/{y}.pbf'
 try:
  a=p.read_bytes() if p.exists() else get(url,25);p.write_bytes(a);return dict(z=z,x=x,y=y,status='ok',bytes=len(a),sha256=hashlib.sha256(a).hexdigest(),districts=districts,url=url)
 except Exception as e:return dict(z=z,x=x,y=y,status='error',error=str(e),districts=districts,url=url)
results=[]
with concurrent.futures.ThreadPoolExecutor(4) as pool:
 for x in pool.map(f,d.items()):
  results.append(x);print(len(results),len(d),x['status'],flush=True);atomic_json(HERE/'priority_manifest.json',dict(revision=REV,bbox=BBOX,focus=focus,tiles=results))
