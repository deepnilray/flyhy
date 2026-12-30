import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import crypto from 'node:crypto';
import {decodeGeoBytes,decodeGeoJSON} from '../source-v19/decode-geodata.js';
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
for(const name of ['lofoten-osm-data','n50-shore','n50-lakes']){
 const text=await fs.readFile(new URL('../source-v19/'+name+'.js',import.meta.url),'utf8'),encoded=text.match(/"([A-Za-z0-9+/=]{1000,})"/)[1],legacy=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 const bytes=decodeGeoBytes(encoded);assert.deepEqual(bytes,legacy);assert.equal(bytes.byteLength,bytes.buffer.byteLength);assert.notEqual(bytes.buffer,legacy.buffer);
 const independent=gunzipSync(Buffer.from(encoded,'base64'));
 const decoded=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 assert.equal(hash(decoded),hash(independent));
 assert.equal(hash(JSON.stringify(await decodeGeoJSON(encoded))),hash(JSON.stringify(JSON.parse(independent.toString()))));
}
assert.deepEqual([...decodeGeoBytes('Y Q==\n')],[97]);assert.throws(()=>decodeGeoBytes('%%%'));await assert.rejects(decodeGeoJSON('%%%'));await assert.rejects(decodeGeoJSON('YWJj'));
console.log('PASS: all three real source payloads exact compressed/decompressed byte and parsed JSON parity, invalid-input rejection');
