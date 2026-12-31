import assert from 'node:assert/strict';
import {playerNotice,playerWarning,playerCopyInventory} from '../src/ui/player-copy.js';
import {readFileSync} from 'node:fs';
const source=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
for(const [from,to] of Object.entries(playerCopyInventory.notice)){assert.equal(playerNotice(from),to);assert(to.length&&to.length<180);assert(!/Web Locks|save lock|flight distance jumped/i.test(to))}
for(const [from,to] of Object.entries(playerCopyInventory.warning)){assert.equal(playerWarning(from),to);assert(to.length);if(from.includes('FIELD'))assert(/FIELD|LANDING AREA|WATER/.test(to))}
assert.equal(playerWarning('TERRAIN AHEAD'),'TERRAIN AHEAD · CLIMB');assert.equal(playerWarning('ATC · DESCEND'),'ALTITUDE LIMIT · DESCEND');assert.equal(playerWarning('PULL UP · TERRAIN'),'PULL UP · TERRAIN');assert.equal(playerWarning('STALL · REDUCE ANGLE OF ATTACK'),'STALL · REDUCE ANGLE OF ATTACK');assert.equal(playerWarning(''),'');
assert.equal(playerNotice('Wrong airfield or invalid touchdown. Deliver only at Leknes Airport.'),'Landing was not accepted. Assigned destination: Leknes Airport.');
const t=source('src/landing-tutorial.js'),h=source('landing-tutorial.html');assert(t.includes('Demonstration complete. Select Practice Landing to fly the approach.'));assert(h.includes('>PRACTICE LANDING<'));assert(h.includes('>WATCH DEMONSTRATION<'));assert(!t.includes('Try yourself'));assert(!h.includes('Watch. Then try.'));
assert(source('src/ui/story-ui.js').includes('put(reason,playerNotice(msg))'));assert(source('src/ui/hud.js').includes('playerWarning(state.warning)'));
console.log('PASS professional interface copy; original storage/solver keys, safety warnings and tutorial actions retained');
