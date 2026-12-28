// Replay both startup phases from the shipped application against the actual entry IDs.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
const read = name => fs.readFileSync(new URL(name, import.meta.url), 'utf8')
const src = read('../app.js'), html = read('../../index.html')
const elementIds = [...html.matchAll(/<[a-z0-9]+\b[^>]*\bid="([^"]+)"/g)].map(m=>m[1])
const cut=(a,b)=>{const i=src.indexOf(a), j=src.indexOf(b,i);assert(i>=0 && j>i,a);return src.slice(i,j)}
const startup = new vm.Script(cut('var z={physicsMode:', 'var me=Lr(') + cut('for(let e of Object.keys(z))f(e).value','function ra(e,t,a)'))
const settings='flyhy-lofoten-settings-v1', legacy='aster-settings-v1', marker='flyhy-maritime-default-v1'
let count=0
function boot(raw,{old=null,search='',blocked=false,quota=false,first=false}={}){
  const storage=new Map([[settings,raw],[legacy,old],[marker,first?null:'1']])
  const controls=new Map(elementIds.map(id=>[id,{}]))
  const ctx={URLSearchParams,location:{search},f:id=>controls.get(id)??null,localStorage:{
    getItem(k){if(blocked)throw new Error('blocked');return storage.get(k)??null},
    setItem(k,v){assert([marker,settings].includes(k));if(blocked||quota)throw new Error('blocked');storage.set(k,v)}
  }}
  startup.runInNewContext(ctx)
  const {z,Oa}=ctx
  assert.deepEqual(Object.keys(z).sort(), Object.keys(Oa).sort())
  for(const key of Object.keys(z)){
    assert(Oa[key].includes(z[key]),key)
    assert.equal(controls.get(key).value,z[key])
    assert.equal(typeof controls.get(key).onchange,'function')
  }
  assert.equal(z.stale,undefined)
  count++
  return {z,saved:storage.get(settings)}
}
const failures=[]
for(const bad of ['{"stale":true,"aircraft":"prop"}','["night"]','"legacy"','{"__proto__":{"stale":1}}',
    '{"constructor":true}','{"camera":"obsolete"}','{"aircraft":{},"sound":null}', 'not-json','null','42', '{}']){
  try{const {z}=boot(bad);if(bad.includes('"prop"'))assert.equal(z.aircraft,'prop')}
  catch(e){failures.push([bad,e.message.slice(0,70)])}
}
console.log('Bad/stale saves rejected incorrectly:',failures)
assert.equal(failures.length,0)
const valid='{"weather":"clear","aircraft":"prop","departure":"leknes","volume":"0.85"}'
assert.equal(boot(valid).z.aircraft,'prop')
assert.equal(boot(valid).z.departure,'leknes')
assert.equal(boot(valid).z.weather,'clear')
assert.equal(boot(valid,{first:true}).z.weather,'maritime')
assert.equal(boot(valid,{blocked:true}).z.aircraft,'jet')
assert.equal(boot(valid,{first:true,quota:true}).z.aircraft,'prop')
const temp=boot(valid,{search:'?aircraft=jet&constellations=1&stale=1'})
assert.equal(temp.z.aircraft,'jet');assert.equal(temp.z.skyGuides,'on');assert.equal(temp.saved,valid)
const migrated=boot(null,{old:valid.slice(0,-1)+',"stale":true}',first:true})
assert.equal(migrated.z.departure,'airport')
assert.equal(migrated.z.aircraft,'prop')
assert.equal(Object.hasOwn(JSON.parse(migrated.saved),'stale'),false)
console.log(count,'settings startup cases passed')
