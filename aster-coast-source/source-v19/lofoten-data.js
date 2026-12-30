import {sharedTerrainBuffer,sharedN50} from '../src/data/shared-terrain-decode.js';
import {packedGeo06,packedGeo11,packedGeo14,packedGeo15} from "../src/data/shared-geography-b64.js";
// Copernicus GLO-30 DSM, quantized metres in EPSG:32633; see DEM_PROVENANCE.md.
async function decodeGzip(s){return new Uint8Array(await sharedTerrainBuffer(s))}
const wide=await decodeGzip(packedGeo15);
export const DEM_WIDE={...{"width":664,"height":750,"step":60,"east":458190.0,"north":7587810.0,"nodata":-32768},raw:wide};
const near=await decodeGzip(packedGeo11);
export const DEM_NEAR={...{"width":1018,"height":903,"step":30,"east":460425.0,"north":7578855.0,"nodata":-32768},raw:near};

Object.assign(DEM_WIDE,await sharedN50(packedGeo14,DEM_WIDE.width*DEM_WIDE.height));
Object.assign(DEM_NEAR,await sharedN50(packedGeo06,DEM_NEAR.width*DEM_NEAR.height));
export {DEM_REGION} from "./lofoten-region-data.js";
