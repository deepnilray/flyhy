import {decodeGeoBytes} from './decode-geodata.js';
import * as T from './vendor/three.module.min.js';
import {BATHYMETRY_META as meta,BATHYMETRY_GZIP} from './bathymetry-data.js';
const packed=decodeGeoBytes(BATHYMETRY_GZIP);
const raw=new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
if(raw.length!==meta.width*meta.height*2)throw new Error('Bathymetry texture size mismatch');
let shared;
export function makeBathymetryUniforms(){
 if(shared)return shared;
 const t=new T.DataTexture(raw,meta.width,meta.height,T.RGFormat,T.UnsignedByteType);t.colorSpace=T.NoColorSpace;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
 shared={uniforms:{uBathy:{value:t},uBathyBounds:{value:new T.Vector4(meta.minE-486288.521882,meta.minN-7569949.741299,meta.maxE-meta.minE,meta.maxN-meta.minN)}},stats:meta};
 return shared;
}
export const BATHYMETRY_GLSL=`
uniform sampler2D uBathy;uniform vec4 uBathyBounds;
vec2 mappedOpticalDepth(vec2 p){
 vec2 en=vec2(uCoastCS.x*p.x-uCoastCS.y*p.y,-uCoastCS.y*p.x-uCoastCS.x*p.y);vec2 uv=(en-uBathyBounds.xy)/uBathyBounds.zw;
 vec2 rg=texture2D(uBathy,clamp(uv,0.,1.)).rg;
 float gate=smoothstep(0.,.007,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)))*smoothstep(.55,.91,rg.g);
 return vec2(clamp(rg.r/max(rg.g,.001),0.,1.)*80.,gate);
}
`;
