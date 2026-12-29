import {packedGeo05,packedGeo13} from "../src/data/shared-geography-b64.js";
// Real expanded Lofoten GLO-30, Kartverket N50; see REGION_PROVENANCE.md.
async function unpack(s){const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}
export const DEM_REGION={...{"width":2760,"height":2000,"step":30,"east":415215.0,"north":7588185.0,"nodata":-32768,"bounds":[415200,7528200,498000,7588200]},raw:await unpack(packedGeo05),n50:await unpack(packedGeo13)};
