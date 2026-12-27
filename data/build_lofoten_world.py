#!/usr/bin/env python3
"""Bounded offline OSM regional extract. Overpass or documented pinned MVT fallback.
Source data ODbL 1.0; never invent missing geography. Run from any path.
"""
import argparse,base64,collections,concurrent.futures,gzip,hashlib,json,math,pathlib,time,urllib.request,urllib.parse
HERE=pathlib.Path(__file__).resolve().parent
BASE=HERE.parent/'flyhy_v13_integrated'
BBOX=(67.88,13.00,68.30,14.75)
E0,N0=486288.521882,7569949.741299
REV='20261220_080001_pt'
UA='Flyhy offline open-data Norway prototype, bounded regional extract'
FOCUS={
 'Leknes and airport':(68.120,13.51,68.185,13.66),
 'Reine':(67.923,13.047,67.958,13.127),
 'Gravdal':(68.105,13.48,68.142,13.56),
 'Hamnoy Sakrisoy':(67.943,13.100,67.976,13.166),
 'Moskenes Sorvagen':(67.88,13.00,67.930,13.084),
 'Ramberg Fredvang':(68.059,13.105,68.105,13.23),
 'Napp':(68.112,13.376,68.145,13.469),
 'Stamsund':(68.108,13.78,68.143,13.88),
 'Bostad':(68.224,13.710,68.267,13.812),
 'Gimsoy':(68.263,14.08,68.30,14.19)}
def tiles(b,z):
 def t(lat,lon):return int((lon+180)/360*2**z),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**z)
 a,b,c,d=b;x0,y0=t(c,b);x1,y1=t(a,d)
 return [(z,x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]
def get(url,timeout=35):
 req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept-Encoding':'gzip'})
 with urllib.request.urlopen(req,timeout=timeout) as r:raw=r.read()
 return gzip.decompress(raw) if raw[:2]==b'\x1f\x8b' else raw
def atomic_json(path,v):
 tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(v,ensure_ascii=False,indent=2));tmp.replace(path)
def old_tiles():
 m=json.loads((BASE/'tile_manifest.json').read_text())
 return {(14,t['x'],t['y']) for t in m['tiles'] if t['status']=='ok'}
def fallback_fetch(workers=4):
 path=HERE/'raw';path.mkdir(exist_ok=True);old=old_tiles()
 planned={}
 for name,b in FOCUS.items():
  for key in tiles(b,14):
   if key not in old:planned.setdefault(key,[]).append(name)
 # Focus first, then broad lower-zoom regional roads/landcover.
 for key in tiles(BBOX,12):planned.setdefault(key,[]).append('regional zoom12')
 def one(item):
  (z,x,y),districts=item;p=path/f'{z}_{x}_{y}.pbf';url=f'https://tiles.openfreemap.org/planet/{REV}/{z}/{x}/{y}.pbf'
  er=''
  for attempt in range(2):
   try:
    raw=p.read_bytes() if p.exists() else get(url,25)
    if not raw or raw.startswith(b'<'):raise ValueError('empty or HTML response')
    p.write_bytes(raw)
    return dict(z=z,x=x,y=y,status='ok',bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest(),districts=districts,url=url)
   except Exception as e:
    er=str(e)
    if attempt==0:time.sleep(1.5)
  return dict(z=z,x=x,y=y,status='error',error=er,districts=districts,url=url)
 manifest=HERE/'tile_manifest_v15.json';results=[]
 with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
  jobs=[pool.submit(one,item) for item in planned.items()]
  for job in concurrent.futures.as_completed(jobs):
   r=job.result();results.append(r)
   if len(results)%10==0 or r['status']!='ok':
    print('tiles',len(results),'/',len(jobs),r['z'],r['status'],flush=True)
   atomic_json(manifest,dict(revision=REV,bbox=BBOX,focus=FOCUS,planned=len(jobs),old_preserved=sorted(old),tiles=results))
 print('OK',sum(r['status']=='ok' for r in results),'of',len(jobs),flush=True)
