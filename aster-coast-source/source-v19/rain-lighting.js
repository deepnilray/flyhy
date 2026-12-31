// Shared by both airfields. Use the local rain column and fog density, not
// aircraft proximity, to choose lamp power. Distance controls image size.
const sat=x=>Math.min(1,Math.max(0,x));
export function runwayLighting(rain,fog,dark){
 const rainLevel=sat(Number(rain)||0),fogLevel=sat(((Number(fog)||0)-.000044)/.00056);
 const compensation=sat(.48*rainLevel+.52*fogLevel);
 return {
  compensation,
  intensity:(dark?1.32:.065)+(dark?2.6:4.4)*compensation,
  pixels:(dark?2:1.5)+4.2*compensation,
  opacity:sat((dark?.53:.36)+.60*compensation)
 };
}
