// Common metre frame retained from source geography, no map compression.
// WGS84 UTM 33N / ETRS89 near-aligned: original orientation follows Helle runway.
export const FRAME=Object.freeze({east:486288.521882,north:7569949.741299,rotation:.22313345317671715,headingCorrectionDeg:12.47,scale:1});
const c=Math.cos(FRAME.rotation),s=Math.sin(FRAME.rotation);
export function toWorld(east,north){
 const e=east-FRAME.east,n=north-FRAME.north;return{x:c*e-s*n,z:-s*e-c*n};
}
export function toProjected(x,z){return{east:FRAME.east+c*x-s*z,north:FRAME.north-s*x-c*z};}
export function projectionHeading(worldHeading){return worldHeading+FRAME.rotation;}
