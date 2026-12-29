// Install once, before lazy-importing any renderer source. This module avoids
// a second terrain decode or inconsistent source height/collision surfaces.
let provider=null;
export function bindRenderTerrain(next){
 if(provider)throw Error('Render terrain cannot change mid-session');
 for(const key of ['rawHeight','mappedSurface','detailResolution'])if(typeof next?.[key]!=='function')throw Error('Terrain provider missing '+key);
 provider=Object.freeze(next);
}
export const renderTerrain=()=>provider;
