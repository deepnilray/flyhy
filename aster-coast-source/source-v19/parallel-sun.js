// One directional celestial light. Three.js directional rays are parallel;
// the world-space vector from the shadow target to the light defines them.
// A moving local shadow target may be tens of km from the world origin.
export function alignParallelLight(light,direction,distance){
 if(!light?.position||!light?.target?.position)throw new TypeError('Directional light and target required');
 const length=direction.length();
 if(!(length>0&&Number.isFinite(length)))throw new Error('Non-finite celestial direction');
 const anchor=light.target.position;
 // Preserve local shadow camera standoff when simply changing preset/moon;
 // a shadow manager explicitly supplies its own standoff when recentering.
 const previous=light.position.distanceTo(anchor);
 const span=distance??(Number.isFinite(previous)&&previous>10?previous:8000);
 if(!(span>0&&Number.isFinite(span)))throw new Error('Invalid celestial light standoff');
 light.position.copy(anchor).addScaledVector(direction,span/length);
 light.target.updateMatrixWorld();
 light.updateMatrixWorld();
 return span;
}
