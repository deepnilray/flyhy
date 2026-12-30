// Exact integer-valued float shader attributes only (no quantization).
// WebGL's vertexAttribPointer converts these unnormalized integer types to
// the same float values. Keep every fractional or signed-zero array Float32.
import * as T from './vendor/three.module.min.js';
export function exactStaticFloatAttribute(values,itemSize){
 let min=Infinity,max=-Infinity;
 for(const v of values){
  if(!Number.isInteger(v)||Object.is(v,-0))return new T.Float32BufferAttribute(values,itemSize);
  if(v<min)min=v;if(v>max)max=v;
 }
 const Ctor=min>=0&&max<=255?Uint8Array:min>=-128&&max<=127?Int8Array:min>=0&&max<=65535?Uint16Array:min>=-32768&&max<=32767?Int16Array:null;
 return Ctor?new T.BufferAttribute(new Ctor(values),itemSize,false):new T.Float32BufferAttribute(values,itemSize);
}
