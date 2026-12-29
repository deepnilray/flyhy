/* Deterministic, one-time extraction of audited numeric geodata from the existing
 V47 release. The new renderer and game do not import or execute its bundle. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
const baseline=process.argv[2];if(!baseline)throw Error('Usage: node scripts/extract-current-terrain.mjs /path/to/v47');
const base=path.resolve(baseline,'runtime-v47'),out=path.resolve('public/data');fs.mkdirSync(out,{recursive:true});
const read=n=>fs.readFileSync(path.join(base,n),'utf8');
const app=read('app.js'),visual=read('visual-L7ZALETR.js'),chunk=read('chunk-Z7LI7W3I.js');
function objectAfter(s,marker,opening,closing){
 const start=s.indexOf(marker)+marker.length;if(start<marker.length||s[start]!==opening)throw Error('not found '+marker);
 let nesting=0,str=null,esc=false;
 for(let i=start;i<s.length;i++){const c=s[i];if(str){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===str)str=null;continue}
 if(c==='"'||c==="'"){str=c;continue}if(c===opening)nesting++;if(c===closing&&!--nesting)return s.slice(start,i+1)}
 throw Error('unterminated '+marker);
}
function parse(source){
 // Numeric/object literals only, extracted from trusted local release data;
 // this sandbox cannot access modules/files/network.
 return vm.runInNewContext('('+source+')',Object.create(null),{timeout:500});
}
function write(name,obj){fs.writeFileSync(path.join(out,name),JSON.stringify(obj)+'\n')}
const manifest=parse(objectAfter(app,'var wr=','{','}'));
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex');
if(hash(Buffer.from(JSON.stringify(manifest)))!=='346c6b4c598f60ab3e4cb60a1c1a63816becd5f17b899d543a0959405cf24a50')throw Error('Manifest provenance mismatch');
write('full-terrain-manifest.json',manifest);
const ridge=parse(objectAfter(chunk,'var Wr=Object.freeze(','{','}'));
const bounds=parse(objectAfter(chunk,'var X7=Object.freeze(','{','}'));
const m=chunk.match(/\$r="([A-Za-z0-9+/=]+)"/);if(!m)throw Error('Ridge data not found');
const ridgePack=Buffer.from(m[1],'base64');if(hash(ridgePack)!==ridge.sha256||ridgePack.length!==ridge.compressed_bytes)throw Error('Ridge payload mismatch');
write('ridge-residual-manifest.json',{...ridge,bounds,baselineManifestSHA256:'346c6b4c598f60ab3e4cb60a1c1a63816becd5f17b899d543a0959405cf24a50'});
fs.writeFileSync(path.join(out,'ridge-residual.gz'),ridgePack);
const full=parse(objectAfter(visual,'var Aa=','[',']')),patch=parse(objectAfter(visual,'var Ao=','[',']'));
const map=new Map([...full,...patch].map(row=>[row.slice(0,2).join(','),row]));
if(map.size!==954)throw Error('Expected 954 surveyed tiles');
write('full-terrain-errors.json',[...map.values()]);
console.log(JSON.stringify({fullTiles:manifest.tiles.length,fullReady:manifest.tiles.filter(t=>t.status==='ready').length,surveyTiles:map.size,ridgeBytes:ridgePack.length,hashes:fs.readdirSync(out).filter(n=>n.endsWith('.json')||n.endsWith('.gz')).map(n=>[n,hash(fs.readFileSync(path.join(out,n)))])}));
