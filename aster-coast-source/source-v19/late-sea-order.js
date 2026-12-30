// Main opaque sea originally precedes opaque terrain/scenery in Three's
// material-id sort. Draw it after opaque land instead, so the depth buffer
// rejects covered water fragments before expensive wave/shore shading. Use
// strict LESS: at equal depth the original later opaque geometry won under
// LEQUAL, so it must keep that same priority when sea is moved behind it.
// Keep lakes and shadow/reflection/offscreen passes in their original order.
import * as T from './vendor/three.module.min.js';
export function withLateOpaqueSea(sea,draw,enabled=true){
 const m=sea?.material;
 if(!enabled||!sea?.visible||!m||Array.isArray(m)||m.transparent||!m.depthTest||!m.depthWrite||m.depthFunc!==T.LessEqualDepth||sea.renderOrder!==0||sea.castShadow)return draw();
 const order=sea.renderOrder,depth=m.depthFunc;
 sea.renderOrder=9;m.depthFunc=T.LessDepth;
 try{return draw();}finally{sea.renderOrder=order;m.depthFunc=depth;}
}
