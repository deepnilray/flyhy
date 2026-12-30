// QA-only isolated checkout preparation, never execute on production.
const fs=require('fs'),p='src/adapters/renderer-v19.js';let s=fs.readFileSync(p,'utf8');const a=s.indexOf('\n view.frame(state,0,true);');if(a<0)throw Error('QA insertion point absent');const hook=`
 // QA ONLY: current real aircraft pose with same camera and original/details
 // visibility toggle. No production hook or extra draw pass.
 let qaLast=null;const qaDetail=new URLSearchParams(location.search).get('qaCockpitDetail')==='1';
 if(qaDetail)globalThis.__qaCockpitDetail={
  ready(){return !!(qaLast&&qaLast.fdmModel==='ac07-jsbsim'&&qaLast.instrumentReadout)},
  sample(){return qaLast?{fdmModel:qaLast.fdmModel,phase:qaLast.phase,time:qaLast.time,trimNorm:qaLast.trimNorm,flaps:qaLast.flaps,metrics:qaLast.instrumentReadout}:null;},
  capture(enabled,viewName='panel'){if(!qaLast)throw Error('No actual renderer frame');const detail=view.propCockpit.group.getObjectByName('AC07 interior detailing');detail.visible=!!enabled;
   view.frame({...qaLast,cam:'cockpit',cockpitView:viewName},0,true);const gl=view.renderer.getContext();gl.finish();
   return {image:canvas.toDataURL('image/png'),detail:detail.visible,sample:this.sample(),camera:{matrix:view.camera.matrixWorld.toArray(),projection:view.camera.projectionMatrix.toArray()},render:{calls:view.renderer.info.render.calls,triangles:view.renderer.info.render.triangles},memory:{textures:view.renderer.info.memory.textures,geometries:view.renderer.info.memory.geometries},glError:gl.getError(),context:gl.getParameter(gl.VERSION)};
  }
 };
`;s=s.slice(0,a)+hook+s.slice(a);const old="view.frame({...pose,instrumentReadout:metrics,...(view.settings.weather==='maritime'?{maritimeWeather:terrain.maritimeWeather(pose)}:{})},dt,force);",next="const frameState={...pose,instrumentReadout:metrics,...(view.settings.weather==='maritime'?{maritimeWeather:terrain.maritimeWeather(pose)}:{})};if(qaDetail)qaLast=frameState;view.frame(frameState,dt,force);";if(s.split(old).length!==2)throw Error('QA frame hook mismatch');fs.writeFileSync(p,s.replace(old,next));
