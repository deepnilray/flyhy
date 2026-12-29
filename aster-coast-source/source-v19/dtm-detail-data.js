import {packedGeo00,packedGeo01,packedGeo02,packedGeo03,packedGeo04,packedGeo07,packedGeo08,packedGeo09,packedGeo10,packedGeo12} from "../src/data/shared-geography-b64.js";
// Kartverket national terrain model, 10m WCS extracts. See DTM_DETAIL_PROVENANCE.md.
async function unpack(s){const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));return await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();}
export const DTM_DETAIL_PATCHES=[
 {...{"name":"svolvaer","width":600,"height":600,"east":478005,"north":7572995,"step":10,"quantum":0.25},delta:new Int16Array(await unpack(packedGeo09)),active:new Uint8Array(await unpack(packedGeo08))},
 {...{"name":"henningsvaer","width":600,"height":600,"east":464005,"north":7564495,"step":10,"quantum":0.25},delta:new Int16Array(await unpack(packedGeo02)),active:new Uint8Array(await unpack(packedGeo03))},
 {...{"name":"reine","width":700,"height":700,"east":416505,"north":7540495,"step":10,"quantum":0.25},delta:new Int16Array(await unpack(packedGeo01)),active:new Uint8Array(await unpack(packedGeo12))},
 {...{"name":"airport","width":500,"height":500,"east":484005,"north":7572495,"step":10,"quantum":0.25},delta:new Int16Array(await unpack(packedGeo00)),active:new Uint8Array(await unpack(packedGeo10))},
 {...{"name":"leknes","width":500,"height":500,"east":440005,"north":7562995,"step":10,"quantum":0.25},delta:new Int16Array(await unpack(packedGeo07)),active:new Uint8Array(await unpack(packedGeo04))},
];
