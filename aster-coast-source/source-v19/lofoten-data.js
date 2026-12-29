import {packedGeo06,packedGeo11,packedGeo14,packedGeo15} from "../src/data/shared-geography-b64.js";
// Copernicus GLO-30 DSM, quantized metres in EPSG:32633; see DEM_PROVENANCE.md.
async function decodeGzip(b64){const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())}
const wide=await decodeGzip(packedGeo15);
export const DEM_WIDE={...{"width":664,"height":750,"step":60,"east":458190.0,"north":7587810.0,"nodata":-32768},raw:wide};
const near=await decodeGzip(packedGeo11);
export const DEM_NEAR={...{"width":1018,"height":903,"step":30,"east":460425.0,"north":7578855.0,"nodata":-32768},raw:near};

DEM_WIDE.n50=await decodeGzip(packedGeo14);
DEM_NEAR.n50=await decodeGzip(packedGeo06);
export {DEM_REGION} from "./lofoten-region-data.js";
