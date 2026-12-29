// Verify each actual URL decision in the renderer on GitHub Pages and on a root host.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const source=fs.readFileSync(new URL('../visual-L7ZALETR.js',import.meta.url),'utf8')
const paths=[...source.matchAll(/(\/\\\/runtime-v.*?\/.test\(import\.meta\.url\))\?"\.\.\/([a-z]+-assets)\/":"\.\/\2\/"/g)]
assert.deepEqual(paths.map(m=>m[2]),['winter-assets','winter-assets','winter-assets','natural-assets','pavement-assets'])
let count=0
for(const [,condition,folder] of paths){
  const re=new RegExp(condition.slice(1,condition.indexOf('/.test')))
  for(const base of ['https://localhost/', 'https://deepnilray.github.io/flyhy/']){
    for(const runtime of ['', 'runtime-v48/', 'runtime-v48-r1/', 'runtime-v48-r2/', 'runtime-v48-r3/']){
      const mod=base+runtime+'visual-L7ZALETR.js'
      const url=new URL((re.test(mod)?'../':'./')+folder+'/',mod)
      assert.equal(url.href,base+folder+'/')
      count++
    }
  }
}
console.log(count,'renderer texture base paths resolved correctly')
