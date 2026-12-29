'''Convert the original editable asset manifests to content-verified local GLBs.
Preserves embedded bytes, source URLs, metadata, SHA, licenses and source archives.
No external files are fetched. This is the archived project's own published mode.'''
import base64,hashlib,json
from pathlib import Path
for name,marker,end in [('flyhy-assets.js','export const assetManifest=',';\nexport const jetManifest='),('environment-asset-manifest.js','export const environmentAssetManifest=',';')]:
 p=Path('source-v19')/name;s=p.read_text();i=s.index(marker)+len(marker);j=s.index(end,i);m=json.loads(s[i:j])
 for key,v in m.items():
  if 'base64' in v:
   b=base64.b64decode(v['base64']);assert hashlib.sha256(b).hexdigest()==v['sha256'],key
   folder='aircraft' if key in ['citation-x-paf','concorde','concorde-cockpit'] else 'scenery'
   stem='citationx-paf' if key=='citation-x-paf' else key
   dest=Path('public/assets')/folder/(stem+'.glb');dest.parent.mkdir(parents=True,exist_ok=True)
   if dest.exists():assert dest.read_bytes()==b,key
   else:dest.write_bytes(b)
   del v['base64'];v['url']=f'assets/{folder}/{stem}.glb'
  else:
   assert v['url'].startswith('assets/'),v.get('url')
   b=(Path('public')/v['url']).read_bytes();assert hashlib.sha256(b).hexdigest()==v['sha256'],key
 p.write_text(s[:i]+json.dumps(m,separators=(',',':'))+s[j:])
 print(name,len(m),'preserved GLB entries')
