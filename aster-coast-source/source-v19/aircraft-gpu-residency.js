// Reclaim GPU handles from previously rendered civilian aircraft while
// keeping all exact CPU geometry, maps, canvas backing and material hooks.
// Never detach a model or close a bitmap. Three lazily re-uploads on the
// next fully prepared sortie. Protect every resource shared with the scene.
function walk(root,skip,visit){if(!root||skip.has(root))return;visit(root);for(const child of root.children||[])walk(child,skip,visit)}
const attributes=g=>[g?.index,...Object.values(g?.attributes||{}),...Object.values(g?.morphAttributes||{}).flat()].filter(Boolean).map(a=>a.isInterleavedBufferAttribute?a.data:a);
function take(roots,skip=new Set()){
 const geometries=new Set(),attrs=new Set(),textures=new Set(),sources=new Set();
 const tex=t=>{if(t?.isTexture){textures.add(t);if(t.source)sources.add(t.source)}else if(Array.isArray(t))for(const x of t)tex(x)};
 const material=m=>{if(!m)return;for(const value of Object.values(m))tex(value);for(const u of Object.values(m.uniforms||{}))tex(u?.value)};
 for(const root of roots)walk(root,skip,o=>{if(o.geometry){geometries.add(o.geometry);for(const a of attributes(o.geometry))attrs.add(a)}for(const m of Array.isArray(o.material)?o.material:[o.material])material(m)});
 for(const root of roots){tex(root?.background);tex(root?.environment)}
 return {geometries,attrs,textures,sources};
}
export function releaseInactiveAircraftGPU(scene,roots){
 const inactive=new Set(roots.filter(Boolean));
 const outside=take([scene],inactive),inside=take([...inactive]);
 let geometries=0,textures=0;
 for(const g of inside.geometries)if(!outside.geometries.has(g)&&!attributes(g).some(a=>outside.attrs.has(a))){g.dispose();geometries++;}
 for(const t of inside.textures)if(!outside.textures.has(t)&&!outside.sources.has(t.source)&&!t.isRenderTargetTexture&&!t.isDepthTexture){t.dispose();textures++;}
 return {geometries,textures};
}
