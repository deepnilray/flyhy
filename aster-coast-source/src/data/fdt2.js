// Native source decoder for the existing measured Kartverket FDT2 residual.
// It is a comparison/migration module; active physics uses one compatibility
// bridge until it is replaced. No external network requests or invented DEM.
const LITTLE_ENDIAN=new Uint8Array(new Uint16Array([1]).buffer)[0]===1;
const MAGIC=0x32544446;
export async function sha256(data){
 return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',data))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function gunzip(data){
 return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
function validateManifest(m){
 if(m?.format!=='FDT2'||m.version!==2||m.crs!=='EPSG:25833'||m.step!==10||m.quantum!==.25||m.coreCells!==500||m.haloCells!==1)throw Error('Invalid FDT2 header');
 const [minE,minN,maxE,maxN]=m.bounds||[],{width,height,coreCells}=m;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<=1||height<=1||maxE-minE!==width*m.step||maxN-minN!==height*m.step)throw Error('Invalid FDT2 extent');
 const cols=Math.ceil(width/coreCells),rows=Math.ceil(height/coreCells),seen=new Set();
 if(m.tiles.length!==rows*cols)throw Error('Incomplete FDT2 manifest');
 let offset=0,total=0;
 for(const tile of m.tiles){
  const {col,row,core,halo,bytes}=tile,key=col+','+row;
  if(!Number.isInteger(col)||!Number.isInteger(row)||col<0||col>=cols||row<0||row>=rows||seen.has(key))throw Error('Invalid core tile index');
  const x=col*coreCells,y=row*coreCells,maxX=Math.min(width,x+coreCells),maxY=Math.min(height,y+coreCells);
  const haloX=Math.max(0,x-1),haloY=Math.max(0,y-1),w=Math.min(width,maxX+1)-haloX,h=Math.min(height,maxY+1)-haloY;
  if(core.join(',')!==[x,y,maxX,maxY].join(',')||halo.join(',')!==[haloX,haloY,w,h].join(','))throw Error('Invalid core or halo definition '+key);
  if(!Number.isInteger(bytes)||bytes<0||tile.offset!==offset)throw Error('Invalid pack offset '+key);
  if(tile.status==='ready'){
   if(bytes<=0||!/^[0-9a-f]{64}$/.test(tile.sha256)||tile.decodedBytes!==16+w*h*2+Math.ceil(w*h/8))throw Error('Invalid FDT2 tile length '+key);
   total+=tile.decodedBytes;
  }else if(tile.status!=='zero'||bytes!==0)throw Error('Invalid zero tile '+key);
  seen.add(key);offset+=bytes;
 }
 if(offset!==m.packBytes)throw Error('Invalid pack length');
 return total;
}
async function decodeTile(tile,buffer){
 const compressed=buffer.slice(tile.offset,tile.offset+tile.bytes);
 if(await sha256(compressed)!==tile.sha256)throw Error('Invalid tile checksum '+tile.id);
 const raw=await gunzip(compressed),v=new DataView(raw),w=v.getUint16(4,true),h=v.getUint16(6,true),x=v.getInt32(8,true),y=v.getInt32(12,true);
 if(raw.byteLength!==tile.decodedBytes||v.getUint32(0,true)!==MAGIC||[x,y,w,h].join(',')!==tile.halo.join(','))throw Error('Invalid tile header '+tile.id);
 const n=w*h,delta=LITTLE_ENDIAN?new Int16Array(raw,16,n):Int16Array.from({length:n},(_,i)=>v.getInt16(16+2*i,true)),active=new Uint8Array(raw,16+2*n,Math.ceil(n/8));
 return {x,y,w,h,delta,active};
}
const bilinear=(data,w,p,u,v)=>(data[p]*(1-u)+data[p+1]*u)*(1-v)+(data[p+w]*(1-u)+data[p+w+1]*u)*v;
export async function decodeFullTerrain({manifest:m,pack,maxDecodedBytes=96*1024*1024,onProgress=()=>{}}){
 const bytes=validateManifest(m);
 if(bytes>maxDecodedBytes)throw Error('Verified full dataset exceeds memory budget');
 const buf=pack instanceof ArrayBuffer?pack:await new Blob([pack]).arrayBuffer();
 if(buf.byteLength!==m.packBytes||await sha256(buf)!==m.packSHA256)throw Error('Full terrain pack digest mismatch');
 const tiles=new Map(),ready=m.tiles.filter(t=>t.status==='ready');
 // Two workers bound decompression memory; no sampler exposed until all verify.
 let index=0,done=0;
 async function worker(){while(index<ready.length){const tile=ready[index++],decoded=await decodeTile(tile,buf);tiles.set(tile.col+','+tile.row,decoded);onProgress(++done,ready.length)}}
 await Promise.all([worker(),worker()]);
 const coordinate=(east,north)=>{
  const u=(east-m.bounds[0]-.5*m.step)/m.step,v=(m.bounds[3]-north-.5*m.step)/m.step;
  if(!Number.isFinite(u)||!Number.isFinite(v)||u<0||v<0||u>m.width-1||v>m.height-1)return null;
  const i=Math.min(m.width-2,Math.floor(u)),j=Math.min(m.height-2,Math.floor(v));
  const data=tiles.get(Math.floor(i/m.coreCells)+','+Math.floor(j/m.coreCells));if(!data)return null;
  const x=i-data.x,y=j-data.y;if(x<0||y<0||x+1>=data.w||y+1>=data.h)throw Error('Missing FDT2 halo');
  return{data,p:y*data.w+x,u:u-i,v:v-j};
 };
 return Object.freeze({
  deltaProjected(e,n){const q=coordinate(e,n);return q?m.quantum*bilinear(q.data.delta,q.data.w,q.p,q.u,q.v):0},
  hasSourceDetailProjected(e,n){const q=coordinate(e,n);if(!q)return false;const yes=i=>!!((q.data.active[i>>3]>>(i&7))&1);return [q.p,q.p+1,q.p+q.data.w,q.p+q.data.w+1].every(yes)},
  stats:Object.freeze({readyTiles:tiles.size,zeroTiles:m.tiles.length-tiles.size,decodedBytes:bytes,verified:true})
 });
}
export async function decodeRidgeResidual({manifest:m,pack}){
 if(m.baselineManifestSHA256!=='346c6b4c598f60ab3e4cb60a1c1a63816becd5f17b899d543a0959405cf24a50')throw Error('Ridge baseline data mismatch');
 if(pack.byteLength!==m.compressed_bytes||await sha256(pack)!==m.sha256)throw Error('Ridge payload integrity failure');
 const raw=await gunzip(pack),v=new DataView(raw),cells=m.cells,w=cells+1;
 if(raw.byteLength!==m.decoded_bytes||raw.byteLength!==w*w*2||m.quantum_m!==.125)throw Error('Invalid ridge dimensions');
 const values=Int16Array.from({length:w*w},(_,i)=>v.getInt16(2*i,true));
 for(let i=0;i<w;i++)if(values[i]||values[(w-1)*w+i]||values[i*w]||values[i*w+w-1])throw Error('Nonzero ridge seam');
 const {minE,maxE,minN,maxN}=m.bounds,step=(maxE-minE)/cells;
 if(maxN-minN!==maxE-minE||Math.abs(m.step_m-step)>1e-9)throw Error('Invalid ridge extent');
 return Object.freeze({
  deltaProjected(e,n){
   const x=(e-minE)/step,y=(maxN-n)/step;if(!(x>0&&x<cells&&y>0&&y<cells))return 0;
   const i=Math.floor(x),j=Math.floor(y);
   return m.quantum_m*bilinear(values,w,j*w+i,x-i,y-j);
  },
  step,stats:Object.freeze({active:true,verified:true,bounds:m.bounds})
 });
}