def overpass_fetch(endpoint,timeout=90):
 # Sequential disjoint chunks. Server returns complete way geometries crossing each bbox.
 # Relations carry member geometry; merge/dedupe by element type/id when packing.
 a,b,c,d=BBOX;rows,cols=3,5;records=[]
 for i in range(rows):
  for j in range(cols):
   box=(a+(c-a)*i/rows,b+(d-b)*j/cols,a+(c-a)*(i+1)/rows,b+(d-b)*(j+1)/cols)
   p=HERE/'raw'/f'overpass_{i}_{j}.json'
   if p.exists():raw=p.read_bytes()
   else:
    bb=','.join(map(str,box))
    selectors=['way["building"]','relation["building"]','way["highway"]','way["railway"]','way["aeroway"]','relation["aeroway"]','nwr["natural"~"^(water|wood|coastline)$"]','nwr["landuse"~"^(forest|reservoir|grass|meadow)$"]','way["waterway"]','nwr["place"]','nwr["aeroway"="aerodrome"]']
    q='[out:json][timeout:60];('+''.join(s+'('+bb+');' for s in selectors)+');out geom;'
    url=endpoint+'?'+urllib.parse.urlencode({'data':q})
    try:raw=get(url,timeout);data=json.loads(raw)
    except Exception as e:
     records.append(dict(bbox=box,status='error',error=str(e)));atomic_json(HERE/'overpass_manifest.json',dict(endpoint=endpoint,bbox=BBOX,chunks=records));print('Overpass failed',box,e,flush=True);return False
    if data.get('remark') or 'elements' not in data:
     records.append(dict(bbox=box,status='error',error=data.get('remark','no elements')));atomic_json(HERE/'overpass_manifest.json',dict(endpoint=endpoint,bbox=BBOX,chunks=records));return False
    p.write_bytes(raw);time.sleep(2)
   records.append(dict(bbox=box,status='ok',bytes=len(raw),sha256=hashlib.sha256(raw).hexdigest()))
   atomic_json(HERE/'overpass_manifest.json',dict(endpoint=endpoint,bbox=BBOX,chunks=records));print('Overpass ok',i,j,len(raw),flush=True)
 return True

