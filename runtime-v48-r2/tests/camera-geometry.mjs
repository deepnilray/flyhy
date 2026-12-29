import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const runtime=process.argv[2]?pathToFileURL(path.resolve(process.argv[2])+path.sep):new URL('../',import.meta.url)
const {W:w,nb:Camera,ba:Matrix4}=await import(new URL('chunk-XXI635QI.js',runtime))
const {a:VA}=await import(new URL('chunk-Z7LI7W3I.js',runtime))
// Run from any cwd: node runtime-vXX/tests/camera-geometry.mjs [RUNTIME_DIRECTORY]
// Imports actual shipped Three.js maths and map unit conversion. The reference
// hull is high-precision convex hull of actual exterior WebGL mesh vertices,
// extracted independently from shipped models before camera changes.
const s=fs.readFileSync(new URL('visual-L7ZALETR.js',runtime),'utf8')
const hullStart=s.indexOf('const chaseModelHull='),hullEnd=s.indexOf('var $i=class{constructor',hullStart)
assert(hullStart>=0&&hullEnd>hullStart,'Camera hull fit source not found')
const hullCode=s.slice(hullStart,hullEnd)
const poseStart=s.indexOf('let chaseLift=0;'),poseEnd=s.indexOf('if(n||d!==this.mode?',poseStart)
assert(poseStart>=0&&poseEnd>poseStart,'Camera placement source not found')
const poseCode=s.slice(poseStart,poseEnd).replaceAll('this.camera','camera')
const place=new Function('w','VA','camera','u','e','d','r','o',`let p=new w,v=new w;${poseCode};return {P,b}`)
const hi=JSON.parse(fs.readFileSync(new URL('./camera-model-hull-reference.json',import.meta.url),'utf8'))
let count=0,minWidth=1,maxDefaultBottom=0,worst=null,climb=[];
for(const [W,H,mobile] of [[667,320,true],[844,390,true],[1280,720,false],[390,844,true]])for(const type of ['prop','jet','concorde'])for(const pitch of [-.3,-.15,0,.15,.3])for(const roll of [-.7,-.35,0,.35,.7])for(const zoom of [.78,1,1.85])for(const raised of [0,8]){
 const camera=new Camera(54,W/H,VA(.42),65000);
 const e={aircraft:type,pitch,roll,heading:.8};
 const q=camera.quaternion.clone().setFromEuler(new camera.rotation.constructor(pitch,-e.heading,roll,'YXZ'));
 const plane={quaternion:q,matrixWorld:new Matrix4().compose(new w(0,VA(360),0),q,new w(VA(1),VA(1),VA(1))),updateMatrixWorld(){}};
 const pos=new w(0,VA(360),0),{P,b}=place(w,VA,camera,plane,e,'chase',type==='concorde',type!=='prop');
 camera.position.copy(pos).add(P);camera.position.y+=VA(raised);camera.up.set(0,1,0);camera.lookAt(pos.clone().add(b));camera.rotateZ(roll*.65);
 camera.fov=(W/H<.8?67:type==='concorde'?40:54)+(type==='concorde'?4:2);camera.zoom=zoom;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 const fit=new Function('w','innerWidth','navigator',hullCode+';return fitChaseFrame;')(w,W,{maxTouchPoints:mobile?1:0});
 fit(camera,plane,e,zoom);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,behind=0,v=new w;
 for(let j=0;j<hi[type].length;j+=3){
  v.set(...hi[type].slice(j,j+3)).applyMatrix4(plane.matrixWorld);const depth=v.clone().applyMatrix4(camera.matrixWorldInverse).z;if(depth>=-camera.near)behind++;
  v.project(camera);minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y)
 }
 const bounds={left:(minX+1)/2,right:(maxX+1)/2,top:(1-maxY)/2,bottom:(1-minY)/2},width=bounds.right-bounds.left;
 assert(behind===0&&bounds.left>=0&&bounds.right<=1&&bounds.top>=0&&bounds.bottom<=1,JSON.stringify({W,H,type,pitch,roll,zoom,raised,bounds,behind}));
 if(zoom===1&&mobile){assert(bounds.bottom<=.69,JSON.stringify({W,H,type,pitch,roll,zoom,raised,bounds}));maxDefaultBottom=Math.max(maxDefaultBottom,bounds.bottom)}
 if(zoom===1&&width<minWidth){minWidth=width;worst={W,H,type,pitch,roll,raised,bounds}}
 if(W===667&&type==='concorde'&&zoom===1&&roll===0&&raised===0)climb.push({pitch,width,bottom:bounds.bottom});
 count++;
}
assert.equal(count,1800);
console.log(JSON.stringify({count,maxDefaultBottom,minWidth,worst,concordePitch:climb},null,2))
