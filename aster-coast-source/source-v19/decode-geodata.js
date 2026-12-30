// Exact atob semantics, direct typed-array population without per-byte map callback.
export function decodeGeoBytes(b64){
 const text=atob(b64),bytes=new Uint8Array(text.length);
 for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);
 return bytes;
}
export async function decodeGeoJSON(b64){
 const a=decodeGeoBytes(b64);
 return JSON.parse(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}
