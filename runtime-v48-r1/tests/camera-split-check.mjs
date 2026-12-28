// Run from any cwd: node runtime-vXX/tests/camera-split-check.mjs [RUNTIME_DIRECTORY]
// No source unsplit module is needed. Verify all shipped split-file bytes,
// gzip literal payloads and exact reconstruction of the reviewed module.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const runtime=process.argv[2]?pathToFileURL(path.resolve(process.argv[2])+path.sep):new URL('../',import.meta.url)
const local=(name)=>fs.readFileSync(new URL('./'+name,import.meta.url))
const read=(name)=>fs.readFileSync(new URL(name,runtime))
const parse=(file)=>JSON.parse(read(file))
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex')
const gitBlob=b=>crypto.createHash('sha1').update(Buffer.from('blob '+b.length+'\0')).update(b).digest('hex')
const hashes=b=>({bytes:b.length,sha256:sha256(b),gitBlob:gitBlob(b)})
const manifest=parse('visual-camera-split-manifest.json')
const expected=JSON.parse(local('camera-split-digests.json'))
const main=read('visual-L7ZALETR.js');
assert.deepEqual(hashes(main),expected.files['visual-L7ZALETR.js'])
assert.equal(sha256(main),manifest.mainSha256)
assert.deepEqual(hashes(local('camera-model-hull-reference.json')),expected.referenceHull)
let prefix='',replacements=[],parts=0
for(const asset of manifest.assets){
 const fragments=[],names=[]
 for(let j=0;j<asset.parts;j++){
  const name='_flyhyCameraStatic'+asset.index+'_'+j,filename='visual-camera-static-'+asset.index+'-'+j+'.js'
  const bytes=read(filename),line=bytes.toString('utf8'),begin='export const '+name+'='
  assert.deepEqual(hashes(bytes),expected.files[filename],filename)
  assert(bytes.length<4_000_000,filename+' exceeds split budget')
  assert(line.startsWith(begin)&&line.endsWith(';\n'),filename+' unexpected module shape')
  const fragment=JSON.parse(line.slice(begin.length,-2))
  assert.equal(typeof fragment,'string')
  assert.equal(line,begin+JSON.stringify(fragment)+';\n',filename+' nonliteral content')
  prefix+='import{'+name+'}from"./'+filename+'";\n'
  fragments.push(fragment);names.push(name);parts++
 }
 const data=fragments.join('')
 assert.equal(data.length,asset.base64Chars)
 const packed=Buffer.from(data,'base64')
 assert.equal(packed.toString('base64'),data,'malformed base64 payload')
 assert.equal(packed.length,asset.gzipBytes)
 assert.equal(sha256(packed),asset.gzipSha256)
 assert.equal(sha256(gunzipSync(packed)),asset.unpackedSha256)
 const expression='('+names.join('+')+')'
 assert.equal(expression,asset.expression)
 replacements.push([expression,JSON.stringify(data)])
}
let body=main.toString('utf8')
assert(body.startsWith(prefix),'Unexpected static imports')
body=body.slice(prefix.length)
for(const [expression,literal] of replacements){
 const pieces=body.split(expression)
 assert.equal(pieces.length,2,'Unexpected literal occurrence count')
 body=pieces.join(literal)
}
const reconstructed=Buffer.from(body,'utf8')
assert.equal(sha256(reconstructed),manifest.fullCandidateSha256)
assert.deepEqual(hashes(reconstructed),expected.fullCandidate)
assert.equal(parts,Object.keys(expected.files).length-1)
console.log(JSON.stringify({staticModules:parts,literals:manifest.assets.length,reconstructed:hashes(reconstructed)},null,2))
