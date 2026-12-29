// Fast guard for the desktop cockpit rule. Browser tests additionally check computed geometry.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8')
const styles=Array.from(html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g),m=>m[1]).join('\n')
const hidden=/\[data-camera="cockpit"\]\s*\.hud\s*\{[^}]*display:\s*none/g
assert.equal([...styles.matchAll(hidden)].length,0,'cockpit rule hides primary instruments')
assert(styles.includes('body.intro .hud')&&styles.includes('body.photo .hud'))
assert(styles.includes('[data-camera="cockpit"]:not(.intro):not(.photo) .hud'))
const panel=html.match(/<section class="hud"[^>]*>(.*?)<\/section>/s)[1]
assert.deepEqual([...panel.matchAll(/<b id="(.*?)">/g)].map(m=>m[1]),['speed','altitude','vertical','throttle'])
console.log('Cockpit readouts present with intro and photo exclusions')
