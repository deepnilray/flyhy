import assert from 'node:assert/strict'
import fs from 'node:fs'
const src=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8')
assert(!src.includes('One pilot. Seven days.'))
for(const anchor of ['"campaign-meta"','"campaign-details"','" of 7 ','"Story complete"','CONTINUE STORY'])assert(src.includes(anchor),anchor)
console.log('Story menu retains progress and actions')
