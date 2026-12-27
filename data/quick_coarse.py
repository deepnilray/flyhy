from build_lofoten_world import *
items=tiles(BBOX,10);results=[]
def f(x):
 z,x,y=x;p=HERE/'raw'/f'{z}_{x}_{y}.pbf';url=f'https://tiles.openfreemap.org/planet/{REV}/{z}/{x}/{y}.pbf'
 try:
  a=p.read_bytes() if p.exists() else get(url,25);p.write_bytes(a);return dict(z=z,x=x,y=y,status='ok',bytes=len(a),sha256=hashlib.sha256(a).hexdigest(),url=url)
 except Exception as e:return dict(z=z,x=x,y=y,status='error',error=str(e),url=url)
with concurrent.futures.ThreadPoolExecutor(2) as pool:
 for x in pool.map(f,items):
  results.append(x);print(len(results),len(items),x['status'],flush=True);atomic_json(HERE/'coarse10_manifest.json',dict(revision=REV,bbox=BBOX,tiles=results))
