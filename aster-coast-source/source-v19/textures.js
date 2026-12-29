// Original deterministic PBR atlases; suggestion credited to Deepnil Ray.
import*as THREE from'./vendor/three.module.min.js';import{noise,fbm,clamp}from'./world.js';
const g=(d,s)=>Math.exp(-.5*(d/s)**2),line=(x,cs,s)=>Math.max(...cs.map(c=>g(Math.abs(x-c),s))),byte=x=>Math.round(clamp(x,0,1)*255);
export function generateSurfaceAtlas(kind,size){
const n=size*size,base=new Uint8Array(n*4),normal=new Uint8Array(n*4),orm=new Uint8Array(n*4),height=new Float32Array(n);
for(let y=0;y<size;y++)for(let x=0;x<size;x++){let i=y*size+x,p=i*4,u=x/size,v=y/size,col=[1,1,1],r=.5,m=0,ao=1,h=0;
if(kind==='paint'){let grain=noise(x*.61,y*.61),orange=noise(x*.11+21,y*.11+13),seam=Math.max(line(x,[size*.18,size*.51,size*.83],.62),line(y,[size*.21,size*.49,size*.77],.56)),riv=Math.max(line(y,[size*.21+3,size*.49+3,size*.77+3],.72)*g(Math.abs(x%24-12),.72),line(x,[size*.18+3,size*.51+3,size*.83+3],.72)*g(Math.abs(y%24-12),.72)),shade=.96+.022*grain+.013*orange-.11*seam-.10*riv;
col=[shade,shade,shade];r=.42+.14*grain+.09*seam-.12*riv;m=.035+.035*grain+.51*riv;ao=1-.10*seam;h=(orange-.5)*.017+(grain-.5)*.008-.13*seam+.075*riv}
else if(kind==='rock'){let n1=fbm(u*12+4.8,v*12+8.2,4),band=.5+.5*Math.sin(v*37+u*12+noise(u*7,v*7)*5),n2=noise(x*.55,y*.45),ridge=Math.pow(1-Math.abs(n1*2-1),3),shade=.77+.17*n1+.06*band+.04*n2;
col=[shade,shade*(.98+.018*band),shade*(.98+.012*n2)];r=.68+.22*n1+.065*n2;m=.008+.018*(1-ridge);ao=.90+.09*ridge;h=.60*n1+.17*band+.08*n2}
else{let n1=noise(x*.93,y*.055),n2=noise(x*.45,y*.45),shade=.82+.12*n1+.06*n2;col=[shade,shade,shade];r=.29+.30*n1;m=.76+.18*n2;h=(n1-.5)*.09+(n2-.5)*.025}
base[p]=byte(col[0]);base[p+1]=byte(col[1]);base[p+2]=byte(col[2]);base[p+3]=255;orm[p]=byte(ao);orm[p+1]=byte(r);orm[p+2]=byte(m);orm[p+3]=255;height[i]=h}
const at=(x,y)=>height[((y+size)%size)*size+(x+size)%size],strength=kind==='rock'?2.1:kind==='paint'?1.7:1.1;
for(let y=0;y<size;y++)for(let x=0;x<size;x++){let dx=(at(x+1,y)-at(x-1,y))*strength,dy=(at(x,y+1)-at(x,y-1))*strength,l=Math.hypot(dx,dy,1),p=(y*size+x)*4;normal[p]=byte(.5-.5*dx/l);normal[p+1]=byte(.5-.5*dy/l);normal[p+2]=byte(.5+.5/l);normal[p+3]=255}
return{size,base,normal,orm}}
const cache=new Map();
function dataTex(a,n,c){let t=new THREE.DataTexture(a,n,n,THREE.RGBAFormat);t.colorSpace=c;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=2;t.needsUpdate=true;return t}
export function pbrMaps(kind,s=1){if(!cache.has(kind)){let n=kind==='paint'?512:256,f=generateSurfaceAtlas(kind,n);cache.set(kind,{map:dataTex(f.base,n,THREE.SRGBColorSpace),normalMap:dataTex(f.normal,n,THREE.NoColorSpace),orm:dataTex(f.orm,n,THREE.NoColorSpace)})}let t=cache.get(kind);return{map:t.map,normalMap:t.normalMap,normalScale:new THREE.Vector2(s,s),roughnessMap:t.orm,metalnessMap:t.orm}}
