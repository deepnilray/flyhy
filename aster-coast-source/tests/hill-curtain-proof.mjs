import assert from 'node:assert/strict';import * as T from '../source-v19/vendor/three.module.min.js';
import {projectSlopeBounds,curtainCovers,boxPoints,tileStrips} from '../source-v19/hill-curtain-proof.js';
const eye=[0,10,0],forward=[0,-1],project=p=>projectSlopeBounds(p,eye,forward);
const near=project([-50,0,-20,50,0,-20]),far=project([-50,100,-40,50,100,-40]);const bbox=(a,b)=>project(boxPoints(new T.Box3(new T.Vector3(...a),new T.Vector3(...b))));
assert(curtainCovers(bbox([-20,0,-120],[20,45,-100]),near,far));assert(!curtainCovers(bbox([-20,0,-30],[20,45,-25]),near,far));assert(!curtainCovers(bbox([-20,0,-120],[20,350,-100]),near,far));assert(!curtainCovers(bbox([-300,0,-120],[300,45,-100]),near,far));assert(!curtainCovers(bbox([-20,-100,-120],[20,45,-100]),near,far));assert(!curtainCovers(bbox([-20,0,80],[20,45,100]),near,far));assert(!curtainCovers(bbox([-20,0,-120],[20,45,-100]),far,near));
// Check every actual ray from a dense candidate box family intersects a
// synthetic opaque triangulated hill when the strict proof passes.
const geo=new T.BufferGeometry(),p=[-50,0,-20,50,0,-20,-50,100,-40,50,100,-40];geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex([0,1,2,1,3,2]);geo.computeVertexNormals();const mesh=new T.Mesh(geo,new T.MeshBasicMaterial());mesh.updateMatrixWorld(true);const ray=new T.Raycaster(),origin=new T.Vector3(...eye);let checked=0;
for(let x=-20;x<=20;x+=2)for(let y=0;y<=45;y+=3)for(let z=-120;z<=-100;z+=10){const target=new T.Vector3(x,y,z),dir=target.clone().sub(origin);ray.set(origin,dir.clone().normalize());ray.far=dir.length();assert(ray.intersectObject(mesh).length>0);checked++;}
const testGrid=new Float32Array((4+1)**2*3);for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){testGrid.set([i,j*10,-j],(j*5+i)*3);}const strips=tileStrips(testGrid,0,4);assert.equal(strips[0].length,5);assert.equal(strips[1][4][0],4);
console.log(JSON.stringify({checkedCrossingRays:checked,ambiguousCasesFailOpen:true,scope:'proof primitive only; no render integration'}));
