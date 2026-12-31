// Lossless CPU backing for immutable, byte-exact R8 coastal maps.
// The original WebGL texture format, sampler settings and upload bytes stay unchanged.
export function encodeByteRuns(raw){
 if(!(raw instanceof Uint8Array))throw TypeError('Expected Uint8Array');
 const length=raw.length;let n=0;
 const varBytes=x=>x<128?1:x<16384?2:x<2097152?3:x<268435456?4:5;
 for(let i=0;i<length;){let j=i+1,v=raw[i];while(j<length&&raw[j]===v)j++;n+=1+varBytes(j-i);i=j;}
 if(n>=length){
  const data=raw.slice();raw=null;return Object.freeze({length,bytes:data.byteLength,decode:()=>data.slice(),copyRows(dst,pitch,width,dx=0,dy=0,startRow=0,rowCount=length/width){for(let j=0;j<rowCount;j++)dst.set(data.subarray((startRow+j)*width,(startRow+j+1)*width),(dy+j)*pitch+dx);}});
 }
 const code=new Uint8Array(n);let at=0;
 for(let i=0;i<length;){let j=i+1,v=raw[i];while(j<length&&raw[j]===v)j++;let count=j-i;code[at++]=v;while(count>=128){code[at++]=128+count%128;count=Math.floor(count/128);}code[at++]=count;i=j;}
 raw=null;
 function eachRun(fn){let at=0,start=0;while(at<code.length){const value=code[at++];let run=0,scale=1,b;do{b=code[at++];run+=(b%128)*scale;scale*=128;}while(b>=128);fn(start,start+run,value);start+=run;}}
 return Object.freeze({length,bytes:code.byteLength,
  decode(){const out=new Uint8Array(length);eachRun((lo,hi,v)=>out.fill(v,lo,hi));return out;},
  copyRows(dst,pitch,width,dx=0,dy=0,startRow=0,rowCount=length/width){
   const from=startRow*width,to=(startRow+rowCount)*width;
   eachRun((lo,hi,v)=>{lo=Math.max(lo,from);hi=Math.min(hi,to);while(lo<hi){const row=Math.floor((lo-from)/width),col=(lo-from)%width,count=Math.min(hi-lo,width-col),out=(dy+row)*pitch+dx+col;dst.fill(v,out,out+count);lo+=count;}});
  }
 });
}
export function installImmutableTexelBacking(texture,build,{byteLength,packedBytes,copyRows=null,label='R8'}){
 const image=texture.image;if(!image||typeof build!=='function')throw TypeError('Expected data texture image');
 const oldUpdate=texture.onUpdate,stats={label,byteLength,packedBytes,expandedBytes:0,peakExpandedBytes:0,expansions:0,uploads:0,buildMs:0,maxBuildMs:0,failOpen:0};let scratch=null,immutable=true,buildData=build,rowCopy=copyRows;build=null;copyRows=null;
 const release=()=>{if(scratch){stats.expandedBytes=0;scratch=null;}};
 Object.defineProperty(image,'data',{enumerable:true,configurable:true,get(){
  if(!scratch){const start=performance.now();scratch=buildData();if(!(scratch instanceof Uint8Array)||scratch.byteLength!==byteLength)throw Error('Immutable R8 restoration size failed');const elapsed=performance.now()-start;stats.buildMs+=elapsed;stats.maxBuildMs=Math.max(stats.maxBuildMs,elapsed);stats.expansions++;stats.expandedBytes=scratch.byteLength;stats.peakExpandedBytes=Math.max(stats.peakExpandedBytes,scratch.byteLength);}
  return scratch;
 },set(data){immutable=false;release();stats.failOpen++;stats.packedBytes=0;buildData=rowCopy=null;Object.defineProperty(image,'data',{value:data,writable:true,enumerable:true,configurable:true});texture.onUpdate=oldUpdate;}});
 texture.onUpdate=function(...args){try{oldUpdate?.apply(this,args);}finally{if(immutable){stats.uploads++;release();}}};
 texture.userData.immutableTexels={stats,release,copyRows:rowCopy&&((...args)=>immutable?rowCopy(...args):null),get byteLength(){return immutable?byteLength:image.data?.byteLength??0}};
 return texture.userData.immutableTexels;
}
export function immutableTexelLength(texture){return texture.userData?.immutableTexels?.byteLength??texture.image?.data?.byteLength??0;}
export function copyTexelRows(texture,dst,pitch,width,dx=0,dy=0,startRow=0,rowCount=texture.image.height){
 const backing=texture.userData?.immutableTexels;
 if(backing?.copyRows&&backing.stats.failOpen===0){backing.copyRows(dst,pitch,width,dx,dy,startRow,rowCount);return;}
 const raw=texture.image.data;
 for(let j=0;j<rowCount;j++)dst.set(raw.subarray((startRow+j)*width,(startRow+j+1)*width),(dy+j)*pitch+dx);
 backing?.release();
}