def pack_tiles():
 from osgeo import gdal,ogr,osr
 gdal.UseExceptions()
 def srs(code):
  s=osr.SpatialReference();s.ImportFromEPSG(code);s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER);return s
 T=osr.CoordinateTransformation(srs(3857),srs(32633));LL=osr.CoordinateTransformation(srs(32633),srs(4326));F=osr.CoordinateTransformation(srs(4326),srs(3857))
 def xy(pt):return [round((pt[0]-E0)*10),round((pt[1]-N0)*10)]
 def ring(g):
  p=[xy(g.GetPoint(i))for i in range(g.GetPointCount())];q=[]
  for x in p:
   if not q or x!=q[-1]:q.append(x)
  if len(q)>1 and q[0]==q[-1]:q.pop()
  return q if len(q)>=3 else []
 def polys(g):
  if g.GetGeometryName()=='POLYGON':
   r=[ring(g.GetGeometryRef(i))for i in range(g.GetGeometryCount())]
   return [[p for p in r if p]] if r and r[0] else []
  if g.GetGeometryName() in ('MULTIPOLYGON','GEOMETRYCOLLECTION'):return [p for i in range(g.GetGeometryCount())for p in polys(g.GetGeometryRef(i))]
  return []
 def lines(g):
  if g.GetGeometryName() in ('LINESTRING','LINEARRING'):
   q=[]
   for i in range(g.GetPointCount()):
    p=xy(g.GetPoint(i))
    if not q or p!=q[-1]:q.append(p)
   return [q]if len(q)>=2 else []
  if g.GetGeometryName() in ('MULTILINESTRING','GEOMETRYCOLLECTION'):return [l for i in range(g.GetGeometryCount())for l in lines(g.GetGeometryRef(i))]
  return []
 def valid(g):
  return g if g.IsValid() else g.MakeValid()
 def rect(x0,y0,x1,y1):
  return ogr.CreateGeometryFromWkt(f'POLYGON (({x0} {y0},{x1} {y0},{x1} {y1},{x0} {y1},{x0} {y0}))')
 def tile_box(z,x,y):
  span=40075016.68557849/2**z;x0=-20037508.342789244+x*span;y1=20037508.342789244-y*span
  return rect(x0,y1-span,x0+span,y1)
 a,b,c,d=BBOX;x0,y0,_=F.TransformPoint(b,a);x1,y1,_=F.TransformPoint(d,c);world=rect(x0,y0,x1,y1)
 old_text=(BASE/'lofoten-osm-data.js').read_text();old=json.loads(gzip.decompress(base64.b64decode(old_text.split('decodeGeoJSON("')[1].split('"')[0])))
 # Snapshot completed files. Old exact district features are preserved; lower zoom
 # is clipped out of every successful fine tile and higher zoom available area.
 paths=[]
 for p in sorted((HERE/'raw').glob('*.pbf')):
  try:z,x,y=map(int,p.stem.split('_'));paths.append((z,x,y,p))
  except ValueError:continue
 fine=set(old_tiles())|{(z,x,y)for z,x,y,p in paths if z==14}
 masks={}
 for z,x,y,p in paths:
  if z<14:
   clip=tile_box(z,x,y)
   for zh,xh,yh,ph in paths:
    if zh>z and xh//2**(zh-z)==x and yh//2**(zh-z)==y:clip=clip.Difference(tile_box(zh,xh,yh))
   for zh,xh,yh in old_tiles():
    if xh//2**(zh-z)==x and yh//2**(zh-z)==y:clip=clip.Difference(tile_box(zh,xh,yh))
   masks[(z,x,y)]=clip
 rawcounts=collections.Counter();roadclasses=collections.Counter();errs=[];bgeom={};new={k:[]for k in ['buildings','roads','water','landcover','aeroway','places']}
 seen=set();place_seen={(p.get('name'),p.get('layer'),round(p.get('e',0)/3),round(p.get('n',0)/3))for p in old['places']}
 def tag_subset(p):
  return {k:v for k,v in p.items()if v is not None and k in ('name','ref','brunnel','oneway','surface','service','layer','level','class','subclass','render_height','render_min_height','iata','icao','ele')}
 for z,x,y,p in paths:
  try:
   ds=gdal.OpenEx(str(p),gdal.OF_VECTOR,open_options=[f'X={x}',f'Y={y}',f'Z={z}','CLIP=NO'])
   if ds is None:raise RuntimeError('invalid vector tile')
   clip=masks.get((z,x,y),tile_box(z,x,y)).Intersection(world)
   if clip.IsEmpty():continue
   for i in range(ds.GetLayerCount()):
    layer=ds.GetLayerByIndex(i);name=layer.GetName()
    if name not in ('building','transportation','water','waterway','aeroway','landcover','landuse','place','poi','aerodrome_label','mountain_peak'):continue
    if z<14 and name=='building':continue
    for f in layer:
     try:
      g=f.GetGeometryRef()
      if g is None or g.IsEmpty():continue
      g=valid(g.Clone()).Intersection(clip)
      if g is None or g.IsEmpty():continue
      g.Transform(T);props=f.items();mid=str(props.get('mvt_id')or '');cls=props.get('class')or'';sub=props.get('subclass')or'';tags=tag_subset(props);rawcounts[f'{z}:{name}']+=1
      if not mid or mid=='None':mid='geom:'+hashlib.sha256(g.ExportToWkb()).hexdigest()[:16]
      if name=='building':
       h=props.get('render_height');m=props.get('render_min_height');g=valid(g)
       if mid in bgeom:
        prev,hh,mm,t=bgeom[mid];bgeom[mid]=(valid(prev.Union(g)),max(h or 0,hh or 0),min(m or 0,mm or 0),t or tags)
       else:bgeom[mid]=(g,h,m,tags)
      elif name in ('transportation','aeroway','waterway'):
       roadcls=cls if name=='transportation' else name
       roadsub=sub or (cls if name!='transportation' else '')
       for line in lines(g.Simplify(.75 if z==14 else 2.5)):
        key=(mid,roadcls,roadsub,tuple(map(tuple,line)))
        if key not in seen:
         seen.add(key);new['roads'].append([mid,roadcls,roadsub,props.get('brunnel')or'',line,tags]);roadclasses[roadcls]+=1
       if name=='aeroway' or cls in ('aeroway','runway','taxiway') or sub in ('runway','taxiway','apron','helipad'):
        for poly in polys(valid(g)):new['aeroway'].append([mid,cls,sub,poly,tags])
      elif name in ('water','landcover','landuse'):
       for poly in polys(valid(g).SimplifyPreserveTopology(1.25 if z==14 and name=='water' else 2.5 if z==14 else 8)):
        new['water' if name=='water' else 'landcover'].append([mid,name,cls,sub,poly,tags])
      else:
       nm=props.get('name')or props.get('name:en')
       if not nm:continue
       if g.GetGeometryName()!='POINT':g=g.Centroid()
       e,n,_=g.GetPoint();lon,lat,_=LL.TransformPoint(e,n);key=(nm,name,round(e/3),round(n/3))
       if key in place_seen:continue
       place_seen.add(key);rec=dict(id=mid,layer=name,name=nm,**{'class':cls,'subclass':sub},lon=round(lon,7),lat=round(lat,7),e=round(e,2),n=round(n,2));rec.update({k:v for k,v in props.items()if k in ('iata','icao','ele')});new['places'].append(rec)
     except Exception as e:errs.append((p.name,name,str(e)[:150]))
  except Exception as e:errs.append((p.name,'tile',str(e)[:150]))
 for mid,(g,h,m,tags)in bgeom.items():
  try:
   for poly in polys(valid(g).SimplifyPreserveTopology(.25)):
    new['buildings'].append([mid,h if h and h>0 else 5,m or 0,poly,tags])
  except Exception as e:errs.append((mid,'building',str(e)[:150]))
 # Preserve exact existing shape records; new records are geographically clipped
 # to disjoint tile coverage. Same feature may have split edge polygons.
 obj={**old,'source':f'OpenFreeMap {REV} / OpenMapTiles / OpenStreetMap contributors; mixed-resolution regional expansion','coverage':{'bbox':BBOX,'planned_focus':FOCUS,'focus':{k:b for k,b in FOCUS.items()if all(t in fine for t in tiles(b,14))},'focus_tile_counts':{k:{'present':sum(t in fine for t in tiles(b,14)),'planned':len(tiles(b,14))}for k,b in FOCUS.items()},'broad_z10_complete':all(t in {(z,x,y)for z,x,y,p in paths}for t in tiles(BBOX,10)),'tile_count':collections.Counter(z for z,x,y,p in paths),'old_z14_preserved':len(old_tiles()),'incomplete':len(paths)<587,'notes':'z14 focused buildings and transport; z12/11/10 other regional transport and landcover at respective source zoom. Not complete OSM coverage.'}}
 for k in new:obj[k]=old[k]+new[k]
 raw=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
 compressed=base64.b64encode(gzip.compress(raw,compresslevel=9,mtime=0)).decode()
 (HERE/'lofoten-osm-data.js').write_text('// OpenFreeMap pinned revision; OpenMapTiles; © OpenStreetMap contributors. ODbL-1.0. See provenance.\nimport {decodeGeoJSON} from "./decode-geodata.js";\nexport const LofotenOSM=await decodeGeoJSON("'+compressed+'");\n')
 stats={'old':{k:len(old[k])for k in new},'new':{k:len(new[k])for k in new},'total':{k:len(obj[k])for k in new},'coverage':obj['coverage'],'rawcounts':dict(rawcounts),'road_classes':dict(roadclasses),'error_count':len(errs),'errors':errs[:30],'raw_bytes':len(raw),'js_bytes':(HERE/'lofoten-osm-data.js').stat().st_size}
 atomic_json(HERE/'extract_stats.json',stats);atomic_json(HERE/'places.json',obj['places']);print(json.dumps(stats,ensure_ascii=False,indent=2),flush=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('command',choices=['fetch-fallback','fetch-overpass','pack']);parser.add_argument('--endpoint',default='https://overpass-api.de/api/interpreter');parser.add_argument('--workers',type=int,default=4)
 args=parser.parse_args()
 if args.command=='fetch-fallback':fallback_fetch(max(1,min(args.workers,4)))
 elif args.command=='fetch-overpass':raise SystemExit(0 if overpass_fetch(args.endpoint)else 1)
 else:pack_tiles()
