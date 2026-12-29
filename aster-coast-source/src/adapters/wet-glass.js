import * as T from '../../source-v19/vendor/three.module.min.js';
import {createGlassWater} from '../core/glass-water.js';

// One batch of small lens footprints. The optical path uses only the already
// rendered upper part of the window, never another scene render or CPU readback.
export function installWetGlass(canvas,view){
 const gl=view.renderer,water=createGlassWater(view.detail==='low'?165:285);
 const size=new T.Vector2(),origin=new T.Vector2(),scene=new T.Scene(),camera=new T.Camera();
 const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
 const data=new T.InstancedBufferAttribute(new Float32Array(288*4),4).setUsage(T.DynamicDrawUsage);
 geo.setAttribute('bead',data);
 const uniforms={paneMatrix:{value:new T.Matrix4()},frame:{value:null},aspect:{value:1},cut:{value:0},sun:{value:1},sweep:{value:0},jet:{value:0},optical:{value:0}};
 const material=new T.ShaderMaterial({uniforms,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
 vertexShader:`
 attribute vec4 bead;
 uniform float aspect,sweep,jet;
 uniform mat4 paneMatrix;
 varying vec2 q,glass,screenUV;
 varying float blade;
 void main(){
  blade=step(bead.z,0.);q=position.xy;
  glass=bead.xy+q*vec2(bead.z,bead.z*bead.w);
  if(blade>.5){
   vec2 d=vec2(sin(sweep),-cos(sweep));
   glass=vec2(0.,.61)+d*(.305+.29*q.y)+vec2(-d.y,d.x)*q.x*.005;
  }
  // AC-07 surface follows the curved arch and raked panes in makeCockpit.
  // A horizontal translation of the pilot therefore reveals the other side
  // of the same wet glass. The approach view raises the eye by 225 mm.
  if(jet<.5){
   float t=.5+glass.x*.69;
   float u=.30+(.61-glass.y)*1.04;
   vec3 local=vec3((t-.5)*(.86-.04*u),.81+u*(.60+.13*sin(t*3.14159265)),-1.1+.61*u);
   gl_Position=paneMatrix*vec4(local,1.);
  }else{
   gl_Position=vec4(2.*glass.x/aspect,1.-2.*glass.y,0.,1.);
  }
  screenUV=.5+.5*gl_Position.xy/gl_Position.w;
 }`,
 fragmentShader:`
 uniform sampler2D frame;
 uniform float aspect,cut,sun,jet,optical;
 varying vec2 q,glass,screenUV;
 varying float blade;
 void main(){
  float x=glass.x,y=glass.y;
  // Inset pane silhouettes leave the glareshield and cockpit pillars dry.
  float edge=mix(.53+.24*abs(x),.58+.12*abs(x),jet);
  if(jet<.5){
   if(abs(x)>.685||y<.012||y>.609)discard;
  }else if(y>edge||x>.76-.90*y||x<-.90+.78*y)discard;
  if(blade>.5){
   // Shallow steel spine with a narrow rubber lip and a tapered linkage.
   float width=mix(.46,1.,smoothstep(-.46,-.41,q.y));
   if(abs(q.x)>width)discard;
   gl_FragColor=vec4(vec3(.045+.18*smoothstep(.1,.7,q.x/width)),.96);return;
  }
  vec2 p=q;p.x+=.13*p.y*p.y;p.y+=.12*p.x*p.x;
  float d=dot(p,p);if(d>=1.)discard;
  float z=sqrt(1.-d),rim=pow(1.-z,2.);
  vec2 uv=screenUV;
  vec2 ray=uv+vec2(-p.x/aspect,p.y)*(.018+.115*z);
  vec3 c=vec3(.23,.32,.38)*sun;
  if(optical>.5)c=texture2D(frame,vec2(ray.x,(ray.y-cut)/(1.-cut))).rgb;
  float sky=smoothstep(-.28,.67,p.y);
  float glint=pow(max(0.,dot(vec3(p,z),normalize(vec3(-.46,-.76,.53)))),35.);
  c=mix(c*(.57+.49*sky),vec3(.72,.82,.90)*sun,rim*.7)+sun*glint*.91;
  gl_FragColor=vec4(c,(1.-smoothstep(.49,1.,d))*(.68+.2*sky));
 }`});
 const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;scene.add(mesh);
 let last=null,active=false,plane,down=null,texture=null;
 function swipe(){if(active&&document.body.dataset.running==='true'&&!canvas.inert)water.wipe()}
 function key(e){if(e.code==='KeyV'&&!e.repeat&&!e.altKey&&!e.metaKey&&!e.ctrlKey)swipe()}
 function pointer(e){if(active&&e.target===canvas)down=[e.pointerId,e.clientX,e.clientY]}
 function end(e){if(down?.[0]!==e.pointerId)return;if(e.type==='pointerup'&&Math.abs(e.clientX-down[1])>65&&Math.abs(e.clientY-down[2])<100)swipe();down=null}
 window.addEventListener('keydown',key);canvas.addEventListener('pointerdown',pointer);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
 function draw(s){
  const rain=Math.max(0,Math.min(1,view.atmo.u.uRainRate.value||0));
  if(last===null||plane!==s.aircraft||s.time<last){
   water.reset();plane=s.aircraft;last=s.time;
   if(rain>.005)for(let i=0;i<50;i++)water.step(.04,rain,s.speed,s.roll);
  }
  let elapsed=Math.min(.25,Math.max(0,s.time-last));last=s.time;
  active=s.cam==='cockpit'&&!s.groundScene&&s.cockpitView==='wide'&&view.cockpit.group.visible&&
   (s.aircraft==='prop'||s.aircraft==='jet'&&!view.jetOptics.ownsRainLens())&&(rain>.005||water.drops.length>0||water.angle!==null);
  if(!active)return;
  while(elapsed>0){const t=Math.min(.04,elapsed);water.step(t,rain,s.speed,s.roll);elapsed-=t}
  let count=0;
  for(const d of water.drops)data.setXYZW(count++,d.x,d.y,d.r,1+Math.min(1.45,Math.abs(d.vy)*4));
  if(water.angle!==null)data.setXYZW(count++,0,0,-1,0);
  if(!count)return;
  geo.instanceCount=count;data.needsUpdate=true;
  gl.getDrawingBufferSize(size);const w=size.x,h=Math.ceil(size.y*.7);
  if(w<2||h<2||gl.getRenderTarget())return;
  uniforms.aspect.value=w/size.y;uniforms.cut.value=1-h/size.y;uniforms.sweep.value=water.angle??0;
  uniforms.sun.value=Math.max(.15,Math.min(1,.42+view.atmo.u.uSun.value.y));
  uniforms.jet.value=Number(s.aircraft==='jet');
  if(s.aircraft==='prop')uniforms.paneMatrix.value.multiplyMatrices(view.camera.projectionMatrix,view.camera.matrixWorldInverse).multiply(view.cockpit.group.matrixWorld);
  const optical=w*h<=1500000;
  uniforms.optical.value=Number(optical);
  if(optical){
   if(texture?.image.width!==w||texture.image.height!==h){
    texture?.dispose();texture=new T.FramebufferTexture(w,h);texture.minFilter=texture.magFilter=T.LinearFilter;
    uniforms.frame.value=texture;
   }
   gl.copyFramebufferToTexture(texture,origin.set(0,size.y-h));
  }
  const auto=gl.autoClear,reset=gl.info.autoReset;
  try{gl.autoClear=false;gl.info.autoReset=false;gl.render(scene,camera)}
  finally{gl.autoClear=auto;gl.info.autoReset=reset}
 }
 function dispose(){window.removeEventListener('keydown',key);canvas.removeEventListener('pointerdown',pointer);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);geo.dispose();material.dispose();texture?.dispose()}
 return {draw,dispose,info:()=>({active,beads:water.drops.length,sweeping:water.angle!==null})};
}
