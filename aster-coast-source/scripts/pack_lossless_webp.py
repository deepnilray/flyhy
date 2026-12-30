#!/usr/bin/env python3
"""Conservative candidate packer: lossless RGBA comparison; preserve every nonimage buffer view. Output staged only."""
from pathlib import Path
import sys,json,struct,io,hashlib
from PIL import Image
SRC=Path(sys.argv[1]); DST=Path(sys.argv[2])

def unpack(d):
    magic,v,total=struct.unpack_from('<4sII',d)
    assert magic==b'glTF' and v==2 and total==len(d)
    jsn,typ=struct.unpack_from('<I4s',d,12);assert typ==b'JSON'
    j=json.loads(d[20:20+jsn]); bn,typ=struct.unpack_from('<I4s',d,20+jsn);assert typ==b'BIN\x00' and 28+jsn+bn==len(d)
    return j,d[28+jsn:]

def pack(j,b):
    def pad(x,c):return x+c*((-len(x))%4)
    js=pad(json.dumps(j,separators=(',',':'),ensure_ascii=False).encode(),b' ');bn=pad(b,b'\0')
    return struct.pack('<4sII',b'glTF',2,28+len(js)+len(bn))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(bn),b'BIN\x00')+bn

def vb(j,b,i):
    v=j['bufferViews'][i]; assert v.get('buffer',0)==0
    return b[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]

def sha(x):return hashlib.sha256(x).hexdigest()
report=[]
for p in sorted(SRC.rglob('*.glb')):
    raw=p.read_bytes();j,b=unpack(raw); assert len(j['buffers'])==1 and 'uri' not in j['buffers'][0]
    # Require disjoint buffer views; avoid rewriting shared/range-aliased storage.
    ranges=sorted((v.get('byteOffset',0),v.get('byteOffset',0)+v['byteLength']) for v in j['bufferViews']); assert all(a[1]<=c[0] for a,c in zip(ranges,ranges[1:]))
    replace={};changed=[]
    for k,img in enumerate(j.get('images',[])):
        if img.get('mimeType')!='image/png':continue
        ix=img['bufferView']; assert sum(i.get('bufferView')==ix for i in j['images'])==1 and all(i.get('bufferView')!=ix for i in j['accessors'])
        orig=vb(j,b,ix);im=Image.open(io.BytesIO(orig));out=io.BytesIO();im.save(out,format='WEBP',lossless=True,quality=100,method=6,exact=True,**{x:im.info[x] for x in ('icc_profile',) if x in im.info}); encoded=out.getvalue();dec=Image.open(io.BytesIO(encoded))
        pixels=im.convert('RGBA').tobytes(); assert pixels==dec.convert('RGBA').tobytes() and im.size==dec.size
        if len(encoded)>=len(orig):continue
        img['mimeType']='image/webp'; replace[ix]=encoded
        refs=[t for t in j['textures'] if t.get('source')==k];assert refs
        for t in refs:
            del t['source'];t.setdefault('extensions',{})['EXT_texture_webp']={'source':k}
        changed.append({'image':k,'oldBytes':len(orig),'newBytes':len(encoded),'rgbaSHA256':sha(pixels),'dimensions':im.size})
    if not changed:continue
    for key in ('extensionsUsed','extensionsRequired'):
        if 'EXT_texture_webp' not in j.setdefault(key,[]):j[key].append('EXT_texture_webp')
    oldj,oldb=unpack(raw);newb=bytearray()
    for i,v in enumerate(j['bufferViews']):
        newb.extend(b'\0'*((-len(newb))%4));v['byteOffset']=len(newb);x=replace.get(i,vb(oldj,oldb,i));v['byteLength']=len(x);newb.extend(x)
    j['buffers'][0]['byteLength']=len(newb); candidate=pack(j,bytes(newb)); jj,bb=unpack(candidate)
    for i,v in enumerate(jj['bufferViews']):
        if i not in replace:assert vb(oldj,oldb,i)==vb(jj,bb,i)
    for row in changed:
        k=row['image'];ix=jj['images'][k]['bufferView']; assert sha(Image.open(io.BytesIO(vb(jj,bb,ix))).convert('RGBA').tobytes())==row['rgbaSHA256']
    for k in ['accessors','nodes','meshes','materials','scenes','animations','skins','samplers']:
        assert oldj.get(k)==jj.get(k),k
    out=DST/p.relative_to(SRC).with_name(p.stem+'-webp.glb');out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(candidate)
    report.append({'source':str(p.relative_to(SRC)),'candidate':str(out.relative_to(DST)),'oldSHA256':sha(raw),'newSHA256':sha(candidate),'oldBytes':len(raw),'newBytes':len(candidate),'savedBytes':len(raw)-len(candidate),'images':changed,'nonImageViewsExact':True})
    print(report[-1]['candidate'],report[-1]['savedBytes'],flush=True)
(DST/'lossless-webp-report.json').write_text(json.dumps(report,indent=2)+'\n')
