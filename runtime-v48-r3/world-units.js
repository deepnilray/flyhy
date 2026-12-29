// World coordinates are metres in the projected Lofoten source grid.
// Keep the physical solver, map, and material texel spacing in one SI system.
export const MAP_SCALE = 1;
export const LEGACY_MAP_SCALE = .6;
export const sourceUnits = metres => metres / MAP_SCALE;
export const physicalMetres = source => source * MAP_SCALE;
export function recordedScale(value) {
  return value === MAP_SCALE || value === LEGACY_MAP_SCALE ? value : null;
}
export const CAMPAIGN_KEY = "flyhy-island-link-campaign-v2-scale100";
export const CAMPAIGN_LEGACY_KEY = "flyhy-island-link-campaign-v2-scale060";
export const JOURNAL_KEY = "lofoten-pilot-journal-v2-scale100";
export const JOURNAL_LEGACY_KEY = "lofoten-pilot-journal-v2-scale060";
export function readScaleSnapshot(storage,key,legacyKey){
  // Canonical record always wins, including explicit empty state; never merge
  // two competing campaigns or write during initialization.
  const current=storage.getItem(key);
  return current!==null?{raw:current,key}:{raw:storage.getItem(legacyKey),key:legacyKey};
}
export function readScaleSave(storage,key,legacyKey){return readScaleSnapshot(storage,key,legacyKey).raw;}
